import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FaChevronDown } from "react-icons/fa";
import { RiFilter3Line } from "react-icons/ri";
import RangeFilter from "./RangeFilter";
import { REGIONS, STARCH_DOMAIN, YEAR_DOMAIN, YIELD_DOMAIN } from "./varietyUtils";

function Section({ title, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-t border-gray-100 first:border-t-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left font-semibold text-gray-900 hover:text-primary transition-colors"
      >
        {title}
        <FaChevronDown className={`text-xs text-gray-500 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && <div className="px-5 pb-5">{children}</div>}
    </div>
  );
}

function Checkbox({ checked, onChange, label, count }) {
  return (
    <label className="flex items-center gap-3 py-1.5 cursor-pointer group">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="w-[18px] h-[18px] rounded border-gray-300 accent-primary cursor-pointer"
      />
      <span className="text-sm text-gray-700 group-hover:text-gray-900">{label}</span>
      {count !== undefined && <span className="text-sm text-gray-500 tabular-nums">({count})</span>}
    </label>
  );
}

export default function FilterPanel({ filters, setFilters, regionCounts, savedCount, sourcedCount, onReset }) {
  const { t } = useTranslation();
  const update = (key) => (value) => setFilters((f) => ({ ...f, [key]: value }));

  const toggleRegion = (region) =>
    setFilters((f) => {
      const regions = new Set(f.regions);
      if (regions.has(region)) regions.delete(region);
      else regions.add(region);
      return { ...f, regions };
    });

  return (
    <div className="rounded-2xl border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-100">
        <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900">
          <RiFilter3Line className="text-xl text-primary" aria-hidden="true" />
          {t("var_ui.filters_title")}
        </h2>
        <button type="button" onClick={onReset} className="text-sm font-semibold text-primary hover:underline">
          {t("var_ui.reset")}
        </button>
      </div>

      <Section title={t("var_ui.filter_region")}>
        {REGIONS.map((region) => (
          <Checkbox
            key={region}
            checked={filters.regions.has(region)}
            onChange={() => toggleRegion(region)}
            label={t(`var_ui.region_${region}`)}
            count={regionCounts[region]}
          />
        ))}
      </Section>

      <Section title={t("var_ui.filter_starch")}>
        <RangeFilter label={t("var_ui.filter_starch")} domain={STARCH_DOMAIN}
          value={filters.starch} onChange={update("starch")} />
      </Section>

      <Section title={t("var_ui.filter_yield")}>
        <RangeFilter label={t("var_ui.filter_yield")} domain={YIELD_DOMAIN}
          value={filters.yield} onChange={update("yield")} />
      </Section>

      <Section title={t("var_ui.filter_year")} defaultOpen={false}>
        <RangeFilter label={t("var_ui.filter_year")} domain={YEAR_DOMAIN}
          value={filters.year} onChange={update("year")} />
        <p className="mt-3 text-xs text-gray-500">{t("var_ui.filter_year_note")}</p>
      </Section>

      <Section title={t("var_ui.filter_saved_title")} defaultOpen={false}>
        <Checkbox
          checked={filters.savedOnly}
          onChange={(e) => update("savedOnly")(e.target.checked)}
          label={t("var_ui.filter_saved")}
          count={savedCount}
        />
      </Section>

      <Section title={t("var_ui.filter_sourced_title")} defaultOpen={false}>
        <Checkbox
          checked={filters.sourcedOnly}
          onChange={(e) => update("sourcedOnly")(e.target.checked)}
          label={t("var_ui.filter_sourced")}
          count={sourcedCount}
        />
        <p className="mt-3 text-xs text-gray-500">{t("var_ui.filter_sourced_note")}</p>
      </Section>
    </div>
  );
}
