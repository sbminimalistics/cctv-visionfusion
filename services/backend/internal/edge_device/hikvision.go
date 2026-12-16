package edge_device

import (
	"context"
	"encoding/xml"
	"errors"
	"fmt"
	"log/slog"
)

const (
	IO             DeviceEventType = "IO"
	VMD            DeviceEventType = "VMD"
	FieldDetection DeviceEventType = "fielddetection"
	LineDetection  DeviceEventType = "linedetection"
	VideoLoss      DeviceEventType = "videoloss"
	ANY            DeviceEventType = "*"
)

type HikvisionParsedMessage struct {
	XMLName xml.Name `xml:"EventNotificationAlert"`

	Name             string `xml:"id"`
	IPAddress        string `xml:"ipAddress"`
	EventType        string `xml:"eventType"`
	EventDescription string `xml:"eventDescription"`
	ActivePostCount  int    `xml:"activePostCount"`
}

func (r *HikvisionParsedMessage) GetEventType() string {
	return r.EventType
}

type HikvisionPacketParser struct {
	PacketParser
}

func (h *HikvisionPacketParser) Parse(ctx context.Context, packet []byte) (BasicParsedMessage, error) {
	var ev HikvisionParsedMessage
	if err := xml.Unmarshal(packet, &ev); err == nil {
		slog.DebugContext(ctx, "parsed event", "type", ev.EventType, "description", ev.EventDescription, "ip", ev.IPAddress)

		return &ev, nil
	} else {
		msg := fmt.Sprintf("unreadable Hikvision XML payload: %v\n", err)
		return nil, errors.New(msg)
	}
}
