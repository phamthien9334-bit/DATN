import React, { lazy, Suspense } from 'react';
import { motion } from 'framer-motion';
import { FaMapMarkerAlt, FaDna, FaSpinner } from 'react-icons/fa';
import { useTranslation } from 'react-i18next';
import SectionIntro from '../../common/SectionIntro';

const IgvBrowser = lazy(() => import('../IgvBrowser'));

export default function GeneBrowserTab({ gene, analysisData, analysisLoading }) {
  const { t } = useTranslation();

  const hasGenomicInfo = (gene.genomicinfo && gene.genomicinfo.length > 0) || (analysisData && analysisData.accession);
  const info = (gene.genomicinfo && gene.genomicinfo.length > 0) ? gene.genomicinfo[0] : null;
  const chrAcc = info ? (info.chraccver || 'Unknown') : (analysisData?.accession || 'Chr Unknown');
  const chrLoc = info && info.chrloc ? info.chrloc : (gene.chromosome || '?');
  const chrStart = info ? (info.chrstart || 0) : (analysisData?.chr_start || 0);
  const chrStop = info ? (info.chrstop || 0) : (analysisData?.chr_stop || 0);
  const start = Math.min(chrStart, chrStop);
  const stop = Math.max(chrStart, chrStop);
  const geneLength = stop - start + 1;
  const chrLength = analysisData?.chromosome_length || null;
  const posPercent = chrLength ? ((start / chrLength) * 100).toFixed(2) : 0;
  const widthPercent = chrLength ? Math.max(((geneLength / chrLength) * 100), 0.5).toFixed(2) : 0;
  const strand = (analysisData?.strand ? analysisData.strand === '-' : chrStart > chrStop) ? 'Minus (-)' : 'Plus (+)';

  return (
    <motion.div 
      key="genome_browser" 
      initial={{ opacity: 0, y: 12 }} 
      animate={{ opacity: 1, y: 0 }} 
      exit={{ opacity: 0, y: -12 }} 
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="w-full"
    >
      <div className="bg-white border border-gray-100 rounded-3xl p-6 md:p-8 shadow-sm mb-6">
        <h2 className="text-2xl md:text-3xl font-extrabold text-gray-900 flex items-center gap-3 mb-3">
          <FaMapMarkerAlt className="text-primary" /> {t("gene.genome_title") || "Trình duyệt Gen & Bản đồ Nhiễm sắc thể"}
        </h2>
        <SectionIntro name="browser" className="mb-8" />

        {analysisLoading ? (
          <div className="flex flex-col items-center justify-center py-20 text-gray-500">
            <FaSpinner className="animate-spin text-3xl text-primary mb-3" />
            <p className="text-base text-gray-600 font-medium">{t("gd.gb_loading")}</p>
          </div>
        ) : hasGenomicInfo && analysisData?.sequence ? (
          <div className="space-y-6">
            {/* Chromosome Bar Location Card */}
            <div className="bg-gray-50 rounded-3xl p-6 md:p-8 border border-primary/10">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                  <FaDna className="text-primary text-lg" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-lg">{gene.name || gene.uid}</h3>
                  <p className="text-sm text-gray-600">{t("gene.genome_location") || "Tọa độ vị trí trên nhiễm sắc thể loài sắn"}</p>
                </div>
              </div>

              {/* Chromosome Visual Scale, only when the real length is known */}
              {chrLength && (
              <div className="mb-6">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-bold text-gray-800">{t("gd.chr", { chr: chrLoc })}</span>
                  <span className="text-xs font-semibold text-gray-500 font-mono">{chrAcc}</span>
                </div>
                <div className="relative w-full h-8 bg-gray-100 rounded-full overflow-hidden border border-gray-200 shadow-inner">
                  <div className="absolute inset-0 flex">
                    {[...Array(20)].map((_, i) => (
                      <div key={i} className={`flex-1 ${i % 3 === 0 ? 'bg-gray-200/50' : i % 3 === 1 ? 'bg-gray-150/30' : ''}`} />
                    ))}
                  </div>
                  <motion.div 
                    initial={{ scaleX: 0, opacity: 0 }}
                    animate={{ scaleX: 1, opacity: 1 }}
                    transition={{ delay: 0.2, duration: 0.7, ease: 'easeOut' }}
                    className="absolute top-0 bottom-0 bg-primary rounded-full shadow-md shadow-primary/30 min-w-[10px]"
                    style={{ left: `${posPercent}%`, width: `${widthPercent}%` }}
                  >
                    <div className="absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap">
                      <div className="bg-gray-900 text-white text-xs font-semibold px-2.5 py-0.5 rounded-md shadow-md">
                        {gene.name || gene.uid}
                        <div className="absolute top-full left-1/2 -translate-x-1/2 w-2 h-2 bg-gray-900 rotate-45 -mt-1"></div>
                      </div>
                    </div>
                  </motion.div>
                </div>
                <div className="flex justify-between mt-2">
                  <span className="text-xs text-gray-500 font-mono">0 bp</span>
                  <span className="text-xs text-gray-500 font-mono">{chrLength.toLocaleString()} bp</span>
                </div>
              </div>
              )}

              {/* Detailed coordinates */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-xs">
                  <p className="text-xs font-semibold text-gray-500 mb-1">{t("gene.genome_chr") || "Nhiễm sắc thể"}</p>
                  <p className="text-base md:text-lg font-bold text-gray-900">{t("gd.chr_short", { chr: chrLoc })}</p>
                </div>
                <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-xs">
                  <p className="text-xs font-semibold text-gray-500 mb-1">{t("gene.genome_start") || "Vị trí bắt đầu"}</p>
                  <p className="text-base md:text-lg font-bold text-gray-900 font-mono">{start.toLocaleString()} bp</p>
                </div>
                <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-xs">
                  <p className="text-xs font-semibold text-gray-500 mb-1">{t("gene.genome_end") || "Vị trí kết thúc"}</p>
                  <p className="text-base md:text-lg font-bold text-gray-900 font-mono">{stop.toLocaleString()} bp</p>
                </div>
                <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-xs">
                  <p className="text-xs font-semibold text-gray-500 mb-1">{t("gene.genome_length") || "Kích thước gen"}</p>
                  <p className="text-base md:text-lg font-bold text-gray-900 font-mono">{geneLength.toLocaleString()} bp</p>
                </div>
                <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-xs">
                  <p className="text-xs font-semibold text-gray-500 mb-1">{t("gene.genome_strand") || "Mạch"}</p>
                  <p className="text-base md:text-lg font-bold text-gray-900">{strand}</p>
                </div>
                <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-xs">
                  <p className="text-xs font-semibold text-gray-500 mb-1">{t("gene.genome_accession") || "Mã NST"}</p>
                  <p className="text-base md:text-lg font-bold text-primary break-all font-mono">{chrAcc}</p>
                </div>
                <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-xs col-span-2">
                  <p className="text-xs font-semibold text-gray-500 mb-1">{t("gene.genome_region") || "Tọa độ vùng gen chuẩn"}</p>
                  <p className="text-sm font-semibold text-gray-800 font-mono">{chrAcc}:{start.toLocaleString()}..{stop.toLocaleString()}</p>
                </div>
              </div>

              <hr className="border-gray-200 my-6" />
              
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 bg-primary-light/10 rounded-lg flex items-center justify-center">
                  <FaMapMarkerAlt className="text-primary" />
                </div>
                <h4 className="font-bold text-gray-900 text-base">{t("gd.gb_igv")}</h4>
              </div>
              
              <Suspense fallback={
                <div className="bg-gray-50 rounded-2xl p-8 border border-gray-100 flex flex-col items-center justify-center text-center my-4">
                  <FaSpinner className="animate-spin text-3xl text-primary mb-3" />
                  <p className="font-bold text-gray-700">{t("gd.gb_igv_loading")}</p>
                </div>
              }>
                <IgvBrowser 
                  sequence={analysisData.sequence} 
                  header={analysisData.header} 
                />
              </Suspense>
            </div>
          </div>
        ) : (
          <div className="bg-gray-50 border border-gray-200 border-dashed rounded-3xl p-12 flex flex-col items-center justify-center text-center min-h-[300px]">
            <div className="w-16 h-16 bg-white border border-gray-100 rounded-full flex items-center justify-center text-gray-500 text-2xl mb-4 shadow-sm">
              <FaMapMarkerAlt />
            </div>
            <h3 className="text-xl font-bold text-gray-800 mb-2">{t("gene.genome_no_data_title") || "Chưa có dữ liệu vị trí"}</h3>
            <p className="text-gray-600 max-w-md text-base leading-relaxed">
              {t("gene.genome_no_data_desc") || "Gen này chưa có thông tin vị trí cụ thể trên nhiễm sắc thể (genomicinfo) từ NCBI."}
            </p>
          </div>
        )}
      </div>
    </motion.div>
  );
}
