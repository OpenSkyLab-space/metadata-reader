// DataCite 4.6 export (src/metadata-reader_datacite.js) on synthetic metadata.json records of specification v0.4.
// Usage: node test/datacite_test.js [--xsd <dir with metadata.xsd and include/ of DataCite kernel-4.6>] [--out <dir>]
// With --xsd every XML record is validated with xmllint against the official schema (the CI downloads it; it is not part of this repository).
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync } = require("child_process");
const D = require("../src/metadata-reader_datacite.js");
const OSL = new Function(fs.readFileSync(path.join(__dirname, "../src/metadata-reader_osl.js"), "utf8") + "\nreturn OSL_STD;")();
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const XSD = arg("--xsd"), OUT = arg("--out") || fs.mkdtempSync(path.join(os.tmpdir(), "datacite-"));
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log("FAIL", m); } };

// a complete record (all values synthetic)
const full = {
  schema_version: "0.4",
  dataset: { dataset_id: "https://doi.org/10.5281/zenodo.0000000", title: "Thermal flights <test> & checks", abstract: "Synthetic record for the test.", version: "1.0.0",
    creators: [{ name: "Novák, Jana", orcid: "0000-0002-1825-0097", affiliation: "Example Institute" }, { name: "Example Lab" }, { name: "Bad, Orcid", orcid: "0000-0000-0000-0002" }],
    contact: "data@example.org", publication_date: "2026-12-01", licence: "CC-BY-4.0", access_conditions: "open",
    keywords: [{ label: "land surface temperature", iri: "https://www.eionet.europa.eu/gemet/en/concept/0000" }, { label: "drone", iri: null }], topic_category: ["environment"],
    spatial_extent: [14.37, 50.13, 14.38, 50.14], temporal_extent: "2026-06-12T09:30:00Z/2026-06-12T10:15:00Z",
    related_publications: ["10.1000/xyz123", "https://example.org/paper", "a thesis in the library"], funding: "Example Agency, grant 123",
    known_issues: "Edge pixels clipped.", missions: ["SITE-20260612-01"], profile: "quantitative", sensitivity: "none", care_statement: "", modules: ["geometry", "thermal"],
    provenance: "https://example.org/data/provenance.json" },
  missions: [{ mission_id: "SITE-20260612-01", start_utc: "2026-06-12T09:30:00Z", end_utc: "2026-06-12T10:15:00Z", site_name: "Test site", site_centroid: [50.135, 14.375], operator: "Example Lab (pilot P1)", purpose: "Surface temperature of a meadow", n_images: 420, flight_log_ref: "logs/flight.txt", notes: "" }],
  sensors: [{ sensor_model: "DJI M3T", sensor_type: "thermal_LWIR", instrument_pid: ["https://hdl.handle.net/21.T11148/0000"], thermal: { image_encoding: "rjpeg_dji" } }],
  processing: [{ workflow_id: "WF1", code_reference: "https://github.com/example/code" }],
  products: [{ product_id: "P1", product_type: "surface_temperature_map", format: "COG", derived_from: ["SITE-20260612-01", "10.5281/zenodo.1111111"], quality_summary: "RMSE 1.2 K against contact thermometers" }]
};
const x1 = D.toXML(full, { publisher: "Zenodo" }), j1 = D.toJSON(full, { publisher: "Zenodo" }).json.data.attributes;
const has = (s, t) => s.slice(s.indexOf("<resource")).includes(t); // the record itself, not the warnings comment above it
ok(has(x1.xml, '<identifier identifierType="DOI">10.5281/zenodo.0000000</identifier>'), "DOI taken from a doi.org URL");
ok(has(x1.xml, "Thermal flights &lt;test&gt; &amp; checks"), "XML escaping");
ok(has(x1.xml, '<nameIdentifier nameIdentifierScheme="ORCID" schemeURI="https://orcid.org">https://orcid.org/0000-0002-1825-0097</nameIdentifier>'), "valid ORCID kept");
ok(!has(x1.xml, "0000-0000-0000-0002") && x1.warnings.some(w => /0000-0000-0000-0002/.test(w)), "invalid ORCID check digit left out with a warning");
ok(has(x1.xml, '<creatorName nameType="Personal">Novák, Jana</creatorName>') && has(x1.xml, "<givenName>Jana</givenName>") && has(x1.xml, "<creatorName>Example Lab</creatorName>"), "personal and other names");
ok(has(x1.xml, "<publisher>Zenodo</publisher>") && j1.publisher.name === "Zenodo", "publisher from the repository given at export");
ok(has(x1.xml, "<publicationYear>2026</publicationYear>") && j1.publicationYear === 2026, "publication year");
ok(has(x1.xml, '<resourceType resourceTypeGeneral="Dataset">Drone (UAV) data: surface_temperature_map</resourceType>'), "resource type Dataset with product types");
ok(has(x1.xml, 'valueURI="https://www.eionet.europa.eu/gemet/en/concept/0000"') && has(x1.xml, 'subjectScheme="ISO 19115 topic category">environment<'), "subjects: keyword IRI and topic category");
ok(has(x1.xml, 'contributorType="ContactPerson"') && has(x1.xml, 'contributorType="DataCollector"') && x1.warnings.some(w => /e-mail/.test(w)), "contributors and the e-mail warning");
ok(has(x1.xml, '<date dateType="Issued">2026-12-01</date>') && has(x1.xml, '<date dateType="Collected">2026-06-12T09:30:00Z/2026-06-12T10:15:00Z</date>'), "dates");
ok(has(x1.xml, 'relatedIdentifierType="DOI" relationType="IsReferencedBy">10.1000/xyz123<') && has(x1.xml, 'relatedIdentifierType="URL" relationType="IsReferencedBy">https://example.org/paper<'), "related publications");
ok(!has(x1.xml, "a thesis in the library") && x1.warnings.some(w => /a thesis in the library/.test(w)), "a related publication without identifier is left out with a warning");
ok(has(x1.xml, 'relationType="HasMetadata">https://example.org/data/provenance.json<'), "provenance URL as HasMetadata");
ok(!has(x1.xml, "logs/flight.txt") && !has(x1.xml, ">SITE-20260612-01<"), "local names (log path, mission id) are not related identifiers");
ok(has(x1.xml, 'relatedIdentifierType="Handle" relationType="IsCollectedBy">21.T11148/0000<'), "instrument PID as IsCollectedBy (Handle)");
ok(has(x1.xml, 'relationType="IsCompiledBy">https://github.com/example/code<') && has(x1.xml, 'relationType="IsDerivedFrom">10.5281/zenodo.1111111<'), "code reference and derived_from");
ok(has(x1.xml, "<size>420 images</size>") && has(x1.xml, "<format>COG</format>") && has(x1.xml, "<format>rjpeg_dji</format>") && has(x1.xml, "<version>1.0.0</version>"), "size, formats, version");
ok(has(x1.xml, 'rightsIdentifier="CC-BY-4.0" rightsIdentifierScheme="SPDX"') && has(x1.xml, 'rightsURI="info:eu-repo/semantics/openAccess"'), "licence (SPDX) and access rights");
ok(has(x1.xml, 'descriptionType="Abstract"') && has(x1.xml, 'descriptionType="Methods">SITE-20260612-01: Surface temperature') && has(x1.xml, "specification 0.4, level quantitative"), "descriptions");
ok(has(x1.xml, "<westBoundLongitude>14.37</westBoundLongitude>") && has(x1.xml, "<pointLongitude>14.375</pointLongitude><pointLatitude>50.135</pointLatitude>"), "geolocations: box (W S E N) and point (lat, lon swapped correctly)");
ok(has(x1.xml, "<funderName>Example Agency, grant 123</funderName>"), "funding");
ok(j1.doi === "10.5281/zenodo.0000000" && !("event" in j1) && j1.types.resourceTypeGeneral === "Dataset" && j1.schemaVersion === "http://datacite.org/schema/kernel-4", "JSON: DOI, draft (no event), types, schema");
ok(j1.rightsList[0].rightsUri === "https://spdx.org/licenses/CC-BY-4.0.html" && j1.creators[0].nameIdentifiers[0].schemeUri === "https://orcid.org", "JSON uses the REST API spelling (rightsUri, schemeUri)");
fs.writeFileSync(path.join(OUT, "full.xml"), x1.xml);

