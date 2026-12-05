# Thermal conversion contract 1.0

Status: accepted by the OpenSkyLab metadata reader and ThermoTIFF on 5 December 2026. Version 1.0.

This contract says what a program that converts radiometric images (DJI R-JPEG) to temperature images writes, so that another program can read it without guessing. It covers the temperature TIFF, the conversion log (`conversion_log.csv`) and the processing record (`processing_record.json`). The metadata reader reads all three; ThermoTIFF writes them. Any other converter may follow it.

The contract does not cover how temperatures are computed. For DJI cameras that is the DJI Thermal SDK, whose atmospheric correction DJI does not publish.

## 1. Parameters

Five measurement parameters, with these names everywhere: in the TIFF, the log, the record, and in `processing.thermal_settings` of the OpenSkyLab metadata.

| Name | Unit | Meaning | ThermoTIFF 0.1.0 name (log / record / ImageDescription) |
|---|---|---|---|
| `emissivity` | 1 | emissivity of the surface | `emissivity` / `emissivity` / `emissivity` |
| `object_distance_m` | m | distance from the camera to the surface | `distance` / `distance_m` / `distance` |
| `relative_humidity_pct` | % | relative humidity of the air | `humidity` / `humidity_pct` / `humidity` |
| `reflected_temperature_c` | °C | reflected apparent temperature | `reflection` / `reflected_C` / `reflection` |
| `ambient_temperature_c` | °C | air temperature | `ambient_temp` / – / `ambient` |

Readers accept the 0.1.0 names; writers use the names in the first column.

### Source of a value

Each parameter has a source, one of three codes:

| Code | Meaning |
|---|---|
| `camera` | taken from the image (DJI: APP4 of the R-JPEG, as set in the camera at capture) |
| `user` | set by the user for the conversion |
| `default` | the converter's default, used because the image has no value |

At the level of a whole run, a parameter whose source differs between images has the source `mixed`. `mixed` is never written for a single image.

### Accepted range

The DJI Thermal SDK reports, per camera, the range it accepts for each parameter (`get_params_range()`). The converter writes that range, so a reader can check a value against the range for that camera instead of a fixed table. A value outside the range is an error of the conversion, not a warning.

## 2. Temperature TIFF

- Pixel values: float32, degrees Celsius. No-data, where needed, as GDAL `nodata`.
- `Software` (TIFF tag 305): the converter name and version, for example `ThermoTIFF 0.2.0`.
- `GDAL_METADATA` (TIFF tag 42112), default domain, items without a `sample` attribute:

| Item | Example | Notes |
|---|---|---|
| `thermal_conversion_contract` | `1.0` | version of this contract; its presence tells a reader the file follows it |
| `converter` | `ThermoTIFF 0.2.0` | name, a space, version |
| `dji_thermal_sdk_api` | `0x13` | as the SDK reports it |
| `source_file` | `DJI_0001_T.JPG` | file name only, no folder |
| `source_sha256` | 64 lower-case hex characters | SHA-256 of the whole source file, byte for byte |
| `converted_utc` | `2026-08-25T12:20:05Z` | ISO 8601, UTC, with `Z` |
| `<parameter>` | `0.95` | each of the five parameters |
| `<parameter>_source` | `camera` | each of the five parameters |
| `<parameter>_range` | `1 25` | minimum and maximum the SDK accepted, separated by a space |

- `UNITTYPE` (`sample="0"`, `role="unittype"`) stays `degC`, and `DESCRIPTION` stays as before.
- `ImageDescription` may keep the 0.1.0 text (`Converted from … by ThermoTIFF … using DJI Thermal SDK API …. distance=… m; humidity=… %; …`) for programs that read only that. Where both exist, `GDAL_METADATA` wins.

## 3. Conversion log, `conversion_log.csv`

UTF-8 (a byte order mark is allowed), comma separated, one row per input image, header in the first row:

```
source,output,status,message,width,height,
emissivity,emissivity_source,object_distance_m,object_distance_m_source,
relative_humidity_pct,relative_humidity_pct_source,reflected_temperature_c,reflected_temperature_c_source,
ambient_temperature_c,ambient_temperature_c_source,
t_min_c,t_max_c,t_mean_c,seconds,converter,dji_thermal_sdk_api,source_sha256,output_sha256
```

(one line in the file; wrapped here.)

