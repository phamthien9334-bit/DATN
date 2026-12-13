import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { FaSearch, FaTimes, FaThLarge, FaTable } from "react-icons/fa";
import { useTranslation } from "react-i18next";
import { cassavaVarieties as viVarieties } from "../../data/cassavaVarieties";
import { cassavaVarieties as enVarieties } from "../../data/cassavaVarieties_en";
import AnimatedPage from "../../components/common/AnimatedPage";
import RangeBar from "./RangeBar";
import VarietyDetail from "./VarietyDetail";
import {
  REGIONS,
  REGION_STYLES,
  SORTERS,
  STARCH_DOMAIN,
  YIELD_DOMAIN,
  formatRange,
  parseCharacteristics,
  parseRange,
  regionOf,
} from "./varietyUtils";

const normalize = (text) => String(text).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");

export default function Varieties() {
  const { t, i18n } = useTranslation();
  const [searchParams] = useSearchParams();
  const [searchTerm, setSearchTerm] = useState(searchParams.get("q") || "");
  const [region, setRegion] = useState("all");
  const [sortKey, setSortKey] = useState("featured");
  const [view, setView] = useState("grid");
  const [selectedId, setSelectedId] = useState(null);

  const varieties = i18n.language === "en" ? enVarieties : viVarieties;

  const stats = useMemo(() => ({
    total: varieties.length,
    regions: new Set(varieties.map(regionOf)).size,
    maxStarch: Math.max(...varieties.map((v) => parseRange(v.starch).hi)),
    maxYield: Math.max(...varieties.map((v) => parseRange(v.yield).hi)),
  }), [varieties]);

  const searched = useMemo(() => {
    const query = normalize(searchTerm.trim());
    if (!query) return varieties;
    return varieties.filter((v) =>
      [v.name, v.origin, v.creator, v.characteristics].some((field) => normalize(field).includes(query)),
    );
  }, [varieties, searchTerm]);

  const regionCounts = useMemo(() => {
    const counts = Object.fromEntries(REGIONS.map((r) => [r, 0]));
    searched.forEach((v) => { counts[regionOf(v)] += 1; });
    return counts;
  }, [searched]);

  const visible = useMemo(() => {
    const list = region === "all" ? searched : searched.filter((v) => regionOf(v) === region);
    return [...list].sort(SORTERS[sortKey]);
  }, [searched, region, sortKey]);

  const selectedIndex = visible.findIndex((v) => v.id === selectedId);
  const selected = selectedIndex >= 0 ? visible[selectedIndex] : null;

  const closeDetail = useCallback(() => setSelectedId(null), []);
  const step = useCallback((delta) => {
    if (selectedIndex < 0 || visible.length === 0) return;
    const next = (selectedIndex + delta + visible.length) % visible.length;
    setSelectedId(visible[next].id);
  }, [selectedIndex, visible]);
  const showPrev = useCallback(() => step(-1), [step]);
  const showNext = useCallback(() => step(1), [step]);

  const hasFilters = searchTerm || region !== "all";
  const clearFilters = () => { setSearchTerm(""); setRegion("all"); };

  return (
    <AnimatedPage className="pb-20">
      {/* Header */}
      <section className="relative overflow-hidden bg-gradient-to-br from-green-50 via-white to-white border-b border-gray-100 pt-36 pb-10">
        <div className="absolute -top-40 -right-40 w-[600px] h-[600px] bg-primary/5 rounded-full blur-3xl pointer-events-none" />
        <div className="relative max-w-[1920px] mx-auto px-6 lg:px-8 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="max-w-3xl">
            <h1 className="text-4xl md:text-5xl font-black text-gray-900 leading-tight">
              {t("var_ui.title_1")} <span className="text-primary">{t("var_ui.title_2")}</span> {t("var_ui.title_3")}
            </h1>
            <p className="mt-4 text-lg text-gray-600 leading-relaxed">{t("var_ui.desc")}</p>
          </motion.div>

          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 lg:min-w-[560px]">
            {[
              [stats.total, t("var_ui.stat_varieties")],
              [stats.regions, t("var_ui.stat_regions")],
              [`${stats.maxStarch}%`, t("var_ui.stat_max_starch")],
              [stats.maxYield, t("var_ui.stat_max_yield"), t("var_ui.unit_yield")],
            ].map(([value, label, unit]) => (
              <div key={label} className="rounded-2xl bg-white border border-gray-100 shadow-sm px-4 py-3">
                <dd className="text-2xl font-black text-primary tabular-nums">
                  {value}{unit && <span className="text-sm font-bold ml-1">{unit}</span>}
                </dd>
                <dt className="text-xs font-medium text-gray-500 mt-0.5">{label}</dt>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Toolbar */}
      <div className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-gray-100">
        <div className="max-w-[1920px] mx-auto px-6 lg:px-8 py-4 flex flex-col gap-3">
          <div className="flex flex-col md:flex-row gap-3 md:items-center">
            <div className="relative flex-1 max-w-xl">
              <FaSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t("var_ui.search_ph")}
                aria-label={t("var_ui.search_ph")}
                className="w-full pl-11 pr-10 py-3 rounded-xl border border-gray-200 bg-white focus:outline-none focus:ring-4 focus:ring-primary/15 focus:border-primary transition"
              />
              {searchTerm && (
                <button type="button" onClick={() => setSearchTerm("")} aria-label={t("var_ui.clear_filters")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 flex items-center justify-center">
                  <FaTimes className="text-sm" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 md:ml-auto">
              <label className="flex items-center gap-2 text-sm text-gray-600">
                <span className="hidden sm:inline font-medium">{t("var_ui.sort_label")}</span>
                <select value={sortKey} onChange={(e) => setSortKey(e.target.value)}
                  className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 font-medium text-gray-800 focus:outline-none focus:ring-4 focus:ring-primary/15 focus:border-primary">
                  <option value="featured">{t("var_ui.sort_featured")}</option>
                  <option value="name">{t("var_ui.sort_name")}</option>
                  <option value="starch">{t("var_ui.sort_starch")}</option>
                  <option value="yield">{t("var_ui.sort_yield")}</option>
                  <option value="year">{t("var_ui.sort_year")}</option>
                </select>
              </label>
              <div className="flex rounded-xl border border-gray-200 p-1 bg-gray-50" role="group" aria-label={t("var_ui.view_grid")}>
                {[["grid", FaThLarge, t("var_ui.view_grid")], ["table", FaTable, t("var_ui.view_table")]].map(([key, Icon, label]) => (
                  <button key={key} type="button" onClick={() => setView(key)} aria-pressed={view === key} title={label}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${view === key ? "bg-white text-primary shadow-sm" : "text-gray-500 hover:text-gray-800"}`}>
                    <Icon aria-hidden="true" /> <span className="hidden sm:inline">{label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 -mb-1">
            {["all", ...REGIONS].map((key) => {
              const count = key === "all" ? searched.length : regionCounts[key];
              const active = region === key;
              return (
                <button key={key} type="button" onClick={() => setRegion(key)} aria-pressed={active}
                  className={`shrink-0 flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold border transition-colors ${active ? "bg-primary text-white border-primary" : "bg-white text-gray-700 border-gray-200 hover:border-primary/50 hover:text-primary"}`}>
                  {t(`var_ui.region_${key}`)}
                  <span className={`tabular-nums text-xs rounded-full px-1.5 ${active ? "bg-white/20" : "bg-gray-100 text-gray-500"}`}>{count}</span>
                </button>
              );
            })}
            <span className="ml-auto shrink-0 pl-4 text-sm text-gray-500 tabular-nums">
              {t("var_ui.showing", { count: visible.length, total: varieties.length })}
            </span>
          </div>
        </div>
      </div>

      {/* Results */}
      <section className="max-w-[1920px] mx-auto px-6 lg:px-8 pt-8">
        {visible.length === 0 ? (
          <div className="text-center py-24">
            <p className="text-xl text-gray-500 font-medium">{t("var_ui.no_result")}</p>
            {hasFilters && (
              <button type="button" onClick={clearFilters} className="mt-4 rounded-full bg-primary text-white px-5 py-2.5 font-semibold hover:bg-primary-dark transition-colors">
                {t("var_ui.clear_filters")}
              </button>
            )}
          </div>
        ) : view === "grid" ? (
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5">
            {visible.map((variety) => (
              <li key={variety.id}>
                <VarietyCard variety={variety} onOpen={() => setSelectedId(variety.id)} />
              </li>
            ))}
          </ul>
        ) : (
          <VarietyTable varieties={visible} onOpen={setSelectedId} />
        )}
        <p className="mt-6 text-xs text-gray-400">{t("var_ui.scale_note", { starch: STARCH_DOMAIN.join("–"), yield: YIELD_DOMAIN.join("–") })}</p>
      </section>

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
    </AnimatedPage>
  );
}

function RegionBadge({ variety }) {
  const { t } = useTranslation();
  const region = regionOf(variety);
  return (
    <span className={`inline-block shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${REGION_STYLES[region]}`}>
      {t(`var_ui.region_${region}`)}
    </span>
  );
}

function VarietyCard({ variety, onOpen }) {
  const { t } = useTranslation();
  const { intro } = useMemo(() => parseCharacteristics(variety.characteristics), [variety]);
  const year = variety.year === "N/A" ? t("var_ui.year_unknown") : variety.year;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group w-full h-full text-left bg-white rounded-2xl border border-gray-200 p-5 flex flex-col gap-3 shadow-sm hover:shadow-xl hover:shadow-primary/10 hover:border-primary/40 hover:-translate-y-0.5 transition-all duration-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/25"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-xl font-black text-gray-900 group-hover:text-primary transition-colors leading-snug">{variety.name}</h3>
        <span className="shrink-0 rounded-lg bg-gray-100 px-2 py-1 text-xs font-semibold text-gray-600 tabular-nums">{year}</span>
      </div>
      <div className="flex items-center gap-2 min-w-0">
        <RegionBadge variety={variety} />
        <span className="text-xs text-gray-500 truncate" title={variety.creator}>{variety.creator}</span>
      </div>
      {intro && <p className="text-sm text-gray-600 leading-relaxed line-clamp-2">{intro}</p>}
      <div className="mt-auto pt-4 border-t border-gray-100 space-y-3">
        <RangeBar label={t("var_ui.lbl_starch")} unit="%" range={parseRange(variety.starch)} domain={STARCH_DOMAIN} barClass="bg-amber-500" />
        <RangeBar label={t("var_ui.lbl_yield")} unit={t("var_ui.unit_yield")} range={parseRange(variety.yield)} domain={YIELD_DOMAIN} barClass="bg-primary-light" />
      </div>
    </button>
  );
}

function VarietyTable({ varieties, onOpen }) {
  const { t } = useTranslation();
  return (
    <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
          <tr>
            <th scope="col" className="px-5 py-3">{t("var_ui.col_variety")}</th>
            <th scope="col" className="px-5 py-3">{t("var_ui.col_region")}</th>
            <th scope="col" className="px-5 py-3 text-right">{t("var_ui.col_year")}</th>
            <th scope="col" className="px-5 py-3 text-right">{t("var_ui.col_starch")}</th>
            <th scope="col" className="px-5 py-3 text-right">{t("var_ui.col_yield")}</th>
            <th scope="col" className="px-5 py-3">{t("var_ui.col_creator")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {varieties.map((variety) => (
            <tr key={variety.id} onClick={() => onOpen(variety.id)} className="cursor-pointer hover:bg-green-50/60 transition-colors">
              <td className="px-5 py-3">
                <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(variety.id); }}
                  className="font-bold text-gray-900 hover:text-primary text-left focus:outline-none focus-visible:underline">
                  {variety.name}
                </button>
              </td>
              <td className="px-5 py-3 whitespace-nowrap"><RegionBadge variety={variety} /></td>
              <td className="px-5 py-3 text-right tabular-nums text-gray-700 whitespace-nowrap">
                {variety.year === "N/A" ? t("var_ui.year_unknown") : variety.year}
              </td>
              <td className="px-5 py-3 text-right tabular-nums font-semibold text-gray-900 whitespace-nowrap">{formatRange(parseRange(variety.starch))}</td>
              <td className="px-5 py-3 text-right tabular-nums font-semibold text-gray-900 whitespace-nowrap">{formatRange(parseRange(variety.yield))}</td>
              <td className="px-5 py-3 text-gray-600 min-w-[240px]">{variety.creator}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
