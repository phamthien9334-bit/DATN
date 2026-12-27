import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { useTranslation } from "react-i18next";
import { FaSearch, FaStar, FaTimes } from "react-icons/fa";
import { RiFilter3Line } from "react-icons/ri";
import AnimatedPage from "../../components/common/AnimatedPage";
import PageHeader from "../../components/common/PageHeader";
import library from "../../data/documents.json";
import DocumentViewer from "./DocumentViewer";
import GenomicsReferences from "./GenomicsReferences";
import LibraryFilters from "./LibraryFilters";
import PublicationCard, { TypeBadge, UnitRow } from "./PublicationCard";
import PublicationDetail from "./PublicationDetail";
import {
  COUNTRIES, DECADES, EMPTY_FILTERS, LANGUAGES, PAGE_SIZE, SORTS, TOPICS, TYPES,
  activeCount, buildUnits, comparePublications, compareUnits, decadeOf, isVietnam, pubTitle, searchWords, unitMatches,
} from "./libraryUtils";

const GROUPS = {
  types: { values: TYPES, of: (u) => [u.pub.type] },
  topics: { values: TOPICS, of: (u) => u.topics },
  decades: { values: DECADES, of: (u) => [decadeOf(u.year)] },
  countries: { values: COUNTRIES, of: (u) => u.countries },
  languages: { values: LANGUAGES, of: (u) => [u.language] },
};

