import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

export default function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center gap-4 px-6 pt-32 text-center">
      <p className="text-7xl font-black text-primary">404</p>
      <h1 className="text-3xl font-black text-gray-900">{t('errors.not_found_title')}</h1>
      <p className="text-gray-600 max-w-md">{t('errors.not_found_desc')}</p>
      <div className="flex flex-wrap justify-center gap-3 mt-2">
        <Link to="/" className="px-6 py-3 rounded-full bg-primary text-white font-bold hover:bg-primary-dark transition-colors">
          {t('nav.home')}
        </Link>
        <Link to="/tra-cuu-gen" className="px-6 py-3 rounded-full border border-gray-200 bg-white text-gray-700 font-bold hover:text-primary transition-colors">
          {t('nav.gene_lookup')}
        </Link>
      </div>
    </div>
  );
}
