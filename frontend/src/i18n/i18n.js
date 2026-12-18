import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import translationVI from '../locales/vi/translation.json';
import translationEN from '../locales/en/translation.json';
const resources = {
  vi: {
    translation: translationVI
  },
  en: {
    translation: translationEN
  }
};

const savedLanguage = localStorage.getItem('appLanguage') || 'vi';

i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: savedLanguage, // ngôn ngữ lấy từ bộ nhớ tạm hoặc mặc định
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false // React đã chống XSS mặc định
    }
  });

document.documentElement.lang = savedLanguage;
i18n.on('languageChanged', (language) => {
  document.documentElement.lang = language;
});

export default i18n;