- `source`, `output`: file names only, never paths.
- `status`: `ok`, `error`, `not_radiometric` or `skipped`; `message` explains anything but `ok`.
- `t_min_c`, `t_max_c`, `t_mean_c`: temperatures of the output image, °C.
- `seconds`: time the conversion of that image took.
- `source_sha256`, `output_sha256`: SHA-256 of the input and output file; empty when not computed.
- The column `emissivity_source` tells a reader that the file follows this contract. A 0.1.0 log has `distance,humidity,emissivity,reflection,ambient_temp`, `t_min_C`…, `dji_api_version` and `overridden` instead.

## 4. Processing record, `processing_record.json`

```json
{
  "schema": "thermal-conversion-record",
  "schema_version": "1.0",
  "software": { "name": "ThermoTIFF", "version": "0.2.0", "dji_thermal_sdk_api": "0x13", "exiftool": "12.76" },
  "created_utc": "2026-08-25T12:20:05Z",
  "camera": { "model": "DJI Mavic 3T (M3T)", "focal_length_mm": 12.0, "width_px": 640, "height_px": 512 },
  "input": { "images": 3, "dates": ["2026-08-25"], "duration_s": 29, "mean_height_m": 60 },
  "parameters": {
    "emissivity": { "value": 0.8, "source": "user" },
    "object_distance_m": { "value": 20, "source": "camera" }
  },
  "parameter_ranges": { "emissivity": [0.1, 1], "object_distance_m": [1, 25] },
  "output": { "format": "TIFF float32, deflate, degrees Celsius", "converted": 3, "errors": 0 },
  "images": [
    { "source": "DJI_0001_T.JPG", "source_sha256": "…", "output": "DJI_0001_T.tif", "output_sha256": "…", "status": "ok",
      "parameters": { "emissivity": { "value": 0.8, "source": "user" } }, "t_min_c": -20, "t_max_c": 41.2, "clipped": [-20] }
  ],
  "quality_control": {
    "flagged": 1,
    "rules": [ { "id": "temperature_outlier", "z": 5 } ],
    "flags": [ { "image": "DJI_0001_T.JPG", "rule_id": "temperature_outlier", "text": "mean temperature 5.3 σ from the flight median" } ]
  }
}
```

- No folders anywhere: `input` has no `folder`, `images[]` have file names only.
- `created_utc` replaces the 0.1.0 `created` (local time with an offset).
- `parameters` holds the run-level value and source of each parameter (`mixed` allowed); `images[].parameters` the value per image where it differs or where the run has `mixed`.
- `clipped`: the temperatures in the image that sit exactly at a limit of the SDK's measuring range (section 6).

## 5. Hashes

SHA-256 of the whole file, as it is on disk, written as 64 lower-case hexadecimal characters. The reader computes the hash of every loaded file and:

- pairs each TIFF with the R-JPEG whose hash equals `source_sha256` (from the TIFF, the log or the record), and only when no hash is recorded, by file name without extension;
- marks the pair as verified when the source hash and, if recorded, the output hash match the loaded files; a hash that does not match is shown as an error;
- writes each pair to `provenance.json` as a derivation (`activities[].derivations[]`: the TIFF, the R-JPEG, `matched_by`: `sha256` or `file_name`, and whether each hash was verified).

## 6. Shared conventions

### Times

All times are ISO 8601 in UTC with `Z`, for example `2026-08-25T12:13:48Z`. Local times are not written.

DJI's XMP `UTCAtExposure` is GPS time, not UTC, despite its name: it runs ahead of UTC by the leap seconds, 18 s since 1 January 2017. Subtract them before writing UTC. Both the reader and ThermoTIFF must do this; the reader already does.

### Measuring range limits

The DJI Thermal SDK clips temperatures at the limits of the camera's measuring range. A minimum or maximum exactly at one of −40, −20, 150, 500 or 550 °C marks clipped pixels (for example sky below −20 °C on an oblique M3T image). The converter writes these in `clipped`; the reader flags them as `temperature_clipped`.

### Position quality (DJI)

`RtkFlag` in DJI XMP:

| RtkFlag | Meaning |
|---|---|
| 0 | no solution (with a valid position and no RTK sigmas: a drone without RTK, standalone GNSS) |
| 16 | single point |
| 32–34 | float |
| 48–49 | lower-grade integer |
| 50 | fixed (narrow-lane integer) |

`GpsStatus` = `RTK` says nothing about the quality: DJI writes it on many cameras without RTK. The standard deviation `RtkStdHgt` does:

| σ height | Category |
|---|---|
| ≤ 0.05 m | centimetre level (RTK) |
| ≤ 0.5 m | decimetre level |
| > 0.5 m | metre level (not RTK) |
| 0 or missing | not stored |

### Quality control rule identifiers

