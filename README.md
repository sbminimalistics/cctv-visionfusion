![backend test status](https://github.com/sbminimalistics/cctv-visionfusion/actions/workflows/backend-go-test.yml/badge.svg)
![cv test status](https://github.com/sbminimalistics/cctv-visionfusion/actions/workflows/cv-python-test.yml/badge.svg)

![cbackend build status](https://github.com/sbminimalistics/cctv-visionfusion/actions/workflows/build-backend.yml/badge.svg)
![cv build status](https://github.com/sbminimalistics/cctv-visionfusion/actions/workflows/build-cv.yml/badge.svg)
![dashboard build status](https://github.com/sbminimalistics/cctv-visionfusion/actions/workflows/build-dashboard.yml/badge.svg)
![downloader build status](https://github.com/sbminimalistics/cctv-visionfusion/actions/workflows/build-downloader.yml/badge.svg)
![migration build status](https://github.com/sbminimalistics/cctv-visionfusion/actions/workflows/build-migration.yml/badge.svg)

# CCTV VisionFusion

CCTV VisionFusion is an event-driven security platform that combines inputs from CCTV cameras and physical motion sensors to eliminate false alarms. The system uses configurable event combinations to produce reliable alert triggers. By utilizing this smart event overlay strategy, the platform drastically minimizes false positives before forwarding verified alerts to the UI dashboard web app. The dashboard serves as the central control hub, presenting users with connected device statuses, historical data, real-time alert feeds, and system configurations.

## Prerequisites

### System Requirements (Production Host)
* **Operating System:** Ubuntu 24.04+
* **Container Runtime:** Docker Engine (Standalone)
* **User Identity:** Non-root user with a fixed UID (e.g., UID 1000) for secure volume bind-mounting

### Infrastructure & Deployment Tooling
* **Infrastructure as Code (IaC):** Terraform v1.8+ (Primary deployment engine for production container states)

### Development & Compilation Tooling (Local Workstation)
To compile the Protocol Buffer schemas or run services locally, you require:

* **Container Infrastructure:** Docker Engine
* **Go Ecosystem:** Go 1.26.2+ and the `protoc-gen-go` binary plugin
* **Python Ecosystem:** Python 3.14 and `uv` or `pip` package manager
* **Node.js Ecosystem:** Node.js 24.16.0+ (LTS)
* **Schema Compiler:** Protocol Buffers Compiler (`protoc` v25+) mapped to your system PATH

## Installation

installation of dependencies is only meant for development purpose

```powershell
PS C:\cctv-visionfusion> powershell scripts/install-dev.ps1
```

## Device configuration

Device, event composition and RabbitMQ routing configurations should be set in [services/backend/](services/backend/)config.yml file based on the structure provided in [config.example.yml](services/backend/config.example.yml)

## Protobuf schemas generation

```powershell
PS C:\cctv-visionfusion> powershell scripts/proto.ps1
```

## PostgreSQL schemas migration

```powershell
PS C:\cctv-visionfusion> powershell scripts/migrate.ps1 [up/down]
```

## Development

before starting development script:

create .env_dev in the root folder based on .env_dev.example

start dev setup

```powershell
PS C:\cctv-visionfusion> powershell scripts/dev.ps1
```

## Deployment

before you deploy: create secret.tfvars and fill it with values for sensitive terraform variables

### With locally built images

```powershell
PS C:\cctv-visionfusion\deployments\terraform\local-build> terraform init
PS C:\cctv-visionfusion\deployments\terraform\local-build> terraform apply -var-file="secret.tfvars"
```

### With prebuilt images from GHCR

```powershell
PS C:\cctv-visionfusion\deployments\terraform\ci-prebuilt> terraform init
PS C:\cctv-visionfusion\deployments\terraform\ci-prebuilt> terraform apply -var-file="secret.tfvars"
```
