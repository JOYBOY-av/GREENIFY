import { useAdmin } from '../context/AdminContext';
import { Navigate } from 'react-router-dom';

export default function AdminRoute({ children }) {
  const { adminUser, loading } = useAdmin();

  if (loading) return null;
  if (!adminUser) {
    return <Navigate to="/admin/login" replace />;
  }
  
  return children;
}
