import { useState, useEffect, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { FaSearch } from "react-icons/fa";
import { useTranslation } from "react-i18next";
import { cassavaDiseases as viDiseases } from "../../data/cassavaDiseases";
import { cassavaDiseases as enDiseases } from "../../data/cassavaDiseases_en";
import AnimatedPage from "../../components/common/AnimatedPage";
import PageHeader from "../../components/common/PageHeader";

export default function Diseases() {
  const { t, i18n } = useTranslation();
  const [searchParams] = useSearchParams();
  const [searchTerm, setSearchTerm] = useState(searchParams.get("q") || "");
  const [selectedCategory, setSelectedCategory] = useState("Tất cả");
  const [selectedDiseaseId, setSelectedDiseaseId] = useState(null);

  const diseasesData = useMemo(() => {
    if (i18n.language === 'en') return enDiseases;
    return viDiseases;
  }, [i18n.language]);

  const categories = useMemo(
    () => ["Tất cả", ...new Set(diseasesData.map((d) => d.category))],
    [diseasesData]
  );

  // Derive selected disease from id
  const selectedDisease = useMemo(() => {
    if (!selectedDiseaseId) return null;
    return diseasesData.find(d => d.id === selectedDiseaseId) || null;
  }, [diseasesData, selectedDiseaseId]);

  // Filter logic
  const filteredDiseases = diseasesData.filter((d) => {
    const matchCategory = selectedCategory === "Tất cả" || d.category === selectedCategory;
    const matchSearch =
      d.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      d.scientificName.toLowerCase().includes(searchTerm.toLowerCase());
    return matchCategory && matchSearch;
  });

  // Set default selection when filter changes
  useEffect(() => {
    if (filteredDiseases.length > 0) {
      if (!selectedDiseaseId || !filteredDiseases.find(d => d.id === selectedDiseaseId)) {
        setSelectedDiseaseId(filteredDiseases[0].id);
      }
    } else {
      setSelectedDiseaseId(null);
    }
  }, [filteredDiseases, selectedDiseaseId]);

  // Update selected category if language changes and the category no longer exists
  useEffect(() => {
    if (selectedCategory !== "Tất cả" && !categories.includes(selectedCategory)) {
      setSelectedCategory("Tất cả");
    }
  }, [categories, selectedCategory]);

  return (
    <AnimatedPage className="min-h-screen flex flex-col font-sans bg-transparent">
      
      {/* Header */}
      <PageHeader
        width="max-w-[1920px]"
        eyebrow={t("dis_ui.badge")}
        title={t("dis_ui.page_title")}
        description={t("dis_ui.page_desc")}
        image="/images/about_disease.webp"
        aside={
          <div className="relative w-full lg:w-96">
            <FaSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
            <input
              type="search"
              className="block w-full pl-11 pr-4 py-3 bg-white border border-gray-200 rounded-xl shadow-sm focus:outline-none focus:ring-4 focus:ring-primary/15 focus:border-primary transition-all"
              placeholder={t("dis_ui.search_ph")}
              aria-label={t("dis_ui.search_ph")}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        }
      >
        <div className="mt-8 flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              aria-pressed={selectedCategory === cat}
              className={`shrink-0 px-4 py-2 rounded-full text-sm font-semibold border whitespace-nowrap transition-colors ${
                selectedCategory === cat
                  ? "bg-primary text-white border-primary"
                  : "bg-white text-gray-700 border-gray-200 hover:border-primary/50 hover:text-primary"
              }`}
            >
              {cat === "Tất cả" ? t("dis_ui.tab_all") : cat}
            </button>
          ))}
        </div>
      </PageHeader>

      {/* Master-Detail Layout - Modern Web Scroll */}
      <section className="flex-grow flex flex-col lg:flex-row max-w-[1920px] mx-auto w-full items-start relative gap-6 px-4 lg:px-8 pt-8">
        
        {/* Left Pane (Sticky Sidebar) */}
        <div className="w-full lg:w-1/3 xl:w-1/4 lg:sticky lg:top-28 h-auto lg:h-[calc(100vh-136px)] overflow-y-auto overscroll-contain custom-scrollbar z-10 pb-10">
          <div className="p-4">
            <p className="text-sm font-bold text-gray-500 mb-4 px-2 uppercase tracking-wide">
              {filteredDiseases.length} {t("dis_ui.lbl_results")}
            </p>
            {filteredDiseases.length === 0 ? (
              <p className="text-gray-400 text-center py-10">{t("dis_ui.no_result")}</p>
            ) : (
              <div className="flex flex-col gap-2">
                {filteredDiseases.map((disease) => {
                  const isSelected = selectedDisease?.id === disease.id;
                  return (
                    <button
                      key={disease.id}
                      onClick={() => {
                        setSelectedDiseaseId(disease.id);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`text-left p-4 rounded-2xl transition-all border ${
                        isSelected
                          ? "bg-white border-primary/30 shadow-md transform scale-[1.02]"
                          : "bg-white/50 border-white/20 hover:bg-white hover:shadow-sm"
                      }`}
                    >
                      <div className="flex justify-between items-start gap-3 mb-2">
                        <h3 className={`font-bold text-lg leading-tight ${isSelected ? "text-primary brightness-75" : "text-gray-900"}`}>
                          {disease.name}
                        </h3>
                        {disease.image && (
                          <img src={disease.image} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
                        )}
                      </div>
                      <p className={`text-sm font-medium italic mb-2 ${isSelected ? "text-gray-700" : "text-gray-500"}`}>{disease.scientificName}</p>
                      <span className={`inline-block px-2.5 py-1 rounded-md text-xs font-bold ${
                        isSelected ? "bg-primary/20 text-primary brightness-75" : "bg-gray-100 text-gray-700"
                      }`}>
                        {disease.category}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Pane (Detail View - Natural Flow) */}
        <div className="w-full lg:w-2/3 xl:w-3/4 bg-white rounded-[2.5rem] shadow-[0_8px_30px_rgb(0,0,0,0.06)] border border-gray-100 p-5 md:p-8 lg:p-12 min-h-[calc(100vh-120px)] mb-10">
          <AnimatePresence mode="wait">
            {selectedDisease ? (
              <motion.div
                key={selectedDisease.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="max-w-4xl mx-auto"
              >
                {/* Disease Header */}
                <div className="mb-10">
                  <span className="inline-block px-3 py-1 bg-green-50 text-primary rounded-full text-xs font-bold uppercase tracking-wider mb-4 ring-1 ring-primary/20">
                    {t("dis_ui.lbl_cat")}: {selectedDisease.category}
                  </span>
                  <h2 className="text-3xl md:text-4xl font-black text-gray-900 mb-2 leading-tight">
                    {selectedDisease.name}
                  </h2>
                  <p className="text-base md:text-lg text-gray-500 italic font-medium">
                    {selectedDisease.scientificName}
                  </p>
                </div>

                {selectedDisease.image && (
                  <figure className="mb-12">
                    <div className="flex items-center justify-center overflow-hidden rounded-3xl border border-gray-100 bg-gray-50">
                      <img
                        src={selectedDisease.image}
                        alt={t("dis_ui.image_alt", { name: selectedDisease.name })}
                        className="max-h-[440px] w-auto max-w-full object-contain"
                      />
                    </div>
                    {selectedDisease.imageCredit && (
                      <figcaption className="mt-3 text-sm text-gray-500">
                        {t("dis_ui.image_credit")}: {selectedDisease.imageCredit}{" "}
                        <Link to="/tai-lieu" className="font-semibold text-primary hover:underline">{t("dis_ui.image_library")}</Link>
                      </figcaption>
                    )}
                  </figure>
                )}

                {/* Detailed Information Sections */}
                <div className="space-y-12">
                  
                  {/* Pathogen */}
                  <div className="bg-gray-50/50 p-5 md:p-8 rounded-3xl shadow-sm border border-gray-100">
                    <h3 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-3">
                      <span className="w-2 h-8 bg-primary rounded-full"></span>
                      {t("dis_ui.sec_pathogen")}
                    </h3>
                    <p className="text-gray-700 text-[1.1rem] leading-relaxed">
                      {selectedDisease.pathogen}
                    </p>
                  </div>

                  {/* Symptoms */}
                  <div className="bg-gray-50/50 p-5 md:p-8 rounded-3xl shadow-sm border border-gray-100">
                    <h3 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-3">
                      <span className="w-2 h-8 bg-primary rounded-full"></span>
                      {t("dis_ui.sec_symptoms")}
                    </h3>
                    <p className="text-gray-700 text-[1.1rem] leading-relaxed whitespace-pre-line">
                      {selectedDisease.symptoms}
                    </p>
                  </div>

                  {/* Epidemiology */}
                  <div className="bg-gray-50/50 p-5 md:p-8 rounded-3xl shadow-sm border border-gray-100">
                    <h3 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-3">
                      <span className="w-2 h-8 bg-primary rounded-full"></span>
                      {t("dis_ui.sec_epi")}
                    </h3>
                    <p className="text-gray-700 text-[1.1rem] leading-relaxed whitespace-pre-line">
                      {selectedDisease.epidemiology}
                    </p>
                  </div>

                  {/* Management */}
                  <div className="bg-white p-5 md:p-8 rounded-3xl shadow-sm border border-primary/20 bg-gradient-to-br from-white to-primary/5">
                    <h3 className="text-xl font-bold text-primary mb-4 flex items-center gap-3">
                      <span className="w-2 h-8 bg-primary rounded-full"></span>
                      {t("dis_ui.sec_mgm")}
                    </h3>
                    <p className="text-gray-800 text-[1.1rem] leading-relaxed whitespace-pre-line font-medium">
                      {selectedDisease.management}
                    </p>
                    <p className="mt-5 rounded-xl bg-amber-50 px-4 py-3 text-gray-800 leading-relaxed">{t("dis_ui.pesticide_note")}</p>
                  </div>

                  {selectedDisease.sources && (
                    <div className="px-2">
                      <h3 className="font-bold text-gray-900 mb-2">{t("dis_ui.sources")}</h3>
                      <ul className="list-disc pl-5 space-y-1 text-primary">
                        {selectedDisease.sources.map((source) => (
                          <li key={source.url}>
                            <a href={source.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-primary-dark">{source.title}</a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                </div>

              </motion.div>
            ) : (
              <div className="h-full flex items-center justify-center py-32">
                <p className="text-gray-400 text-lg">{t("dis_ui.pls_select")}</p>
              </div>
            )}
          </AnimatePresence>
        </div>
      </section>
    </AnimatedPage>
  );
}
