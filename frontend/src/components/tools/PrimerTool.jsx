import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { 
  FaSearch, FaCogs, FaCheckCircle, FaExclamationTriangle, 
  FaCopy, FaShieldAlt, FaFlask, FaCheck, FaTimes, FaArrowRight 
} from 'react-icons/fa';
import TermHelp from '../common/TermHelp';
import { downloadCsv } from '../common/downloadCsv';
import ColoredSequence, { NucleotideLegend, ColoredSequenceInput } from '../common/ColoredSequence';
import { CMD2_FRAGMENT, GBSS1_FRAGMENT, SAMPLE_PRIMER_PAIRS } from '../../data/sampleSequences';
import SectionIntro from '../common/SectionIntro';

// Same limit as the server: longer templates take too long to scan.
const MAX_TEMPLATE_LENGTH = 20000;

const VERDICT_KEYS = {
  HIGH: 'primer_ui.verdict_high',
  MODERATE: 'primer_ui.verdict_mod',
  LOW: 'primer_ui.verdict_low',
};

const verdictKey = (rating) => VERDICT_KEYS[rating] || 'primer_ui.verdict_unknown';


export default function PrimerTool({ initialSequence = '', targetGene = null, onSendToBlast: _onSendToBlast }) {
  const { t } = useTranslation();
  const resultsRef = useRef(null);
  const toolTopRef = useRef(null);

  // Navigation / Tabs
  const [activeTab, setActiveTab] = useState('design'); // 'design' or 'specificity'

  const handleTabChange = (newTab) => {
    setActiveTab(newTab);
    if (toolTopRef.current) {
      const rect = toolTopRef.current.getBoundingClientRect();
      if (rect.top < 0) {
        toolTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  // Primer Design States
  const [sequence, setSequence] = useState(initialSequence || '');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState('');
  
  // Primer-BLAST / Specificity States
  const [specForward, setSpecForward] = useState('');
  const [specReverse, setSpecReverse] = useState('');
  const [specTargetGene, setSpecTargetGene] = useState(targetGene?.name || '');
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

  const sampleTemplates = [
    { label: "MeGBSS1", seq: GBSS1_FRAGMENT },
    { label: "MeCMD2 / MePOLD1", seq: CMD2_FRAGMENT },
  ];

  useEffect(() => {
    if (initialSequence) {
      setSequence(initialSequence);
    }
  }, [initialSequence]);

  useEffect(() => {
    if (targetGene?.name) {
      setSpecTargetGene(targetGene.name);
    }
  }, [targetGene]);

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
      setError(t("gd.pr_short", { len: params.productMinSize }));
      return;
    }
    if (cleanSeq.length > MAX_TEMPLATE_LENGTH) {
      setError(t("gd.pr_too_long", { max: MAX_TEMPLATE_LENGTH.toLocaleString() }));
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

      if (response.status === 413) {
        setError(t("gd.pr_too_long", { max: MAX_TEMPLATE_LENGTH.toLocaleString() }));
        return;
      }
      if (response.status === 422) {
        setError(t("gd.pr_bad_params"));
        return;
      }
      if (response.status === 429) {
        setError(t("gd.pr_too_many"));
        return;
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const matches = Array.isArray(data) ? data : data.matches || [];
      if (matches.length === 0) {
        setError(t("gd.pr_none"));
      } else {
        setResults(matches);
        // Pre-fill tab 2 with best match
        setSpecForward(matches[0].forward);
        setSpecReverse(matches[0].reverse);
      }
    } catch {
      setError(t("gd.pr_error"));
    } finally {
      setLoading(false);
    }
  };

  const runSpecificityCheck = async (fwd, rev, targetG = '') => {
    const cleanF = (fwd || specForward).toUpperCase().replace(/[^ATCG]/g, '');
    const cleanR = (rev || specReverse).toUpperCase().replace(/[^ATCG]/g, '');

    if (cleanF.length < 15 || cleanR.length < 15) {
      setSpecError(t("gd.pr_len"));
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
          targetGeneId: targetG || specTargetGene || null,
          maxAmpliconSize: parseInt(specMaxAmplicon),
          maxMismatch: parseInt(specMaxMismatch)
        })
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (data.status === 'error') {
        setSpecError(data.message);
        return;
      }
      setSpecResult(data);
    } catch {
      setSpecError(t("gd.pr_spec"));
    } finally {
      setSpecLoading(false);
    }
  };

  const exportPrimers = () => {
    const rows = results.flatMap((p, i) => [
      [`pair${i + 1}_F`, p.forward, p.forward.length, p.fw_tm, p.fw_gc, p.fw_pos + 1, p.product_size],
      [`pair${i + 1}_R`, p.reverse, p.reverse.length, p.rv_tm, p.rv_gc, p.rv_pos, p.product_size],
    ]);
    downloadCsv('primers.csv', ['name', 'sequence_5to3', 'length_bp', 'tm_c', 'gc_percent', 'template_5prime_position', 'product_bp'], rows);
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
          targetGeneId: targetGene?.name || null,
          maxAmpliconSize: 2000,
          maxMismatch: 3
        })
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (data.status === 'error') {
        setModalError(data.message);
        return;
      }
      setModalResult(data);
    } catch {
      setModalError(t("gd.pr_spec"));
    } finally {
      setModalLoading(false);
    }
  };

  const loadSamplePair = (sample) => {
    setSpecForward(sample.fwd);
    setSpecReverse(sample.rev);
    setSpecTargetGene(sample.gene);
    runSpecificityCheck(sample.fwd, sample.rev, sample.gene);
  };

  return (
    <div ref={toolTopRef} className="w-full space-y-8 scroll-mt-24">
      <div className="bg-primary p-6 md:p-8 rounded-3xl text-white shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div className="flex items-center gap-5">
          <div className="w-14 h-14 bg-white/10 rounded-2xl flex items-center justify-center text-2xl backdrop-blur-md border border-white/20 shrink-0">
            <FaFlask />
          </div>
          <div>
            <div className="inline-flex items-center gap-2 text-green-100 font-semibold text-xs mb-1">
              {t("primer_ui.badge")}
            </div>
            <h2 className="text-xl md:text-2xl font-bold tracking-tight">
              {t("primer_ui.title")}
            </h2>
            <p className="text-white/90 text-sm mt-0.5">
              {t("primer_ui.desc")}
            </p>
          </div>
        </div>
      </div>

      <SectionIntro name="primer" className="" />

      {/* Mode Switcher Tabs */}
      <div className="flex bg-gray-100 p-1.5 rounded-2xl max-w-xl">
        <button
          type="button"
          onClick={() => handleTabChange('design')}
          className={`flex-1 py-2.5 px-5 rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2 ${
            activeTab === 'design' 
              ? 'bg-white text-gray-900 shadow-sm' 
              : 'text-gray-600 hover:text-primary'
          }`}
        >
          <FaFlask /> {t("primer_ui.tab_design")}
        </button>
        <button
          type="button"
          onClick={() => handleTabChange('specificity')}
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
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            
            {/* Left Column: Sequence Input */}
            <div className="xl:col-span-8 space-y-5">
              <div className="bg-white p-5 md:p-6 rounded-3xl border border-gray-200 shadow-sm">
                <div className="flex justify-between items-center mb-3">
                  <label className="text-gray-800 font-bold text-base flex items-center gap-2">
                    {t("primer_ui.template_label")}
                    <span className="text-xs font-semibold bg-primary/10 text-primary px-2.5 py-0.5 rounded-md">FASTA</span>
                  </label>
                  <span className="text-xs md:text-sm font-semibold bg-gray-100 px-3 py-1 rounded-full text-gray-700">
                    {t("primer_ui.len_label")} {sequence.replace(/[^ATCGNatcgn]/g, '').length} bp
                  </span>
                </div>
                <ColoredSequenceInput
                  value={sequence}
                  onChange={(e) => setSequence(e.target.value)}
                  placeholder={t("primer_ui.template_ph")}
                  minHeight="180px"
                />

                {/* Sample Buttons */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-gray-500">{t("blast_ui.sample_label")}</span>
                    {sampleTemplates.map((sample, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSequence(sample.seq)}
                        className="text-xs font-semibold bg-gray-50 hover:bg-primary hover:text-white text-gray-700 px-3 py-1.5 rounded-lg border border-gray-200 transition-colors shadow-sm"
                      >
                        {sample.label}
                      </button>
                    ))}
                  </div>
                  <button 
                    type="button"
                    className="text-xs text-gray-500 hover:text-red-500 font-semibold transition-colors" 
                    onClick={() => setSequence('')}
                  >
                    {t("primer_ui.btn_clear")}
                  </button>
                </div>
              </div>

              {error && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="bg-red-50 border border-red-100 text-red-700 p-4 rounded-2xl flex items-start gap-3 shadow-sm text-sm">
                  <FaExclamationTriangle className="mt-0.5 text-red-500 shrink-0" />
                  <span className="font-medium">{error}</span>
                </motion.div>
              )}

              <button 
                type="button"
                onClick={runDesign}
                disabled={loading || !sequence}
                className="w-full bg-primary hover:bg-primary-dark disabled:bg-gray-200 disabled:text-gray-500 text-white font-semibold py-3.5 rounded-2xl transition-all duration-300 shadow-sm flex items-center justify-center gap-2.5 text-base"
              >
                {loading ? (
                  <FaCogs className="animate-spin text-lg" />
                ) : (
                  <FaSearch className="text-base" />
                )}
                <span>{loading ? t("primer_ui.btn_running_design") : t("primer_ui.btn_run_design")}</span>
              </button>
            </div>

            {/* Right Column: Parameters */}
            <div className="xl:col-span-4">
              <div className="bg-white p-5 md:p-6 rounded-3xl border border-gray-200 shadow-sm h-full">
                <h3 className="font-bold text-gray-900 text-base mb-4 flex items-center gap-2">
                  <FaCogs className="text-primary" /> {t("primer_ui.params_title")}
                </h3>
                
                <div className="space-y-3.5 text-xs font-semibold">
                  <div>
                    <label className="block text-gray-600 mb-1">{t("primer_ui.param_product_size")}</label>
                    <div className="flex gap-2 items-center">
                      <input type="number" name="productMinSize" value={params.productMinSize} onChange={handleParamChange} className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-center font-mono focus:border-primary outline-none" placeholder="Min" />
                      <span className="text-gray-500">-</span>
                      <input type="number" name="productMaxSize" value={params.productMaxSize} onChange={handleParamChange} className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-center font-mono focus:border-primary outline-none" placeholder="Max" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-gray-600 mb-1">{t("primer_ui.param_primer_size")}</label>
                    <div className="grid grid-cols-3 gap-2">
                      <input type="number" name="primerMinSize" value={params.primerMinSize} onChange={handleParamChange} className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-center font-mono focus:border-primary outline-none" placeholder="Min" title="Min" />
                      <input type="number" name="primerOptSize" value={params.primerOptSize} onChange={handleParamChange} className="w-full p-2 bg-primary/10 border border-primary/30 text-primary font-bold rounded-xl text-center font-mono focus:border-primary outline-none" placeholder="Opt" title="Opt" />
                      <input type="number" name="primerMaxSize" value={params.primerMaxSize} onChange={handleParamChange} className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-center font-mono focus:border-primary outline-none" placeholder="Max" title="Max" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-gray-600 mb-1">{t("primer_ui.param_tm")}</label>
                    <div className="grid grid-cols-3 gap-2">
                      <input type="number" step="0.1" name="primerMinTm" value={params.primerMinTm} onChange={handleParamChange} className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-center font-mono focus:border-primary outline-none" placeholder="Min" />
                      <input type="number" step="0.1" name="primerOptTm" value={params.primerOptTm} onChange={handleParamChange} className="w-full p-2 bg-primary/10 border border-primary/30 text-primary font-bold rounded-xl text-center font-mono focus:border-primary outline-none" placeholder="Opt" />
                      <input type="number" step="0.1" name="primerMaxTm" value={params.primerMaxTm} onChange={handleParamChange} className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-center font-mono focus:border-primary outline-none" placeholder="Max" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-gray-600 mb-1">{t("primer_ui.param_gc")}</label>
                    <div className="flex gap-2 items-center">
                      <input type="number" step="0.1" name="primerMinGC" value={params.primerMinGC} onChange={handleParamChange} className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-center font-mono focus:border-primary outline-none" placeholder="Min" />
                      <span className="text-gray-500">-</span>
                      <input type="number" step="0.1" name="primerMaxGC" value={params.primerMaxGC} onChange={handleParamChange} className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-center font-mono focus:border-primary outline-none" placeholder="Max" />
                    </div>
                  </div>
                </div>
                <TermHelp terms={["product", "tm", "gc", "specificity"]} />
              </div>
            </div>
          </div>

          {/* Results List */}
          {results && (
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
              className="space-y-6 scroll-mt-24"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-green-100 text-primary rounded-xl flex items-center justify-center font-bold">
                  <FaCheckCircle />
                </div>
                <h3 className="text-xl font-bold text-gray-900">
                  {t("primer_ui.results_title")} ({results.length})
                </h3>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <NucleotideLegend />
                <button
                  type="button"
                  onClick={exportPrimers}
                  className="px-4 py-2 rounded-full bg-green-50 text-primary-dark text-sm font-semibold border border-green-100 hover:bg-primary hover:text-white transition-colors"
                >
                  {t("primer_ui.export_csv")}
                </button>
              </div>

              <div className="space-y-5">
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
                    className="bg-white rounded-3xl p-5 md:p-6 border border-gray-200 shadow-sm relative overflow-hidden"
                  >
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-5 border-b border-gray-100 pb-3.5">
                      <h4 className="font-bold text-lg text-gray-900 flex items-center gap-2">
                        <span>#{idx + 1}</span>
                        {idx === 0 && <span className="text-xs font-semibold bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full">{t("primer_ui.best_badge")}</span>}
                      </h4>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => openQuickCheck(p, idx)}
                          className="px-3.5 py-1.5 bg-green-50 hover:bg-primary hover:text-white text-primary-dark font-semibold rounded-xl text-xs transition-all border border-green-200 flex items-center gap-1.5 shadow-sm"
                        >
                          <FaShieldAlt /> {t("primer_ui.btn_check_spec")}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSpecForward(p.forward);
                            setSpecReverse(p.reverse);
                            handleTabChange('specificity');
                            runSpecificityCheck(p.forward, p.reverse);
                          }}
                          className="px-3.5 py-1.5 bg-green-50 hover:bg-primary hover:text-white text-primary-dark font-semibold rounded-xl text-xs transition-all border border-green-200 flex items-center gap-1.5 shadow-sm"
                        >
                          <FaArrowRight /> {t("primer_ui.tab_spec")}
                        </button>
                        <span className="bg-gray-100 text-gray-700 px-3 py-1.5 rounded-xl font-semibold text-xs">
                          {t("primer_ui.product_label")} <strong className="text-primary">{p.product_size} bp</strong>
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      {/* Forward */}
                      <div className="bg-green-50/40 border border-green-100 rounded-2xl p-4">
                        <div className="flex justify-between items-center mb-2.5">
                          <span className="font-semibold text-primary-dark text-xs">{t("primer_ui.fwd_label")}</span>
                          <button 
                            type="button"
                            onClick={() => navigator.clipboard.writeText(p.forward)} 
                            className="text-primary hover:text-primary-dark p-1.5 bg-white rounded-lg border border-green-100 text-xs" 
                            title={t("primer_ui.copy_fwd")}
                          >
                            <FaCopy />
                          </button>
                        </div>
                        <div className="font-mono text-sm font-bold tracking-wider mb-3.5 bg-white p-3 rounded-xl border border-green-50 break-all">
                          <ColoredSequence sequence={p.forward} />
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-xs text-center font-semibold">
                          <div className="bg-white p-2 rounded-lg border border-gray-100">
                            <span className="text-gray-500 block text-xs">{t("primer_ui.len_stat")}</span>
                            <span className="text-gray-900 font-bold">{p.forward.length} bp</span>
                          </div>
                          <div className="bg-white p-2 rounded-lg border border-gray-100">
                            <span className="text-gray-500 block text-xs">Tm</span>
                            <span className="text-primary font-bold">{p.fw_tm.toFixed(1)}°C</span>
                          </div>
                          <div className="bg-white p-2 rounded-lg border border-gray-100">
                            <span className="text-gray-500 block text-xs">GC</span>
                            <span className="text-gray-900 font-bold">{p.fw_gc.toFixed(1)}%</span>
                          </div>
                        </div>
                      </div>

                      {/* Reverse */}
                      <div className="bg-amber-50/40 border border-amber-100 rounded-2xl p-4">
                        <div className="flex justify-between items-center mb-2.5">
                          <span className="font-semibold text-amber-900 text-xs">{t("primer_ui.rev_label")}</span>
                          <button 
                            type="button"
                            onClick={() => navigator.clipboard.writeText(p.reverse)} 
                            className="text-amber-600 hover:text-amber-800 p-1.5 bg-white rounded-lg border border-amber-100 text-xs" 
                            title={t("primer_ui.copy_rev")}
                          >
                            <FaCopy />
                          </button>
                        </div>
                        <div className="font-mono text-sm font-bold tracking-wider mb-3.5 bg-white p-3 rounded-xl border border-amber-50 break-all">
                          <ColoredSequence sequence={p.reverse} />
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-xs text-center font-semibold">
                          <div className="bg-white p-2 rounded-lg border border-gray-100">
                            <span className="text-gray-500 block text-xs">{t("primer_ui.len_stat")}</span>
                            <span className="text-gray-900 font-bold">{p.reverse.length} bp</span>
                          </div>
                          <div className="bg-white p-2 rounded-lg border border-gray-100">
                            <span className="text-gray-500 block text-xs">Tm</span>
                            <span className="text-primary font-bold">{p.rv_tm.toFixed(1)}°C</span>
                          </div>
                          <div className="bg-white p-2 rounded-lg border border-gray-100">
                            <span className="text-gray-500 block text-xs">GC</span>
                            <span className="text-gray-900 font-bold">{p.rv_gc.toFixed(1)}%</span>
                          </div>
                        </div>
                      </div>
                    </div>


                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}
        </div>
      )}

      {/* TAB 2: SPECIFICITY / PRIMER-BLAST MODE */}
      {activeTab === 'specificity' && (
        <div className="space-y-6">
          
          {/* Banner & Explanation */}
          <div className="bg-green-50/70 p-5 md:p-6 rounded-3xl border border-green-200 text-primary-dark">
            <h4 className="font-bold text-base mb-1.5 flex items-center gap-2 text-primary-dark">
              <FaShieldAlt className="text-primary text-lg" /> {t("primer_ui.spec_banner_title")}
            </h4>
            <p className="text-xs md:text-sm text-primary-dark leading-relaxed mb-4">
              {t("primer_ui.spec_banner_desc")}
            </p>

            {/* Quick 1-Click Samples */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-green-100">
              <span className="text-xs font-semibold text-primary-dark">{t("blast_ui.sample_label")}</span>
              {SAMPLE_PRIMER_PAIRS.map((sample, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => loadSamplePair(sample)}
                  className="text-xs font-semibold bg-white hover:bg-primary hover:text-white text-primary-dark px-3 py-1.5 rounded-xl border border-green-200 transition-all shadow-sm flex items-center gap-1.5"
                >
                  <FaFlask className="text-xs" /> {sample.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white p-5 md:p-6 rounded-3xl border border-gray-200 shadow-sm">
              <div className="flex justify-between items-center mb-2">
                <label className="block text-primary-dark font-bold text-xs md:text-sm">
                  {t("primer_ui.spec_fwd_label")}
                </label>
                <span className="text-xs text-gray-500 font-semibold">{specForward.replace(/[^ATCG]/gi, '').length} bp</span>
              </div>
              <ColoredSequenceInput
                value={specForward}
                onChange={(e) => setSpecForward(e.target.value)}
                placeholder={t("primer_ui.spec_fwd_ph")}
                minHeight="100px"
              />
            </div>

            <div className="bg-white p-5 md:p-6 rounded-3xl border border-gray-200 shadow-sm">
              <div className="flex justify-between items-center mb-2">
                <label className="block text-amber-900 font-bold text-xs md:text-sm">
                  {t("primer_ui.spec_rev_label")}
                </label>
                <span className="text-xs text-gray-500 font-semibold">{specReverse.replace(/[^ATCG]/gi, '').length} bp</span>
              </div>
              <ColoredSequenceInput
                value={specReverse}
                onChange={(e) => setSpecReverse(e.target.value)}
                placeholder={t("primer_ui.spec_rev_ph")}
                minHeight="100px"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-white p-5 rounded-3xl border border-gray-200 text-xs md:text-sm font-semibold">
            <div>
              <label className="block text-gray-600 text-xs mb-1">{t("primer_ui.spec_db_label")}</label>
              <div className="p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-gray-800 flex items-center gap-2">
                <span>{t("primer_ui.spec_db_val")}</span>
              </div>
            </div>

            <div>
              <label className="block text-gray-600 text-xs mb-1">{t("primer_ui.spec_max_amp")}</label>
              <input 
                type="number" 
                value={specMaxAmplicon} 
                onChange={(e) => setSpecMaxAmplicon(e.target.value)}
                className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl font-mono text-center outline-none focus:border-primary text-xs md:text-sm"
              />
            </div>

            <div>
              <label className="block text-gray-600 text-xs mb-1">{t("primer_ui.spec_max_mis")}</label>
              <select 
                value={specMaxMismatch} 
                onChange={(e) => setSpecMaxMismatch(e.target.value)}
                className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-center outline-none focus:border-primary text-xs md:text-sm"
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
            type="button"
            onClick={() => runSpecificityCheck()}
            disabled={specLoading || !specForward || !specReverse}
            className="w-full bg-primary hover:bg-primary-dark disabled:bg-gray-200 text-white font-bold py-3.5 rounded-2xl shadow-sm flex items-center justify-center gap-2.5 text-base transition-all"
          >
            {specLoading ? <FaCogs className="animate-spin text-lg" /> : <FaShieldAlt className="text-base" />}
            <span>{specLoading ? t("primer_ui.btn_running_spec") : t("primer_ui.btn_run_spec")}</span>
          </button>

          {/* Results */}
          {specResult && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 mt-6">
              <div className={`p-5 md:p-6 rounded-3xl border ${
                specResult.specificity_rating === 'HIGH' 
                  ? 'bg-green-50 border-green-200 text-primary-dark' 
                  : specResult.specificity_rating !== 'LOW'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : 'bg-red-50 border-red-200 text-red-950'
              }`}>
                <div className="flex items-start gap-4">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-xl shrink-0 ${
                    specResult.specificity_rating === 'HIGH' ? 'bg-green-100 text-primary' : 'bg-amber-100 text-amber-600'
                  }`}>
                    {specResult.specificity_rating === 'HIGH' ? <FaCheck /> : <FaExclamationTriangle />}
                  </div>
                  <div>
                    <h4 className="font-bold text-lg">
                      {t(verdictKey(specResult.specificity_rating))}
                    </h4>
                    <p className="text-xs md:text-sm font-normal text-gray-700 mt-1 leading-relaxed">{specResult.summary_verdict}</p>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="p-5 border-b border-gray-100 flex justify-between items-center text-sm">
                  <span className="font-bold text-gray-900">{t("primer_ui.amplicons_found")} ({specResult.total_amplicons})</span>
                  <span className="text-xs text-gray-500 font-semibold">{t("primer_ui.on_off_stats", { target: specResult.on_target_count, off: specResult.off_target_count })}</span>
                </div>

                {specResult.amplicons.length === 0 ? (
                  <div className="p-8 text-center text-gray-500 font-semibold text-sm">
                    {t("primer_ui.no_amplicons", { size: specMaxAmplicon })}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs md:text-sm">
                      <thead>
                        <tr className="bg-gray-50 font-semibold text-gray-700 border-b border-gray-200">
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
                          <tr key={idx} className={amp.is_target ? 'bg-green-50/40' : 'hover:bg-gray-50'}>
                            <td className="py-3.5 px-6">
                              <div className="font-bold text-gray-900">{amp.gene_name}</div>
                              <div className="text-xs text-gray-500 max-w-xs truncate">{amp.locus_tag || amp.uid}</div>
                            </td>
                            <td className="py-3.5 px-4 font-semibold text-gray-700">{t("primer_ui.th_chr")} {amp.chromosome}</td>
                            <td className="py-3.5 px-4 text-center font-bold text-primary">{amp.amplicon_size} bp</td>
                            <td className="py-3.5 px-4 text-center font-mono text-xs">{amp.fw_mismatches} bp</td>
                            <td className="py-3.5 px-4 text-center font-mono text-xs">{amp.rv_mismatches} bp</td>
                            <td className="py-3.5 px-4 text-center">
                              <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                amp.fw_end3_mismatches === 0 && amp.rv_end3_mismatches === 0 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-primary-dark'
                              }`}>
                                {amp.fw_end3_mismatches === 0 && amp.rv_end3_mismatches === 0 ? t("primer_ui.tag_tight") : `${amp.fw_end3_mismatches + amp.rv_end3_mismatches} mismatch`}
                              </span>
                            </td>
                            <td className="py-3.5 px-6 text-center">
                              {amp.is_target ? (
                                <span className="bg-green-100 text-primary-dark px-3 py-1 rounded-full font-semibold text-xs">{t("primer_ui.tag_target")}</span>
                              ) : amp.amplification_risk === 'High' ? (
                                <span className="bg-red-100 text-red-700 px-3 py-1 rounded-full font-semibold text-xs">{t("primer_ui.tag_high_risk")}</span>
                              ) : (
                                <span className="bg-gray-100 text-gray-600 px-3 py-1 rounded-full font-semibold text-xs">{t("primer_ui.tag_low_risk")}</span>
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


      {/* Quick Specificity Small Popup Modal ("Trang bé hiện lên", không nhám toàn màn hình) */}
      <AnimatePresence>
        {modalOpen && modalPair && (
          <div 
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/25"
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
                  <div className="w-8 h-8 bg-green-100 text-primary rounded-xl flex items-center justify-center text-sm font-bold shadow-xs">
                    <FaShieldAlt />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-gray-900 leading-tight">
                      {t("primer_ui.modal_title", { idx: (modalPair.idx || 0) + 1 })}
                    </h4>
                    <span className="text-xs text-gray-500 font-medium">{t("primer_ui.spec_db_val")}</span>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => setModalOpen(false)} 
                  className="p-1.5 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors text-sm"
                  title={t("primer_ui.modal_close")}
                >
                  <FaTimes />
                </button>
              </div>

              {/* Body */}
              {modalLoading ? (
                <div className="py-8 text-center text-gray-500 space-y-2">
                  <FaCogs className="animate-spin text-2xl text-primary mx-auto" />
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
                    {t("gd.retry")}
                  </button>
                </div>
              ) : modalResult ? (
                <div className="space-y-3">
                  {/* Verdict */}
                  <div className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                    modalResult.specificity_rating === 'HIGH' 
                      ? 'bg-green-50/80 text-primary-dark border-green-200' 
                      : 'bg-amber-50/80 text-amber-950 border-amber-200'
                  }`}>
                    <span className="text-base shrink-0 mt-0.5">
                      {modalResult.specificity_rating === 'HIGH'
                        ? <FaCheck className="text-primary" />
                        : <FaExclamationTriangle className="text-amber-600" />}
                    </span>
                    <div className="min-w-0">
                      <span className="font-bold text-xs block mb-0.5">
                        {t(verdictKey(modalResult.specificity_rating))}
                      </span>
                      <p className="text-gray-700 text-xs leading-relaxed">
                        {modalResult.summary_verdict}
                      </p>
                    </div>
                  </div>

                  {/* Amplicons list */}
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                      {t("primer_ui.modal_detected")} ({modalResult.total_amplicons || 0})
                    </div>
                    <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                      {modalResult.amplicons && modalResult.amplicons.length > 0 ? (
                        modalResult.amplicons.map((amp, idx) => (
                          <div 
                            key={idx} 
                            className="p-2.5 bg-gray-50/90 rounded-xl border border-gray-200/70 flex justify-between items-center text-xs hover:bg-green-50/30 transition-colors"
                          >
                            <div className="min-w-0 flex-1 pr-2">
                              <div className="font-bold text-gray-900 truncate text-xs">
                                {amp.gene_name || amp.locus_tag} (NST {amp.chromosome})
                              </div>
                              <div className="text-xs text-gray-500">
                                {amp.locus_tag ? `Locus: ${amp.locus_tag} • ` : ''}Size: {amp.amplicon_size} bp
                              </div>
                            </div>
                            <span className={`px-2 py-0.5 rounded text-xs font-bold shrink-0 ${
                              amp.fw_end3_mismatches === 0 && amp.rv_end3_mismatches === 0 
                                ? 'bg-amber-100 text-amber-800 border border-amber-200' 
                                : 'bg-green-100 text-primary-dark border border-green-200'
                            }`}>
                              3' Mis: {amp.fw_end3_mismatches + amp.rv_end3_mismatches}
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-gray-500 italic text-center py-2">
                          {t("primer_ui.no_amplicons", { size: 2000 })}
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
                  className="px-4 py-2 bg-primary hover:bg-primary-dark text-white rounded-xl font-bold text-xs transition-colors shadow-sm"
                >
                  {t("primer_ui.modal_close")}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
