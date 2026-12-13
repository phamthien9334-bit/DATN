import { formatRange } from "./varietyUtils";

// A low–high range drawn on a fixed scale, so bars on different varieties
// can be compared at a glance.
export default function RangeBar({ label, unit, range, domain, barClass, size = "sm" }) {
  const [min, max] = domain;
  const clamp = (v) => Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100));
  const left = clamp(range.lo);
  const width = Math.max(clamp(range.hi) - left, 2);
  const valueText = `${formatRange(range)} ${unit}`;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 mb-1.5">
        <span className={`font-semibold text-gray-500 ${size === "lg" ? "text-sm" : "text-xs"}`}>{label}</span>
        <span className={`font-bold text-gray-900 tabular-nums ${size === "lg" ? "text-lg" : "text-sm"}`}>{valueText}</span>
      </div>
      <div
        className={`relative w-full rounded-full bg-gray-100 ${size === "lg" ? "h-3" : "h-2"}`}
        role="img"
        aria-label={label ? `${label}: ${valueText}` : valueText}
      >
        <div className={`absolute inset-y-0 rounded-full ${barClass}`} style={{ left: `${left}%`, width: `${width}%` }} />
      </div>
      {size === "lg" && (
        <div className="flex justify-between mt-1 text-[11px] text-gray-400 tabular-nums">
          <span>{min}</span>
          <span>{max}</span>
        </div>
      )}
    </div>
  );
}
