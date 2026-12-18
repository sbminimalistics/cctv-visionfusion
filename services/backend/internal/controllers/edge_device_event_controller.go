package controllers

import (
	"context"
	"log/slog"
	"reflect"
	"regexp"
	"strings"
	"sync"
	"time"

	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/baggage"
	"go.opentelemetry.io/otel/trace"
	"google.golang.org/protobuf/proto"
	"sbminimalistics.com/cctv-visionfusion/internal/config"
	"sbminimalistics.com/cctv-visionfusion/internal/edge_device"
	"sbminimalistics.com/cctv-visionfusion/internal/event"
	"sbminimalistics.com/cctv-visionfusion/internal/mappers"
	"sbminimalistics.com/cctv-visionfusion/internal/messaging"
	"sbminimalistics.com/cctv-visionfusion/internal/services"
)

type pkgAnchor struct{}

type TrafficSource struct {
	SourceID        string
	EventTypeRegexp regexp.Regexp
}

type TrafficDestination struct {
	Exchange string
}

type EventSink interface {
	HandleEvent(ctx context.Context, event edge_device.EventPacket)
}

type EdgeDeviceEventController struct {
	rmqClient *messaging.RMQClient
	wg        *sync.WaitGroup

	// channel for separate device events (edge_devices in config)
	incomingEvents chan edge_device.EventPacket
	// channel for composite events (event_composition in config)
	incomingCompositeEvents chan event.CompositionTriggerEvent
	throttler               *services.EventThrottle
	sinks                   []EventSink
}

var pkgName = reflect.TypeOf(pkgAnchor{}).PkgPath()

func NewDeviceEventController(rmq *messaging.RMQClient, parentWG *sync.WaitGroup, sinks ...EventSink) *EdgeDeviceEventController {
	var controller = EdgeDeviceEventController{
		rmqClient:               rmq,
		wg:                      parentWG,
		incomingEvents:          make(chan edge_device.EventPacket, 100),
		incomingCompositeEvents: make(chan event.CompositionTriggerEvent, 10),
		throttler:               services.NewEventThrottle(config.Config.EventCooldown),
		sinks:                   sinks,
	}

	return &controller
}

func (c *EdgeDeviceEventController) RegisterSSEListener(listener *edge_device.SSEListener) {
	listener.AttachChannel(c.incomingEvents)
}

func (c *EdgeDeviceEventController) RegisterEventComposition(composition *event.EventComposition) {
	composition.AttachChannel(c.incomingCompositeEvents)
}

func (c *EdgeDeviceEventController) StartMessaging(ctx context.Context, routing []config.Route) {
	c.wg.Add(1)
	go func() {
		defer c.wg.Done()
		for {
			select {
			case <-ctx.Done():
				return
			case cev := <-c.incomingCompositeEvents:
				// slog.Debug("composite event received", "raw_event", cev)
				slog.Info("composite event received", ">>>>>> raw_event", cev)
				for _, route := range routing {
					re := route.Source.EventTypeRegexp.Regexp
					if route.Source.SourceID == cev.CompositionID && re.MatchString(string(cev.EventType)) {
						routingKey := strings.Join([]string{"composition.", cev.CompositionID, ".trigger"}, "")
						triggerEvent := mappers.CompositionTriggerToProto(cev)
						bytes, err := proto.Marshal(triggerEvent)
						if err != nil {
							slog.Error("failed marshaling proto.Message", "error", err)
						}
						c.rmqClient.Publish(ctx, route.DestinationExchange, routingKey, bytes)
					}
				}
			case ev, ok := <-c.incomingEvents:
				if !ok {
					return
				}
				c.handleIncomingEvent(ev)
			}
		}
	}()
}

func (c *EdgeDeviceEventController) handleIncomingEvent(ev edge_device.EventPacket) {
	var tracer = otel.Tracer(pkgName)
	eventCtx, span := tracer.Start(
		ev.Ctx,
		"controller.event.handling",
		trace.WithAttributes(
			attribute.String("device_id", ev.DeviceID),
			attribute.String("event_id", ev.GetUUID().String()),
		),
	)
	defer span.End()

	allow := c.throttler.Allow(ev.DeviceID, ev.Parsed.GetEventType(), time.Now().UTC())
	if !allow {
		slog.DebugContext(eventCtx, "edge device event suppressed (cooldown period active)")
		return
	}
	slog.DebugContext(eventCtx, "edge device event allowed (cooldown period inactive)")

	mDevice, _ := baggage.NewMember("device.id", ev.DeviceID)
	bag, _ := baggage.FromContext(eventCtx).SetMember(mDevice)
	eventCtx = baggage.ContextWithBaggage(eventCtx, bag)

	for _, sink := range c.sinks {
		sink.HandleEvent(eventCtx, ev)
	}

	slog.InfoContext(eventCtx, "handled edge device event",
		"device_id", ev.DeviceID,
		"event_id", ev.GetUUID().String(),
		"event_type", ev.Parsed.GetEventType(),
	)
}

type UUIDHolder interface {
	GetUUID() string
	SetUUID(string)
}