function FeaturedStrip({ publications, onSelect, lang, t }) {
  return (
    <section aria-labelledby="featured-title" className="mb-8">
      <h2 id="featured-title" className="flex items-center gap-2 text-lg font-bold text-gray-900">
        <FaStar className="text-amber-500" aria-hidden="true" /> {t("docs.featured")}
      </h2>
      <p className="mt-1 mb-4 text-sm text-gray-500">{t("docs.featured_desc")}</p>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {publications.map((pub) => (
          <li key={pub.id}>
            <button
              type="button"
              onClick={() => onSelect(pub)}
              className="group flex h-full w-full flex-col items-start gap-1.5 rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50/70 to-white p-4 text-left shadow-xs hover:border-amber-400 hover:shadow-md hover:-translate-y-0.5 transition-all"
            >
              <TypeBadge pub={pub} />
              <span className="font-bold leading-snug text-gray-900 group-hover:text-primary">{pubTitle(pub, lang)}</span>
              <span className="text-sm text-gray-500">
                {[pub.year, pub.parts ? t(`docs.parts_label.${pub.type}`, { count: pub.parts.length }) : t("docs.single_file")].filter(Boolean).join(" · ")}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Documents() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === "en" ? "en" : "vi";
  const publications = library.publications;
  const units = useMemo(() => buildUnits(publications, lang), [publications, lang]);

  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [view, setView] = useState("publications");
  const [sort, setSort] = useState("newest");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [filtersOpen, setFiltersOpen] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  const [selected, setSelected] = useState(null);
  const [reading, setReading] = useState(null);
  const closeReader = useCallback(() => setReading(null), []);
  const closeDetail = useCallback(() => setSelected(null), []);

  const words = useMemo(() => searchWords(query), [query]);
  const filtering = words.length > 0 || activeCount(filters) > 0;

  const matched = useMemo(() => units.filter((u) => unitMatches(u, filters, words)), [units, filters, words]);
  const matchedByPub = useMemo(() => {
    const map = new Map();
    for (const unit of matched) {
      if (!map.has(unit.pub.id)) map.set(unit.pub.id, []);
      map.get(unit.pub.id).push(unit);
    }
    return map;
  }, [matched]);

  // Each option counts what it would show, given the search and the other groups:
  // publications in the publication view, single documents in the other.
  const counts = useMemo(() => {
    const keyOf = (unit) => (view === "publications" ? unit.pub.id : unit.key);
    const result = {};
    for (const [name, group] of Object.entries(GROUPS)) {
      const seen = {};
      for (const unit of units) {
        if (!unitMatches(unit, filters, words, name)) continue;
        for (const value of group.of(unit)) {
          (seen[value] ||= new Set()).add(keyOf(unit));
        }
      }
      result[name] = Object.fromEntries(Object.entries(seen).map(([value, keys]) => [value, keys.size]));
    }
    const vietnam = new Set();
    for (const unit of units) {
      if (isVietnam(unit) && unitMatches(unit, filters, words, "vietnam")) vietnam.add(keyOf(unit));
    }
    result.vietnam = vietnam.size;
    return result;
  }, [units, filters, words, view]);

  const shownPublications = useMemo(
    () => publications.filter((pub) => matchedByPub.has(pub.id)).sort(comparePublications(sort, lang)),
    [publications, matchedByPub, sort, lang],
  );
  const shownUnits = useMemo(() => [...matched].sort(compareUnits(sort, lang)), [matched, sort, lang]);
  const featured = useMemo(
    () => publications.filter((p) => p.featured).sort((a, b) => (a.type === "book") ? -1 : (b.type === "book") ? 1 : b.year - a.year),
    [publications],
  );

  const changeFilters = (next) => {
    setFilters(next);
    setLimit(PAGE_SIZE);
  };
  const reset = () => {
    changeFilters(EMPTY_FILTERS);
    setQuery("");
  };

  const openUnit = (unit) => setReading({
    id: unit.id,
    main: unit.title || t("docs.untitled"),
    sub: unit.part ? unit.authors : [unit.authors, unit.year].filter(Boolean).join(" · "),
    collection: unit.part ? `${pubTitle(unit.pub, lang)}${unit.year ? `, ${unit.year}` : ""}` : "",
  });
  const selectedMatches = selected && filtering
    ? new Set((matchedByPub.get(selected.id) || []).map((u) => u.part?.id).filter(Boolean))
    : null;

  // Chips for what is switched on, each removable on its own.
  const chips = [];
  for (const [name, group] of Object.entries(GROUPS)) {
    for (const value of group.values) {
      if (!filters[name].has(value)) continue;
      const label = name === "decades" ? t("docs.decade", { year: value }) : t(`docs.${name}.${value}`);
      const rest = new Set(filters[name]);
      rest.delete(value);
      chips.push({ key: `${name}-${value}`, label, remove: () => changeFilters({ ...filters, [name]: rest }) });
    }
  }
  if (filters.vietnam) chips.push({ key: "vietnam", label: t("docs.vietnam_only"), remove: () => changeFilters({ ...filters, vietnam: false }) });

  const resultText = view === "publications"
    ? t("docs.results_pubs", { count: shownPublications.length, files: matched.length })
    : t("docs.results_units", { count: shownUnits.length });

  // A link such as /tai-lieu#he-gen scrolls to its section once the page is drawn.
  const { hash, pathname } = useLocation();
  useEffect(() => {
    if (!hash) return undefined;
    const timer = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
    return () => clearTimeout(timer);
  }, [hash, pathname]);

  const tabClass = (active) => `px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${active ? "bg-white text-primary shadow-sm" : "text-gray-600 hover:text-primary"}`;

  return (
    <AnimatedPage className="pb-20">
      <PageHeader eyebrow={t("docs.eyebrow")} title={t("docs.title")} description={t("docs.desc")} />

      <div className="max-w-[1600px] mx-auto px-6 lg:px-8 mt-10">
        <div className={`grid gap-6 ${filtersOpen ? "lg:grid-cols-[280px_minmax(0,1fr)]" : ""}`}>
          {filtersOpen && (
            <aside className="lg:sticky lg:top-28 lg:self-start lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto custom-scrollbar" aria-label={t("docs.filters")}>
              <LibraryFilters filters={filters} setFilters={changeFilters} counts={counts} onReset={reset} />
            </aside>
          )}

          <div className="min-w-0">
            <div className="flex flex-col sm:flex-row gap-3">
              <form role="search" onSubmit={(e) => e.preventDefault()} className="relative flex-1">
                <label htmlFor="docs-search" className="sr-only">{t("docs.search_label")}</label>
                <FaSearch className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" aria-hidden="true" />
                <input
                  id="docs-search"
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setLimit(PAGE_SIZE);
                  }}
                  placeholder={t("docs.search_placeholder")}
                  className="w-full rounded-xl border border-gray-200 bg-white py-3 pl-11 pr-4 text-gray-800 shadow-sm focus:border-primary focus:outline-none"
                />
              </form>
              <button
                type="button"
                onClick={() => setFiltersOpen((o) => !o)}
                aria-expanded={filtersOpen}
                className={`shrink-0 inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold shadow-sm transition-colors ${filtersOpen ? "border-primary/40 bg-green-50 text-primary" : "border-gray-200 bg-white text-primary hover:border-primary/40"}`}
              >
                <RiFilter3Line className="text-lg" aria-hidden="true" />
                {filtersOpen ? t("docs.hide_filters") : t("docs.show_filters")}
                {activeCount(filters) > 0 && (
                  <span className="rounded bg-primary px-2 py-0.5 text-xs text-white">{activeCount(filters)}</span>
                )}
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <div role="group" aria-label={t("docs.view")} className="inline-flex rounded-xl bg-gray-100 p-1">
                <button type="button" aria-pressed={view === "publications"} onClick={() => setView("publications")} className={tabClass(view === "publications")}>
                  {t("docs.view_publications")}
                </button>
                <button type="button" aria-pressed={view === "units"} onClick={() => setView("units")} className={tabClass(view === "units")}>
                  {t("docs.view_units")}
                </button>
              </div>
              <label className="ml-auto inline-flex items-center gap-2 text-sm text-gray-600">
                {t("docs.sort")}
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-800 focus:border-primary focus:outline-none"
                >
                  {SORTS.map((name) => <option key={name} value={name}>{t(`docs.sorts.${name}`)}</option>)}
                </select>
              </label>
            </div>

            {chips.length > 0 && (
              <ul className="mt-4 flex flex-wrap items-center gap-2" aria-label={t("docs.active_filters")}>
                {chips.map((chip) => (
                  <li key={chip.key}>
                    <button
                      type="button"
                      onClick={chip.remove}
                      className="inline-flex items-center gap-1.5 rounded bg-gray-100 px-3 py-1 text-sm font-semibold text-primary hover:bg-gray-200"
                      aria-label={t("docs.remove_filter", { name: chip.label })}
                    >
                      {chip.label} <FaTimes className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </li>
                ))}
                <li>
                  <button type="button" onClick={reset} className="text-sm font-semibold text-gray-500 hover:text-primary hover:underline">
                    {t("docs.reset")}
                  </button>
                </li>
              </ul>
            )}

            <p role="status" className="mt-5 mb-4 text-sm font-semibold text-gray-600">{resultText}</p>

            {!filtering && view === "publications" && (
              <FeaturedStrip publications={featured} onSelect={setSelected} lang={lang} t={t} />
            )}

            {view === "publications" && matched.length > 0 && (
              <nav aria-label={t("docs.jump_to")} className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className="text-gray-600">{t("docs.jump_to")}</span>
                {TYPES.filter((type) => shownPublications.some((pub) => pub.type === type)).map((type) => (
                  <a key={type} href={`#type-${type}`} className="font-semibold text-primary hover:underline">
                    {t(`docs.types.${type}`)} ({shownPublications.filter((pub) => pub.type === type).length})
                  </a>
                ))}
              </nav>
            )}

            {matched.length === 0 ? (
              <div className="py-16 text-center">
                <p className="text-gray-500">{t("docs.no_result")}</p>
                <button type="button" onClick={reset} className="mt-3 text-sm font-semibold text-primary hover:underline">{t("docs.reset")}</button>
              </div>
            ) : view === "publications" ? (
              <>
                {TYPES.map((type) => {
                  const group = shownPublications.filter((pub) => pub.type === type);
                  if (!group.length) return null;
                  return (
                    <section key={type} aria-labelledby={`type-${type}`} className="mb-8 scroll-mt-28">
                      <h2 id={`type-${type}`} className="mb-3 flex items-baseline gap-2 text-lg font-bold text-gray-900">
                        {t(`docs.types.${type}`)}
                        <span className="text-sm font-semibold text-gray-500">{group.length}</span>
                      </h2>
                      <ul className={type === "article"
                        ? "divide-y divide-gray-200 rounded-md border border-gray-300 bg-white"
                        : `grid grid-cols-1 md:grid-cols-2 gap-4 ${filtersOpen ? "2xl:grid-cols-3" : "xl:grid-cols-3"}`}>
                        {group.map((pub) => (
                          <PublicationCard
                            key={pub.id}
                            pub={pub}
                            compact={type === "article"}
                            matches={filtering ? matchedByPub.get(pub.id) : null}
                            onSelect={setSelected}
                            onOpenUnit={openUnit}
                          />
                        ))}
                      </ul>
                    </section>
                  );
                })}
              </>
            ) : (
              <>
                <ul className="flex flex-col gap-2">
                  {shownUnits.slice(0, limit).map((unit) => (
                    <UnitRow key={unit.key} unit={unit} onOpen={openUnit} onSelectPub={setSelected} />
                  ))}
                </ul>
                {shownUnits.length > limit && (
                  <div className="mt-6 text-center">
                    <button
                      type="button"
                      onClick={() => setLimit((n) => n + PAGE_SIZE)}
                      className="rounded-md border border-gray-300 bg-white px-6 py-2.5 text-sm font-semibold text-gray-700 hover:border-primary/40 hover:text-primary"
                    >
                      {t("docs.more", { shown: Math.min(limit, shownUnits.length), total: shownUnits.length })}
                    </button>
                  </div>
                )}
              </>
            )}

            <p className="mt-10 text-sm text-gray-500 leading-relaxed">
              {t("docs.source_note")}{" "}
              <a href={library.source} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">
                {t("docs.source_link")}
              </a>
            </p>
          </div>
        </div>
      </div>

      <GenomicsReferences />

      <AnimatePresence>
        {selected && (
          <PublicationDetail
            key={selected.id}
            pub={selected}
            matchIds={selectedMatches}
            paused={Boolean(reading)}
            onOpen={setReading}
            onClose={closeDetail}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {reading && <DocumentViewer key="reader" doc={reading} onClose={closeReader} />}
      </AnimatePresence>
    </AnimatedPage>
  );
}
