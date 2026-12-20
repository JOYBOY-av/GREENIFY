import { useContext } from 'react';
import { AuthContext } from './AuthContext';

export function useAdmin() {
  const { user, login, logout, loading } = useContext(AuthContext);
  return {
    adminUser: user?.role === 'admin' ? user : null,
    adminLogin: login,
    adminLogout: logout,
    loading
  };
}
