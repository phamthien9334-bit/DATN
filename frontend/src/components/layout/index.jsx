import { useState, useRef, useEffect } from "react";
import { Outlet, Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion, AnimatePresence } from "framer-motion";
import { RiLeafFill, RiMailFill, RiPhoneFill, RiFacebookCircleFill, RiTwitterXFill, RiLinkedinFill, RiYoutubeFill, RiArrowDownSLine, RiMenu3Fill, RiCloseFill } from "react-icons/ri";
import { useAuth } from "../../providers/AuthProvider";
import { partners } from "../../data/partners";

export default function Layout() {
  const location = useLocation();
  const { t, i18n } = useTranslation();
  const { user, logout } = useAuth();

  const [isLangOpen, setIsLangOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const langRef = useRef(null);

  const languages = [
    { code: "vi", label: "Tiếng Việt", flag: "https://flagcdn.com/w40/vn.png" },
    { code: "en", label: "English", flag: "https://flagcdn.com/w40/gb.png" }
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
    };
    document.addEventListener("mousedown", handleClickOutside);
    
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const navItems = [
    { label: t("nav.home"), path: "/" },
    { label: t("nav.about"), path: "/gioi-thieu" },
    { label: t("nav.varieties"), path: "/giong-cay" },
    { label: t("nav.diseases"), path: "/benh-cay" },
    { label: t("nav.gene_lookup"), path: "/tra-cuu-gen" },
    { label: t("nav.ai_assistant"), path: "/tro-chuyen-ai" },
    { label: t("nav.contact"), path: "/lien-he" },
  ];

  return (
    <div className="min-h-screen relative font-sans flex flex-col global-bg">
      {/* Header */}
      <header className="absolute left-0 right-0 z-50 flex justify-center px-4 top-6">
        <div className="flex items-center justify-between w-full max-w-[1920px] bg-white/95 backdrop-blur-md rounded-full shadow-[0_8px_30px_rgb(0,0,0,0.08)] px-5 md:px-8 py-3 border border-white/20">
          <Link to="/" className="text-xl md:text-2xl font-black text-primary tracking-wider flex items-center gap-2">
            <RiLeafFill className="w-6 h-6 md:w-7 md:h-7" />
            <span className="hidden sm:inline">CASSAVA HUB</span>
          </Link>
          
          {/* Mobile Menu Button */}
          <button 
            className="md:hidden p-2 text-gray-600 hover:text-primary transition-colors"
            onClick={() => setIsMobileMenuOpen(true)}
          >
            <RiMenu3Fill className="w-6 h-6" />
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center space-x-1">
            {navItems.map((item) => (
              <Link
                key={item.path}
                to={item.path}
                className={`px-5 py-2.5 rounded-full font-semibold transition-all duration-300 ${
                  location.pathname === item.path
                    ? "bg-primary text-white shadow-md shadow-primary/30"
                    : "text-gray-600 hover:bg-green-50 hover:text-primary"
                }`}
              >
                {item.label}
              </Link>
            ))}
            
            {/* Auth Buttons */}
            <div className="flex items-center ml-4 pl-4 border-l border-gray-200">
              {user ? (
                <div className="flex items-center gap-3">
                  <div className="flex flex-col text-right">
                    <span className="text-sm font-bold text-gray-800">{user.email.split('@')[0]}</span>
                    <span className="text-xs text-primary font-semibold uppercase">{user.role}</span>
                  </div>
                  <button 
                    onClick={logout}
                    className="px-4 py-2 rounded-full text-sm font-semibold text-red-600 hover:bg-red-50 border border-transparent hover:border-red-100 transition-all duration-300"
                  >
                    {t("auth.logout")}
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Link 
                    to="/login"
                    className="px-4 py-2 rounded-full text-sm font-semibold text-gray-700 hover:text-primary hover:bg-gray-50 transition-all duration-300"
                  >
                    {t("auth.login_title")}
                  </Link>
                  <Link 
                    to="/register"
                    className="px-4 py-2 rounded-full text-sm font-semibold bg-primary text-white hover:bg-green-600 shadow-md shadow-primary/20 transition-all duration-300"
                  >
                    {t("auth.register_title")}
                  </Link>
                </div>
              )}
            </div>
            
            {/* Custom Language Switcher */}
            <div className="relative ml-2" ref={langRef}>
              <button
                onClick={() => setIsLangOpen(!isLangOpen)}
                className="flex items-center gap-2 px-3 py-2 rounded-full border border-gray-200 bg-white hover:bg-gray-50 hover:border-primary/50 transition-all duration-300 shadow-sm group"
              >
                <img src={currentLang.flag} alt={currentLang.label} className="w-5 h-5 rounded-full object-cover border border-gray-100 shadow-sm" />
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
                        <img src={lang.flag} alt={lang.label} className="w-5 h-5 rounded-full object-cover border border-gray-100 shadow-sm" />
                        <span>{lang.label}</span>
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Mobile Menu Button */}
            <div className="flex items-center lg:hidden ml-1">
              <button
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="p-2.5 rounded-2xl text-gray-600 hover:text-primary hover:bg-gray-100 transition-colors"
                aria-label="Toggle menu"
              >
                {isMobileMenuOpen ? <RiCloseFill className="w-6 h-6" /> : <RiMenu3Fill className="w-6 h-6" />}
              </button>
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
              className="fixed inset-0 bg-black/40 backdrop-blur-sm z-30 lg:hidden"
            />
            {/* Drawer */}
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.25 }}
              className="fixed top-20 left-4 right-4 bg-white/95 backdrop-blur-xl rounded-3xl shadow-2xl border border-gray-100 p-6 z-40 lg:hidden overflow-hidden max-h-[calc(100vh-100px)] overflow-y-auto"
            >
              <div className="flex flex-col gap-2">
                {navItems.map((item) => {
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

              {/* Mobile Auth & Lang */}
              <div className="mt-6 pt-6 border-t border-gray-100 flex flex-col gap-4">
                {user ? (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-2xl">
                      <div className="w-10 h-10 rounded-full bg-primary/20 text-primary font-bold flex items-center justify-center">
                        {user.email?.[0]?.toUpperCase() || "U"}
                      </div>
                      <div className="flex flex-col">
                        <span className="font-bold text-gray-900 text-sm">{user.email.split('@')[0]}</span>
                        <span className="text-xs text-primary font-semibold uppercase">{user.role}</span>
                      </div>
                    </div>
                    <button 
                      onClick={() => {
                        logout();
                        setIsMobileMenuOpen(false);
                      }}
                      className="w-full py-3 rounded-xl text-sm font-bold text-red-600 bg-red-50 hover:bg-red-100 transition-colors"
                    >
                      {t("auth.logout")}
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <Link 
                      to="/login"
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="py-3 rounded-xl text-sm font-bold text-gray-700 bg-white border border-gray-200 text-center hover:text-primary transition-colors"
                    >
                      {t("auth.login_title")}
                    </Link>
                    <Link 
                      to="/register"
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="py-3 rounded-xl text-sm font-bold bg-primary text-white text-center hover:bg-primary-dark transition-colors shadow-md shadow-primary/20"
                    >
                      {t("auth.register_title")}
                    </Link>
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-grow">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="relative z-10 bg-slate-900 text-slate-300 py-16 mt-20">
        <div className="max-w-[1920px] mx-auto px-6 lg:px-8 grid grid-cols-1 md:grid-cols-12 gap-12 lg:gap-8">
          
          {/* Col 1: Brand & Desc */}
          <div className="col-span-1 md:col-span-12 lg:col-span-4">
            <Link to="/" className="text-3xl font-black text-white tracking-wider flex items-center gap-2 mb-6">
              <RiLeafFill className="w-8 h-8 text-primary" />
              CASSAVA HUB
            </Link>
            <p className="text-slate-400 mb-8 max-w-md leading-relaxed text-lg text-justify">
              {t("footer.desc")}
            </p>
            <div className="flex gap-4">
              <a href="#" className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center hover:bg-primary hover:text-white transition-all"><RiFacebookCircleFill className="w-5 h-5"/></a>
              <a href="#" className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center hover:bg-primary hover:text-white transition-all"><RiTwitterXFill className="w-5 h-5"/></a>
              <a href="#" className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center hover:bg-primary hover:text-white transition-all"><RiLinkedinFill className="w-5 h-5"/></a>
              <a href="#" className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center hover:bg-primary hover:text-white transition-all"><RiYoutubeFill className="w-5 h-5"/></a>
            </div>
          </div>

          {/* Col 2: Khám Phá */}
          <div className="col-span-1 md:col-span-4 lg:col-span-2 lg:ml-8">
            <h4 className="text-white font-bold mb-6 text-xl">{t("footer.explore")}</h4>
            <ul className="space-y-4">
              <li><Link to="/giong-cay" className="hover:text-primary transition-colors flex items-center gap-2 text-lg">{t("footer.varieties")}</Link></li>
              <li><Link to="/benh-cay" className="hover:text-primary transition-colors flex items-center gap-2 text-lg">{t("footer.diseases_manual")}</Link></li>
              <li><Link to="/tra-cuu-gen" className="hover:text-primary transition-colors flex items-center gap-2 text-lg">{t("footer.gene_db")}</Link></li>
              <li><Link to="/" className="hover:text-primary transition-colors flex items-center gap-2 text-lg">{t("footer.image_recognition")}</Link></li>
            </ul>
          </div>

          {/* Col 3: Về Chúng Tôi */}
          <div className="col-span-1 md:col-span-4 lg:col-span-2">
            <h4 className="text-white font-bold mb-6 text-xl">{t("footer.about_us")}</h4>
            <ul className="space-y-4">
              <li><Link to="/gioi-thieu" className="hover:text-primary transition-colors flex items-center gap-2 text-lg">{t("footer.project_intro")}</Link></li>
              <li><Link to="/lien-he" className="hover:text-primary transition-colors flex items-center gap-2 text-lg">{t("footer.contact_collab")}</Link></li>
              <li><Link to="/chinh-sach-bao-mat" className="hover:text-primary transition-colors flex items-center gap-2 text-lg">{t("footer.privacy_policy")}</Link></li>
              <li><Link to="/dieu-khoan-su-dung" className="hover:text-primary transition-colors flex items-center gap-2 text-lg">{t("footer.terms_of_use")}</Link></li>
            </ul>
          </div>

          {/* Col 4: Newsletter & Contact */}
          <div className="col-span-1 md:col-span-4 lg:col-span-4">
            <h4 className="text-white font-bold mb-6 text-xl">{t("footer.newsletter")}</h4>
            <p className="text-slate-400 mb-4 text-lg">{t("footer.newsletter_desc")}</p>
            <form className="flex mb-8" onSubmit={(e) => e.preventDefault()}>
              <input type="email" placeholder={t("footer.email_placeholder")} className="bg-slate-800 text-white px-5 py-3.5 rounded-l-lg focus:outline-none focus:ring-1 focus:ring-primary w-full text-lg" />
              <button type="submit" className="bg-primary hover:bg-primary-dark px-6 py-3.5 rounded-r-lg font-bold transition-colors text-white text-lg">{t("footer.send")}</button>
            </form>
            <ul className="space-y-3">
              <li className="flex items-start gap-3">
                <RiMailFill className="w-6 h-6 text-primary shrink-0 mt-0.5" />
                <span className="text-lg">contact@cassavahub.vn</span>
              </li>
              <li className="flex items-center gap-3">
                <RiPhoneFill className="w-6 h-6 text-primary shrink-0" />
                <span className="text-lg">+84 076 316 618</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Partners */}
        <div className="max-w-[1920px] mx-auto px-6 lg:px-8 mt-16 pt-10 border-t border-slate-800">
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
        <div className="max-w-[1920px] mx-auto px-6 lg:px-8 mt-10 pt-8 border-t border-slate-800 flex flex-col md:flex-row justify-between items-center gap-4 text-slate-500">
          <p className="text-lg">{t("footer.copyright")}</p>
          <div className="flex gap-8 text-lg">
            <Link to="/chinh-sach-bao-mat" className="hover:text-white transition-colors">{t("footer.privacy_policy")}</Link>
            <Link to="/dieu-khoan-su-dung" className="hover:text-white transition-colors">{t("footer.terms_of_use")}</Link>
            <Link to="/cai-dat-cookie" className="hover:text-white transition-colors">Cookie Settings</Link>
          </div>
        </div>
      </footer>

    </div>
  );
}
