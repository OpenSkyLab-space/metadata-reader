/*OSL-DATACITE-START*/
// DataCite Metadata Schema 4.6 from an OpenSkyLab metadata.json (specification v0.4): XML for upload and JSON for the DataCite REST API.
// The mapping follows the column datacite_4 of the specification's mapping table. Publisher is not an element of the specification:
// it is the repository the dataset is deposited in, given at export. Nothing is sent anywhere; the result is a file the user checks and uploads.
// Values the metadata do not hold are written as the DataCite standard values for unknown information, e.g. (:tba) for a DOI still to be assigned,
// and listed in warnings, so a draft is never mistaken for a complete record.
const OSLDataCite = (() => {
const VERSION = "1.0.0", SCHEMA = "http://datacite.org/schema/kernel-4", XSD = "http://schema.datacite.org/meta/kernel-4.6/metadata.xsd";
// access_conditions → access-rights vocabulary used by OpenAIRE and the repositories that harvest DataCite (info:eu-repo)
const ACCESS = { open: ["Open access", "info:eu-repo/semantics/openAccess"], embargoed: ["Embargoed access", "info:eu-repo/semantics/embargoedAccess"], restricted: ["Restricted access", "info:eu-repo/semantics/restrictedAccess"] };
const isNA = v => v && typeof v === "object" && !Array.isArray(v) && "not_available" in v;
const val = v => v == null || isNA(v) || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && !v.length) ? null : v;
const str = v => { v = val(v); return v == null ? null : String(v).trim(); };
// a DOI from "10.x/y", "doi:10.x/y" or "https://doi.org/10.x/y"; null for anything else
const doiOf = s => { const m = /^(?:doi:|https?:\/\/(?:dx\.)?doi\.org\/)?(10\.\d{4,9}\/\S+)$/i.exec(String(s || "").trim()); return m ? m[1] : null; };
const isURL = s => /^https?:\/\/\S+$/i.test(String(s || "").trim());
const hdlOf = s => { const m = /^(?:hdl:|https?:\/\/hdl\.handle\.net\/)(\d[^\s\/]*\/\S+)$/i.exec(String(s || "").trim()); return m ? m[1] : null; };
// a related identifier with its DataCite type, or null when the value is a local name (mission id, file path) and not resolvable
function relId(s) {
  s = String(s || "").trim(); if (!s) return null;
  const d = doiOf(s); if (d) return { id: d, type: "DOI" };
  const h = hdlOf(s); if (h) return { id: h, type: "Handle" };
  if (/^urn:/i.test(s)) return { id: s, type: "URN" };
  if (isURL(s)) return { id: s, type: "URL" };
  return null;
}
const ORCID = /^(?:https?:\/\/orcid\.org\/)?(\d{4}-\d{4}-\d{4}-\d{3}[\dX])$/i;
function orcidOk(id) { // ISO 7064 MOD 11-2 check digit
  const d = id.replace(/-/g, ""); let t = 0; for (let i = 0; i < 15; i++) t = (t + +d[i]) * 2;
  const r = (12 - t % 11) % 11; return (r === 10 ? "X" : String(r)) === d[15].toUpperCase();
}
// one person or organisation of creators[]: { name, orcid, affiliation } or a plain string
function person(c, warn, role) {
  if (typeof c === "string") c = { name: c };
  const name = str(c && c.name); if (!name) return null;
  const o = { name };
  if (/,/.test(name)) { const [fam, giv] = name.split(/,\s*/, 2); o.nameType = "Personal"; o.familyName = fam; if (giv) o.givenName = giv; }
  const oc = str(c.orcid), m = oc ? ORCID.exec(oc) : null;
  if (oc && m && orcidOk(m[1])) { o.nameType = "Personal"; o.ids = [{ id: "https://orcid.org/" + m[1].toUpperCase(), scheme: "ORCID", uri: "https://orcid.org" }]; }
  else if (oc) warn.push(role + " " + name + ": ORCID " + oc + " is not a valid ORCID iD and was left out");
  const af = val(c.affiliation); if (af) o.affiliation = [].concat(af).map(a => typeof a === "string" ? { name: a } : a && a.name ? { name: String(a.name) } : null).filter(Boolean);
  return o;
}
const year = s => { const m = /^(\d{4})/.exec(String(s || "")); return m ? m[1] : null; };
const dateOnly = s => { const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(s || "")); return m ? m[1] : null; };
const lonOk = x => typeof x === "number" && isFinite(x) && x >= -180 && x <= 180, latOk = x => typeof x === "number" && isFinite(x) && x >= -90 && x <= 90;

