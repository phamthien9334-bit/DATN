import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";

// Floating shortcut to the AI assistant, shown in the bottom right corner.
export default function ChatWidget() {
  const { pathname } = useLocation();
  const { t } = useTranslation();

  // The chat page is the assistant itself.
  if (pathname === "/tro-chuyen-ai") return null;

  // The gene lookup page already has a button in the corner, so sit above it.
  const position = pathname === "/tra-cuu-gen" ? "bottom-20 md:bottom-28" : "bottom-4 md:bottom-6";

  return (
    <Link
      to="/tro-chuyen-ai"
      aria-label={t("botchat.bot_tooltip")}
      title={t("botchat.bot_tooltip")}
      className={`group fixed right-3 md:right-6 z-30 flex flex-col items-center ${position}`}
    >
      <img
        src="/images/mascot.webp"
        alt=""
        width={442}
        height={480}
        className="h-20 w-auto md:h-32 drop-shadow-xl transition-transform duration-200 group-hover:-translate-y-1 group-hover:scale-105"
      />
      <span className="relative -mt-2 whitespace-nowrap rounded-full bg-green-600 px-3 py-1 text-xs md:text-sm font-bold text-white shadow-lg group-hover:bg-green-700">
        {t("botchat.chat_now")}
      </span>
    </Link>
  );
}
