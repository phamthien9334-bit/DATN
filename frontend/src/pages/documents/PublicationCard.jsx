import { useTranslation } from "react-i18next";
import { FaBook, FaBookOpen, FaChevronRight, FaClipboardList, FaFileAlt, FaLeaf, FaNewspaper, FaUsers } from "react-icons/fa";
import { placeOf, pubTitle } from "./libraryUtils";

const TYPE_STYLE = {
  book: { icon: FaBook, className: "bg-amber-50 text-amber-800 ring-1 ring-amber-200/70" },
  proceedings: { icon: FaUsers, className: "bg-emerald-50 text-primary ring-1 ring-emerald-200/70" },
  article: { icon: FaNewspaper, className: "bg-sky-50 text-sky-800 ring-1 ring-sky-200/70" },
  extension: { icon: FaLeaf, className: "bg-lime-50 text-lime-800 ring-1 ring-lime-200/70" },
  report: { icon: FaClipboardList, className: "bg-violet-50 text-violet-800 ring-1 ring-violet-200/70" },
};

export function TypeBadge({ pub }) {
  const { t } = useTranslation();
  const { icon: Icon, className } = TYPE_STYLE[pub.type];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${className}`}>
      <Icon className="w-3 h-3" aria-hidden="true" />
      {pub.poster ? t("docs.poster") : t(`docs.type_one.${pub.type}`)}
    </span>
  );
}

export function TopicChips({ topics = [], className = "" }) {
  const { t } = useTranslation();
  if (!topics.length) return null;
  return (
    <ul className={`flex flex-wrap gap-1.5 ${className}`} aria-label={t("docs.filter_topic")}>
      {topics.map((topic) => (
        <li key={topic} className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
          {t(`docs.topics.${topic}`)}
        </li>
      ))}
    </ul>
  );
}

// matches: units of this publication that pass the search and filters, or null.
export default function PublicationCard({ pub, matches, onSelect, onOpenUnit, compact = false }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === "en" ? "en" : "vi";
  const title = pubTitle(pub, lang);
  const meta = [pub.year, placeOf(pub, lang), pub.authors].filter(Boolean).join(" · ");
  const partCount = pub.parts?.length || 0;
  const partMatches = matches && pub.parts ? matches : null;

  if (compact) {
    // One dense row per article: title, authors and year, topics on the right.
    return (
      <li>
        <button type="button" onClick={() => onSelect(pub)} className="group flex w-full items-start gap-4 px-4 py-3 text-left hover:bg-gray-50">
          <span className="min-w-0 flex-1">
            <span className="block font-semibold leading-snug text-gray-900 group-hover:text-primary break-words">{title}</span>
            {meta && <span className="block text-sm text-gray-600 break-words">{meta}</span>}
          </span>
          {pub.language === "es" && <span className="shrink-0 rounded bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-800">{t("docs.languages.es")}</span>}
          <TopicChips topics={pub.topics?.slice(0, 2)} className="hidden md:flex shrink-0 justify-end max-w-[16rem]" />
          <FaChevronRight className="mt-1.5 w-3 h-3 shrink-0 text-gray-500" aria-hidden="true" />
        </button>
      </li>
    );
  }

  return (
    <li className="flex flex-col rounded-2xl border border-slate-200/90 bg-white shadow-sm hover:border-primary/40 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-250">
      <button type="button" onClick={() => onSelect(pub)} className="group flex flex-1 flex-col gap-2 p-5 text-left">
        <span className="flex flex-wrap items-center gap-2">
          <TypeBadge pub={pub} />
          {pub.language === "es" && <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-bold text-orange-800">{t("docs.languages.es")}</span>}
          {pub.place?.en?.includes("Vietnam") && <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-700">{t("docs.in_vietnam")}</span>}
        </span>
        <span className="text-lg font-bold leading-snug text-gray-900 group-hover:text-primary break-words">{title}</span>
        {pub.original && pub.original !== title && <span className="-mt-1 text-sm italic text-gray-600 break-words">{pub.original}</span>}
        {meta && <span className="text-sm text-gray-500 break-words">{meta}</span>}
        <TopicChips topics={pub.topics?.slice(0, 3)} />
        <span className="mt-auto flex items-center gap-2 pt-2 text-sm font-semibold text-primary">
          {partCount ? <FaFileAlt className="w-3.5 h-3.5" aria-hidden="true" /> : <FaBookOpen className="w-3.5 h-3.5" aria-hidden="true" />}
          {partCount ? t(`docs.parts_label.${pub.type}`, { count: partCount }) : t("docs.single_file")}
          <FaChevronRight className="ml-auto w-3 h-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      </button>
      {partMatches && partMatches.length > 0 && (
        <div className="border-t border-gray-100 px-3 py-2">
          <p className="px-2 py-1 text-xs font-bold uppercase tracking-wide text-gray-500">
            {t("docs.matching", { count: partMatches.length })}
          </p>
          <ul>
            {partMatches.slice(0, 3).map((unit) => (
              <li key={unit.key}>
                <button
                  type="button"
                  onClick={() => onOpenUnit(unit)}
                  className="w-full rounded-lg px-2 py-1.5 text-left text-sm text-gray-700 hover:bg-green-50 hover:text-primary break-words"
                >
                  {unit.title}
                </button>
              </li>
            ))}
          </ul>
          {partMatches.length > 3 && (
            <button type="button" onClick={() => onSelect(pub)} className="px-2 py-1 text-sm font-semibold text-primary hover:underline">
              {t("docs.see_all_matches", { count: partMatches.length })}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

export function UnitRow({ unit, onOpen, onSelectPub }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === "en" ? "en" : "vi";
  const inside = unit.part ? pubTitle(unit.pub, lang) : "";
  return (
    <li className="flex items-start gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3.5 shadow-sm hover:border-primary/40 hover:shadow-md transition-all">
      <button type="button" onClick={() => onOpen(unit)} className="group min-w-0 flex-1 text-left">
        <span className="block font-semibold text-gray-900 group-hover:text-primary break-words">{unit.title || t("docs.untitled")}</span>
        <span className="block text-sm text-gray-500 break-words">
          {[unit.authors, unit.part ? null : unit.year].filter(Boolean).join(" · ")}
        </span>
        {inside && (
          <span className="block sm:hidden text-xs text-gray-500">
            {t("docs.inside")} {inside}{unit.year ? `, ${unit.year}` : ""}
          </span>
        )}
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {!unit.part && <TypeBadge pub={unit.pub} />}
          {unit.part?.poster && <span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs font-semibold text-gray-600">{t("docs.poster")}</span>}
          <TopicChips topics={unit.topics} />
        </span>
      </button>
      {inside && (
        <button
          type="button"
          onClick={() => onSelectPub(unit.pub)}
          className="hidden sm:block w-56 shrink-0 text-right text-xs text-gray-500 hover:text-primary"
        >
          {t("docs.inside")}{" "}
          <span className="font-semibold">{inside}</span>
          {unit.year ? `, ${unit.year}` : ""}
        </button>
      )}
    </li>
  );
}
