/**
 * API Service Layer — Conecta Desk
 *
 * Conversa com o backend PHP em `/api/` na raiz do domínio (https://conectadesk.cloud/api/*.php).
 *
 * Como funciona:
 *  - Em produção, usa caminho relativo `api` que resolve a partir do BASE do Vite ("/").
 *    Resultado: chamadas vão para https://conectadesk.cloud/api/login.php etc.
 *  - Em desenvolvimento (sem backend), `isLocal` = true e o AuthContext cai no fluxo offline.
 *  - Pode ser sobrescrito por VITE_API_BASE_URL se algum dia rodar em outro host.
 */

import type { AuditLogEntry } from '@/types';

const RAW_BASE = import.meta.env.VITE_API_BASE_URL?.trim() || '';
// Em produção (cPanel): caminho relativo ao BASE do app → "api"
// Em dev: vazio → AuthContext usa fallback localStorage
const API_BASE_URL = RAW_BASE || (import.meta.env.PROD ? 'api' : '');

export const isLocal = !API_BASE_URL;

export const apiBaseUrl = API_BASE_URL;

function tokenHeader(): Record<string, string> {
  const t = localStorage.getItem('cd_token');
  return t ? { Authorization: `Bearer ${t}` } : {};
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  if (isLocal) throw new Error('API_OFFLINE');
  const url = `${API_BASE_URL}/${endpoint.replace(/^\//, '')}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...tokenHeader(),
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { message: text }; }
  if (!res.ok) {
    throw new Error(data?.message || `Erro ${res.status}`);
  }
  return data as T;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'gerente' | 'rh' | 'tecnico';
  avatar?: string;
}

export const api = {
  isLocal,

  // ---- Auth ----
  login: (email: string, password: string) =>
    request<{ token: string; user: AuthUser }>('login.php', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<AuthUser>('me.php'),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: true }>('change_password.php', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  updateAvatar: (avatarBase64: string) =>
    request<{ ok: true; avatar: string }>('avatar.php', {
      method: 'POST',
      body: JSON.stringify({ avatar: avatarBase64 }),
    }),

  changeEmail: (currentPassword: string, newEmail: string) =>
    request<{ ok: true; email: string }>('change_email.php', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newEmail }),
    }),

  // ---- Admin: usuários ----
  adminResetPassword: (userId: string, newPassword: string) =>
    request<{ ok: true }>('admin_reset_password.php', {
      method: 'POST',
      body: JSON.stringify({ userId, newPassword }),
    }),

  adminUpdateUserEmail: (userId: string, newEmail: string) =>
    request<{ ok: true; email: string }>('admin_update_user_email.php', {
      method: 'POST',
      body: JSON.stringify({ userId, newEmail }),
    }),

  // ---- App state snapshot (DataContext sincronizado) ----
  getState: () =>
    request<{ state: any | null; updatedAt: string | null; updatedBy: string | null }>('state.php'),

  saveState: (state: any) =>
    request<{ ok: true; bytes: number }>('state.php', {
      method: 'POST',
      body: JSON.stringify({ state }),
    }),

  submitExtraPointRequest: (requestData: any) =>
    request<{ ok: true; request: any }>('extra_point_request.php', {
      method: 'POST',
      body: JSON.stringify(requestData),
    }),

  priorityTicket: (action: string, payload: any = {}) =>
    request<{ ok: true; ticket?: any; request?: any; state?: any }>('priority_ticket.php', {
      method: 'POST',
      body: JSON.stringify({ action, ...payload }),
    }),

  auditLog: (payload: { action: string; metadata?: Record<string, any>; sessionId?: string; page?: string }) =>
    request<{ ok: true }>('audit_log.php', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAuditLogs: (params: {
    limit?: number;
    action?: string;
    userEmail?: string;
    from?: string;
    to?: string;
    q?: string;
  } = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        qs.set(key, String(value));
      }
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ ok: true; logs: AuditLogEntry[] }>(`audit_log.php${suffix}`);
  },

  // ---- Técnicos como usuários reais ----
  upsertTechnicians: (technicians: Array<{
    id: string; name: string; email?: string; password?: string;
    avatar?: string; cargo?: string; level?: string; careerTrack?: string; status?: string;
  }>) =>
    request<{ ok: true; created: number; updated: number; skipped: number; errors: any[] }>('technicians_upsert.php', {
      method: 'POST',
      body: JSON.stringify({ technicians }),
    }),

  deleteTechnicianUser: (id: string) =>
    request<{ ok: true; deleted: number }>('technicians_delete.php', {
      method: 'POST',
      body: JSON.stringify({ id }),
    }),

  // Helpers
  setToken(token: string) { localStorage.setItem('cd_token', token); },
  clearToken() { localStorage.removeItem('cd_token'); },
};
