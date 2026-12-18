import PageSkeletonLoader from './PageSkeletonLoader';
import { Outlet } from 'react-router-dom';
import { useAuth } from '../../providers/AuthProvider';

const ProtectedRoute = () => {
  const { loading } = useAuth();

  if (loading) {
    return <PageSkeletonLoader />;
  }

  return <Outlet />;
};

export default ProtectedRoute;
