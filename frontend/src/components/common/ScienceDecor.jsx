import { LuFlaskConical } from "react-icons/lu";

// Decorations shared by the AI assistant banner and the home-page AI section.

// Three linked atoms.
export function Molecule({ className }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.6" className={className} aria-hidden="true">
      <path d="M16 16 L6 8 M16 16 L27 11 M16 16 L12 27" />
      <circle cx="16" cy="16" r="3" fill="currentColor" />
      <circle cx="6" cy="8" r="2.2" fill="currentColor" />
      <circle cx="27" cy="11" r="2.2" fill="currentColor" />
      <circle cx="12" cy="27" r="2.2" fill="currentColor" />
    </svg>
  );
}

// Faint double helix.
export function Helix({ className }) {
  const rungs = Array.from({ length: 11 }, (_, i) => i * 22 + 12);
  return (
    <svg viewBox="0 0 120 260" fill="none" stroke="currentColor" className={className} aria-hidden="true">
      <path d="M20 0 C 100 40, 100 90, 20 130 S -60 220, 20 260" strokeWidth="3" transform="translate(20 0)" />
      <path d="M100 0 C 20 40, 20 90, 100 130 S 180 220, 100 260" strokeWidth="3" transform="translate(-20 0)" />
      {rungs.map((y) => <line key={y} x1="30" x2="90" y1={y} y2={y} strokeWidth="2" opacity="0.6" />)}
    </svg>
  );
}

// Flask in a hexagon, flanked by molecules and hairlines.
export function FlaskEmblem() {
  return (
    <div className="flex items-center justify-center gap-4 text-primary">
      <span className="hidden sm:block h-px w-20 bg-primary/30" />
      <Molecule className="w-7 h-7 opacity-70" />
      <span className="relative flex items-center justify-center w-[72px] h-[72px]">
        <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <polygon points="50,3 93,27 93,73 50,97 7,73 7,27" fill="white" stroke="currentColor" strokeWidth="3" />
        </svg>
        <LuFlaskConical className="relative w-8 h-8" aria-hidden="true" />
      </span>
      <Molecule className="w-7 h-7 opacity-70 -scale-x-100" />
      <span className="hidden sm:block h-px w-20 bg-primary/30" />
    </div>
  );
}
