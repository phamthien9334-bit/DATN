import { Suspense, lazy, useState, useRef, useEffect } from "react";
import PageSkeletonLoader from "../common/PageSkeletonLoader";
import ChatWidget from "../common/ChatWidget";
import { Outlet, Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion, AnimatePresence } from "framer-motion";
import { RiMailFill, RiPhoneFill, RiArrowDownSLine, RiMenu3Fill, RiSearchLine } from "react-icons/ri";
import { partners } from "../../data/partners";
import logoCompact from "../../assets/brand/logo-compact.svg";
import logoMark from "../../assets/brand/logo-mark.svg";
import logoFullDark from "../../assets/brand/logo-full-dark.svg";

const CommandPalette = lazy(() => import("../common/CommandPalette"));

function FlagIcon({ code, className = "w-5 h-5" }) {
  if (code === "en") {
    return (
      <svg viewBox="0 0 60 30" className={`${className} rounded-full object-cover border border-gray-200`} aria-hidden="true">
        <clipPath id="gb-flag"><rect width="60" height="30" rx="15" /></clipPath>
        <g clipPath="url(#gb-flag)">
          <rect width="60" height="30" fill="#012169" />
          <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
          <path d="M0,0 L60,30 M60,0 L0,30" stroke="#C8102E" strokeWidth="3" />
          <path d="M30,0 V30 M0,15 H60" stroke="#fff" strokeWidth="10" />
          <path d="M30,0 V30 M0,15 H60" stroke="#C8102E" strokeWidth="6" />
        </g>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 60 40" className={`${className} rounded-full object-cover border border-gray-200`} aria-hidden="true">
      <rect width="60" height="40" fill="#DA251D" />
      <polygon fill="#FFFF00" points="30,8 33.5,18.5 44.5,18.5 35.5,25 39,35.5 30,29 21,35.5 24.5,25 15.5,18.5 26.5,18.5" />
    </svg>
  );
}

export default function Layout() {
  const location = useLocation();
  const { t, i18n } = useTranslation();

  const [isLangOpen, setIsLangOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const langRef = useRef(null);
  const libraryRef = useRef(null);

  const languages = [
    { code: "vi", label: "Tiếng Việt" },
    { code: "en", label: "English" }
  ];

  const currentLang = languages.find(l => l.code === i18n.language) || languages[0];

  const changeLanguage = (code) => {
    i18n.changeLanguage(code);
    localStorage.setItem('appLanguage', code);
    setIsLangOpen(false);
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (langRef.current && !langRef.current.contains(event.target)) {
        setIsLangOpen(false);
      }
      if (libraryRef.current && !libraryRef.current.contains(event.target)) {
        setIsLibraryOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setIsLibraryOpen(false);
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setIsCommandOpen((open) => !open);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Moving to another page closes the menu.
  useEffect(() => setIsLibraryOpen(false), [location.pathname, location.hash]);

  const navItems = [
    { label: t("nav.home"), path: "/" },
    { label: t("nav.about"), path: "/gioi-thieu" },
    { label: t("nav.varieties"), path: "/giong-cay" },
    { label: t("nav.diseases"), path: "/benh-cay" },
    { label: t("nav.gene_lookup"), path: "/tra-cuu-gen" },
    {
      label: t("nav.library"),
      children: [
        { label: t("nav.news"), path: "/tin-moi" },
        { label: t("nav.documents"), path: "/tai-lieu" },
        { label: t("nav.genomics_docs"), path: "/tai-lieu", hash: "#he-gen" },
        { label: t("nav.guide"), path: "/huong-dan" },
      ],
    },
    { label: t("nav.contact"), path: "/lien-he" },
  ];

  const isChildActive = (child) =>
    location.pathname === child.path && (child.hash ? location.hash === child.hash : location.hash !== "#he-gen");

  return (
    <div className="min-h-screen relative font-sans flex flex-col global-bg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white focus:shadow-lg"
      >
        {t("a11y.skip_to_content")}
      </a>
      <ChatWidget />

      {/* Floating Glass Pill Header (International Portal Navigation) */}
      <header className="fixed left-0 right-0 top-3.5 sm:top-4 z-50 flex justify-center px-3 sm:px-5 pointer-events-none">
        <div className="pointer-events-auto flex w-full max-w-[1680px] items-center justify-between rounded-full border border-white/90 bg-white/92 backdrop-blur-xl px-4 sm:px-6 lg:px-7 py-2.5 shadow-[0_10px_36px_-6px_rgba(15,23,42,0.10),0_2px_10px_-2px_rgba(44,76,59,0.07)] ring-1 ring-slate-900/[0.06]">
          <Link to="/" className="flex items-center shrink-0 transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98]">
            <picture>
              <source media="(min-width: 640px)" srcSet={logoCompact} />
              <img src={logoMark} alt="Cassava Hub" className="h-9 sm:h-10 w-auto" />
            </picture>
          </Link>
          
          {/* Mobile Action Buttons */}
          <div className="flex items-center gap-1.5 xl:hidden">
            <button
              type="button"
              aria-label={t("cmd.title")}
              className="p-2.5 rounded-full text-slate-600 hover:bg-emerald-50 hover:text-primary active:scale-95 transition-all"
              onClick={() => setIsCommandOpen(true)}
            >
              <RiSearchLine className="w-5 h-5" />
            </button>
            <button 
              aria-label="Toggle menu"
              className="p-2.5 rounded-full text-slate-600 hover:bg-emerald-50 hover:text-primary active:scale-95 transition-all"
              onClick={() => setIsMobileMenuOpen(true)}
            >
              <RiMenu3Fill className="w-6 h-6" />
            </button>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden xl:flex items-center gap-1 ml-4 whitespace-nowrap">
            {navItems.map((item) => {
              if (item.children) {
                const isGroupActive = item.children.some(isChildActive);
                return (
                  <div
                    key={item.label}
                    ref={libraryRef}
                    className="relative"
                    onMouseEnter={() => setIsLibraryOpen(true)}
                    onMouseLeave={() => setIsLibraryOpen(false)}
                  >
                    <button
                      type="button"
                      aria-haspopup="menu"
                      aria-expanded={isLibraryOpen}
                      onClick={() => setIsLibraryOpen((open) => !open)}
                      className={`tab-pill-btn flex items-center gap-1 px-3.5 2xl:px-4 py-2 rounded-full text-[15px] font-semibold ${
                        isGroupActive
                          ? "text-white"
                          : "text-slate-600 hover:bg-emerald-50/95 hover:text-primary"
                      }`}
                    >
                      {isGroupActive && (
                        <motion.span
                          layoutId="nav-active-pill"
                          transition={{ type: "spring", stiffness: 440, damping: 30 }}
                          className="absolute inset-0 rounded-full bg-gradient-to-r from-primary-dark via-primary to-primary-light shadow-md shadow-primary/30 -z-10"
                        />
                      )}
                      <span>{item.label}</span>
                      <RiArrowDownSLine className={`w-4 h-4 transition-transform duration-200 ${isLibraryOpen ? "rotate-180" : ""}`} />
                    </button>
                    <AnimatePresence>
                      {isLibraryOpen && (
                        <motion.div
                          role="menu"
                          initial={{ opacity: 0, y: 10, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 6, scale: 0.96 }}
                          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                          className="absolute left-0 top-full pt-2.5 z-50"
                        >
                          <div className="w-64 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/98 backdrop-blur-xl p-2 shadow-2xl shadow-slate-900/12">
                            {item.children.map((child) => (
                              <Link
                                key={child.label}
                                role="menuitem"
                                to={{ pathname: child.path, hash: child.hash || "" }}
                                className={`block rounded-xl px-4 py-2.5 text-[14.5px] font-semibold transition-all duration-150 ${
                                  isChildActive(child)
                                    ? "bg-primary text-white shadow-sm shadow-primary/25"
                                    : "text-slate-700 hover:bg-emerald-50 hover:text-primary hover:translate-x-1"
                                }`}
                              >
                                {child.label}
                              </Link>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              }
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`tab-pill-btn px-3.5 2xl:px-4 py-2 rounded-full text-[15px] font-semibold ${
                    isActive
                      ? "text-white"
                      : "text-slate-600 hover:bg-emerald-50/95 hover:text-primary"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="nav-active-pill"
                      transition={{ type: "spring", stiffness: 440, damping: 30 }}
                      className="absolute inset-0 rounded-full bg-gradient-to-r from-primary-dark via-primary to-primary-light shadow-md shadow-primary/30 -z-10"
                    />
                  )}
                  <span>{item.label}</span>
                </Link>
              );
            })}
            
            {/* Quick Command Palette Trigger (Ctrl+K) */}
            <button
              type="button"
              onClick={() => setIsCommandOpen(true)}
              aria-label={t("cmd.title")}
              title={`${t("cmd.title")} (Ctrl+K)`}
              className="tab-pill-btn ml-2 flex items-center gap-2 rounded-full border border-slate-200/90 bg-slate-50/90 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-primary/40 hover:bg-emerald-50/70 hover:text-primary shadow-2xs"
            >
              <RiSearchLine className="h-4 w-4" aria-hidden="true" />
              <kbd className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-500">Ctrl K</kbd>
            </button>

            {/* Custom Language Switcher */}
            <div className="relative ml-2 pl-2 2xl:ml-3 2xl:pl-3 border-l border-slate-200" ref={langRef}>
              <button
                onClick={() => setIsLangOpen(!isLangOpen)}
                className="tab-pill-btn flex items-center gap-2 px-3 py-1.5 rounded-full border border-slate-200/90 bg-white hover:bg-emerald-50/60 hover:border-primary/40 shadow-2xs group"
              >
                <FlagIcon code={currentLang.code} />
                <span className="text-sm font-bold text-gray-700 uppercase">{currentLang.code}</span>
                <RiArrowDownSLine className={`text-gray-500 transition-transform duration-300 ${isLangOpen ? 'rotate-180' : ''}`} />
              </button>

              <AnimatePresence>
                {isLangOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    transition={{ duration: 0.2 }}
                    className="absolute right-0 mt-2 w-40 bg-white/95 backdrop-blur-md rounded-2xl shadow-xl border border-gray-100 py-1.5 z-50 overflow-hidden"
                  >
                    {languages.map((lang) => (
                      <button
                        key={lang.code}
                        onClick={() => changeLanguage(lang.code)}
                        className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
                          i18n.language === lang.code
                            ? "bg-primary/10 text-primary font-bold"
                            : "text-gray-700 hover:bg-gray-50 font-medium"
                        }`}
                      >
                        <FlagIcon code={lang.code} />
                        <span>{lang.label}</span>
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </nav>
        </div>
      </header>

      {/* Mobile Menu Dropdown */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/40 backdrop-blur-sm z-30 xl:hidden"
            />
            {/* Drawer */}
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.25 }}
              className="fixed top-22 left-4 right-4 bg-white/96 backdrop-blur-xl rounded-3xl shadow-2xl border border-slate-200/80 p-6 z-40 xl:hidden overflow-hidden max-h-[calc(100vh-104px)] overflow-y-auto"
            >
              <div className="flex flex-col gap-2">
                {navItems.map((item) => {
                  if (item.children) {
                    return (
                      <div key={item.label} className="mt-2">
                        <p className="px-4 pb-1 text-xs font-bold uppercase tracking-wide text-gray-500">{item.label}</p>
                        {item.children.map((child) => (
                          <Link
                            key={child.label}
                            to={{ pathname: child.path, hash: child.hash || "" }}
                            onClick={() => setIsMobileMenuOpen(false)}
                            className={`ml-2 px-4 py-2.5 rounded-2xl text-base font-bold transition-all flex items-center ${
                              isChildActive(child) ? "bg-primary text-white shadow-md shadow-primary/20" : "text-gray-700 hover:bg-gray-50 hover:text-primary"
                            }`}
                          >
                            {child.label}
                          </Link>
                        ))}
                      </div>
                    );
                  }
                  const isActive = location.pathname === item.path;
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={`px-4 py-3 rounded-2xl text-base font-bold transition-all flex items-center justify-between ${
                        isActive
                          ? "bg-primary text-white shadow-md shadow-primary/20"
                          : "text-gray-700 hover:bg-gray-50 hover:text-primary"
                      }`}
                    >
                      <span>{item.label}</span>
                      {isActive && <span className="w-2 h-2 rounded-full bg-white animate-pulse"></span>}
                    </Link>
                  );
                })}
              </div>

              {/* Mobile language */}
              <div className="mt-6 pt-6 border-t border-gray-100 flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-3">
                  {languages.map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => changeLanguage(lang.code)}
                      className={`flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold border transition-colors ${
                        currentLang.code === lang.code
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-gray-200 text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      <FlagIcon code={lang.code} />
                      {lang.label}
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main id="main-content" className="flex-grow">
        <Suspense fallback={<PageSkeletonLoader />}>
          <Outlet />
        </Suspense>
      </main>

      {isCommandOpen && (
        <Suspense fallback={null}>
          <CommandPalette open={isCommandOpen} onClose={() => setIsCommandOpen(false)} />
        </Suspense>
      )}

      {/* Footer */}
      <footer className="relative z-10 bg-slate-900 text-slate-300 pt-16 pb-36 mt-20">
        <div className="max-w-[1600px] mx-auto px-6 lg:px-8 grid grid-cols-1 md:grid-cols-12 gap-12 lg:gap-8">
          
          {/* Col 1: Brand & Desc */}
          <div className="col-span-1 md:col-span-12 lg:col-span-4">
            <Link to="/" className="inline-block mb-6">
              <img src={logoFullDark} alt="Cassava Hub" loading="lazy" decoding="async" className="w-full max-w-sm h-auto" />
            </Link>
            <p className="text-slate-400 max-w-md leading-relaxed text-base text-justify">
              {t("footer.desc")}
            </p>
          </div>

          {/* Col 2: Khám Phá */}
          <div className="col-span-1 md:col-span-4 lg:col-span-2 lg:ml-8">
            <h4 className="text-white font-bold mb-6 text-xl">{t("footer.explore")}</h4>
            <ul className="space-y-4">
              <li><Link to="/giong-cay" className="hover:text-white transition-colors flex items-center gap-2 text-lg">{t("nav.varieties")}</Link></li>
              <li><Link to="/benh-cay" className="hover:text-white transition-colors flex items-center gap-2 text-lg">{t("nav.diseases")}</Link></li>
              <li><Link to="/tra-cuu-gen" className="hover:text-white transition-colors flex items-center gap-2 text-lg">{t("nav.gene_lookup")}</Link></li>
              <li><Link to="/tro-chuyen-ai" className="hover:text-white transition-colors flex items-center gap-2 text-lg">{t("nav.ai_assistant")}</Link></li>
              <li><Link to="/tai-lieu" className="hover:text-white transition-colors flex items-center gap-2 text-lg">{t("nav.documents")}</Link></li>
            </ul>
          </div>

          {/* Col 3: Về Chúng Tôi */}
          <div className="col-span-1 md:col-span-4 lg:col-span-2">
            <h4 className="text-white font-bold mb-6 text-xl">{t("footer.about_us")}</h4>
            <ul className="space-y-4">
              <li><Link to="/gioi-thieu" className="hover:text-white transition-colors flex items-center gap-2 text-lg">{t("nav.about")}</Link></li>
              <li><Link to="/huong-dan" className="hover:text-white transition-colors flex items-center gap-2 text-lg">{t("guide.title")}</Link></li>
              <li><Link to="/lien-he" className="hover:text-white transition-colors flex items-center gap-2 text-lg">{t("nav.contact")}</Link></li>
              <li><Link to="/chinh-sach-bao-mat" className="hover:text-white transition-colors flex items-center gap-2 text-lg">{t("footer.privacy_policy")}</Link></li>
              <li><Link to="/dieu-khoan-su-dung" className="hover:text-white transition-colors flex items-center gap-2 text-lg">{t("footer.terms_of_use")}</Link></li>
            </ul>
          </div>

          {/* Col 4: Contact */}
          <div className="col-span-1 md:col-span-4 lg:col-span-4">
            <h4 className="text-white font-bold mb-6 text-xl">{t("nav.contact")}</h4>
            <ul className="space-y-3">
              <li className="flex items-start gap-3">
                <RiMailFill className="w-6 h-6 text-green-400 shrink-0 mt-0.5" />
                <span className="text-lg">contact@cassavahub.vn</span>
              </li>
              <li className="flex items-center gap-3">
                <RiPhoneFill className="w-6 h-6 text-green-400 shrink-0" />
                <span className="text-lg">+84 076 316 618</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Partners */}
        <div className="max-w-[1600px] mx-auto px-6 lg:px-8 mt-16 pt-10 border-t border-slate-800">
          <h4 className="text-slate-400 font-semibold text-sm uppercase tracking-wider text-center lg:text-left mb-6">
            {t("footer.partners")}
          </h4>
          <ul className="flex flex-wrap justify-center lg:justify-start items-center gap-4">
            {partners.map((partner) => (
              <li key={partner.id}>
                <a
                  href={partner.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t(partner.nameKey)}
                  className="flex items-center justify-center h-20 w-40 px-4 py-2.5 rounded-xl bg-white shadow-sm hover:shadow-lg hover:shadow-primary/20 hover:-translate-y-0.5 transition-all duration-300"
                >
                  <img
                    src={partner.logo}
                    alt={t(partner.nameKey)}
                    loading="lazy"
                    className="max-h-full max-w-full object-contain"
                  />
                </a>
              </li>
            ))}
          </ul>
        </div>

        {/* Bottom bar */}
        <div className="max-w-[1600px] mx-auto px-6 lg:px-8 mt-10 pt-8 border-t border-slate-800 flex flex-col md:flex-row justify-between items-center gap-4 text-slate-500">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-center sm:text-left">
            <p className="text-base">{t("footer.copyright")}</p>
            <span className="inline-flex items-center rounded-full border border-slate-700 bg-slate-800/80 px-3 py-0.5 font-mono text-xs text-slate-300">
              Ref: Manihot esculenta v8.1 (GCF_001659605.2)
            </span>
          </div>
          <div className="flex gap-8 text-base">
            <Link to="/chinh-sach-bao-mat" className="hover:text-white transition-colors">{t("footer.privacy_policy")}</Link>
            <Link to="/dieu-khoan-su-dung" className="hover:text-white transition-colors">{t("footer.terms_of_use")}</Link>
            <Link to="/cai-dat-cookie" className="hover:text-white transition-colors">{t("cookie.title")}</Link>
          </div>
        </div>
      </footer>

    </div>
  );
}
