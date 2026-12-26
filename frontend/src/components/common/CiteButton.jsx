import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { FaCheck, FaCopy, FaDownload, FaQuoteRight, FaTimes } from "react-icons/fa";
import { useToast } from "./Toast";

function formatYear() {
  return new Date().getFullYear();
}

function formatIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function buildCitations({ id, title, subtitle, kind = "gene", url }) {
  const year = formatYear();
  const today = formatIsoDate();
  const safeKey = String(id || title || "cassavahub")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 40) || "cassavahub";
  const pageUrl = url || (typeof window !== "undefined" ? window.location.href : "https://cassavahub.vn");
  const fullTitle = subtitle ? `${title} — ${subtitle}` : title;
  const note = kind === "gene"
    ? "Manihot esculenta v8 (GCF_001659605.2), Cassava Hub Genomic Portal"
    : "Cassava Hub Scientific Portal";

  const apa = `Cassava Hub. (${year}). ${fullTitle} [${note}]. Retrieved ${today}, from ${pageUrl}`;

  const bibtex = [
    `@misc{cassavahub_${safeKey}_${year},`,
    `  author       = {{Cassava Hub}},`,
    `  title        = {{${fullTitle}}},`,
    `  year         = {${year}},`,
    `  howpublished = {\\url{${pageUrl}}},`,
    `  note         = {${note}; Accessed: ${today}}`,
    `}`,
  ].join("\n");

  const ris = [
    "TY  - DATA",
    `TI  - ${fullTitle}`,
    "AU  - Cassava Hub",
    `PY  - ${year}`,
    `DA  - ${today.replace(/-/g, "/")}`,
    `UR  - ${pageUrl}`,
    `N1  - ${note}`,
    "ER  -",
  ].join("\n");

  return { apa, bibtex, ris, safeKey };
}

export default function CiteButton({ id, title, subtitle, kind = "gene", url, className = "" }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState("apa");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const citations = buildCitations({ id, title, subtitle, kind, url });
  const text = citations[format];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success(t("cite.copied"));
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(t("cite.copy_failed"));
    }
  };

  const handleDownload = () => {
    const ext = format === "bibtex" ? "bib" : format === "ris" ? "ris" : "txt";
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = `cassavahub_${citations.safeKey}.${ext}`;
    a.click();
    URL.revokeObjectURL(href);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 transition-colors hover:border-primary/40 hover:text-primary md:text-sm ${className}`}
      >
        <FaQuoteRight className="h-3 w-3" aria-hidden="true" />
        {t("cite.button")}
      </button>

      <AnimatePresence>
        {open && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("cite.modal_title")}
            className="fixed inset-0 z-[95] flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.15 }}
              className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">{t("cite.modal_title")}</h3>
                  <p className="text-xs text-gray-500">{title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close"
                  className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                >
                  <FaTimes className="h-4 w-4" />
                </button>
              </div>

              <div className="p-5">
                <div className="mb-3 flex gap-2">
                  {[
                    { id: "apa", label: "APA 7" },
                    { id: "bibtex", label: "BibTeX" },
                    { id: "ris", label: "RIS" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFormat(tab.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                        format === tab.id
                          ? "bg-primary text-white"
                          : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <pre className="max-h-56 overflow-auto rounded-xl border border-gray-200 bg-slate-50 p-3.5 font-mono text-xs leading-relaxed text-slate-800 whitespace-pre-wrap break-words">
                  {text}
                </pre>

                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:border-gray-400"
                  >
                    <FaDownload className="h-3 w-3" aria-hidden="true" />
                    {t("cite.download")}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-dark"
                  >
                    {copied ? <FaCheck className="h-3 w-3" /> : <FaCopy className="h-3 w-3" />}
                    {copied ? t("cite.copied") : t("cite.copy")}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
