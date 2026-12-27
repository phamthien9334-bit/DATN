import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import AnimatedPage from '../../components/common/AnimatedPage';
import PageHeader from '../../components/common/PageHeader';

const SECTIONS = [
  { id: 'tim-gen', key: 'gene', to: '/tra-cuu-gen?q=MeGBSS1' },
  { id: 'blast', key: 'blast', to: '/blast' },
  { id: 'thiet-ke-moi', key: 'primer', to: '/thiet-ke-moi' },
  { id: 'luu-gen', key: 'workspace', to: '/tra-cuu-gen' },
  { id: 'giong-san', key: 'varieties', to: '/giong-cay' },
  { id: 'benh-san', key: 'diseases', to: '/benh-cay' },
  { id: 'tro-ly-ai', key: 'chat', to: '/tro-chuyen-ai' },
];

const TERMS = ['cds', 'fasta', 'identity', 'cover', 'evalue', 'bit', 'word', 'product', 'tm', 'gc', 'specificity'];

export default function Guide() {
  const { t } = useTranslation();
  const { hash } = useLocation();

  // The page fades in after navigation, so wait for it before jumping to the section.
  useEffect(() => {
    if (!hash) return undefined;
    const timer = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView(), 400);
    return () => clearTimeout(timer);
  }, [hash]);

  return (
    <AnimatedPage className="bg-white pb-20">
      <PageHeader eyebrow={t("guide.eyebrow")} title={t("guide.title")} description={t("guide.desc")} width="max-w-6xl" />

      <div className="max-w-6xl mx-auto px-6 lg:px-8 mt-10 lg:grid lg:grid-cols-[220px_1fr] lg:gap-14">
        <nav aria-label={t("guide.toc")} className="mb-10 lg:mb-0">
          <ul className="lg:sticky lg:top-32 flex flex-wrap lg:flex-col gap-2 text-sm font-semibold">
            {[...SECTIONS, { id: 'thuat-ngu' }].map(({ id, key }) => (
              <li key={id}>
                <a href={`#${id}`} className="block px-3 py-2 rounded-lg bg-gray-50 lg:bg-transparent text-gray-700 hover:text-primary hover:bg-green-50 transition-colors">
                  {key ? t(`guide.${key}.title`) : t("guide.terms_title")}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-14">
          {SECTIONS.map(({ id, key, to }) => {
            const note = t(`guide.${key}.note`, { defaultValue: '' });
            return (
              <section key={id} id={id} className="scroll-mt-32">
                <h2 className="text-2xl font-bold text-gray-900">{t(`guide.${key}.title`)}</h2>
                <ol className="mt-4 space-y-3 list-decimal pl-6 marker:font-bold marker:text-primary text-gray-700 leading-relaxed text-justify">
                  {t(`guide.${key}.steps`, { returnObjects: true }).map((step) => <li key={step}>{step}</li>)}
                </ol>
                {note && <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-gray-700 leading-relaxed text-justify">{note}</p>}
                <Link to={to} className="inline-block mt-5 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold text-sm transition-colors">
                  {t(`guide.${key}.open`)}
                </Link>
              </section>
            );
          })}

          <section id="thuat-ngu" className="scroll-mt-32">
            <h2 className="text-2xl font-bold text-gray-900">{t("guide.terms_title")}</h2>
            <dl className="mt-4 divide-y divide-gray-100 border-y border-gray-100">
              {TERMS.map((term) => (
                <div key={term} className="py-4 sm:grid sm:grid-cols-[200px_1fr] sm:gap-6">
                  <dt className="font-semibold text-gray-900">{t(`guide.terms.${term}.name`)}</dt>
                  <dd className="text-gray-600 leading-relaxed text-justify">{t(`guide.terms.${term}.text`)}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </AnimatedPage>
  );
}
