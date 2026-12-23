import { motion } from 'framer-motion';
import PrimerTool from '../../tools/PrimerTool';

export default function GenePrimerTab({ sequence, gene, targetGene, onSendToBlast }) {
  const resolvedGene = targetGene || gene || null;
  const savedPrimerSeq = typeof window !== 'undefined' ? sessionStorage.getItem('genePrimerSeq') : null;
  const initialSeq = savedPrimerSeq || sequence || '';

  return (
    <motion.div 
      key="primer" 
      initial={{ opacity: 0, y: 12 }} 
      animate={{ opacity: 1, y: 0 }} 
      exit={{ opacity: 0, y: -12 }} 
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="w-full"
    >
      <div className="bg-white border border-gray-100 rounded-3xl p-6 md:p-8 shadow-sm mb-6">
        <PrimerTool 
          initialSequence={initialSeq} 
          targetGene={resolvedGene}
          onSendToBlast={onSendToBlast}
        />
      </div>
    </motion.div>
  );
}
