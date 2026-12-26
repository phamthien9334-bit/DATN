import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";

const ROUTE_META = {
  "/": { titleKey: "nav.home", descKey: "seo.home_desc" },
  "/gioi-thieu": { titleKey: "nav.about", descKey: "seo.about_desc" },
  "/giong-cay": { titleKey: "nav.varieties", descKey: "seo.varieties_desc" },
  "/benh-cay": { titleKey: "nav.diseases", descKey: "seo.diseases_desc" },
  "/tra-cuu-gen": { titleKey: "nav.gene_lookup", descKey: "seo.gene_lookup_desc" },
  "/tro-chuyen-ai": { titleKey: "nav.ai_assistant", descKey: "seo.ai_desc" },
  "/tin-moi": { titleKey: "nav.news", descKey: "seo.news_desc" },
  "/tai-lieu": { titleKey: "nav.documents", descKey: "seo.documents_desc" },
  "/huong-dan": { titleKey: "nav.guide", descKey: "seo.guide_desc" },
  "/lien-he": { titleKey: "nav.contact", descKey: "seo.contact_desc" },
  "/thiet-ke-moi": { titleKey: "gene.tab_primer", descKey: "seo.primer_desc" },
  "/blast": { titleKey: "gene.tab_blast", descKey: "seo.blast_desc" },
  "/dieu-khoan-su-dung": { titleKey: "footer.terms", descKey: "seo.default_desc" },
  "/chinh-sach-bao-mat": { titleKey: "footer.privacy", descKey: "seo.default_desc" },
  "/cai-dat-cookie": { titleKey: "footer.cookies", descKey: "seo.default_desc" },
};

export default function RouteMeta() {
  const { pathname } = useLocation();
  const { t, i18n } = useTranslation();

  useEffect(() => {
    const meta = ROUTE_META[pathname];
    const siteName = t("seo.site_name");
    const pageTitle = meta ? t(meta.titleKey) : t("not_found.title");
    const fullTitle = pathname === "/" ? siteName : `${pageTitle} | Cassava Hub`;
    const description = t(meta?.descKey || "seo.default_desc");

    document.title = fullTitle;
    document.documentElement.lang = i18n.language === "en" ? "en" : "vi";

    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute("content", description);

    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute("content", fullTitle);

    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute("content", description);
  }, [pathname, i18n.language, t]);

  return null;
}
