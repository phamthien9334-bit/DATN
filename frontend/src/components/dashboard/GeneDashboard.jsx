import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence } from 'framer-motion';
import { 
  FaArrowLeft, FaInfoCircle, FaDna, FaMapMarkerAlt, 
  FaFlask, FaMicroscope, FaTools, FaReact, FaStar, 
  FaRegStar, FaExternalLinkAlt 
} from 'react-icons/fa';
import { useTranslation } from "react-i18next";

// Modular Tab Components
import GeneOverviewTab from './tabs/GeneOverviewTab';
import GeneSequenceTab from './tabs/GeneSequenceTab';
import GeneBrowserTab from './tabs/GeneBrowserTab';
import GeneBlastTab from './tabs/GeneBlastTab';
import GenePrimerTab from './tabs/GenePrimerTab';
import GeneCustomAnalysisTab from './tabs/GeneCustomAnalysisTab';
import GeneBioinfoTab from './tabs/GeneBioinfoTab';
import GeneAlphaFoldTab from './tabs/GeneAlphaFoldTab';

export default function GeneDashboard({ 
  gene, 
  onBack, 
  onAddToWorkspace, 
  isInWorkspace, 
  onRemoveFromWorkspace 
}) {
  const { t } = useTranslation();
  
  // Tab State
  const tabNavRef = useRef(null);
  const [activeTab, setActiveTab] = useState(() => {
    return sessionStorage.getItem('geneActiveTab') || 'overview';
  });
  
  useEffect(() => {
    sessionStorage.setItem('geneActiveTab', activeTab);
  }, [activeTab]);

  const handleTabClick = (tabId) => {
    setActiveTab(tabId);
    if (tabNavRef.current) {
      const rect = tabNavRef.current.getBoundingClientRect();
      if (rect.top < 10) {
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
    setActiveTab('overview');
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
    const tabsRequiringData = ['sequence', 'dna_tool', 'genome_browser', 'blast', 'primer', 'bioinformatics'];
    if (tabsRequiringData.includes(activeTab) && !analysisData && !analysisLoading && !analysisError && gene.uid) {
      setAnalysisLoading(true);
      fetch(`/api/genes/${gene.uid}/analyze`)
        .then(res => {
          if (!res.ok) throw new Error(res.status === 404 ? "Không tìm thấy trình tự" : "Lỗi tải trình tự");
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
  }, [activeTab, analysisData, analysisLoading, analysisError, gene.uid]);

  // 2. Fetch Functional Domains
  useEffect(() => {
    if (activeTab === 'sequence' && !domainsData && !domainsLoading && !domainsError && gene.uid) {
      setDomainsLoading(true);
      fetch(`/api/genes/${gene.uid}/domains`)
        .then(res => {
          if (!res.ok) throw new Error("Chưa có dữ liệu miền chức năng");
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
    if (activeTab === 'dna_tool' && analysisData?.sequence && !customSequence) {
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
      if (!response.ok) throw new Error("Phân tích chuỗi thất bại");
      const data = await response.json();
      setCustomResult({
        length: data.length || customSequence.length,
        gcContent: data.gc_content || 0,
        a: data.counts?.A || 0,
        t: (data.counts?.T || 0) + (data.counts?.U || 0),
        g: data.counts?.G || 0,
        c: data.counts?.C || 0,
        reverseComplement: data.reverse_complement || "Không hỗ trợ cho chuỗi này",
        rnaTranscript: data.rna_transcript || "Không hỗ trợ cho chuỗi này"
      });
    } catch {
      alert("Không thể kết nối đến Backend API phân tích chuỗi.");
    } finally {
      setCustomLoading(false);
    }
  };

  // Define All 8 Tabs exactly as requested
  const tabs = [
    {
      id: 'overview',
      label: t("gene.tab_overview") || 'Tổng quan',
      icon: <FaInfoCircle />
    },
    {
      id: 'sequence',
      label: t("gene.tab_seq") || 'Phân tích trình tự',
      icon: <FaDna />
    },
    {
      id: 'genome_browser',
      label: t("gene.tab_genome") || 'Trình Duyệt Gen',
      icon: <FaMapMarkerAlt />
    },
    {
      id: 'blast',
      label: 'Nucleotide BLAST',
      icon: <FaDna />
    },
    {
      id: 'primer',
      label: 'Thiết kế mồi & BLAST',
      icon: <FaFlask />
    },
    {
      id: 'dna_tool',
      label: t("gene.tab_dna_tool") || 'Phân Tích Tùy Chỉnh',
      icon: <FaMicroscope />
    },
    {
      id: 'bioinformatics',
      label: t("gene.tab_bioinfo") || 'Tin sinh học',
      icon: <FaTools />
    },
    {
      id: 'experimental',
      label: 'Cấu trúc 3D (AlphaFold)',
      icon: <FaReact />
    }
  ];

  return (
    <div className="w-full max-w-[1600px] mx-auto pt-1 pb-12 flex flex-col gap-4">
      {/* Top Header Bar: Back Button & Gene Quick Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white/80 backdrop-blur-md px-5 py-3.5 rounded-2xl md:rounded-3xl border border-gray-100 shadow-xs">
        <div className="flex items-center gap-3">
          <button 
            onClick={onBack}
            className="flex items-center gap-2 text-gray-700 hover:text-primary font-bold text-sm md:text-base transition-colors bg-white px-4 py-2 rounded-xl shadow-xs hover:shadow-sm border border-gray-200"
          >
            <FaArrowLeft /> {t("gene.db_back") || "Quay lại danh sách"}
          </button>
          
          <div className="hidden md:flex items-center gap-2 border-l border-gray-200 pl-3">
            <span className="font-extrabold text-gray-900 text-lg">{gene.name || gene.symbol || gene.uid}</span>
            <span className="text-xs text-gray-500 italic">(Manihot esculenta)</span>
            {gene.chromosome && (
              <span className="text-xs font-semibold bg-emerald-50 text-primary border border-emerald-200 px-2.5 py-0.5 rounded-full">
                NST {gene.chromosome}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-end sm:self-auto">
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

      {/* Horizontal Tab Navigation Bar - Balanced & Evenly Distributed Across Full Width */}
      <div 
        ref={tabNavRef}
        className="sticky top-2 sm:top-4 z-40 w-full bg-white/95 backdrop-blur-md rounded-2xl md:rounded-3xl p-2 border border-gray-200/80 shadow-md transition-shadow scroll-mt-2 sm:scroll-mt-4"
      >
        <nav 
          aria-label="Gene details tabs" 
          className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5 md:gap-2"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleTabClick(tab.id)}
                className={`group flex flex-col items-center justify-center text-center py-3 px-2 rounded-xl md:rounded-2xl transition-all duration-200 relative ${
                  isActive
                    ? 'bg-primary text-white shadow-md shadow-primary/25 font-bold scale-[1.02]'
                    : 'bg-white/60 text-gray-700 hover:text-primary hover:bg-emerald-50/70 hover:shadow-xs font-semibold border border-transparent hover:border-emerald-100'
                }`}
              >
                <span className={`text-lg md:text-xl mb-1.5 transition-transform duration-200 group-hover:scale-110 ${
                  isActive ? 'text-white' : 'text-gray-500 group-hover:text-primary'
                }`}>
                  {tab.icon}
                </span>
                <span className="text-xs leading-tight line-clamp-2 px-1">
                  {tab.label}
                </span>
                {isActive && (
                  <span className="absolute -bottom-1 w-6 h-1 bg-white rounded-full opacity-80"></span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Main Content Area - Expands full width underneath */}
      <main className="w-full min-w-0">
        <AnimatePresence mode="wait">
          {activeTab === 'overview' && (
            <GeneOverviewTab 
              key="overview"
              gene={gene}
              isInWorkspace={isInWorkspace}
              onAddToWorkspace={onAddToWorkspace}
              onRemoveFromWorkspace={onRemoveFromWorkspace}
              onNavigateTab={(tabId) => handleTabClick(tabId)}
            />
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

          {activeTab === 'genome_browser' && (
            <GeneBrowserTab 
              key="genome_browser"
              gene={gene}
              analysisData={analysisData}
              analysisLoading={analysisLoading}
            />
          )}

          {activeTab === 'blast' && (
            <GeneBlastTab 
              key="blast"
              sequence={analysisData?.sequence || ''}
              onSendToPrimer={(seq) => {
                sessionStorage.setItem('genePrimerSeq', seq);
                setActiveTab('primer');
              }}
            />
          )}

          {activeTab === 'primer' && (
            <GenePrimerTab 
              key="primer"
              sequence={analysisData?.sequence || ''}
              targetGene={gene}
              onSendToBlast={() => setActiveTab('blast')}
            />
          )}

          {activeTab === 'dna_tool' && (
            <GeneCustomAnalysisTab 
              key="dna_tool"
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
          )}

          {activeTab === 'bioinformatics' && (
            <GeneBioinfoTab 
              key="bioinformatics"
              analysisData={analysisData}
            />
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
