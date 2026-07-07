import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { LayoutDashboard, Users, Trophy, MessageSquare, Database, BookOpen, User, Sun, Moon, LogOut, Palette, TrendingUp, AlertTriangle, Package, UserCog, BellRing, ShieldCheck, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useState } from 'react';
import actuarLogo from '@/assets/actuar-logo.jpg';
import TechAvatar from '@/components/TechAvatar';
import { isMasterUser } from '@/lib/audit';
import type { UserRole } from '@/types';

type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  roles: readonly UserRole[];
  masterOnly?: boolean;
};

const navItems: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'gerente', 'rh', 'tecnico'] as const },
  { to: '/tecnicos', label: 'Técnicos', icon: Users, roles: ['admin', 'gerente', 'rh'] as const },
  { to: '/ranking', label: 'Ranking', icon: Trophy, roles: ['admin', 'gerente', 'rh', 'tecnico'] as const },
  { to: '/recorrencias', label: 'Recorrências', icon: AlertTriangle, roles: ['admin', 'gerente', 'rh', 'tecnico'] as const },
  { to: '/pecas', label: 'Peças', icon: Package, roles: ['admin', 'gerente', 'rh', 'tecnico'] as const },
  { to: '/feedbacks', label: 'Feedbacks', icon: MessageSquare, roles: ['admin', 'gerente', 'rh', 'tecnico'] as const },
  { to: '/prioritarios', label: 'Prioritários', icon: BellRing, roles: ['admin', 'gerente', 'rh', 'tecnico'] as const },
  { to: '/dados', label: 'Dados', icon: Database, roles: ['admin'] as const },
  { to: '/auditoria', label: 'Auditoria', icon: ShieldCheck, roles: ['admin'] as const, masterOnly: true },
  { to: '/regras', label: 'Regras', icon: BookOpen, roles: ['admin', 'gerente', 'rh', 'tecnico'] as const },
  { to: '/perfil', label: 'Meu Perfil', icon: User, roles: ['tecnico'] as const },
  { to: '/conta', label: 'Minha Conta', icon: UserCog, roles: ['admin', 'gerente', 'rh'] as const },
];

export default function AppSidebar() {
  const { user, logout, theme, toggleTheme, hasRole, accentColor, setAccentColor, accentColors } = useAuth();
  const { pendingExtraPointRequestsCount, getExtraPointRequests, getPriorityTickets, openPriorityTicketsCount } = useData();
  const location = useLocation();
  const [showColors, setShowColors] = useState(false);

  const isReviewer = hasRole(['admin', 'gerente', 'rh']);
  const isTech = user?.role === 'tecnico';
  const myPendingCount = isTech && user
    ? getExtraPointRequests({ techId: user.id, status: 'pendente' }).length
    : 0;
  const myOpenPriorityCount = isTech && user
    ? getPriorityTickets({ techId: user.id, status: 'abertos' }).length
    : 0;

  return (
    <aside className="fixed left-0 top-0 z-40 flex h-screen w-64 flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border">
      <div className="flex items-center gap-3 px-6 py-5 border-b border-sidebar-border">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg overflow-hidden bg-white shrink-0">
          <img src={actuarLogo} alt="Conecta Desk" className="h-full w-full object-contain" />
        </div>
        <div className="min-w-0">
          <h1 className="font-display text-base font-bold text-sidebar-accent-foreground flex items-center gap-1.5">
            Conecta Desk
            <TrendingUp className="h-3.5 w-3.5 text-primary" strokeWidth={3} />
          </h1>
          <p className="text-[10px] text-sidebar-foreground/60">Progresso do Time</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
        {navItems
          .filter(item => hasRole([...item.roles]) && (!item.masterOnly || isMasterUser(user)))
          .map(item => {
            const active = location.pathname === item.to;
            // Badge: gestor vê pendentes em "Dados"; técnico vê pendentes em "Meu Perfil"
            const badge =
              (isReviewer && item.to === '/dados' && pendingExtraPointRequestsCount > 0) ? pendingExtraPointRequestsCount :
              (isReviewer && item.to === '/prioritarios' && openPriorityTicketsCount > 0) ? openPriorityTicketsCount :
              (isTech && item.to === '/prioritarios' && myOpenPriorityCount > 0) ? myOpenPriorityCount :
              (isTech && item.to === '/perfil' && myPendingCount > 0) ? myPendingCount :
              0;
            return (
              <NavLink key={item.to} to={item.to}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-all duration-200',
                  active
                    ? 'bg-sidebar-primary text-sidebar-primary-foreground shadow-lg animate-glow'
                    : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
                )}>
                <item.icon className="h-4 w-4" />
                <span className="flex-1">{item.label}</span>
                {badge > 0 && (
                  <span className="inline-flex items-center justify-center rounded-full bg-warning text-[10px] font-bold text-warning-foreground min-w-5 h-5 px-1.5">
                    {badge}
                  </span>
                )}
              </NavLink>
            );
          })}
      </nav>

      <div className="border-t border-sidebar-border p-3 space-y-2">
        <button onClick={toggleTheme} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent transition-colors">
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          {theme === 'dark' ? 'Tema Claro' : 'Tema Escuro'}
        </button>

        {/* Color picker */}
        <div className="relative">
          <button onClick={() => setShowColors(!showColors)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent transition-colors">
            <Palette className="h-4 w-4" />
            Cor do Tema
          </button>
          {showColors && (
            <div className="absolute bottom-full left-0 mb-1 w-full rounded-lg bg-sidebar-accent border border-sidebar-border p-2 grid grid-cols-4 gap-1.5">
              {accentColors.map(c => (
                <button key={c.name} onClick={() => { setAccentColor(c.hue); setShowColors(false); }}
                  title={c.name}
                  className={cn(
                    'h-7 w-full rounded-md border-2 transition-all hover:scale-110',
                    accentColor === c.hue ? 'border-sidebar-foreground scale-110' : 'border-transparent'
                  )}
                  style={{ backgroundColor: `hsl(${c.hue})` }}
                />
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 px-3 py-2">
          <TechAvatar src={user?.avatar} name={user?.name} size="sm" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-sidebar-accent-foreground truncate">{user?.name}</p>
            <p className="text-[10px] text-sidebar-foreground/60 capitalize">{user?.role}</p>
          </div>
          <button onClick={logout} className="text-sidebar-foreground/60 hover:text-destructive transition-colors">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
