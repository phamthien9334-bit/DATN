import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { FaDownload, FaExternalLinkAlt, FaSpinner, FaTimes } from "react-icons/fa";

// A file the server holds opens in the browser's own PDF reader. Any other
// file falls back to the reader Google Drive embeds for publicly shared files.
const localUrl = (id) => `/api/documents/${id}`;
const drivePreviewUrl = (id) => `https://drive.google.com/file/d/${id}/preview`;
const driveViewUrl = (id) => `https://drive.google.com/file/d/${id}/view`;
const driveDownloadUrl = (id) => `https://drive.google.com/uc?export=download&id=${id}`;

export default function DocumentViewer({ doc, onClose }) {
  const { t } = useTranslation();
  const [loaded, setLoaded] = useState(false);
  // null while checking, then true when this server holds the file.
  const [isLocal, setIsLocal] = useState(null);

  useEffect(() => {
    let active = true;
    setIsLocal(null);
    setLoaded(false);
    fetch(localUrl(doc.id), { method: "HEAD" })
      .then((res) => { if (active) setIsLocal(res.ok); })
      .catch(() => { if (active) setIsLocal(false); });
    return () => { active = false; };
  }, [doc.id]);

  const fileName = encodeURIComponent(doc.main);
  const downloadHref = isLocal ? `${localUrl(doc.id)}?download=true&name=${fileName}` : driveDownloadUrl(doc.id);
  const openHref = isLocal ? localUrl(doc.id) : driveViewUrl(doc.id);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const buttonClass =
    "inline-flex items-center gap-2 rounded-full border border-gray-200 px-3 sm:px-4 py-2 text-sm font-semibold text-gray-700 hover:border-primary/40 hover:text-primary transition-colors";

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center sm:p-6">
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
        aria-labelledby="document-viewer-title"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 24 }}
        transition={{ duration: 0.2 }}
        className="relative flex h-full w-full max-w-6xl flex-col overflow-hidden bg-white sm:h-[92vh] sm:rounded-3xl shadow-2xl"
      >
        <div className="flex items-start gap-3 border-b border-gray-100 px-4 sm:px-6 py-3">
          <div className="min-w-0 flex-1">
            <h2 id="document-viewer-title" className="font-bold text-gray-900 break-words">{doc.main}</h2>
            {doc.sub && <p className="text-sm text-gray-500 break-words">{doc.sub}</p>}
            {doc.collection && <p className="text-xs text-gray-500 break-words">{doc.collection}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <a href={downloadHref} target="_blank" rel="noopener noreferrer" className={buttonClass} title={t("docs.download")}>
              <FaDownload className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden md:inline">{t("docs.download")}</span>
            </a>
            <a href={openHref} target="_blank" rel="noopener noreferrer" className={buttonClass} title={t("docs.new_tab")}>
              <FaExternalLinkAlt className="w-3 h-3" aria-hidden="true" />
              <span className="hidden md:inline">{t("docs.new_tab")}</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("docs.close")}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors"
            >
              <FaTimes />
            </button>
          </div>
        </div>
        <div className="relative flex-1 bg-gray-100">
          {(isLocal === null || !loaded) && (
            <p role="status" className="absolute inset-0 flex items-center justify-center gap-2 text-gray-500">
              <FaSpinner className="animate-spin" aria-hidden="true" /> {t("docs.loading")}
            </p>
          )}
          {isLocal !== null && (
          <iframe
            key={`${doc.id}-${isLocal}`}
            src={isLocal ? localUrl(doc.id) : drivePreviewUrl(doc.id)}
            title={doc.main}
            allow="autoplay"
            onLoad={() => setLoaded(true)}
            className="relative h-full w-full border-0"
          />
          )}
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}
