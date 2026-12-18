import { motion } from "framer-motion";
import { FaLeaf, FaSeedling, FaGlobeAmericas, FaChartLine, FaDna, FaHandHoldingHeart, FaRobot, FaDatabase, FaBookOpen, FaUsers } from "react-icons/fa";
import { useTranslation } from "react-i18next";

export default function About() {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen pb-20 w-full overflow-hidden">
      
      {/* Hero Banner */}
      <section className="relative w-full h-[60vh] min-h-[500px] flex items-center justify-center pt-20 overflow-hidden">
        <div className="absolute inset-0 z-0">
          <img 
            src="/images/about_hero_bg.webp" 
            alt={t("gd.alt_field")} 
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-slate-900/70"></div>
          <div className="absolute bottom-0 w-full h-32 bg-gradient-to-t from-background to-transparent"></div>
        </div>

        <div className="relative z-10 max-w-[1600px] mx-auto px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            <h1 className="text-3xl lg:text-5xl md:text-7xl font-black text-white mb-6 leading-tight drop-shadow-2xl uppercase">
              {t("about.hero_title_1")} <span className="text-green-400">{t("about.hero_title_2")}</span> {t("about.hero_title_3")}
            </h1>
            <p className="text-xl md:text-2xl text-white max-w-3xl mx-auto font-medium leading-relaxed drop-shadow-lg">
              {t("about.hero_desc")}
            </p>
          </motion.div>
        </div>
      </section>

      {/* Content Section 1: Nguồn Gốc & Lịch Sử */}
      <section className="max-w-[1920px] mx-auto px-6 lg:px-8 py-24 relative">
        <div className="absolute inset-0 pointer-events-none overflow-hidden -z-10">
          <FaGlobeAmericas className="absolute top-20 -left-20 w-96 h-96 text-primary/5 -rotate-12" />
        </div>
        
        <div className="flex flex-col lg:flex-row gap-16 items-stretch">
          <motion.div 
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: false, margin: "-100px" }}
            transition={{ duration: 0.8 }}
            className="w-full lg:w-1/2 flex flex-col justify-center"
          >
            <div className="flex items-center gap-3 mb-4">
              <span className="w-12 h-1 bg-primary rounded-full"></span>
              <h2 className="text-primary font-bold text-lg uppercase tracking-wider">{t("about.sec1_label")}</h2>
              <span className="w-12 h-1 bg-primary rounded-full"></span>
            </div>
            <h3 className="text-2xl lg:text-4xl md:text-5xl font-black text-gray-900 mb-8 leading-tight">
              {t("about.sec1_title")}
            </h3>
            <div className="space-y-6 text-gray-600 text-xl leading-relaxed text-justify">
              <p dangerouslySetInnerHTML={{ __html: t("about.sec1_p1") }}></p>
              <p dangerouslySetInnerHTML={{ __html: t("about.sec1_p2") }}></p>
            </div>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, x: 50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: false, margin: "-100px" }}
            transition={{ duration: 0.8 }}
            className="w-full lg:w-1/2 relative group cursor-pointer"
          >
            <div className="absolute inset-0 bg-[#2A9D8F]/10 rounded-3xl transform translate-x-4 translate-y-4 group-hover:translate-x-6 group-hover:translate-y-6 transition-transform duration-500"></div>
            <img 
              src="/images/about_history.webp" 
              alt={t("gd.alt_plant")} 
              className="relative z-10 rounded-3xl shadow-2xl object-cover h-full min-h-[500px] w-full group-hover:scale-[1.02] transition-transform duration-500"
            />
          </motion.div>
        </div>
      </section>

      {/* Divider */}
      <div className="w-full max-w-4xl mx-auto h-px bg-gradient-to-r from-transparent via-gray-300 to-transparent my-10"></div>

      {/* Content Section 2: Đặc điểm Sinh học */}
      <section className="max-w-[1920px] mx-auto px-6 lg:px-8 py-24 relative">
        <div className="absolute inset-0 pointer-events-none overflow-hidden -z-10">
          <FaDna className="absolute top-40 -right-20 w-80 h-80 text-primary/5 rotate-45" />
        </div>
        
        <div className="flex flex-col-reverse lg:flex-row gap-16 items-stretch">
          <motion.div 
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: false, margin: "-100px" }}
            transition={{ duration: 0.8 }}
            className="w-full lg:w-1/2 relative group cursor-pointer"
          >
            <div className="absolute inset-0 bg-primary/10 rounded-3xl transform -translate-x-4 translate-y-4 group-hover:-translate-x-6 group-hover:translate-y-6 transition-transform duration-500"></div>
            <img 
              src="/images/about_biology.webp" 
              alt={t("gd.alt_bio")} 
              className="relative z-10 rounded-3xl shadow-2xl object-cover h-full min-h-[500px] w-full group-hover:scale-[1.02] transition-transform duration-500"
            />
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, x: 50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: false, margin: "-100px" }}
            transition={{ duration: 0.8 }}
            className="w-full lg:w-1/2 flex flex-col justify-center"
          >
            <div className="flex items-center gap-3 mb-4">
              <span className="w-12 h-1 bg-primary rounded-full"></span>
              <h2 className="text-primary font-bold text-lg uppercase tracking-wider">{t("about.sec2_label")}</h2>
              <span className="w-12 h-1 bg-primary rounded-full"></span>
            </div>
            <h3 className="text-2xl lg:text-4xl md:text-5xl font-black text-gray-900 mb-8 leading-tight">
              {t("about.sec2_title")}
            </h3>
            <div className="space-y-6 text-gray-600 text-xl leading-relaxed text-justify">
              <p dangerouslySetInnerHTML={{ __html: t("about.sec2_p1") }}></p>
              <p dangerouslySetInnerHTML={{ __html: t("about.sec2_p2") }}></p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Content Section 3: Bệnh Hại & Thách Thức */}
      <section className="max-w-[1920px] mx-auto px-6 lg:px-8 py-24 relative bg-gray-50/50">
        <div className="absolute inset-0 pointer-events-none overflow-hidden -z-10">
          <FaGlobeAmericas className="absolute top-1/2 -left-20 w-80 h-80 text-primary/5 -rotate-45" />
        </div>
        
        <div className="flex flex-col lg:flex-row gap-16 items-stretch">
          <motion.div 
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: false, margin: "-100px" }}
            transition={{ duration: 0.8 }}
            className="w-full lg:w-1/2 flex flex-col justify-center"
          >
            <div className="flex items-center gap-3 mb-4">
              <span className="w-12 h-1 bg-primary rounded-full"></span>
              <h2 className="text-primary font-bold text-lg uppercase tracking-wider">{t("about.sec3_label")}</h2>
              <span className="w-12 h-1 bg-primary rounded-full"></span>
            </div>
            <h3 className="text-2xl lg:text-4xl md:text-5xl font-black text-gray-900 mb-8 leading-tight">
              {t("about.sec3_title")}
            </h3>
            <div className="space-y-6 text-gray-600 text-xl leading-relaxed text-justify">
              <p dangerouslySetInnerHTML={{ __html: t("about.sec3_p1") }}></p>
              <p dangerouslySetInnerHTML={{ __html: t("about.sec3_p2") }}></p>
            </div>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, x: 50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: false, margin: "-100px" }}
            transition={{ duration: 0.8 }}
            className="w-full lg:w-1/2 relative group cursor-pointer"
          >
            <div className="absolute inset-0 bg-primary/10 rounded-3xl transform translate-x-4 translate-y-4 group-hover:translate-x-6 group-hover:translate-y-6 transition-transform duration-500"></div>
            <img 
              src="/images/about_disease.webp" 
              alt={t("gd.alt_dis")} 
              className="relative z-10 rounded-3xl shadow-2xl object-cover h-full min-h-[500px] w-full group-hover:scale-[1.02] transition-transform duration-500"
            />
          </motion.div>
        </div>
      </section>

      {/* Divider */}
      <div className="w-full max-w-4xl mx-auto h-px bg-gradient-to-r from-transparent via-gray-300 to-transparent my-10"></div>

      {/* Content Section 4: Kỹ Thuật Canh Tác & Thu Hoạch */}
      <section className="max-w-[1920px] mx-auto px-6 lg:px-8 py-24 relative">
        <div className="flex flex-col-reverse lg:flex-row gap-16 items-stretch">
          <motion.div 
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: false, margin: "-100px" }}
            transition={{ duration: 0.8 }}
            className="w-full lg:w-1/2 relative group cursor-pointer"
          >
            <div className="absolute inset-0 bg-primary/10 rounded-3xl transform -translate-x-4 translate-y-4 group-hover:-translate-x-6 group-hover:translate-y-6 transition-transform duration-500"></div>
            <img 
              src="/images/about_harvest.webp" 
              alt={t("gd.alt_harvest")} 
              className="relative z-10 rounded-3xl shadow-2xl object-cover h-full min-h-[500px] w-full group-hover:scale-[1.02] transition-transform duration-500"
            />
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, x: 50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: false, margin: "-100px" }}
            transition={{ duration: 0.8 }}
            className="w-full lg:w-1/2 flex flex-col justify-center"
          >
            <div className="flex items-center gap-3 mb-4">
              <span className="w-12 h-1 bg-primary rounded-full"></span>
              <h2 className="text-primary font-bold text-lg uppercase tracking-wider">{t("about.sec4_label")}</h2>
              <span className="w-12 h-1 bg-primary rounded-full"></span>
            </div>
            <h3 className="text-2xl lg:text-4xl md:text-5xl font-black text-gray-900 mb-8 leading-tight">
              {t("about.sec4_title")}
            </h3>
            <div className="space-y-6 text-gray-600 text-xl leading-relaxed text-justify">
              <p dangerouslySetInnerHTML={{ __html: t("about.sec4_p1") }}></p>
              <p dangerouslySetInnerHTML={{ __html: t("about.sec4_p2") }}></p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features Grid - Giá trị cốt lõi */}
      <section className="bg-primary py-24 mt-10 relative overflow-hidden">
        <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-5"></div>
        <div className="max-w-[1920px] mx-auto px-6 lg:px-8 relative z-10">
          <div className="text-center max-w-3xl mx-auto mb-20">
            <h3 className="text-2xl lg:text-4xl md:text-5xl font-black text-white mb-6">{t("about.val_title")}</h3>
            <p className="text-xl text-green-50 font-light text-justify">
              {t("about.val_desc")}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            {[
              {
                icon: <FaChartLine className="w-8 h-8" />,
                title: t("about.val_item1_title"),
                desc: t("about.val_item1_desc")
              },
              {
                icon: <FaSeedling className="w-8 h-8" />,
                title: t("about.val_item2_title"),
                desc: t("about.val_item2_desc")
              },
              {
                icon: <FaHandHoldingHeart className="w-8 h-8" />,
                title: t("about.val_item3_title"),
                desc: t("about.val_item3_desc")
              }
            ].map((item, idx) => (
              <motion.div 
                key={idx}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-50px" }}
                transition={{ duration: 0.5, delay: idx * 0.2 }}
                className="bg-white/10 backdrop-blur-lg border border-white/20 p-5 md:p-10 rounded-3xl hover:bg-white/15 transition-colors"
              >
                <div className="w-16 h-16 bg-green-400 text-primary rounded-2xl flex items-center justify-center mb-6 shadow-lg">
                  {item.icon}
                </div>
                <h4 className="text-2xl font-bold text-white mb-4">{item.title}</h4>
                <p className="text-gray-300 text-xl leading-relaxed text-justify">{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Content Section 3: Sứ Mệnh */}
      <section className="max-w-[1920px] mx-auto px-6 lg:px-8 py-32 relative">
        <div className="absolute inset-0 pointer-events-none overflow-hidden -z-10 flex justify-center">
          <FaLeaf className="w-[800px] h-[800px] text-primary/5 -translate-y-40 opacity-50" />
        </div>
        
        <div className="flex flex-col lg:flex-row gap-16 items-center">
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: false }}
            transition={{ duration: 0.8 }}
            className="w-full lg:w-1/2"
          >
            <div className="flex items-center gap-3 mb-4">
              <span className="w-12 h-1 bg-primary rounded-full"></span>
              <h2 className="text-primary font-bold text-lg uppercase tracking-wider">{t("about.mission_label")}</h2>
              <span className="w-12 h-1 bg-primary rounded-full"></span>
            </div>
            <h2 className="text-3xl lg:text-5xl md:text-6xl font-black text-gray-900 mb-8 leading-tight">{t("about.mission_title")}</h2>
            <div className="space-y-6 text-gray-600 text-xl leading-relaxed text-justify">
              <p dangerouslySetInnerHTML={{ __html: t("about.mission_p1") }}></p>
              <p dangerouslySetInnerHTML={{ __html: t("about.mission_p2") }}></p>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: false }}
            transition={{ duration: 0.8 }}
            className="w-full lg:w-1/2 grid grid-cols-1 sm:grid-cols-2 gap-6"
          >
            {[
              { icon: <FaRobot />, title: t("about.grid1_title"), desc: t("about.grid1_desc") },
              { icon: <FaDatabase />, title: t("about.grid2_title"), desc: t("about.grid2_desc") },
              { icon: <FaBookOpen />, title: t("about.grid3_title"), desc: t("about.grid3_desc") },
              { icon: <FaUsers />, title: t("about.grid4_title"), desc: t("about.grid4_desc") }
            ].map((item, idx) => (
              <div key={idx} className="bg-white p-5 md:p-8 rounded-3xl shadow-xl shadow-gray-200/50 hover:-translate-y-2 transition-transform duration-300 border border-gray-100">
                <div className="w-14 h-14 bg-primary/10 text-primary rounded-2xl flex items-center justify-center mb-6 text-2xl">
                  {item.icon}
                </div>
                <h4 className="text-xl font-bold text-gray-900 mb-3">{item.title}</h4>
                <p className="text-gray-600 text-lg text-justify">{item.desc}</p>
              </div>
            ))}
          </motion.div>
        </div>
      </section>
      
    </div>
  );
}
