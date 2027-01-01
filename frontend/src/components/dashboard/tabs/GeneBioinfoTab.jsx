import React from 'react';
import { motion } from 'framer-motion';
import { FaTools, FaChartBar, FaCut, FaExclamationTriangle } from 'react-icons/fa';
import { useTranslation } from 'react-i18next';
import ColoredSequence from '../../common/ColoredSequence';
import SectionIntro from '../../common/SectionIntro';

export default function GeneBioinfoTab({ analysisData }) {
  const { t } = useTranslation();

  // Codon Usage Calculation
  const calculateCodonUsage = (sequence) => {
    if (!sequence) return [];
    const codons = {};
    for (let i = 0; i < sequence.length - 2; i += 3) {
      const codon = sequence.substring(i, i + 3).toUpperCase();
      if (codon.length === 3 && !codon.includes('N')) {
        codons[codon] = (codons[codon] || 0) + 1;
      }
    }
    return Object.entries(codons).sort((a,b) => b[1] - a[1]);
  };

  // Restriction Enzymes Definition
  const restrictionEnzymes = [
    { name: 'EcoRI', site: 'GAATTC', cut: 'G^AATTC' },
    { name: 'BamHI', site: 'GGATCC', cut: 'G^GATCC' },
    { name: 'HindIII', site: 'AAGCTT', cut: 'A^AGCTT' },
    { name: 'TaqI', site: 'TCGA', cut: 'T^CGA' },
    { name: 'NotI', site: 'GCGGCCGC', cut: 'GC^GGCCGC' },
    { name: 'XhoI', site: 'CTCGAG', cut: 'C^TCGAG' }
  ];

  const findRestrictionSites = (sequence) => {
    if (!sequence) return [];
    const results = [];
    restrictionEnzymes.forEach(enzyme => {
      let regex = new RegExp(`(?=${enzyme.site})`, 'gi');
      let match;
      const positions = [];
      while ((match = regex.exec(sequence)) !== null) {
        positions.push(match.index + 1); // nucleotides are numbered from 1
        regex.lastIndex += 1;
      }
      if (positions.length > 0) {
        results.push({ ...enzyme, count: positions.length, positions });
      }
    });
    return results;
  };

  return (
    <motion.div 
      key="bioinformatics" 
      initial={{ opacity: 0, y: 12 }} 
      animate={{ opacity: 1, y: 0 }} 
      exit={{ opacity: 0, y: -12 }} 
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="w-full"
    >
      <div className="bg-white border border-gray-100 rounded-3xl p-6 md:p-8 shadow-sm mb-6">
        <h2 className="text-2xl md:text-3xl font-extrabold text-gray-900 flex items-center gap-3 mb-6">
          <FaTools className="text-primary" /> {t("gene.tab_bioinfo") || "Công cụ Tin sinh học nâng cao"}
        </h2>

        <SectionIntro name="bioinfo" className="-mt-3 mb-6" />

        {!analysisData ? (
          <div className="bg-amber-50 border border-amber-200 rounded-3xl p-8 md:p-12 text-center flex flex-col items-center justify-center my-4">
            <FaExclamationTriangle className="text-amber-500 text-3xl mb-3" />
            <h3 className="text-lg font-bold text-gray-800 mb-1">{t("gd.bio_noseq")}</h3>
            <p className="text-gray-600 text-sm max-w-md">
              {t("gd.bio_noseq_desc")}
            </p>
          </div>
        ) : analysisData.type !== 'DNA' ? (
          <div className="bg-amber-50 border border-amber-200 rounded-3xl p-8 md:p-12 text-center flex flex-col items-center justify-center my-4">
            <FaExclamationTriangle className="text-amber-500 text-3xl mb-3" />
            <h3 className="text-lg font-bold text-gray-800 mb-1">{t("gd.bio_nuc")}</h3>
            <p className="text-gray-600 text-sm max-w-md">
              {t("gd.bio_nuc_desc")}
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Codon Usage Bias */}
            <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-xs">
              <div className="flex items-center gap-3 mb-4">
                <FaChartBar className="text-primary text-xl" />
                <h3 className="font-bold text-gray-900 text-lg">{t("gd.bio_codon")}</h3>
              </div>
              <p className="text-gray-600 text-sm mb-4 leading-relaxed">
                {t("gd.bio_codon_desc")}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 max-h-[420px] overflow-y-auto custom-scrollbar pr-2">
                {calculateCodonUsage(analysisData.sequence).map(([codon, count]) => (
                  <div key={codon} className="bg-gray-50 rounded-2xl p-3.5 border border-gray-100 hover:border-primary/40 hover:bg-green-50/50 transition-colors flex flex-col items-center justify-center">
                    <span className="text-base font-mono font-bold text-gray-800">
                      <ColoredSequence sequence={codon} />
                    </span>
                    <span className="text-sm font-bold text-primary mt-1">{count}</span>
                    <span className="text-xs text-gray-500 mt-0.5">{t("gd.bio_times")}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Restriction Sites */}
            <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-xs">
              <div className="flex items-center gap-3 mb-4">
                <FaCut className="text-primary text-xl" />
                <h3 className="font-bold text-gray-900 text-lg">{t("gd.bio_cut")}</h3>
              </div>
              <p className="text-gray-600 text-sm mb-4 leading-relaxed">
                {t("gd.bio_cut_desc")}
              </p>
              {(() => {
                const sites = findRestrictionSites(analysisData.sequence);
                if (sites.length === 0) return <p className="text-gray-500 text-sm italic">{t("gd.bio_cut_none")}</p>;
                return (
                  <div className="space-y-3">
                    {sites.map(site => (
                      <div key={site.name} className="flex flex-col md:flex-row md:items-center justify-between bg-gray-50 p-4 rounded-2xl border border-gray-100 hover:border-gray-200 transition-colors">
                        <div className="flex items-center gap-3.5 mb-2 md:mb-0">
                          <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center text-primary font-black text-sm">
                            {site.count}
                          </div>
                          <div>
                            <span className="font-bold text-gray-900 text-base block">{site.name}</span>
                            <span className="text-sm font-mono text-gray-600 font-semibold">
                              {t("gd.bio_site")} <ColoredSequence sequence={site.cut} />
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5 md:max-w-md justify-end">
                          {site.positions.slice(0, 10).map((pos, idx) => (
                            <span key={idx} className="bg-white border border-gray-200 text-gray-700 px-2.5 py-0.5 rounded-lg text-xs font-mono">
                              bp {pos}
                            </span>
                          ))}
                          {site.positions.length > 10 && (
                            <span className="text-gray-500 text-xs self-center px-1">{t("gd.bio_more", { total: site.positions.length - 10 })}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
