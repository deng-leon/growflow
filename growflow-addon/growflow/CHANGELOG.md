# Changelog

All notable changes to the GrowFlow Home Assistant Add-on will be documented in this file.

## [v1.8.7] - 2026-12-05

### Changed

- Aligned ventilation eases in: right after the dehumidifier starts, the fan keeps the drying level until the compressor draws power for the first time (max 5 min, `CONTROLLER_ALIGN_EASE_IN_S`); the rest level only applies to later rests in the cycle

## [v1.8.6] - 2026-12-05

### Fixed

- Aligned ventilation only shapes the fan while the dehumidifier is on; with the dehumidifier off the fan follows its normal demand control instead of being held at the resting level

## [v1.8.5] - 2026-12-05

### Changed

- Closer night blue shades and shorter night legends

## [v1.8.4] - 2026-12-05

### Changed

- Night VPD chart uses the same blocky grid as the day view (light blue in range, dark blue out of range), without lines

## [v1.8.3] - 2026-12-05

### Fixed

- Target bands on the glance cards are rounded (the dew limit showed many decimals)

## [v1.8.2] - 2026-12-05

### Added

- The dehumidifier is switched off while the tent is above the temperature maximum and the room air (inlet) is already within the humidity target, so its waste heat no longer adds to an overheated tent

## [v1.8.1] - 2026-12-05

### Changed

- At night the VPD chart and history replace the day overlays instead of adding to them: light blue = in range, dark blue = out of range, no lines; VPD has no night area

## [v1.8.0] - 2026-12-05

### Changed

- Lights-off (night) now monitors only temperature and the dew guard: no night RH band and no VPD. Night humidity columns are dropped by migration
- Targets table, VPD chart (blue lines, dark-blue shading), cards and history bands reflect this; history shades nights and draws the night temperature band and dew limit

## [v1.7.4] - 2026-12-05

### Fixed

- A dehumidifier with a power sensor regulates its own cycle, so GrowFlow no longer switches its plug off when humidity "bottoms out" (that only added compressor starts), and its plug now has a 3 minute minimum on/off time (`CONTROLLER_COMPRESSOR_MIN_SECONDS`)

## [v1.7.3] - 2026-12-05

### Fixed

- Ventilation was re-sending the same fan speed (and writing an action-log entry) every 15 seconds when the fan clamps requests below its minimum speed, as happens in Aligned mode while the dehumidifier rests. An unchanged request is now sent once and repeated at most every 5 minutes

## [v1.7.2] - 2026-12-05

### Changed

- Gentler daytime VPD defaults for split stages: Mid Flower 1.0–1.4 kPa (was 1.2–1.5) and Late Flower 1.2–1.5 kPa (was 1.3–1.6). At a cool tent the old Mid Flower corridor could not be met together with 45–55 % RH

### Added

- `PUT /api/plants/:id/phases/:phaseId` updates one phase's targets in place without rewriting the plant's phases

## [v1.7.1] - 2026-12-05

### Fixed

- Dew guard now assumes the leaf can fall to the night minimum temperature (also during the lead-in before lights-off), in both the controller and the Targets table, which previously showed a looser limit than the controller applied
- Clearer dew guard wording: whether the limit is actually limiting or your target is already lower

## [v1.7.0] - 2026-12-05

### Added

- Lights-off (night) targets per phase: temperature and humidity bands for when the light is off (defaults from grower guidance: nights 3–6 °C cooler, RH at or below 55 % in flower, 40–50 % in late flower). The daytime VPD corridor is not enforced at night because the stomata are mostly closed. Editable per plant phase; existing phases are filled automatically
- Dew guard: humidity is capped so the leaf stays 3 °C above the dew point. It runs 60 minutes before lights-off (the temperature is about to fall), all night, and 30 minutes after lights-on (`CONTROLLER_DEW_MARGIN_C`, `CONTROLLER_DEW_LEAD_MINUTES`, `CONTROLLER_DEW_TAIL_MINUTES`)
- Targets table on the area and plant pages showing Day and Night side by side with the active set highlighted, the dew-guard rule and the research behind it; cards and charts follow the active targets

