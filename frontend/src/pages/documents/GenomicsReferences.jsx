import { useTranslation } from "react-i18next";
import { FaDna, FaExternalLinkAlt } from "react-icons/fa";
import { GENOMICS_REFERENCES } from "../../data/genomicsReferences";

export default function GenomicsReferences() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language?.startsWith("vi") ? "vi" : "en";

  return (
    <section id="he-gen" aria-labelledby="genomics-refs-title" className="max-w-[1600px] mx-auto px-6 lg:px-8 mt-16 scroll-mt-32">
      <h2 id="genomics-refs-title" className="flex items-center gap-2 text-2xl font-bold text-gray-900">
        <FaDna className="text-primary" aria-hidden="true" /> {t("genomics_refs.title")}
      </h2>
      <p className="mt-2 max-w-3xl text-gray-600 leading-relaxed text-justify">{t("genomics_refs.desc")}</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {GENOMICS_REFERENCES.map((group) => (
          <div key={group.id} className="rounded-3xl border border-gray-200 bg-white p-5 md:p-6 shadow-sm">
            <h3 className="text-lg font-bold text-gray-900">{t(`genomics_refs.group_${group.id}`)}</h3>
            <p className="mt-1 text-sm text-gray-500">{t(`genomics_refs.group_${group.id}_desc`)}</p>
            <ul className="mt-4 space-y-4">
              {group.items.map((item) => (
                <li key={item.url} className="border-t border-gray-100 pt-4 first:border-t-0 first:pt-0">
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">
                    {item.title} <FaExternalLinkAlt className="inline w-3 h-3 align-baseline" aria-hidden="true" />
                  </a>
                  <p className="mt-0.5 text-xs font-semibold uppercase tracking-wide text-gray-500">{item.source}</p>
                  <p className="mt-1 text-sm text-gray-700 leading-relaxed text-justify">{item.note[lang]}</p>
                  {item.free && (
                    <a href={item.free} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-sm font-semibold text-primary-dark hover:underline">
                      {t("genomics_refs.free")}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
