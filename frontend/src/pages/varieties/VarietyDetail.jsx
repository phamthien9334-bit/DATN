import { useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { FaChevronLeft, FaChevronRight, FaTimes } from "react-icons/fa";
import RangeBar from "./RangeBar";
import {
  REGION_STYLES,
  SCIENTIFIC_NAME,
  STARCH_DOMAIN,
  YIELD_DOMAIN,
  imageOf,
  parseCharacteristics,
  parseRange,
  regionOf,
} from "./varietyUtils";

export default function VarietyDetail({ variety, onClose, onPrev, onNext, position, total }) {
  const { t } = useTranslation();
  const { intro, sections } = useMemo(() => parseCharacteristics(variety.characteristics), [variety]);
  const region = regionOf(variety);
  const year = variety.year === "N/A" ? t("var_ui.year_unknown") : variety.year;

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft") onPrev();
      if (event.key === "ArrowRight") onNext();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, onPrev, onNext]);

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-6">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm"
      />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="variety-detail-title"
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 40 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        className="relative w-full sm:max-w-3xl bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="relative shrink-0 bg-gradient-to-br from-primary to-primary-light text-white px-6 sm:px-8 pt-6 pb-7 rounded-t-3xl sm:rounded-t-3xl">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="whitespace-nowrap rounded-full bg-white/15 px-3 py-1">{t(`var_ui.region_${region}`)}</span>
              <span className="whitespace-nowrap rounded-full bg-white/15 px-3 py-1"><span className="hidden sm:inline">{t("var_ui.lbl_year")}: </span>{year}</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="hidden sm:inline text-xs text-white/70 tabular-nums mr-2">{position} / {total}</span>
              <button type="button" onClick={onPrev} aria-label={t("var_ui.prev")} title={t("var_ui.prev")}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 transition-colors">
                <FaChevronLeft />
              </button>
              <button type="button" onClick={onNext} aria-label={t("var_ui.next")} title={t("var_ui.next")}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 transition-colors">
                <FaChevronRight />
              </button>
              <button type="button" onClick={onClose} aria-label={t("var_ui.close")} title={t("var_ui.close")}
                className="w-9 h-9 rounded-full flex items-center justify-center bg-white/15 hover:bg-white hover:text-primary transition-colors ml-1">
                <FaTimes />
              </button>
            </div>
          </div>
          <div className="flex items-end gap-5">
            <figure className="hidden sm:block shrink-0">
              <img src={imageOf(variety)} alt={t("var_ui.illustration_alt", { name: variety.name })}
                className="w-28 h-28 rounded-2xl object-cover ring-4 ring-white/20 bg-white/10" />
              <figcaption className="mt-1 text-[10px] text-white/60 text-center">{t("var_ui.illustration")}</figcaption>
            </figure>
            <div className="min-w-0">
              <h2 id="variety-detail-title" className="text-3xl sm:text-4xl font-black leading-tight">{variety.name}</h2>
              <p className="mt-1 font-serif italic text-white/80">{SCIENTIFIC_NAME}</p>
              <p className="mt-2 text-white/85">{variety.origin}</p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-6 sm:px-8 py-7 space-y-8">
          <div className="grid sm:grid-cols-2 gap-6">
            <RangeBar size="lg" label={t("var_ui.lbl_starch")} unit="%" range={parseRange(variety.starch)}
              domain={STARCH_DOMAIN} barClass="bg-amber-500" />
            <RangeBar size="lg" label={t("var_ui.lbl_yield")} unit={t("var_ui.unit_yield")} range={parseRange(variety.yield)}
              domain={YIELD_DOMAIN} barClass="bg-primary-light" />
          </div>

          <dl className="grid sm:grid-cols-3 gap-4 text-sm">
            <div className="rounded-2xl bg-gray-50 p-4">
              <dt className="text-xs font-semibold text-gray-500 mb-1">{t("var_ui.lbl_origin")}</dt>
              <dd className="font-medium text-gray-900">{variety.origin}</dd>
            </div>
            <div className="rounded-2xl bg-gray-50 p-4">
              <dt className="text-xs font-semibold text-gray-500 mb-1">{t("var_ui.lbl_creator")}</dt>
              <dd className="font-medium text-gray-900">{variety.creator}</dd>
            </div>
            <div className="rounded-2xl bg-gray-50 p-4">
              <dt className="text-xs font-semibold text-gray-500 mb-1">{t("var_ui.col_region")}</dt>
              <dd>
                <span className={`inline-block shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${REGION_STYLES[region]}`}>
                  {t(`var_ui.region_${region}`)}
                </span>
              </dd>
            </div>
          </dl>

          <section>
            <h3 className="text-lg font-bold text-gray-900 mb-3">{t("var_ui.lbl_chars")}</h3>
            {intro && <p className="text-gray-700 leading-relaxed mb-5">{intro}</p>}
            <div className="space-y-4">
              {sections.map((section, index) => (
                <div key={index} className="border-l-4 border-primary/30 pl-4">
                  {section.label && <h4 className="font-semibold text-primary mb-1">{section.label}</h4>}
                  <p className="text-gray-700 leading-relaxed">{section.text}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}
