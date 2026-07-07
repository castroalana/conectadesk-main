import { Outlet, Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import AppSidebar from './AppSidebar';
import PriorityTicketNotifier from './PriorityTicketNotifier';
import AuditTracker from './AuditTracker';

export default function AppLayout() {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <PriorityTicketNotifier />
      <AuditTracker />
      <main className="ml-64 min-h-screen p-6 animate-fade-in">
        <Outlet />
      </main>
    </div>
  );
}
