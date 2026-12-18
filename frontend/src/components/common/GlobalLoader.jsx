import React from 'react';
import { motion } from 'framer-motion';
import logoStacked from '../../assets/brand/logo-stacked.svg';

export default function GlobalLoader() {
  return (
    <motion.div
      className="fixed inset-0 z-[9999] bg-white flex flex-col items-center justify-center"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.3, ease: "easeInOut" } }}
    >
      <div className="relative flex flex-col items-center">
        <motion.img
          src={logoStacked}
          alt="Cassava Hub"
          className="w-72 h-auto"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        />

        <motion.div 
          className="mt-12 w-48 h-1 bg-gray-100 rounded-full overflow-hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.1 }}
        >
          <motion.div 
            className="h-full bg-gradient-to-r from-primary to-primary-light"
            initial={{ width: "0%" }}
            animate={{ width: "100%" }}
            transition={{ duration: 0.6, ease: "easeInOut" }}
          />
        </motion.div>
      </div>
    </motion.div>
  );
}
