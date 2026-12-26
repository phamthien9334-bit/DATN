import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { FaSpinner, FaDownload, FaTrash, FaTimes, FaRegStar } from 'react-icons/fa';
import { useToast } from '../../components/common/Toast';

// Saved genes list. Opens as a side drawer and downloads all saved sequences as one FASTA file.
export default function WorkspaceDrawer({ open, onClose, workspace, onSelect, onRemove, onClear }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [bulkDownloading, setBulkDownloading] = useState(false);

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
      toast.error(`${t("gd.fasta_error")}: ${err.message}`);
    } finally {
      setBulkDownloading(false);
    }
  };

  return (
    <>
      {/* Workspace Sidebar Drawer */}
      <AnimatePresence>
        {open && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/30 backdrop-blur-sm z-[60]"
              onClick={() => onClose()}
            />
            <motion.div
              initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-white shadow-2xl z-[60] flex flex-col"
            >
              <div className="p-6 bg-primary text-white flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-black">{t("gene.workspace_title") || "My Workspace"}</h3>
                  <p className="text-white/80 text-sm">{workspace.length} {t("gene.workspace_genes") || "gen đã lưu"}</p>
                </div>
                <button onClick={() => onClose()} className="p-2 hover:bg-white/20 rounded-xl transition-colors">
                  <FaTimes className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-3">
                {workspace.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-center py-20">
                    <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mb-6">
                      <FaRegStar className="text-gray-300 text-3xl" />
                    </div>
                    <h4 className="text-lg font-bold text-gray-500 mb-2">{t("gene.workspace_empty") || "Chưa có gen nào"}</h4>
                    <p className="text-gray-500 text-sm max-w-xs">{t("gene.workspace_empty_desc") || "Nhấn biểu tượng ngôi sao trên kết quả tìm kiếm hoặc trong bảng phân tích để lưu gen vào đây."}</p>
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
                      <div className="flex-1 min-w-0 cursor-pointer" onClick={() => { onSelect(gene); onClose(); }}>
                        <h5 className="font-bold text-gray-800 truncate hover:text-primary transition-colors">{gene.name}</h5>
                        <p className="text-xs text-gray-500">ID: {gene.uid} {gene.chromosome && `• Chr ${gene.chromosome}`}</p>
                        <p className="text-xs text-gray-500 truncate mt-1">{gene.description}</p>
                      </div>
                      <button 
                        onClick={() => onRemove(gene.uid)}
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
                    onClick={onClear}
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

    </>
  );
}
