import { motion } from 'framer-motion';

export default function AnimatedPage({ children, className = '' }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.992 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.995 }}
      transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
      className={`w-full min-h-screen ${className}`}
    >
      {children}
    </motion.div>
  );
}
