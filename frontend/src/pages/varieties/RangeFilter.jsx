import { useTranslation } from "react-i18next";

// Min and max number inputs. `value` is [min, max] inside `domain`.
// A value is applied on blur or Enter, so typing "2" on the way to "25"
// does not move the other end.
export default function RangeFilter({ label, domain, value, onChange }) {
  const { t, i18n } = useTranslation();
  const show = (v) => (i18n.language === "en" ? String(v) : String(v).replace(".", ","));
  const [lo, hi] = value;
  const [min, max] = domain;

  const clamp = (v) => Math.min(max, Math.max(min, v));
  // Apply what was typed, clamped to the domain and the other end, and show
  // the applied number in the box.
  const commit = (end, input) => {
    const typed = Number(input.value.trim().replace(",", "."));
    const current = end === "lo" ? lo : hi;
    let next = input.value.trim() === "" || !Number.isFinite(typed) ? current : clamp(typed);
    next = end === "lo" ? Math.min(next, hi) : Math.max(next, lo);
    input.value = show(next);
    if (next !== current) onChange(end === "lo" ? [next, hi] : [lo, next]);
  };

  const inputClass =
    "w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 tabular-nums focus:outline-none focus:ring-4 focus:ring-primary/15 focus:border-primary";

  const field = (end, current, title) => (
    <label className="flex-1 min-w-0">
      <span className="block mb-1 text-xs text-gray-500">{title}</span>
      <input
        // Remount when the applied value changes, e.g. after a reset or clamp.
        key={`${end}-${current}`}
        type="text" inputMode="decimal" className={inputClass} defaultValue={show(current)}
        placeholder={String(end === "lo" ? min : max)}
        onBlur={(e) => commit(end, e.currentTarget)}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        aria-label={`${label}: ${title}`}
      />
    </label>
  );

  return (
    <div className="px-1">
      <div className="flex items-end gap-3">
        {field("lo", lo, t("var_ui.filter_min"))}
        <span className="pb-2 text-gray-500" aria-hidden="true">-</span>
        {field("hi", hi, t("var_ui.filter_max"))}
      </div>
    </div>
  );
}
