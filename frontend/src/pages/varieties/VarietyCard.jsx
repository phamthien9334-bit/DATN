import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  FaArrowRight,
  FaBookOpen,
  FaBookmark,
  FaMapMarkerAlt,
  FaRegBookmark,
  FaRegCalendarAlt,
  FaUniversity,
} from "react-icons/fa";
import StatTile from "./StatTile";
import {
  COMPARE_MAX,
  SCIENTIFIC_NAME,
  hasEvidence,
  imageOf,
  isPhoto,
  parseCharacteristics,
  regionOf,
} from "./varietyUtils";

const REGION_TEXT = {
  vn: "text-red-600",
  th: "text-blue-600",
  africa: "text-amber-600",
  latam: "text-emerald-600",
  asia: "text-violet-600",
};

export default function VarietyCard({ variety, onOpen, compared, onToggleCompare, compareFull, saved, onToggleSave }) {
  const { t } = useTranslation();
  const { intro } = useMemo(() => parseCharacteristics(variety.characteristics), [variety]);
  const region = regionOf(variety);
  const year = variety.year === "N/A" ? t("var_ui.year_unknown") : variety.year;
  const compareDisabled = compareFull && !compared;

  return (
    <article
      onClick={onOpen}
      className={`group relative h-full cursor-pointer bg-white rounded-2xl border p-4 flex flex-col gap-3 shadow-sm hover:shadow-lg hover:shadow-primary/10 hover:-translate-y-0.5 transition-all duration-300 ${compared ? "border-primary ring-2 ring-primary/20" : "border-gray-200 hover:border-primary/40"}`}
    >
      <div className="flex gap-4">
        <div className="relative shrink-0">
          <img
            src={imageOf(variety)}
            alt={t(isPhoto(variety) ? "var_ui.photo_alt" : "var_ui.illustration_alt", { name: variety.name })}
            loading="lazy"
            className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl object-cover bg-gray-100"
          />
          <label
            onClick={(e) => e.stopPropagation()}
            title={compareDisabled ? t("var_ui.compare_full", { max: COMPARE_MAX }) : t("var_ui.compare_select")}
            className={`absolute -top-1.5 -left-1.5 w-7 h-7 flex items-center justify-center rounded-lg bg-white shadow ring-1 ring-gray-200 ${compareDisabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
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
            <h3 className="text-xl font-black text-gray-900 group-hover:text-primary transition-colors leading-tight">{variety.name}</h3>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onToggleSave(); }}
              aria-pressed={saved}
              aria-label={`${saved ? t("var_ui.unsave") : t("var_ui.save")}: ${variety.name}`}
              title={saved ? t("var_ui.unsave") : t("var_ui.save")}
              className="-mr-1 -mt-0.5 shrink-0 w-8 h-8 flex items-center justify-center rounded-lg text-primary hover:bg-green-50 transition-colors"
            >
              {saved ? <FaBookmark /> : <FaRegBookmark />}
            </button>
          </div>
          <p className="text-xs italic text-gray-500">{SCIENTIFIC_NAME}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-gray-50 px-2 py-0.5 font-medium ${REGION_TEXT[region]}`}>
              <FaMapMarkerAlt aria-hidden="true" /> {t(`var_ui.region_${region}`)}
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-gray-50 px-2 py-0.5 font-medium text-gray-600 tabular-nums">
              <FaRegCalendarAlt aria-hidden="true" /> {year}
            </span>
            {hasEvidence(variety) && (
              <span title={t("var_ui.sourced_hint")}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-green-50 px-2 py-0.5 font-medium text-primary">
                <FaBookOpen aria-hidden="true" /> {t("var_ui.sourced")}
              </span>
            )}
          </div>
          {intro && <p className="mt-2 text-sm text-gray-600 leading-snug line-clamp-3">{intro}</p>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <StatTile variety={variety} field="starch" />
        <StatTile variety={variety} field="yield" />
      </div>

      <div className="mt-auto flex items-end justify-between gap-3 pt-1">
        <p className="flex items-start gap-2 text-xs text-gray-500 min-w-0">
          <FaUniversity className="mt-0.5 shrink-0 text-gray-400" aria-hidden="true" />
          <span className="line-clamp-2">{variety.creator}</span>
        </p>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onOpen(); }}
          className="shrink-0 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-semibold text-primary hover:bg-green-50 transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/25"
        >
          {t("var_ui.btn_view")} <FaArrowRight className="text-xs group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}
