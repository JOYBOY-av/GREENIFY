import { createContext, useState, useEffect } from 'react';
import api from '../api/axios';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkUser = async () => {
      const token = localStorage.getItem('token') || localStorage.getItem('adminToken');
      localStorage.removeItem('adminToken');
      localStorage.removeItem('adminUser');
      if (token) {
        localStorage.setItem('token', token);
        try {
          const res = await api.get('/auth/me');
          if (localStorage.getItem('token') === token) setUser(res.data);
        } catch {
          if (localStorage.getItem('token') === token) localStorage.removeItem('token');
        }
      }
      setLoading(false);
    };
    checkUser();
  }, []);

  const login = (token, userData) => {
    localStorage.setItem('token', token);
    setUser(userData);
  };

  const logout = () => {
    localStorage.removeItem('token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};
