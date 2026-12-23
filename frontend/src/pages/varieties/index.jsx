import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { FaDatabase, FaFlask, FaGlobeAsia, FaSearch, FaSeedling, FaTable, FaThLarge, FaTimes } from "react-icons/fa";
import { RiEqualizerLine } from "react-icons/ri";
import { useTranslation } from "react-i18next";
import { cassavaVarieties as viVarieties } from "../../data/cassavaVarieties";
import { cassavaVarieties as enVarieties } from "../../data/cassavaVarieties_en";
import AnimatedPage from "../../components/common/AnimatedPage";
import PageHeader from "../../components/common/PageHeader";
import StatTiles from "../../components/common/StatTiles";
import CompareModal from "./CompareModal";
import { ILLUSTRATION_CREDITS } from "./varietyUtils";
import FilterPanel from "./FilterPanel";
import Pagination from "./Pagination";
import VarietyCard from "./VarietyCard";
import VarietyDetail from "./VarietyDetail";
import {
  COMPARE_MAX,
  PAGE_SIZE,
  REGIONS,
  REGION_STYLES,
  SCIENTIFIC_NAME,
  SORTERS,
  STARCH_DOMAIN,
  YEAR_DOMAIN,
  YIELD_DOMAIN,
  formatNumber,
  formatRange,
  compact,
  hasEvidence,
  normalize,
  overlaps,
  parseRange,
  parseYear,
  regionOf,
} from "./varietyUtils";

const SAVED_KEY = "cassava_saved_varieties";

const defaultFilters = () => ({
  regions: new Set(),
  starch: [...STARCH_DOMAIN],
  yield: [...YIELD_DOMAIN],
  year: [...YEAR_DOMAIN],
  savedOnly: false,
  sourcedOnly: false,
});

const isFullRange = (value, domain) => value[0] === domain[0] && value[1] === domain[1];

function loadSaved() {
  try {
    const ids = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
    return new Set(Array.isArray(ids) ? ids.filter(Number.isInteger) : []);
  } catch {
    return new Set();
  }
}

