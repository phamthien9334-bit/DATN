import { motion } from "framer-motion";

const PHOTO_MASK = "linear-gradient(to right, transparent 0%, black 45%), linear-gradient(to top, transparent 0%, black 45%)";
const PHOTO_STYLE = {
  maskImage: PHOTO_MASK,
  WebkitMaskImage: PHOTO_MASK,
  maskComposite: "intersect",
  WebkitMaskComposite: "source-in",
};

/**
 * Shared header for content pages (varieties, diseases, contact, legal pages):
 * eyebrow, title with a green rule on the left, optional italic subtitle,
 * description, an optional faded photo on the right and extra content below.
 */
export default function PageHeader({
  eyebrow,
  title,
  accent,
  subtitle,
  description,
  image,
  aside,
  children,
  width = "max-w-[1600px]",
  compact = false,
}) {
  return (
    <section className={`relative overflow-hidden bg-gradient-to-b from-emerald-50/80 via-green-50/35 to-white border-b border-slate-200/75 ${compact ? "pt-26 pb-5" : "pt-32 pb-10"}`}>
      {image && (
        <img
          src={image}
          alt=""
          aria-hidden="true"
          className="hidden lg:block absolute right-0 top-0 h-full w-[42%] object-cover opacity-85 pointer-events-none select-none"
          style={PHOTO_STYLE}
        />
      )}
      <div className={`relative ${width} mx-auto px-5 sm:px-6 lg:px-8`}>
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-3xl"
          >
            {eyebrow && (
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                {eyebrow}
              </p>
            )}
            <div className={`border-l-[3px] border-primary pl-4 sm:pl-5 ${eyebrow ? "mt-3" : ""}`}>
              <h1 className={`${compact ? "text-2xl md:text-3xl" : "text-3xl md:text-4xl"} font-extrabold text-slate-900 leading-[1.18] tracking-tight`}>
                {title}
                {accent && <> <span className="text-primary">{accent}</span></>}
              </h1>
              {subtitle && <p className="mt-1.5 text-lg md:text-xl font-medium italic text-slate-600">{subtitle}</p>}
            </div>
            {description && (
              <p className={`${compact ? "mt-2 text-[15px] md:text-base" : "mt-3.5 text-base md:text-lg"} text-slate-600 leading-relaxed max-w-2xl text-justify`}>
                {description}
              </p>
            )}
          </motion.div>
          {aside && <div className="relative w-full lg:w-auto shrink-0">{aside}</div>}
        </div>
        {children}
      </div>
    </section>
  );
}
