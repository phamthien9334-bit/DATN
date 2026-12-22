import React from 'react';
import { useTranslation } from 'react-i18next';
import { FaDna, FaFlask } from 'react-icons/fa';
import GeneBlastTab from './GeneBlastTab';
import GenePrimerTab from './GenePrimerTab';

// BLAST and primer design share one tab. A sequence sent from one tool to the
// other is handed over through sessionStorage, as before the tabs were merged.
export default function GeneToolsTab({ tool, setTool, gene, sequence }) {
  const { t } = useTranslation();
  const options = [
    { id: 'blast', label: 'Nucleotide BLAST', icon: <FaDna /> },
    { id: 'primer', label: t('gd.tab_primer'), icon: <FaFlask /> },
  ];

  return (
    <div className="w-full">
      <div role="tablist" aria-label={t('gene.tab_tools')} className="mb-4 inline-flex gap-1 rounded-full border border-gray-200 bg-white p-1 shadow-sm">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={tool === option.id}
            onClick={() => setTool(option.id)}
            className={`flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition-colors ${tool === option.id ? 'bg-primary text-white shadow-sm' : 'text-gray-600 hover:text-primary'}`}
          >
            {option.icon} {option.label}
          </button>
        ))}
      </div>
      {tool === 'blast' ? (
        <GeneBlastTab
          sequence={sequence}
          onSendToPrimer={(seq) => {
            sessionStorage.setItem('genePrimerSeq', seq);
            setTool('primer');
          }}
        />
      ) : (
        <GenePrimerTab sequence={sequence} targetGene={gene} onSendToBlast={() => setTool('blast')} />
      )}
    </div>
  );
}
