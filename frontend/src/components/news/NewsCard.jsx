import { useTranslation } from "react-i18next";
import { FaArrowUpRightFromSquare } from "react-icons/fa6";

const TOPIC_STYLES = {
  disease: "bg-orange-50 text-orange-800",
  genetics: "bg-teal-50 text-teal-800",
  processing: "bg-amber-50 text-amber-800",
  farming: "bg-green-50 text-green-800",
  policy: "bg-indigo-50 text-indigo-800",
  market: "bg-sky-50 text-sky-800",
  other: "bg-gray-100 text-gray-700",
};

export default function NewsCard({ article, isNew = false }) {
  const { t, i18n } = useTranslation();
  const date = new Date(`${article.published}T00:00:00`).toLocaleDateString(i18n.language === "en" ? "en-GB" : "vi-VN");

  return (
    <article className="premium-card rounded-2xl bg-white p-6 h-full flex flex-col">
      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
        {isNew && <span className="px-2.5 py-1 rounded-full bg-primary text-white">{t("news.new_badge")}</span>}
        <span className={`px-2.5 py-1 rounded-full ${TOPIC_STYLES[article.topic] || TOPIC_STYLES.other}`}>
          {t(`news.topics.${article.topic}`)}
        </span>
        {article.preprint && <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-700">{t("news.preprint")}</span>}
        {article.open_access && <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-700">{t("news.open_access")}</span>}
      </div>
      <h3 lang={article.lang ?? "en"} className="mt-4 text-lg font-bold text-gray-900 leading-snug">{article.title}</h3>
      <p className="mt-2 text-sm text-gray-500">
        <time dateTime={article.published}>{date}</time>
        {article.journal && <> · <span lang={article.lang ?? "en"}>{article.journal}</span></>}
      </p>
      {article.summary && <p lang="en" className="mt-3 text-gray-600 leading-relaxed line-clamp-4 text-justify">{article.summary}</p>}
      <a
        href={article.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${t("news.read")}: ${article.title}`}
        className="mt-auto pt-5 inline-flex items-center gap-2 self-start font-semibold text-primary hover:text-primary-dark"
      >
        {t("news.read")} <FaArrowUpRightFromSquare className="w-3.5 h-3.5" />
      </a>
    </article>
  );
}
