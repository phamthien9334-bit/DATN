import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from "react-i18next";
import PageHeader from '../../components/common/PageHeader';

export default function CookieSettings() {
  const { t } = useTranslation();
  const [activeSection, setActiveSection] = useState('c1');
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
          <div className="sticky top-28 bg-white rounded-3xl p-5 md:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-gray-100">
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