Flags in records and reports name the rule by one of these identifiers, so that both programs can be compared and filtered alike.

| Identifier | Program | Flags |
|---|---|---|
| `gimbal_off_nadir` | ThermoTIFF | gimbal pitch more than the tolerance (default 5°) from the expected −90° |
| `altitude_outlier` | ThermoTIFF | altitude more than the tolerance (default 3 m) from the flight median |
| `position_flag_differs` | ThermoTIFF | `RtkFlag` other than the most common one in the flight |
| `temperature_outlier` | ThermoTIFF | image mean temperature more than z (default 5) σ from the flight median |
| `temperature_clipped` | both | a minimum or maximum at a measuring range limit |
| `parameter_out_of_range` | both | a parameter outside the range the SDK accepts (or outside 0–1 for emissivity, 0–100 % for humidity) |
| `gnss_fix_below_3d` | reader | GNSS fix below 3D at an exposure (flight log) |
| `vibration_high` | reader | vibration above the ArduPilot limits at an exposure (flight log) |
| `mode_outside_mission` | reader | exposure taken outside the automatic mission (flight log) |

### Camera names

| Model in the image | Name |
|---|---|
| M3T | DJI Mavic 3T (M3T) |
| M3TD | DJI Mavic 3TD (M3TD) |
| M30T | DJI Matrice 30T (M30T) |
| M4T | DJI Matrice 4T (M4T) |
| M2EA | DJI Mavic 2 Enterprise Advanced (M2EA) |
| H20T | DJI Zenmuse H20T |
| H20N | DJI Zenmuse H20N |
| H30T | DJI Zenmuse H30T |
| XT S | DJI Zenmuse XT S |

Any other model: the model as written, prefixed with `DJI` when it does not start with it.

### Method text

One sentence, used by both programs in `processing.thermal_settings.method`:

> DJI Thermal SDK: raw values of the R-JPEG to temperature in degrees Celsius (float32 TIFF), with the measurement parameters below

and in `processing.atmospheric_model`:

> DJI Thermal SDK built-in correction (method not published; inputs: object distance, relative humidity, ambient and reflected temperature)

### Citation

Author, year, title, version, `[Computer software]`, Zenodo, DOI. For example:

> Rous, J. (2026). ThermoTIFF (Version 0.2.0) [Computer software]. Zenodo. https://doi.org/…

> Komárek, J. (2026). OpenSkyLab metadata reader (Version 1.5.0) [Computer software]. Zenodo. https://doi.org/…

Until a DOI exists, the URL of the program's page replaces it.

### Release files

Each release of either program carries: `CHANGELOG.md` (Keep a Changelog), `CITATION.cff`, `THIRD_PARTY_NOTICES.md`, a version file the build checks (`versions.json` in the reader), and the Zenodo DOI once deposited. A new DOI is deposited for releases that change what the program writes or reads, not for minor fixes.

## 7. Glossary

| Term | Meaning here |
|---|---|
| R-JPEG | radiometric JPEG: a DJI thermal image whose JPEG picture is a false-colour preview, with the raw thermal values and parameters in APP segments |
| raw values | the sensor's values in the R-JPEG, before conversion to temperature |
| temperature TIFF | float32 TIFF whose pixel values are temperatures in °C |
| conversion | computing temperatures from raw values with the measurement parameters |
| measurement parameters | emissivity, object distance, relative humidity, reflected and ambient temperature |
| emissivity | ratio of the radiation of a surface to that of a black body at the same temperature, 0 to 1 |
| reflected (apparent) temperature | temperature of the surroundings whose radiation the surface reflects |
| brightness temperature | temperature computed with emissivity 1, without correcting for the surface |
| measuring range | temperature range the camera measures in its current gain mode |
| clipping | values cut at a limit of the measuring range |
| source (of a parameter) | where a value came from: `camera`, `user`, `default` |
| provenance | record of which files, programs and steps produced a result (`provenance.json`) |
| derivation | link from an output file to the input it was made from |
| SHA-256 | cryptographic hash identifying the exact bytes of a file |
| GPS time | time scale of GPS, ahead of UTC by the leap seconds (18 s since 2017) |
| UTC | Coordinated Universal Time |
| nadir | straight down; gimbal pitch −90° |
| RTK | real-time kinematic: GNSS positioning with corrections from a base, centimetre level when fixed |

## 8. Versions

| Version | Change |
|---|---|
| 1.0 | first version: parameter names and sources, TIFF items, log columns, record schema, hashes, shared conventions |

A reader that meets a higher minor version (1.x) reads what it knows and ignores the rest. A new major version may rename or remove items.
