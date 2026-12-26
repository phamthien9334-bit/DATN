import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { FaBookOpen, FaChevronDown, FaFileAlt, FaImages, FaListUl, FaSearch, FaTimes } from "react-icons/fa";
import { normalize } from "../varieties/varietyUtils";
import { placeOf, pubTitle, sectionsOf } from "./libraryUtils";
import { TopicChips, TypeBadge } from "./PublicationCard";
import CiteButton from "../../components/common/CiteButton";

function PartRow({ part, onOpen, t }) {
  const main = part.title || part.authors || t("docs.untitled");
  return (
    <li className="flex items-start gap-1">
      <button
        type="button"
        onClick={() => onOpen(part.id, main, part.title ? part.authors : "")}
        className="group flex min-w-0 flex-1 items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-green-50 transition-colors"
      >
        <span className="mt-0.5 w-7 shrink-0 text-right text-sm font-semibold tabular-nums text-gray-500 group-hover:text-primary">
          {part.n != null ? part.n : <FaFileAlt className="ml-auto mt-0.5 w-3.5 h-3.5" aria-hidden="true" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-gray-800 group-hover:text-primary break-words">{main}</span>
          {(part.title && part.authors) || part.poster ? (
            <span className="block text-sm text-gray-500 break-words">
              {part.title ? part.authors : ""}
              {part.poster && <span className="ml-2 rounded bg-gray-100 px-1.5 py-0.5 text-xs font-semibold text-gray-600">{t("docs.poster")}</span>}
            </span>
          ) : null}
        </span>
      </button>
      {part.photos && (
        <button
          type="button"
          onClick={() => onOpen(part.photos, t("docs.photos_of", { title: main }), "")}
          title={t("docs.photos")}
          className="mt-1.5 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-600 hover:border-primary/40 hover:text-primary transition-colors"
        >
          <FaImages className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">{t("docs.photos")}</span>
        </button>
      )}
    </li>
  );
}

// matchIds: parts that pass the page's search and filters, or null when none are set.
export default function PublicationDetail({ pub, matchIds, paused, onOpen, onClose }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === "en" ? "en" : "vi";
  const [query, setQuery] = useState("");
  const [onlyMatches, setOnlyMatches] = useState(Boolean(matchIds));
  const [appendixOpen, setAppendixOpen] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    if (paused) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paused, onClose]);

  const title = pubTitle(pub, lang);
  const meta = [pub.year, placeOf(pub, lang), pub.authors].filter(Boolean).join(" · ");
  const parts = useMemo(() => pub.parts || [], [pub]);
  const matchCount = matchIds ? parts.filter((p) => matchIds.has(p.id)).length : 0;

  const shown = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    return parts.filter((part) => {
      if (onlyMatches && matchIds && !matchIds.has(part.id)) return false;
      const text = normalize(`${part.title || ""} ${part.authors || ""} ${part.section || ""}`);
      return words.every((w) => text.includes(w));
    });
  }, [parts, query, onlyMatches, matchIds]);

  const open = (id, main, sub) => onOpen({ id, main, sub, collection: title });
  const actionClass = "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors";

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center sm:p-6">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="publication-title"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 24 }}
        transition={{ duration: 0.2 }}
        className="relative flex h-full w-full max-w-3xl flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90vh] sm:rounded-3xl shadow-2xl"
      >
        <div className="border-b border-gray-100 px-5 sm:px-7 pt-5 pb-4">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <TypeBadge pub={pub} />
                {pub.place?.en?.includes("Vietnam") && (
                  <span className="rounded bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-primary">{t("docs.in_vietnam")}</span>
                )}
                <CiteButton
                  id={pub.id}
                  title={title}
                  subtitle={meta}
                  kind="document"
                  className="ml-auto !py-1 !px-2.5 !text-xs"
                />
              </div>
              <h2 id="publication-title" className="text-xl sm:text-2xl font-bold text-gray-900 break-words">{title}</h2>
              {pub.original && <p className="mt-1 italic text-gray-600 break-words">{pub.original}</p>}
              <p className="mt-1 text-sm text-gray-500">
                {meta}
                {parts.length > 0 && `${meta ? " · " : ""}${t("docs.count", { count: parts.length })}`}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("docs.close")}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors"
            >
              <FaTimes />
            </button>
          </div>
          <TopicChips topics={pub.topics} className="mt-3" />
          {(pub.file || pub.preface || pub.contents) && (
            <div className="mt-4 flex flex-wrap gap-2">
              {pub.file && (
                <button type="button" onClick={() => open(pub.file, pub.original || title, meta)} className={`${actionClass} bg-primary text-white hover:bg-primary-dark`}>
                  <FaBookOpen className="w-3.5 h-3.5" aria-hidden="true" /> {t("docs.read_full")}
                </button>
              )}
              {pub.preface && (
                <button type="button" onClick={() => open(pub.preface, t("docs.preface"), "")} className={`${actionClass} border border-gray-200 text-gray-700 hover:border-primary/40 hover:text-primary`}>
                  <FaFileAlt className="w-3.5 h-3.5" aria-hidden="true" /> {t("docs.preface")}
                </button>
              )}
              {pub.contents && (
                <button type="button" onClick={() => open(pub.contents, t("docs.contents_pdf"), "")} className={`${actionClass} border border-gray-200 text-gray-700 hover:border-primary/40 hover:text-primary`}>
                  <FaListUl className="w-3.5 h-3.5" aria-hidden="true" /> {t("docs.contents_pdf")}
                </button>
              )}
            </div>
          )}
        </div>

        {parts.length > 0 && (
          <div className="flex-1 overflow-y-auto custom-scrollbar px-3 sm:px-5 py-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-2 pb-3">
              <h3 className="font-bold text-gray-900">{t("docs.contents")}</h3>
              {parts.length > 8 && (
                <div className="relative sm:ml-auto sm:w-64">
                  <label htmlFor="publication-search" className="sr-only">{t("docs.search_inside")}</label>
                  <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500" aria-hidden="true" />
                  <input
                    id="publication-search"
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t("docs.search_inside")}
                    className="w-full rounded-full border border-gray-200 py-2 pl-9 pr-4 text-sm focus:border-primary focus:outline-none"
                  />
                </div>
              )}
            </div>
            {matchIds && matchCount < parts.length && (
              <label className="mx-2 mb-3 flex items-center gap-2 rounded-xl bg-green-50 px-3 py-2 text-sm font-semibold text-primary cursor-pointer">
                <input type="checkbox" checked={onlyMatches} onChange={(e) => setOnlyMatches(e.target.checked)} className="w-4 h-4 accent-primary" />
                {t("docs.only_matches", { count: matchCount, total: parts.length })}
              </label>
            )}
            {shown.length === 0 ? (
              <p className="py-8 text-center text-gray-500">{t("docs.no_result")}</p>
            ) : (
              sectionsOf(shown).map((section, index) => (
                <section key={`${section.name}-${index}`} className="mb-2">
                  {section.name && (
                    <h4 className="sticky top-0 z-10 bg-white/95 px-3 py-2 text-xs font-bold uppercase tracking-wide text-primary">{section.name}</h4>
                  )}
                  <ul>
                    {section.parts.map((part) => <PartRow key={part.id} part={part} onOpen={open} t={t} />)}
                  </ul>
                </section>
              ))
            )}

            {pub.appendix?.length > 0 && (
              <div className="mt-3 border-t border-gray-100 pt-3">
                <button
                  type="button"
                  onClick={() => setAppendixOpen((o) => !o)}
                  aria-expanded={appendixOpen}
                  className="flex w-full items-center justify-between px-3 py-2 text-left font-semibold text-gray-700 hover:text-primary"
                >
                  {t("docs.appendix")} ({pub.appendix.length})
                  <FaChevronDown className={`w-3 h-3 transition-transform ${appendixOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                </button>
                {appendixOpen && (
                  <ul>
                    {pub.appendix.map((item) => (
                      <PartRow key={item.id} part={{ id: item.id, title: t(`docs.front.${item.label}`) }} onOpen={open} t={t} />
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </motion.div>
    </div>,
    document.body,
  );
}
