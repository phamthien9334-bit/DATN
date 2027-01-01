import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import AnimatedPage from "../../components/common/AnimatedPage";
import PageHeader from "../../components/common/PageHeader";
import NewsCard from "../../components/news/NewsCard";
import useNews from "../../components/news/useNews";

const SECTIONS = ["domestic", "research"];
const TOPICS = ["all", "policy", "market", "disease", "genetics", "farming", "processing", "other"];
const PAGE_SIZE = 12;
const SEEN_KEY = "newsSeenIds";

const readSeen = () => {
  try {
    const ids = JSON.parse(localStorage.getItem(SEEN_KEY));
    return Array.isArray(ids) ? new Set(ids) : null;
  } catch {
    return null;
  }
};

export default function News() {
  const { t, i18n } = useTranslation();
  const { status, articles: research, domestic, updatedAt } = useNews();
  const [section, setSection] = useState("domestic");
  const articles = section === "domestic" ? domestic : research;
  const [topic, setTopic] = useState("all");
  const [visible, setVisible] = useState(PAGE_SIZE);
  // Articles seen on earlier visits. Null on the first visit, when nothing is marked as new.
  const [seen] = useState(readSeen);

  useEffect(() => {
    if (status !== "ready") return;
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify([...domestic, ...research].map((article) => article.id)));
    } catch {
      // Storage is blocked: the page still works, without "new" badges.
    }
  }, [status, domestic, research]);

  const isNew = (article) => seen !== null && !seen.has(article.id);
  const newCount = articles.filter(isNew).length;
  const topics = TOPICS.filter((name) => name === "all" || articles.some((article) => article.topic === name));
  const shown = topic === "all" ? articles : articles.filter((article) => article.topic === topic);

  return (
    <AnimatedPage className="bg-white pb-20">
      <PageHeader eyebrow={t("news.eyebrow")} title={t("news.title")} description={t("news.desc")}>
        {updatedAt && (
          <p className="mt-5 text-sm text-gray-600">
            {t("news.updated", { time: new Date(updatedAt).toLocaleString(i18n.language === "en" ? "en-GB" : "vi-VN", { dateStyle: "short", timeStyle: "short" }) })}
            {newCount > 0 && <strong className="ml-2 text-primary">{t("news.new_count", { total: newCount })}</strong>}
          </p>
        )}
      </PageHeader>

      <div className="max-w-[1600px] mx-auto px-6 lg:px-8 mt-10">
        {status === "loading" && <p role="status" className="py-16 text-center text-gray-500">{t("news.loading")}</p>}
        {status === "error" && <p role="alert" className="py-16 text-center text-gray-700">{t("news.error")}</p>}

        {status === "ready" && (
          <>
            <div role="group" aria-label={t("news.section")} className="flex gap-6 mb-6 border-b border-gray-200">
              {SECTIONS.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={section === name}
                  onClick={() => {
                    setSection(name);
                    setTopic("all");
                    setVisible(PAGE_SIZE);
                  }}
                  className={`-mb-px border-b-2 pb-3 text-base font-bold transition-colors ${
                    section === name ? "border-primary text-primary" : "border-transparent text-gray-600 hover:text-primary"
                  }`}
                >
                  {t(`news.sections.${name}`)}
                </button>
              ))}
            </div>

            <div role="group" aria-label={t("news.filter")} className="flex flex-wrap gap-2 mb-8">
              {topics.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={topic === name}
                  onClick={() => {
                    setTopic(name);
                    setVisible(PAGE_SIZE);
                  }}
                  className={`px-4 py-2 rounded-full text-sm font-semibold transition-colors ${
                    topic === name ? "bg-primary text-white" : "bg-gray-100 text-gray-700 hover:bg-green-50 hover:text-primary"
                  }`}
                >
                  {t(`news.topics.${name}`)}
                </button>
              ))}
            </div>

            <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {shown.slice(0, visible).map((article) => (
                <li key={article.id}><NewsCard article={article} isNew={isNew(article)} /></li>
              ))}
            </ul>

            {shown.length > visible && (
              <div className="mt-10 text-center">
                <button
                  type="button"
                  onClick={() => setVisible(visible + PAGE_SIZE)}
                  className="px-6 py-3 rounded-full bg-primary hover:bg-primary-dark text-white font-semibold transition-colors"
                >
                  {t("news.more")}
                </button>
              </div>
            )}
            <p className="mt-10 text-sm text-gray-500">{t(section === "domestic" ? "news.domestic_source" : "news.source")}</p>
          </>
        )}
      </div>
    </AnimatedPage>
  );
}
