import { useTranslation } from "react-i18next";
import { FaFlask, FaSeedling } from "react-icons/fa";
import { LEVEL_STYLES, formatRange, parseRange, standingOf } from "./varietyUtils";

const ICONS = { starch: FaFlask, yield: FaSeedling };

// The level of a variety's starch or yield compared with every variety on the page.
export function LevelChip({ variety, field, className = "" }) {
  const { t } = useTranslation();
  const { level, rank, total } = standingOf(variety, field);
  return (
    <span title={t("var_ui.rank", { rank, total })}
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${LEVEL_STYLES[level]} ${className}`}>
      {t(`var_ui.level_${level}`)}
    </span>
  );
}

// Starch content or root yield shown as a number with its level.
// size "lg" adds the rank among all varieties.
export default function StatTile({ variety, field, size = "sm" }) {
  const { t, i18n } = useTranslation();
  const Icon = ICONS[field];
  const value = formatRange(parseRange(variety[field]), i18n.language);
  const unit = field === "starch" ? "%" : t("var_ui.unit_yield");
  const { rank, total } = standingOf(variety, field);
  const large = size === "lg";

  return (
    <div className={`rounded-xl bg-gray-50 min-w-0 ${large ? "p-4 sm:p-5" : "px-3 py-2.5"}`}>
      <div className="flex items-center justify-between gap-2">
        <span className={`flex items-center gap-1.5 font-medium text-gray-500 ${large ? "text-sm" : "text-[11px]"}`}>
          <Icon className="shrink-0 text-gray-400" aria-hidden="true" /> {t(field === "starch" ? "var_ui.lbl_starch" : "var_ui.lbl_yield")}
        </span>
        <LevelChip variety={variety} field={field} />
      </div>
      <p className={`mt-1 font-black text-gray-900 tabular-nums leading-tight ${large ? "text-2xl sm:text-3xl" : "text-base sm:text-lg"}`}>
        <span className="whitespace-nowrap">{value}</span>{" "}
        <span className={`whitespace-nowrap font-semibold text-gray-500 ${large ? "text-base" : "text-xs"}`}>{unit}</span>
      </p>
      {large && <p className="mt-1 text-xs text-gray-500">{t("var_ui.rank", { rank, total })}</p>}
    </div>
  );
}
