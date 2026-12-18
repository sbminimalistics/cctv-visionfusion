package controllers

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"sync"

	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/trace"
	"google.golang.org/protobuf/proto"
	"sbminimalistics.com/cctv-visionfusion/internal/config"
	"sbminimalistics.com/cctv-visionfusion/internal/messaging"
	"sbminimalistics.com/cctv-visionfusion/proto/detections"
)

type DetectionsSink interface {
	HandleDetections(ctx context.Context, detections *detections.DetectionCompletedEvent) error
}

type DetectionEventController struct {
	rmqClient *messaging.RMQClient
	wg        *sync.WaitGroup
	sinks     []DetectionsSink
}

func NewDetectionEventController(
	ctx context.Context,
	rmq *messaging.RMQClient,
	parentWG *sync.WaitGroup,
	sinks ...DetectionsSink,
) *DetectionEventController {
	var controller = DetectionEventController{
		rmqClient: rmq,
		wg:        parentWG,
		sinks:     sinks,
	}

	err := rmq.StartConsumer(
		ctx,
		parentWG,
		config.Config.RabbitMQ.QueueDetectionsCompleted,
		"cctv-BE",
		controller.detectionCompletedHandler,
	)
	if err != nil {
		slog.Error("failed to start consumer", "error", err)
	}

	return &controller
}

func (r *DetectionEventController) detectionCompletedHandler(msgCtx context.Context, body []byte) error {
	var tracer = otel.Tracer(pkgName)

	var msg detections.DetectionCompletedEvent
	if err := proto.Unmarshal(body, &msg); err != nil {
		return fmt.Errorf("proto unmarshal failed: %w", err)
	}

	// deviceID := baggage.FromContext(msgCtx).Member("device.id").Value()

	detectionCtx, span := tracer.Start(
		msgCtx,
		"controller.detection.handling",
		trace.WithAttributes(
			attribute.String("event_id", msg.GetEventUuid()),
		),
	)
	defer span.End()
	slog.InfoContext(detectionCtx, "detection result received", "msq_raw", &msg)

	var errs []error

	for _, sink := range r.sinks {
		if err := sink.HandleDetections(detectionCtx, &msg); err != nil {
			span.RecordError(err)
			errs = append(errs, err)
		}
	}

	if len(errs) > 0 {
		combinedErr := errors.Join(errs...)
		span.SetStatus(codes.Error, combinedErr.Error())
		return fmt.Errorf("handle detections: %w", combinedErr)
	}

	return nil
}