// a draft as the reader exports it before deposit: no DOI, no title, no creators, no repository
const draft = { schema_version: "0.4", dataset: { dataset_id: null, title: "", abstract: "", creators: [], publication_date: null, licence: "", spatial_extent: [14.3715, 50.1305, 14.3715, 50.1305], provenance: "provenance.json", profile: "core", modules: [] }, missions: [{ start_utc: "2026-05-14T09:05:40Z", end_utc: "2026-05-14T09:15:00Z" }], sensors: [], products: [{}] };
const x2 = D.toXML(draft, { now: Date.UTC(2026, 11, 12) }), j2 = D.toJSON(draft, {}).json.data.attributes;
ok(has(x2.xml, '<identifier identifierType="DOI">(:tba)</identifier>') && !("doi" in j2), "no DOI yet: (:tba) in XML, no doi in JSON");
ok(has(x2.xml, "<creatorName>(:unav)</creatorName>") && has(x2.xml, "<title>(:unav)</title>") && has(x2.xml, "<publisher>(:unav)</publisher>"), "missing mandatory values as (:unav)");
ok(has(x2.xml, "<publicationYear>2026</publicationYear>") && x2.warnings.some(w => /year of export/.test(w)), "publication year of export with a warning");
ok(has(x2.xml, '<date dateType="Collected">2026-05-14T09:05:40Z/2026-05-14T09:15:00Z</date>'), "collected from the mission span when temporal_extent is empty");
ok(!has(x2.xml, "provenance.json") && x2.warnings.some(w => /provenance/.test(w)), "relative provenance path left out with a warning");
ok(x2.warnings.length >= 6 && x2.xml.includes("<!-- OpenSkyLab metadata reader: check before upload"), "warnings listed in the file");
fs.writeFileSync(path.join(OUT, "draft.xml"), x2.xml);