export default function Varieties() {
  const { t, i18n } = useTranslation();
  const [searchParams] = useSearchParams();
  const [searchTerm, setSearchTerm] = useState(searchParams.get("q") || "");
  const [filters, setFilters] = useState(defaultFilters);
  const [sortKey, setSortKey] = useState("featured");
  const [view, setView] = useState("grid");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [compareIds, setCompareIds] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [saved, setSaved] = useState(loadSaved);
  const [filtersOpen, setFiltersOpen] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  const resultsRef = useRef(null);

  const varieties = i18n.language === "en" ? enVarieties : viVarieties;
  const sourcedCount = useMemo(() => varieties.filter(hasEvidence).length, [varieties]);

  useEffect(() => {
    localStorage.setItem(SAVED_KEY, JSON.stringify([...saved]));
  }, [saved]);

  const stats = useMemo(() => ({
    total: varieties.length,
    regions: new Set(varieties.map(regionOf)).size,
    maxStarch: Math.max(...varieties.map((v) => parseRange(v.starch).hi)),
    maxYield: Math.max(...varieties.map((v) => parseRange(v.yield).hi)),
  }), [varieties]);

  // Everything except the region filter, so region counts reflect the other filters.
  const preRegion = useMemo(() => {
    const query = normalize(searchTerm.trim());
    const yearFull = isFullRange(filters.year, YEAR_DOMAIN);
    return varieties.filter((v) => {
      if (query && !compact(v.name).includes(compact(query)) && ![v.origin, v.creator, v.characteristics].some((field) => normalize(field).includes(query))) return false;
      if (!overlaps(parseRange(v.starch), filters.starch)) return false;
      if (!overlaps(parseRange(v.yield), filters.yield)) return false;
      if (!yearFull) {
        const year = parseYear(v.year);
        if (year === null || year < filters.year[0] || year > filters.year[1]) return false;
      }
      if (filters.savedOnly && !saved.has(v.id)) return false;
      if (filters.sourcedOnly && !hasEvidence(v)) return false;
      return true;
    });
  }, [varieties, searchTerm, filters, saved]);

  const regionCounts = useMemo(() => {
    const counts = Object.fromEntries(REGIONS.map((r) => [r, 0]));
    preRegion.forEach((v) => { counts[regionOf(v)] += 1; });
    return counts;
  }, [preRegion]);

  const visible = useMemo(() => {
    const list = filters.regions.size ? preRegion.filter((v) => filters.regions.has(regionOf(v))) : preRegion;
    return [...list].sort(SORTERS[sortKey]);
  }, [preRegion, filters.regions, sortKey]);

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageItems = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const activeFilterCount =
    filters.regions.size +
    (isFullRange(filters.starch, STARCH_DOMAIN) ? 0 : 1) +
    (isFullRange(filters.yield, YIELD_DOMAIN) ? 0 : 1) +
    (isFullRange(filters.year, YEAR_DOMAIN) ? 0 : 1) +
    (filters.savedOnly ? 1 : 0) +
    (filters.sourcedOnly ? 1 : 0);
  const hasFilters = Boolean(searchTerm) || activeFilterCount > 0;

  const changeFilters = useCallback((updater) => { setFilters(updater); setPage(1); }, []);
  const resetFilters = () => { setFilters(defaultFilters()); setSearchTerm(""); setPage(1); };

  const goToPage = (next) => {
    setPage(next);
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Detail navigation runs over the whole filtered list, not just the current page.
  const selectedIndex = visible.findIndex((v) => v.id === selectedId);
  const selected = selectedIndex >= 0 ? visible[selectedIndex] : null;
  const closeDetail = useCallback(() => setSelectedId(null), []);
  const step = useCallback((delta) => {
    if (selectedIndex < 0 || visible.length === 0) return;
    setSelectedId(visible[(selectedIndex + delta + visible.length) % visible.length].id);
  }, [selectedIndex, visible]);
  const showPrev = useCallback(() => step(-1), [step]);
  const showNext = useCallback(() => step(1), [step]);

  const toggleSave = (id) => setSaved((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });

  const toggleCompare = (id) => setCompareIds((prev) => {
    if (prev.includes(id)) return prev.filter((x) => x !== id);
    return prev.length >= COMPARE_MAX ? prev : [...prev, id];
  });
  const compared = compareIds.map((id) => varieties.find((v) => v.id === id)).filter(Boolean);
  const closeCompare = useCallback(() => setCompareOpen(false), []);
  const removeFromCompare = useCallback((id) => setCompareIds((prev) => prev.filter((x) => x !== id)), []);

  const statTiles = [
    { icon: FaDatabase, value: stats.total, label: t("var_ui.stat_varieties") },
    { icon: FaGlobeAsia, value: stats.regions, label: t("var_ui.stat_regions") },
    { icon: FaFlask, value: `${formatNumber(stats.maxStarch, i18n.language)} %`, label: t("var_ui.stat_max_starch") },
    { icon: FaSeedling, value: `${formatNumber(stats.maxYield, i18n.language)} ${t("var_ui.unit_yield")}`, label: t("var_ui.stat_max_yield") },
  ];

  return (
    <AnimatedPage className={compared.length ? "pb-36" : "pb-20"}>
      {/* Header */}
      <PageHeader
        eyebrow={t("var_ui.eyebrow")}
        title={t("var_ui.hero_title")}
        subtitle={SCIENTIFIC_NAME}
        description={t("var_ui.hero_desc")}
        image="/images/about_biology.webp"
      >
        <StatTiles className="mt-8" items={statTiles} />
      </PageHeader>

      {/* Filters + results */}
      <section className="max-w-[1600px] mx-auto px-6 lg:px-8 pt-8 scroll-mt-20" ref={resultsRef}>
        <div className={`grid gap-6 ${filtersOpen ? "lg:grid-cols-[300px_minmax(0,1fr)]" : ""}`}>
          {filtersOpen && (
            <aside className="lg:sticky lg:top-28 lg:self-start" aria-label={t("var_ui.filters_title")}>
              <FilterPanel
                filters={filters}
                setFilters={changeFilters}
                regionCounts={regionCounts}
                savedCount={saved.size}
                sourcedCount={sourcedCount}
                onReset={resetFilters}
              />
            </aside>
          )}

          <div className="min-w-0">
            {/* Search */}
            <div className="flex flex-col sm:flex-row gap-3">
              <form role="search" onSubmit={(e) => e.preventDefault()}
                className="flex-1 flex items-center gap-2 rounded-xl border border-gray-200 bg-white p-1.5 pl-4 shadow-sm focus-within:ring-4 focus-within:ring-primary/15 focus-within:border-primary transition">
                <FaSearch className="shrink-0 text-gray-500" aria-hidden="true" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
                  placeholder={t("var_ui.search_ph")}
                  aria-label={t("var_ui.search_ph")}
                  className="min-w-0 flex-1 bg-transparent py-1.5 text-gray-800 placeholder:text-gray-500 focus:outline-none"
                />
                {searchTerm && (
                  <button type="button" onClick={() => setSearchTerm("")} aria-label={t("var_ui.clear_search")}
                    className="shrink-0 w-8 h-8 rounded-full text-gray-500 hover:text-gray-700 hover:bg-gray-100 flex items-center justify-center">
                    <FaTimes className="text-sm" />
                  </button>
                )}
                <button type="submit" className="shrink-0 rounded-lg bg-primary px-4 sm:px-5 py-2 text-sm font-semibold text-white hover:bg-primary-dark transition-colors">
                  {t("var_ui.search_btn")}
                </button>
              </form>
              <button
                type="button"
                onClick={() => setFiltersOpen((o) => !o)}
                aria-expanded={filtersOpen}
                className={`shrink-0 inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold shadow-sm transition-colors ${filtersOpen ? "border-primary/40 bg-green-50 text-primary" : "border-gray-200 bg-white text-primary hover:border-primary/40"}`}
              >
                <RiEqualizerLine className="text-lg" aria-hidden="true" />
                {t("var_ui.advanced")}
                {activeFilterCount > 0 && (
                  <span className="min-w-5 h-5 px-1.5 rounded-full bg-primary text-white text-xs flex items-center justify-center tabular-nums">{activeFilterCount}</span>
                )}
              </button>
            </div>

            {/* Result bar */}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <p className="font-bold text-gray-900 tabular-nums" aria-live="polite">{t("var_ui.results", { count: visible.length })}</p>
              <div className="ml-auto flex items-center gap-3">
                <label className="flex items-center gap-2 text-sm text-gray-600">
                  <span className="hidden sm:inline">{t("var_ui.sort_label")}:</span>
                  <select value={sortKey} onChange={(e) => { setSortKey(e.target.value); setPage(1); }}
                    className="rounded-lg border border-gray-200 bg-white px-3 py-2 font-medium text-gray-800 focus:outline-none focus:ring-4 focus:ring-primary/15 focus:border-primary">
                    <option value="featured">{t("var_ui.sort_featured")}</option>
                    <option value="name">{t("var_ui.sort_name")}</option>
                    <option value="starch">{t("var_ui.sort_starch")}</option>
                    <option value="yield">{t("var_ui.sort_yield")}</option>
                    <option value="year">{t("var_ui.sort_year")}</option>
                  </select>
                </label>
                <div className="flex gap-1" role="group" aria-label={t("var_ui.view_label")}>
                  {[["grid", FaThLarge, t("var_ui.view_grid")], ["table", FaTable, t("var_ui.view_table")]].map(([key, Icon, label]) => (
                    <button key={key} type="button" onClick={() => setView(key)} aria-pressed={view === key} title={label}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${view === key ? "bg-green-50 text-primary" : "text-gray-600 hover:bg-gray-100"}`}>
                      <Icon aria-hidden="true" /> <span className="hidden sm:inline">{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Results */}
            <div className="mt-5">
              {visible.length === 0 ? (
                <div className="text-center py-24 rounded-2xl border border-dashed border-gray-200 bg-white">
                  <p className="text-base md:text-lg text-gray-500 font-medium">{t("var_ui.no_result")}</p>
                  {hasFilters && (
                    <button type="button" onClick={resetFilters} className="mt-4 rounded-full bg-primary text-white px-5 py-2.5 font-semibold hover:bg-primary-dark transition-colors">
                      {t("var_ui.clear_filters")}
                    </button>
                  )}
                </div>
              ) : view === "grid" ? (
                <ul className={`grid grid-cols-1 md:grid-cols-2 gap-5 ${filtersOpen ? "2xl:grid-cols-3" : "xl:grid-cols-3"}`}>
                  {pageItems.map((variety) => (
                    <li key={variety.id}>
                      <VarietyCard
                        variety={variety}
                        onOpen={() => setSelectedId(variety.id)}
                        compared={compareIds.includes(variety.id)}
                        compareFull={compareIds.length >= COMPARE_MAX}
                        onToggleCompare={() => toggleCompare(variety.id)}
                        saved={saved.has(variety.id)}
                        onToggleSave={() => toggleSave(variety.id)}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <VarietyTable
                  varieties={pageItems}
                  onOpen={setSelectedId}
                  compareIds={compareIds}
                  onToggleCompare={toggleCompare}
                />
              )}
            </div>

            <Pagination page={currentPage} pageCount={pageCount} onChange={goToPage} />
            <p className="mt-6 text-center text-xs text-gray-500">
              {t("var_ui.photo_credits", {
                authors: ILLUSTRATION_CREDITS.map((c) => `${c.author} ${c.license}`).join(", "),
              })}
            </p>
          </div>
        </div>
      </section>

      {/* Compare tray */}
      <AnimatePresence>
        {compared.length > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }}
            className="fixed bottom-4 inset-x-4 z-40 mx-auto max-w-3xl rounded-2xl bg-gray-900 text-white shadow-2xl px-4 sm:px-5 py-3 flex flex-wrap items-center gap-3"
          >
            <span className="text-sm font-semibold whitespace-nowrap">{t("var_ui.compare_selected", { count: compared.length, max: COMPARE_MAX })}</span>
            <div className="flex flex-wrap gap-1.5 flex-1 min-w-0">
              {compared.map((v) => (
                <span key={v.id} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 pl-3 pr-1 py-1 text-sm">
                  {v.name}
                  <button type="button" onClick={() => removeFromCompare(v.id)} aria-label={`${t("var_ui.compare_remove")}: ${v.name}`}
                    className="w-5 h-5 rounded-full flex items-center justify-center hover:bg-white/20">
                    <FaTimes className="text-xs" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <button type="button" onClick={() => setCompareIds([])} className="px-3 py-2 text-sm font-semibold text-white/70 hover:text-white">
                {t("var_ui.compare_clear")}
              </button>
              <button
                type="button"
                onClick={() => setCompareOpen(true)}
                disabled={compared.length < 2}
                title={compared.length < 2 ? t("var_ui.compare_min") : undefined}
                className="rounded-lg bg-white px-4 py-2 text-sm font-bold text-primary hover:bg-green-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {t("var_ui.compare")}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selected && (
          <VarietyDetail
            key="detail"
            variety={selected}
            position={selectedIndex + 1}
            total={visible.length}
            onClose={closeDetail}
            onPrev={showPrev}
            onNext={showNext}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {compareOpen && compared.length >= 2 && (
          <CompareModal key="compare" varieties={compared} onClose={closeCompare} onRemove={removeFromCompare} />
        )}
      </AnimatePresence>
    </AnimatedPage>
  );
}

function VarietyTable({ varieties, onOpen, compareIds, onToggleCompare }) {
  const { t, i18n } = useTranslation();
  const full = compareIds.length >= COMPARE_MAX;
  return (
    <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
          <tr>
            <th scope="col" className="pl-5 py-3 w-10"><span className="sr-only">{t("var_ui.compare_select")}</span></th>
            <th scope="col" className="px-5 py-3">{t("var_ui.col_variety")}</th>
            <th scope="col" className="px-5 py-3">{t("var_ui.col_region")}</th>
            <th scope="col" className="px-5 py-3 text-right">{t("var_ui.col_year")}</th>
            <th scope="col" className="px-5 py-3 text-right">{t("var_ui.col_starch")}</th>
            <th scope="col" className="px-5 py-3 text-right">{t("var_ui.col_yield")}</th>
            <th scope="col" className="px-5 py-3">{t("var_ui.col_creator")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {varieties.map((variety) => {
            const region = regionOf(variety);
            const checked = compareIds.includes(variety.id);
            return (
              <tr key={variety.id} onClick={() => onOpen(variety.id)} className={`cursor-pointer transition-colors ${checked ? "bg-green-50/70" : "hover:bg-green-50/50"}`}>
                <td className="pl-5 py-3" onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" checked={checked} disabled={full && !checked} onChange={() => onToggleCompare(variety.id)}
                    aria-label={`${t("var_ui.compare_select")}: ${variety.name}`}
                    className="w-4 h-4 accent-primary cursor-pointer disabled:cursor-not-allowed" />
                </td>
                <td className="px-5 py-3">
                  <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(variety.id); }}
                    className="font-bold text-gray-900 hover:text-primary text-left focus:outline-none focus-visible:underline">
                    {variety.name}
                  </button>
                </td>
                <td className="px-5 py-3 whitespace-nowrap">
                  <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${REGION_STYLES[region]}`}>
                    {t(`var_ui.region_${region}`)}
                  </span>
                </td>
                <td className="px-5 py-3 text-right tabular-nums text-gray-700 whitespace-nowrap">
                  {variety.year === "N/A" ? t("var_ui.year_unknown") : variety.year}
                </td>
                <td className="px-5 py-3 text-right tabular-nums font-semibold text-gray-900 whitespace-nowrap">{formatRange(parseRange(variety.starch), i18n.language)}</td>
                <td className="px-5 py-3 text-right tabular-nums font-semibold text-gray-900 whitespace-nowrap">{formatRange(parseRange(variety.yield), i18n.language)}</td>
                <td className="px-5 py-3 text-gray-600 min-w-[240px]">{variety.creator}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
