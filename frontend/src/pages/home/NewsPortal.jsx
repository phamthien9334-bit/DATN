import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FaArrowRightLong, FaArrowUpRightFromSquare, FaPause, FaPlay } from "react-icons/fa6";
import useNews from "../../components/news/useNews";
import { officialDocuments } from "../../data/officialDocuments";
import { linkedOrganizations } from "../../data/linkedOrganizations";
import { cassavaDiseases as viDiseases } from "../../data/cassavaDiseases";
import { cassavaDiseases as enDiseases } from "../../data/cassavaDiseases_en";

const SLIDE_SECONDS = 4;
const FEATURED_COUNT = 5;
// Articles come without pictures, so each one gets a real photo. Disease and
// pest news shows the handbook photo of the problem named in the title, other
// topics show field photos of real varieties.
const TOPIC_IMAGES = {
  genetics: [
    { src: "/images/home/gen-1.webp", variety: "KM 98-5" },
    { src: "/images/home/gen-2.webp", variety: "KM 140" },
  ],
  farming: [
    { src: "/images/home/farm-1.webp", variety: "KM 140" },
    { src: "/images/home/farm-2.webp", variety: "KM 98-5" },
    { src: "/images/home/farm-3.webp", variety: "KM 94" },
  ],
};

// Disease page ids with a photo, matched against the article title in English or Vietnamese.
const PEST_PHOTOS = [
  [/whitefl|bemisia|aleyrod|bọ phấn/i, 14],
  [/mealybug|phenacoccus|rệp sáp/i, 12],
  [/mosaic|\bcmd\b|begomovir|khảm lá/i, 1],
  [/brown streak|\bcbsd\b/i, 2],
  [/witches|phytoplasma|chổi rồng/i, 3],
  [/bacterial blight|xanthomonas|\bcbb\b/i, 4],
  [/brown leaf spot|cercospor/i, 5],
  [/anthracnose|colletotrichum/i, 7],
  [/root rot|phytophthora|fusarium/i, 8],
  [/\bmites?\b|tetranychus|mononychellus|nhện/i, 13],
  [/thrips/i, 15],
  [/hornworm|erinnyis/i, 16],
];
// Policy, market and processing news has no photo of its own.
const FIELD_IMAGES = [...TOPIC_IMAGES.farming, ...TOPIC_IMAGES.genetics];
const pestImage = (id) => ({ src: `/images/diseases/disease-${String(id).padStart(2, "0")}.webp`, disease: id });

const imageFor = (article, index) => {
  if (article.topic === "disease") {
    const match = PEST_PHOTOS.find(([pattern]) => pattern.test(article.title));
    if (match) return pestImage(match[1]);
    // A headline that names no pest gets a field photo, not a guessed disease.
    return FIELD_IMAGES[index % FIELD_IMAGES.length];
  }
  const images = TOPIC_IMAGES[article.topic] ?? FIELD_IMAGES;
  return images[index % images.length];
};

// "Bọ phấn trắng (Whitefly)" -> "Bọ phấn trắng"
const diseaseName = (id, language) => {
  const list = language === "en" ? enDiseases : viDiseases;
  return (list.find((d) => d.id === id)?.name ?? "").replace(/\s*\(.*\)\s*$/, "");
};

// Field photos of the varieties from the shared dataset.
const GALLERY = [
  { src: "/images/home/gallery-1.webp", variety: "KM 94" },
  { src: "/images/home/gallery-2.webp", variety: "KM 98-5" },
  { src: "/images/home/gallery-3.webp", variety: "KM 140" },
  { src: "/images/home/gallery-4.webp", variety: "KM 140" },
  { src: "/images/home/gallery-5.webp", variety: "KM 98-5" },
  { src: "/images/home/gallery-6.webp", variety: "KM 98-5" },
  { src: "/images/home/gallery-7.webp", variety: "KM 94" },
  { src: "/images/home/gallery-8.webp", variety: "KM 94" },
  { src: "/images/home/gallery-9.webp", variety: "KM 94" },
];

