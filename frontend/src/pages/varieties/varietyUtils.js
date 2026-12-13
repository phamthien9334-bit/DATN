// Helpers for the variety library: region grouping, numeric parsing and
// splitting the free-text characteristics into labelled sections.

export const REGIONS = ["vn", "th", "africa", "latam", "asia"];

// Breeding/origin region per variety id (same ids in the vi and en data).
const REGION_BY_ID = {
  vn: [1, 2, 3, 4, 7, 8, 11, 12, 13, 14, 18, 19, 25, 26, 29, 30, 31, 32, 33],
  th: [5, 6, 15, 16, 17, 28],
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

export function parseRange(value) {
  const [lo, hi] = String(value).split("-").map((part) => parseFloat(part));
  return { lo, hi: Number.isFinite(hi) ? hi : lo, mid: Number.isFinite(hi) ? (lo + hi) / 2 : lo };
}

// "1994" -> 1994, "1980s" -> 1980, "N/A" -> null
export function parseYear(value) {
  const match = /^(\d{4})/.exec(String(value));
  return match ? Number(match[1]) : null;
}

export const formatRange = ({ lo, hi }) => (lo === hi ? `${lo}` : `${lo}–${hi}`);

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
