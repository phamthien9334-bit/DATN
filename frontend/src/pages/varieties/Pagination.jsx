import { useTranslation } from "react-i18next";
import { FaChevronLeft, FaChevronRight } from "react-icons/fa";

// 1 … 4 5 6 … 10 — always first, last and the neighbours of the current page.
function pageItems(page, pageCount) {
  const pages = new Set([1, pageCount, page - 1, page, page + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b);
  const items = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) items.push(p - sorted[i - 1] === 2 ? p - 1 : `gap-${p}`);
    items.push(p);
  });
  return items;
}

export default function Pagination({ page, pageCount, onChange }) {
  const { t } = useTranslation();
  if (pageCount <= 1) return null;

  const arrow =
    "w-10 h-10 flex items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-700 hover:border-primary hover:text-primary disabled:opacity-40 disabled:pointer-events-none transition-colors";

  return (
    <nav className="mt-10 flex items-center justify-center gap-1.5" aria-label={t("var_ui.pagination")}>
      <button type="button" className={arrow} onClick={() => onChange(page - 1)} disabled={page === 1} aria-label={t("var_ui.page_prev")}>
        <FaChevronLeft className="text-sm" />
      </button>
      {pageItems(page, pageCount).map((item) =>
        typeof item === "string" ? (
          <span key={item} className="w-8 text-center text-gray-400" aria-hidden="true">…</span>
        ) : (
          <button
            key={item}
            type="button"
            onClick={() => onChange(item)}
            aria-current={item === page ? "page" : undefined}
            aria-label={t("var_ui.page_n", { n: item })}
            className={`min-w-10 h-10 px-3 rounded-xl text-sm font-semibold tabular-nums transition-colors ${item === page ? "bg-primary text-white" : "text-gray-700 hover:bg-gray-100"}`}
          >
            {item}
          </button>
        ),
      )}
      <button type="button" className={arrow} onClick={() => onChange(page + 1)} disabled={page === pageCount} aria-label={t("var_ui.page_next")}>
        <FaChevronRight className="text-sm" />
      </button>
    </nav>
  );
}
