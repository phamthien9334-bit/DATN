import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { FlaskEmblem, Helix } from "../../components/common/ScienceDecor";

const PHOTO_MASK = "radial-gradient(ellipse 60% 70% at 65% 45%, black 35%, transparent 75%)";

export default function ChatHeader() {
  const { t } = useTranslation();
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-green-50 via-green-50/60 to-transparent pt-28 pb-14">
      <Helix className="hidden md:block absolute -left-4 top-16 w-40 h-80 text-primary/10 -rotate-12" />
      <img
        src="/images/var_km94.webp"
        alt=""
        aria-hidden="true"
        className="hidden lg:block absolute right-0 top-0 h-full w-[34%] object-cover opacity-80 pointer-events-none select-none"
        style={{ maskImage: PHOTO_MASK, WebkitMaskImage: PHOTO_MASK }}
      />

      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative max-w-3xl mx-auto px-4 text-center"
      >
        <FlaskEmblem />
        <h1 className="mt-5 text-3xl md:text-5xl font-black text-gray-900 tracking-tight uppercase">
          {t("chat_ai.title_1")} <span className="text-primary">{t("chat_ai.title_2")}</span>
        </h1>
        <p className="mt-3 text-base md:text-lg text-gray-600">{t("chat_ai.subtitle")}</p>
      </motion.div>
    </section>
  );
}
