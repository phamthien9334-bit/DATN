import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { 
  FaArrowLeft, FaDna, FaSearch, FaCogs, FaCheckCircle, FaExclamationTriangle, 
  FaCopy, FaShieldAlt, FaFlask, FaCheck, FaTimes 
} from 'react-icons/fa';
import AnimatedPage from '../../components/common/AnimatedPage';
import ColoredSequence, { NucleotideLegend, ColoredSequenceInput } from '../../components/common/ColoredSequence';

export default function PrimerDesign() {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const resultsRef = useRef(null);
  
  // Navigation / Tabs
  const [activeTab, setActiveTab] = useState('design'); // 'design' or 'specificity'

  // Primer Design States
  const [sequence, setSequence] = useState(location.state?.sequence || '');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState('');
  
  // Primer-BLAST / Specificity States
  const [specForward, setSpecForward] = useState('');
  const [specReverse, setSpecReverse] = useState('');
  const [specTargetGene] = useState('');
  const [specMaxMismatch, setSpecMaxMismatch] = useState(3);
  const [specMaxAmplicon, setSpecMaxAmplicon] = useState(2000);
  const [specLoading, setSpecLoading] = useState(false);
  const [specError, setSpecError] = useState('');
  const [specResult, setSpecResult] = useState(null);

  // Quick Specificity Small Popup Modal state ("Trang bé hiện lên")
  const [modalOpen, setModalOpen] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalResult, setModalResult] = useState(null);
  const [modalError, setModalError] = useState('');
  const [modalPair, setModalPair] = useState(null);

  // Design Params
  const [params, setParams] = useState({
    primerOptSize: 20,
    primerMinSize: 18,
    primerMaxSize: 24,
    primerMinTm: 55.0,
    primerMaxTm: 65.0,
    primerOptTm: 60.0,
    primerMinGC: 40.0,
    primerMaxGC: 60.0,
    productMinSize: 100,
    productMaxSize: 300,
    maxTmDiff: 5.0
  });

  const handleParamChange = (e) => {
    const { name, value } = e.target;
    setParams(prev => ({ ...prev, [name]: parseFloat(value) }));
  };

  const runDesign = async () => {
    const cleanSeq = sequence.toUpperCase().replace(/[^ATCG]/g, '');
    if (!cleanSeq || cleanSeq.length < params.productMinSize) {
      setError(`Vui lòng nhập trình tự có độ dài ít nhất bằng Product Min Size (${params.productMinSize} bp).`);
      return;
    }
    setError('');
    setLoading(true);
    setResults(null);

    try {
      const response = await fetch('/api/genes/primer-design', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sequence: cleanSeq,
          ...params
        }),
      });

      if (!response.ok) {
        throw new Error(`Lỗi máy chủ: ${response.status}`);
      }

      const data = await response.json();
      if (!data.matches || data.matches.length === 0) {
        setError('Không tìm thấy cặp mồi nào tối ưu với các thông số này. Hãy thử nới lỏng thông số Tm hoặc GC.');
      } else {
        setResults(data.matches);
      }
    } catch {
      setError('Có lỗi xảy ra khi kết nối tới máy chủ (Backend). Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  const runSpecificityCheck = async (fwd, rev, targetGene = '') => {
    const cleanF = (fwd || specForward).toUpperCase().replace(/[^ATCG]/g, '');
    const cleanR = (rev || specReverse).toUpperCase().replace(/[^ATCG]/g, '');

    if (cleanF.length < 15 || cleanR.length < 15) {
      setSpecError('Cả mồi Forward và Reverse phải có độ dài ít nhất 15 bp.');
      return;
    }

    setSpecError('');
    setSpecLoading(true);
    setSpecResult(null);

    try {
      const response = await fetch('/api/genes/primer-specificity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          forwardPrimer: cleanF,
          reversePrimer: cleanR,
          targetGeneId: targetGene || specTargetGene || null,
          maxAmpliconSize: parseInt(specMaxAmplicon),
          maxMismatch: parseInt(specMaxMismatch)
        })
      });

      if (!response.ok) throw new Error('Lỗi máy chủ kiểm tra tính đặc hiệu');
      const data = await response.json();
      setSpecResult(data);
    } catch {
      setSpecError('Không thể thực hiện kiểm tra tính đặc hiệu mồi.');
    } finally {
      setSpecLoading(false);
    }
  };

  const openQuickCheck = async (pair, idx) => {
    setModalPair({ ...pair, idx });
    setModalOpen(true);
    setModalLoading(true);
    setModalResult(null);
    setModalError('');

    try {
      const response = await fetch('/api/genes/primer-specificity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          forwardPrimer: pair.forward,
          reversePrimer: pair.reverse,
          targetGeneId: specTargetGene || null,
          maxAmpliconSize: 2000,
          maxMismatch: 3
        })
      });

      if (!response.ok) throw new Error('Lỗi máy chủ kiểm tra tính đặc hiệu');
      const data = await response.json();
      setModalResult(data);
    } catch {
      setModalError('Không thể thực hiện kiểm tra tính đặc hiệu mồi.');
    } finally {
      setModalLoading(false);
    }
  };

  return (
    <AnimatedPage>
      <div className="relative bg-gray-50 min-h-screen pt-32 pb-24 overflow-hidden">
        {/* Background decorative elements */}
        <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-blue-100/40 rounded-full blur-3xl -translate-y-1/3 translate-x-1/3 pointer-events-none z-0"></div>
        <div className="absolute bottom-0 left-0 w-[800px] h-[800px] bg-primary/5 rounded-full blur-3xl translate-y-1/3 -translate-x-1/4 pointer-events-none z-0"></div>

        <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-12 relative z-10">
          
          <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.2 }} className="mb-6 flex items-center justify-between">
            <button 
              onClick={() => {
                sessionStorage.setItem('geneActiveTab', 'experimental');
                navigate('/tra-cuu-gen');
              }}
              className="w-11 h-11 bg-white text-gray-600 rounded-2xl flex items-center justify-center text-base shadow-sm hover:bg-primary hover:text-white transition-all border border-gray-200"
              title={t("gene.db_back")}
            >
              <FaArrowLeft />
            </button>

            <button
              onClick={() => navigate('/blast')}
              className="px-4 py-2.5 bg-white hover:bg-primary hover:text-white text-gray-700 font-semibold rounded-2xl shadow-sm border border-gray-200 flex items-center gap-2 text-sm transition-all"
            >
              <FaSearch /> {t("primer_ui.btn_blast")}
            </button>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="bg-white/85 backdrop-blur-xl rounded-[2.5rem] p-5 md:p-8 lg:p-10 shadow-xl shadow-gray-200/50 mb-10 border border-white">
            
            {/* Header & Tabs */}
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 mb-8 border-b border-gray-100 pb-6">
              <div className="flex items-center gap-5">
                <div className="w-16 h-16 bg-primary/10 text-primary rounded-2xl flex items-center justify-center text-3xl shadow-sm border border-primary/20 shrink-0">
                  <FaDna />
                </div>
                <div>
                  <div className="inline-flex items-center gap-2 text-primary font-semibold text-xs md:text-sm mb-1">
                    <span className="w-4 h-[2px] bg-primary"></span>
                    {t("primer_ui.badge")}
                  </div>
                  <h1 className="text-2xl md:text-4xl font-extrabold text-gray-900 tracking-tight">
                    {t("primer_ui.title")}
                  </h1>
                  <p className="text-gray-600 mt-1 font-normal text-base md:text-lg">
                    {t("primer_ui.desc")}
                  </p>
                </div>
              </div>
            </div>

            {/* Mode Switcher Tabs */}
            <div className="flex bg-gray-100 p-1.5 rounded-2xl max-w-xl mb-8">
              <button
                onClick={() => setActiveTab('design')}
                className={`flex-1 py-2.5 px-5 rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2 ${
                  activeTab === 'design' 
                    ? 'bg-white text-gray-900 shadow-sm' 
                    : 'text-gray-600 hover:text-primary'
                }`}
              >
                <FaFlask /> {t("primer_ui.tab_design")}
              </button>
              <button
                onClick={() => setActiveTab('specificity')}
                className={`flex-1 py-2.5 px-5 rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2 ${
                  activeTab === 'specificity' 
                    ? 'bg-primary text-white shadow-sm' 
                    : 'text-gray-600 hover:text-primary'
                }`}
              >
                <FaShieldAlt /> {t("primer_ui.tab_spec")}
              </button>
            </div>

            {/* TAB 1: DESIGN MODE */}
            {activeTab === 'design' && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
                {/* Left Column: Sequence and Form */}
                <div className="xl:col-span-8 space-y-6">
                  <div className="bg-gray-50/70 p-5 md:p-6 rounded-3xl border border-gray-200">
                    <div className="flex justify-between items-center mb-3">
                      <label className="text-gray-800 font-bold text-base md:text-lg flex items-center gap-2">
                        {t("primer_ui.template_label")} <span className="text-xs font-semibold bg-primary/10 text-primary px-2.5 py-0.5 rounded-md">FASTA</span>
                      </label>
                      <span className="text-xs md:text-sm font-semibold bg-white px-3 py-1 rounded-full text-gray-600 shadow-sm border border-gray-200">
                        {t("primer_ui.len_label")} {sequence.length} bp
                      </span>
                    </div>
                    <ColoredSequenceInput
                      value={sequence}
                      onChange={(e) => setSequence(e.target.value)}
                      placeholder={t("primer_ui.template_ph")}
                      minHeight="220px"
                    />
                    <div className="flex justify-end mt-3">
                      <button className="text-xs font-semibold text-gray-500 hover:text-red-500 transition-colors" onClick={() => setSequence('')}>{t("primer_ui.btn_clear")}</button>
                    </div>
                  </div>

                  {error && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="bg-red-50 border border-red-100 text-red-700 p-4 rounded-2xl flex items-start gap-3 shadow-sm text-sm md:text-base">
                      <FaExclamationTriangle className="mt-1 text-red-500 shrink-0" />
                      <span className="font-medium">{error}</span>
                    </motion.div>
                  )}

                  <button 
                    onClick={runDesign}
                    disabled={loading || !sequence}
                    className="w-full group bg-primary hover:bg-primary-dark disabled:bg-gray-200 disabled:text-gray-400 text-white font-bold py-4 rounded-2xl transition-all duration-300 shadow-md flex items-center justify-center gap-3 text-base md:text-lg"
                  >
                    <div className="flex items-center gap-2.5">
                      {loading ? (
                        <FaCogs className="text-xl animate-spin" />
                      ) : (
                        <FaSearch className="text-lg group-hover:scale-110 transition-transform" />
                      )}
                      <span>{loading ? t("primer_ui.btn_running_design") : t("primer_ui.btn_run_design")}</span>
                    </div>
                  </button>
                </div>

                {/* Right Column: Parameters */}
                <div className="xl:col-span-4">
                  <div className="bg-white p-5 md:p-6 rounded-3xl border border-gray-200 h-full relative overflow-hidden shadow-sm">
                    <h3 className="font-bold text-gray-900 text-lg mb-6 flex items-center gap-2.5">
                      <div className="p-2 bg-primary/10 text-primary rounded-lg"><FaCogs className="text-sm" /></div>
                      {t("primer_ui.params_title")}
                    </h3>
                    
                    <div className="space-y-5">
                      <div>
                        <label className="block text-gray-700 font-semibold mb-1.5 text-xs md:text-sm">{t("primer_ui.param_product_size")}</label>
                        <div className="flex gap-2 items-center">
                          <input type="number" name="productMinSize" value={params.productMinSize} onChange={handleParamChange} className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-center font-mono focus:border-primary outline-none text-xs md:text-sm" placeholder="Min" />
                          <span className="text-gray-400">-</span>
                          <input type="number" name="productMaxSize" value={params.productMaxSize} onChange={handleParamChange} className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-center font-mono focus:border-primary outline-none text-xs md:text-sm" placeholder="Max" />
                        </div>
                      </div>

                      <div>
                        <label className="block text-gray-700 font-semibold mb-1.5 text-xs md:text-sm">{t("primer_ui.param_primer_size")}</label>
                        <div className="grid grid-cols-3 gap-2">
                          <input type="number" name="primerMinSize" value={params.primerMinSize} onChange={handleParamChange} className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-center font-mono text-xs md:text-sm focus:border-primary outline-none" placeholder="Min" title="Min" />
                          <input type="number" name="primerOptSize" value={params.primerOptSize} onChange={handleParamChange} className="w-full p-2.5 bg-primary/5 border border-primary/20 text-primary font-bold rounded-xl text-center font-mono text-xs md:text-sm focus:border-primary outline-none" placeholder="Opt" title="Opt" />
                          <input type="number" name="primerMaxSize" value={params.primerMaxSize} onChange={handleParamChange} className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-center font-mono text-xs md:text-sm focus:border-primary outline-none" placeholder="Max" title="Max" />
                        </div>
                      </div>

                      <div>
                        <label className="block text-gray-700 font-semibold mb-1.5 text-xs md:text-sm">{t("primer_ui.param_tm")}</label>
                        <div className="grid grid-cols-3 gap-2">
                          <input type="number" step="0.1" name="primerMinTm" value={params.primerMinTm} onChange={handleParamChange} className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-center font-mono text-xs md:text-sm focus:border-primary outline-none" placeholder="Min" />
                          <input type="number" step="0.1" name="primerOptTm" value={params.primerOptTm} onChange={handleParamChange} className="w-full p-2.5 bg-primary/5 border border-primary/20 text-primary font-bold rounded-xl text-center font-mono text-xs md:text-sm focus:border-primary outline-none" placeholder="Opt" />
                          <input type="number" step="0.1" name="primerMaxTm" value={params.primerMaxTm} onChange={handleParamChange} className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-center font-mono text-xs md:text-sm focus:border-primary outline-none" placeholder="Max" />
                        </div>
                      </div>

                      <div>
                        <label className="block text-gray-700 font-semibold mb-1.5 text-xs md:text-sm">{t("primer_ui.param_gc")}</label>
                        <div className="flex gap-2 items-center">
                          <input type="number" step="0.1" name="primerMinGC" value={params.primerMinGC} onChange={handleParamChange} className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-center font-mono text-xs md:text-sm focus:border-primary outline-none" placeholder="Min" />
                          <span className="text-gray-400">-</span>
                          <input type="number" step="0.1" name="primerMaxGC" value={params.primerMaxGC} onChange={handleParamChange} className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-center font-mono text-xs md:text-sm focus:border-primary outline-none" placeholder="Max" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: SPECIFICITY & PRIMER-BLAST MODE */}
            {activeTab === 'specificity' && (
              <div className="space-y-8">
                <div className="bg-emerald-50/60 p-5 md:p-6 rounded-3xl border border-emerald-100 text-emerald-950">
                  <h3 className="text-base md:text-lg font-bold flex items-center gap-2 mb-1.5 text-emerald-900">
                    <FaShieldAlt className="text-emerald-600" /> {t("primer_ui.spec_banner_title")}
                  </h3>
                  <p className="text-xs md:text-sm text-emerald-800 leading-relaxed">
                    {t("primer_ui.spec_banner_desc")}
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Forward Input */}
                  <div className="bg-blue-50/40 p-5 md:p-6 rounded-3xl border border-blue-100">
                    <label className="block text-blue-900 font-bold text-xs md:text-sm mb-2">
                      {t("primer_ui.spec_fwd_label")}
                    </label>
                    <ColoredSequenceInput
                      value={specForward}
                      onChange={(e) => setSpecForward(e.target.value)}
                      placeholder={t("primer_ui.spec_fwd_ph")}
                      minHeight="100px"
                    />
                  </div>

                  {/* Reverse Input */}
                  <div className="bg-purple-50/40 p-5 md:p-6 rounded-3xl border border-purple-100">
                    <label className="block text-purple-900 font-bold text-xs md:text-sm mb-2">
                      {t("primer_ui.spec_rev_label")}
                    </label>
                    <ColoredSequenceInput
                      value={specReverse}
                      onChange={(e) => setSpecReverse(e.target.value)}
                      placeholder={t("primer_ui.spec_rev_ph")}
                      minHeight="100px"
                    />
                  </div>
                </div>

                {/* Specificity Settings */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-gray-50 p-5 rounded-3xl border border-gray-200 text-xs md:text-sm font-semibold">
                  <div>
                    <label className="block text-gray-600 text-xs mb-1.5">{t("primer_ui.spec_db_label")}</label>
                    <div className="p-2.5 bg-white border border-gray-200 rounded-xl text-gray-800">
                      {t("primer_ui.spec_db_val")}
                    </div>
                  </div>

                  <div>
                    <label className="block text-gray-600 text-xs mb-1.5">{t("primer_ui.spec_max_amp")}</label>
                    <input 
                      type="number" 
                      value={specMaxAmplicon} 
                      onChange={(e) => setSpecMaxAmplicon(e.target.value)}
                      className="w-full p-2.5 bg-white border border-gray-200 rounded-xl font-mono text-center outline-none focus:border-primary text-xs md:text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-gray-600 text-xs mb-1.5">{t("primer_ui.spec_max_mis")}</label>
                    <select 
                      value={specMaxMismatch} 
                      onChange={(e) => setSpecMaxMismatch(e.target.value)}
                      className="w-full p-2.5 bg-white border border-gray-200 rounded-xl text-center outline-none focus:border-primary text-xs md:text-sm"
                    >
                      <option value="1">{t("primer_ui.mis_strict")}</option>
                      <option value="2">{t("primer_ui.mis_2")}</option>
                      <option value="3">{t("primer_ui.mis_std")}</option>
                      <option value="4">{t("primer_ui.mis_loose")}</option>
                    </select>
                  </div>
                </div>

                {specError && (
                  <div className="bg-red-50 text-red-700 p-4 rounded-2xl border border-red-100 flex items-center gap-3 text-sm">
                    <FaExclamationTriangle className="text-red-500 shrink-0" />
                    <span>{specError}</span>
                  </div>
                )}

                <button
                  onClick={() => runSpecificityCheck()}
                  disabled={specLoading || !specForward || !specReverse}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-200 text-white font-bold py-4 rounded-2xl shadow-md flex items-center justify-center gap-3 text-base md:text-lg transition-all"
                >
                  {specLoading ? <FaCogs className="animate-spin text-xl" /> : <FaShieldAlt className="text-lg" />}
                  <span>{specLoading ? t("primer_ui.btn_running_spec") : t("primer_ui.btn_run_spec")}</span>
                </button>

                {/* Specificity Results */}
                {specResult && (
                  <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 mt-8">
                    
                    {/* Specificity Verdict Banner */}
                    <div className={`p-5 md:p-6 rounded-3xl border ${
                      specResult.specificity_rating === 'HIGH' 
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950' 
                        : specResult.specificity_rating === 'MODERATE'
                        ? 'bg-amber-50 border-amber-200 text-amber-950'
                        : 'bg-red-50 border-red-200 text-red-950'
                    }`}>
                      <div className="flex items-center gap-4">
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-xl shrink-0 ${
                          specResult.specificity_rating === 'HIGH'
                            ? 'bg-emerald-100 text-emerald-600'
                            : specResult.specificity_rating === 'MODERATE'
                            ? 'bg-amber-100 text-amber-600'
                            : 'bg-red-100 text-red-600'
                        }`}>
                          {specResult.specificity_rating === 'HIGH' ? <FaCheck /> : <FaExclamationTriangle />}
                        </div>
                        <div>
                          <div className="font-bold text-lg mb-0.5">
                            {specResult.specificity_rating === 'HIGH' ? t("primer_ui.verdict_high") : specResult.specificity_rating === 'MODERATE' ? t("primer_ui.verdict_mod") : t("primer_ui.verdict_low")}
                          </div>
                          <p className="text-xs md:text-sm font-normal text-gray-700">{specResult.summary_verdict}</p>
                        </div>
                      </div>
                    </div>

                    {/* Table of PCR Products */}
                    <div className="bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden">
                      <div className="p-5 border-b border-gray-100 flex justify-between items-center">
                        <h4 className="font-bold text-gray-900 text-base">{t("primer_ui.amplicons_found")} ({specResult.total_amplicons})</h4>
                        <span className="text-xs font-semibold text-gray-500">{t("primer_ui.on_off_stats", { target: specResult.on_target_count, off: specResult.off_target_count })}</span>
                      </div>

                      {specResult.amplicons.length === 0 ? (
                        <div className="p-8 text-center text-gray-400 font-semibold text-sm">
                          {t("primer_ui.no_amplicons", { size: specMaxAmplicon })}
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-sm">
                            <thead>
                              <tr className="bg-gray-50 text-xs font-semibold text-gray-700 border-b border-gray-200">
                                <th className="py-3.5 px-6">{t("primer_ui.th_gene_locus")}</th>
                                <th className="py-3.5 px-4">{t("primer_ui.th_chr")}</th>
                                <th className="py-3.5 px-4 text-center">{t("primer_ui.th_pcr_size")}</th>
                                <th className="py-3.5 px-4 text-center">{t("primer_ui.th_fwd_mis")}</th>
                                <th className="py-3.5 px-4 text-center">{t("primer_ui.th_rev_mis")}</th>
                                <th className="py-3.5 px-4 text-center">{t("primer_ui.th_end3_mis")}</th>
                                <th className="py-3.5 px-6 text-center">{t("primer_ui.th_eval")}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {specResult.amplicons.map((amp, idx) => (
                                <tr key={idx} className={amp.is_target ? 'bg-emerald-50/40' : 'hover:bg-gray-50'}>
                                  <td className="py-3.5 px-6">
                                    <div className="font-bold text-gray-900">{amp.gene_name}</div>
                                    <div className="text-xs text-gray-500 max-w-xs truncate">{amp.description || amp.locus_tag}</div>
                                  </td>
                                  <td className="py-3.5 px-4 font-semibold text-gray-700">{t("primer_ui.th_chr")} {amp.chromosome}</td>
                                  <td className="py-3.5 px-4 text-center font-bold text-primary">{amp.amplicon_size} bp</td>
                                  <td className="py-3.5 px-4 text-center font-mono text-xs">{amp.fw_mismatches} bp</td>
                                  <td className="py-3.5 px-4 text-center font-mono text-xs">{amp.rv_mismatches} bp</td>
                                  <td className="py-3.5 px-4 text-center">
                                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                      amp.fw_end3_mismatches === 0 && amp.rv_end3_mismatches === 0 
                                        ? 'bg-red-100 text-red-700' 
                                        : 'bg-emerald-100 text-emerald-800'
                                    }`}>
                                      {amp.fw_end3_mismatches === 0 && amp.rv_end3_mismatches === 0 ? t("primer_ui.tag_tight") : `${amp.fw_end3_mismatches + amp.rv_end3_mismatches} mismatch`}
                                    </span>
                                  </td>
                                  <td className="py-3.5 px-6 text-center">
                                    {amp.is_target ? (
                                      <span className="bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full text-xs font-semibold">{t("primer_ui.tag_target")}</span>
                                    ) : amp.amplification_risk === 'High' ? (
                                      <span className="bg-red-100 text-red-700 px-3 py-1 rounded-full text-xs font-semibold">{t("primer_ui.tag_high_risk")}</span>
                                    ) : (
                                      <span className="bg-gray-100 text-gray-600 px-3 py-1 rounded-full text-xs font-semibold">{t("primer_ui.tag_low_risk")}</span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </div>
            )}
          </motion.div>

          {/* TAB 1: DESIGN RESULTS LIST */}
          {activeTab === 'design' && results && (
            <motion.div 
              ref={resultsRef}
              initial="hidden" 
              animate="visible" 
              variants={{
                hidden: { opacity: 0 },
                visible: {
                  opacity: 1,
                  transition: {
                    staggerChildren: 0.12,
                    delayChildren: 0.05
                  }
                }
              }}
              className="space-y-6 scroll-mt-28"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center text-xl shadow-sm border border-emerald-200">
                    <FaCheckCircle />
                  </div>
                  <h2 className="text-2xl font-bold text-gray-900 tracking-tight">
                    {t("primer_ui.results_title")} <span className="text-emerald-600">({results.length})</span>
                  </h2>
                </div>
              </div>
              <NucleotideLegend />
              
              <div className="grid grid-cols-1 gap-6">
                {results.map((p, idx) => (
                  <motion.div 
                    variants={{
                      hidden: { opacity: 0, y: 25 },
                      visible: { 
                        opacity: 1, 
                        y: 0, 
                        transition: { duration: 0.4, ease: "easeOut" } 
                      }
                    }}
                    key={idx} 
                    className="bg-white rounded-3xl p-5 md:p-8 border border-gray-200 shadow-sm hover:shadow-md hover:border-primary/40 relative overflow-hidden transition-all duration-300"
                  >
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 border-b border-gray-100 pb-4 gap-3">
                      <h3 className="font-bold text-xl text-gray-900 flex items-center gap-2">
                        <span className="text-gray-400">#</span>{idx + 1}
                        {idx === 0 && <span className="text-xs font-semibold bg-amber-100 text-amber-800 px-3 py-0.5 rounded-full border border-amber-200">{t("primer_ui.best_badge")}</span>}
                      </h3>
                      
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          onClick={() => openQuickCheck(p, idx)}
                          className="px-3.5 py-1.5 bg-emerald-50 hover:bg-emerald-600 hover:text-white text-emerald-800 font-semibold rounded-xl text-xs transition-all border border-emerald-200 flex items-center gap-1.5 shadow-sm"
                        >
                          <FaShieldAlt /> {t("primer_ui.btn_check_spec")}
                        </button>
                        <div className="bg-gray-50 text-gray-700 px-3.5 py-1.5 rounded-xl font-semibold text-xs border border-gray-200 flex items-center gap-1.5">
                          {t("primer_ui.product_label")} <span className="text-primary font-bold text-sm">{p.product_size} bp</span>
                        </div>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* Forward */}
                      <div className="bg-blue-50/30 border border-blue-100/80 rounded-2xl p-5 shadow-xs">
                        <div className="flex justify-between items-center mb-3">
                          <span className="font-semibold text-blue-900 text-xs md:text-sm flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                            {t("primer_ui.fwd_label")}
                          </span>
                          <button onClick={() => navigator.clipboard.writeText(p.forward)} className="text-blue-600 hover:text-blue-800 p-2 bg-white rounded-lg shadow-xs border border-blue-100 text-xs" title={t("primer_ui.copy_fwd")}>
                            <FaCopy />
                          </button>
                        </div>
                        <div className="font-mono text-base md:text-lg font-bold text-gray-900 tracking-wider mb-4 bg-white p-4 rounded-xl border border-blue-50 shadow-inner break-all">
                          <ColoredSequence sequence={p.forward} />
                        </div>
                        <div className="grid grid-cols-3 gap-2.5 text-xs">
                          <div className="bg-white px-3 py-2 rounded-xl border border-gray-100 text-center">
                            <span className="text-gray-500 font-semibold block text-[11px] mb-0.5">{t("primer_ui.len_stat")}</span>
                            <span className="font-bold text-gray-900 text-base">{p.forward.length} bp</span>
                          </div>
                          <div className="bg-white px-3 py-2 rounded-xl border border-gray-100 text-center">
                            <span className="text-gray-500 font-semibold block text-[11px] mb-0.5">Tm</span>
                            <span className="font-bold text-primary text-base">{p.fw_tm.toFixed(1)}°C</span>
                          </div>
                          <div className="bg-white px-3 py-2 rounded-xl border border-gray-100 text-center">
                            <span className="text-gray-500 font-semibold block text-[11px] mb-0.5">GC</span>
                            <span className="font-bold text-gray-900 text-base">{p.fw_gc.toFixed(1)}%</span>
                          </div>
                        </div>
                      </div>

                      {/* Reverse */}
                      <div className="bg-purple-50/30 border border-purple-100/80 rounded-2xl p-5 shadow-xs">
                        <div className="flex justify-between items-center mb-3">
                          <span className="font-semibold text-purple-900 text-xs md:text-sm flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                            {t("primer_ui.rev_label")}
                          </span>
                          <button onClick={() => navigator.clipboard.writeText(p.reverse)} className="text-purple-600 hover:text-purple-800 p-2 bg-white rounded-lg shadow-xs border border-purple-100 text-xs" title={t("primer_ui.copy_rev")}>
                            <FaCopy />
                          </button>
                        </div>
                        <div className="font-mono text-base md:text-lg font-bold text-gray-900 tracking-wider mb-4 bg-white p-4 rounded-xl border border-purple-50 shadow-inner break-all">
                          <ColoredSequence sequence={p.reverse} />
                        </div>
                        <div className="grid grid-cols-3 gap-2.5 text-xs">
                          <div className="bg-white px-3 py-2 rounded-xl border border-gray-100 text-center">
                            <span className="text-gray-500 font-semibold block text-[11px] mb-0.5">{t("primer_ui.len_stat")}</span>
                            <span className="font-bold text-gray-900 text-base">{p.reverse.length} bp</span>
                          </div>
                          <div className="bg-white px-3 py-2 rounded-xl border border-gray-100 text-center">
                            <span className="text-gray-500 font-semibold block text-[11px] mb-0.5">Tm</span>
                            <span className="font-bold text-primary text-base">{p.rv_tm.toFixed(1)}°C</span>
                          </div>
                          <div className="bg-white px-3 py-2 rounded-xl border border-gray-100 text-center">
                            <span className="text-gray-500 font-semibold block text-[11px] mb-0.5">GC</span>
                            <span className="font-bold text-gray-900 text-base">{p.rv_gc.toFixed(1)}%</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}

          {/* Quick Specificity Small Popup Modal ("Trang bé hiện lên", không nhám toàn màn hình) */}
          <AnimatePresence>
            {modalOpen && modalPair && (
              <div 
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/25"
                onClick={() => setModalOpen(false)}
              >
                <motion.div 
                  initial={{ opacity: 0, scale: 0.9, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: 8 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-white rounded-2xl p-5 md:p-6 max-w-md w-full shadow-2xl border border-gray-100 space-y-4"
                >
                  {/* Header */}
                  <div className="flex justify-between items-center border-b border-gray-100 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 bg-emerald-100 text-emerald-600 rounded-xl flex items-center justify-center text-sm font-bold shadow-xs">
                        <FaShieldAlt />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-gray-900 leading-tight">
                          {t("primer_ui.modal_title", { idx: (modalPair.idx || 0) + 1 })}
                        </h3>
                        <span className="text-[11px] text-gray-500 font-medium">Đối chiếu 36.299 gen sắn</span>
                      </div>
                    </div>
                    <button 
                      type="button"
                      onClick={() => setModalOpen(false)} 
                      className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors text-sm"
                      title={t("primer_ui.modal_close")}
                    >
                      <FaTimes />
                    </button>
                  </div>

                  {/* Body */}
                  {modalLoading ? (
                    <div className="py-8 text-center text-gray-500 space-y-2">
                      <FaCogs className="animate-spin text-2xl text-emerald-600 mx-auto" />
                      <p className="font-semibold text-xs text-gray-700">{t("primer_ui.modal_searching")}</p>
                    </div>
                  ) : modalError ? (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs flex items-center justify-between">
                      <span>{modalError}</span>
                      <button 
                        type="button" 
                        onClick={() => openQuickCheck(modalPair, modalPair.idx)} 
                        className="font-bold underline ml-2 hover:text-red-900"
                      >
                        Thử lại
                      </button>
                    </div>
                  ) : modalResult ? (
                    <div className="space-y-3">
                      {/* Verdict */}
                      <div className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                        modalResult.specificity_rating === 'HIGH' 
                          ? 'bg-emerald-50/80 text-emerald-950 border-emerald-200' 
                          : 'bg-amber-50/80 text-amber-950 border-amber-200'
                      }`}>
                        <span className="text-base shrink-0 mt-0.5">
                          {modalResult.specificity_rating === 'HIGH'
                        ? <FaCheck className="text-emerald-600" />
                        : <FaExclamationTriangle className="text-amber-600" />}
                        </span>
                        <div className="min-w-0">
                          <span className="font-bold text-xs block mb-0.5">
                            {modalResult.specificity_rating === 'HIGH' ? t("primer_ui.verdict_high") : t("primer_ui.verdict_mod")}
                          </span>
                          <p className="text-gray-700 text-[11px] leading-relaxed">
                            {modalResult.summary_verdict}
                          </p>
                        </div>
                      </div>

                      {/* Amplicons list */}
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold text-gray-700 uppercase tracking-wider">
                          {t("primer_ui.modal_detected")} ({modalResult.total_amplicons || 0})
                        </div>
                        <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                          {modalResult.amplicons && modalResult.amplicons.length > 0 ? (
                            modalResult.amplicons.map((amp, idx) => (
                              <div 
                                key={idx} 
                                className="p-2.5 bg-gray-50/90 rounded-xl border border-gray-200/70 flex justify-between items-center text-xs hover:bg-emerald-50/30 transition-colors"
                              >
                                <div className="min-w-0 flex-1 pr-2">
                                  <div className="font-bold text-gray-900 truncate text-xs">
                                    {amp.gene_name || amp.locus_tag} (NST {amp.chromosome})
                                  </div>
                                  <div className="text-[10px] text-gray-500">
                                    {amp.locus_tag ? `Locus: ${amp.locus_tag} • ` : ''}Size: {amp.amplicon_size} bp
                                  </div>
                                </div>
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                  amp.fw_end3_mismatches === 0 && amp.rv_end3_mismatches === 0 
                                    ? 'bg-amber-100 text-amber-800 border border-amber-200' 
                                    : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                }`}>
                                  3' Mis: {amp.fw_end3_mismatches + amp.rv_end3_mismatches}
                                </span>
                              </div>
                            ))
                          ) : (
                            <p className="text-xs text-gray-500 italic text-center py-2">
                              Không tìm thấy sản phẩm PCR phụ nào.
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {/* Footer */}
                  <div className="flex justify-end pt-3 border-t border-gray-100">
                    <button 
                      type="button"
                      onClick={() => setModalOpen(false)} 
                      className="px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white rounded-xl font-bold text-xs transition-colors shadow-sm"
                    >
                      {t("primer_ui.modal_close")}
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>

        </div>
      </div>
    </AnimatedPage>
  );
}
