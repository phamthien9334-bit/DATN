import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { LuArrowRight, LuMessageCircle, LuSend } from "react-icons/lu";
import { FlaskEmblem, Helix } from "../../components/common/ScienceDecor";

const CHAT_PATH = "/tro-chuyen-ai";
const PHOTO_MASK = "radial-gradient(ellipse 65% 75% at 70% 50%, black 30%, transparent 75%)";

export default function AiCta() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [question, setQuestion] = useState("");

  const openChat = (text) => {
    const q = text.trim();
    navigate(q ? `${CHAT_PATH}?q=${encodeURIComponent(q)}` : CHAT_PATH);
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-100px" }}
      transition={{ duration: 0.6 }}
      className="max-w-[1600px] mx-auto px-6 lg:px-8 mt-32 mb-10"
    >
      <div className="relative overflow-hidden rounded-[2.5rem] border border-emerald-100 bg-gradient-to-br from-emerald-50/90 via-white to-green-50/70 px-6 py-14 md:px-12 md:py-20 shadow-xl shadow-emerald-900/[0.06]">
        <Helix className="hidden md:block absolute -left-6 top-6 w-40 h-80 text-primary/10 -rotate-12 pointer-events-none" />
        <img
          src="/images/home/cta-root.webp"
          alt=""
          aria-hidden="true"
          className="hidden lg:block absolute right-0 top-0 h-full w-[30%] object-cover opacity-70 pointer-events-none select-none"
          style={{ maskImage: PHOTO_MASK, WebkitMaskImage: PHOTO_MASK }}
        />

        <div className="relative max-w-3xl mx-auto text-center">
          <FlaskEmblem />
          <h2 className="mt-6 text-2xl md:text-3xl lg:text-4xl font-extrabold text-slate-900 tracking-tight">
            {t("home.cta_heading_1")} <span className="text-primary">{t("home.cta_heading_2")}</span>
          </h2>
          <p className="mt-4 text-lg md:text-xl text-slate-600 leading-relaxed">{t("home.cta_subheading")}</p>

          <form
            onSubmit={(e) => { e.preventDefault(); openChat(question); }}
            className="mt-9 flex items-center gap-2 rounded-full border border-slate-200/90 bg-white p-2 pl-5 text-left shadow-lg shadow-slate-900/[0.06] focus-within:border-primary/60 focus-within:ring-4 focus-within:ring-primary/12 transition-all"
          >
            <LuMessageCircle className="w-6 h-6 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="h-6 w-px shrink-0 bg-slate-200" aria-hidden="true" />
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={t("chat_ai.placeholder_short")}
              aria-label={t("chat_ai.placeholder_short")}
              className="min-w-0 flex-1 bg-transparent px-2 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              aria-label={t("home.btn_chat_ai")}
              title={t("home.btn_chat_ai")}
              className="w-12 h-12 shrink-0 flex items-center justify-center rounded-full bg-primary text-white shadow-md shadow-primary/30 hover:bg-primary-dark active:scale-95 transition-all"
            >
              <LuSend className="w-5 h-5 -translate-x-px translate-y-px" />
            </button>
          </form>

          <Link
            to={CHAT_PATH}
            className="group mt-8 inline-flex items-center gap-2 font-bold text-primary hover:text-primary-dark transition-colors"
          >
            {t("home.btn_chat_ai")}
            <LuArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </motion.section>
  );
}
