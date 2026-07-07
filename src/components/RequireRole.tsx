import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { UserRole } from '@/types';

/**
 * Guarda de rota baseada em papel do usuário.
 *
 * Usado em <Route element={<RequireRole roles={['admin']} />}> para evitar que
 * usuários autenticados em outros perfis acessem páginas privilegiadas digitando
 * a URL diretamente. A barra lateral já oculta os links, mas a checagem
 * server-side (no PHP) e esta camada client garantem dupla proteção.
 *
 * Importante: a autorização real continua sendo enforced no backend PHP — esta
 * guarda é apenas UX/defense-in-depth para esconder telas não autorizadas.
 */
export default function RequireRole({ roles }: { roles: UserRole[] }) {
  const { user, hasRole } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!hasRole(roles)) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