const formatDate = (value, language) =>
  new Date(`${value}T00:00:00`).toLocaleDateString(language === "en" ? "en-GB" : "vi-VN");

// Several outlets often report the same event. The home page shows it once:
// two headlines count as one story when most words of the shorter one match.
const words = (title) => new Set(title.toLowerCase().match(/[\p{L}\p{N}]+/gu));
const onePerStory = (articles) => {
  const kept = [];
  for (const article of articles) {
    const own = words(article.title);
    const repeated = kept.some((other) => {
      const shared = [...own].filter((word) => other.words.has(word)).length;
      return shared / Math.min(own.size, other.words.size) >= 0.6;
    });
    if (!repeated) kept.push({ article, words: own });
  }
  return kept.map((entry) => entry.article);
};

// Takes articles in order, but no more than two on the same topic.
const mixTopics = (articles, count) => {
  const used = {};
  return articles
    .filter((article) => (used[article.topic] = (used[article.topic] ?? 0) + 1) <= 2)
    .slice(0, count);
};

// Newest articles, each with a picture.
const pickFeatured = (articles) => {
  const used = {};
  return mixTopics(articles, FEATURED_COUNT)
    .map((article) => {
      const pool = article.topic === "disease" || article.topic === "farming" ? article.topic : "field";
      const index = used[pool] ?? 0;
      used[pool] = index + 1;
      return { ...article, image: imageFor(article, index) };
    });
};

