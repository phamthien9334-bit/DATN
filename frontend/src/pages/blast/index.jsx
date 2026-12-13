import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { 
  FaDna, FaSearch, FaCogs, FaCheckCircle, FaExclamationTriangle, 
  FaCopy, FaExternalLinkAlt, FaLayerGroup, FaFilter 
} from 'react-icons/fa';
import AnimatedPage from '../../components/common/AnimatedPage';
import { ColoredSequenceInput, NucleotideLegend } from '../../components/common/ColoredSequence';

export default function BlastPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  // Query state
  const [querySequence, setQuerySequence] = useState('');
  const [chromosome, setChromosome] = useState('all');
  const [eValueCutoff, setEValueCutoff] = useState(10.0);
  const [wordSize, setWordSize] = useState(7);
  const [maxHits, setMaxHits] = useState(50);
  
  // Execution state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [blastResult, setBlastResult] = useState(null);
  const [expandedHit, setExpandedHit] = useState(null);
  const [copiedIdx, setCopiedIdx] = useState(null);

  // Sample Sequences
  const sampleSequences = [
    {
      label: t("blast_ui.sample_gbss1"),
      seq: "ATGGCAGCGACAGAGGTGGCTAATGGAGCAGCAGGAGCAGCATCTCCAGCGGCTGTGGCAACTGCAGCAGCAGCTGCTGGAGGAACAGTTAGATCAGCTGCAGCTGCAGCAGCAACAGCAGCAGCAGGAGCAGCAG"
    },
    {
      label: t("blast_ui.sample_cmd2"),
      seq: "ATGGAGATCGTGGCTCGTCTTGTCGATCTCTTCTTCAAGACTCTCCCTGATCAGACTGAGCTCTTCCGCAAGCTCTTCCGCAGGGTTCTCGAGGATCAGCTTCAGAAGGACTTTGAGACTCTTGTCG"
    },
    {
      label: t("blast_ui.sample_primer"),
      seq: "AATACCATATACAGAAATACCTTCAATAC"
    }
  ];

  const handleRunBlast = async () => {
    const clean = querySequence.toUpperCase().replace(/[^ATCGN]/g, '');
    if (!clean || clean.length < wordSize) {
      setError(t("blast_ui.err_length", { len: wordSize }));
      return;
    }

    setError('');
    setLoading(true);
    setBlastResult(null);
    setExpandedHit(null);

    try {
      const response = await fetch('/api/genes/blast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sequence: clean,
          chromosome: chromosome === 'all' ? null : chromosome,
          max_hits: parseInt(maxHits),
          e_value_cutoff: parseFloat(eValueCutoff),
          word_size: parseInt(wordSize)
        })
      });

      if (!response.ok) {
        throw new Error(`Lỗi máy chủ: ${response.status}`);
      }

      const data = await response.json();
      if (data.status === 'error') {
        setError(data.message || t("blast_ui.err_server"));
      } else if (!data.hits || data.hits.length === 0) {
        setError(t("blast_ui.err_nomatch"));
        setBlastResult(data);
      } else {
        setBlastResult(data);
        setExpandedHit(0); // Tự động mở hit tốt nhất đầu tiên
      }
    } catch {
      setError(t("blast_ui.err_server"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatedPage>
      <div className="relative bg-gray-50 min-h-screen pt-32 pb-24 overflow-hidden">
        {/* Decorative background glow */}
        <div className="absolute top-0 right-0 w-[650px] h-[650px] bg-green-100/40 rounded-full blur-3xl -translate-y-1/3 translate-x-1/3 pointer-events-none z-0"></div>
        <div className="absolute bottom-0 left-0 w-[750px] h-[750px] bg-primary/5 rounded-full blur-3xl translate-y-1/3 -translate-x-1/4 pointer-events-none z-0"></div>

        <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-12 relative z-10">
          
          {/* Main Card */}
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="bg-white/85 backdrop-blur-xl rounded-[2.5rem] p-5 md:p-10 lg:p-12 shadow-2xl shadow-gray-200/50 mb-10 border border-white">
            
            {/* Header */}
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 mb-8 border-b border-gray-100 pb-6">
              <div className="flex items-center gap-5">
                <div className="w-16 h-16 bg-primary/10 text-primary rounded-2xl flex items-center justify-center text-3xl shadow-sm border border-primary/20 shrink-0">
                  <FaDna />
                </div>
                <div>
                  <p className="text-xs md:text-sm font-bold uppercase tracking-wider text-primary-light mb-1">
                    {t("blast_ui.badge")}
                  </p>
                  <h1 className="text-2xl md:text-4xl font-black text-gray-900 leading-tight">
                    {t("blast_ui.title")}
                  </h1>
                  <p className="text-gray-600 mt-1 font-normal text-base md:text-lg">
                    {t("blast_ui.desc")}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button 
                  onClick={() => navigate('/thiet-ke-moi')} 
                  className="px-4 py-2.5 bg-gray-50 hover:bg-primary hover:text-white text-gray-700 font-semibold rounded-xl text-sm transition-all border border-gray-200 flex items-center gap-2 shadow-sm"
                >
                  <FaLayerGroup /> {t("blast_ui.btn_primer")}
                </button>
              </div>
            </div>

            {/* Input & Parameters Grid */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
              
              {/* Left Column: Sequence Input */}
              <div className="xl:col-span-8 space-y-6">
                <div className="bg-gray-50/70 p-5 md:p-6 rounded-3xl border border-gray-200">
                  <div className="flex justify-between items-center mb-3">
                    <label className="text-gray-800 font-bold text-base md:text-lg flex items-center gap-2">
                      {t("blast_ui.input_label")}
                      <span className="text-xs font-semibold bg-primary/10 text-primary px-2.5 py-0.5 rounded-md">FASTA / Raw DNA</span>
                    </label>
                    <span className="text-xs md:text-sm font-semibold bg-white px-3 py-1 rounded-full text-gray-600 shadow-sm border border-gray-200">
                      {t("blast_ui.len_label")} {querySequence.replace(/[^ATCGNatcgn]/g, '').length} bp
                    </span>
                  </div>

                  <ColoredSequenceInput
                    value={querySequence}
                    onChange={(e) => setQuerySequence(e.target.value)}
                    placeholder={t("blast_ui.input_ph")}
                    minHeight="220px"
                  />

                  {/* Sample Buttons */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-gray-500">{t("blast_ui.sample_label")}</span>
                      {sampleSequences.map((sample, idx) => (
                        <button
                          key={idx}
                          onClick={() => setQuerySequence(sample.seq)}
                          className="text-xs font-semibold bg-white hover:bg-primary hover:text-white text-gray-700 px-3 py-1.5 rounded-lg border border-gray-200 transition-colors shadow-sm"
                        >
                          {sample.label}
                        </button>
                      ))}
                    </div>
                    <button 
                      className="text-xs text-gray-500 hover:text-red-500 font-semibold transition-colors" 
                      onClick={() => setQuerySequence('')}
                    >
                      {t("blast_ui.btn_clear")}
                    </button>
                  </div>
                </div>

                {error && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="bg-red-50 border border-red-100 text-red-700 p-4 rounded-2xl flex items-start gap-3 shadow-sm text-sm md:text-base">
                    <FaExclamationTriangle className="mt-1 text-red-500 shrink-0" />
                    <span className="font-medium">{error}</span>
                  </motion.div>
                )}

                {/* Submit BLAST button */}
                <button 
                  onClick={handleRunBlast}
                  disabled={loading || !querySequence}
                  className="w-full group bg-primary hover:bg-primary-dark disabled:bg-gray-200 disabled:text-gray-400 text-white font-bold py-4 rounded-2xl transition-all duration-300 shadow-md flex items-center justify-center gap-3 text-base md:text-lg"
                >
                  <div className="flex items-center gap-2.5">
                    {loading ? (
                      <FaCogs className="text-xl animate-spin" />
                    ) : (
                      <FaSearch className="text-lg group-hover:scale-110 transition-transform" />
                    )}
                    <span>{loading ? t("blast_ui.btn_running") : t("blast_ui.btn_run")}</span>
                  </div>
                </button>
              </div>

              {/* Right Column: Parameters & Database Filter */}
              <div className="xl:col-span-4">
                <div className="bg-white p-5 md:p-6 rounded-3xl border border-gray-200 h-full flex flex-col justify-between shadow-sm">
                  <div>
                    <h3 className="font-bold text-gray-900 text-lg mb-4 flex items-center gap-2.5">
                      <div className="p-2 bg-primary/10 text-primary rounded-lg"><FaFilter className="text-sm" /></div>
                      {t("blast_ui.filter_title")}
                    </h3>

                    <div className="space-y-4 text-sm">
                      <div>
                        <label className="block text-gray-700 font-semibold mb-1.5 text-xs md:text-sm">{t("blast_ui.db_label")}</label>
                        <div className="p-3 bg-green-50 border border-green-100 text-primary-dark rounded-xl font-semibold flex items-center gap-2 text-xs md:text-sm">
                          <FaCheckCircle className="text-primary shrink-0" />
                          <span>{t("blast_ui.db_val")}</span>
                        </div>
                        <p className="text-xs text-gray-500 mt-1">{t("blast_ui.db_sub")}</p>
                      </div>

                      <div>
                        <label className="block text-gray-700 font-semibold mb-1.5 text-xs md:text-sm">{t("blast_ui.chr_filter")}</label>
                        <select 
                          value={chromosome} 
                          onChange={(e) => setChromosome(e.target.value)}
                          className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-700 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all text-xs md:text-sm"
                        >
                          <option value="all">{t("blast_ui.chr_all")}</option>
                          {[...Array(18)].map((_, i) => (
                            <option key={i+1} value={`${i+1}`}>{t("blast_ui.chr_item")} {i+1} (Chr {i+1})</option>
                          ))}
                          <option value="Unplaced">{t("blast_ui.chr_unplaced")}</option>
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-gray-700 font-semibold mb-1 text-xs md:text-sm">{t("blast_ui.evalue_label")}</label>
                          <input 
                            type="number" 
                            step="0.1" 
                            value={eValueCutoff} 
                            onChange={(e) => setEValueCutoff(e.target.value)}
                            className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl font-mono text-center font-semibold focus:border-primary outline-none text-xs md:text-sm"
                            placeholder="10"
                          />
                        </div>
                        <div>
                          <label className="block text-gray-700 font-semibold mb-1 text-xs md:text-sm">{t("blast_ui.wordsize_label")}</label>
                          <select 
                            value={wordSize} 
                            onChange={(e) => setWordSize(e.target.value)}
                            className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl font-semibold text-center focus:border-primary outline-none text-xs md:text-sm"
                          >
                            <option value="7">{t("blast_ui.word_7")}</option>
                            <option value="11">{t("blast_ui.word_11")}</option>
                            <option value="15">{t("blast_ui.word_15")}</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-gray-700 font-semibold mb-1 text-xs md:text-sm">{t("blast_ui.maxhits_label")}</label>
                        <select 
                          value={maxHits} 
                          onChange={(e) => setMaxHits(e.target.value)}
                          className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-700 outline-none focus:border-primary text-xs md:text-sm"
                        >
                          <option value="20">{t("blast_ui.hits_20")}</option>
                          <option value="50">{t("blast_ui.hits_50")}</option>
                          <option value="100">{t("blast_ui.hits_100")}</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-gray-100 text-xs text-gray-500">
                    <p className="font-semibold text-gray-700 mb-1">{t("blast_ui.guide_title")}</p>
                    <ul className="space-y-1 list-disc pl-4 text-xs leading-relaxed">
                      <li>{t("blast_ui.guide_ident")}</li>
                      <li>{t("blast_ui.guide_cover")}</li>
                      <li>{t("blast_ui.guide_evalue")}</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Results Section */}
          {blastResult && blastResult.hits && blastResult.hits.length > 0 && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              
              {/* Results Header with KPI Summary */}
              <div className="bg-white rounded-3xl p-6 border border-gray-200 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                <div>
                  <div className="flex items-center gap-3 mb-1.5">
                    <div className="w-9 h-9 bg-green-100 text-primary rounded-full flex items-center justify-center font-bold">
                      <FaCheckCircle />
                    </div>
                    <h2 className="text-xl md:text-2xl font-bold text-gray-900">
                      {t("blast_ui.results_title")} ({blastResult.hits.length} {t("blast_ui.results_count")})
                    </h2>
                  </div>
                  <p className="text-sm text-gray-600">
                    {t("blast_ui.query_info")} <strong>{blastResult.query_length} bp</strong> • {t("blast_ui.scanned_info")} <strong>{blastResult.total_searched} {t("blast_ui.genes_unit")}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <div className="bg-gray-50 px-4 py-2 rounded-2xl border border-gray-200 text-center">
                    <span className="text-xs text-gray-500 font-semibold block">{t("blast_ui.kpi_ident")}</span>
                    <span className="text-xl font-bold text-primary">{blastResult.hits[0].identity_percent}%</span>
                  </div>
                  <div className="bg-gray-50 px-4 py-2 rounded-2xl border border-gray-200 text-center">
                    <span className="text-xs text-gray-500 font-semibold block">{t("blast_ui.kpi_evalue")}</span>
                    <span className="text-xl font-bold text-primary font-mono">{blastResult.hits[0].e_value}</span>
                  </div>
                  <div className="bg-gray-50 px-4 py-2 rounded-2xl border border-gray-200 text-center">
                    <span className="text-xs text-gray-500 font-semibold block">{t("blast_ui.kpi_score")}</span>
                    <span className="text-xl font-bold text-gray-900">{blastResult.hits[0].bit_score}</span>
                  </div>
                </div>
              </div>

              <NucleotideLegend />

              {/* Table of BLAST Hits */}
              <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200 text-sm font-semibold text-gray-700">
                        <th className="py-3.5 px-6">{t("blast_ui.th_gene")}</th>
                        <th className="py-3.5 px-4">{t("blast_ui.th_chr")}</th>
                        <th className="py-3.5 px-4 text-center">{t("blast_ui.th_ident")}</th>
                        <th className="py-3.5 px-4 text-center">{t("blast_ui.th_cover")}</th>
                        <th className="py-3.5 px-4 text-center">{t("blast_ui.th_evalue")}</th>
                        <th className="py-3.5 px-4 text-center">{t("blast_ui.th_score")}</th>
                        <th className="py-3.5 px-4 text-center">{t("blast_ui.th_strand")}</th>
                        <th className="py-3.5 px-6 text-right">{t("blast_ui.th_align")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 text-sm">
                      {blastResult.hits.map((hit, idx) => {
                        const isExpanded = expandedHit === idx;
                        return (
                          <React.Fragment key={idx}>
                            <tr 
                              className={`hover:bg-primary/5 transition-colors cursor-pointer ${isExpanded ? 'bg-primary/5 font-semibold' : ''}`}
                              onClick={() => setExpandedHit(isExpanded ? null : idx)}
                            >
                              <td className="py-4 px-6">
                                <div className="font-bold text-gray-900">{hit.gene_name}</div>
                                <div className="text-xs text-gray-500 max-w-xs truncate">{hit.description}</div>
                              </td>
                              <td className="py-4 px-4">
                                <span className="bg-gray-100 text-gray-700 px-2.5 py-1 rounded-lg text-xs font-semibold">
                                  {t("blast_ui.th_chr")} {hit.chromosome}
                                </span>
                              </td>
                              <td className="py-4 px-4 text-center">
                                <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${hit.identity_percent >= 90 ? 'bg-green-100 text-primary-dark' : 'bg-amber-100 text-amber-800'}`}>
                                  {hit.identity_percent}%
                                </span>
                              </td>
                              <td className="py-4 px-4 text-center font-semibold text-gray-800">
                                {hit.query_cover}%
                              </td>
                              <td className="py-4 px-4 text-center font-mono font-semibold text-primary">
                                {hit.e_value}
                              </td>
                              <td className="py-4 px-4 text-center font-semibold text-gray-800">
                                {hit.bit_score}
                              </td>
                              <td className="py-4 px-4 text-center text-xs text-gray-600 font-mono">
                                {hit.strand}
                              </td>
                              <td className="py-4 px-6 text-right">
                                <button 
                                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${isExpanded ? 'bg-primary text-white' : 'bg-gray-100 hover:bg-gray-200 text-gray-700'}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setExpandedHit(isExpanded ? null : idx);
                                  }}
                                >
                                  {isExpanded ? t("blast_ui.btn_close_align") : t("blast_ui.btn_view_align")}
                                </button>
                              </td>
                            </tr>

                            {/* Detailed Alignment View */}
                            {isExpanded && (
                              <tr>
                                <td colSpan="8" className="bg-gray-50/70 p-6 md:p-8 border-y border-gray-100">
                                  <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-6">
                                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-gray-100 pb-4">
                                      <div>
                                        <h4 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                          <span>{hit.gene_name}</span>
                                          <span className="text-xs font-semibold text-gray-500">({hit.locus_tag})</span>
                                        </h4>
                                        <p className="text-xs text-gray-600 mt-0.5">{hit.description}</p>
                                      </div>
                                      <div className="flex items-center gap-3">
                                        <button
                                          onClick={() => {
                                            navigate('/thiet-ke-moi', { state: { sequence: hit.subject_seq } });
                                          }}
                                          className="px-3.5 py-2 bg-green-50 hover:bg-green-100 text-primary-dark font-semibold rounded-xl text-xs flex items-center gap-2 transition-colors border border-green-200"
                                        >
                                          <FaLayerGroup /> {t("blast_ui.btn_primer_for_gene")}
                                        </button>
                                        <a
                                          href={hit.ncbi_url}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="px-3.5 py-2 bg-gray-100 hover:bg-primary hover:text-white text-gray-700 font-semibold rounded-xl text-xs flex items-center gap-2 transition-colors border border-gray-200"
                                        >
                                          NCBI <FaExternalLinkAlt className="text-[10px]" />
                                        </a>
                                      </div>
                                    </div>

                                    {/* Alignment Box */}
                                    <div>
                                      <div className="flex justify-between items-center mb-2.5">
                                        <span className="text-xs font-semibold text-gray-600">
                                          {t("blast_ui.align_title")} ({hit.matches} {t("blast_ui.align_matches")}, {hit.mismatches} {t("blast_ui.align_mismatches")})
                                        </span>
                                        <button
                                          onClick={() => {
                                            const text = `Query  ${hit.query_start}  ${hit.query_seq}  ${hit.query_end}\n       ${hit.midline}\nSbjct  ${hit.subject_start}  ${hit.subject_seq}  ${hit.subject_end}`;
                                            navigator.clipboard.writeText(text);
                                            setCopiedIdx(idx);
                                            setTimeout(() => setCopiedIdx(null), 2000);
                                          }}
                                          className="text-xs font-semibold text-primary hover:underline flex items-center gap-1.5"
                                        >
                                          <FaCopy /> {copiedIdx === idx ? t("blast_ui.align_copied") : t("blast_ui.align_copy")}
                                        </button>
                                      </div>

                                      <div className="bg-gray-900 text-gray-100 p-5 rounded-2xl font-mono text-sm overflow-x-auto shadow-inner space-y-2">
                                        <div className="flex items-center gap-3">
                                          <span className="text-primary-light font-bold w-14 shrink-0">Query</span>
                                          <span className="text-gray-400 text-xs w-10 text-right shrink-0">{hit.query_start}</span>
                                          <span className="text-white tracking-widest break-all">
                                            {hit.query_seq}
                                          </span>
                                          <span className="text-gray-400 text-xs w-10 shrink-0">{hit.query_end}</span>
                                        </div>

                                        <div className="flex items-center gap-3">
                                          <span className="w-14 shrink-0"></span>
                                          <span className="w-10 shrink-0"></span>
                                          <span className="text-primary-light tracking-widest select-none whitespace-pre">
                                            {hit.midline}
                                          </span>
                                          <span className="w-10 shrink-0"></span>
                                        </div>

                                        <div className="flex items-center gap-3">
                                          <span className="text-blue-400 font-bold w-14 shrink-0">Sbjct</span>
                                          <span className="text-gray-400 text-xs w-10 text-right shrink-0">{hit.subject_start}</span>
                                          <span className="text-white tracking-widest break-all">
                                            {hit.subject_seq}
                                          </span>
                                          <span className="text-gray-400 text-xs w-10 shrink-0">{hit.subject_end}</span>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

            </motion.div>
          )}

        </div>
      </div>
    </AnimatedPage>
  );
}
