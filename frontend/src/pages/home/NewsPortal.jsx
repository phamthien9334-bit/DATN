import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FaArrowRightLong, FaArrowUpRightFromSquare, FaPause, FaPlay } from "react-icons/fa6";
import useNews from "../../components/news/useNews";

const SLIDE_SECONDS = 7;
const FEATURED_COUNT = 5;
// Articles come without pictures, so each topic has its own illustrations.
const TOPIC_IMAGES = {
  disease: ["/images/cat-benh.webp", "/images/about_disease.webp"],
  genetics: ["/images/cat-gen.webp", "/images/about_biology.webp"],
  farming: ["/images/hero-bg.webp", "/images/about_harvest.webp", "/images/hero-bg-2.webp"],
};
const GALLERY = ["km94", "red_petiole", "giant", "flower", "yellow", "farm", "flood", "red", "short"];

const formatDate = (value, language) =>
  new Date(`${value}T00:00:00`).toLocaleDateString(language === "en" ? "en-GB" : "vi-VN");

// Newest articles on the topics growers care about most, each with an illustration.
const pickFeatured = (articles) => {
  const used = {};
  return articles
    .filter((article) => TOPIC_IMAGES[article.topic])
    .slice(0, FEATURED_COUNT)
    .map((article) => {
      const images = TOPIC_IMAGES[article.topic];
      const index = used[article.topic] ?? 0;
      used[article.topic] = index + 1;
      return { ...article, image: images[index % images.length] };
    });
};

