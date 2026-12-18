import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../providers/AuthProvider';
import { authError } from './authError';
import './Auth.css';

const Login = () => {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const { login } = useAuth();
  const [demo, setDemo] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/demo-account')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.enabled) setDemo(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const fillDemo = () => {
    setEmail(demo.email);
    setPassword(demo.password);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const formData = new URLSearchParams();
      formData.append('username', email);
      formData.append('password', password);

      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formData.toString()
      });

      const data = await response.json();

      if (response.ok) {
        login(data.access_token);
        navigate('/');
      } else {
        setError(authError(t, response.status, data, 'auth.err_login'));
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
        <h2>{t("auth.login_title")}</h2>
        <p className="auth-subtitle">{t("auth.login_sub")}</p>
        
        {error && <div className="auth-error">{error}</div>}
        
        <form onSubmit={handleSubmit} className="auth-form">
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
            />
            <Link to="/quen-mat-khau" className="auth-forgot-link">{t("auth.forgot_link")}</Link>
          </div>
          
          <button type="submit" className="auth-submit-btn" disabled={isLoading}>
            {isLoading ? '...' : t("auth.btn_login")}
          </button>
        </form>

        {demo && (
          <div className="auth-demo">
            <div className="auth-demo-title">{t("auth.demo_title")}</div>
            <p className="auth-demo-sub">{t("auth.demo_sub")}</p>
            <dl className="auth-demo-creds">
              <dt>{t("auth.email")}</dt>
              <dd>{demo.email}</dd>
              <dt>{t("auth.password")}</dt>
              <dd>{demo.password}</dd>
            </dl>
            <button type="button" className="auth-demo-btn" onClick={fillDemo}>
              {t("auth.demo_fill")}
            </button>
          </div>
        )}

        <div className="auth-footer">
          {t("auth.no_account")} <Link to="/register">{t("auth.register_now")}</Link>
        </div>
      </div>
    </div>
  );
};

export default Login;
