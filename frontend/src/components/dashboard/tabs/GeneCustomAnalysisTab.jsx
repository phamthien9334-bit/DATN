import React from 'react';
import { motion } from 'framer-motion';
import { FaMicroscope, FaChartBar, FaSpinner, FaCopy, FaCheck } from 'react-icons/fa';
import { useTranslation } from 'react-i18next';
import ColoredSequence, { ColoredSequenceInput } from '../../common/ColoredSequence';

export default function GeneCustomAnalysisTab({
  customSequence,
  setCustomSequence,
  customResult,
  setCustomResult,
  handleAnalyzeCustom,
  customLoading,
  copiedRC,
  setCopiedRC,
  copiedRNA,
  setCopiedRNA
}) {
  const { t } = useTranslation();

  return (
    <motion.div 
      key="dna_tool" 
      initial={{ opacity: 0, y: 12 }} 
      animate={{ opacity: 1, y: 0 }} 
      exit={{ opacity: 0, y: -12 }} 
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="w-full"
    >
      <div className="bg-white/95 backdrop-blur-xl border border-gray-100 rounded-3xl p-6 md:p-8 shadow-sm mb-6">
        <h2 className="text-2xl md:text-3xl font-extrabold text-gray-900 flex items-center gap-3 mb-6">
          <FaMicroscope className="text-primary" /> {t("gene.tab_dna_tool") || t("gd.cu_run")}
        </h2>
        
        <div className="flex flex-col lg:flex-row items-start gap-6">
          {/* Left Panel: Input Area */}
          <div className="w-full lg:w-1/2 flex flex-col gap-6 h-fit">
            <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-xs flex flex-col">
              <h3 className="font-bold text-gray-800 text-xl mb-1.5">{t("gd.cu_title")}</h3>
              <p className="text-gray-600 mb-4 text-sm leading-relaxed">
                {t("gd.cu_desc")}
              </p>
              <ColoredSequenceInput
                value={customSequence}
                onChange={(e) => {
                  setCustomSequence(e.target.value);
                  if (!e.target.value) setCustomResult(null);
                }}
                placeholder={t("gd.cu_ph")}
                minHeight="240px"
                className="mb-5"
              />
              <button
                onClick={handleAnalyzeCustom}
                disabled={!customSequence || customLoading}
                className="w-full bg-primary hover:bg-primary-dark active:scale-[0.98] disabled:bg-gray-200 disabled:text-gray-400 disabled:scale-100 disabled:cursor-not-allowed text-white font-semibold py-3.5 rounded-2xl transition-all shadow-sm flex items-center justify-center gap-2 text-base"
              >
                {customLoading ? <FaSpinner className="animate-spin" /> : <FaChartBar />}
                {customLoading ? t("gd.cu_running") : t("gd.cu_run")}
              </button>
            </div>
          </div>

          {/* Right Panel: Result Display */}
          <div className="w-full lg:w-1/2 flex flex-col gap-6">
            {!customResult ? (
              <div className="bg-white rounded-3xl border border-dashed border-gray-200 p-12 flex flex-col items-center justify-center text-center h-full min-h-[360px]">
                <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mb-4 text-gray-400 text-2xl shadow-xs">
                  <FaChartBar />
                </div>
                <h3 className="text-lg font-bold text-gray-700 mb-1">{t("gd.cu_empty")}</h3>
                <p className="text-gray-500 text-sm max-w-sm">{t("gd.cu_empty_desc")}</p>
              </div>
            ) : (
              <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col gap-6 w-full">
                {/* Stats Summary */}
                <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-xs">
                  <h3 className="font-bold text-gray-800 text-lg mb-4">{t("gd.cu_metrics")}</h3>
                  <div className="flex flex-col md:flex-row items-center gap-6">
                    <div className="relative w-28 h-28 shrink-0">
                      <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                        <circle cx="50" cy="50" r="40" fill="transparent" stroke="#f3f4f6" strokeWidth="8" />
                        <circle 
                          cx="50" cy="50" r="40" fill="transparent" stroke="currentColor" strokeWidth="8" 
                          strokeDasharray="251.2" 
                          strokeDashoffset={251.2 - (251.2 * customResult.gcContent) / 100} 
                          strokeLinecap="round" 
                          className="text-primary transition-all duration-1000 ease-out" 
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-xl font-bold text-gray-900">{customResult.gcContent.toFixed(1)}%</span>
                        <span className="text-xs font-semibold text-gray-500 mt-0.5">{t("gd.gc_ratio")}</span>
                      </div>
                    </div>
                    <div className="flex-1 w-full space-y-3">
                      {['A', 'T', 'G', 'C'].map(base => {
                        const count = customResult[base.toLowerCase()];
                        const pct = customResult.length > 0 ? (count / customResult.length) * 100 : 0;
                        const baseColors = { 'A': '#10b981', 'T': '#ef4444', 'G': '#f59e0b', 'C': '#3b82f6' };
                        return (
                          <div key={base} className="flex items-center gap-3">
                            <span className="w-4 font-bold text-gray-800" style={{ color: baseColors[base] }}>{base}</span>
                            <div className="flex-1 h-2.5 bg-gray-100 rounded-full overflow-hidden">
                              <div className="h-full transition-all duration-1000 ease-out" style={{ width: `${pct}%`, backgroundColor: baseColors[base] }}></div>
                            </div>
                            <span className="text-xs font-semibold text-gray-600 w-10 text-right font-mono">{count}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex gap-4 mt-6">
                    <div className="flex-1 bg-gray-50 rounded-2xl p-4 text-center">
                      <p className="text-xs font-semibold text-gray-600 mb-1">{t("gd.length")}</p>
                      <p className="text-xl font-bold text-gray-900 font-mono">{customResult.length} bp</p>
                    </div>
                    <div className="flex-1 bg-gray-50 rounded-2xl p-4 text-center">
                      <p className="text-xs font-semibold text-gray-600 mb-1">{t("gd.cu_valid")}</p>
                      <p className="text-xl font-bold text-gray-900 font-mono">{customResult.length}</p>
                    </div>
                  </div>
                </div>

                {/* Reverse Complement & RNA */}
                <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-xs space-y-5">
                  <h3 className="font-bold text-gray-800 text-lg">{t("gd.cu_converted")}</h3>
                  
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <p className="text-xs font-semibold text-gray-600">{t("gd.cu_rc")}</p>
                      <button 
                        onClick={() => { 
                          navigator.clipboard.writeText(customResult.reverseComplement); 
                          setCopiedRC(true); 
                          setTimeout(() => setCopiedRC(false), 2000); 
                        }} 
                        className="bg-primary/10 hover:bg-primary/20 text-primary px-3 py-1 rounded-lg text-xs flex items-center gap-1.5 font-semibold transition-colors"
                      >
                        {copiedRC ? <><FaCheck className="text-primary" /> {t("gd.copied")}</> : <><FaCopy /> {t("gd.copy")}</>}
                      </button>
                    </div>
                    <div className="bg-gray-50 rounded-2xl p-4 min-h-14 max-h-48 overflow-y-auto custom-scrollbar font-mono text-sm break-all border border-gray-100">
                      <ColoredSequence sequence={customResult.reverseComplement} />
                    </div>
                  </div>
                  
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <p className="text-xs font-semibold text-gray-600">{t("gd.cu_rna")}</p>
                      <button 
                        onClick={() => { 
                          navigator.clipboard.writeText(customResult.rnaTranscript); 
                          setCopiedRNA(true); 
                          setTimeout(() => setCopiedRNA(false), 2000); 
                        }} 
                        className="bg-primary/10 hover:bg-primary/20 text-primary px-3 py-1 rounded-lg text-xs flex items-center gap-1.5 font-semibold transition-colors"
                      >
                        {copiedRNA ? <><FaCheck className="text-primary" /> {t("gd.copied")}</> : <><FaCopy /> {t("gd.copy")}</>}
                      </button>
                    </div>
                    <div className="bg-gray-50 rounded-2xl p-4 min-h-14 max-h-48 overflow-y-auto custom-scrollbar font-mono text-sm text-gray-700 break-all border border-gray-100">
                      <ColoredSequence sequence={customResult.rnaTranscript} />
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
