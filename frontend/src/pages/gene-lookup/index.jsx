import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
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
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState(() => sessionStorage.getItem('geneLookupMode') || 'search');
  const [searchQuery, setSearchQuery] = useState(() => sessionStorage.getItem('geneLookupQuery') || searchParams.get("q") || '');
  const [searchField, setSearchField] = useState(() => sessionStorage.getItem('geneLookupField') || 'all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  
  // Search state
  const [results, setResults] = useState(() => {
    const saved = sessionStorage.getItem('geneLookupResults');
    return saved ? JSON.parse(saved) : [];
  });
  const [selectedGene, setSelectedGene] = useState(() => {
    const saved = sessionStorage.getItem('geneLookupSelectedGene');
    return saved ? JSON.parse(saved) : null;
  });

  useEffect(() => sessionStorage.setItem('geneLookupMode', mode), [mode]);
  useEffect(() => sessionStorage.setItem('geneLookupQuery', searchQuery), [searchQuery]);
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

  // Auto search on mount if q is provided (and we don't already have results or selected gene)
  useEffect(() => {
    const q = searchParams.get("q");
    if (q && results.length === 0 && !selectedGene) {
      const autoSearch = async () => {
        setLoading(true);
        try {
          const searchUrl = `/api/genes/search?q=${encodeURIComponent(q)}&field=${searchField}&limit=100`;
          const res = await fetch(searchUrl);
          if (!res.ok) throw new Error(t("gene.err_network"));
          const data = await res.json();
          setResults(data);
          setTotalCount(data.length);
        } catch (err) {
          setError(err.message || "Lỗi kết nối Backend");
        } finally {
          setLoading(false);
        }
      };
      autoSearch();
    }
  }, [searchParams, t, results.length, searchField, selectedGene]);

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

  const onSearchSubmit = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setLoading(true);
    setError(null);
    setResults([]);
    setSelectedGene(null);
    setAnalysisResult(null);
    setIsExploreMode(false);

    try {
      const data = await fetchGenes(searchQuery, searchField);
      setResults(data);
      setTotalCount(data.length);
      setPage(1);
      setTotalPages(1);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadExploreGenes = async (pageNum = 1, chr = selectedChromosome) => {
    setLoading(true);
    setError(null);
    setSelectedGene(null);
    setAnalysisResult(null);
    setMode('search');
    setIsExploreMode(true);

    try {
      const chrParam = chr && chr !== 'all' ? `&chromosome=${encodeURIComponent(chr)}` : '';
      const res = await fetch(`/api/genes/all?page=${pageNum}&limit=50${chrParam}`);
      if (!res.ok) throw new Error("Lỗi kết nối Backend");
      const data = await res.json();
      setResults(data.genes || []);
      setPage(data.page || pageNum);
      setTotalPages(data.total_pages || 1);
      setTotalCount(data.total || (data.genes || []).length);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const onExploreGenes = () => {
    setSearchQuery("");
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
        throw new Error(data.detail || "Lỗi phân tích file");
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
      alert("Lỗi tải FASTA: " + err.message);
    } finally {
      setBulkDownloading(false);
    }
  };

  return (
    <AnimatedPage className="min-h-screen flex flex-col w-full relative overflow-x-clip bg-gradient-to-br from-green-50 to-white pb-20 border-b border-gray-100">
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute top-0 right-0 w-[800px] h-[800px] bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3"></div>
        <div className="absolute bottom-0 left-0 w-[600px] h-[600px] bg-blue-50/50 rounded-full blur-3xl translate-y-1/2 -translate-x-1/4"></div>
      </div>

      {/* Workspace Sidebar Drawer */}
      <AnimatePresence>
        {showWorkspace && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/30 backdrop-blur-sm z-50"
              onClick={() => setShowWorkspace(false)}
            />
            <motion.div
              initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-white shadow-2xl z-50 flex flex-col"
            >
              <div className="p-6 bg-gradient-to-r from-primary to-teal-500 text-white flex items-center justify-between">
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
              <h1 className="text-3xl md:text-5xl font-extrabold text-gray-900 mb-3 text-center tracking-tight relative z-10">
                {t("gene.title_1") || "Tra cứu"} <span className="text-primary">{t("gene.title_2") || "gen sắn"}</span>
              </h1>
              <p className="text-base md:text-lg text-gray-600 mb-6 text-center max-w-2xl leading-relaxed">
                {t("gene.desc")}
              </p>

              {/* Dashboard Statistics Panel (Only on main search mode) */}
              {stats && mode === 'search' && !isExploreMode && results.length === 0 && (
                <motion.div 
                  initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
                  className="w-full max-w-3xl grid grid-cols-1 md:grid-cols-3 gap-4 mb-8 z-10"
                >
                  <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-gray-100 shadow-sm text-center hover:shadow-md hover:border-primary/20 transition-all">
                    <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center mx-auto mb-2">
                      <FaDatabase className="text-primary w-5 h-5" />
                    </div>
                    <p className="text-2xl font-bold text-gray-900">{(stats.total_genes_indexed || 36299).toLocaleString()}</p>
                    <p className="text-sm font-semibold text-gray-600 mt-1">Kho dữ liệu gen sắn</p>
                  </div>
                  <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-gray-100 shadow-sm text-center hover:shadow-md hover:border-primary/20 transition-all">
                    <div className="w-10 h-10 bg-teal-500/10 rounded-xl flex items-center justify-center mx-auto mb-2">
                      <FaSearch className="text-teal-600 w-5 h-5" />
                    </div>
                    <p className="text-2xl font-bold text-gray-900">{stats.total_searches_cached || 0}</p>
                    <p className="text-sm font-semibold text-gray-600 mt-1">{t("gene.stats_searches") || "Lượt truy vấn"}</p>
                  </div>
                  <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-5 border border-gray-100 shadow-sm text-center hover:shadow-md hover:border-primary/20 transition-all">
                    <div className="w-10 h-10 bg-blue-500/10 rounded-xl flex items-center justify-center mx-auto mb-2">
                      <FaDna className="text-blue-600 w-5 h-5" />
                    </div>
                    <p className="text-2xl font-bold text-gray-900">{stats.total_fastas_downloaded || 0}</p>
                    <p className="text-sm font-semibold text-gray-600 mt-1">{t("gene.stats_fastas") || "Trình tự FASTA"}</p>
                  </div>
                </motion.div>
              )}

              {/* Mode Toggle Tabs */}
              <div className="sticky top-2 sm:top-4 z-30 flex flex-col md:flex-row gap-4 items-center justify-center w-full max-w-4xl mb-8">
                <div className="flex bg-white/95 backdrop-blur-md rounded-full p-1.5 shadow-md border border-gray-200/80 w-full flex-wrap justify-center gap-1">
                  <button
                    onClick={() => { setMode('search'); setIsExploreMode(false); setError(null); }}
                    className={`flex-1 min-w-[120px] py-3 px-5 rounded-full font-semibold text-sm md:text-base transition-all flex items-center justify-center gap-2 ${mode === 'search' && !isExploreMode ? 'bg-primary text-white shadow-md' : 'text-gray-600 hover:text-primary'}`}
                  >
                    <FaSearch className="w-4 h-4" /> {t("gene.tab_search") || "Tra cứu gen"}
                  </button>
                  <button
                    onClick={() => { setMode('blast'); setIsExploreMode(false); setError(null); }}
                    className={`flex-1 min-w-[140px] py-3 px-5 rounded-full font-semibold text-sm md:text-base transition-all flex items-center justify-center gap-2 ${mode === 'blast' ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30' : 'text-gray-600 hover:text-emerald-600'}`}
                  >
                    <FaDna className="w-4 h-4" /> Nucleotide BLAST
                  </button>
                  <button
                    onClick={() => { setMode('primer'); setIsExploreMode(false); setError(null); }}
                    className={`flex-1 min-w-[160px] py-3 px-5 rounded-full font-semibold text-sm md:text-base transition-all flex items-center justify-center gap-2 ${mode === 'primer' ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30' : 'text-gray-600 hover:text-blue-600'}`}
                  >
                    <FaFlask className="w-4 h-4" /> Thiết kế mồi PCR
                  </button>
                  <button
                    onClick={() => { setMode('analyze'); setIsExploreMode(false); setError(null); }}
                    className={`flex-1 min-w-[120px] py-3 px-5 rounded-full font-semibold text-sm md:text-base transition-all flex items-center justify-center gap-2 ${mode === 'analyze' ? 'bg-primary text-white shadow-md' : 'text-gray-600 hover:text-primary'}`}
                  >
                    <FaChartBar className="w-4 h-4" /> {t("gene.tab_analyze") || "Phân tích CSV"}
                  </button>
                </div>
                
                <button
                  onClick={onExploreGenes}
                  className={`text-white shadow-md hover:shadow-lg px-6 py-3 rounded-full font-semibold text-sm md:text-base transition-all whitespace-nowrap border flex items-center gap-2 ${isExploreMode ? 'bg-teal-700 border-teal-600 ring-2 ring-teal-400' : 'bg-teal-600 hover:bg-teal-700 border-teal-500'}`}
                >
                  <FaCompass className="w-4 h-4" /> Khám phá 36.299 gen
                </button>
              </div>

              {/* Search Form */}
              {mode === 'search' && !isExploreMode && (
                <form onSubmit={onSearchSubmit} className="w-full max-w-4xl relative group">
                  <div className="absolute inset-0 bg-primary/20 blur-xl rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
                  <div className="relative flex items-center bg-white border-2 border-gray-100 rounded-full p-2 shadow-2xl shadow-gray-200/50 hover:border-primary/30 focus-within:border-primary transition-all duration-300">
                    <div className="pl-6 pr-2 text-gray-500 border-r border-gray-100 flex items-center">
                      <FaSearch className="w-5 h-5 mr-3 text-gray-400" />
                      <select 
                        value={searchField}
                        onChange={(e) => setSearchField(e.target.value)}
                        className="bg-transparent border-none text-sm md:text-base font-semibold text-gray-700 focus:outline-none focus:ring-0 cursor-pointer"
                      >
                        <option value="all">Tất cả</option>
                        <option value="id">ID / UID</option>
                        <option value="name">Tên gen / Locus</option>
                        <option value="description">Chức năng</option>
                        <option value="chromosome">Vị trí NST</option>
                      </select>
                    </div>
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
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
                </form>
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

            {/* Empty Search Results */}
            {!loading && !error && mode === 'search' && results.length === 0 && searchQuery && (
               <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-20 text-center py-10 text-gray-500 text-xl font-medium">
                 {t("gene.no_result") || "Không tìm thấy kết quả cho"} "{searchQuery}".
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
                      {isExploreMode ? "Khám phá cơ sở dữ liệu 36.299 gen sắn" : (t("gene.result_title") || "Kết quả tra cứu")}
                    </h3>
                    <p className="text-sm md:text-base text-gray-600 mt-1">
                      {totalCount > 0 ? `Tổng cộng ${totalCount.toLocaleString()} gen` : `${results.length} gen được hiển thị`}
                      {isExploreMode && totalPages > 1 && ` (Trang ${page} / ${totalPages})`}
                    </p>
                  </div>
                  
                  {/* Chromosome Filter Dropdown */}
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-sm font-semibold text-gray-600 flex items-center gap-1.5">
                      <FaFilter className="w-3.5 h-3.5 text-primary" /> Lọc theo nhiễm sắc thể:
                    </span>
                    <select
                      value={selectedChromosome}
                      onChange={(e) => onChromosomeChange(e.target.value)}
                      className="bg-white border border-gray-300 text-sm font-semibold text-gray-700 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer shadow-sm hover:border-primary/50 transition-colors"
                    >
                      <option value="all">Tất cả NST (36.299 gen)</option>
                      {chromosomesList.map((chr) => (
                        <option key={chr.chromosome} value={chr.chromosome}>
                          NST {chr.chromosome} ({chr.count.toLocaleString()} gen)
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
                              <span className="inline-block mt-1.5 bg-teal-50 text-teal-800 border border-teal-200 text-xs md:text-sm font-semibold px-3 py-1 rounded-full">
                                NST {gene.chromosome}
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
                              title={isInWorkspace(gene.uid) ? "Xóa khỏi Workspace" : "Thêm vào Workspace"}
                            >
                              {isInWorkspace(gene.uid) ? <FaStar className="w-4 h-4" /> : <FaRegStar className="w-4 h-4" />}
                            </button>
                            <span className="bg-gray-100 text-gray-700 text-xs md:text-sm font-medium px-3 py-1.5 rounded-lg border border-gray-200">
                              UID: {gene.uid}
                            </span>
                          </div>
                        </div>
                        <p className="text-gray-700 text-base font-normal mb-4 text-justify leading-relaxed">{gene.description}</p>
                        {gene.summary && <p className="text-gray-500 text-sm line-clamp-3 text-justify leading-relaxed">{gene.summary}</p>}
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
                      <FaChevronLeft className="w-3.5 h-3.5" /> Trang trước
                    </button>
                    
                    <span className="text-sm md:text-base font-semibold text-gray-700 bg-white border border-gray-200 px-5 py-3 rounded-2xl shadow-sm">
                      Trang {page} / {totalPages}
                    </span>

                    <button
                      onClick={() => loadExploreGenes(Math.min(totalPages, page + 1), selectedChromosome)}
                      disabled={page >= totalPages || loading}
                      className="px-5 py-3 rounded-2xl bg-white border border-gray-200 text-gray-700 font-semibold text-sm md:text-base hover:border-primary hover:text-primary transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-sm flex items-center gap-2"
                    >
                      Trang sau <FaChevronRight className="w-3.5 h-3.5" />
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
                <div className="bg-gradient-to-r from-primary to-teal-600 p-6 md:p-8 text-white flex items-center justify-between">
                  <div>
                    <h3 className="text-2xl md:text-3xl font-bold mb-2">Báo cáo phân tích tệp dữ liệu</h3>
                    <p className="text-white/90 flex items-center gap-2 text-sm md:text-base">
                      <FaCheckCircle /> {analysisResult.message}
                    </p>
                  </div>
                  <FaFileCsv className="w-14 h-14 opacity-20" />
                </div>
                
                <div className="p-6 md:p-8">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6 mb-8">
                    <div className="bg-gray-50 p-5 rounded-2xl border border-gray-100 text-center">
                      <p className="text-sm font-semibold text-gray-600 mb-1">Số dòng dữ liệu</p>
                      <p className="text-2xl md:text-3xl font-bold text-gray-900">{analysisResult.total_rows}</p>
                    </div>
                    <div className="bg-gray-50 p-5 rounded-2xl border border-gray-100 text-center">
                      <p className="text-sm font-semibold text-gray-600 mb-1">Số cột dữ liệu</p>
                      <p className="text-2xl md:text-3xl font-bold text-gray-900">{analysisResult.columns.length}</p>
                    </div>
                    <div className="bg-primary/5 p-5 rounded-2xl border border-primary/20 text-center">
                      <p className="text-sm font-semibold text-primary mb-1">{t("gene.detected_ids") || "Mã gen nhận diện"}</p>
                      <p className="text-2xl md:text-3xl font-bold text-primary">{analysisResult.detected_count || 0}</p>
                    </div>
                    <div className="bg-gray-50 p-5 rounded-2xl border border-gray-100 text-center">
                      <p className="text-sm font-semibold text-gray-600 mb-1">Dữ liệu thiếu</p>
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
                  
                  <h4 className="font-bold text-gray-800 mb-4 text-xl">Dữ liệu tệp tải lên (5 dòng đầu)</h4>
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
