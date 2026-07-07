import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { User, UserRole } from '@/types';
import { api, isLocal as apiIsLocal } from '@/services/api';
import { clearAuditSession, getAuditSessionEndMetadata, logAudit, resetAuditSession } from '@/lib/audit';

const ACCENT_COLORS = [
  { name: 'Azul', hue: '199 89% 48%' },
  { name: 'Verde', hue: '152 69% 41%' },
  { name: 'Rosa', hue: '330 81% 60%' },
  { name: 'Vermelho', hue: '0 72% 51%' },
  { name: 'Roxo', hue: '262 83% 58%' },
  { name: 'Laranja', hue: '25 95% 53%' },
  { name: 'Amarelo', hue: '45 93% 47%' },
  { name: 'Ciano', hue: '168 76% 42%' },
];

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  isAuthenticated: boolean;
  hasRole: (roles: UserRole[]) => boolean;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  accentColor: string;
  setAccentColor: (color: string) => void;
  accentColors: typeof ACCENT_COLORS;
  /** Atualiza o avatar do usuário logado (sincroniza com backend se disponível). */
  updateOwnAvatar: (avatarBase64: string) => Promise<void>;
  /** Troca a senha do usuário logado (sincroniza com backend se disponível). */
  changeOwnPassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; message?: string }>;
  /** Troca o e-mail do usuário logado (exige senha atual; sincroniza com backend). */
  changeOwnEmail: (currentPassword: string, newEmail: string) => Promise<{ ok: boolean; message?: string }>;
  /** True se está usando backend remoto (PHP); false se está em modo offline (localStorage). */
  isRemote: boolean;
}

// Usuários offline (modo dev / sem backend). Em produção (apiIsLocal=false) o login
// SEMPRE passa pela API PHP — este array fica vazio no bundle de produção, garantindo
// que nenhuma credencial seja exposta no JS público.
//
// Em desenvolvimento, as senhas padrão podem ser sobrescritas via variáveis de ambiente:
//   VITE_DEV_ADMIN_PASSWORD, VITE_DEV_GERENTE_PASSWORD, VITE_DEV_RH_PASSWORD
// Caso não definidas, usa fallbacks apenas para facilitar o dev local.
type OfflineUser = User & { password: string };

function buildOfflineUsers(): OfflineUser[] {
  // Em produção: nenhum usuário offline embutido. Login obrigatório via backend.
  if (!import.meta.env.DEV) return [];
  const env = import.meta.env as Record<string, string | undefined>;
  return [
    { id: '1', name: 'Admin Suporte',  email: 'admin@suporte.host',   role: 'admin',   password: env.VITE_DEV_ADMIN_PASSWORD   ?? 'admin123' },
    { id: '2', name: 'Carlos Gerente', email: 'gerente@suporte.host', role: 'gerente', password: env.VITE_DEV_GERENTE_PASSWORD ?? 'gerente123' },
    { id: '3', name: 'Ana RH',         email: 'rh@suporte.host',      role: 'rh',      password: env.VITE_DEV_RH_PASSWORD      ?? 'rh123' },
  ];
}

function loadOfflineUsers(): OfflineUser[] {
  const base = buildOfflineUsers();
  if (base.length === 0) return base;
  try {
    const overrides = JSON.parse(localStorage.getItem('cd_offline_pwd') || '{}') as Record<string, string>;
    return base.map(u => ({ ...u, password: overrides[u.email] ?? u.password }));
  } catch {
    return base;
  }
}

function saveOfflinePassword(email: string, newPassword: string) {
  try {
    const overrides = JSON.parse(localStorage.getItem('cd_offline_pwd') || '{}') as Record<string, string>;
    overrides[email] = newPassword;
    localStorage.setItem('cd_offline_pwd', JSON.stringify(overrides));
  } catch {}
}

const OFFLINE_USERS: OfflineUser[] = loadOfflineUsers();

// Em produção, garante limpeza de qualquer resíduo de senhas offline persistidas
// em sessões antigas — elas não são mais usadas e não devem permanecer no navegador.
if (!import.meta.env.DEV) {
  try { localStorage.removeItem('cd_offline_pwd'); } catch {}
}

const AuthContext = createContext<AuthContextType | null>(null);

