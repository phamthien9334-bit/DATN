import { useTranslation } from "react-i18next";

// Min/max slider with matching number inputs. `value` is [min, max] inside `domain`.
export default function RangeFilter({ label, domain, step = 1, value, onChange }) {
  const { t } = useTranslation();
  const [lo, hi] = value;
  const [min, max] = domain;
  const pct = (v) => ((v - min) / (max - min)) * 100;

  const clamp = (v) => Math.min(max, Math.max(min, v));
  const setLo = (v) => {
    if (!Number.isFinite(v)) return;
    onChange([Math.min(clamp(v), hi), hi]);
  };
  const setHi = (v) => {
    if (!Number.isFinite(v)) return;
    onChange([lo, Math.max(clamp(v), lo)]);
  };

  const inputClass =
    "w-full rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-800 tabular-nums focus:outline-none focus:ring-4 focus:ring-primary/15 focus:border-primary";

  return (
    <div className="px-1">
      <div className="relative h-5">
        <div className="absolute top-1/2 -translate-y-1/2 inset-x-0 h-1.5 rounded-full bg-gray-200" />
        <div
          className="absolute top-1/2 -translate-y-1/2 h-1.5 rounded-full bg-primary"
          style={{ left: `${pct(lo)}%`, right: `${100 - pct(hi)}%` }}
        />
        <input
          type="range" className="dual-range" min={min} max={max} step={step} value={lo}
          // Keep the min thumb on top when both meet at the right end, or it can't be dragged back.
          style={{ zIndex: pct(lo) > 90 ? 3 : 1 }}
          onChange={(e) => setLo(Number(e.target.value))}
          aria-label={`${label}: ${t("var_ui.filter_min")}`}
        />
        <input
          type="range" className="dual-range" min={min} max={max} step={step} value={hi} style={{ zIndex: 2 }}
          onChange={(e) => setHi(Number(e.target.value))}
          aria-label={`${label}: ${t("var_ui.filter_max")}`}
        />
      </div>
      <div className="mt-3 flex items-center gap-3">
        <input
          type="number" className={inputClass} min={min} max={hi} step={step} value={lo}
          onChange={(e) => setLo(Number(e.target.value))}
          aria-label={`${label}: ${t("var_ui.filter_min")}`}
        />
        <span className="text-gray-400" aria-hidden="true">–</span>
        <input
          type="number" className={inputClass} min={lo} max={max} step={step} value={hi}
          onChange={(e) => setHi(Number(e.target.value))}
          aria-label={`${label}: ${t("var_ui.filter_max")}`}
        />
      </div>
    </div>
  );
}
