import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from "react-i18next";
import PageHeader from '../../components/common/PageHeader';
import { FaCheckCircle } from 'react-icons/fa';

export default function CookieSettings() {
  const { t } = useTranslation();
  const [activeSection, setActiveSection] = useState('c1');
  const [isSaved, setIsSaved] = useState(false);

  // States for toggle buttons
  const [performanceCookie, setPerformanceCookie] = useState(true);
  const [functionalCookie, setFunctionalCookie] = useState(true);
  const [thirdPartyCookie, setThirdPartyCookie] = useState(false);

  const sections = useMemo(() => [
    { id: 'c1', title: t("cookie.c1_title") },
    { id: 'c2', title: t("cookie.c2_title") },
    { id: 'c3', title: t("cookie.c3_title") },
    { id: 'c4', title: t("cookie.c4_title") },
    { id: 'c5', title: t("cookie.c5_title") }
  ], [t]);

  useEffect(() => {
    const handleScroll = () => {
      const sectionElements = sections.map(s => document.getElementById(s.id));
      const scrollPosition = window.scrollY + 200;

      for (let i = sectionElements.length - 1; i >= 0; i--) {
        if (sectionElements[i] && sectionElements[i].offsetTop <= scrollPosition) {
          setActiveSection(sections[i].id);
          break;
        }
      }
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, [sections]);

  const scrollToSection = (id) => {
    const element = document.getElementById(id);
    if (element) {
      window.scrollTo({
        top: element.offsetTop - 100,
        behavior: 'smooth'
      });
    }
  };

  const handleSave = () => {
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  const handleAcceptAll = () => {
    setPerformanceCookie(true);
    setFunctionalCookie(true);
    setThirdPartyCookie(true);
    handleSave();
  };

  return (
    <div className="min-h-screen pb-24 font-sans">
      <PageHeader
        eyebrow={t("cookie.subtitle")}
        title={t("cookie.title")}
        description={t("cookie.last_updated")}
      />
      <div className="max-w-[1600px] mx-auto px-6 lg:px-8 pt-10 flex flex-col lg:flex-row gap-10">
        
        {/* Sidebar / Table of Contents */}
        <aside className="w-full lg:w-1/4 hidden lg:block shrink-0">
          <div className="sticky top-6 bg-white rounded-3xl p-5 md:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-gray-100">
            <h3 className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-6">{t("cookie.toc")}</h3>
            <ul className="space-y-4">
              {sections.map((section) => (
                <li key={section.id}>
                  <button
                    onClick={() => scrollToSection(section.id)}
                    className={`text-left w-full transition-colors text-base font-medium ${
                      activeSection === section.id
                        ? "text-primary translate-x-2"
                        : "text-gray-500 hover:text-gray-900"
                    } transition-all duration-300`}
                  >
                    {section.title}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* Main Content */}
        <div className="w-full lg:w-3/4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="prose prose-lg prose-gray max-w-none prose-headings:font-black prose-headings:text-gray-900 prose-p:text-gray-600 prose-p:leading-relaxed prose-a:text-primary hover:prose-a:text-primary-dark prose-li:text-gray-600 bg-white p-6 md:p-12 rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-gray-100">
              
              <section id="c1" className="scroll-mt-8 not-first:mt-12">
                <h2 className="text-2xl md:text-3xl mt-0 mb-4">{t("cookie.c1_title")}</h2>
                <p dangerouslySetInnerHTML={{ __html: t("cookie.c1_desc") }}></p>
              </section>

              <section id="c2" className="scroll-mt-8 not-first:mt-12">
                <h2 className="text-2xl md:text-3xl mt-0 mb-4">{t("cookie.c2_title")}</h2>
                <p dangerouslySetInnerHTML={{ __html: t("cookie.c2_desc_p1") }}></p>
                <ul>
                  <li dangerouslySetInnerHTML={{ __html: t("cookie.c2_desc_l1") }}></li>
                  <li dangerouslySetInnerHTML={{ __html: t("cookie.c2_desc_l2") }}></li>
                  <li dangerouslySetInnerHTML={{ __html: t("cookie.c2_desc_l3") }}></li>
                </ul>

                {/* Toggles UI (Interactive part) */}
                <div className="mt-10 p-5 md:p-8 bg-gray-50 rounded-3xl border border-gray-200 not-prose">
                  <div className="space-y-6">
                    
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-gray-900 text-lg">Cookie Thiết Yếu (Essential)</h4>
                        <p className="text-sm text-gray-500 mt-1">Bắt buộc cho hoạt động của website.</p>
                      </div>
                      <div className="relative inline-block w-12 h-6 rounded-full bg-primary/50 cursor-not-allowed">
                        <span className="absolute left-1 top-1 w-4 h-4 rounded-full bg-white transition-transform transform translate-x-6"></span>
                      </div>
                    </div>

                    <hr className="border-gray-200" />

                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-gray-900 text-lg">Cookie Hiệu Suất (Performance)</h4>
                        <p className="text-sm text-gray-500 mt-1">Hỗ trợ đo lường tốc độ và lưu lượng tải trang.</p>
                      </div>
                      <button onClick={() => setPerformanceCookie(!performanceCookie)} className={`relative inline-block w-12 h-6 rounded-full transition-colors duration-300 ${performanceCookie ? 'bg-primary' : 'bg-gray-300'}`}>
                        <span className={`absolute left-1 top-1 w-4 h-4 rounded-full bg-white transition-transform duration-300 ${performanceCookie ? 'translate-x-6' : 'translate-x-0'}`}></span>
                      </button>
                    </div>

                    <hr className="border-gray-200" />

                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-gray-900 text-lg">Cookie Chức Năng (Functional)</h4>
                        <p className="text-sm text-gray-500 mt-1">Ghi nhớ các cài đặt cá nhân như ngôn ngữ hiển thị.</p>
                      </div>
                      <button onClick={() => setFunctionalCookie(!functionalCookie)} className={`relative inline-block w-12 h-6 rounded-full transition-colors duration-300 ${functionalCookie ? 'bg-primary' : 'bg-gray-300'}`}>
                        <span className={`absolute left-1 top-1 w-4 h-4 rounded-full bg-white transition-transform duration-300 ${functionalCookie ? 'translate-x-6' : 'translate-x-0'}`}></span>
                      </button>
                    </div>

                    <hr className="border-gray-200" />

                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-gray-900 text-lg">Cookie Bên Thứ Ba (Third-party)</h4>
                        <p className="text-sm text-gray-500 mt-1">Chia sẻ dữ liệu cho mục đích phân tích (Google Analytics).</p>
                      </div>
                      <button onClick={() => setThirdPartyCookie(!thirdPartyCookie)} className={`relative inline-block w-12 h-6 rounded-full transition-colors duration-300 ${thirdPartyCookie ? 'bg-primary' : 'bg-gray-300'}`}>
                        <span className={`absolute left-1 top-1 w-4 h-4 rounded-full bg-white transition-transform duration-300 ${thirdPartyCookie ? 'translate-x-6' : 'translate-x-0'}`}></span>
                      </button>
                    </div>

                  </div>

                  <div className="mt-8 flex flex-wrap gap-4 items-center">
                    <button onClick={handleAcceptAll} className="px-6 py-3 bg-primary text-white rounded-xl font-bold hover:bg-primary-dark transition-colors">
                      {t("cookie.btn_accept_all")}
                    </button>
                    <button onClick={handleSave} className="px-6 py-3 bg-white text-primary border border-primary/30 rounded-xl font-bold hover:bg-green-50 transition-colors flex items-center gap-2">
                      {t("cookie.btn_save_pref")}
                      {isSaved && <FaCheckCircle className="text-primary" />}
                    </button>
                  </div>
                </div>
              </section>

              <section id="c3" className="scroll-mt-8 not-first:mt-12">
                <h2 className="text-2xl md:text-3xl mt-0 mb-4">{t("cookie.c3_title")}</h2>
                <p dangerouslySetInnerHTML={{ __html: t("cookie.c3_desc") }}></p>
              </section>

              <section id="c4" className="scroll-mt-8 not-first:mt-12">
                <h2 className="text-2xl md:text-3xl mt-0 mb-4">{t("cookie.c4_title")}</h2>
                <p dangerouslySetInnerHTML={{ __html: t("cookie.c4_desc") }}></p>
              </section>

              <section id="c5" className="scroll-mt-8 not-first:mt-12">
                <h2 className="text-2xl md:text-3xl mt-0 mb-4">{t("cookie.c5_title")}</h2>
                <p dangerouslySetInnerHTML={{ __html: t("cookie.c5_desc") }}></p>
              </section>

            </div>
          </motion.div>
        </div>

      </div>
    </div>
  );
}