// embargo: PublicationYear is the year the embargo ends; Available date
const emb = JSON.parse(JSON.stringify(full)); emb.dataset.access_conditions = "embargoed"; emb.dataset.embargo_end_date = "2028-03-31"; emb.dataset.publication_date = null;
const x3 = D.toXML(emb, { publisher: { name: "Example Repository", identifier: "https://ror.org/00example", scheme: "ROR", schemeURI: "https://ror.org/" } });
ok(has(x3.xml, "<publicationYear>2028</publicationYear>") && has(x3.xml, '<date dateType="Available">2028-03-31</date>') && has(x3.xml, "info:eu-repo/semantics/embargoedAccess"), "embargo");
ok(has(x3.xml, '<publisher publisherIdentifier="https://ror.org/00example" publisherIdentifierScheme="ROR" schemeURI="https://ror.org/">Example Repository</publisher>'), "publisher with identifier (DataCite 4.5+)");
fs.writeFileSync(path.join(OUT, "embargo.xml"), x3.xml);

// not_available values and a URL as dataset_id
const na = JSON.parse(JSON.stringify(full)); na.dataset.dataset_id = "https://example.org/dataset/1"; na.dataset.funding = { not_available: "not_applicable" }; na.dataset.keywords = { not_available: "unknown" };
const x4 = D.toXML(na, { publisher: "Zenodo" });
ok(has(x4.xml, '<identifier identifierType="URL">https://example.org/dataset/1</identifier>') && !has(x4.xml, "fundingReference") && !has(x4.xml, "not_available"), "URL identifier; not_available values are left out");
fs.writeFileSync(path.join(OUT, "na.xml"), x4.xml);

// helpers
ok(D._internal.orcidOk("0000-0002-1825-0097") && !D._internal.orcidOk("0000-0002-1825-0098") && D._internal.orcidOk("0000-0002-9079-593X"), "ORCID check digit (ISO 7064 MOD 11-2)");
ok(D._internal.doiOf("doi:10.1234/ABC") === "10.1234/ABC" && D._internal.doiOf("10.1234") === null && D._internal.relId("hdl:21.T1/x").type === "Handle", "identifier recognition");

// every element the specification maps to DataCite is exported or deliberately not (local identifiers cannot be DataCite related identifiers)
const EXPORTED = new Set(["dataset.dataset_id", "dataset.title", "dataset.abstract", "dataset.version", "dataset.creators", "dataset.contact", "dataset.publication_date", "dataset.licence", "dataset.access_conditions", "dataset.embargo_end_date",
  "dataset.keywords", "dataset.topic_category", "dataset.spatial_extent", "dataset.temporal_extent", "dataset.related_publications", "dataset.funding", "dataset.known_issues", "dataset.sensitivity", "dataset.care_statement", "dataset.provenance",
  "mission.start_utc", "mission.end_utc", "mission.site_name", "mission.site_centroid", "mission.purpose", "mission.operator", "mission.n_images", "mission.flight_log_ref", "mission.notes", "sensor.instrument_pid", "thermal.image_encoding",
  "processing.code_reference", "product.product_type", "product.format", "product.derived_from", "product.quality_summary", "product.annotations"]);
const NOT_EXPORTED = { "dataset.missions": "mission ids are local names, not resolvable identifiers", "product.product_id": "local product identifier", "product.extent": "in the product CRS, not in degrees" };
const mapped = OSL.rows.filter(r => r[8] && r[8] !== "—").map(r => r[0] + "." + r[1]);
const loose = mapped.filter(k => !EXPORTED.has(k) && !NOT_EXPORTED[k]), stale = [...EXPORTED].filter(k => !mapped.includes(k));
ok(!loose.length, "mapped to DataCite but not handled: " + loose.join(", "));
ok(!stale.length, "handled but no longer mapped to DataCite: " + stale.join(", "));

if (XSD) {
  const xsd = path.join(XSD, "metadata.xsd");
  for (const f of ["full.xml", "draft.xml", "embargo.xml", "na.xml"]) {
    let msg = ""; try { execFileSync("xmllint", ["--noout", "--schema", xsd, path.join(OUT, f)], { stdio: "pipe" }); } catch (e) { msg = String(e.stderr || e.message); }
    ok(!msg, "XSD 4.6 " + f + (msg ? ": " + msg.trim() : ""));
  }
} else console.log("(no --xsd: XML not validated against the DataCite schema)");
console.log(bad ? bad + " of " + n + " DataCite checks failed" : "all " + n + " DataCite checks passed");
process.exit(bad ? 1 : 0);
