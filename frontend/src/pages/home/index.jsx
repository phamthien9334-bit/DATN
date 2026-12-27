import { FaMagnifyingGlass, FaArrowRightLong, FaSeedling, FaBug, FaDna } from "react-icons/fa6";
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import AnimatedPage from "../../components/common/AnimatedPage";
import { partners } from "../../data/partners";
import { cassavaVarieties } from "../../data/cassavaVarieties";
import AiCta from "./AiCta";
import NewsPortal from "./NewsPortal";

// Decide which section answers a home page search. Words are compared whole, so
// "at" or "os" inside another word does not send the visitor to the wrong page.
const DISEASE = /bệnh|xoăn lá|khảm|chổi rồng|đốm|bạc lá|cháy lá|thán thư|rệp|bọ phấn|nhện đỏ|vi khuẩn|virus|nấm|thối|héo|vàng lá|disease|mosaic|blight|whitefly|mealybug/i;
const VARIETY = /giống|năng suất|thu hoạch|variet|yield|^(km|hn|sm|bk|hl|hls|ku|kmc|rayong|huay)[\s-]*\d*/i;
const GENE = /\bgene?s?\b|protein|trình tự|\bmã\b|^manes\b|^loc\d|^\d{6,}$|synthase|starch|transport|kinase|enzyme/i;

const routeFor = (query) => {
  if (GENE.test(query)) return "/tra-cuu-gen";
  if (DISEASE.test(query)) return "/benh-cay";
  if (VARIETY.test(query)) return "/giong-cay";
  // One short code such as SWEET or MeGBSS1 is a gene name; a sentence is a question.
  if (/^[a-z][a-z0-9._-]*$/i.test(query)) return "/tra-cuu-gen";
  return "/tro-chuyen-ai";
};

