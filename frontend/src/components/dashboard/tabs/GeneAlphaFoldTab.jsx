import React from 'react';
import { motion } from 'framer-motion';
import { FaReact, FaExternalLinkAlt, FaDna, FaCube, FaBrain } from 'react-icons/fa';

export default function GeneAlphaFoldTab({ gene }) {
  const geneId = gene.name || gene.symbol || gene.uid;

  return (
    <motion.div 
      key="experimental" 
      initial={{ opacity: 0, y: 12 }} 
      animate={{ opacity: 1, y: 0 }} 
      exit={{ opacity: 0, y: -12 }} 
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="w-full"
    >
      <div className="bg-white/95 backdrop-blur-xl border border-gray-100 rounded-3xl p-6 md:p-8 shadow-sm mb-6">
        <h2 className="text-2xl md:text-3xl font-extrabold text-gray-900 flex items-center gap-3 mb-6">
          <FaReact className="text-primary" /> Dự đoán cấu trúc không gian 3D Protein (AlphaFold AI)
        </h2>
        
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          <div className="lg:col-span-2 bg-gradient-to-br from-green-50 via-green-50/40 to-white rounded-3xl p-6 md:p-8 border border-green-100 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 bg-primary text-white rounded-2xl flex items-center justify-center text-xl shadow-sm">
                  <FaBrain />
                </div>
                <div>
                  <span className="text-xs uppercase font-extrabold tracking-wider text-primary-dark bg-green-100/80 px-2.5 py-0.5 rounded-md">
                    DeepMind AlphaFold 2 / 3
                  </span>
                  <h3 className="font-extrabold text-gray-900 text-xl md:text-2xl mt-1">
                    Mô hình 3D cho {geneId}
                  </h3>
                </div>
              </div>

              <p className="text-gray-700 mb-6 text-base leading-relaxed">
                Mô hình cấu trúc 3 chiều của chuỗi polypeptide được dự đoán với độ chính xác cấp độ nguyên tử bởi hệ thống trí tuệ nhân tạo AlphaFold (Google DeepMind hợp tác cùng EMBL-EBI). Hỗ trợ quan sát vùng cấu trúc thứ cấp (Alpha Helix, Beta Sheet) và vị trí gắn cơ chất.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-green-200/60">
              <a 
                href={`https://alphafold.ebi.ac.uk/search/text/${geneId}`} 
                target="_blank" 
                rel="noopener noreferrer" 
                className="bg-primary hover:bg-primary-dark text-white font-semibold py-3 px-6 rounded-2xl transition-all flex items-center justify-center gap-2.5 shadow-sm text-sm"
              >
                Mở trình tương tác 3D trên AlphaFold DB <FaExternalLinkAlt className="w-3 h-3" />
              </a>

              {gene.ncbi_url && gene.ncbi_url.includes('uniprot') && (
                <a 
                  href={gene.ncbi_url} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="bg-white hover:bg-gray-50 border border-gray-200 text-gray-700 font-semibold py-3 px-5 rounded-2xl transition-all flex items-center justify-center gap-2 text-sm shadow-xs"
                >
                  Xem cấu trúc trên UniProt <FaExternalLinkAlt className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>

          {/* Quick info cards */}
          <div className="space-y-4">
            <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-xs">
              <div className="flex items-center gap-2.5 text-primary font-bold text-sm mb-2">
                <FaCube /> Cấu trúc bậc ba (Tertiary Structure)
              </div>
              <p className="text-xs text-gray-600 leading-relaxed">
                Phản ánh cách chuỗi acid amin cuộn gập trong không gian để tạo nên các trung tâm hoạt động xúc tác đặc thù ở sắn.
              </p>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-xs">
              <div className="flex items-center gap-2.5 text-primary font-bold text-sm mb-2">
                <FaDna /> pLDDT Confidence Score
              </div>
              <p className="text-xs text-gray-600 leading-relaxed">
                Hệ thống AlphaFold cung cấp chỉ số tin cậy pLDDT (0 - 100) cho từng acid amin: xanh dương thẫm ({'>'}90) thể hiện độ chính xác rất cao.
              </p>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
