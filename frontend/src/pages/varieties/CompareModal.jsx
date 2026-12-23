import { useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { FaTimes } from "react-icons/fa";
import { LevelChip } from "./StatTile";
import VarietyImage from "./VarietyImage";
import {
  REGION_STYLES,
  formatRange,
  parseCharacteristics,
  parseRange,
  regionOf,
} from "./varietyUtils";

// Side-by-side comparison of 2-3 varieties. Characteristic sections are
// lined up by their label (Hình thái, Nông học, Kháng bệnh, ...).
export default function CompareModal({ varieties, onClose, onRemove }) {
  const { t, i18n } = useTranslation();

  const parsed = useMemo(() => varieties.map((v) => parseCharacteristics(v.characteristics)), [varieties]);
  const sectionLabels = useMemo(() => {
    const labels = [];
    parsed.forEach(({ sections }) => sections.forEach(({ label }) => {
      if (label && !labels.includes(label)) labels.push(label);
    }));
    return labels;
  }, [parsed]);

  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const rowHead = "sticky left-0 z-10 bg-white px-5 py-4 text-left align-top text-xs font-semibold uppercase tracking-wide text-gray-500 w-40 min-w-[9rem]";
  const cell = "px-5 py-4 align-top text-sm text-gray-700 min-w-[16rem]";

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-6">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}
        className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" />
      <motion.div
        role="dialog" aria-modal="true" aria-labelledby="compare-title"
        initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        className="relative w-full sm:max-w-6xl bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[92vh]"
      >
        <div className="flex items-center justify-between gap-4 px-6 sm:px-8 py-5 border-b border-gray-100">
          <h2 id="compare-title" className="text-2xl font-black text-gray-900">{t("var_ui.compare_title")}</h2>
          <button type="button" onClick={onClose} aria-label={t("var_ui.close")} title={t("var_ui.close")}
            className="w-10 h-10 rounded-full flex items-center justify-center bg-gray-100 text-gray-600 hover:bg-primary hover:text-white transition-colors">
            <FaTimes />
          </button>
        </div>

        <div className="overflow-auto">
          <table className="w-full border-separate border-spacing-0">
            <thead>
              <tr>
                <th scope="col" className={`${rowHead} sticky top-0 z-20 border-b border-gray-100`}><span className="sr-only">{t("var_ui.col_variety")}</span></th>
                {varieties.map((v) => (
                  <th key={v.id} scope="col" className="sticky top-0 z-10 bg-white px-5 py-4 text-left align-top border-b border-gray-100 min-w-[16rem]">
                    <div className="flex items-start gap-3">
                      <VarietyImage variety={v} textClass="text-xs" className="w-14 h-14 shrink-0 rounded-xl" />
                      <div className="min-w-0 flex-1">
                        <div className="text-lg font-black text-gray-900">{v.name}</div>
                        <span className={`mt-1 inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${REGION_STYLES[regionOf(v)]}`}>
                          {t(`var_ui.region_${regionOf(v)}`)}
                        </span>
                      </div>
                      {varieties.length > 2 && (
                        <button type="button" onClick={() => onRemove(v.id)} aria-label={`${t("var_ui.compare_remove")}: ${v.name}`}
                          title={t("var_ui.compare_remove")}
                          className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-100 hover:text-gray-700">
                          <FaTimes className="text-xs" />
                        </button>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="[&>tr:nth-child(even)>*]:bg-gray-50">
              <tr>
                <th scope="row" className={rowHead}>{t("var_ui.lbl_starch")}</th>
                {varieties.map((v) => (
                  <td key={v.id} className={cell}>
                    <span className="font-bold text-gray-900 tabular-nums">{formatRange(parseRange(v.starch), i18n.language)} %</span>
                    <LevelChip variety={v} field="starch" className="ml-2" />
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row" className={rowHead}>{t("var_ui.lbl_yield")}</th>
                {varieties.map((v) => (
                  <td key={v.id} className={cell}>
                    <span className="font-bold text-gray-900 tabular-nums">{formatRange(parseRange(v.yield), i18n.language)} {t("var_ui.unit_yield")}</span>
                    <LevelChip variety={v} field="yield" className="ml-2" />
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row" className={rowHead}>{t("var_ui.col_year")}</th>
                {varieties.map((v) => (
                  <td key={v.id} className={`${cell} tabular-nums`}>{v.year === "N/A" ? t("var_ui.year_unknown") : v.year}</td>
                ))}
              </tr>
              <tr>
                <th scope="row" className={rowHead}>{t("var_ui.lbl_origin")}</th>
                {varieties.map((v) => <td key={v.id} className={cell}>{v.origin}</td>)}
              </tr>
              <tr>
                <th scope="row" className={rowHead}>{t("var_ui.lbl_creator")}</th>
                {varieties.map((v) => <td key={v.id} className={cell}>{v.creator}</td>)}
              </tr>
              {sectionLabels.map((label) => (
                <tr key={label}>
                  <th scope="row" className={rowHead}>{label}</th>
                  {parsed.map(({ sections }, i) => (
                    <td key={varieties[i].id} className={`${cell} leading-relaxed`}>
                      {sections.find((s) => s.label === label)?.text || <span className="text-gray-300">-</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}
