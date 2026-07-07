import { api, isLocal } from '@/services/api';
import type { AuditLogEntry, User } from '@/types';

export const MASTER_AUDIT_EMAIL = 'admin@conectadesk.com';

const LOCAL_AUDIT_KEY = 'cd_audit_logs';
const SESSION_ID_KEY = 'cd_audit_session_id';
const SESSION_STARTED_KEY = 'cd_audit_session_started_at';
const SESSION_START_LOGGED_KEY = 'cd_audit_session_start_logged';

export type AuditFilePayload = {
  name: string;
  size: number;
  type: string;
  lastModified: number;
  dataUrl?: string;
};

export function isMasterUser(user?: Pick<User, 'email'> | null): boolean {
  return (user?.email || '').trim().toLowerCase() === MASTER_AUDIT_EMAIL;
}

function makeSessionId() {
  return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function ensureAuditSession() {
  let id = sessionStorage.getItem(SESSION_ID_KEY);
  let startedAt = sessionStorage.getItem(SESSION_STARTED_KEY);
  if (!id || !startedAt) {
    id = makeSessionId();
    startedAt = new Date().toISOString();
    sessionStorage.setItem(SESSION_ID_KEY, id);
    sessionStorage.setItem(SESSION_STARTED_KEY, startedAt);
    sessionStorage.removeItem(SESSION_START_LOGGED_KEY);
  }
  return { id, startedAt };
}

export function markAuditSessionStartedLogged() {
  sessionStorage.setItem(SESSION_START_LOGGED_KEY, '1');
}

export function wasAuditSessionStartedLogged() {
  return sessionStorage.getItem(SESSION_START_LOGGED_KEY) === '1';
}

export function resetAuditSession() {
  sessionStorage.setItem(SESSION_ID_KEY, makeSessionId());
  sessionStorage.setItem(SESSION_STARTED_KEY, new Date().toISOString());
  sessionStorage.removeItem(SESSION_START_LOGGED_KEY);
}

export function clearAuditSession() {
  sessionStorage.removeItem(SESSION_ID_KEY);
  sessionStorage.removeItem(SESSION_STARTED_KEY);
  sessionStorage.removeItem(SESSION_START_LOGGED_KEY);
}

export function getAuditSessionEndMetadata(reason: string) {
  const session = ensureAuditSession();
  const started = new Date(session.startedAt).getTime();
  const ended = Date.now();
  return {
    reason,
    startedAt: session.startedAt,
    endedAt: new Date(ended).toISOString(),
    durationSeconds: Number.isFinite(started) ? Math.max(0, Math.round((ended - started) / 1000)) : 0,
  };
}

function storedUser(): User | null {
  try {
    const raw = localStorage.getItem('cd_user') || localStorage.getItem('ppst_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function getLocalAuditLogs(): AuditLogEntry[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(LOCAL_AUDIT_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function pushLocalAuditLog(action: string, metadata: Record<string, any>, page: string, sessionId: string, user?: User | null) {
  const actor = user || storedUser();
  const log: AuditLogEntry = {
    id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    userId: actor?.id || '',
    userName: actor?.name || '',
    userEmail: actor?.email || '',
    userRole: actor?.role || '',
    action,
    sessionId,
    page,
    metadata,
    ip: 'local',
    userAgent: navigator.userAgent,
  };
  const logs = [log, ...getLocalAuditLogs()].slice(0, 2000);
  localStorage.setItem(LOCAL_AUDIT_KEY, JSON.stringify(logs));
}

export async function logAudit(
  action: string,
  metadata: Record<string, any> = {},
  options: { user?: User | null; page?: string; sessionId?: string } = {},
) {
  const session = ensureAuditSession();
  const page = options.page || metadata.page || `${window.location.pathname}${window.location.search}`;
  const sessionId = options.sessionId || session.id;

  if (!isLocal) {
    try {
      await api.auditLog({ action, metadata, sessionId, page });
      return;
    } catch {
      // Mantem uma copia local se o envio remoto falhar.
    }
  }

  try {
    pushLocalAuditLog(action, metadata, page, sessionId, options.user);
  } catch {
    // Nao interrompe nenhuma acao do usuario.
  }
}

export function fileToAuditFile(file: File): Promise<AuditFilePayload> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        name: file.name,
        size: file.size,
        type: file.type || 'application/octet-stream',
        lastModified: file.lastModified,
        dataUrl: typeof reader.result === 'string' ? reader.result : undefined,
      });
    };
    reader.onerror = () => {
      resolve({
        name: file.name,
        size: file.size,
        type: file.type || 'application/octet-stream',
        lastModified: file.lastModified,
      });
    };
    reader.readAsDataURL(file);
  });
}
