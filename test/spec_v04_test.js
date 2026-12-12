// Specification v0.4 inside the reader: the embedded element table, the image_log.csv columns and the value mappings (synthetic values only).
// Usage: node test/spec_v04_test.js
"use strict";
const fs = require("fs"), path = require("path");
const M = require("../src/metadata-reader_lib.js"), F = require("../src/metadata-reader_flight.js");
const OSL = new Function(fs.readFileSync(path.join(__dirname, "../src/metadata-reader_osl.js"), "utf8") + "\nreturn OSL_STD;")();
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log("FAIL", m); } };

ok(OSL.version === "0.4" && OSL.rows.length === 230, "element table v0.4 with 230 elements");
const lv = {}; for (const r of OSL.rows) lv[r[2]] = (lv[r[2]] || 0) + 1;
ok(lv.C === 47 && lv.Q === 111 && lv.R === 52 && lv.O === 20, "levels C 47, Q 111, R 52, O 20");
ok(OSL.cols.join() === "block,field,level,iso_19115,stac,source,unit,type,datacite_4,module,condition,status,v03", "columns of the element table");
ok(OSL.rows.every(r => /^(core|provenance|geometry|multispectral|thermal|environment)$/.test(r[9])), "every element has a v0.4 module");
const SRC = /^(image_metadata|flight_log|sensor_log|calibration|certificate|datasheet|derived|processing_report|literature|field_record|observation|weather_station|manual|repository)$/;
ok(OSL.rows.every(r => r[5].split("|").every(s => SRC.test(s))), "every source is a v0.4 source key");
ok(OSL.removed.some(x => x[0] === "thermal.fpa_temperature") && !OSL.rows.some(r => r[0] + "." + r[1] === "processing.output_crs"), "removed elements are gone");

// image_log.csv: header of openskylab_image_log_template_v0.4.csv, and the same order as the image_log elements of the table
const TEMPLATE = "image_id,sensor_id,file_name,timestamp_utc,timestamp_source,lat_deg,lon_deg,alt_ellipsoid_m,alt_takeoff_m,agl_m,roll_deg,pitch_deg,yaw_deg,gimbal_roll_deg,gimbal_pitch_deg,gimbal_yaw_deg,rtk_flag,rtk_flag_vendor,position_source,sigma_x_m,sigma_y_m,sigma_z_m,speed_x_mps,speed_y_mps,speed_z_mps,exposure_s,sensor_gain,sensor_gain_adjustment,band_id,dls_irradiance_uw_cm2_nm,dls_roll_deg,dls_pitch_deg,dls_yaw_deg,fpa_temp_c,shutter_flag,gain_mode,emissivity,object_distance_m,relative_humidity_pct,reflected_temperature_c,ambient_temperature_c,aux";
ok(M.IMAGE_LOG_COLUMNS.join(",") === TEMPLATE, "image_log.csv header = template v0.4");
ok(OSL.rows.filter(r => r[0] === "image_log").map(r => r[1]).join(",") === TEMPLATE, "image_log elements of the table in template order");
ok(M.imageLog({ summary: {} }).map(x => x.column).join(",") === TEMPLATE, "imageLog() writes every column once, in order");

// value mappings
ok(M.timestampSource("XMP:drone-dji:UTCAtExposure - 18 s") === "corrected" && M.timestampSource("GPSDateStamp + GPSTimeStamp") === "gnss" && M.timestampSource("DateTimeOriginal + OffsetTimeOriginal") === "camera_clock" && M.timestampSource("") === "", "timestamp_source from the image");
ok(F.tsSource("GPS week + seconds of week − leap seconds") === "corrected" && F.tsSource("NMEA $GPRMC (UTC)") === "gnss" && F.tsSource("CUSTOM.update_timestamp (clock of the phone or tablet running the app)") === "camera_clock" && F.tsSource(null) === null, "timestamp_source from a log");
ok(M.RTK_V04.fixed === "fixed" && M.RTK_V04.int === "fixed" && M.RTK_V04.float === "float" && M.RTK_V04.dgps === "dgnss" && !M.RTK_V04.ppk && !M.RTK_V04.rtk, "rtk_flag v0.4 (none | single | dgnss | float | fixed)");
ok(M.sensorIdOf({ model: "M3T", serial: "1ZNBJ7R0C04F2A", imageSource: "InfraredCamera" }) === "M3T-4F2A-T" && M.sensorIdOf({ model: "M3M", serial: "SYN00001", band: { name: "NIR" } }) === "M3M-0001-NIR" && M.sensorIdOf({ model: "FC6310R" }) === "", "sensor_id default (model, last four of the serial, part)");

// a synthetic DJI image row: RTK fixed 50, DLS angles, GPS time
const S = { file: "x.jpg", utc: "2026-06-12T09:41:07.250Z", utcSrc: "XMP:drone-dji:UTCAtExposure - 18 s", lat: 50.1, lon: 14.3, altRel: 80.1, gimbal: { pitch: -90, src: "XMP:drone-dji" }, rtk: { flag: 50, state: "fixed", src: "XMP:drone-dji:RtkFlag" },
  lrf: { measured: true, distance: 79.6 }, band: { name: "NIR", src: "XMP:Camera:BandName" }, sensorGainAdj: 1.02, dlsAttitude: { roll: 1.5, pitch: -2.25, yaw: 120, src: "XMP:Camera" }, model: "M3M", serial: "SYN00001" };
const row = Object.fromEntries(M.imageLog({ summary: S }).map(x => [x.column, x.value]));
ok(row.timestamp_source === "corrected" && row.rtk_flag === "fixed" && row.rtk_flag_vendor === "50" && row.alt_takeoff_m === "80.1" && row.agl_m === "79.6", "row: timestamp_source, rtk_flag, vendor code, heights");
ok(row.sensor_gain_adjustment === "1.02" && row.dls_roll_deg === "1.5" && row.dls_pitch_deg === "-2.25" && row.dls_yaw_deg === "120" && row.sensor_id === "M3M-0001-NIR", "row: gain adjustment, DLS angles, sensor_id");

console.log(bad ? bad + " of " + n + " v0.4 checks failed" : "all " + n + " v0.4 checks passed");
process.exit(bad ? 1 : 0);
