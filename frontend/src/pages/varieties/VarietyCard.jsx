import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { FaBookmark, FaRegBookmark } from "react-icons/fa";
import VarietyImage from "./VarietyImage";
import {
  COMPARE_MAX,
  SCIENTIFIC_NAME,
  formatRange,
  hasEvidence,
  parseCharacteristics,
  parseRange,
  regionOf,
} from "./varietyUtils";

// A flat record: plain figures, thin rules, no colour coding or decoration.
export default function VarietyCard({ variety, onOpen, compared, onToggleCompare, compareFull, saved, onToggleSave }) {
  const { t, i18n } = useTranslation();
  const { intro } = useMemo(() => parseCharacteristics(variety.characteristics), [variety]);
  const region = regionOf(variety);
  const year = variety.year === "N/A" ? t("var_ui.year_unknown") : variety.year;
  const compareDisabled = compareFull && !compared;
  const starch = formatRange(parseRange(variety.starch), i18n.language);
  const yieldValue = formatRange(parseRange(variety.yield), i18n.language);

  return (
    <article
      onClick={onOpen}
      className={`group relative h-full cursor-pointer bg-white rounded-md border p-4 flex flex-col gap-3 transition-colors ${compared ? "border-primary" : "border-gray-300 hover:border-gray-500"}`}
    >
      <div className="flex gap-4">
        <div className="relative shrink-0">
          <VarietyImage variety={variety} className="w-24 h-24 sm:w-28 sm:h-28 rounded" />
          <label
            onClick={(e) => e.stopPropagation()}
            title={compareDisabled ? t("var_ui.compare_full", { max: COMPARE_MAX }) : t("var_ui.compare_select")}
            className={`absolute top-1 left-1 w-6 h-6 flex items-center justify-center rounded bg-white border border-gray-300 ${compareDisabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
          >
            <input
              type="checkbox"
              checked={compared}
              disabled={compareDisabled}
              onChange={onToggleCompare}
              aria-label={`${t("var_ui.compare_select")}: ${variety.name}`}
              className="w-4 h-4 accent-primary cursor-pointer disabled:cursor-not-allowed"
            />
          </label>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-lg font-bold text-gray-900 leading-tight">{variety.name}</h3>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onToggleSave(); }}
              aria-pressed={saved}
              aria-label={`${saved ? t("var_ui.unsave") : t("var_ui.save")}: ${variety.name}`}
              title={saved ? t("var_ui.unsave") : t("var_ui.save")}
              className="-mr-1 -mt-0.5 shrink-0 w-8 h-8 flex items-center justify-center rounded text-gray-600 hover:text-primary"
            >
              {saved ? <FaBookmark /> : <FaRegBookmark />}
            </button>
          </div>
          <p className="text-xs italic text-gray-500">{SCIENTIFIC_NAME}</p>
          <p className="mt-1 text-xs text-gray-600 tabular-nums">
            {t(`var_ui.region_${region}`)} · {year}
            {hasEvidence(variety) && <span title={t("var_ui.sourced_hint")} className="ml-2 text-primary font-medium">{t("var_ui.sourced")}</span>}
          </p>
          {intro && <p className="mt-2 text-sm text-gray-700 leading-relaxed line-clamp-3 text-justify">{intro}</p>}
        </div>
      </div>

      <dl className="grid grid-cols-2 border-t border-gray-200 pt-3 text-sm">
        <div>
          <dt className="text-xs text-gray-500">{t("var_ui.lbl_starch")}</dt>
          <dd className="font-semibold text-gray-900 tabular-nums">{starch} <span className="text-xs font-normal text-gray-500">%</span></dd>
        </div>
        <div>
          <dt className="text-xs text-gray-500">{t("var_ui.lbl_yield")}</dt>
          <dd className="font-semibold text-gray-900 tabular-nums">{yieldValue} <span className="text-xs font-normal text-gray-500">{t("var_ui.unit_yield")}</span></dd>
        </div>
      </dl>

      <div className="mt-auto flex items-end justify-between gap-3 border-t border-gray-200 pt-3">
        <p className="text-xs text-gray-500 min-w-0 line-clamp-2">{variety.creator}</p>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onOpen(); }}
          className="shrink-0 text-sm font-medium text-primary underline-offset-2 hover:underline focus:outline-none focus-visible:underline"
        >
          {t("var_ui.btn_view")}
        </button>
      </div>
    </article>
  );
}