// the record in a neutral form; toXML and toJSON only serialise it
function build(meta, opts) {
  opts = opts || {}; const warn = [], ds = (meta && meta.dataset) || {}, mis = (meta && meta.missions) || [], sens = (meta && meta.sensors) || [], prods = (meta && meta.products) || [], procs = (meta && meta.processing) || [];
  const R = { creators: [], titles: [], subjects: [], contributors: [], dates: [], relatedIdentifiers: [], sizes: [], formats: [], rightsList: [], descriptions: [], geoLocations: [], fundingReferences: [] };
  // Identifier: the DOI of the dataset; before deposit (:tba), to be assigned by the repository
  const did = str(ds.dataset_id), doi = doiOf(did);
  if (doi) R.identifier = { id: doi, type: "DOI" }; else if (did && isURL(did)) { R.identifier = { id: did, type: "URL" }; warn.push("dataset_id is a URL, not a DOI: DataCite registers DOIs"); }
  else { R.identifier = { id: "(:tba)", type: "DOI" }; warn.push((did ? "dataset_id \"" + did + "\" is not a DOI" : "No DOI yet (dataset_id is null)") + ": Identifier is (:tba); the repository assigns the DOI at deposit"); }
  // Creator
  for (const c of [].concat(val(ds.creators) || [])) { const p = person(c, warn, "Creator"); if (p) R.creators.push(p); }
  if (!R.creators.length) { R.creators.push({ name: "(:unav)" }); warn.push("No creators: Creator is (:unav)"); }
  // Title
  const ti = str(ds.title); if (ti) R.titles.push({ title: ti }); else { R.titles.push({ title: "(:unav)" }); warn.push("No title: Title is (:unav)"); }
  // Publisher: the repository, given at export (not an element of the specification)
  const pb = opts.publisher && typeof opts.publisher === "object" ? opts.publisher : { name: opts.publisher };
  if (str(pb.name)) { R.publisher = { name: str(pb.name) }; if (str(pb.identifier)) { R.publisher.identifier = str(pb.identifier); if (str(pb.scheme)) R.publisher.scheme = str(pb.scheme); if (str(pb.schemeURI)) R.publisher.schemeURI = str(pb.schemeURI); } }
  else { R.publisher = { name: "(:unav)" }; warn.push("No repository given: Publisher is (:unav); enter the repository the dataset is deposited in"); }
  // PublicationYear: of publication_date; for an embargoed dataset the year the embargo ends (DataCite rule); before deposit the year of export
  const emb = ds.access_conditions === "embargoed" ? dateOnly(str(ds.embargo_end_date)) : null;
  R.publicationYear = emb ? year(emb) : year(str(ds.publication_date)) || String(opts.now ? new Date(opts.now).getUTCFullYear() : new Date().getUTCFullYear());
  if (!emb && !year(str(ds.publication_date))) warn.push("No publication_date: PublicationYear is the year of export (" + R.publicationYear + "); check it at deposit");
  // ResourceType: Dataset, with the product types as free text
  const pt = [...new Set(prods.map(p => str(p.product_type)).filter(Boolean))];
  R.resourceType = { general: "Dataset", text: pt.length ? "Drone (UAV) data: " + pt.join(", ") : "Drone (UAV) data" };
  // Subject: keywords {label, iri}; ISO 19115 topic categories
  for (const k of [].concat(val(ds.keywords) || [])) { const label = typeof k === "string" ? k : k && str(k.label); if (!label) continue; const s = { subject: label }; const iri = k && typeof k === "object" ? str(k.iri) : null; if (iri && isURL(iri)) { s.valueURI = iri; if (/gemet/i.test(iri)) { s.scheme = "GEMET"; s.schemeURI = "https://www.eionet.europa.eu/gemet/"; } } R.subjects.push(s); }
  for (const tc of [].concat(val(ds.topic_category) || [])) if (str(tc)) R.subjects.push({ subject: str(tc), scheme: "ISO 19115 topic category" });
  // Contributor: the contact (ContactPerson) and the operator of each flight (DataCollector)
  const ct = str(ds.contact); if (ct) { R.contributors.push({ type: "ContactPerson", name: ct }); if (/@/.test(ct)) warn.push("Contact " + ct + " is an e-mail address: it becomes public in the DataCite record"); }
  for (const op of [...new Set(mis.map(m => str(m.operator)).filter(Boolean))]) R.contributors.push({ type: "DataCollector", name: op });
  // Date: Issued, Available (end of embargo), Collected (temporal extent, else the span of the flights)
  if (dateOnly(str(ds.publication_date))) R.dates.push({ date: dateOnly(str(ds.publication_date)), type: "Issued" });
  if (emb) R.dates.push({ date: emb, type: "Available" }); else if (ds.access_conditions === "embargoed") warn.push("access_conditions is embargoed but embargo_end_date is missing");
  let te = str(ds.temporal_extent);
  if (!te) { const s = mis.map(m => str(m.start_utc)).filter(Boolean).sort(), e = mis.map(m => str(m.end_utc)).filter(Boolean).sort(); if (s.length && e.length) te = s[0] + "/" + e[e.length - 1]; }
  if (te) R.dates.push({ date: te, type: "Collected" });
  // RelatedIdentifier: only resolvable identifiers (DOI, Handle, URN, URL); local names such as mission ids or relative paths cannot be expressed
  const rel = (v, type, what) => { for (const x of [].concat(val(v) || [])) { const r = relId(typeof x === "object" && x ? x.id || x.doi || x.url : x); if (r) { if (!R.relatedIdentifiers.some(y => y.id === r.id && y.relation === type)) R.relatedIdentifiers.push(Object.assign(r, { relation: type })); } else if (str(x)) warn.push(what + " \"" + str(x) + "\" is not a DOI, Handle or URL and was left out of RelatedIdentifier"); } };
  rel(ds.related_publications, "IsReferencedBy", "related_publications");
  const pv = str(ds.provenance); if (pv) { if (relId(pv)) rel(pv, "HasMetadata", "provenance"); else warn.push("provenance \"" + pv + "\" is a path in the package; it becomes a RelatedIdentifier (HasMetadata) once it has a URL"); }
  for (const m of mis) if (str(m.flight_log_ref) && relId(m.flight_log_ref)) rel(m.flight_log_ref, "References", "flight_log_ref");
  for (const s of sens) rel(s.instrument_pid, "IsCollectedBy", "instrument_pid");
  for (const p of procs) rel(p.code_reference, "IsCompiledBy", "code_reference");
  for (const p of prods) { for (const d of [].concat(val(p.derived_from) || [])) if (relId(d)) rel(d, "IsDerivedFrom", "derived_from"); if (relId(p.annotations)) rel(p.annotations, "References", "annotations"); }
  // Size and Format
  const ni = mis.map(m => m.n_images).filter(n => typeof n === "number" && n > 0); if (ni.length) R.sizes.push(ni.reduce((a, b) => a + b, 0) + " images");
  for (const f of [...new Set(prods.map(p => str(p.format)).filter(f => f && f !== "other"))]) R.formats.push(f);
  for (const e of [...new Set(sens.map(s => s.thermal && str(s.thermal.image_encoding)).filter(Boolean))]) R.formats.push(e);
  // Version
  if (str(ds.version)) R.version = str(ds.version);
  // Rights: licence (SPDX), access conditions, sensitivity and care statement
  const lic = str(ds.licence);
  if (lic) R.rightsList.push(/^[A-Za-z0-9.+-]+$/.test(lic) ? { rights: lic, uri: "https://spdx.org/licenses/" + lic + ".html", identifier: lic, scheme: "SPDX", schemeURI: "https://spdx.org/licenses/" } : { rights: lic });
  else warn.push("No licence: Rights has no licence");
  const ac = ACCESS[ds.access_conditions]; if (ac) R.rightsList.push({ rights: ac[0], uri: ac[1] });
  for (const [k, lab] of [["sensitivity", "Sensitivity"], ["care_statement", "Care statement"]]) { const v = str(ds[k]); if (v) { R.rightsList.push({ rights: lab + ": " + v }); R.descriptions.push({ description: lab + ": " + v, type: "Other" }); } }
  // Description: abstract, methods (purpose of each flight), technical information (known issues, quality, specification), other (notes)
  const ab = str(ds.abstract); if (ab) R.descriptions.unshift({ description: ab, type: "Abstract" }); else warn.push("No abstract: Description (Abstract) is missing");
  for (const m of mis) { const p = str(m.purpose); if (p) R.descriptions.push({ description: (str(m.mission_id) ? str(m.mission_id) + ": " : "") + p, type: "Methods" }); }
  if (str(ds.known_issues)) R.descriptions.push({ description: str(ds.known_issues), type: "TechnicalInfo" });
  for (const p of prods) if (str(p.quality_summary)) R.descriptions.push({ description: (str(p.product_id) ? str(p.product_id) + ": " : "") + str(p.quality_summary), type: "TechnicalInfo" });
  const tech = ["Metadata follow the OpenSkyLab drone data metadata specification " + (str(meta && meta.schema_version) || "0.4") + (str(ds.profile) ? ", level " + str(ds.profile) : "") + (val(ds.modules) ? ", modules " + ds.modules.join(", ") : "") + "."];
  const sm = [...new Set(sens.map(s => [str(s.sensor_model), str(s.sensor_type) ? "(" + str(s.sensor_type) + ")" : null].filter(Boolean).join(" ")).filter(Boolean))]; if (sm.length) tech.push("Sensors: " + sm.join("; ") + ".");
  R.descriptions.push({ description: tech.join(" "), type: "TechnicalInfo" });
  for (const m of mis) if (str(m.notes)) R.descriptions.push({ description: str(m.notes), type: "Other" });
  // GeoLocation: bounding box of the dataset (west, south, east, north), place and centre (lat, lon) of each flight
  const bb = val(ds.spatial_extent);
  if (Array.isArray(bb) && bb.length === 4 && lonOk(bb[0]) && latOk(bb[1]) && lonOk(bb[2]) && latOk(bb[3])) R.geoLocations.push({ box: { w: bb[0], s: bb[1], e: bb[2], n: bb[3] } });
  else if (bb) warn.push("spatial_extent is not west, south, east, north in degrees: left out");
  for (const m of mis) { const g = {}, c = val(m.site_centroid); if (str(m.site_name)) g.place = str(m.site_name); if (Array.isArray(c) && c.length >= 2 && latOk(c[0]) && lonOk(c[1])) g.point = { lat: c[0], lon: c[1] }; if (Object.keys(g).length) R.geoLocations.push(g); }
  // FundingReference: the funding text as funder name (the element is free text; split it into funder and award number by hand if needed)
  const fu = str(ds.funding); if (fu) R.fundingReferences.push({ funderName: fu });
  return { record: R, warnings: warn };
}

