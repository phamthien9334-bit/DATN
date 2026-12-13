import React from 'react';
import { motion } from 'framer-motion';
import { FaDna } from 'react-icons/fa';

export default function GlobalLoader() {
  return (
    <motion.div
      className="fixed inset-0 z-[9999] bg-white flex flex-col items-center justify-center"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.8, ease: "easeInOut" } }}
    >
      <div className="relative flex flex-col items-center">
        <motion.div
          animate={{ 
            rotate: 360,
          }}
          transition={{ 
            duration: 3, 
            repeat: Infinity, 
            ease: "linear" 
          }}
          className="w-24 h-24 rounded-full border-4 border-gray-100 border-t-primary border-r-primary-light flex items-center justify-center mb-8 shadow-[0_0_40px_rgba(45,212,191,0.2)]"
        >
          <motion.div
            animate={{ scale: [0.8, 1.2, 0.8] }}
            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
          >
            <FaDna className="w-10 h-10 text-primary" />
          </motion.div>
        </motion.div>
        
        <motion.h1 
          className="text-4xl font-black tracking-tight text-gray-800"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.5 }}
        >
          CASSAVA<span className="text-primary">HUB</span>
        </motion.h1>
        
        <motion.p 
          className="mt-3 text-gray-500 font-medium tracking-widest text-sm uppercase"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5, duration: 0.8 }}
        >
          Genomic Intelligence System
        </motion.p>
        
        <motion.div 
          className="mt-12 w-48 h-1 bg-gray-100 rounded-full overflow-hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
        >
          <motion.div 
            className="h-full bg-gradient-to-r from-primary to-primary-light"
            initial={{ width: "0%" }}
            animate={{ width: "100%" }}
            transition={{ duration: 1.5, ease: "easeInOut" }}
          />
        </motion.div>
      </div>
    </motion.div>
  );
}
