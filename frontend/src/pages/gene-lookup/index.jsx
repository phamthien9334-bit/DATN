import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  FaSearch, FaDna, FaSpinner, FaExclamationCircle, FaUpload, FaFileCsv, 
  FaCheckCircle, FaStar, FaRegStar, FaDownload, FaTrash, FaTimes, 
  FaDatabase, FaChartBar, FaChevronLeft, FaChevronRight, FaFilter,
  FaCompass, FaFlask
} from 'react-icons/fa';
import GeneDashboard from '../../components/dashboard/GeneDashboard';
import BlastTool from '../../components/tools/BlastTool';
import PrimerTool from '../../components/tools/PrimerTool';
import { useTranslation } from "react-i18next";
import AnimatedPage from '../../components/common/AnimatedPage';
import StatTiles from '../../components/common/StatTiles';
import ExpressionPanel from '../../components/common/ExpressionPanel';
import { isManesId, lookupExpression } from '../../components/common/expressionApi';
import { useAuth } from '../../providers/AuthProvider';

// Size of the local cassava gene database browsed by /api/genes/all (Manihot esculenta v8).
const TOTAL_GENES = 36299;
const EXAMPLE_SEARCHES = ['MeGBSS1', 'SWEET', 'starch synthase', '110616119'];

// ========================
// My Workspace (localStorage)
// ========================
function useWorkspace() {
  const [workspace, setWorkspace] = useState(() => {
    try {
      const saved = localStorage.getItem('cassavaWorkspace');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  useEffect(() => {
    localStorage.setItem('cassavaWorkspace', JSON.stringify(workspace));
  }, [workspace]);

  const addGene = useCallback((gene) => {
    setWorkspace(prev => {
      if (prev.some(g => g.uid === gene.uid)) return prev;
      return [...prev, { uid: gene.uid, name: gene.name, description: gene.description, organism: gene.organism, chromosome: gene.chromosome }];
    });
  }, []);

  const removeGene = useCallback((uid) => {
    setWorkspace(prev => prev.filter(g => g.uid !== uid));
  }, []);

  const isInWorkspace = useCallback((uid) => {
    return workspace.some(g => g.uid === uid);
  }, [workspace]);

  const clearWorkspace = useCallback(() => setWorkspace([]), []);

  return { workspace, addGene, removeGene, isInWorkspace, clearWorkspace };
}

export default function GeneLookup() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  // A link such as ?q=RBCS beats whatever was searched earlier in this tab.
  const [isNewLink] = useState(() => {
    const linked = searchParams.get("q");
    return Boolean(linked) && linked !== sessionStorage.getItem('geneLookupQuery');
  });
  const { token } = useAuth();
  const [mode, setMode] = useState(() => (!isNewLink && sessionStorage.getItem('geneLookupMode')) || 'search');
  const [searchQuery, setSearchQuery] = useState(() => (isNewLink ? searchParams.get("q") : sessionStorage.getItem('geneLookupQuery')) || '');
  // What the results on screen belong to; searchQuery is only what is typed.
  const [submittedQuery, setSubmittedQuery] = useState(searchQuery);
  const [searchField, setSearchField] = useState(() => (!isNewLink && sessionStorage.getItem('geneLookupField')) || 'all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Private tissue expression. Never written to sessionStorage; looked up again
  // after a reload for the restored query.
  const [expression, setExpression] = useState(null);
  const [restoredQuery] = useState(searchQuery);
  // Number of the latest search; answers to earlier ones are dropped.
  const latestSearch = useRef(0);
  useEffect(() => {
    let active = true;
    lookupExpression(restoredQuery, token).then(result => { if (active && latestSearch.current === 0) setExpression(result); });
    return () => { active = false; };
  }, [restoredQuery, token]);
  
  // Search state
  const [results, setResults] = useState(() => {
    const saved = !isNewLink && sessionStorage.getItem('geneLookupResults');
    return saved ? JSON.parse(saved) : [];
  });
  const [selectedGene, setSelectedGene] = useState(() => {
    const saved = !isNewLink && sessionStorage.getItem('geneLookupSelectedGene');
    return saved ? JSON.parse(saved) : null;
  });

  useEffect(() => sessionStorage.setItem('geneLookupMode', mode), [mode]);
  useEffect(() => sessionStorage.setItem('geneLookupQuery', submittedQuery), [submittedQuery]);
  useEffect(() => sessionStorage.setItem('geneLookupField', searchField), [searchField]);
  useEffect(() => sessionStorage.setItem('geneLookupResults', JSON.stringify(results)), [results]);
  useEffect(() => {
    if (selectedGene) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      sessionStorage.setItem('geneLookupSelectedGene', JSON.stringify(selectedGene));
    } else {
      sessionStorage.removeItem('geneLookupSelectedGene');
    }
  }, [selectedGene]);

  // Explore & Pagination State across 36,299 genes
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [selectedChromosome, setSelectedChromosome] = useState('all');
  const [chromosomesList, setChromosomesList] = useState([]);
  const [isExploreMode, setIsExploreMode] = useState(false);

  useEffect(() => {
    fetch("/api/genes/chromosomes")
      .then(r => r.json())
      .then(d => { if (Array.isArray(d)) setChromosomesList(d); })
      .catch(() => {});
  }, []);

  // Analyze state
  const [selectedFile, setSelectedFile] = useState(null);
  const [analysisResult, setAnalysisResult] = useState(() => {
    const saved = sessionStorage.getItem('geneLookupAnalysis');
    return saved ? JSON.parse(saved) : null;
  });
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (analysisResult) sessionStorage.setItem('geneLookupAnalysis', JSON.stringify(analysisResult));
    else sessionStorage.removeItem('geneLookupAnalysis');
  }, [analysisResult]);

  // Workspace
  const { workspace, addGene, removeGene, isInWorkspace, clearWorkspace } = useWorkspace();
  const [showWorkspace, setShowWorkspace] = useState(false);
  const [bulkDownloading, setBulkDownloading] = useState(false);

  // Stats
  const [stats, setStats] = useState(null);
  useEffect(() => {
    fetch("/api/genes/stats")
      .then(r => r.json())
      .then(d => setStats(d))
      .catch(() => {});
  }, []);

  const fetchGenes = async (query, field) => {
    try {
      const searchUrl = `/api/genes/search?q=${encodeURIComponent(query)}&field=${field}&limit=100`;
      const res = await fetch(searchUrl);
      if (!res.ok) {
        throw new Error(t("gene.err_network"));
      }
      const data = await res.json();
      return data;
    } catch {
      throw new Error(t("gene.err_network") || "Lỗi kết nối Backend");
    }
  };

  // The ?q= of a link is opened once. Any other search removes it from the URL,
  // so a reload restores that search instead of the link.
  const openedLink = useRef(
    isNewLink || (mode === 'search' && results.length === 0 && !selectedGene) ? null : searchParams.get("q")
  );
  const leaveLink = (query) => {
    const linked = searchParams.get("q");
    if (linked === null || linked === query) return;
    openedLink.current = null;
    setSearchParams({}, { replace: true });
  };

  const runSearch = async (query, field) => {
    if (!query.trim()) return;

    const searchId = ++latestSearch.current;
    leaveLink(query);
    // A locus ID is matched as a whole, so the field filter does not apply to it.
    if (isManesId(query)) {
      field = 'all';
      setSearchField('all');
    }
    setSearchQuery(query);
    setSubmittedQuery(query);
    setLoading(true);
    setError(null);
    setResults([]);
    setSelectedGene(null);
    setAnalysisResult(null);
    setIsExploreMode(false);
    setExpression(null);

    try {
      // A match stops here: the public search would forward the ID to NCBI,
      // UniProt and Ensembl, which know nothing about this dataset.
      const found = await lookupExpression(query, token);
      if (searchId !== latestSearch.current) return;
      setExpression(found);
      if (found?.status === 'ok') return;

      const data = await fetchGenes(query, field);
      if (searchId !== latestSearch.current) return;
      setResults(data);
      setTotalCount(data.length);
      setPage(1);
      setTotalPages(1);
    } catch (err) {
      if (searchId === latestSearch.current) setError(err.message);
    } finally {
      if (searchId === latestSearch.current) setLoading(false);
    }
  };

  useEffect(() => {
    const linked = searchParams.get("q");
    if (!linked || linked === openedLink.current) return;
    openedLink.current = linked;
    setMode('search');
    runSearch(linked, 'all');
    // Only a new link may start a search, not a change of results or token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const onSearchSubmit = (e) => {
    e.preventDefault();
    runSearch(searchQuery, searchField);
  };

  const loadExploreGenes = async (pageNum = 1, chr = selectedChromosome) => {
    const searchId = ++latestSearch.current;
    leaveLink("");
    setSearchQuery("");
    setSubmittedQuery("");
    setLoading(true);
    setError(null);
    setSelectedGene(null);
    setAnalysisResult(null);
    setMode('search');
    setIsExploreMode(true);
    setExpression(null);

    try {
      const chrParam = chr && chr !== 'all' ? `&chromosome=${encodeURIComponent(chr)}` : '';
      const res = await fetch(`/api/genes/all?page=${pageNum}&limit=50${chrParam}`);
      if (!res.ok) throw new Error(t("gene.err_network"));
      const data = await res.json();
      if (searchId !== latestSearch.current) return;
      setResults(data.genes || []);
      setPage(data.page || pageNum);
      setTotalPages(data.total_pages || 1);
      setTotalCount(data.total || (data.genes || []).length);
    } catch (err) {
      if (searchId === latestSearch.current) setError(err.message);
    } finally {
      if (searchId === latestSearch.current) setLoading(false);
    }
  };

  const onExploreGenes = () => {
    loadExploreGenes(1, selectedChromosome);
  };

  const onChromosomeChange = (chr) => {
    setSelectedChromosome(chr);
    loadExploreGenes(1, chr);
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setSelectedFile(file);
      setError(null);
      setAnalysisResult(null);
    }
  };

  const onAnalyzeSubmit = async () => {
    if (!selectedFile) return;

    setLoading(true);
    setError(null);
    setAnalysisResult(null);

    const formData = new FormData();
    formData.append("file", selectedFile);

    try {
      const res = await fetch("/api/genes/analyze-file", {
        method: "POST",
        body: formData
      });
      
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || t("gd.file_error"));
      }
      
      setAnalysisResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Bulk FASTA download
  const onBulkDownload = async () => {
    if (workspace.length === 0) return;
    setBulkDownloading(true);
    try {
      const res = await fetch("/api/workspace/bulk-fasta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gene_ids: workspace.map(g => g.uid) })
      });
      const data = await res.json();
      const allFasta = (data.results || [])
        .filter(r => r.fasta)
        .map(r => `>${r.gene_name} (ID: ${r.gene_id})\n${r.fasta.includes('>') ? r.fasta.split('\n').slice(1).join('\n') : r.fasta}`)
        .join('\n\n');
      
      const blob = new Blob([allFasta], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `workspace_${workspace.length}_genes.fasta`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(`${t("gd.fasta_error")}: ${err.message}`);
    } finally {
      setBulkDownloading(false);
    }
  };

  return (
    <AnimatedPage className="min-h-screen flex flex-col w-full relative overflow-x-clip bg-gradient-to-br from-green-50 to-white pb-20 border-b border-gray-100">
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute top-0 right-0 w-[800px] h-[800px] bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3"></div>
        <div className="absolute bottom-0 left-0 w-[600px] h-[600px] bg-green-50/50 rounded-full blur-3xl translate-y-1/2 -translate-x-1/4"></div>
      </div>

      {/* Workspace Sidebar Drawer */}
      <AnimatePresence>
        {showWorkspace && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/30 backdrop-blur-sm z-[60]"
              onClick={() => setShowWorkspace(false)}
            />
            <motion.div
              initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-white shadow-2xl z-[60] flex flex-col"
            >
              <div className="p-6 bg-gradient-to-r from-primary to-primary-light text-white flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-black">{t("gene.workspace_title") || "My Workspace"}</h3>
                  <p className="text-white/80 text-sm">{workspace.length} {t("gene.workspace_genes") || "gen đã lưu"}</p>
                </div>
                <button onClick={() => setShowWorkspace(false)} className="p-2 hover:bg-white/20 rounded-xl transition-colors">
                  <FaTimes className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-3">
                {workspace.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-center py-20">
                    <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mb-6">
                      <FaRegStar className="text-gray-300 text-3xl" />
                    </div>
                    <h4 className="text-lg font-bold text-gray-400 mb-2">{t("gene.workspace_empty") || "Chưa có gen nào"}</h4>
                    <p className="text-gray-400 text-sm max-w-xs">{t("gene.workspace_empty_desc") || "Nhấn biểu tượng ngôi sao trên kết quả tìm kiếm hoặc trong bảng phân tích để lưu gen vào đây."}</p>
                  </div>
                ) : (
                  workspace.map(gene => (
                    <motion.div 
                      key={gene.uid}
                      layout
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      className="bg-gray-50 rounded-2xl p-4 border border-gray-100 flex items-start justify-between gap-3 hover:border-primary/30 transition-colors"
                    >
                      <div className="flex-1 min-w-0 cursor-pointer" onClick={() => { setSelectedGene(gene); setShowWorkspace(false); }}>
                        <h5 className="font-bold text-gray-800 truncate hover:text-primary transition-colors">{gene.name}</h5>
                        <p className="text-xs text-gray-500">ID: {gene.uid} {gene.chromosome && `• Chr ${gene.chromosome}`}</p>
                        <p className="text-xs text-gray-400 truncate mt-1">{gene.description}</p>
                      </div>
                      <button 
                        onClick={() => removeGene(gene.uid)}
                        className="p-2 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all shrink-0"
                      >
                        <FaTrash className="w-3.5 h-3.5" />
                      </button>
                    </motion.div>
                  ))
                )}
              </div>

              {workspace.length > 0 && (
                <div className="p-6 border-t border-gray-100 space-y-3">
                  <button 
                    onClick={onBulkDownload}
                    disabled={bulkDownloading}
                    className="w-full bg-primary hover:bg-primary-dark text-white font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 transition-colors shadow-lg shadow-primary/20 disabled:opacity-60"
                  >
                    {bulkDownloading ? <FaSpinner className="animate-spin" /> : <FaDownload />}
                    {bulkDownloading ? (t("gene.workspace_downloading") || "Đang tải...") : (t("gene.workspace_download_all") || `Tải FASTA (${workspace.length} gen)`)}
                  </button>
                  <button 
                    onClick={clearWorkspace}
                    className="w-full bg-gray-100 hover:bg-red-50 text-gray-500 hover:text-red-500 font-bold py-3 rounded-xl flex items-center justify-center gap-2 transition-colors"
                  >
                    <FaTrash className="w-3.5 h-3.5" /> {t("gene.workspace_clear") || "Xóa tất cả"}
                  </button>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {selectedGene ? (
          <motion.div 
            key="dashboard" 
            initial={{ opacity: 0, y: 8 }} 
            animate={{ opacity: 1, y: 0 }} 
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-12 pt-28 md:pt-32 pb-20"
          >
            <GeneDashboard 
              gene={selectedGene} 
              onBack={() => setSelectedGene(null)} 
              onAddToWorkspace={addGene}
              isInWorkspace={isInWorkspace(selectedGene.uid)}
              onRemoveFromWorkspace={() => removeGene(selectedGene.uid)}
            />
          </motion.div>
        ) : (
          <motion.div 
            key="main"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="flex-1 flex flex-col pt-28 md:pt-32 pb-20 px-4 sm:px-6 lg:px-8 xl:px-12 max-w-[1600px] mx-auto w-full"
          >
            {/* Workspace FAB */}
            <button
              onClick={() => setShowWorkspace(true)}
              className="fixed bottom-8 right-8 z-40 bg-primary hover:bg-primary-dark text-white w-14 h-14 md:w-16 md:h-16 rounded-full shadow-2xl shadow-primary/40 flex items-center justify-center transition-all hover:scale-105 active:scale-95"
              title={t("gene.workspace_title") || "Danh sách gen đã lưu"}
            >
              <FaStar className="w-5 h-5 md:w-6 md:h-6" />
              {workspace.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs font-bold w-5 h-5 md:w-6 md:h-6 rounded-full flex items-center justify-center border-2 border-white shadow-sm">
                  {workspace.length}
                </span>
              )}
            </button>

            {/* Header */}
            <div className={`transition-all duration-500 ease-in-out flex flex-col items-center w-full ${mode !== 'search' || results.length > 0 || analysisResult || loading || error ? 'mt-0' : 'mt-2 md:mt-6'}`}>
              <h1 className="text-4xl md:text-5xl font-black text-gray-900 mb-3 text-center leading-tight relative z-10">
                {t("gene.title_1") || "Tra cứu"} <span className="text-primary">{t("gene.title_2") || "gen sắn"}</span>
              </h1>
              <p className="text-base md:text-lg text-gray-600 mb-6 text-center max-w-2xl leading-relaxed">
                {t("gene.desc")}
              </p>

              {/* Dashboard Statistics Panel (Only on main search mode) */}
              {stats && mode === 'search' && !isExploreMode && results.length === 0 && (
                <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="w-full max-w-4xl mb-8 z-10">
                  <StatTiles items={[
                    { icon: FaDatabase, value: TOTAL_GENES.toLocaleString(), label: t("gene.stats_total") },
                    { icon: FaSearch, value: stats.total_searches_cached || 0, label: t("gene.stats_searches") },
                    { icon: FaDna, value: stats.total_fastas_downloaded || 0, label: t("gene.stats_fastas") },
                  ]} />
                </motion.div>
              )}

              {/* Mode Toggle Tabs */}
              <div className="xl:sticky xl:top-28 xl:z-30 flex flex-col xl:flex-row gap-4 items-center justify-center w-full max-w-4xl xl:max-w-6xl mb-8">
                <div className="grid grid-cols-2 lg:flex bg-white/95 backdrop-blur-md rounded-full p-1.5 shadow-md border border-gray-200/80 w-full gap-1">
                  <button
                    onClick={() => { setMode('search'); setIsExploreMode(false); setError(null); }}
                    className={`lg:flex-auto lg:whitespace-nowrap py-3 px-3 xl:px-4 rounded-full font-semibold text-sm xl:text-base transition-all flex items-center justify-center gap-2 ${mode === 'search' && !isExploreMode ? 'bg-primary text-white shadow-md' : 'text-gray-600 hover:text-primary'}`}
                  >
                    <FaSearch className="w-4 h-4 shrink-0" /> {t("gene.tab_search") || "Tra cứu gen"}
                  </button>
                  <button
                    onClick={() => { setMode('blast'); setIsExploreMode(false); setError(null); }}
                    className={`lg:flex-auto lg:whitespace-nowrap py-3 px-3 xl:px-4 rounded-full font-semibold text-sm xl:text-base transition-all flex items-center justify-center gap-2 ${mode === 'blast' ? 'bg-primary text-white shadow-md shadow-primary/30' : 'text-gray-600 hover:text-primary'}`}
                  >
                    <FaDna className="w-4 h-4 shrink-0" /> {t("gene.tab_blast")}
                  </button>
                  <button
                    onClick={() => { setMode('primer'); setIsExploreMode(false); setError(null); }}
                    className={`lg:flex-auto lg:whitespace-nowrap py-3 px-3 xl:px-4 rounded-full font-semibold text-sm xl:text-base transition-all flex items-center justify-center gap-2 ${mode === 'primer' ? 'bg-primary text-white shadow-md shadow-primary/30' : 'text-gray-600 hover:text-primary'}`}
                  >
                    <FaFlask className="w-4 h-4 shrink-0" /> {t("gene.tab_primer")}
                  </button>
                  <button
                    onClick={() => { setMode('analyze'); setIsExploreMode(false); setError(null); }}
                    className={`lg:flex-auto lg:whitespace-nowrap py-3 px-3 xl:px-4 rounded-full font-semibold text-sm xl:text-base transition-all flex items-center justify-center gap-2 ${mode === 'analyze' ? 'bg-primary text-white shadow-md' : 'text-gray-600 hover:text-primary'}`}
                  >
                    <FaChartBar className="w-4 h-4 shrink-0" /> {t("gene.tab_analyze") || "Phân tích CSV"}
                  </button>
                </div>
                
                <button
                  onClick={onExploreGenes}
                  className={`shadow-md hover:shadow-lg px-6 py-3 rounded-full font-semibold text-sm md:text-base transition-all whitespace-nowrap border flex items-center gap-2 ${isExploreMode ? 'bg-primary text-white border-primary' : 'bg-white text-primary border-primary/30 hover:bg-green-50'}`}
                >
                  <FaCompass className="w-4 h-4" /> {t("gene.explore_btn", { count: TOTAL_GENES.toLocaleString() })}
                </button>
              </div>

              {/* Search Form */}
              {mode === 'search' && !isExploreMode && (
                <form onSubmit={onSearchSubmit} className="w-full max-w-4xl relative group">
                  <div className="absolute inset-0 bg-primary/20 blur-xl rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
                  <div className="relative flex flex-wrap sm:flex-nowrap items-center bg-white border-2 border-gray-100 rounded-3xl sm:rounded-full p-2 shadow-2xl shadow-gray-200/50 hover:border-primary/30 focus-within:border-primary transition-all duration-300">
                    <div className="order-last sm:order-none w-full sm:w-auto mt-2 sm:mt-0 pt-2 pb-1 sm:py-0 pl-4 sm:pl-6 pr-2 text-gray-500 border-t sm:border-t-0 sm:border-r border-gray-100 flex items-center">
                      <FaSearch className="w-5 h-5 mr-3 text-gray-400" />
                      <select 
                        value={searchField}
                        onChange={(e) => setSearchField(e.target.value)}
                        className="flex-1 sm:flex-none min-w-0 py-2 sm:py-0 bg-transparent border-none text-sm md:text-base font-semibold text-gray-700 focus:outline-none focus:ring-0 cursor-pointer"
                      >
                        <option value="all">{t("gd.f_all")}</option>
                        <option value="id">ID / UID</option>
                        <option value="name">{t("gd.f_name")}</option>
                        <option value="description">{t("gd.f_desc")}</option>
                        <option value="chromosome">{t("gd.f_chr")}</option>
                      </select>
                    </div>
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        if (isManesId(e.target.value)) setSearchField('all');
                      }}
                      aria-describedby="gene-search-hint"
                      placeholder={t("gene.search_ph") || "Tìm gen sắn: RBCS, DREB, atpA, 110616119, Manes..."}
                      className="flex-1 bg-transparent border-none px-4 py-3.5 text-base md:text-lg text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-0 min-w-0"
                    />
                    <button 
                      type="submit"
                      disabled={loading}
                      className="bg-primary hover:bg-primary-dark text-white px-6 md:px-8 py-3.5 rounded-full font-bold text-base md:text-lg transition-all flex items-center gap-2.5 disabled:opacity-70 disabled:cursor-not-allowed shadow-md"
                    >
                      {loading ? <FaSpinner className="animate-spin w-5 h-5" /> : (t("gene.btn_search") || "Tìm kiếm")}
                    </button>
                  </div>
                  <p id="gene-search-hint" className="relative mt-4 px-6 text-center text-sm text-gray-600">{t("expression.search_hint")}</p>
                </form>
              )}
              {mode === 'search' && !isExploreMode && results.length === 0 && !loading && (
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-sm text-gray-600">
                  <span>{t("gd.try")}</span>
                  {EXAMPLE_SEARCHES.map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => { setSearchField('all'); runSearch(example, 'all'); }}
                      className="px-3 py-1.5 rounded-full bg-white border border-gray-200 font-semibold text-gray-700 hover:border-primary hover:text-primary transition-colors"
                    >
                      {example}
                    </button>
                  ))}
                  <Link to="/huong-dan#tim-gen" className="ml-1 font-semibold text-primary hover:underline">{t("gd.guide_link")}</Link>
                </div>
              )}

              {/* Analyze Upload Form */}
              {mode === 'analyze' && (
                <div className="w-full max-w-4xl flex flex-col items-center">
                  <div 
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full bg-white border-2 border-dashed border-primary/40 rounded-3xl p-6 md:p-12 flex flex-col items-center justify-center cursor-pointer hover:bg-primary/5 hover:border-primary transition-all shadow-xl shadow-gray-200/50 group"
                  >
                    <input 
                      type="file" 
                      accept=".csv, .xlsx, .xls"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    {selectedFile ? (
                      <>
                        <FaFileCsv className="w-16 h-16 text-primary mb-4" />
                        <h3 className="text-xl font-bold text-gray-800">{selectedFile.name}</h3>
                        <p className="text-gray-500 mt-2">{t("gene.upload_selected")} ({Math.round(selectedFile.size / 1024)} KB)</p>
                      </>
                    ) : (
                      <>
                        <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                          <FaUpload className="w-8 h-8 text-primary" />
                        </div>
                        <h3 className="text-2xl font-bold text-gray-800 mb-2">{t("gene.upload_title")}</h3>
                        <p className="text-gray-500 text-center max-w-md">{t("gene.upload_desc")}</p>
                      </>
                    )}
                  </div>
                  
                  {selectedFile && (
                    <button 
                      onClick={onAnalyzeSubmit}
                      disabled={loading}
                      className="mt-8 bg-primary hover:bg-primary-dark text-white px-6 md:px-12 py-4 rounded-full font-bold text-lg transition-all flex items-center gap-3 disabled:opacity-70 shadow-lg"
                    >
                      {loading ? <FaSpinner className="animate-spin w-5 h-5" /> : t("gene.btn_analyze_now")}
                    </button>
                  )}
                </div>
              )}

              {/* BLAST Suite (Integrated) */}
              {mode === 'blast' && (
                <div className="w-full">
                  <BlastTool 
                    onSelectGene={(gene) => setSelectedGene(gene)}
                    onSendToPrimer={(seq) => {
                      sessionStorage.setItem('genePrimerSeq', seq);
                      setMode('primer');
                    }}
                  />
                </div>
              )}

              {/* Primer Design & Primer-BLAST (Integrated) */}
              {mode === 'primer' && (
                <div className="w-full">
                  <PrimerTool 
                    initialSequence={sessionStorage.getItem('genePrimerSeq') || ''}
                    onSendToBlast={() => {
                      setMode('blast');
                    }}
                  />
                </div>
              )}
            </div>

            {/* Error Message */}
            {error && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-12 p-6 bg-red-50 text-red-600 rounded-2xl flex items-center gap-4 border border-red-100 max-w-3xl mx-auto w-full shadow-sm">
                <FaExclamationCircle className="w-6 h-6 shrink-0" />
                <p className="font-medium text-lg">{error}</p>
              </motion.div>
            )}

            {/* Skeleton Loading State */}
            {loading && (
              <motion.div 
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} 
                className={`w-full ${mode === 'search' ? 'mt-16' : 'mt-12'}`}
              >
                {mode === 'search' ? (
                  <>
                    <div className="flex items-center justify-between mb-8 border-b border-gray-200 pb-4">
                      <div className="h-8 bg-gray-200 rounded-full w-48 animate-pulse"></div>
                      <div className="h-8 bg-gray-200 rounded-full w-32 animate-pulse"></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {[...Array(6)].map((_, i) => (
                        <div key={i} className="bg-white/60 p-5 md:p-8 rounded-[2rem] border border-gray-100 shadow-md h-full min-h-[250px] flex flex-col justify-between animate-pulse">
                          <div>
                            <div className="flex justify-between items-start mb-6">
                              <div className="h-8 bg-gray-300 rounded-lg w-1/2"></div>
                              <div className="h-6 bg-gray-200 rounded-md w-1/4"></div>
                            </div>
                            <div className="space-y-3 mb-6">
                              <div className="h-4 bg-gray-200 rounded-full w-full"></div>
                              <div className="h-4 bg-gray-200 rounded-full w-5/6"></div>
                              <div className="h-4 bg-gray-200 rounded-full w-4/6"></div>
                            </div>
                          </div>
                          <div className="mt-4 pt-6 border-t border-gray-100 flex gap-4">
                            <div className="h-12 bg-primary/20 rounded-xl w-full"></div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="w-full max-w-4xl mx-auto bg-white rounded-[2rem] shadow-xl overflow-hidden border border-gray-100 p-5 md:p-8 flex flex-col items-center justify-center min-h-[400px]">
                     <div className="relative flex justify-center items-center mb-8">
                       <div className="w-24 h-24 border-4 border-gray-100 border-t-primary rounded-full animate-spin"></div>
                       <FaDna className="absolute text-primary w-8 h-8 animate-pulse" />
                     </div>
                     <p className="text-2xl font-bold text-gray-700 mb-2">{t("gene.analyzing_title")}</p>
                     <p className="text-gray-500">{t("gene.analyzing_desc")}</p>
                  </div>
                )}
              </motion.div>
            )}

            {/* Private tissue expression */}
            {mode === 'search' && expression && (token || expression.status === 'login') && (
              <ExpressionPanel result={expression} />
            )}

            {/* Empty Search Results */}
            {!loading && !error && mode === 'search' && !expression && results.length === 0 && submittedQuery && (
               <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-20 text-center py-10 text-gray-500 text-xl font-medium">
                 {t("gene.no_result") || "Không tìm thấy kết quả cho"} "{submittedQuery}".
                 <p className="mt-2 text-base font-normal">{t("gd.no_result_tip")}</p>
               </motion.div>
            )}

            {/* Search / Explore Results Grid */}
            {!loading && mode === 'search' && results.length > 0 && (
              <motion.div 
                initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: "easeOut" }}
                className="mt-12 w-full"
              >
                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-6 border-b border-gray-200 pb-4">
                  <div>
                    <h3 className="text-2xl font-bold text-gray-900">
                      {isExploreMode ? t("gd.explore_title", { total: TOTAL_GENES.toLocaleString() }) : (t("gene.result_title") || "Kết quả tra cứu")}
                    </h3>
                    <p className="text-sm md:text-base text-gray-600 mt-1">
                      {t("gd.total", { total: (totalCount || results.length).toLocaleString() })}
                      {isExploreMode && totalPages > 1 && ` (${t("gd.page", { page, pages: totalPages })})`}
                    </p>
                  </div>
                  
                  {/* Chromosome Filter Dropdown */}
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-sm font-semibold text-gray-600 flex items-center gap-1.5">
                      <FaFilter className="w-3.5 h-3.5 text-primary" /> {t("gd.filter_chr")}
                    </span>
                    <select
                      value={selectedChromosome}
                      onChange={(e) => onChromosomeChange(e.target.value)}
                      className="bg-white border border-gray-300 text-sm font-semibold text-gray-700 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer shadow-sm hover:border-primary/50 transition-colors"
                    >
                      <option value="all">{t("gd.all_chr", { total: TOTAL_GENES.toLocaleString() })}</option>
                      {chromosomesList.map((chr) => (
                        <option key={chr.chromosome} value={chr.chromosome}>
                          {t("gd.chr_count", { chr: chr.chromosome, total: chr.count.toLocaleString() })}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {results.map((gene, idx) => (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: (idx % 10) * 0.03 }}
                      key={gene.uid} 
                      className="bg-white rounded-3xl p-6 md:p-8 border border-gray-200 shadow-sm hover:shadow-xl hover:border-primary/40 hover:-translate-y-1 transition-all duration-300 group cursor-pointer flex flex-col justify-between h-full"
                      onClick={() => setSelectedGene(gene)}
                    >
                      <div>
                        <div className="flex justify-between items-start mb-4">
                          <div>
                            <h4 className="text-2xl font-bold text-gray-900 group-hover:text-primary transition-colors leading-tight">
                              {gene.name}
                            </h4>
                            {gene.chromosome && (
                              <span className="inline-block mt-1.5 bg-green-50 text-primary-dark border border-green-200 text-xs md:text-sm font-semibold px-3 py-1 rounded-full">
                                {t("gd.chr_short", { chr: gene.chromosome })}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                isInWorkspace(gene.uid) ? removeGene(gene.uid) : addGene(gene);
                              }}
                              className={`p-2.5 rounded-xl transition-all ${isInWorkspace(gene.uid) ? 'text-amber-500 bg-amber-50 hover:bg-amber-100' : 'text-gray-400 hover:text-amber-500 hover:bg-amber-50'}`}
                              title={isInWorkspace(gene.uid) ? t("gd.ws_remove") : t("gd.ws_add")}
                            >
                              {isInWorkspace(gene.uid) ? <FaStar className="w-4 h-4" /> : <FaRegStar className="w-4 h-4" />}
                            </button>
                            <span className="bg-gray-100 text-gray-700 text-xs md:text-sm font-medium px-3 py-1.5 rounded-lg border border-gray-200">
                              UID: {gene.uid}
                            </span>
                          </div>
                        </div>
                        <p className="text-gray-700 text-base font-normal mb-4 text-justify leading-relaxed">{gene.description}</p>
                        {gene.summary && <p className="text-gray-500 text-sm line-clamp-3 text-justify leading-relaxed">{t(`gd.note_${gene.uid}`, { defaultValue: gene.summary })}</p>}
                      </div>
                      
                      <div className="mt-6 pt-5 border-t border-gray-100 flex gap-4">
                        <button 
                          onClick={(e) => { e.stopPropagation(); setSelectedGene(gene); }}
                          className="flex-1 bg-primary text-white font-semibold text-base py-3.5 rounded-xl shadow-sm hover:bg-primary-dark transition-colors text-center"
                        >
                          {t("gene.btn_open") || "Xem chi tiết gen"}
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </div>

                {/* Pagination Controls */}
                {isExploreMode && totalPages > 1 && (
                  <div className="mt-12 flex items-center justify-center gap-4">
                    <button
                      onClick={() => loadExploreGenes(Math.max(1, page - 1), selectedChromosome)}
                      disabled={page <= 1 || loading}
                      className="px-5 py-3 rounded-2xl bg-white border border-gray-200 text-gray-700 font-semibold text-sm md:text-base hover:border-primary hover:text-primary transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-sm flex items-center gap-2"
                    >
                      <FaChevronLeft className="w-3.5 h-3.5" /> {t("gd.prev")}
                    </button>
                    
                    <span className="text-sm md:text-base font-semibold text-gray-700 bg-white border border-gray-200 px-5 py-3 rounded-2xl shadow-sm">
                      {t("gd.page", { page, pages: totalPages })}
                    </span>

                    <button
                      onClick={() => loadExploreGenes(Math.min(totalPages, page + 1), selectedChromosome)}
                      disabled={page >= totalPages || loading}
                      className="px-5 py-3 rounded-2xl bg-white border border-gray-200 text-gray-700 font-semibold text-sm md:text-base hover:border-primary hover:text-primary transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-sm flex items-center gap-2"
                    >
                      {t("gd.next")} <FaChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </motion.div>
            )}

            {/* Analyze Results Panel */}
            {!loading && mode === 'analyze' && analysisResult && (
              <motion.div 
                initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
                className="mt-12 w-full max-w-4xl mx-auto bg-white rounded-3xl shadow-xl shadow-gray-200/50 overflow-hidden border border-gray-100"
              >
                <div className="bg-gradient-to-r from-primary to-primary p-6 md:p-8 text-white flex items-center justify-between">
                  <div>
                    <h3 className="text-2xl md:text-3xl font-bold mb-2">{t("gd.rep_title")}</h3>
                    <p className="text-white/90 flex items-center gap-2 text-sm md:text-base">
                      <FaCheckCircle /> {analysisResult.message}
                    </p>
                  </div>
                  <FaFileCsv className="w-14 h-14 opacity-20" />
                </div>
                
                <div className="p-6 md:p-8">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6 mb-8">
                    <div className="bg-gray-50 p-5 rounded-2xl border border-gray-100 text-center">
                      <p className="text-sm font-semibold text-gray-600 mb-1">{t("gd.rep_rows")}</p>
                      <p className="text-2xl md:text-3xl font-bold text-gray-900">{analysisResult.total_rows}</p>
                    </div>
                    <div className="bg-gray-50 p-5 rounded-2xl border border-gray-100 text-center">
                      <p className="text-sm font-semibold text-gray-600 mb-1">{t("gd.rep_cols")}</p>
                      <p className="text-2xl md:text-3xl font-bold text-gray-900">{analysisResult.columns.length}</p>
                    </div>
                    <div className="bg-primary/5 p-5 rounded-2xl border border-primary/20 text-center">
                      <p className="text-sm font-semibold text-primary mb-1">{t("gene.detected_ids") || "Mã gen nhận diện"}</p>
                      <p className="text-2xl md:text-3xl font-bold text-primary">{analysisResult.detected_count || 0}</p>
                    </div>
                    <div className="bg-gray-50 p-5 rounded-2xl border border-gray-100 text-center">
                      <p className="text-sm font-semibold text-gray-600 mb-1">{t("gd.rep_missing")}</p>
                      <p className="text-2xl md:text-3xl font-bold text-red-500">{analysisResult.missing_values}</p>
                    </div>
                  </div>

                  {analysisResult.ncbi_genes && analysisResult.ncbi_genes.length > 0 && (
                    <div className="mb-8">
                      <div className="flex items-center justify-between mb-4 border-b border-gray-100 pb-3">
                        <h4 className="font-bold text-gray-800 text-xl flex items-center gap-2">
                          <FaDna className="text-primary" /> {t("gene.ncbi_results") || "Kết quả truy vấn hệ thống"}
                        </h4>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {analysisResult.ncbi_genes.map(gene => (
                          <div key={gene.uid} className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm hover:shadow-md hover:border-primary/40 transition-all cursor-pointer group" onClick={() => setSelectedGene(gene)}>
                            <div className="flex justify-between items-start mb-2">
                              <h5 className="font-bold text-lg text-gray-900 group-hover:text-primary transition-colors line-clamp-1" title={gene.name}>{gene.name}</h5>
                            </div>
                            <span className="inline-block bg-primary/10 text-primary text-xs md:text-sm font-semibold px-2.5 py-1 rounded mb-2">{gene.uid}</span>
                            <p className="text-gray-600 text-sm line-clamp-2 leading-relaxed">{gene.description}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  <h4 className="font-bold text-gray-800 mb-4 text-xl">{t("gd.rep_preview")}</h4>
                  <div className="overflow-x-auto rounded-2xl border border-gray-200 shadow-sm">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-gray-50 text-gray-700 text-sm font-semibold">
                          {analysisResult.columns.slice(0, 8).map(col => (
                            <th key={col} className="px-4 py-3.5 border-b border-gray-200 whitespace-nowrap">{col}</th>
                          ))}
                          {analysisResult.columns.length > 8 && <th className="px-4 py-3.5 border-b border-gray-200">...</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {analysisResult.preview.map((row, i) => (
                          <tr key={i} className="hover:bg-gray-50 border-b border-gray-100 last:border-0">
                            {analysisResult.columns.slice(0, 8).map(col => (
                              <td key={col} className="px-4 py-3 text-sm text-gray-700 truncate max-w-[160px]">{String(row[col])}</td>
                            ))}
                            {analysisResult.columns.length > 8 && <td className="px-4 py-3 text-sm text-gray-500">...</td>}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            )}

          </motion.div>
        )}
      </AnimatePresence>
    </AnimatedPage>
  );
}
