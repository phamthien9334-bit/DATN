import React from 'react';
import { motion } from 'framer-motion';
import BlastTool from '../../tools/BlastTool';

export default function GeneBlastTab({ sequence, onSendToPrimer }) {
  return (
    <motion.div 
      key="blast" 
      initial={{ opacity: 0, y: 12 }} 
      animate={{ opacity: 1, y: 0 }} 
      exit={{ opacity: 0, y: -12 }} 
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="w-full"
    >
      <div className="bg-white border border-gray-100 rounded-3xl p-6 md:p-8 shadow-sm mb-6">
        <BlastTool 
          initialSequence={sequence || ''} 
          onSendToPrimer={onSendToPrimer}
        />
      </div>
    </motion.div>
  );
}