export default function Home() {
  const { t, i18n } = useTranslation();
  const [searchQuery, setSearchQuery] = useState("");
  const [geneStats, setGeneStats] = useState({ total: 36299, proteinCoding: 29735 });
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    fetch("/api/genes/stats")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const total = Number(data.total_genes ?? data.total ?? 0);
        const coding = Number(data.protein_coding ?? data.cds_count ?? 0);
        if (total > 0) {
          setGeneStats((prev) => ({
            total,
            proteinCoding: coding > 0 ? coding : prev.proteinCoding,
          }));
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    const query = searchQuery.trim();
    if (query) navigate(`${routeFor(query)}?q=${encodeURIComponent(query)}`);
  };

  const categories = [
    {
      title: t("nav.varieties"),
      desc: t("home.cat_varieties_desc"),
      icon: <FaSeedling className="w-8 h-8 text-primary" />,
      link: "/giong-cay",
      bgImage: "/images/home/cat-varieties.webp",
    },
    {
      title: t("nav.diseases"),
      desc: t("home.cat_diseases_desc"),
      icon: <FaBug className="w-8 h-8 text-[#E76F51]" />,
      link: "/benh-cay",
      bgImage: "/images/cat-benh.webp",
    },
    {
      title: t("nav.gene_lookup"),
      desc: t("home.cat_genes_desc"),
      icon: <FaDna className="w-8 h-8 text-[#2A9D8F]" />,
      link: "/tra-cuu-gen",
      bgImage: "/images/cat-gen.webp",
    },
  ];

  return (
    <AnimatedPage className="pb-20">
      <NewsPortal
        search={(
          <form onSubmit={handleSearch} role="search" className="flex h-12 overflow-hidden rounded-full border border-slate-200/90 bg-white shadow-sm focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/10 transition-all">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("home.search_placeholder")}
              aria-label={t("home.search_btn")}
              className="min-w-0 flex-1 bg-transparent pl-5 pr-3 text-gray-900 outline-none placeholder-gray-400"
            />
            <button type="submit" aria-label={t("home.search_btn")} className="flex w-14 shrink-0 items-center justify-center bg-primary text-white transition-colors hover:bg-primary-dark">
              <FaMagnifyingGlass />
            </button>
          </form>
        )}
      />

      {/* Stats Banner */}
      <motion.section 
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-50px" }}
        transition={{ duration: 0.6 }}
        className="relative z-20 max-w-[1600px] mx-auto px-6 lg:px-8 mt-16"
      >
        <div className="premium-card rounded-2xl p-5 md:p-8 lg:p-10 flex flex-wrap justify-around items-center divide-y md:divide-y-0 md:divide-x divide-gray-100 gap-y-8 premium-hover">
          <div className="text-center px-4 w-1/2 md:w-1/4 mb-4 md:mb-0">
            <h4 className="text-3xl md:text-4xl font-black text-primary mb-1">{cassavaVarieties.length.toLocaleString(i18n.language)}</h4>
            <p className="text-gray-500 font-medium">{t("home.stats_varieties")}</p>
          </div>
          <div className="text-center px-4 w-1/2 md:w-1/4 mb-4 md:mb-0">
            <h4 className="text-3xl md:text-4xl font-black text-primary mb-1">20</h4>
            <p className="text-gray-500 font-medium">{t("home.stats_diseases")}</p>
          </div>
          <div className="text-center px-4 w-1/2 md:w-1/4">
            <h4 className="text-3xl md:text-4xl font-black text-primary mb-1">{geneStats.total.toLocaleString(i18n.language)}</h4>
            <p className="text-gray-500 font-medium">{t("home.stats_genes")}</p>
          </div>
          <div className="text-center px-4 w-1/2 md:w-1/4">
            <h4 className="text-3xl md:text-4xl font-black text-primary mb-1">{geneStats.proteinCoding.toLocaleString(i18n.language)}</h4>
            <p className="text-gray-500 font-medium">{t("home.stats_ai")}</p>
          </div>
        </div>
        <p className="mt-3 text-xs text-gray-600">{t("home.stats_note")}</p>
      </motion.section>

      {/* Cards Section - The "Xem thêm" features */}
      <section className="max-w-[1600px] mx-auto mt-24 relative">
        <motion.div 
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.8 }}
          className="px-6 lg:px-8"
        >
          <div className="text-center max-w-3xl mx-auto mb-16 relative z-10">
          <div className="flex items-center justify-center gap-3 mb-4">
            <span className="w-8 h-1 bg-primary rounded-full"></span>
            <h2 className="text-primary font-bold text-lg uppercase tracking-wider">{t("home.cat_title")}</h2>
            <span className="w-8 h-1 bg-primary rounded-full"></span>
          </div>
          <h3 className="text-2xl md:text-3xl font-black text-gray-900 mb-6">{t("home.cat_heading")}</h3>
          <p className="text-gray-500 text-base md:text-lg">{t("home.cat_subheading")}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-10">
          {categories.map((cat, index) => (
            <motion.div 
              key={index} 
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.5, delay: index * 0.15 }}
              className="group premium-card premium-hover rounded-3xl overflow-hidden flex flex-col"
            >
              <div className="h-56 overflow-hidden relative">
                <div className="absolute inset-0 bg-slate-900/20 group-hover:bg-transparent transition-colors z-10"></div>
                <img src={cat.bgImage} alt={cat.title} loading="lazy" decoding="async" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
              </div>
              <div className="p-6 md:p-8 flex flex-col flex-grow relative bg-white/80 backdrop-blur-sm">
                <div className="absolute -top-10 right-7 bg-white border border-slate-100 shadow-lg p-3.5 rounded-2xl z-20 group-hover:scale-110 transition-transform duration-300">
                  {cat.icon}
                </div>
                <h4 className="text-2xl font-bold text-gray-900 mb-4 pr-14">{cat.title}</h4>
                <p className="text-gray-600 mb-8 flex-grow text-base leading-relaxed text-justify">{cat.desc}</p>
                <Link 
                  to={cat.link}
                  className="inline-flex items-center justify-center gap-2.5 bg-primary hover:bg-primary-dark text-white px-6 py-3 mt-4 rounded-full font-bold text-base group/btn transition-all duration-300 shadow-md shadow-primary/20 hover:shadow-xl hover:-translate-y-0.5 active:scale-[0.98]"
                >
                  {t("home.btn_view_more")} <FaArrowRightLong className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
                </Link>
              </div>
            </motion.div>
          ))}
        </div>
      </motion.div>
    </section>

      {/* Partners Section */}
      <motion.section
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-50px" }}
        transition={{ duration: 0.6 }}
        className="max-w-[1600px] mx-auto px-6 lg:px-8 mt-32"
        aria-labelledby="partners-heading"
      >
        <div className="text-center max-w-3xl mx-auto mb-12">
          <div className="flex items-center justify-center gap-3 mb-4">
            <span className="w-8 h-1 bg-primary rounded-full"></span>
            <h2 className="text-primary font-bold text-lg uppercase tracking-wider">{t("home.partners_title")}</h2>
            <span className="w-8 h-1 bg-primary rounded-full"></span>
          </div>
          <h3 id="partners-heading" className="text-2xl md:text-3xl font-black text-gray-900 mb-6">{t("home.partners_heading")}</h3>
          <p className="text-gray-500 text-base md:text-lg">{t("home.partners_subheading")}</p>
        </div>

        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-6">
          {partners.map((partner) => (
            <li key={partner.id}>
              <a
                href={partner.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group premium-card premium-hover rounded-2xl h-full flex flex-col items-center justify-center gap-4 p-6 md:p-8 bg-white"
              >
                <div className="h-20 md:h-24 w-full flex items-center justify-center">
                  <img
                    src={partner.logo}
                    alt={t(partner.nameKey)}
                    loading="lazy"
                    className="max-h-full max-w-full object-contain transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <span className="text-sm md:text-base font-semibold text-gray-600 text-center leading-snug group-hover:text-primary transition-colors">
                  {t(partner.nameKey)}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </motion.section>

      {/* AI assistant section */}
      <AiCta />
    </AnimatedPage>
  );
}
