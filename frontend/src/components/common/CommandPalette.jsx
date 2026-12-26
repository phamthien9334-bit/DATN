import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { FaBook, FaBug, FaDna, FaFlask, FaRobot, FaSearch, FaSeedling, FaTimes } from "react-icons/fa";
import { cassavaVarieties as viVarieties } from "../../data/cassavaVarieties";
import { cassavaVarieties as enVarieties } from "../../data/cassavaVarieties_en";
import { cassavaDiseases as viDiseases } from "../../data/cassavaDiseases";
import { cassavaDiseases as enDiseases } from "../../data/cassavaDiseases_en";
import library from "../../data/documents.json";

function normalize(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export default function CommandPalette({ open, onClose }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const isEn = i18n.language === "en";
  const [query, setQuery] = useState("");
  const [geneHits, setGeneHits] = useState([]);
  const [loadingGenes, setLoadingGenes] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setQuery("");
    setGeneHits([]);
    setActiveIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  // Live debounced gene lookup when the user types 2+ chars
  useEffect(() => {
    if (!open) return undefined;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setGeneHits([]);
      setLoadingGenes(false);
      return undefined;
    }
    const controller = new AbortController();
    setLoadingGenes(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/genes/search?q=${encodeURIComponent(trimmed)}&limit=5`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("search");
        const data = await res.json();
        setGeneHits(Array.isArray(data.results) ? data.results.slice(0, 5) : []);
      } catch (err) {
        if (err.name !== "AbortError") setGeneHits([]);
      } finally {
        if (!controller.signal.aborted) setLoadingGenes(false);
      }
    }, 220);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const quickActions = useMemo(() => [
    { id: "page-genes", group: "pages", label: t("nav.gene_lookup"), sub: "Manihot esculenta v8 · 36,299 genes", to: "/tra-cuu-gen", icon: FaDna },
    { id: "page-blast", group: "pages", label: t("gene.tab_blast"), sub: "Local RefSeq CDS BLAST", to: "/blast", icon: FaFlask },
    { id: "page-primer", group: "pages", label: t("gene.tab_primer"), sub: "PCR Primer Design & Specificity", to: "/thiet-ke-moi", icon: FaFlask },
    { id: "page-ai", group: "pages", label: t("nav.ai_assistant"), sub: t("cmd.ai_sub"), to: "/tro-chuyen-ai", icon: FaRobot },
    { id: "page-varieties", group: "pages", label: t("nav.varieties"), sub: t("cmd.varieties_sub"), to: "/giong-cay", icon: FaSeedling },
    { id: "page-diseases", group: "pages", label: t("nav.diseases"), sub: t("cmd.diseases_sub"), to: "/benh-cay", icon: FaBug },
    { id: "page-docs", group: "pages", label: t("nav.documents"), sub: t("cmd.docs_sub"), to: "/tai-lieu", icon: FaBook },
  ], [t]);

  const items = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return quickActions;

    const out = [];
    for (const g of geneHits) {
      out.push({
        id: `gene-${g.uid || g.name}`,
        group: "genes",
        label: g.name || g.symbol || g.uid,
        sub: [g.chromosome ? `Chr ${g.chromosome}` : null, g.description].filter(Boolean).join(" · "),
        to: `/tra-cuu-gen?q=${encodeURIComponent(g.name || g.uid)}`,
        icon: FaDna,
      });
    }

    const varieties = isEn ? enVarieties : viVarieties;
    for (const v of varieties) {
      if (normalize(`${v.name} ${v.origin || ""} ${v.traits || ""}`).includes(q)) {
        out.push({
          id: `var-${v.id}`,
          group: "varieties",
          label: v.name,
          sub: v.origin || t("nav.varieties"),
          to: `/giong-cay?q=${encodeURIComponent(v.name)}`,
          icon: FaSeedling,
        });
        if (out.filter((x) => x.group === "varieties").length >= 4) break;
      }
    }

    const diseases = isEn ? enDiseases : viDiseases;
    for (const d of diseases) {
      if (normalize(`${d.name} ${d.pathogen || ""} ${d.scientificName || ""}`).includes(q)) {
        out.push({
          id: `dis-${d.id}`,
          group: "diseases",
          label: d.name,
          sub: d.pathogen || d.scientificName || t("nav.diseases"),
          to: `/benh-cay?q=${encodeURIComponent(d.name)}`,
          icon: FaBug,
        });
        if (out.filter((x) => x.group === "diseases").length >= 4) break;
      }
    }

    for (const pub of library.publications || []) {
      const title = isEn ? (pub.title_en || pub.title) : (pub.title_vi || pub.title);
      if (normalize(`${title} ${pub.authors || ""} ${pub.year || ""}`).includes(q)) {
        out.push({
          id: `doc-${pub.id}`,
          group: "docs",
          label: title,
          sub: [pub.year, pub.authors].filter(Boolean).join(" · "),
          to: "/tai-lieu",
          icon: FaBook,
        });
        if (out.filter((x) => x.group === "docs").length >= 3) break;
      }
    }

    for (const action of quickActions) {
      if (normalize(`${action.label} ${action.sub}`).includes(q)) out.push(action);
    }

    return out;
  }, [query, geneHits, isEn, quickActions, t]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, geneHits.length]);

  const selectItem = (item) => {
    if (!item) return;
    onClose();
    navigate(item.to);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (items[activeIndex]) {
        selectItem(items[activeIndex]);
      } else if (query.trim()) {
        onClose();
        navigate(`/tra-cuu-gen?q=${encodeURIComponent(query.trim())}`);
      }
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("cmd.title")}
          className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[12vh]"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs"
          />
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            onKeyDown={handleKeyDown}
            className="relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-gray-200 px-4 py-3.5">
              <FaSearch className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("cmd.placeholder")}
                className="min-w-0 flex-1 bg-transparent text-base text-gray-900 outline-none placeholder-gray-400"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                >
                  <FaTimes className="h-3.5 w-3.5" />
                </button>
              )}
              <kbd className="hidden rounded border border-gray-200 bg-gray-50 px-2 py-0.5 text-xs font-semibold text-gray-500 sm:inline">
                ESC
              </kbd>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2">
              {loadingGenes && (
                <p className="px-3 py-1.5 text-xs font-medium text-gray-500">{t("cmd.searching_genes")}</p>
              )}
              {items.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-gray-500">
                  {t("cmd.no_results")}
                </div>
              ) : (
                <ul role="listbox">
                  {items.map((item, idx) => {
                    const Icon = item.icon;
                    const active = idx === activeIndex;
                    return (
                      <li key={item.id} role="option" aria-selected={active}>
                        <button
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => selectItem(item)}
                          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                            active ? "bg-primary text-white" : "text-gray-800 hover:bg-green-50"
                          }`}
                        >
                          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            active ? "bg-white/15 text-white" : "bg-green-50 text-primary"
                          }`}>
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{item.label}</span>
                            {item.sub && (
                              <span className={`block truncate text-xs ${active ? "text-white/80" : "text-gray-500"}`}>
                                {item.sub}
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-gray-100 bg-gray-50 px-4 py-2 text-xs text-gray-500">
              <span>{t("cmd.hint_nav")}</span>
              <span>Manihot esculenta v8</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
