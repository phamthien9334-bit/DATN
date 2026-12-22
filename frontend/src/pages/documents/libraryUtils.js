import { normalize } from "../varieties/varietyUtils";

export const TYPES = ["book", "proceedings", "article", "extension", "report"];
export const TOPICS = ["varieties", "agronomy", "pests", "processing", "socioeconomic", "country"];
export const COUNTRIES = ["vn", "th", "cn", "in", "id", "ph", "my", "kh", "la", "mm", "tl", "asia", "africa", "latam"];
export const DECADES = [1980, 1990, 2000, 2010];
export const LANGUAGES = ["en", "es"];
export const SORTS = ["newest", "oldest", "title"];
export const PAGE_SIZE = 30;

export const EMPTY_FILTERS = {
  types: new Set(),
  topics: new Set(),
  decades: new Set(),
  countries: new Set(),
  languages: new Set(),
  vietnam: false,
};

export const pubTitle = (pub, lang) => (typeof pub.title === "string" ? pub.title : pub.title[lang] || pub.title.vi);
export const placeOf = (pub, lang) => (pub.place ? pub.place[lang] || pub.place.vi : "");
export const decadeOf = (year) => (year ? Math.floor(year / 10) * 10 : null);

// A unit is what a reader opens: one part of a publication, or the whole
// publication when it is a single file. Filters and search work on units.
export function buildUnits(publications, lang) {
  const units = [];
  for (const pub of publications) {
    const title = pubTitle(pub, lang);
    const pubText = [pub.title?.vi, pub.title?.en, typeof pub.title === "string" ? pub.title : "", pub.original, pub.authors, pub.year, pub.place?.vi, pub.place?.en]
      .filter(Boolean)
      .join(" ");
    if (pub.parts) {
      for (const part of pub.parts) {
        units.push({
          key: part.id,
          id: part.id,
          pub,
          part,
          title: part.title || part.authors || "",
          authors: part.title ? part.authors : "",
          year: pub.year,
          topics: part.topics || [],
          countries: part.countries || [],
          language: pub.language,
          text: normalize(`${part.title || ""} ${part.authors || ""} ${part.section || ""} ${pubText}`),
        });
      }
    } else {
      units.push({
        key: pub.id,
        id: pub.file,
        pub,
        part: null,
        title: pub.original || title,
        authors: pub.authors || "",
        year: pub.year,
        topics: pub.topics || [],
        countries: pub.countries || [],
        language: pub.language,
        text: normalize(pubText),
      });
    }
  }
  return units;
}

export function activeCount(filters) {
  return filters.types.size + filters.topics.size + filters.decades.size + filters.countries.size
    + filters.languages.size + (filters.vietnam ? 1 : 0);
}

// About Vietnam, or part of a workshop held in Vietnam.
export const isVietnam = (unit) => unit.countries.includes("vn") || Boolean(unit.pub.place?.en?.includes("Vietnam"));

const hasAny =(selected, values) => selected.size === 0 || values.some((v) => selected.has(v));

// skip: the filter group left out, so each group's counts show what picking it would add.
export function unitMatches(unit, filters, words, skip) {
  if (skip !== "types" && !hasAny(filters.types, [unit.pub.type])) return false;
  if (skip !== "topics" && !hasAny(filters.topics, unit.topics)) return false;
  if (skip !== "decades" && !hasAny(filters.decades, [decadeOf(unit.year)])) return false;
  if (skip !== "countries" && !hasAny(filters.countries, unit.countries)) return false;
  if (skip !== "languages" && !hasAny(filters.languages, [unit.language])) return false;
  if (skip !== "vietnam" && filters.vietnam && !isVietnam(unit)) return false;
  return words.every((word) => unit.text.includes(word));
}

export function searchWords(query) {
  return normalize(query).split(/\s+/).filter(Boolean);
}

export function compareUnits(sort, lang) {
  const collator = new Intl.Collator(lang);
  if (sort === "title") return (a, b) => collator.compare(a.title, b.title);
  const sign = sort === "oldest" ? 1 : -1;
  return (a, b) => {
    if (a.year == null && b.year == null) return collator.compare(a.title, b.title);
    if (a.year == null) return 1;
    if (b.year == null) return -1;
    return sign * (a.year - b.year) || collator.compare(a.title, b.title);
  };
}

export function comparePublications(sort, lang) {
  const collator = new Intl.Collator(lang);
  if (sort === "title") return (a, b) => collator.compare(pubTitle(a, lang), pubTitle(b, lang));
  const sign = sort === "oldest" ? 1 : -1;
  return (a, b) => {
    if (a.year == null && b.year == null) return collator.compare(pubTitle(a, lang), pubTitle(b, lang));
    if (a.year == null) return 1;
    if (b.year == null) return -1;
    return sign * (a.year - b.year) || collator.compare(pubTitle(a, lang), pubTitle(b, lang));
  };
}

// Groups a publication's parts by the section heading of its contents.
export function sectionsOf(parts) {
  const sections = [];
  for (const part of parts) {
    const name = part.section || "";
    const last = sections[sections.length - 1];
    if (last && last.name === name) last.parts.push(part);
    else sections.push({ name, parts: [part] });
  }
  return sections;
}
