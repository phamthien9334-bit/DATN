import React from 'react';
import { motion } from 'framer-motion';
import { 
  FaDna, FaDownload, FaMicroscope, FaCheck, FaCopy, 
  FaBookOpen, FaChartBar, FaSpinner, FaInfoCircle, 
  FaExclamationTriangle 
} from 'react-icons/fa';
import { useTranslation } from 'react-i18next';
import ColoredSequence, { NucleotideLegend } from '../../common/ColoredSequence';
import SectionIntro from '../../common/SectionIntro';

export default function GeneSequenceTab({
  gene,
  analysisData,
  analysisLoading,
  analysisError,
  domainsData,
  domainsLoading,
  domainsError,
  wrapFasta,
  setWrapFasta,
  copied,
  setCopied
}) {
  const { t } = useTranslation();

  return (
    <motion.div 
      key="sequence" 
      initial={{ opacity: 0, y: 12 }} 
      animate={{ opacity: 1, y: 0 }} 
      exit={{ opacity: 0, y: -12 }} 
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="w-full"
    >
      <div className="bg-white border border-gray-100 rounded-3xl p-6 md:p-8 shadow-sm mb-6">
        {/* Header and Download Button */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-8 gap-4">
          <h2 className="text-2xl md:text-3xl font-extrabold text-gray-900 flex items-center gap-3">
            <FaDna className="text-primary" /> {t("gene.seq_advanced.title") || "Phân tích trình tự nâng cao"}
          </h2>
          {analysisData && (
            <div className="flex items-center gap-3">
              <button 
                onClick={() => {
                  const content = analysisData.header + '\n' + analysisData.sequence;
                  const blob = new Blob([content], { type: 'text/plain' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${gene.name || gene.uid}_sequence.fasta`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="flex items-center gap-2 bg-white border border-gray-200 text-gray-700 px-4 py-2 rounded-xl text-sm font-semibold hover:bg-gray-50 transition-colors shadow-sm"
              >
                <FaDownload /> {t("gene.download_fasta") || "Tải FASTA"}
              </button>
              <span className="px-3.5 py-1.5 rounded-xl text-sm font-semibold border bg-primary/10 text-primary border-primary/20">
                {analysisData.type === 'DNA' ? (
                  <span className="flex items-center gap-1.5"><FaDna /> DNA / RNA</span>
                ) : (
                  <span className="flex items-center gap-1.5"><FaMicroscope /> Protein</span>
                )}
              </span>
            </div>
          )}
        </div>

        <SectionIntro name="sequence" className="-mt-4 mb-6" />

        {/* Loading State */}
        {analysisLoading && (
          <div className="flex flex-col items-center justify-center py-20 text-gray-500">
            <div className="relative flex justify-center items-center mb-6">
              <div className="w-16 h-16 border-4 border-gray-100 border-t-primary rounded-full animate-spin"></div>
              <FaDna className="absolute text-primary w-5 h-5 animate-pulse" />
            </div>
            <p className="text-lg font-medium text-gray-800 mb-1">{t("gene.loading_ncbi") || "Đang lấy dữ liệu từ NCBI / UniProt..."}</p>
            <p className="text-sm text-gray-500">{t("gene.loading_bio") || "Đang tính toán các chỉ số sinh học phân tử..."}</p>
          </div>
        )}

        {/* Error State */}
        {analysisError && (
          <div className="bg-red-50 border border-red-200 rounded-3xl p-8 md:p-12 text-center flex flex-col items-center justify-center my-6">
            <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center text-red-500 text-2xl mb-4 shadow-sm border border-red-100">
              <FaExclamationTriangle />
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">
              {analysisError !== 'not_found'
                ? t("gd.offline") 
                : (t("gene.no_sequence_title") || "Dữ liệu trình tự chưa có sẵn")}
            </h3>
            <p className="text-gray-600 max-w-lg text-sm leading-relaxed">
              {analysisError !== 'not_found'
                ? t("gd.offline_desc")
                : (t("gene.no_sequence_desc") || "Hệ thống đang đồng bộ dữ liệu trình tự từ NCBI cho locus này.")}
            </p>
          </div>
        )}

        {/* Loaded Data */}
        {analysisData && (
          <div className="space-y-8">
            {/* Top Row: Metrics and Composition */}
            <div className="flex flex-col xl:flex-row gap-6">
              {/* Left Column: Length & GC Content / pI */}
              <div className="w-full xl:w-1/3 flex flex-col gap-6">
                <div className="bg-gray-50 rounded-3xl p-6 border border-gray-100 shadow-xs flex flex-col justify-between h-48 relative overflow-hidden">
                  <div className="flex justify-between items-start">
                    <h3 className="font-bold text-gray-900 text-lg">{t("gene.seq_length") || t("gd.length")}</h3>
                    <FaDna className="text-primary/70 opacity-40 text-xl" />
                  </div>
                  <div>
                    <p className="text-3xl md:text-4xl font-extrabold text-gray-900">
                      {analysisData.length?.toLocaleString() || 0} 
                      <span className="text-lg text-gray-500 font-semibold ml-1.5">{analysisData.type === 'DNA' ? 'bp' : 'aa'}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 text-primary font-semibold text-sm bg-primary/10 px-3 py-1 rounded-full w-max">
                    <FaCheck className="text-primary w-3 h-3" /> {t("gene.seq_high_conf") || "Độ tin cậy cao"}
                  </div>
                </div>

                {analysisData.type === 'DNA' ? (
                  <div className="bg-gray-50 rounded-3xl p-6 border border-gray-100 shadow-xs flex flex-col justify-center items-center h-56 relative">
                    <h3 className="font-bold text-gray-900 text-base md:text-lg absolute top-6 left-6">{t("gd.gc_content")}</h3>
                    <div className="relative w-28 h-28 mt-4">
                      <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                        <circle cx="50" cy="50" r="40" fill="transparent" stroke="#f3f4f6" strokeWidth="8" />
                        <circle 
                          cx="50" cy="50" r="40" fill="transparent" stroke="currentColor" strokeWidth="8" 
                          strokeDasharray="251.2" 
                          strokeDashoffset={251.2 - (251.2 * (analysisData.gc_content || 0)) / 100} 
                          strokeLinecap="round" 
                          className="text-primary transition-all duration-1000 ease-out" 
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-2xl font-extrabold text-gray-900">{analysisData.gc_content}%</span>
                        <span className="text-xs font-semibold text-gray-500 mt-0.5">{t("gd.gc_ratio")}</span>
                      </div>
                    </div>
                  </div>
                ) : (() => {
                  const pStats = analysisData.translated_protein_stats || analysisData;
                  return (
                    <div className="bg-gray-50 rounded-3xl p-6 border border-gray-100 shadow-xs flex flex-col justify-center items-center h-56 relative">
                      <h3 className="font-bold text-gray-900 text-base md:text-lg absolute top-6 left-6">{t("gene.seq_pi") || "Điểm đẳng điện (pI)"}</h3>
                      <div className="relative w-28 h-28 mt-4">
                        <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                          <circle cx="50" cy="50" r="40" fill="transparent" stroke="#f3f4f6" strokeWidth="8" />
                          <circle 
                            cx="50" cy="50" r="40" fill="transparent" stroke="currentColor" strokeWidth="8" 
                            strokeDasharray="251.2" 
                            strokeDashoffset={251.2 - (251.2 * ((pStats.isoelectric_point || 0) / 14))} 
                            strokeLinecap="round" 
                            className="text-primary transition-all duration-1000 ease-out" 
                          />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                          <span className="text-2xl font-extrabold text-gray-900">{pStats.isoelectric_point || 0}</span>
                          <span className="text-xs font-semibold text-gray-500 mt-0.5">{t("gd.ph")}</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
                <SectionIntro name={analysisData.type === 'DNA' ? 'gc' : 'pi'} className="" />
              </div>

              {/* Right Column: Composition */}
              <div className="w-full xl:w-2/3 bg-white rounded-3xl p-6 md:p-8 border border-gray-100 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-center mb-6">
                    <h3 className="font-bold text-gray-900 text-lg">
                      {analysisData.type === 'DNA' ? t("gd.comp_nuc") : t("gd.comp_aa")}
                    </h3>
                    <FaChartBar className="text-gray-500 text-xl" />
                  </div>
                  <SectionIntro name="composition" />
                  
                  <div className="space-y-4 mb-6">
                    {analysisData.counts && Object.entries(analysisData.counts).sort((a,b) => b[1]-a[1]).map(([base, count]) => {
                      const total = analysisData.length || 1;
                      const pct = ((count / total) * 100).toFixed(1);
                      const names = {
                        A: 'Adenin (A)', T: 'Thymin (T)', G: 'Guanin (G)', C: 'Cytosin (C)',
                        U: 'Uracil (U)', N: t("gd.base_n")
                      };
                      const colors = { 
                        A: '#10b981', T: '#ef4444', U: '#ef4444', C: '#3b82f6', G: '#f59e0b'
                      };
                      const barColor = analysisData.type === 'DNA' ? (colors[base] || '#8b5cf6') : '#10b981';
                      const label = analysisData.type === 'DNA' ? (names[base] || base) : base;

                      return (
                        <div key={base} className="group">
                          <div className="flex justify-between text-sm font-semibold mb-1.5">
                            <span className="text-gray-800">{label}</span>
                            <span className="text-gray-600 font-mono">{pct}% ({count} {analysisData.type === 'DNA' ? 'bp' : 'aa'})</span>
                          </div>
                          <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                            <div className="h-full rounded-full transition-all duration-1000 ease-out" style={{ width: `${pct}%`, backgroundColor: barColor }}></div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Bottom Stats Grid */}
                <div className="grid grid-cols-3 gap-4 pt-4 border-t border-gray-100">
                  <div className="bg-gray-50 rounded-2xl p-4 text-center">
                    <p className="text-xs font-semibold text-gray-600 mb-1">{t("gd.length")}</p>
                    <p className="text-xl font-bold text-gray-900 font-mono">{analysisData.length}</p>
                  </div>
                  {analysisData.type === 'DNA' ? (
                    <>
                      <div className="bg-gray-50 rounded-2xl p-4 text-center">
                        <p className="text-xs font-semibold text-gray-600 mb-1">{t("gd.gc_content")}</p>
                        <p className="text-xl font-bold text-gray-900 font-mono">{analysisData.gc_content}%</p>
                      </div>
                      <div className="bg-gray-50 rounded-2xl p-4 text-center">
                        <p className="text-xs font-semibold text-gray-600 mb-1">{t("gd.tm")}</p>
                        <p className="text-xl font-bold text-gray-900 font-mono">{analysisData.melting_temp}°C</p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="bg-gray-50 rounded-2xl p-4 text-center">
                        <p className="text-xs font-semibold text-gray-600 mb-1">{t("gd.instability")}</p>
                        <p className="text-xl font-bold text-gray-900 font-mono">{(analysisData.translated_protein_stats || analysisData)?.instability_index || 0}</p>
                      </div>
                      <div className="bg-gray-50 rounded-2xl p-4 text-center">
                        <p className="text-xs font-semibold text-gray-600 mb-1">{t("gd.mw")}</p>
                        <p className="text-xl font-bold text-gray-900 font-mono">{((analysisData.molecular_weight || 0)/1000).toFixed(1)} kDa</p>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* FASTA Sequence Viewer */}
            <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="flex flex-col md:flex-row md:items-center justify-between p-6 border-b border-gray-100 bg-gray-50/50 gap-4">
                <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                  <FaBookOpen className="text-primary" /> {t("gd.fasta")}
                </h3>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer group">
                    <div className="relative">
                      <input type="checkbox" className="sr-only" checked={wrapFasta} onChange={() => setWrapFasta?.(!wrapFasta)} />
                      <div className={`block w-10 h-6 rounded-full transition-colors ${wrapFasta ? 'bg-primary' : 'bg-gray-200'}`}></div>
                      <div className={`absolute left-1 top-1 bg-white w-4 h-4 rounded-full transition-transform ${wrapFasta ? 'transform translate-x-4' : ''}`}></div>
                    </div>
                    <span className="text-sm font-semibold text-gray-700">{t("gene.seq_wrap") || "Xuống dòng"}</span>
                  </label>
                  <button 
                    onClick={() => {
                      navigator.clipboard.writeText(analysisData.header + '\n' + analysisData.sequence);
                      setCopied?.(true);
                      setTimeout(() => setCopied?.(false), 2000);
                    }}
                    className={`flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold transition-all ${
                      copied ? 'bg-primary-light text-white shadow-md' : 'bg-primary hover:bg-primary-dark text-white shadow-sm'
                    }`}
                  >
                    {copied ? <><FaCheck /> {t("gd.copied")}</> : <><FaCopy /> {t("gd.copy")}</>}
                  </button>
                </div>
              </div>
              
              <div className="p-6">
                <SectionIntro name="fasta" />
                <NucleotideLegend />
                <div className="bg-gray-50 rounded-2xl p-5 border border-gray-100 mt-3">
                  <div className={`custom-scrollbar font-mono text-sm text-gray-700 leading-relaxed tracking-wider select-all ${wrapFasta ? 'break-all whitespace-pre-wrap' : 'whitespace-pre overflow-x-auto pb-4'}`}>
                    <span className="text-gray-500 block mb-2 select-all font-semibold">{analysisData.header}</span>
                    <ColoredSequence sequence={analysisData.sequence} />
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 bg-gray-50/50 border-t border-gray-100 flex justify-between items-center text-sm font-semibold text-gray-600">
                <span>{t("gd.length")}: <strong className="text-gray-900">{analysisData.length} bp</strong></span>
                <span className="flex items-center gap-1.5 text-primary"><FaCheck className="w-3.5 h-3.5"/> {t("gd.seq_loaded")}</span>
              </div>
            </div>

            {/* Protein Translation (DNA only) */}
            {analysisData.type === 'DNA' && analysisData.protein && (
              <div>
                <h3 className="font-bold text-gray-800 text-xl mb-3 flex items-center gap-2">
                  <FaMicroscope className="text-primary" /> {t("gene.seq_advanced.translation") || "Dịch mã (Protein Sequence)"}
                </h3>
                <SectionIntro name="translation" className="mb-3" />
                <div className="bg-primary/5 rounded-3xl p-6 border border-primary/20 overflow-hidden shadow-inner">
                  <div className="max-h-48 overflow-y-auto custom-scrollbar pr-4">
                    <p className="text-primary font-mono text-sm md:text-base break-all tracking-wider leading-relaxed select-all">
                      {analysisData.protein}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Functional Domains */}
            <div className="flex flex-col lg:flex-row gap-6">
              <div className="w-full lg:w-1/2 bg-white rounded-3xl p-6 md:p-8 border border-gray-100 shadow-sm flex flex-col">
                <h3 className="font-bold text-gray-800 text-lg mb-4 shrink-0">{t("gene.seq_domains") || "Miền chức năng protein"}</h3>
                <SectionIntro name="domains" className="mb-4 shrink-0" />
                {domainsLoading ? (
                  <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 border-dashed text-center flex flex-col items-center justify-center flex-1">
                    <FaSpinner className="animate-spin text-3xl text-primary/50 mb-3" />
                    <p className="text-gray-600 font-medium">{t("gd.dom_loading")}</p>
                  </div>
                ) : domainsError ? (
                  <div className="bg-red-50 rounded-2xl p-5 border border-red-100 flex flex-col items-center justify-center flex-1 text-center">
                    <FaExclamationTriangle className="text-red-400 text-2xl mb-2" />
                    <p className="text-red-700 font-semibold mb-1">{t("gd.dom_error")}</p>
                  </div>
                ) : domainsData && domainsData.length > 0 ? (
                  <div className="flex-1 overflow-y-auto max-h-[300px] pr-2 space-y-3 custom-scrollbar">
                    {domainsData.map((dom, idx) => (
                      <div key={idx} className="bg-gray-50 rounded-2xl p-4 border border-gray-100 hover:border-primary/30 transition-colors shadow-xs group">
                        <div className="flex justify-between items-start mb-1.5">
                          <div className="font-bold text-gray-800 text-base group-hover:text-primary transition-colors">{dom.name}</div>
                          <div className="text-xs font-semibold bg-primary/10 text-primary px-2.5 py-1 rounded-md shrink-0 ml-3">
                            {dom.start} - {dom.end}
                          </div>
                        </div>
                        <p className="text-sm text-gray-600 leading-relaxed">{dom.description}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 border-dashed text-center flex-1 flex items-center justify-center">
                    <p className="text-gray-500 font-medium">{t("gene.seq_no_domains") || "Chưa ghi nhận miền chức năng cụ thể trên cơ sở dữ liệu."}</p>
                  </div>
                )}
              </div>

              {/* Metadata Context */}
              <div className="w-full lg:w-1/2 bg-white rounded-3xl p-6 md:p-8 border border-gray-100 shadow-sm">
                <h3 className="font-bold text-gray-800 text-lg mb-4">{t("gene.seq_meta") || "Thông tin nguồn giải trình tự"}</h3>
                <SectionIntro name="metadata" />
                <div className="bg-primary/5 border border-primary/20 rounded-2xl p-4 flex gap-3 mb-6">
                  <FaInfoCircle className="text-primary text-xl shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-primary mb-1">{t("gene.seq_provider") || "Đơn vị cung cấp"}</p>
                    <p className="text-gray-800 font-medium text-sm leading-relaxed">{gene.description}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100">
                    <p className="text-xs font-semibold text-gray-600 mb-1">{t("gene.seq_accession") || "Mã truy cập"}</p>
                    <p className="text-sm font-bold text-gray-900 break-words font-mono">{gene.uid}</p>
                  </div>
                  <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100">
                    <p className="text-xs font-semibold text-gray-600 mb-1">{t("gene.seq_database") || "Cơ sở dữ liệu"}</p>
                    <p className="text-sm font-bold text-gray-900">{gene.ncbi_url && gene.ncbi_url.includes('uniprot') ? 'UniProtKB' : 'NCBI'}</p>
                  </div>
                  <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100">
                    <p className="text-xs font-semibold text-gray-600 mb-1">{t("gene.seq_organism") || "Sinh vật"}</p>
                    <p className="text-sm font-bold text-gray-900 italic">{gene.organism?.scientificname || "Manihot esculenta"}</p>
                  </div>
                  <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100">
                    <p className="text-xs font-semibold text-gray-600 mb-1">{t("gene.seq_assembly") || "Hệ gen lắp ráp"}</p>
                    <p className="text-sm font-bold text-gray-900">{gene.chromosome ? `Chr ${gene.chromosome} (v8)` : "Cassava AM560-2"}</p>
                  </div>
                </div>
              </div>
            </div>

          </div>
        )}
      </div>
    </motion.div>
  );
}
