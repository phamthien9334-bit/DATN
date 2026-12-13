import React from 'react';
import { motion } from 'framer-motion';
import { 
  FaInfoCircle, FaDna, FaDatabase, FaStar, FaRegStar, 
  FaExternalLinkAlt, FaMapMarkerAlt 
} from 'react-icons/fa';
import { useTranslation } from 'react-i18next';

export default function GeneOverviewTab({ 
  gene, 
  isInWorkspace, 
  onAddToWorkspace, 
  onRemoveFromWorkspace,
  onNavigateTab
}) {
  const { t } = useTranslation();

  return (
    <motion.div 
      key="overview" 
      initial={{ opacity: 0, y: 12 }} 
      animate={{ opacity: 1, y: 0 }} 
      exit={{ opacity: 0, y: -12 }} 
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="w-full"
    >
      <div className="bg-white/95 backdrop-blur-xl border border-gray-100 rounded-3xl p-6 md:p-8 shadow-sm mb-6">
        {/* Gene Hero Header */}
        <div className="flex flex-col lg:flex-row lg:items-start justify-between mb-8 gap-6">
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-3 mb-2.5">
              <h2 className="text-3xl md:text-4xl font-black text-gray-900 tracking-tight">
                {gene.name || gene.symbol || gene.uid}
              </h2>
              <span className="px-3.5 py-1 bg-green-100 text-primary font-bold rounded-full text-xs md:text-sm border border-green-200">
                {t("gene.auth_record") || "Hồ sơ chính thức"}
              </span>
            </div>
            
            <div className="flex flex-wrap items-center gap-4 text-sm font-medium text-gray-500 mb-4">
              <span className="flex items-center gap-1.5 bg-gray-50 px-3 py-1 rounded-lg border border-gray-100">
                <FaInfoCircle className="text-gray-400"/> ID: <strong className="text-gray-800">{gene.uid}</strong>
              </span>
              <span className="flex items-center gap-1.5 bg-gray-50 px-3 py-1 rounded-lg border border-gray-100">
                <FaDna className="text-gray-400"/> Sinh vật: <span className="text-gray-800 italic">{gene.organism ? gene.organism.scientificname : "Manihot esculenta"}</span>
              </span>
              <span className="flex items-center gap-1.5 bg-gray-50 px-3 py-1 rounded-lg border border-gray-100">
                <FaDatabase className="text-gray-400"/> {t("gene.source") || "Nguồn"}: <span className="text-gray-800 font-semibold">{gene.ncbi_url && gene.ncbi_url.includes('uniprot') ? 'UniProt' : 'NCBI'}</span>
              </span>
            </div>
            
            <p className="text-base md:text-lg text-gray-700 font-normal leading-relaxed max-w-4xl">
              {gene.description || "Không có mô tả chi tiết cho bản ghi gen này."}
            </p>
          </div>
          
          <div className="flex items-center gap-3 shrink-0 self-start">
            {onAddToWorkspace && (
              <button 
                onClick={() => isInWorkspace ? onRemoveFromWorkspace?.() : onAddToWorkspace?.(gene)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all shadow-sm border ${
                  isInWorkspace 
                    ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100' 
                    : 'bg-white text-gray-700 border-gray-200 hover:border-amber-300 hover:text-amber-600'
                }`}
              >
                {isInWorkspace ? <><FaStar className="text-amber-500" /> {t("gene.in_workspace") || "Đã lưu"}</> : <><FaRegStar /> {t("gene.add_workspace") || "Lưu vào Workspace"}</>}
              </button>
            )}
            {gene.ncbi_url && (
              <a 
                href={gene.ncbi_url} 
                target="_blank" 
                rel="noopener noreferrer" 
                className="flex items-center gap-2 bg-primary hover:bg-primary-dark text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors shadow-sm"
              >
                {t("gene.view_on") || "Xem trên"} {gene.ncbi_url.includes('uniprot') ? 'UniProt' : 'NCBI'} <FaExternalLinkAlt className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>

        {/* Key Metrics Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-8">
          <div className="bg-gradient-to-br from-gray-50 to-white rounded-2xl p-5 border border-gray-100 shadow-xs">
            <p className="text-xs uppercase font-bold tracking-wider text-gray-500 mb-1">Mã truy cập (Accession ID)</p>
            <p className="text-xl md:text-2xl font-black text-gray-900 break-words font-mono">{gene.uid}</p>
          </div>
          <div className="bg-gradient-to-br from-gray-50 to-white rounded-2xl p-5 border border-gray-100 shadow-xs">
            <p className="text-xs uppercase font-bold tracking-wider text-gray-500 mb-1">{t("gene.lbl_org") || "Loài sắn"}</p>
            <p className="text-xl md:text-2xl font-bold text-gray-900 italic">{gene.organism ? gene.organism.scientificname : "Manihot esculenta"}</p>
          </div>
          <div className="bg-gradient-to-br from-gray-50 to-white rounded-2xl p-5 border border-gray-100 shadow-xs">
            <p className="text-xs uppercase font-bold tracking-wider text-gray-500 mb-1">{t("gene.lbl_chr") || "Nhiễm sắc thể"}</p>
            <p className="text-xl md:text-2xl font-bold text-primary">
              {gene.chromosome ? `Nhiễm sắc thể ${gene.chromosome}` : t("gene.val_updating") || "Đang cập nhật"}
            </p>
          </div>
          <div className="bg-gradient-to-br from-gray-50 to-white rounded-2xl p-5 border border-gray-100 shadow-xs">
            <p className="text-xs uppercase font-bold tracking-wider text-gray-500 mb-1">{t("gene.lbl_type") || "Loại gen"}</p>
            <p className="text-xl md:text-2xl font-bold text-gray-900">{gene.gene_type || "Protein coding"}</p>
          </div>
        </div>

        {gene.locus_tag && (
          <div className="mt-4 bg-gray-50 rounded-2xl p-4 border border-gray-100 flex items-center justify-between">
            <span className="text-sm font-semibold text-gray-600">Locus Tag:</span>
            <span className="text-base font-bold text-gray-900 font-mono">{gene.locus_tag}</span>
          </div>
        )}

        {gene.summary && (
          <div className="mt-6 bg-primary/5 rounded-2xl p-6 border border-primary/20">
            <p className="text-sm font-bold text-primary mb-2 flex items-center gap-2">
              <FaInfoCircle /> {t("gene.lbl_summary") || "Tóm tắt chức năng sinh học"}
            </p>
            <p className="text-gray-800 text-base leading-relaxed text-justify">{gene.summary}</p>
          </div>
        )}

        {/* Quick Shortcut Buttons to Other Tabs */}
        {onNavigateTab && (
          <div className="mt-8 pt-6 border-t border-gray-100">
            <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-4">Các tác vụ phân tích nhanh</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button 
                onClick={() => onNavigateTab('sequence')}
                className="flex items-center gap-3 p-4 bg-green-50/60 hover:bg-green-100/70 border border-green-100 rounded-2xl text-left transition-all group"
              >
                <div className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center shrink-0">
                  <FaDna />
                </div>
                <div>
                  <p className="font-bold text-gray-900 text-sm group-hover:text-primary transition-colors">Xem trình tự FASTA</p>
                  <p className="text-xs text-gray-500">Phân tích chuỗi nucleotide và dịch mã</p>
                </div>
              </button>

              <button 
                onClick={() => onNavigateTab('genome_browser')}
                className="flex items-center gap-3 p-4 bg-green-50/60 hover:bg-green-100/70 border border-green-100 rounded-2xl text-left transition-all group"
              >
                <div className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center shrink-0">
                  <FaMapMarkerAlt />
                </div>
                <div>
                  <p className="font-bold text-gray-900 text-sm group-hover:text-primary-dark transition-colors">Mở Trình duyệt Gen</p>
                  <p className="text-xs text-gray-500">Bản đồ NST và trực quan hóa IGV</p>
                </div>
              </button>

              <button 
                onClick={() => onNavigateTab('blast')}
                className="flex items-center gap-3 p-4 bg-green-50/60 hover:bg-green-100/70 border border-green-100 rounded-2xl text-left transition-all group"
              >
                <div className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center shrink-0">
                  <FaDna />
                </div>
                <div>
                  <p className="font-bold text-gray-900 text-sm group-hover:text-primary-dark transition-colors">Nucleotide BLAST</p>
                  <p className="text-xs text-gray-500">Đối sánh đồng vị trí trên hệ gen sắn</p>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* External Databases */}
        <div className="mt-8 pt-6 border-t border-gray-100">
          <h3 className="text-base font-bold text-gray-800 mb-3 flex items-center gap-2">
            <FaDatabase className="text-primary" /> {t("gene.db_links") || "Cơ sở dữ liệu ngoài liên kết"}
          </h3>
          <div className="flex flex-wrap gap-3">
            {gene.ncbi_url && (
              <a 
                href={gene.ncbi_url} 
                target="_blank" 
                rel="noopener noreferrer"
                className="flex items-center gap-2 bg-white border border-gray-200 text-gray-700 px-4 py-2.5 rounded-xl text-sm font-semibold hover:border-primary hover:text-primary hover:shadow-xs transition-all"
              >
                {gene.ncbi_url.includes('uniprot') ? t("gene.db_protein") || "UniProtKB" : t("gene.db_genome") || "NCBI Gene"} <FaExternalLinkAlt className="w-3 h-3" />
              </a>
            )}
            <a 
              href={`https://plants.ensembl.org/Manihot_esculenta/Gene/Summary?g=${gene.name}`} 
              target="_blank" 
              rel="noopener noreferrer"
              className="flex items-center gap-2 bg-white border border-gray-200 text-gray-700 px-4 py-2.5 rounded-xl text-sm font-semibold hover:border-primary hover:text-primary hover:shadow-xs transition-all"
            >
              {t("gene.db_plant") || "Ensembl Plants"} <FaExternalLinkAlt className="w-3 h-3" />
            </a>
            <a 
              href={`https://phytozome-next.jgi.doe.gov/report/gene/Mesculenta_v6_1/${gene.name}`} 
              target="_blank" 
              rel="noopener noreferrer"
              className="flex items-center gap-2 bg-white border border-gray-200 text-gray-700 px-4 py-2.5 rounded-xl text-sm font-semibold hover:border-primary hover:text-primary hover:shadow-xs transition-all"
            >
              Phytozome (JGI) <FaExternalLinkAlt className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
