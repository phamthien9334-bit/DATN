import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FaChevronDown } from "react-icons/fa";
import { RiFilter3Line } from "react-icons/ri";
import { COUNTRIES, DECADES, LANGUAGES, TOPICS, TYPES } from "./libraryUtils";

function Section({ title, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-t border-gray-100 first:border-t-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-5 py-3.5 text-left font-semibold text-gray-900 hover:text-primary transition-colors"
      >
        {title}
        <FaChevronDown className={`text-xs text-gray-500 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && <div className="px-5 pb-4">{children}</div>}
    </div>
  );
}

function Checkbox({ checked, onChange, label, count }) {
  const empty = count === 0 && !checked;
  return (
    <label className={`flex items-center gap-3 py-1 cursor-pointer group ${empty ? "opacity-50" : ""}`}>
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="w-[18px] h-[18px] shrink-0 rounded border-gray-300 accent-primary cursor-pointer"
      />
      <span className="flex-1 text-sm text-gray-700 group-hover:text-gray-900">{label}</span>
      {count !== undefined && <span className="text-sm text-gray-500 tabular-nums">{count}</span>}
    </label>
  );
}

// counts: { types: {book: 3, …}, topics: {…}, … } for the current search and other filters.
export default function LibraryFilters({ filters, setFilters, counts, onReset }) {
  const { t } = useTranslation();

  const toggle = (group, value) =>
    setFilters((f) => {
      const next = new Set(f[group]);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return { ...f, [group]: next };
    });

  const group = (name, values, label) =>
    values.map((value) => (
      <Checkbox
        key={value}
        checked={filters[name].has(value)}
        onChange={() => toggle(name, value)}
        label={label(value)}
        count={counts[name][value] ?? 0}
      />
    ));

  return (
    <div className="rounded-2xl border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-100">
        <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900">
          <RiFilter3Line className="text-xl text-primary" aria-hidden="true" />
          {t("docs.filters")}
        </h2>
        <button type="button" onClick={onReset} className="text-sm font-semibold text-primary hover:underline">
          {t("docs.reset")}
        </button>
      </div>

      <div className="px-5 py-3 border-b border-gray-100">
        <Checkbox
          checked={filters.vietnam}
          onChange={(e) => setFilters((f) => ({ ...f, vietnam: e.target.checked }))}
          label={t("docs.vietnam_only")}
          count={counts.vietnam}
        />
      </div>

      <Section title={t("docs.filter_type")}>
        {group("types", TYPES, (v) => t(`docs.types.${v}`))}
      </Section>
      <Section title={t("docs.filter_topic")}>
        {group("topics", TOPICS, (v) => t(`docs.topics.${v}`))}
      </Section>
      <Section title={t("docs.filter_decade")}>
        {group("decades", DECADES, (v) => t("docs.decade", { year: v }))}
      </Section>
      <Section title={t("docs.filter_country")} defaultOpen={false}>
        {group("countries", COUNTRIES, (v) => t(`docs.countries.${v}`))}
      </Section>
      <Section title={t("docs.filter_language")} defaultOpen={false}>
        {group("languages", LANGUAGES, (v) => t(`docs.languages.${v}`))}
      </Section>
    </div>
  );
}