## [v1.6.0] - 2026-12-05

### Added

- Aligned ventilation mode (next to Automatic and Manual): the exhaust fan follows the dehumidifier's actual power, drawing more air while it dries and less while it rests, with adjustable fan levels (percent of maximum speed). Unlocked once the dehumidifier has a power sensor; the fan still rises when the tent runs hot, and falls back to automatic if the power reading is unavailable
- Dehumidifier power sensor and "counts as drying above" threshold (default 100 W) in the dehumidifier settings

## [v1.5.1] - 2026-12-05

### Fixed

- Humidity and VPD "waves": ventilation speed was recomputed from scratch every few seconds from how far the climate was outside its band, so the fan swung up and down and the tent swung back (an ~8 minute cycle). Fan speed now ramps toward the middle of the target band and holds there (`CONTROLLER_VENTILATION_RAMP_PERCENT_PER_MIN`, default 1.5), with a fast response only for large deviations. In simulation the swing drops from about 12 to about 1.5 % RH

## [v1.5.0] - 2026-12-05

### Changed

- Redesigned Area page: glance cards (phase, temperature, humidity, VPD, light), read-only VPD chart with the target corridor and research limits, Plants & phases, History (trends and activity) and appliance cards with popovers
- Area targets now follow the phases of the plants in the area; plants in different phases share one climate through the overlap of their bands. Per-area target overrides and the control-phase option are removed from the UI
- Light times, ventilation cycle and fan schedule live on their appliance and no longer depend on the phase name (existing schedules are migrated automatically)
- Plant page rebuilt with the same cards, chart and history, plus a new growth timeline; Plants and Areas lists are now cards with live climate
- Light/dark theme that follows the system, with a toggle in the navbar
- Real icons instead of emoji

### Added

- Split a phase into finer stages (Vegetation into Early/Late Veg, Flowering into Early/Mid/Late Flower) and move plants between phases without losing journal links

## [v1.4.0] - 2026-12-05

### Added

- Dehumidifier "Floor RH %" setting (actuator settings): enter the humidity you set on the device itself; the controller treats the dehumidifier as bottomed out once tent RH is within 1% of it (`CONTROLLER_DEHUMIDIFIER_FLOOR_MARGIN_RH`), instead of waiting for the plateau timer. Additive DB migration, existing data kept

## [v1.3.2] - 2026-12-05

### Changed

- Removed unused `humidifier.*` setpoint handling; the dehumidifier floor is set on the device

## [v1.3.1] - 2026-12-05

### Fixed

- Light schedule drift: the area's control phase (and its lights on/off times) now takes precedence over the plant's active phase; the phase-anchored fallback no longer applies when a schedule is configured
- Schedules use Home Assistant's timezone (override with `CONTROLLER_TIMEZONE`) instead of the container's UTC
- Ventilation speed deadband read the speed entity, which caused a service call and log entry on every tick

### Changed

- Inlet dehumidifier assists the fan (no staging delay), runs until it bottoms out, then stops if humidity is within target; while bottomed out the fan sees the lower inlet humidity

## [v1.2.0] - 2026-10-18

### Added

- Home Assistant control: sensor/actuator bindings, grow settings with VPD corridor, ventilation-first controller, sensor history charts
- `homeassistant_api` access and `controller_enabled` option (default off)
- Image now published to ghcr.io/deng-leon/growflow

## [v1.1.2] - 2026-05-21

### Changed

- Updated to base image version v1.1.2
- Using GitHub Container Registry (ghcr.io/grow-flow/growflow)


## [v1.1.1] - 2026-03-05

### Changed

- Updated to base image version v1.1.1
- Using GitHub Container Registry (ghcr.io/grow-flow/growflow)


## [v1.0.1] - 2026-03-03

### Changed

- Updated to base image version v1.0.1
- Using GitHub Container Registry (ghcr.io/grow-flow/growflow)


## [v0.4.2] - 2026-02-08

### Changed

- Updated to base image version v0.4.2
- Using GitHub Container Registry (ghcr.io/grow-flow/growflow)


## [v0.4.1] - 2026-02-08

### Changed

