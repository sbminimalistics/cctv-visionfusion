package event

import (
	"context"
	"sync"
	"time"

	"github.com/google/uuid"
	"go.opentelemetry.io/otel/baggage"
	"sbminimalistics.com/cctv-visionfusion/internal/config"
	"sbminimalistics.com/cctv-visionfusion/internal/edge_device"
	"sbminimalistics.com/cctv-visionfusion/proto/detections"
)

type CompositionTriggerType string

const (
	CompositionTrigger CompositionTriggerType = "trigger_event"
)

type CompositionTriggerEvent struct {
	uuid          string
	EventType     CompositionTriggerType
	CompositionID string
	SourceConfigs []config.CompositionSourceConfig
	Sources       []*EventContainer
}

func (r *CompositionTriggerEvent) GetUUID() string {
	return r.uuid
}

func (r *CompositionTriggerEvent) SetUUID(uuid string) {
	r.uuid = uuid
}

type EventContainer struct {
	eventUUID  uuid.UUID
	event      edge_device.EventPacket
	arrival    time.Time
	expiry     time.Time
	consumed   bool
	detections *detections.DetectionCompletedEvent
}

func (r *EventContainer) GetEventUUID() uuid.UUID {
	return r.eventUUID
}

func (r *EventContainer) GetDeviceID() string {
	return r.event.DeviceID
}

func (r *EventContainer) GetEventTime() time.Time {
	return r.arrival
}

func (r *EventContainer) GetDeviceManufacturer() string {
	return string(r.event.Manufacturer)
}

func (r *EventContainer) GetEventType() string {
	return r.event.Parsed.GetEventType()
}

func (r *EventContainer) GetDetections() *detections.DetectionCompletedEvent {
	return r.detections
}

type EventComposition struct {
	layout   config.EventCompositionConfig
	events   map[string][]*EventContainer
	triggers chan<- CompositionTriggerEvent
	mu       sync.Mutex
}

func (r *EventComposition) AttachChannel(pipe chan<- CompositionTriggerEvent) {
	r.triggers = pipe
}

func (r *EventComposition) TrackEvent(event edge_device.EventPacket) {
	id := event.DeviceID

	r.mu.Lock()
	if r.events[id] == nil {
		r.mu.Unlock()
		return
	}
	now := time.Now().UTC()
	container := EventContainer{
		eventUUID: event.GetUUID(),
		event:     event,
		arrival:   now,
		expiry:    now.Add(time.Millisecond * time.Duration(r.layout.DefaultEventRetentionMS)),
	}
	r.events[id] = append(r.events[id], &container)
	r.mu.Unlock()

	r.checkTrigger()
}

func (r *EventComposition) AddDetections(ctx context.Context, ev *detections.DetectionCompletedEvent) error {
	deviceID := baggage.FromContext(ctx).Member("device.id").Value()
	id, err := uuid.Parse(ev.GetEventUuid())
	if err != nil {
		return err
	}

	r.mu.Lock()
	matched := false
	for _, evt := range r.events[deviceID] {
		if evt.eventUUID == id {
			evt.detections = ev
			matched = true
		}
	}
	r.mu.Unlock()

	if matched {
		go r.checkTrigger()
	}

	return nil
}

func (r *EventComposition) checkTrigger() {
	r.mu.Lock()
	defer r.mu.Unlock()

	r.removeExpiredAndConsumed()

	triggeringContainers := make([]*EventContainer, 0, len(r.layout.Sources))
	triggered := false
	for _, src := range r.layout.Sources {
		srcEvents := r.events[src.DeviceID]

		found := false
		for _, ev := range srcEvents {
			t := ev.event.Parsed.GetEventType()
			if t == src.EventType && ev.consumed != true {
				if !src.OnlyWithDetections || src.OnlyWithDetections && len(ev.detections.GetDetections()) > 0 {
					found = true
					triggeringContainers = append(triggeringContainers, ev)
					break
				}
			}
		}
		if !found {
			triggered = false
			return
		} else {
			triggered = true
		}
	}

	if triggered == true {
		for _, c := range triggeringContainers {
			c.consumed = true
		}
		r.triggers <- CompositionTriggerEvent{
			EventType:     CompositionTrigger,
			CompositionID: r.layout.Id,
			SourceConfigs: r.layout.Sources,
			Sources:       triggeringContainers,
		}
	}
}

func (r *EventComposition) removeExpiredAndConsumed() {
	now := time.Now().UTC()
	for k, evs := range r.events {
		filtered := evs[:0]
		for _, ev := range evs {
			if !ev.consumed && !ev.expiry.Before(now) {
				filtered = append(filtered, ev)
			}
		}
		// nil out leftover pointer slots to prevent memory leaks
		for i := len(filtered); i < len(evs); i++ {
			evs[i] = nil
		}
		r.events[k] = filtered
	}
}

func (r *EventComposition) GetId() string {
	return r.layout.Id
}

func NewComposition(cfg config.EventCompositionConfig) *EventComposition {
	ec := EventComposition{
		layout: cfg,
		events: map[string][]*EventContainer{},
	}
	for _, src := range cfg.Sources {
		ec.events[src.DeviceID] = []*EventContainer{}
	}
	return &ec
}