function BlockTitle({ id, children, to, linkLabel }) {
  return (
    <div className="flex items-end justify-between gap-4 border-b-2 border-primary">
      <h2 id={id} className="rounded-t-xl bg-primary px-5 py-2.5 text-base font-bold uppercase tracking-wide text-white shadow-xs">{children}</h2>
      {to && (
        <Link to={to} className="inline-flex items-center gap-2 pb-2 text-sm font-bold text-primary hover:text-primary-dark transition-colors">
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
            lang="vi"
            className="font-semibold text-gray-800 hover:text-primary hover:underline"
          >
            {article.title}
          </a>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="flex h-12 min-w-0 items-center overflow-hidden rounded-full border border-slate-200/90 bg-white shadow-sm">
      <strong className="z-10 flex h-full shrink-0 items-center bg-[#B3402A] px-5 text-sm font-bold text-white">{t("news.ticker")}</strong>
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
      className={`grid overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-lg shadow-slate-900/[0.04] ${count ? "lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]" : ""}`}
    >
      <div className="relative h-[300px] overflow-hidden bg-gray-900 md:h-[420px]">
        {current?.image.disease ? (
          // Handbook photos are small and often upright: show the whole photo over a blurred copy.
          <div key={current.image.src} className="absolute inset-0">
            <img src={current.image.src} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl" />
            <img src={current.image.src} alt="" className="relative mx-auto h-full w-auto max-w-full object-contain" />
          </div>
        ) : (
          <img key={current?.image.src} src={current?.image.src ?? "/images/home/farm-1.webp"} alt="" className="h-full w-full object-cover" />
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/70 to-transparent px-5 pb-5 pt-20 text-white md:px-7 md:pb-6">
          {current ? (
            <>
              <p className="text-sm font-semibold text-[#E9C46A]">
                {t(`news.topics.${current.topic}`)} · <time dateTime={current.published}>{formatDate(current.published, i18n.language)}</time>
                {" "}· {current.journal}
              </p>
              <a href={current.url} target="_blank" rel="noopener noreferrer" className="group mt-2 block">
                <h3 lang="vi" className="line-clamp-3 text-xl font-bold leading-snug group-hover:underline md:text-2xl">{current.title}</h3>
                <span className="mt-3 inline-flex items-center gap-2 text-sm font-bold">
                  {t("news.read")} <FaArrowUpRightFromSquare aria-hidden="true" />
                </span>
              </a>
            </>
          ) : (
            <p className="max-w-2xl text-lg font-semibold leading-relaxed md:text-xl">{t("home.hero_desc")}</p>
          )}
        </div>
        {current && <span className="absolute right-3 top-3 rounded bg-black/60 px-2 py-1 text-xs text-white">{current.image.disease
          ? t("news.photo_pest", { name: diseaseName(current.image.disease, i18n.language) })
          : t("news.photo_of", { variety: current.image.variety })}</span>}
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
                <span lang="vi" className="line-clamp-2 text-sm font-semibold leading-snug">{article.title}</span>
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
  const { domestic } = useNews();
  const articles = onePerStory(domestic);
  const featured = pickFeatured(articles);

  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-32 lg:px-8">
      <h1 className="mb-5 text-2xl font-extrabold leading-tight text-gray-900 md:text-3xl lg:text-4xl tracking-tight">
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
              <img loading="lazy" decoding="async" src="/images/home/intro-field.webp" alt={t("news.intro_alt")} className="h-56 w-full rounded-xl object-cover md:h-full md:max-h-80" />
              <div>
                <h3 className="text-xl font-bold leading-snug text-gray-900 md:text-2xl">{t("home.intro_heading")}</h3>
                <p className="mt-3 text-base md:text-lg leading-relaxed text-gray-700 text-justify">{t("home.intro_p2")}</p>
              </div>
            </div>
          </section>
        </div>

        <aside className="order-4 min-w-0 space-y-8">
          <section aria-labelledby="linked-orgs-heading">
            <BlockTitle id="linked-orgs-heading">{t("linked_orgs.title")}</BlockTitle>
            <p className="mt-3 text-xs text-gray-600">{t("linked_orgs.subheading")}</p>
            <ul className="mt-3 space-y-2.5">
              {linkedOrganizations.map((org) => (
                <li key={org.id}>
                  <a
                    href={org.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center gap-4 rounded-xl border border-slate-200/90 bg-white p-3 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
                  >
                    {/* The name is written beside it, so the logo is decorative. */}
                    <img src={org.logo} alt="" className="h-14 w-20 shrink-0 object-contain" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold leading-snug text-gray-900 group-hover:text-primary">{t(`linked_orgs.${org.id}.name`)}</span>
                      <span className="mt-0.5 block text-xs leading-snug text-gray-600">{t(`linked_orgs.${org.id}.role`)}</span>
                    </span>
                    <FaArrowUpRightFromSquare aria-hidden="true" className="h-3 w-3 shrink-0 text-gray-400 group-hover:text-primary" />
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="documents-heading">
            <BlockTitle id="documents-heading">{t("news.documents")}</BlockTitle>
            <ul className="divide-y divide-dashed divide-gray-300">
              {officialDocuments.map((doc) => {
                const text = doc[i18n.language === "en" ? "en" : "vi"];
                return (
                  <li key={doc.url} className="py-3">
                    <a href={doc.url} target="_blank" rel="noopener noreferrer" className="group block">
                      <span className="block text-sm font-semibold leading-snug text-gray-900 group-hover:text-primary group-hover:underline">{text.title}</span>
                      <span className="mt-1 block text-xs text-gray-600">{doc.number} · {text.date}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>

          <section aria-labelledby="gallery-heading">
            <BlockTitle id="gallery-heading" to="/giong-cay" linkLabel={t("home.gallery_link")}>{t("home.gallery_title")}</BlockTitle>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {GALLERY.map((photo) => (
                <img
                  key={photo.src}
                  src={photo.src}
                  alt={t("news.photo_of", { variety: photo.variety })}
                  title={t("news.photo_of", { variety: photo.variety })}
                  loading="lazy"
                  className="aspect-[4/3] w-full rounded-xl object-cover shadow-2xs hover:scale-[1.03] transition-transform duration-300"
                />
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
