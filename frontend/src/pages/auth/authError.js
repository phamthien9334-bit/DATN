import i18n from '../../i18n/i18n';

// Server messages are Vietnamese sentences; validation errors arrive as a list.
export const authError = (t, status, data, fallbackKey) => {
  if (status === 429) return t('auth.err_too_many');
  if (status === 422) return t('auth.err_invalid');
  return typeof data?.detail === 'string' && i18n.language === 'vi' ? data.detail : t(fallbackKey);
};
