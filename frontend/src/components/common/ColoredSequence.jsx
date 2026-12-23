import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';

export const NUCLEOTIDE_COLORS = {
  A: '#10b981', // Green for Adenine
  T: '#ef4444', // Red for Thymine
  U: '#ef4444', // Red for Uracil
  C: '#3b82f6', // Blue for Cytosine
  G: '#f59e0b', // Orange/Amber for Guanine
  N: '#9ca3af'
};

export const NucleotideLegend = ({ className = "" }) => {
  const { t } = useTranslation();
  return (
  <div className={`flex flex-wrap items-center gap-2.5 text-xs font-bold bg-white/90 border border-gray-200 px-4 py-2 rounded-xl shadow-sm my-3 ${className}`}>
    <span className="text-gray-500 uppercase tracking-wider mr-1">{t("gd.legend")}</span>
    <span className="flex items-center gap-1.5 text-[#10b981] bg-[#10b981]/10 px-2.5 py-1 rounded-md border border-[#10b981]/20">
      <span className="w-2.5 h-2.5 rounded-full bg-[#10b981]"></span> A (Adenine)
    </span>
    <span className="flex items-center gap-1.5 text-[#ef4444] bg-[#ef4444]/10 px-2.5 py-1 rounded-md border border-[#ef4444]/20">
      <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444]"></span> T (Thymine)
    </span>
    <span className="flex items-center gap-1.5 text-[#3b82f6] bg-[#3b82f6]/10 px-2.5 py-1 rounded-md border border-[#3b82f6]/20">
      <span className="w-2.5 h-2.5 rounded-full bg-[#3b82f6]"></span> C (Cytosine)
    </span>
    <span className="flex items-center gap-1.5 text-[#f59e0b] bg-[#f59e0b]/10 px-2.5 py-1 rounded-md border border-[#f59e0b]/20">
      <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]"></span> G (Guanine)
    </span>
  </div>
  );
};

export default function ColoredSequence({ sequence, maxLen = 10000, className = "" }) {
  const { t } = useTranslation();
  if (!sequence) return null;
  const seqStr = String(sequence);
  const seqToRender = seqStr.slice(0, maxLen);
  const runs = [];
  let currentBase = null;
  let currentStr = '';

  for (let i = 0; i < seqToRender.length; i++) {
    const rawChar = seqToRender[i];
    const upperChar = rawChar.toUpperCase();
    const baseKey = NUCLEOTIDE_COLORS[upperChar] ? upperChar : null;

    if (baseKey === currentBase) {
      currentStr += rawChar;
    } else {
      if (currentStr) {
        runs.push({ base: currentBase, text: currentStr });
      }
      currentBase = baseKey;
      currentStr = rawChar;
    }
  }
  if (currentStr) {
    runs.push({ base: currentBase, text: currentStr });
  }

  return (
    <span className={className}>
      {runs.map((run, idx) => {
        const color = run.base ? NUCLEOTIDE_COLORS[run.base] : null;
        return color ? (
          <span key={idx} style={{ color, fontWeight: 700 }}>
            {run.text}
          </span>
        ) : (
          <span key={idx} className="text-gray-500">{run.text}</span>
        );
      })}
      {seqStr.length > maxLen && (
        <span className="text-gray-500 font-normal italic block mt-2">
          {t("gd.hidden", { total: seqStr.length - maxLen })}
        </span>
      )}
    </span>
  );
}

export function ColoredSequenceInput({
  value = '',
  onChange,
  placeholder = '',
  className = '',
  rows = 6,
  minHeight = '180px'
}) {
  const backdropRef = useRef(null);

  const handleScroll = (e) => {
    if (backdropRef.current) {
      backdropRef.current.scrollTop = e.target.scrollTop;
      backdropRef.current.scrollLeft = e.target.scrollLeft;
    }
  };

  return (
    <div className={`relative w-full rounded-2xl border border-gray-200 bg-gray-50 overflow-hidden focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-all ${className}`}>
      {/* Colored Backdrop */}
      <div
        ref={backdropRef}
        className="absolute inset-0 p-4 font-mono text-sm leading-relaxed tracking-wider break-all whitespace-pre-wrap overflow-y-auto pointer-events-none select-none"
        style={{ minHeight }}
        aria-hidden="true"
      >
        {value ? (
          <ColoredSequence sequence={value} maxLen={10000} />
        ) : (
          <span className="text-gray-500 font-sans">{placeholder}</span>
        )}
      </div>

      {/* Transparent Overlay Textarea */}
      <textarea
        value={value}
        onChange={onChange}
        onScroll={handleScroll}
        placeholder=""
        rows={rows}
        className="relative z-10 w-full p-4 font-mono text-sm leading-relaxed tracking-wider break-all whitespace-pre-wrap bg-transparent caret-gray-900 focus:outline-none resize-y custom-scrollbar uppercase"
        style={{ minHeight, color: 'transparent', caretColor: '#111827' }}
      />
    </div>
  );
}
