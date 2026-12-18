import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { authError } from './authError';
import './Auth.css';

const Register = () => {
  const { t } = useTranslation();
  const [step, setStep] = useState(1); // 1: Email/Pass, 2: OTP
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await response.json();
      if (response.ok) {
        setSuccess(t('auth.code_sent'));
        setStep(2);
      } else {
        setError(authError(t, response.status, data, 'auth.err_register'));
      }
    } catch {
      setError(t('auth.err_connection'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp_code: otp, password })
      });

      const data = await response.json();
      if (response.ok) {
        setSuccess(t('auth.verified'));
        setTimeout(() => navigate('/login'), 2000);
      } else {
        setError(authError(t, response.status, data, 'auth.err_code'));
      }
    } catch {
      setError(t('auth.err_connection'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>{step === 1 ? t("auth.register_title") : t("auth.verify_title")}</h2>
        <p className="auth-subtitle">
          {step === 1 
            ? t("auth.register_sub") 
            : t("auth.verify_sub", { email })}
        </p>
        
        {error && <div className="auth-error">{error}</div>}
        {success && <div className="auth-success">{success}</div>}
        
        {step === 1 ? (
          <form onSubmit={handleRegister} className="auth-form">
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
            
            <div className="form-group">
              <label>{t("auth.password")}</label>
              <input 
                type="password" 
                value={password} 
                onChange={(e) => setPassword(e.target.value)} 
                placeholder="••••••••"
                required 
                minLength={6}
              />
            </div>
            
            <button type="submit" className="auth-submit-btn" disabled={isLoading}>
              {isLoading ? '...' : t("auth.btn_register")}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="auth-form">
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
                style={{letterSpacing: '5px', textAlign: 'center', fontSize: '1.2rem'}}
              />
            </div>
            <button type="submit" className="auth-submit-btn" disabled={isLoading}>
              {isLoading ? '...' : t("auth.btn_verify")}
            </button>
            <button 
              type="button" 
              className="auth-link-btn" 
              onClick={() => { setStep(1); setError(''); setSuccess(''); }}
              style={{marginTop: '10px'}}
            >
              {t("auth.change_email")}
            </button>
          </form>
        )}
        
        {step === 1 && (
          <div className="auth-footer">
            {t("auth.has_account")} <Link to="/login">{t("auth.login_now")}</Link>
          </div>
        )}
      </div>
    </div>
  );
};

export default Register;