function BlockTitle({ id, children, to, linkLabel }) {
  return (
    <div className="flex items-end justify-between gap-4 border-b-2 border-primary">
      <h2 id={id} className="rounded-t-lg bg-primary px-5 py-2.5 text-base font-bold uppercase text-white">{children}</h2>
      {to && (
        <Link to={to} className="inline-flex items-center gap-2 pb-2 text-sm font-bold text-primary hover:text-primary-dark">
          {linkLabel} <FaArrowRightLong aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

function Ticker({ articles }) {
  const { t } = useTranslation();
  const [paused, setPaused] = useState(false);
  // The list is drawn twice so the loop has no gap. Only the first copy is read aloud or focusable.
  const copy = (hidden) => (
    <ul aria-hidden={hidden || undefined} className="flex shrink-0">
      {articles.map((article) => (
        <li key={article.id} className="shrink-0 pr-12">
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            tabIndex={hidden ? -1 : undefined}
            lang="en"
            className="font-semibold text-gray-800 hover:text-primary hover:underline"
          >
            {article.title}
          </a>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="flex h-12 min-w-0 items-center overflow-hidden rounded-lg border border-gray-200 bg-white">
      <strong className="z-10 flex h-full shrink-0 items-center bg-[#B3402A] px-4 text-sm text-white">{t("news.ticker")}</strong>
      <div className={`news-ticker min-w-0 flex-1 overflow-hidden pl-4 ${paused ? "is-paused" : ""}`}>
        <div className="news-ticker-track flex w-max whitespace-nowrap text-sm">
          {copy(false)}
          {copy(true)}
        </div>
      </div>
      <button
        type="button"
        onClick={() => setPaused(!paused)}
        aria-label={t(paused ? "news.ticker_play" : "news.ticker_pause")}
        className="flex h-full w-11 shrink-0 items-center justify-center border-l border-gray-200 text-gray-600 transition-colors hover:text-primary"
      >
        {paused ? <FaPlay className="h-3 w-3" /> : <FaPause className="h-3 w-3" />}
      </button>
    </div>
  );
}

function Featured({ articles }) {
  const { t, i18n } = useTranslation();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = articles.length;

  useEffect(() => {
    if (paused || count < 2) return undefined;
    const timer = setTimeout(() => setActive((active + 1) % count), SLIDE_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [active, paused, count]);

  // While loading, or if news is unavailable, the frame introduces the site instead.
  const current = articles[active];

  return (
    <section
      aria-label={t("news.featured")}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`grid overflow-hidden rounded-xl bg-white shadow-md ${count ? "lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]" : ""}`}
    >
      <div className="relative h-[300px] overflow-hidden bg-gray-900 md:h-[420px]">
        <img key={current?.image} src={current?.image ?? "/images/hero-bg.webp"} alt="" className="h-full w-full object-cover" />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/70 to-transparent px-5 pb-5 pt-20 text-white md:px-7 md:pb-6">
          {current ? (
            <>
              <p className="text-sm font-semibold text-[#E9C46A]">
                {t(`news.topics.${current.topic}`)} · <time dateTime={current.published}>{formatDate(current.published, i18n.language)}</time>
                {current.preprint && <> · {t("news.preprint")}</>}
              </p>
              <a href={current.url} target="_blank" rel="noopener noreferrer" className="group mt-2 block">
                <h3 lang="en" className="line-clamp-3 text-xl font-bold leading-snug group-hover:underline md:text-2xl">{current.title}</h3>
                <span className="mt-3 inline-flex items-center gap-2 text-sm font-bold">
                  {t("news.read")} <FaArrowUpRightFromSquare aria-hidden="true" />
                </span>
              </a>
            </>
          ) : (
            <p className="max-w-2xl text-lg font-semibold leading-relaxed md:text-xl">{t("home.hero_desc")}</p>
          )}
        </div>
        {current && <span className="absolute right-3 top-3 rounded bg-black/60 px-2 py-1 text-xs text-white">{t("news.illustration")}</span>}
      </div>

      {count > 0 && (
        <ul className="flex flex-col divide-y divide-gray-200 bg-gray-100">
          {articles.map((article, index) => (
            <li key={article.id} className="flex flex-1">
              <button
                type="button"
                aria-pressed={index === active}
                onClick={() => setActive(index)}
                className={`flex w-full items-center px-5 py-3 text-left transition-colors ${
                  index === active ? "bg-primary text-white" : "text-gray-800 hover:bg-green-50"
                }`}
              >
                <span lang="en" className="line-clamp-2 text-sm font-semibold leading-snug">{article.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** First screen of the home page, laid out like a news portal. `search` is the site search form. */
export default function NewsPortal({ search }) {
  const { t, i18n } = useTranslation();
  const { articles } = useNews();
  const featured = pickFeatured(articles);
  const featuredIds = new Set(featured.map((article) => article.id));
  const others = articles.filter((article) => !featuredIds.has(article.id)).slice(0, 4);

  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-28 lg:px-8">
      <h1 className="mb-5 text-2xl font-black leading-tight text-gray-900 md:text-3xl">
        {t("home.hero_title_1")} <span className="text-primary">{t("home.hero_title_2")}</span> & <span className="text-primary">{t("home.hero_title_3")}</span>
      </h1>

      <div className="grid gap-x-8 gap-y-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 xl:order-2">{search}</div>
        <div className="min-w-0 xl:order-1">{articles.length > 0 && <Ticker articles={articles.slice(0, 5)} />}</div>

        <div className="order-3 min-w-0 space-y-8">
          <Featured articles={featured} />

          <section aria-labelledby="intro-heading">
            <BlockTitle id="intro-heading" to="/gioi-thieu" linkLabel={t("home.btn_details")}>{t("home.intro_label")}</BlockTitle>
            <div className="mt-5 grid gap-6 md:grid-cols-[280px_minmax(0,1fr)]">
              <img src="/images/intro.webp" alt={t("gd.alt_farmer")} className="h-56 w-full rounded-xl object-cover md:h-full md:max-h-80" />
              <div>
                <h3 className="text-xl font-bold leading-snug text-gray-900 md:text-2xl">{t("home.intro_heading")}</h3>
                <p className="mt-3 leading-relaxed text-gray-700">{t("home.intro_p2")}</p>
              </div>
            </div>
          </section>
        </div>

        <aside className="order-4 min-w-0 space-y-8">
          {others.length > 0 && (
            <section aria-labelledby="other-news-heading">
              <BlockTitle id="other-news-heading" to="/tin-moi" linkLabel={t("news.view_all")}>{t("news.others")}</BlockTitle>
              <ul className="divide-y divide-dashed divide-gray-300">
                {others.map((article) => (
                  <li key={article.id} className="py-3">
                    <a href={article.url} target="_blank" rel="noopener noreferrer" className="group block">
                      <span lang="en" className="line-clamp-2 text-sm font-semibold leading-snug text-gray-900 group-hover:text-primary group-hover:underline">{article.title}</span>
                      <span className="mt-1 block text-xs text-gray-600">
                        <time dateTime={article.published}>{formatDate(article.published, i18n.language)}</time> · {t(`news.topics.${article.topic}`)}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="gallery-heading">
            <BlockTitle id="gallery-heading" to="/giong-cay" linkLabel={t("home.gallery_link")}>{t("home.gallery_title")}</BlockTitle>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {GALLERY.map((name) => (
                <img key={name} src={`/images/var_${name}.webp`} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-md object-cover" />
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
