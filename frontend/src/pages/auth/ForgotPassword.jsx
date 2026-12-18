import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { authError } from './authError';
import './Auth.css';

const ForgotPassword = () => {
  const { t } = useTranslation();
  const [step, setStep] = useState(1); // 1: email, 2: code and new password
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const post = async (path, body, fallbackKey, onOk) => {
    setError('');
    setIsLoading(true);
    try {
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (response.ok) {
        onOk();
      } else {
        setError(authError(t, response.status, data, fallbackKey));
      }
    } catch {
      setError(t('auth.err_connection'));
    } finally {
      setIsLoading(false);
    }
  };

  const requestCode = (e) => {
    e.preventDefault();
    post('/api/auth/forgot-password', { email }, 'auth.err_reset', () => {
      setSuccess(t('auth.reset_code_sent'));
      setStep(2);
    });
  };

  const resetPassword = (e) => {
    e.preventDefault();
    post('/api/auth/reset-password', { email, otp_code: otp, password }, 'auth.err_code', () => {
      setSuccess(t('auth.reset_done'));
      setTimeout(() => navigate('/login'), 2000);
    });
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>{t("auth.reset_title")}</h2>
        <p className="auth-subtitle">
          {step === 1 ? t("auth.reset_sub") : t("auth.verify_sub", { email })}
        </p>

        {error && <div className="auth-error">{error}</div>}
        {success && <div className="auth-success">{success}</div>}

        {step === 1 ? (
          <form onSubmit={requestCode} className="auth-form">
            <div className="form-group">
              <label>{t("auth.email")}</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@email.com"
                required
              />
            </div>
            <button type="submit" className="auth-submit-btn" disabled={isLoading}>
              {isLoading ? '...' : t("auth.btn_send_code")}
            </button>
          </form>
        ) : (
          <form onSubmit={resetPassword} className="auth-form">
            <div className="form-group">
              <label>{t("auth.code_label")}</label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="123456"
                maxLength={6}
                required
                style={{ letterSpacing: '5px', textAlign: 'center', fontSize: '1.2rem' }}
              />
            </div>
            <div className="form-group">
              <label>{t("auth.new_password")}</label>
              <input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
              />
            </div>
            <button type="submit" className="auth-submit-btn" disabled={isLoading}>
              {isLoading ? '...' : t("auth.btn_reset")}
            </button>
            <button
              type="button"
              className="auth-link-btn"
              onClick={() => { setStep(1); setError(''); setSuccess(''); }}
              style={{ marginTop: '10px' }}
            >
              {t("auth.change_email")}
            </button>
          </form>
        )}

        <div className="auth-footer">
          <Link to="/login">{t("auth.back_to_login")}</Link>
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;