const X = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const at = o => Object.entries(o).filter(([, v]) => v != null && v !== "").map(([k, v]) => " " + k + "=\"" + X(v) + "\"").join("");
const el = (name, attrs, text) => "<" + name + at(attrs || {}) + ">" + X(text) + "</" + name + ">";
const num = x => String(+(+x).toFixed(8));
function nameXML(tag, p, extra) {
  return "    <" + tag + at(extra || {}) + ">\n      " + el(tag + "Name", { nameType: p.nameType }, p.name) + "\n" + (p.givenName ? "      " + el("givenName", {}, p.givenName) + "\n" : "") + (p.familyName ? "      " + el("familyName", {}, p.familyName) + "\n" : "") +
    (p.ids || []).map(i => "      " + el("nameIdentifier", { nameIdentifierScheme: i.scheme, schemeURI: i.uri }, i.id) + "\n").join("") + (p.affiliation || []).map(a => "      " + el("affiliation", {}, a.name) + "\n").join("") + "    </" + tag + ">\n";
}
function toXML(meta, opts) {
  const { record: R, warnings } = build(meta, opts), w = (tag, items, f) => items.length ? "  <" + tag + ">\n" + items.map(f).join("") + "  </" + tag + ">\n" : "";
  const xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n" +
    (warnings.length ? "<!-- OpenSkyLab metadata reader: check before upload\n" + warnings.map(x => "  - " + x.replace(/--/g, "- -")).join("\n") + "\n-->\n" : "") +
    "<resource xmlns=\"" + SCHEMA + "\" xmlns:xsi=\"http://www.w3.org/2001/XMLSchema-instance\" xsi:schemaLocation=\"" + SCHEMA + " " + XSD + "\">\n" +
    "  " + el("identifier", { identifierType: R.identifier.type }, R.identifier.id) + "\n" +
    w("creators", R.creators, p => nameXML("creator", p)) +
    w("titles", R.titles, x => "    " + el("title", {}, x.title) + "\n") +
    "  " + el("publisher", { publisherIdentifier: R.publisher.identifier, publisherIdentifierScheme: R.publisher.scheme, schemeURI: R.publisher.schemeURI }, R.publisher.name) + "\n" +
    "  " + el("publicationYear", {}, R.publicationYear) + "\n" +
    "  " + el("resourceType", { resourceTypeGeneral: R.resourceType.general }, R.resourceType.text) + "\n" +
    w("subjects", R.subjects, s => "    " + el("subject", { subjectScheme: s.scheme, schemeURI: s.schemeURI, valueURI: s.valueURI }, s.subject) + "\n") +
    w("contributors", R.contributors, c => nameXML("contributor", c, { contributorType: c.type })) +
    w("dates", R.dates, d => "    " + el("date", { dateType: d.type }, d.date) + "\n") +
    w("relatedIdentifiers", R.relatedIdentifiers, r => "    " + el("relatedIdentifier", { relatedIdentifierType: r.type, relationType: r.relation }, r.id) + "\n") +
    w("sizes", R.sizes, s => "    " + el("size", {}, s) + "\n") +
    w("formats", R.formats, f => "    " + el("format", {}, f) + "\n") +
    (R.version ? "  " + el("version", {}, R.version) + "\n" : "") +
    w("rightsList", R.rightsList, r => "    " + el("rights", { rightsURI: r.uri, rightsIdentifier: r.identifier, rightsIdentifierScheme: r.scheme, schemeURI: r.schemeURI }, r.rights) + "\n") +
    w("descriptions", R.descriptions, d => "    " + el("description", { descriptionType: d.type }, d.description) + "\n") +
    w("geoLocations", R.geoLocations, g => "    <geoLocation>\n" + (g.place ? "      " + el("geoLocationPlace", {}, g.place) + "\n" : "") +
      (g.point ? "      <geoLocationPoint><pointLongitude>" + num(g.point.lon) + "</pointLongitude><pointLatitude>" + num(g.point.lat) + "</pointLatitude></geoLocationPoint>\n" : "") +
      (g.box ? "      <geoLocationBox><westBoundLongitude>" + num(g.box.w) + "</westBoundLongitude><eastBoundLongitude>" + num(g.box.e) + "</eastBoundLongitude><southBoundLatitude>" + num(g.box.s) + "</southBoundLatitude><northBoundLatitude>" + num(g.box.n) + "</northBoundLatitude></geoLocationBox>\n" : "") + "    </geoLocation>\n") +
    w("fundingReferences", R.fundingReferences, f => "    <fundingReference>\n      " + el("funderName", {}, f.funderName) + "\n    </fundingReference>\n") +
    "</resource>\n";
  return { xml, warnings };
}
// DataCite REST API (POST /dois): JSON:API document; without "event" the DOI is created as a draft, so nothing is published by uploading it
function toJSON(meta, opts) {
  const { record: R, warnings } = build(meta, opts), clean = o => JSON.parse(JSON.stringify(o));
  const nm = p => ({ name: p.name, nameType: p.nameType, givenName: p.givenName, familyName: p.familyName, nameIdentifiers: (p.ids || []).map(i => ({ nameIdentifier: i.id, nameIdentifierScheme: i.scheme, schemeUri: i.uri })), affiliation: p.affiliation || [] });
  const a = {
    doi: R.identifier.type === "DOI" && R.identifier.id !== "(:tba)" ? R.identifier.id : undefined,
    url: R.identifier.type === "URL" ? R.identifier.id : undefined,
    creators: R.creators.map(nm), titles: R.titles,
    publisher: { name: R.publisher.name, publisherIdentifier: R.publisher.identifier, publisherIdentifierScheme: R.publisher.scheme, schemeUri: R.publisher.schemeURI },
    publicationYear: +R.publicationYear,
    types: { resourceTypeGeneral: R.resourceType.general, resourceType: R.resourceType.text },
    subjects: R.subjects.map(s => ({ subject: s.subject, subjectScheme: s.scheme, schemeUri: s.schemeURI, valueUri: s.valueURI })),
    contributors: R.contributors.map(c => Object.assign(nm(c), { contributorType: c.type })),
    dates: R.dates.map(d => ({ date: d.date, dateType: d.type })),
    relatedIdentifiers: R.relatedIdentifiers.map(r => ({ relatedIdentifier: r.id, relatedIdentifierType: r.type, relationType: r.relation })),
    sizes: R.sizes, formats: R.formats, version: R.version,
    rightsList: R.rightsList.map(r => ({ rights: r.rights, rightsUri: r.uri, rightsIdentifier: r.identifier, rightsIdentifierScheme: r.scheme, schemeUri: r.schemeURI })),
    descriptions: R.descriptions.map(d => ({ description: d.description, descriptionType: d.type })),
    geoLocations: R.geoLocations.map(g => clean({ geoLocationPlace: g.place, geoLocationPoint: g.point ? { pointLongitude: g.point.lon, pointLatitude: g.point.lat } : undefined, geoLocationBox: g.box ? { westBoundLongitude: g.box.w, eastBoundLongitude: g.box.e, southBoundLatitude: g.box.s, northBoundLatitude: g.box.n } : undefined })),
    fundingReferences: R.fundingReferences,
    schemaVersion: SCHEMA
  };
  return { json: clean({ data: { type: "dois", attributes: a } }), warnings };
}
return { VERSION, build, toXML, toJSON, _internal: { doiOf, relId, orcidOk, person } };
})();
if (typeof module !== "undefined" && module.exports) module.exports = OSLDataCite;
/*OSL-DATACITE-END*/
