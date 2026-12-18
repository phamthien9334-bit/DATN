import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const RETRY_DELAY = 5000;

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('access_token'));
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    localStorage.removeItem('access_token');
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    let retryTimer;
    const fetchUser = async () => {
      let response = null;
      try {
        response = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } });
      } catch {
        // Server unreachable: handled below like any other temporary failure.
      }
      if (cancelled) return;
      if (response?.ok) {
        setUser(await response.json());
      } else if (response?.status === 401) {
        logout();
      } else {
        // Keep the session and ask again; only an invalid token signs the user out.
        retryTimer = setTimeout(fetchUser, RETRY_DELAY);
      }
      if (!cancelled) setLoading(false);
    };
    fetchUser();

    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
    };
  }, [token, logout]);

  const login = (newToken) => {
    localStorage.setItem('access_token', newToken);
    setToken(newToken);
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout, loading }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
