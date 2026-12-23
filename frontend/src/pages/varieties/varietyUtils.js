// Helpers for the variety library: region grouping, numeric parsing and
// splitting the free-text characteristics into labelled sections.

import { cassavaVarieties as viVarieties } from "../../data/cassavaVarieties";
import { VARIETY_EVIDENCE } from "../../data/varietySources";

export const SCIENTIFIC_NAME = "Manihot esculenta Crantz";
export const PAGE_SIZE = 9;
export const COMPARE_MAX = 3;

export const REGIONS = ["vn", "th", "africa", "latam", "asia"];

// Breeding/origin region per variety id (same ids in the vi and en data).
const REGION_BY_ID = {
  vn: [1, 2, 3, 4, 7, 8, 11, 12, 13, 14, 18, 19, 25, 26, 29, 30, 31, 32, 33, 51, 52, 53],
  th: [5, 6, 15, 16, 17, 28, 54, 55, 56],
  africa: [9, 10, 22, 23, 24, 35],
  latam: [20, 21, 27, 34, 36, 48, 49, 50],
  asia: [37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47],
};

const regionLookup = Object.fromEntries(
  Object.entries(REGION_BY_ID).flatMap(([region, ids]) => ids.map((id) => [id, region])),
);

export const regionOf = (variety) => regionLookup[variety.id] || "asia";

export const REGION_STYLES = {
  vn: "bg-red-50 text-red-700 ring-red-200",
  th: "bg-blue-50 text-blue-700 ring-blue-200",
  africa: "bg-amber-50 text-amber-700 ring-amber-200",
  latam: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  asia: "bg-violet-50 text-violet-700 ring-violet-200",
};

// Shared scales so every bar on the page is comparable.
export const STARCH_DOMAIN = [18, 34];
export const YIELD_DOMAIN = [10, 60];
export const YEAR_DOMAIN = [1970, 2025];

// The English data has no image field; images are keyed by the shared id.
// Most are generic CIAT library photos of cassava, not of that variety. Varieties marked photo: true show a field
// photo of that variety (CIAT descriptor photos, 2014).
const imageById = Object.fromEntries(viVarieties.map((v) => [v.id, v.image]));
const photoIds = new Set(viVarieties.filter((v) => v.photo).map((v) => v.id));
// Varieties without their own photo get an illustrative cassava LEAF photo (healthy leaves and
// shoots only, no people, roots or diseased leaves). Photos are dealt out evenly in name-hash
// order so each one is used about the same number of times, and the crop depends on the id so a
// repeated photo still looks different.
export const ILLUSTRATION_CREDITS = [
  { file: "leaf-1", author: "Navaneethpp", license: "CC BY-SA 4.0" },
  { file: "leaf-2", author: "Mosesumoh", license: "CC BY-SA 4.0" },
  { file: "leaf-3", author: "Angelogwologeorge", license: "CC0" },
  { file: "leaf-4", author: "Manojkumar Subramani", license: "CC BY-SA 4.0" },
  { file: "leaf-5", author: "Jozef", license: "CC BY-SA 4.0" },
  { file: "leaf-6", author: "Slashme", license: "CC BY-SA 4.0" },
];
const ILLUSTRATIONS = [
  ...ILLUSTRATION_CREDITS.map((c) => `/images/varieties/${c.file}.webp`),
  ...["home/gallery-6", "home/gallery-2", "home/farm-2", "home/gallery-4", "home/farm-3",
    "home/gallery-8", "home/intro-field", "diseases/disease-06", "diseases/disease-01"].map((name) => `/images/${name}.webp`),
];
const CROPS = ["50% 50%", "15% 25%", "85% 75%", "25% 85%", "80% 20%", "50% 10%", "50% 90%"];
const nameHash = (text) => [...String(text)].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) >>> 0, 7);
const illustrationRank = Object.fromEntries(
  viVarieties
    .filter((v) => !photoIds.has(v.id))
    .sort((a, b) => nameHash(a.name) - nameHash(b.name))
    .map((v, rank) => [v.id, rank]),
);
export const illustrationCrop = (variety) => ({
  objectPosition: CROPS[(nameHash(variety.id) >> 3) % CROPS.length],
});
export const imageOf = (variety) =>
  (isPhoto(variety) && (variety.image || imageById[variety.id])) ||
  ILLUSTRATIONS[(illustrationRank[variety.id] ?? nameHash(variety.name)) % ILLUSTRATIONS.length];