- Updated to base image version v0.4.1
- Using GitHub Container Registry (ghcr.io/grow-flow/growflow)


## [v0.3.19] - 2026-02-08

### Changed

- Updated to base image version v0.3.19
- Using GitHub Container Registry (ghcr.io/grow-flow/growflow)


## [v0.3.18] - 2026-02-08

### Changed

- Updated to base image version v0.3.18
- Using GitHub Container Registry (ghcr.io/grow-flow/growflow)


## [v0.3.17] - 2026-02-06

### Changed

- Updated to base image version v0.3.17
- Using GitHub Container Registry (ghcr.io/grow-flow/growflow)


## [v0.3.16] - 2025-12-08

### Changed

- Updated to base image version v0.3.16
- Using GitHub Container Registry (ghcr.io/grow-flow/growflow)


## [v0.3.15] - 2025-12-08

### Changed

- Updated to base image version v0.3.15
- Using GitHub Container Registry (ghcr.io/grow-flow/growflow)


## [v0.3.14] - 2025-12-08

### Changed

- Updated to base image version v0.3.14
- Using GitHub Container Registry (ghcr.io/grow-flow/growflow)


## [v0.3.13] - 2025-12-08

### Changed

- Updated to base image version v0.3.13
- Using GitHub Container Registry (ghcr.io/grow-flow/growflow)


## [v0.3.12] - 2025-12-08

### Changed

- Updated to base image version v0.3.12
- Using GitHub Container Registry (ghcr.io/grow-flow/growflow)


## [v0.3.10] - 2025-12-08

### Changed

- Updated to base image version v0.3.10
- Using GitHub Container Registry (ghcr.io/grow-flow/growflow)


## [v0.3.9] - 2025-12-08

### Changed

- Updated to base image version v0.3.9
- Using GitHub Container Registry (ghcr.io/grow-flow/growflow)


## [v0.3.8] - 2025-12-08

### Changed

- Updated to base image version v0.3.8
- Using GitHub Container Registry (ghcr.io/grow-flow/growflow)


## [v0.3.6] - 2025-12-08

### Changed

- Updated to base image version v0.3.6
- Using GitHub Container Registry (ghcr.io/grow-flow/growflow)


## [v0.2.0] - 2025-12-08

### Changed

- **Breaking**: Migrated from Docker Hub to GitHub Container Registry (ghcr.io)
- Base image now pulled from `ghcr.io/grow-flow/growflow`
- Added automated version bumping via GitHub Actions
- Automated cross-repo synchronization on releases

### Technical

- New automation workflows for version management
- Repository dispatch integration with main repo

## [v0.1.3 - v0.1.6] - 2025-09-30

- Homeassistant compatibility fixes
- Fix ingress
- Fix cors

## [0.1.2] - 2025-09-30

### Fixed

- Docker image tag resolution for add-on installation

## [0.1.1] - 2025-09-30

### Fixed

- Docker image tag resolution for add-on installation

## [0.1.0] - 2025-09-28

### Added

- Initial release of GrowFlow Home Assistant Add-on
- Complete plant lifecycle tracking (9 phases)
- Care event logging with detailed data
- Strain management system
- Timeline analytics and progress tracking
- Home Assistant Ingress integration
- SSL/TLS support option
- Configurable logging levels
- Data persistence in `/data/` directory
- Multi-architecture support (amd64, armv7, aarch64)

### Features

- **Plant Management**: Create and track plants through complete lifecycles
- **Event Logging**: Record watering, feeding, training, observations, and harvests
- **Strain Database**: Manage genetics with custom phase templates
- **Dashboard**: Monitor all active plants and their status
- **Timeline Visualization**: Complete plant progress tracking
- **Home Assistant Integration**: Seamless sidebar panel integration

### Technical

- Based on Docker Hub image: `moritz03/growflow:latest`
- S6-overlay service management
- Bashio integration for HA Supervisor communication
- SQLite database with automatic initialization
- Express.js backend with React frontend
- Material-UI responsive interface

### Configuration Options

- `log_level`: Control logging verbosity
- `ssl`: Enable/disable SSL encryption
- `certfile`: SSL certificate file path
- `keyfile`: SSL private key file path
