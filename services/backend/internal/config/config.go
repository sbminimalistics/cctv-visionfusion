package config

import (
	"fmt"
	"log/slog"
	"os"
	"regexp"
	"time"

	"github.com/ilyakaznacheev/cleanenv"
)

type DeviceType string

const (
	Camera DeviceType = "camera"
	NVR    DeviceType = "nvr"
)

type Manufacturer string

const (
	Hikvision Manufacturer = "hikvision"
)

type EdgeDeviceConfig struct {
	Id                   string          `yaml:"id"`
	Protocol             string          `yaml:"protocol"`
	Host                 string          `yaml:"host"`
	Port                 port            `yaml:"port"`
	User                 string          `yaml:"user"`
	Password             string          `yaml:"password"`
	Manufacturer         Manufacturer    `yaml:"manufacturer"`
	DeviceType           DeviceType      `yaml:"device_type"`
	PicturePath          string          `yaml:"picture_path"`
	DetectionOnTypeRegex EventTypeRegexp `yaml:"detection_on_type_regex"`
}

type CompositionSourceConfig struct {
	DeviceID           string `yaml:"device_id"`
	EventType          string `yaml:"event_type"`
	OnlyWithDetections bool   `yaml:"only_with_detections"`
}

type EventCompositionConfig struct {
	Id                      string                    `yaml:"id"`
	DefaultEventRetentionMS int32                     `yaml:"default_event_retention_ms"`
	Sources                 []CompositionSourceConfig `yaml:"sources"`
}

type DBConfig struct {
	Host     string `yaml:"host" env:"DB_HOST" env-default:"localhost"`
	Port     port   `yaml:"port" env:"DB_PORT" env-default:"5432"`
	Name     string `yaml:"name" env:"DB_NAME" env-default:"postgres"`
	User     string `yaml:"user" env:"BACKEND_DB_USER" env-default:"user"`
	Password string `yaml:"password" env:"BACKEND_DB_PASS"`
	Schema   string `yaml:"schema" env:"BACKEND_DB_SCHEMA"`
	LogLevel string `yaml:"log_level" env:"BACKEND_DB_LOG_LEVEL"`
}

type RabbitMQConfig struct {
	Host                     string `yaml:"host" env:"RMQ_HOST" env-default:"localhost"`
	Port                     port   `yaml:"port" env:"RMQ_PORT" env-default:"5672"`
	User                     string `yaml:"user" env:"BACKEND_RMQ_USER" env-default:"backend_worker"`
	Password                 string `yaml:"password" env:"BACKEND_RMQ_PASS"`
	VHost                    string `yaml:"vhost" env:"RMQ_VHOST" env-default:"/cctv-vf"`
	QueueDetectionsCompleted string `yaml:"queue_detections_completed" env:"RMQ_QUEUE_BACKEND_DETECTIONS_COMPLETED"`
}

type EventTypeRegexp struct {
	*regexp.Regexp
}

func (r *EventTypeRegexp) UnmarshalText(text []byte) error {
	re, err := regexp.Compile(string(text))
	if err != nil {
		return fmt.Errorf("invalid regular expression in yaml: %w", err)
	}
	r.Regexp = re
	return nil
}

func (r *EventTypeRegexp) SetValue(s string) error {
	re, err := regexp.Compile(s)
	if err != nil {
		return fmt.Errorf("invalid regular expression in env: %w", err)
	}
	r.Regexp = re
	return nil
}

type RouteSource struct {
	SourceID        string           `yaml:"source_id"`
	EventTypeRegexp *EventTypeRegexp `yaml:"event_type_regexp"`
}

type Route struct {
	Source              RouteSource `yaml:"source"`
	DestinationExchange string      `yaml:"destination_exchange"`
	OnlyWithDetections  bool        `yaml:"only_with_detections"`
}

type port int

type APIConfig struct {
	Port port `yaml:"port" env:"BACKEND_API_PORT"`
}

type AppConfig struct {
	EdgeDevices       []EdgeDeviceConfig       `yaml:"edge_devices"`
	EventCompositions []EventCompositionConfig `yaml:"event_compositions"`
	Routing           []Route                  `yaml:"routing"`
	DB                DBConfig                 `yaml:"database"`
	RabbitMQ          RabbitMQConfig           `yaml:"rabbitmq"`
	API               APIConfig                `yaml:"api"`
	LogLevel          string                   `yaml:"log_level" env:"BACKEND_LOG_LEVEL"`
	EventCooldown     time.Duration            `env:"BACKEND_EVENT_COOLDOWN" env-default:"5s"`
}

func (r *AppConfig) GetEdgeDeviceConfigProvider() *EdgeDeviceConfigProvider {
	return &DeviceConfigProvider
}

type EdgeDeviceConfigProvider struct {
	config map[string]EdgeDeviceConfig
}

func (r *EdgeDeviceConfigProvider) GetByDeviceID(id string) EdgeDeviceConfig {
	return r.config[id]
}

var Config AppConfig
var DeviceConfigProvider EdgeDeviceConfigProvider

func init() {
	var config AppConfig

	configFilePath := os.Getenv("BACKEND_CONFIG_PATH")
	slog.Info("config initialization", "path", configFilePath)
	if configFilePath == "" {
		configFilePath = "config.yml"
	}

	err := cleanenv.ReadConfig(configFilePath, &config)
	if err != nil {
		slog.Warn("config load error", "error", err)
	}

	_ = cleanenv.ReadConfig(".env", &config)

	// This forces cleanenv to re-parse the active environment memory strings
	// and lock down the final production/dev overrides into the final structure.
	err = cleanenv.ReadEnv(&config)
	if err != nil {
		slog.Warn("environment variable sync error", "error", err)
	} else {
		slog.Info("configuration successfully synchronized across all layers")
	}

	Config = config

	edgeDevices := make(map[string]EdgeDeviceConfig)

	for _, c := range config.EdgeDevices {
		edgeDevices[c.Id] = c
	}

	DeviceConfigProvider = EdgeDeviceConfigProvider{
		config: edgeDevices,
	}
}
