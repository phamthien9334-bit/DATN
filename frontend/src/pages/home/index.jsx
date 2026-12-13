import { FaMagnifyingGlass, FaArrowRightLong, FaSeedling, FaBug, FaDna, FaLeaf, FaCheck } from "react-icons/fa6";
import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import AnimatedPage from "../../components/common/AnimatedPage";
import { partners } from "../../data/partners";

export default function Home() {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState("");
  const [currentSlide, setCurrentSlide] = useState(0);
  const navigate = useNavigate();

  const heroImages = [
    '/images/hero-bg.png',
    '/images/hero-bg-2.png'
  ];

  const handleSearch = (e) => {
    e.preventDefault();
    const query = searchQuery.trim().toLowerCase();
    if (query) {
      const diseaseKeywords = ["bệnh", "xoăn lá", "khảm", "chổi rồng", "đốm", "rệp", "nhện đỏ", "vi khuẩn", "virus", "nấm", "thối", "héo", "vàng lá"];
      const varietyKeywords = ["giống", "km", "hn", "sm", "bk", "năng suất", "tinh bột", "thu hoạch", "kháng", "củ", "đột biến"];
      const geneKeywords = ["gen", "gene", "protein", "trình tự", "mã", "manes", "arabidopsis", "lúa", "at", "os"];

      const hasDisease = diseaseKeywords.some(kw => query.includes(kw));
      const hasVariety = varietyKeywords.some(kw => query.includes(kw));
      const hasGene = geneKeywords.some(kw => query.includes(kw));

      if (hasDisease) {
        navigate(`/benh-cay?q=${encodeURIComponent(searchQuery)}`);
      } else if (hasVariety) {
        navigate(`/giong-cay?q=${encodeURIComponent(searchQuery)}`);
      } else if (hasGene) {
        navigate(`/tra-cuu-gen?q=${encodeURIComponent(searchQuery)}`);
      } else {
        navigate(`/tro-chuyen-ai?q=${encodeURIComponent(searchQuery)}`);
      }
    }
  };

  const categories = [
    {
      title: t("home.cat_varieties_title"),
      desc: t("home.cat_varieties_desc"),
      icon: <FaSeedling className="w-10 h-10 text-primary mb-4" />,
      link: "/giong-cay",
      bgImage: "/images/cat-giong.png"
    },
    {
      title: t("home.cat_diseases_title"),
      desc: t("home.cat_diseases_desc"),
      icon: <FaBug className="w-10 h-10 text-[#E76F51] mb-4" />,
      link: "/benh-cay",
      bgImage: "/images/cat-benh.png"
    },
    {
      title: t("home.cat_genes_title"),
      desc: t("home.cat_genes_desc"),
      icon: <FaDna className="w-10 h-10 text-[#2A9D8F] mb-4" />,
      link: "/tra-cuu-gen",
      bgImage: "/images/cat-gen.png"
    }
  ];

  return (
    <AnimatedPage className="pb-20">
      {/* Hero Section */}
      <section className="relative h-[650px] lg:h-[750px] flex items-center justify-center pt-20 w-full overflow-hidden">
        <div 
          className="absolute inset-0 flex transition-transform duration-1000 ease-in-out z-0 cursor-pointer"
          style={{ transform: `translateX(-${currentSlide * 100}%)` }}
          onClick={() => setCurrentSlide((prev) => (prev + 1) % heroImages.length)}
        >
          {heroImages.map((img) => (
            <div 
              key={img}
              className="w-full h-full flex-shrink-0 bg-cover bg-center bg-no-repeat"
              style={{ backgroundImage: `url('${img}')` }}
            ></div>
          ))}
        </div>
        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/20 to-black/60 z-0 pointer-events-none"></div>
        
        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: false }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="relative z-10 text-center px-4 w-full max-w-[1920px] mx-auto mt-16 flex flex-col items-center"
        >
          <h1 className="text-3xl md:text-5xl lg:text-7xl font-black text-white mb-6 drop-shadow-xl uppercase tracking-tight max-w-5xl leading-tight">
            {t("home.hero_title_1")} <br/><span className="text-[#E9C46A]">{t("home.hero_title_2")}</span> & <span className="text-[#E9C46A]">{t("home.hero_title_3")}</span>
          </h1>
          <p className="text-gray-100 text-lg md:text-2xl mb-12 font-medium drop-shadow-md max-w-3xl mx-auto leading-relaxed">
            {t("home.hero_desc")}
          </p>
          
          <form onSubmit={handleSearch} className="premium-glass rounded-full p-2.5 flex items-center w-full max-w-3xl premium-hover">
            <FaMagnifyingGlass className="text-primary ml-5 w-7 h-7" />
            <input 
              type="text" 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("home.search_placeholder")}
              className="flex-1 bg-transparent border-none outline-none px-5 text-gray-800 text-lg md:text-xl placeholder-gray-400 font-medium"
            />
            <button type="submit" className="bg-primary hover:bg-primary-dark text-white font-bold py-3.5 px-5 md:px-10 rounded-full transition-colors text-lg flex items-center gap-2 shadow-md">
              {t("home.search_btn")}
            </button>
          </form>
        </motion.div>
      </section>

      {/* Stats Banner */}
      <motion.section 
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: false, margin: "-50px" }}
        transition={{ duration: 0.6 }}
        className="relative z-20 max-w-[1920px] mx-auto px-6 lg:px-8 mt-16"
      >
        <div className="premium-card rounded-2xl p-5 md:p-8 lg:p-10 flex flex-wrap justify-around items-center divide-y md:divide-y-0 md:divide-x divide-gray-100 gap-y-8 premium-hover">
          <div className="text-center px-4 w-1/2 md:w-1/4 mb-4 md:mb-0">
            <h4 className="text-3xl md:text-4xl font-black text-primary mb-1">50+</h4>
            <p className="text-gray-500 font-medium">{t("home.stats_varieties")}</p>
          </div>
          <div className="text-center px-4 w-1/2 md:w-1/4 mb-4 md:mb-0">
            <h4 className="text-3xl md:text-4xl font-black text-primary mb-1">20+</h4>
            <p className="text-gray-500 font-medium">{t("home.stats_diseases")}</p>
          </div>
          <div className="text-center px-4 w-1/2 md:w-1/4">
            <h4 className="text-3xl md:text-4xl font-black text-primary mb-1">1000+</h4>
            <p className="text-gray-500 font-medium">{t("home.stats_genes")}</p>
          </div>
          <div className="text-center px-4 w-1/2 md:w-1/4">
            <h4 className="text-3xl md:text-4xl font-black text-primary mb-1">24/7</h4>
            <p className="text-gray-500 font-medium">{t("home.stats_ai")}</p>
          </div>
        </div>
      </motion.section>

      {/* Intro Section - Balanced Split Layout */}
      <section className="max-w-[1920px] mx-auto mt-32 relative">
        {/* Subtle Watermark Icons */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden -z-10">
          <FaLeaf className="absolute -top-10 -left-10 w-64 h-64 text-primary/15 -rotate-45" />
          <FaSeedling className="absolute bottom-10 right-0 md:-right-20 w-80 h-80 text-primary/15 rotate-12" />
        </div>

        <motion.div 
          initial={{ opacity: 0, y: 50 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: false, margin: "-100px" }}
          transition={{ duration: 0.8 }}
          className="px-6 lg:px-8"
        >
          <div className="flex flex-col lg:flex-row gap-16 items-stretch">
          <div className="w-full lg:w-1/2 relative group cursor-pointer">
            <div className="absolute inset-0 bg-primary/10 rounded-3xl transform -translate-x-4 translate-y-4 group-hover:-translate-x-6 group-hover:translate-y-6 transition-transform duration-500"></div>
            <img 
              src="/images/intro.png" 
              alt="Nông dân thu hoạch sắn" 
              className="relative z-10 rounded-3xl shadow-2xl object-cover h-full min-h-[500px] w-full group-hover:scale-[1.02] transition-transform duration-500"
            />
          </div>
          
          <div className="w-full lg:w-1/2 flex flex-col justify-center">
            <div className="flex items-center gap-3 mb-4">
              <span className="w-12 h-1 bg-primary rounded-full"></span>
              <h2 className="text-primary font-bold text-lg uppercase tracking-wider">{t("home.intro_label")}</h2>
              <span className="w-12 h-1 bg-primary rounded-full"></span>
            </div>
            <h3 className="text-3xl md:text-5xl font-black text-gray-900 mb-6 leading-tight">
              {t("home.intro_heading")}
            </h3>
            <div className="space-y-6 text-gray-600 text-xl leading-relaxed mb-10 text-justify">
              <p>{t("home.intro_p1")}</p>
              <p dangerouslySetInnerHTML={{ __html: t("home.intro_p2").replace('cung cấp nguồn nguyên liệu sinh học, tinh bột xuất khẩu và thức ăn chăn nuôi chất lượng cao', '<strong class="text-primary">$&</strong>') }} />
            </div>
            
            <ul className="space-y-4 mb-10">
              <li className="flex items-center gap-3 text-gray-700 text-xl font-medium">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center text-primary text-xs"><FaCheck /></span>
                {t("home.intro_li1")}
              </li>
              <li className="flex items-center gap-3 text-gray-700 text-xl font-medium">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center text-primary text-xs"><FaCheck /></span>
                {t("home.intro_li2")}
              </li>
              <li className="flex items-center gap-3 text-gray-700 text-xl font-medium">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center text-primary text-xs"><FaCheck /></span>
                {t("home.intro_li3")}
              </li>
            </ul>

            <Link 
              to="/gioi-thieu" 
              className="inline-flex items-center gap-2 bg-primary hover:bg-primary-dark text-white px-5 md:px-8 py-4 rounded-full font-bold transition-all duration-300 group shadow-lg shadow-primary/30 hover:shadow-xl hover:-translate-y-1"
            >
              {t("home.btn_details")} <FaArrowRightLong className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>
        </div>
      </motion.div>
    </section>

      {/* Decorative Transition / Floating Icons */}
      <div className="relative w-full max-w-[1920px] mx-auto h-0 pointer-events-none flex justify-center -z-10">
        <div className="absolute -top-16 left-1/4 w-40 h-40 opacity-70 text-primary/20">
          <FaLeaf className="w-full h-full -rotate-12" />
        </div>
        <div className="absolute -top-24 right-1/4 w-56 h-56 opacity-60 text-[#2A9D8F]/20">
          <FaDna className="w-full h-full rotate-45" />
        </div>
        <div className="absolute -top-6 left-1/2 w-32 h-32 opacity-60 text-primary/20 -translate-x-1/2">
          <FaSeedling className="w-full h-full rotate-[15deg]" />
        </div>
        <div className="absolute top-8 right-[10%] w-24 h-24 opacity-70 text-primary/20">
          <FaLeaf className="w-full h-full rotate-[60deg]" />
        </div>
        <div className="absolute -top-12 left-[10%] w-28 h-28 opacity-60 text-[#2A9D8F]/20">
          <FaBug className="w-full h-full -rotate-45" />
        </div>
      </div>

      {/* Cards Section - The "Xem thêm" features */}
      <section className="max-w-[1920px] mx-auto mt-24 relative">
        {/* Subtle Watermark Icons */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden -z-10">
          <FaLeaf className="absolute top-40 -right-20 w-96 h-96 text-primary/10 rotate-90" />
          <FaSeedling className="absolute -bottom-20 -left-20 w-80 h-80 text-primary/10 -rotate-12" />
        </div>

        <motion.div 
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: false, margin: "-100px" }}
          transition={{ duration: 0.8 }}
          className="px-6 lg:px-8"
        >
          <div className="text-center max-w-3xl mx-auto mb-16 relative z-10">
          <div className="flex items-center justify-center gap-3 mb-4">
            <span className="w-8 h-1 bg-primary rounded-full"></span>
            <h2 className="text-primary font-bold text-lg uppercase tracking-wider">{t("home.cat_title")}</h2>
            <span className="w-8 h-1 bg-primary rounded-full"></span>
          </div>
          <h3 className="text-3xl md:text-5xl font-black text-gray-900 mb-6">{t("home.cat_heading")}</h3>
          <p className="text-gray-500 text-xl">{t("home.cat_subheading")}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-10">
          {categories.map((cat, index) => (
            <motion.div 
              key={index} 
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: false, margin: "-50px" }}
              transition={{ duration: 0.5, delay: index * 0.15 }}
              className="group premium-card premium-hover rounded-3xl overflow-hidden flex flex-col"
            >
              <div className="h-56 overflow-hidden relative">
                <div className="absolute inset-0 bg-slate-900/20 group-hover:bg-transparent transition-colors z-10"></div>
                <img src={cat.bgImage} alt={cat.title} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
              </div>
              <div className="p-5 md:p-8 flex flex-col flex-grow relative bg-white/50 backdrop-blur-sm">
                <div className="absolute -top-12 right-8 premium-card p-4 rounded-2xl z-20">
                  {cat.icon}
                </div>
                <h4 className="text-2xl font-bold text-gray-900 mb-4 pr-16">{cat.title}</h4>
                <p className="text-gray-600 mb-8 flex-grow text-lg leading-relaxed text-justify">{cat.desc}</p>
                <Link 
                  to={cat.link}
                  className="inline-flex items-center justify-center gap-2 bg-primary hover:bg-primary-dark text-white px-6 py-3 mt-4 rounded-full font-bold text-lg group/btn transition-all duration-300 shadow-md shadow-primary/20 hover:shadow-xl hover:-translate-y-1"
                >
                  {t("home.btn_view_more")} <FaArrowRightLong className="w-5 h-5 group-hover/btn:translate-x-1 transition-transform" />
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
        className="max-w-[1920px] mx-auto px-6 lg:px-8 mt-32"
        aria-labelledby="partners-heading"
      >
        <div className="text-center max-w-3xl mx-auto mb-12">
          <div className="flex items-center justify-center gap-3 mb-4">
            <span className="w-8 h-1 bg-primary rounded-full"></span>
            <h2 className="text-primary font-bold text-lg uppercase tracking-wider">{t("home.partners_title")}</h2>
            <span className="w-8 h-1 bg-primary rounded-full"></span>
          </div>
          <h3 id="partners-heading" className="text-3xl md:text-5xl font-black text-gray-900 mb-6">{t("home.partners_heading")}</h3>
          <p className="text-gray-500 text-xl">{t("home.partners_subheading")}</p>
        </div>

        <ul className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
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

      {/* CTA Section */}
      <motion.section 
        initial={{ opacity: 0, scale: 0.95 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: false, margin: "-100px" }}
        transition={{ duration: 0.6 }}
        className="max-w-[1920px] mx-auto px-6 lg:px-8 mt-32 mb-10"
      >
        <div className="bg-gradient-to-br from-primary to-primary-light rounded-[3rem] p-6 md:p-12 lg:p-20 text-center text-white relative overflow-hidden shadow-2xl premium-hover">
          <div className="absolute top-0 left-0 w-full h-full opacity-10 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')]"></div>
          <h2 className="text-3xl md:text-5xl font-black mb-6 relative z-10">{t("home.cta_heading")}</h2>
          <p className="text-xl md:text-2xl mb-10 max-w-3xl mx-auto relative z-10 text-green-50 font-medium">
            {t("home.cta_subheading")}
          </p>
          <Link 
            to="/tro-chuyen-ai"
            className="bg-white text-primary hover:bg-slate-50 px-5 md:px-10 py-5 rounded-full font-bold text-xl transition-all shadow-xl hover:shadow-2xl hover:-translate-y-1 relative z-10 flex items-center gap-3 mx-auto w-fit"
          >
            {t("home.btn_chat_ai")} <BotIcon className="w-6 h-6" />
          </Link>
        </div>
      </motion.section>
    </AnimatedPage>
  );
}

function BotIcon(props) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>
    </svg>
  )
}
