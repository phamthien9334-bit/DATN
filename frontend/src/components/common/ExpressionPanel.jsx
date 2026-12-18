import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FaLock } from "react-icons/fa";

// The study that produced the tissue expression dataset.
const PAPER_URL = "https://doi.org/10.1111/nph.14443";

export default function ExpressionPanel({ result }) {
  const { t, i18n } = useTranslation();

  if (result.status !== "ok") {
    return (
      <div className="mt-12 w-full max-w-4xl mx-auto p-6 bg-white rounded-2xl border border-gray-200 shadow-sm flex items-center gap-4 text-gray-700">
        <FaLock className="w-5 h-5 shrink-0 text-primary" />
        <p>
          {t(`expression.${result.status}`)}{" "}
          {result.status === "login" && (
            <Link to="/login" className="font-semibold text-primary underline">{t("expression.login_link")}</Link>
          )}
        </p>
      </div>
    );
  }

  const { gene, unit, source, values } = result.data;
  const numbers = values.map((item) => item.value).filter((value) => value !== null);
  const low = Math.min(0, ...numbers);
  const high = Math.max(0, ...numbers);
  const range = high - low || 1;
  const format = (value) => value.toLocaleString(i18n.language, { maximumFractionDigits: 2 });

  return (
    <section className="mt-12 w-full max-w-4xl mx-auto bg-white rounded-3xl p-6 md:p-8 border border-gray-200 shadow-sm" aria-labelledby="expression-heading">
      <p className="inline-block mb-3 px-3 py-1 rounded-full border border-primary/20 bg-primary/5 text-sm font-semibold text-primary">
        {t("expression.badge")}
      </p>
      <h3 id="expression-heading" className="text-2xl font-bold text-gray-900 break-words">{gene}</h3>
      <p className="text-gray-600 mt-1">
        {t("expression.title")}{unit && ` (${unit})`}
      </p>
      <p className="mt-4 mb-6 text-sm leading-relaxed text-gray-600">
        {t("expression.about")}{" "}
        <a href={PAPER_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline">
          {t("expression.paper")}
        </a>
      </p>

      <table className="w-full text-sm md:text-base">
        <thead className="sr-only">
          <tr>
            <th scope="col">{t("expression.tissue")}</th>
            <th scope="col">{t("expression.value")}</th>
          </tr>
        </thead>
        <tbody>
          {values.map(({ tissue, value }) => (
            <tr key={tissue} className="hover:bg-gray-50" title={value === null ? undefined : `${t(`expression.tissues.${tissue}`)}: ${value}`}>
              <th scope="row" className="py-1.5 pr-4 text-left font-medium text-gray-700 w-2/5 md:w-1/3">
                {t(`expression.tissues.${tissue}`)}
              </th>
              <td className="py-1.5">
                <div className="flex items-center gap-3">
                  <div className="relative h-4 flex-1" aria-hidden="true">
                    {value !== null && (
                      <div
                        className={`absolute inset-y-0 bg-primary-light ${value < 0 ? "rounded-l" : "rounded-r"}`}
                        style={{
                          left: `${((Math.min(0, value) - low) / range) * 100}%`,
                          width: `${(Math.abs(value) / range) * 100}%`,
                        }}
                      />
                    )}
                  </div>
                  <span className="w-20 shrink-0 text-right tabular-nums text-gray-900">
                    {value === null ? t("expression.missing") : format(value)}
                  </span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="mt-6 pt-4 border-t border-gray-100 text-sm text-gray-600">{t("expression.note")}</p>
      {source && <p className="mt-2 text-sm text-gray-500">{t("expression.source")}: {source}</p>}
    </section>
  );
}
