import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { 
  FaDna, FaSearch, FaCogs, FaCheckCircle, FaExclamationTriangle, 
  FaCopy, FaFilter, FaLayerGroup, FaDownload 
} from 'react-icons/fa';
import { downloadCsv } from '../common/downloadCsv';
import TermHelp from '../common/TermHelp';
import { ColoredSequenceInput, NucleotideLegend } from '../common/ColoredSequence';
import { CMD2_FRAGMENT, GBSS1_FRAGMENT, GBSS1_PRIMER } from "../../data/sampleSequences";
import SectionIntro from '../common/SectionIntro';

export default function BlastTool({ initialSequence = '', onSelectGene, onSendToPrimer }) {
  const { t } = useTranslation();

  const exportHits = () => {
    downloadCsv(
      'cassava_blast_hits.csv',
      ['ncbi_gene_id', 'gene', 'chromosome', 'identity_percent', 'query_cover', 'e_value', 'bit_score', 'query_start', 'query_end', 'subject_start', 'subject_end', 'strand'],
      blastResult.hits.map((h) => [h.uid, h.gene_name, h.chromosome, h.identity_percent, h.query_cover, h.e_value, h.bit_score, h.query_start, h.query_end, h.subject_start, h.subject_end, h.strand]),
    );
  };

  // Query state
  const [querySequence, setQuerySequence] = useState(initialSequence || '');
  const [chromosome, setChromosome] = useState('all');
  const [eValueCutoff, setEValueCutoff] = useState(10.0);
  const [wordSize, setWordSize] = useState(11);
  const [maxHits, setMaxHits] = useState(50);
  
  // Execution state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [blastResult, setBlastResult] = useState(null);
  const [expandedHit, setExpandedHit] = useState(null);
  const [copiedIdx, setCopiedIdx] = useState(null);

  useEffect(() => {
    if (initialSequence) {
      setQuerySequence(initialSequence);
    }
  }, [initialSequence]);

  // Sample Sequences
  const sampleSequences = [
    {
      label: t("blast_ui.sample_gbss1"),
      seq: GBSS1_FRAGMENT
    },
    {
      label: t("blast_ui.sample_cmd2"),
      seq: CMD2_FRAGMENT
    },
    {
      label: t("blast_ui.sample_primer"),
      seq: GBSS1_PRIMER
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

      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      
      if (data.status === 'error') {
        setError(data.message || t("blast_ui.err_server"));
      } else if (!data.hits || data.hits.length === 0) {
        setError(t("blast_ui.err_nomatch"));
        setBlastResult(data);
      } else {
        setBlastResult(data);
        setExpandedHit(0);
      }
    } catch {
      setError(t("blast_ui.err_server"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full space-y-8">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-primary-dark via-primary to-primary-light p-6 md:p-8 rounded-3xl text-white shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div className="flex items-center gap-5">
          <div className="w-14 h-14 bg-white/10 rounded-2xl flex items-center justify-center text-2xl backdrop-blur-md border border-white/20 shrink-0">
            <FaDna />
          </div>
          <div>
            <div className="inline-flex items-center gap-2 text-green-100 font-semibold text-xs mb-1">
              {t("blast_ui.badge")}
            </div>
            <h2 className="text-xl md:text-2xl font-bold tracking-tight">
              {t("blast_ui.title")}
            </h2>
            <p className="text-white/90 text-sm mt-0.5">
              {t("blast_ui.desc")}
            </p>
          </div>
        </div>
      </div>

      <SectionIntro name="blast" className="" />

      {/* Main Grid Form */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        
        {/* Sequence Input */}
        <div className="xl:col-span-8 space-y-5">
          <div className="bg-white p-5 md:p-6 rounded-3xl border border-gray-200 shadow-sm">
            <div className="flex justify-between items-center mb-3">
              <label className="text-gray-800 font-bold text-base flex items-center gap-2">
                {t("blast_ui.input_label")}
                <span className="text-xs font-semibold bg-primary/10 text-primary px-2.5 py-0.5 rounded-md">FASTA / DNA</span>
              </label>
              <span className="text-xs md:text-sm font-semibold bg-gray-100 px-3 py-1 rounded-full text-gray-700">
                {t("blast_ui.len_label")} {querySequence.replace(/[^ATCGNatcgn]/g, '').length} bp
              </span>
            </div>

            <ColoredSequenceInput
              value={querySequence}
              onChange={(e) => setQuerySequence(e.target.value)}
              placeholder={t("blast_ui.input_ph")}
              minHeight="180px"
            />

            {/* Sample Buttons */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-gray-500">{t("blast_ui.sample_label")}</span>
                {sampleSequences.map((sample, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setQuerySequence(sample.seq)}
                    className="text-xs font-semibold bg-gray-50 hover:bg-primary hover:text-white text-gray-700 px-3 py-1.5 rounded-lg border border-gray-200 transition-colors shadow-sm"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
              <button 
                type="button"
                className="text-xs text-gray-500 hover:text-red-500 font-semibold transition-colors" 
                onClick={() => setQuerySequence('')}
              >
                {t("blast_ui.btn_clear")}
              </button>
            </div>
          </div>

          {error && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="bg-red-50 border border-red-100 text-red-700 p-4 rounded-2xl flex items-start gap-3 shadow-sm text-sm">
              <FaExclamationTriangle className="mt-0.5 text-red-500 shrink-0" />
              <span className="font-medium">{error}</span>
            </motion.div>
          )}

          {/* Submit BLAST button */}
          <button 
            type="button"
            onClick={handleRunBlast}
            disabled={loading || !querySequence}
            className="w-full bg-primary hover:bg-primary-dark disabled:bg-gray-200 disabled:text-gray-500 text-white font-semibold py-3.5 rounded-2xl transition-all duration-300 shadow-sm flex items-center justify-center gap-2.5 text-base"
          >
            {loading ? (
              <FaCogs className="animate-spin text-lg" />
            ) : (
              <FaSearch className="text-base" />
            )}
            <span>{loading ? t("blast_ui.btn_running") : t("blast_ui.btn_run")}</span>
          </button>
        </div>

        {/* Parameters & Filter */}
        <div className="xl:col-span-4">
          <div className="bg-white p-5 md:p-6 rounded-3xl border border-gray-200 shadow-sm h-full flex flex-col justify-between">
            <div>
              <h3 className="font-bold text-gray-900 text-base mb-4 flex items-center gap-2">
                <FaFilter className="text-primary" /> {t("blast_ui.filter_title")}
              </h3>

              <div className="space-y-3.5 text-xs font-semibold">
                <div>
                  <label className="block text-gray-600 mb-1">{t("blast_ui.db_label")}</label>
                  <div className="p-2.5 bg-green-50 border border-green-100 text-primary-dark rounded-xl flex items-center gap-2">
                    <FaCheckCircle className="text-primary shrink-0" />
                    <span>{t("blast_ui.db_val")}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-gray-600 mb-1">{t("blast_ui.chr_filter")}</label>
                  <select 
                    value={chromosome} 
                    onChange={(e) => setChromosome(e.target.value)}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-700 outline-none focus:border-primary"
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
                    <label className="block text-gray-600 mb-1">{t("blast_ui.evalue_label")}</label>
                    <input 
                      type="number" 
                      step="0.1" 
                      value={eValueCutoff} 
                      onChange={(e) => setEValueCutoff(e.target.value)}
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl font-mono text-center focus:border-primary outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-600 mb-1">{t("blast_ui.wordsize_label")}</label>
                    <select 
                      value={wordSize} 
                      onChange={(e) => setWordSize(e.target.value)}
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-center focus:border-primary outline-none"
                    >
                      <option value="7">{t("blast_ui.word_7")}</option>
                      <option value="11">{t("blast_ui.word_11")}</option>
                      <option value="12">{t("blast_ui.word_12")}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-gray-600 mb-1">{t("blast_ui.maxhits_label")}</label>
                  <select 
                    value={maxHits} 
                    onChange={(e) => setMaxHits(e.target.value)}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-700 outline-none focus:border-primary"
                  >
                    <option value="20">{t("blast_ui.hits_20")}</option>
                    <option value="50">{t("blast_ui.hits_50")}</option>
                    <option value="100">{t("blast_ui.hits_100")}</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="mt-5 pt-3 border-t border-gray-100 text-xs text-gray-500 space-y-1">
              <p>• {t("blast_ui.guide_ident")}</p>
              <p>• {t("blast_ui.guide_evalue")}</p>
            </div>
            <TermHelp terms={["evalue", "word", "identity", "cover", "bit"]} />
          </div>
        </div>
      </div>

      {/* Results Section */}
      {blastResult && blastResult.hits && blastResult.hits.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
          
          {/* Results Summary Bar */}
          <div className="bg-white rounded-3xl p-5 md:p-6 border border-gray-200 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                <FaCheckCircle className="text-primary-light" />
                {t("blast_ui.results_title")} ({blastResult.hits.length} {t("blast_ui.results_count")})
              </h3>
              <p className="text-xs md:text-sm text-gray-600 mt-0.5">
                {t("blast_ui.query_info")} <strong>{blastResult.query_length} bp</strong> • {t("blast_ui.scanned_info")} <strong>{blastResult.total_searched} {t("blast_ui.genes_unit")}</strong>
              </p>
            </div>

            <div className="flex gap-2.5 text-xs">
              <button onClick={exportHits} className="bg-white text-primary-dark px-3 py-1.5 rounded-xl border border-green-200 font-semibold flex items-center gap-2 hover:bg-green-50">
                <FaDownload /> {t("blast_ui.export_csv")}
              </button>
              <div className="bg-green-50 text-primary-dark px-3 py-1.5 rounded-xl border border-green-100 text-center font-semibold">
                <span className="text-xs text-gray-500 block">{t("blast_ui.kpi_ident")}</span>
                <span className="text-base font-bold text-primary">{blastResult.hits[0].identity_percent}%</span>
              </div>
              <div className="bg-amber-50 text-amber-800 px-3 py-1.5 rounded-xl border border-amber-100 text-center font-semibold">
                <span className="text-xs text-gray-500 block">{t("blast_ui.kpi_evalue")}</span>
                <span className="text-base font-bold text-primary font-mono">{blastResult.hits[0].e_value}</span>
              </div>
              <div className="bg-gray-50 text-gray-800 px-3 py-1.5 rounded-xl border border-gray-100 text-center font-semibold">
                <span className="text-xs text-gray-500 block">{t("blast_ui.kpi_score")}</span>
                <span className="text-base font-bold text-gray-800">{blastResult.hits[0].bit_score}</span>
              </div>
            </div>
          </div>

          <NucleotideLegend />

          {/* Table of BLAST Hits */}
          <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 text-xs font-semibold text-gray-700">
                    <th className="py-3.5 px-6">{t("blast_ui.th_gene")}</th>
                    <th className="py-3.5 px-4">{t("blast_ui.th_chr")}</th>
                    <th className="py-3.5 px-4 text-center">{t("blast_ui.th_ident")}</th>
                    <th className="py-3.5 px-4 text-center">{t("blast_ui.th_cover")}</th>
                    <th className="py-3.5 px-4 text-center">{t("blast_ui.th_evalue")}</th>
                    <th className="py-3.5 px-4 text-center">{t("blast_ui.th_score")}</th>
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
                          <td className="py-4 px-6 text-right">
                            <button 
                              type="button"
                              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${isExpanded ? 'bg-primary text-white' : 'bg-gray-100 hover:bg-gray-200 text-gray-700'}`}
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
                            <td colSpan="7" className="bg-gray-50/80 p-5 md:p-6 border-y border-gray-200">
                              <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm space-y-4">
                                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-gray-100 pb-3">
                                  <div>
                                    <h4 className="text-base font-bold text-gray-900 flex items-center gap-2">
                                      <span>{hit.gene_name}</span>
                                      <span className="text-xs font-semibold text-gray-500">({hit.locus_tag})</span>
                                    </h4>
                                    <p className="text-xs text-gray-600 mt-0.5">{hit.description}</p>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {onSelectGene && (
                                      <button
                                        type="button"
                                        onClick={() => onSelectGene({ uid: hit.uid, name: hit.gene_name, description: hit.description, chromosome: hit.chromosome })}
                                        className="px-3 py-1.5 bg-primary text-white font-semibold rounded-xl text-xs flex items-center gap-1.5 shadow-sm"
                                      >
                                        <FaSearch className="text-xs" /> {t("gene.btn_open")}
                                      </button>
                                    )}
                                    {onSendToPrimer && (
                                      <button
                                        type="button"
                                        onClick={() => onSendToPrimer(hit.subject_seq)}
                                        className="px-3 py-1.5 bg-green-50 hover:bg-green-100 text-primary-dark font-semibold rounded-xl text-xs flex items-center gap-1.5 transition-colors border border-green-200"
                                      >
                                        <FaLayerGroup /> {t("blast_ui.btn_primer")}
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {/* Alignment Box */}
                                <div>
                                  <div className="flex justify-between items-center mb-2">
                                    <span className="text-xs font-semibold text-gray-600">
                                      {t("blast_ui.align_title")} ({hit.matches} {t("blast_ui.align_matches")}, {hit.mismatches} {t("blast_ui.align_mismatches")})
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const text = `Query  ${hit.query_start}  ${hit.query_seq}  ${hit.query_end}\n       ${hit.midline}\nSbjct  ${hit.subject_start}  ${hit.subject_seq}  ${hit.subject_end}`;
                                        navigator.clipboard.writeText(text);
                                        setCopiedIdx(idx);
                                        setTimeout(() => setCopiedIdx(null), 2000);
                                      }}
                                      className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                                    >
                                      <FaCopy /> {copiedIdx === idx ? t("blast_ui.align_copied") : t("blast_ui.align_copy")}
                                    </button>
                                  </div>

                                  <div className="bg-gray-900 text-gray-100 p-4 rounded-xl font-mono text-xs overflow-x-auto shadow-inner space-y-1.5">
                                    <div className="flex items-center gap-3">
                                      <span className="text-primary-light font-bold w-12 shrink-0">Query</span>
                                      <span className="text-gray-500 text-xs w-8 text-right shrink-0">{hit.query_start}</span>
                                      <span className="text-white tracking-widest break-all">
                                        {hit.query_seq}
                                      </span>
                                      <span className="text-gray-500 text-xs w-8 shrink-0">{hit.query_end}</span>
                                    </div>

                                    <div className="flex items-center gap-3">
                                      <span className="w-12 shrink-0"></span>
                                      <span className="w-8 shrink-0"></span>
                                      <span className="text-primary-light tracking-widest select-none whitespace-pre">
                                        {hit.midline}
                                      </span>
                                      <span className="w-8 shrink-0"></span>
                                    </div>

                                    <div className="flex items-center gap-3">
                                      <span className="text-blue-400 font-bold w-12 shrink-0">Sbjct</span>
                                      <span className="text-gray-500 text-xs w-8 text-right shrink-0">{hit.subject_start}</span>
                                      <span className="text-white tracking-widest break-all">
                                        {hit.subject_seq}
                                      </span>
                                      <span className="text-gray-500 text-xs w-8 shrink-0">{hit.subject_end}</span>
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
  );
}
