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
    <section className={`relative overflow-hidden bg-white border-b border-gray-300 ${compact ? "pt-[4.75rem] pb-4" : "pt-28 pb-8"}`}>
      {image && (
        <img
          src={image}
          alt=""
          aria-hidden="true"
          className="hidden lg:block absolute right-0 top-0 h-full w-[44%] object-cover opacity-90 pointer-events-none select-none"
          style={PHOTO_STYLE}
        />
      )}
      <div className={`relative ${width} mx-auto px-6 lg:px-8`}>
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="max-w-3xl"
          >
            {eyebrow && <p className="text-sm font-bold uppercase tracking-wider text-primary-light">{eyebrow}</p>}
            <div className={`border-l-4 border-primary pl-5 ${eyebrow ? "mt-4" : ""}`}>
              <h1 className="text-3xl md:text-4xl font-black text-gray-900 leading-tight">
                {title}
                {accent && <> <span className="text-primary">{accent}</span></>}
              </h1>
              {subtitle && <p className="mt-1 font-serif italic text-2xl text-gray-700">{subtitle}</p>}
            </div>
            {description && <p className={`${compact ? "mt-2" : "mt-4"} text-lg text-gray-600 leading-relaxed`}>{description}</p>}
          </motion.div>
          {aside && <div className="relative w-full lg:w-auto shrink-0">{aside}</div>}
        </div>
        {children}
      </div>
    </section>
  );
}