export const isPhoto = (variety) => photoIds.has(variety.id);

// Varieties whose facts were checked against papers in the document library.
export const hasEvidence = (variety) => Boolean(VARIETY_EVIDENCE[variety.id]);

// Lower-case, strip Vietnamese diacritics, so "giong san" matches "giống sắn".
export const normalize = (text) =>
  String(text).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");

// "HN5", "HN 5" and "hn-5" are the same name.
export const compact = (text) => normalize(text).replace(/[\s-]+/g, "");

// Does a variety's [lo, hi] range overlap the selected [min, max]?
export const overlaps = ({ lo, hi }, [min, max]) => hi >= min && lo <= max;

export function parseRange(value) {
  const [lo, hi] = String(value).split("-").map((part) => parseFloat(part));
  return { lo, hi: Number.isFinite(hi) ? hi : lo, mid: Number.isFinite(hi) ? (lo + hi) / 2 : lo };
}

// "1994" -> 1994, "1980s" -> 1980, "N/A" -> null
export function parseYear(value) {
  const match = /^(\d{4})/.exec(String(value));
  return match ? Number(match[1]) : null;
}

// Locale number formatting: "27,9" in Vietnamese, "27.9" in English, with a
// hyphen between the ends of a range.
export const formatNumber = (value, lang = "vi") =>
  value.toLocaleString(lang === "en" ? "en-US" : "vi-VN", { maximumFractionDigits: 1 });

export const formatRange = ({ lo, hi }, lang = "vi") =>
  lo === hi ? formatNumber(lo, lang) : `${formatNumber(lo, lang)}-${formatNumber(hi, lang)}`;

// Where a variety stands among all varieties on the page, by the midpoint of
// its range: quartiles give low, average, good and high.
export const LEVELS = ["low", "mid", "good", "high"];

export const LEVEL_STYLES = {
  low: "bg-gray-100 text-gray-600",
  mid: "bg-sky-50 text-sky-700",
  good: "bg-emerald-50 text-emerald-700",
  high: "bg-primary text-white",
};

const sortedMids = (field) =>
  viVarieties.map((v) => parseRange(v[field]).mid).filter(Number.isFinite).sort((a, b) => a - b);
const MIDS = { starch: sortedMids("starch"), yield: sortedMids("yield") };

export function standingOf(variety, field) {
  const mids = MIDS[field];
  const mid = parseRange(variety[field]).mid;
  const below = mids.filter((m) => m < mid).length;
  const rank = mids.filter((m) => m > mid).length + 1;
  const level = LEVELS[Math.min(3, Math.floor((below / mids.length) * 4))];
  return { level, rank, total: mids.length };
}

// "Intro paragraph\n\n• Label: text\n• Label: text" -> { intro, sections }
export function parseCharacteristics(text) {
  const [first, ...rest] = String(text).split(/\n\s*\n/);
  const hasIntro = !first.trim().startsWith("•");
  const intro = hasIntro ? first.trim() : "";
  const body = (hasIntro ? rest : [first, ...rest]).join("\n");

  const sections = [];
  for (const line of body.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = /^•\s*([^:]{1,40}):\s*(.*)$/.exec(trimmed);
    if (match) {
      sections.push({ label: match[1].trim(), text: match[2].trim() });
    } else if (sections.length) {
      sections[sections.length - 1].text += ` ${trimmed.replace(/^•\s*/, "")}`;
    } else {
      sections.push({ label: "", text: trimmed.replace(/^•\s*/, "") });
    }
  }
  return { intro, sections };
}

export const SORTERS = {
  featured: (a, b) => a.id - b.id,
  name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }),
  starch: (a, b) => parseRange(b.starch).mid - parseRange(a.starch).mid,
  yield: (a, b) => parseRange(b.yield).mid - parseRange(a.yield).mid,
  year: (a, b) => (parseYear(b.year) ?? -Infinity) - (parseYear(a.year) ?? -Infinity),
};
