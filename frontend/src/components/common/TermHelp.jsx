import { useTranslation } from 'react-i18next';

/** Collapsible plain-language explanations of the given terms (guide.terms.*). */
export default function TermHelp({ terms }) {
  const { t } = useTranslation();
  return (
    <details className="mt-4 rounded-xl border border-green-100 bg-green-50/60 px-4 py-3 text-sm">
      <summary className="cursor-pointer font-semibold text-primary">{t("guide.term_help")}</summary>
      <dl className="mt-3 space-y-2.5">
        {terms.map((term) => (
          <div key={term}>
            <dt className="font-semibold text-gray-800">{t(`guide.terms.${term}.name`)}</dt>
            <dd className="text-gray-600 leading-relaxed">{t(`guide.terms.${term}.text`)}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
