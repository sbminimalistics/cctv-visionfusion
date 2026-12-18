package services

import (
	"context"
	"errors"
	"fmt"
	"sync"

	"sbminimalistics.com/cctv-visionfusion/internal/config"
	"sbminimalistics.com/cctv-visionfusion/internal/edge_device"
	"sbminimalistics.com/cctv-visionfusion/internal/event"
	"sbminimalistics.com/cctv-visionfusion/proto/detections"
)

var (
	compositionManagerSInstance  *EventCompositionManager
	createCompositionManagerOnce sync.Once
)

type EventCompositionManager struct {
	compositions []*event.EventComposition
}

func (r *EventCompositionManager) HandleEvent(ctx context.Context, ev edge_device.EventPacket) {
	for _, c := range r.compositions {
		c.TrackEvent(ev)
	}
}

func (r *EventCompositionManager) HandleDetections(ctx context.Context, ev *detections.DetectionCompletedEvent) error {
	var errs []error

	for _, c := range r.compositions {
		if err := c.AddDetections(ctx, ev); err != nil {
			errs = append(errs, err)
		}
	}

	if len(errs) > 0 {
		combinedErr := errors.Join(errs...)
		return fmt.Errorf("handle detections: %w", combinedErr)
	}

	return nil
}

func (r *EventCompositionManager) GetCompositions() []*event.EventComposition {
	return r.compositions
}

func InitEventCompositionManager(
	config []config.EventCompositionConfig,
) *EventCompositionManager {
	comps := make([]*event.EventComposition, 0, len(config))
	createCompositionManagerOnce.Do(func() {
		for _, compositionConfig := range config {
			c := event.NewComposition(compositionConfig)
			comps = append(comps, c)
		}

		compositionManagerSInstance = &EventCompositionManager{
			compositions: comps,
		}

	})
	return compositionManagerSInstance
}
