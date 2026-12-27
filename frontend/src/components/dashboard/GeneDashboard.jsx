import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { 
  FaArrowLeft, FaDna, FaMapMarkerAlt, 
  FaFlask, FaTools, FaReact, FaStar, 
  FaRegStar, FaExternalLinkAlt, FaDatabase 
} from 'react-icons/fa';
import { useTranslation } from "react-i18next";
import { useToast } from '../common/Toast';
import CiteButton from '../common/CiteButton';

// Modular Tab Components
import GeneReportTab from './tabs/GeneReportTab';
import GeneSequenceTab from './tabs/GeneSequenceTab';
import GeneBrowserTab from './tabs/GeneBrowserTab';
import GeneCustomAnalysisTab from './tabs/GeneCustomAnalysisTab';
import GeneBioinfoTab from './tabs/GeneBioinfoTab';
import GeneAlphaFoldTab from './tabs/GeneAlphaFoldTab';
import GeneToolsTab from './tabs/GeneToolsTab';

const TAB_IDS = ['report', 'sequence', 'tools', 'bioinformatics', 'experimental'];

export default function GeneDashboard({ 
  gene, 
  onBack, 
  onAddToWorkspace, 
  isInWorkspace, 
  onRemoveFromWorkspace 
}) {
  const { t } = useTranslation();
  const toast = useToast();
  
  // Tab State
  const tabNavRef = useRef(null);
  const [activeTab, setActiveTab] = useState(() => {
    const saved = sessionStorage.getItem('geneActiveTab');
    // Tabs that were merged into others open the tab that now holds them.
    const renamed = { blast: 'tools', primer: 'tools', dna_tool: 'bioinformatics' };
    const id = renamed[saved] || saved;
    return TAB_IDS.includes(id) ? id : 'report';
  });
  const [tool, setTool] = useState('blast');
  const [browserOpen, setBrowserOpen] = useState(false);
  
  useEffect(() => {
    sessionStorage.setItem('geneActiveTab', activeTab);
  }, [activeTab]);

  const handleTabClick = (tabId) => {
    setActiveTab(tabId);
    if (tabNavRef.current) {
      const rect = tabNavRef.current.getBoundingClientRect();
      if (rect.top < 112) {
        tabNavRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  // Sequence Analysis State
  const [analysisData, setAnalysisData] = useState(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [wrapFasta, setWrapFasta] = useState(false);

  // Custom Sequence Analysis State
  const [customSequence, setCustomSequence] = useState('');
  const [customResult, setCustomResult] = useState(null);
  const [customLoading, setCustomLoading] = useState(false);
  const [copiedRC, setCopiedRC] = useState(false);
  const [copiedRNA, setCopiedRNA] = useState(false);

  // Domains State
  const [domainsData, setDomainsData] = useState(null);
  const [domainsLoading, setDomainsLoading] = useState(false);
  const [domainsError, setDomainsError] = useState(null);

  // Reset when gene changes
  useEffect(() => {
    setActiveTab('report');
    setBrowserOpen(false);
    setAnalysisData(null);
    setAnalysisError(null);
    setCustomSequence('');
    setCustomResult(null);
    setDomainsData(null);
    setDomainsError(null);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [gene?.uid]);

  // 1. Fetch Advanced Sequence Analysis
  useEffect(() => {
    const tabsRequiringData = ['sequence', 'tools', 'bioinformatics'];
    const needsData = tabsRequiringData.includes(activeTab) || (activeTab === 'report' && browserOpen);
    if (needsData && !analysisData && !analysisLoading && !analysisError && gene.uid) {
      setAnalysisLoading(true);
      fetch(`/api/genes/${gene.uid}/analyze`)
        .then(res => {
          if (!res.ok) throw new Error(res.status === 404 ? 'not_found' : 'network');
          return res.json();
        })
        .then(data => {
          setAnalysisData(data);
          setAnalysisLoading(false);
        })
        .catch(err => {
          setAnalysisError(err.message);
          setAnalysisLoading(false);
        });
    }
  }, [activeTab, browserOpen, analysisData, analysisLoading, analysisError, gene.uid]);

  // 2. Fetch Functional Domains
  useEffect(() => {
    if (activeTab === 'sequence' && !domainsData && !domainsLoading && !domainsError && gene.uid) {
      setDomainsLoading(true);
      fetch(`/api/genes/${gene.uid}/domains`)
        .then(res => {
          if (!res.ok) throw new Error('network');
          return res.json();
        })
        .then(data => {
          setDomainsData(data.domains || []);
          setDomainsLoading(false);
        })
        .catch(err => {
          setDomainsError(err.message);
          setDomainsLoading(false);
        });
    }
  }, [activeTab, domainsData, domainsLoading, domainsError, gene.uid]);

  // 3. Auto-populate sequence for DNA Tool
  useEffect(() => {
    if (activeTab === 'bioinformatics' && analysisData?.sequence && !customSequence) {
      setCustomSequence(analysisData.sequence);
    }
  }, [activeTab, analysisData, customSequence]);

  // Handle Custom Sequence Analysis
  const handleAnalyzeCustom = async () => {
    if (!customSequence) return;
    setCustomLoading(true);
    try {
      const response = await fetch('/api/genes/analyze-sequence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sequence: customSequence })
      });
      if (!response.ok) throw new Error('analyze');
      const data = await response.json();
      setCustomResult({
        length: data.length || customSequence.length,
        gcContent: data.gc_content || 0,
        a: data.counts?.A || 0,
        t: (data.counts?.T || 0) + (data.counts?.U || 0),
        g: data.counts?.G || 0,
        c: data.counts?.C || 0,
        reverseComplement: data.reverse_complement || t("gd.unsupported"),
        rnaTranscript: data.rna_transcript || t("gd.unsupported")
      });
    } catch {
      toast.error(t("gd.analyze_failed"));
    } finally {
      setCustomLoading(false);
    }
  };

  // Define All 8 Tabs exactly as requested
  const tabs = [
    { id: 'report', label: t("gene_report.tab"), icon: <FaDatabase /> },
    { id: 'sequence', label: t("gene.tab_seq") || 'Phân tích trình tự', icon: <FaDna /> },
    { id: 'tools', label: t("gene.tab_tools"), icon: <FaFlask /> },
    { id: 'bioinformatics', label: t("gene.tab_bioinfo") || 'Tin sinh học', icon: <FaTools /> },
    { id: 'experimental', label: t("gd.tab_3d"), icon: <FaReact /> },
  ];

  return (
    <div className="w-full max-w-[1600px] mx-auto pt-1 pb-12 flex flex-col gap-4">
      {/* Top Header Bar: Back Button & Gene Quick Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white/95 backdrop-blur-md px-5 py-3.5 rounded-3xl border border-slate-200/85 shadow-sm">
        <div className="flex items-center gap-3">
          <button 
            onClick={onBack}
            className="tab-pill-btn flex items-center gap-2 text-slate-700 hover:text-primary font-bold text-sm md:text-base bg-white px-4 py-2 rounded-full shadow-2xs hover:shadow-sm border border-slate-200 hover:border-primary/40"
          >
            <FaArrowLeft /> {t("gene.db_back") || "Quay lại danh sách"}
          </button>
          
          <div className="hidden md:flex items-center gap-2 border-l border-gray-200 pl-3">
            <span className="font-extrabold text-gray-900 text-lg">{gene.name || gene.symbol || gene.uid}</span>
            <span className="text-xs text-gray-500 italic">(Manihot esculenta)</span>
            {gene.chromosome && (
              <span className="text-xs font-semibold bg-green-50 text-primary border border-green-200 px-2.5 py-0.5 rounded-full">
                {t("gd.chr_short", { chr: gene.chromosome })}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-end sm:self-auto">
          <CiteButton
            id={gene.uid || gene.name}
            title={gene.name || gene.symbol || gene.uid}
            subtitle={gene.description || "Manihot esculenta gene"}
            kind="gene"
          />
          {onAddToWorkspace && (
            <button 
              onClick={() => isInWorkspace ? onRemoveFromWorkspace?.() : onAddToWorkspace?.(gene)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs md:text-sm font-semibold transition-all border ${
                isInWorkspace 
                  ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100' 
                  : 'bg-white text-gray-700 border-gray-200 hover:border-amber-300 hover:text-amber-600'
              }`}
            >
              {isInWorkspace ? <><FaStar className="text-amber-500" /> {t("gene.in_workspace") || "Đã lưu"}</> : <><FaRegStar /> {t("gene.add_workspace") || "Lưu"}</>}
            </button>
          )}

          {gene.ncbi_url && (
            <a 
              href={gene.ncbi_url} 
              target="_blank" 
              rel="noopener noreferrer" 
              className="flex items-center gap-1.5 bg-primary hover:bg-primary-dark text-white px-3.5 py-2 rounded-xl text-xs md:text-sm font-semibold transition-colors shadow-xs"
            >
              {gene.ncbi_url.includes('uniprot') ? 'UniProt' : 'NCBI'} <FaExternalLinkAlt className="w-2.5 h-2.5" />
            </a>
          )}
        </div>
      </div>

      {/* Horizontal Tab Navigation Bar — scrolls cleanly (never overlaps content), full untruncated labels */}
      <div 
        ref={tabNavRef}
        className="w-full bg-white/95 backdrop-blur-md rounded-3xl lg:rounded-full p-1.5 border border-slate-200/90 shadow-md shadow-slate-900/[0.04]"
      >
        <nav 
          aria-label="Gene details tabs" 
          className="flex flex-wrap items-center justify-between gap-1.5"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabClick(tab.id)}
                className={`tab-pill-btn group flex-1 min-w-[145px] flex items-center justify-center gap-2.5 text-center py-3 px-4 rounded-2xl lg:rounded-full ${
                  isActive
                    ? 'text-white font-bold'
                    : 'text-slate-600 hover:text-primary hover:bg-emerald-50/85 font-semibold'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="gene-detail-tab-pill"
                    transition={{ type: "spring", stiffness: 440, damping: 30 }}
                    className="absolute inset-0 rounded-2xl lg:rounded-full bg-gradient-to-r from-primary-dark via-primary to-primary-light shadow-md shadow-primary/30"
                  />
                )}
                <span className={`relative z-10 text-base shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                  isActive ? 'text-white' : 'text-slate-500 group-hover:text-primary'
                }`}>
                  {tab.icon}
                </span>
                <span className="relative z-10 text-sm md:text-[15px] whitespace-nowrap leading-snug">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Main Content Area - Expands full width underneath */}
      <main className="w-full min-w-0">
        <AnimatePresence mode="wait">
          {activeTab === 'report' && (
            <div key="report" className="w-full">
              <GeneReportTab gene={gene} />
              <section className="mb-6" aria-labelledby="gene-browser-title">
                <button
                  type="button"
                  onClick={() => setBrowserOpen((open) => !open)}
                  aria-expanded={browserOpen}
                  className="flex w-full items-center justify-between rounded-3xl border border-gray-200 bg-white px-6 py-4 text-left shadow-sm hover:border-primary/40"
                >
                  <span id="gene-browser-title" className="flex items-center gap-2 text-lg font-bold text-gray-900">
                    <FaMapMarkerAlt className="text-primary" /> {t("gene.tab_genome")}
                  </span>
                  <span className="text-sm font-semibold text-primary">{browserOpen ? t("gene_report.browser_hide") : t("gene_report.browser_show")}</span>
                </button>
                {browserOpen && (
                  <div className="mt-4">
                    <GeneBrowserTab gene={gene} analysisData={analysisData} analysisLoading={analysisLoading} />
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'sequence' && (
            <GeneSequenceTab 
              key="sequence"
              gene={gene}
              analysisData={analysisData}
              analysisLoading={analysisLoading}
              analysisError={analysisError}
              domainsData={domainsData}
              domainsLoading={domainsLoading}
              domainsError={domainsError}
              wrapFasta={wrapFasta}
              setWrapFasta={setWrapFasta}
              copied={copied}
              setCopied={setCopied}
            />
          )}

          {activeTab === 'tools' && (
            <GeneToolsTab
              key="tools"
              tool={tool}
              setTool={setTool}
              gene={gene}
              sequence={analysisData?.sequence || ''}
            />
          )}

          {activeTab === 'bioinformatics' && (
            <div key="bioinformatics" className="w-full">
              <GeneBioinfoTab analysisData={analysisData} />
              <GeneCustomAnalysisTab
                customSequence={customSequence}
                setCustomSequence={setCustomSequence}
                customResult={customResult}
                setCustomResult={setCustomResult}
                handleAnalyzeCustom={handleAnalyzeCustom}
                customLoading={customLoading}
                copiedRC={copiedRC}
                setCopiedRC={setCopiedRC}
                copiedRNA={copiedRNA}
                setCopiedRNA={setCopiedRNA}
              />
            </div>
          )}

          {activeTab === 'experimental' && (
            <GeneAlphaFoldTab 
              key="experimental"
              gene={gene}
            />
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