function applyAccent(hue: string) {
  document.documentElement.style.setProperty('--primary', hue);
  document.documentElement.style.setProperty('--ring', hue);
  document.documentElement.style.setProperty('--sidebar-primary', hue);
  document.documentElement.style.setProperty('--sidebar-ring', hue);
  document.documentElement.style.setProperty('--chart-1', hue);
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('cd_user') || localStorage.getItem('ppst_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('ppst_theme');
    return (saved as 'light' | 'dark') || 'dark';
  });
  const [accentColor, setAccentColorState] = useState(() => {
    return localStorage.getItem('ppst_accent') || '199 89% 48%';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    applyAccent(accentColor);
  }, [accentColor]);

  // Em modo remoto, valida sessão ao recarregar
  useEffect(() => {
    if (apiIsLocal || !user) return;
    api.me().then(u => {
      const next: User = { id: u.id, name: u.name, email: u.email, role: u.role, avatar: u.avatar };
      setUser(next);
      localStorage.setItem('cd_user', JSON.stringify(next));
    }).catch(() => {
      // token inválido → desloga
      api.clearToken();
      setUser(null);
      localStorage.removeItem('cd_user');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistUser = (u: User | null) => {
    if (u) localStorage.setItem('cd_user', JSON.stringify(u));
    else localStorage.removeItem('cd_user');
  };

  const login = useCallback(async (email: string, password: string): Promise<boolean> => {
    // 1) Tenta API remota (produção)
    if (!apiIsLocal) {
      try {
        const { token, user: u } = await api.login(email, password);
        api.setToken(token);
        const next: User = { id: u.id, name: u.name, email: u.email, role: u.role, avatar: u.avatar };
        resetAuditSession();
        setUser(next);
        persistUser(next);
        // Avisa o DataContext para recarregar o snapshot deste usuário
        window.dispatchEvent(new Event('cd:auth-changed'));
        return true;
      } catch {
        return false;
      }
    }

    // 2) Modo offline: usuários estáticos
    const staticFound = OFFLINE_USERS.find(u => u.email === email && u.password === password);
    if (staticFound) {
      const { password: _, ...userData } = staticFound;
      resetAuditSession();
      setUser(userData);
      persistUser(userData);
      window.dispatchEvent(new Event('cd:auth-changed'));
      return true;
    }

    // 3) Modo offline: técnicos cadastrados via DataContext
    try {
      const dataStr = localStorage.getItem('ppst_data');
      if (dataStr) {
        const data = JSON.parse(dataStr);
        const profiles = data.profiles || {};
        const techEntry = Object.entries(profiles).find(([_, p]: [string, any]) =>
          p.email && p.password && p.email === email && p.password === password
        );
        if (techEntry) {
          const [id, p] = techEntry as [string, any];
          const userData: User = { id, name: p.name, email: p.email, role: 'tecnico', avatar: p.avatar };
          resetAuditSession();
          setUser(userData);
          persistUser(userData);
          window.dispatchEvent(new Event('cd:auth-changed'));
          return true;
        }
      }
    } catch {}

    return false;
  }, []);

  const logout = useCallback(() => {
    if (user) {
      void logAudit('session_end', getAuditSessionEndMetadata('logout'), { user });
    }
    clearAuditSession();
    api.clearToken();
    setUser(null);
    localStorage.removeItem('cd_user');
    localStorage.removeItem('ppst_user');
    // Avisa o DataContext para limpar o estado em memória
    window.dispatchEvent(new Event('cd:logout'));
  }, [user]);

  const hasRole = useCallback((roles: UserRole[]) => {
    return user ? roles.includes(user.role) : false;
  }, [user]);

  const toggleTheme = useCallback(() => {
    setTheme(prev => {
      const next = prev === 'light' ? 'dark' : 'light';
      localStorage.setItem('ppst_theme', next);
      return next;
    });
  }, []);

  const setAccentColor = useCallback((color: string) => {
    setAccentColorState(color);
    localStorage.setItem('ppst_accent', color);
  }, []);

  const updateOwnAvatar = useCallback(async (avatarBase64: string) => {
    if (!user) return;
    if (!apiIsLocal) {
      await api.updateAvatar(avatarBase64);
    }
    // Atualiza também o profile correspondente no DataContext (para refletir
    // no Ranking, perfil do técnico, etc.) — funciona tanto em modo remoto
    // (técnico que loga e troca a própria foto) quanto offline.
    try {
      const dataStr = localStorage.getItem('ppst_data');
      if (dataStr) {
        const data = JSON.parse(dataStr);
        if (data.profiles?.[user.id]) {
          data.profiles[user.id].avatar = avatarBase64;
          localStorage.setItem('ppst_data', JSON.stringify(data));
        }
      }
    } catch {}
    const next = { ...user, avatar: avatarBase64 };
    setUser(next);
    persistUser(next);
    // Notifica DataContext para mesclar o avatar no estado em memória
    window.dispatchEvent(new CustomEvent('cd:avatar-updated', { detail: { userId: user.id, avatar: avatarBase64 } }));
  }, [user]);

  const changeOwnPassword = useCallback(async (currentPassword: string, newPassword: string) => {
    if (!user) return { ok: false, message: 'Não autenticado' };
    if (!apiIsLocal) {
      try {
        await api.changePassword(currentPassword, newPassword);
        return { ok: true };
      } catch (e: any) {
        return { ok: false, message: e?.message || 'Erro ao trocar senha' };
      }
    }
    // Offline: valida no localStorage
    const offlineIdx = OFFLINE_USERS.findIndex(u => u.email === user.email);
    if (offlineIdx >= 0) {
      if (OFFLINE_USERS[offlineIdx].password !== currentPassword) {
        return { ok: false, message: 'Senha atual incorreta' };
      }
      OFFLINE_USERS[offlineIdx].password = newPassword;
      saveOfflinePassword(user.email, newPassword);
      return { ok: true };
    }
    try {
      const dataStr = localStorage.getItem('ppst_data');
      if (dataStr) {
        const data = JSON.parse(dataStr);
        const p = data.profiles?.[user.id];
        if (p) {
          if (p.password !== currentPassword) return { ok: false, message: 'Senha atual incorreta' };
          p.password = newPassword;
          localStorage.setItem('ppst_data', JSON.stringify(data));
          return { ok: true };
        }
      }
    } catch {}
    return { ok: false, message: 'Usuário não encontrado' };
  }, [user]);

  const changeOwnEmail = useCallback(async (currentPassword: string, newEmail: string) => {
    if (!user) return { ok: false, message: 'Não autenticado' };
    const email = newEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, message: 'E-mail inválido.' };
    }
    if (!apiIsLocal) {
      try {
        const r = await api.changeEmail(currentPassword, email);
        const next = { ...user, email: r.email };
        setUser(next);
        persistUser(next);
        return { ok: true };
      } catch (e: any) {
        return { ok: false, message: e?.message || 'Erro ao alterar e-mail' };
      }
    }
    // Offline
    const offlineIdx = OFFLINE_USERS.findIndex(u => u.email === user.email);
    if (offlineIdx >= 0) {
      if (OFFLINE_USERS[offlineIdx].password !== currentPassword) {
        return { ok: false, message: 'Senha atual incorreta' };
      }
      OFFLINE_USERS[offlineIdx].email = email;
      const next = { ...user, email };
      setUser(next);
      persistUser(next);
      return { ok: true };
    }
    try {
      const dataStr = localStorage.getItem('ppst_data');
      if (dataStr) {
        const data = JSON.parse(dataStr);
        const p = data.profiles?.[user.id];
        if (p) {
          if (p.password !== currentPassword) return { ok: false, message: 'Senha atual incorreta' };
          p.email = email;
          localStorage.setItem('ppst_data', JSON.stringify(data));
          const next = { ...user, email };
          setUser(next);
          persistUser(next);
          return { ok: true };
        }
      }
    } catch {}
    return { ok: false, message: 'Usuário não encontrado' };
  }, [user]);

  return (
    <AuthContext.Provider value={{
      user, login, logout, isAuthenticated: !!user, hasRole,
      theme, toggleTheme, accentColor, setAccentColor, accentColors: ACCENT_COLORS,
      updateOwnAvatar, changeOwnPassword, changeOwnEmail, isRemote: !apiIsLocal,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
