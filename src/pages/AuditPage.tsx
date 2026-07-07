import { useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Filter, History, RefreshCw, Search, ShieldCheck, Timer, Users } from 'lucide-react';
import { api, isLocal } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import type { AuditLogEntry } from '@/types';
import { getLocalAuditLogs, isMasterUser } from '@/lib/audit';

const actionLabels: Record<string, string> = {
  login_success: 'Login realizado',
  session_start: 'Sessao iniciada',
  session_ping: 'Sessao ativa',
  session_end: 'Sessao encerrada',
  page_view: 'Pagina acessada',
  click: 'Clique',
  data_upload: 'Arquivo de dados enviado',
  data_clear: 'Dados limpos',
  data_clear_all: 'Todos os dados limpos',
  manual_extra_added: 'Ponto manual inserido',
  manual_extra_removed: 'Ponto manual removido',
  extra_point_requested: 'Pedido de ponto extra',
  extra_point_approved: 'Ponto extra aprovado',
  extra_point_rejected: 'Ponto extra rejeitado',
  extra_point_removed: 'Pedido removido',
  extra_point_edited: 'Pedido editado',
  priority_ticket_created: 'Prioritario criado',
  priority_ticket_edited: 'Prioritario editado',
  priority_ticket_deleted: 'Prioritario excluido',
  priority_ticket_started: 'Prioritario iniciado',
  priority_ticket_status_changed: 'Status do prioritario alterado',
  priority_ticket_completed: 'Prioritario concluido',
  priority_extra_approved: 'Prioritario pontuado',
  priority_rotation_skipped: 'Rodizio pulado',
};

const actionOptions = [
  '',
  'login_success',
  'page_view',
  'click',
  'data_upload',
  'manual_extra_added',
  'extra_point_approved',
  'extra_point_rejected',
  'priority_ticket_created',
  'priority_ticket_status_changed',
  'priority_ticket_completed',
  'priority_extra_approved',
  'priority_rotation_skipped',
  'session_end',
];

function labelAction(action: string) {
  return actionLabels[action] || action;
}

function formatDateTime(value?: string) {
  if (!value) return '-';
  try { return new Date(value).toLocaleString('pt-BR'); } catch { return value; }
}

function formatDuration(seconds = 0) {
  const safe = Math.max(0, Math.round(seconds || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function cleanMetadata(metadata: Record<string, any>) {
  const copy = JSON.parse(JSON.stringify(metadata || {}));
  if (copy.file?.dataUrl) {
    copy.file.dataUrl = `[arquivo armazenado em base64 - ${copy.file.dataUrl.length} caracteres]`;
  }
  return copy;
}

function filePayload(log: AuditLogEntry) {
  const file = log.metadata?.file;
  if (file && typeof file === 'object') return file as { name?: string; size?: number; type?: string; dataUrl?: string };
  return null;
}

function downloadFile(log: AuditLogEntry) {
  const file = filePayload(log);
  if (!file?.dataUrl) return;
  const link = document.createElement('a');
  link.href = file.dataUrl;
  link.download = file.name || `arquivo-auditoria-${log.id}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export default function AuditPage() {
  const { user } = useAuth();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState({
    action: '',
    userEmail: '',
    from: '',
    to: '',
    q: '',
    limit: 500,
  });

  const canView = isMasterUser(user);

  const loadLogs = async () => {
    if (!canView) return;
    setLoading(true);
    try {
      if (isLocal) {
        const q = filters.q.trim().toLowerCase();
        const local = getLocalAuditLogs().filter(log => {
          if (filters.action && log.action !== filters.action) return false;
          if (filters.userEmail && log.userEmail !== filters.userEmail) return false;
          const day = log.createdAt.slice(0, 10);
          if (filters.from && day < filters.from) return false;
          if (filters.to && day > filters.to) return false;
          if (!q) return true;
          return JSON.stringify(log).toLowerCase().includes(q);
        }).slice(0, filters.limit);
        setLogs(local);
      } else {
        const res = await api.getAuditLogs(filters);
        setLogs(res.logs || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canView]);

  const loginAction = logs.some(log => log.action === 'login_success') ? 'login_success' : 'session_start';
  const stats = useMemo(() => {
    const uploads = logs.filter(log => log.action === 'data_upload');
    const approvals = logs.filter(log => ['extra_point_approved', 'priority_extra_approved'].includes(log.action));
    const manual = logs.filter(log => ['manual_extra_added', 'manual_extra_removed'].includes(log.action));
    const users = new Set(logs.map(log => log.userEmail || log.userName).filter(Boolean));
    return {
      logins: logs.filter(log => log.action === loginAction).length,
      users: users.size,
      uploads: uploads.length,
      approvals: approvals.length,
      manual: manual.length,
    };
  }, [logs, loginAction]);

  const userRows = useMemo(() => {
    const rows = new Map<string, {
      key: string;
      name: string;
      email: string;
      role: string;
      logins: number;
      pages: number;
      clicks: number;
      uploads: number;
      points: number;
      seconds: number;
      lastSeen: string;
      sessions: Map<string, number>;
    }>();

    logs.forEach(log => {
      const key = log.userEmail || log.userName || 'sem-usuario';
      if (!rows.has(key)) {
        rows.set(key, {
          key,
          name: log.userName || '-',
          email: log.userEmail || '-',
          role: log.userRole || '-',
          logins: 0,
          pages: 0,
          clicks: 0,
          uploads: 0,
          points: 0,
          seconds: 0,
          lastSeen: log.createdAt,
          sessions: new Map(),
        });
      }
      const row = rows.get(key)!;
      if (new Date(log.createdAt).getTime() > new Date(row.lastSeen).getTime()) row.lastSeen = log.createdAt;
      if (log.action === loginAction) row.logins += 1;
      if (log.action === 'page_view') row.pages += 1;
      if (log.action === 'click') row.clicks += 1;
      if (log.action === 'data_upload') row.uploads += 1;
      if (['manual_extra_added', 'extra_point_approved', 'priority_extra_approved'].includes(log.action)) {
        row.points += Number(log.metadata?.points || 0);
      }
      const duration = Number(log.metadata?.durationSeconds || 0);
      if (duration > 0 && log.sessionId) {
        row.sessions.set(log.sessionId, Math.max(row.sessions.get(log.sessionId) || 0, duration));
      }
    });

    return Array.from(rows.values())
      .map(row => ({ ...row, seconds: Array.from(row.sessions.values()).reduce((sum, value) => sum + value, 0) }))
      .sort((a, b) => new Date(b.lastSeen).getTime() - new Date(a.lastSeen).getTime());
  }, [logs, loginAction]);

  const userOptions = useMemo(() => {
    return Array.from(new Set(logs.map(log => log.userEmail).filter(Boolean))).sort();
  }, [logs]);

  if (!canView) {
    return (
      <div className="rounded-xl border bg-card p-8 text-center">
        <ShieldCheck className="mx-auto h-8 w-8 text-muted-foreground" />
        <h1 className="mt-3 font-display text-xl font-bold text-foreground">Historico restrito</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Esta area aparece apenas para o usuario master admin@conectadesk.com.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-primary" /> Historico de Auditoria
          </h1>
          <p className="text-sm text-muted-foreground">
            Logins, paginas, cliques, uploads, pontos, aprovacoes e acoes administrativas.
          </p>
        </div>
        <button
          onClick={() => void loadLogs()}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Atualizar
        </button>
      </div>

      <div className="grid gap-3 md:grid-cols-5">
        {[
          { label: 'Logins', value: stats.logins, icon: History },
          { label: 'Usuarios', value: stats.users, icon: Users },
          { label: 'Uploads', value: stats.uploads, icon: FileSpreadsheet },
          { label: 'Aprovacoes', value: stats.approvals, icon: ShieldCheck },
          { label: 'Pontos manuais', value: stats.manual, icon: Timer },
        ].map(item => (
          <div key={item.label} className="rounded-lg border bg-card p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">{item.label}</p>
              <item.icon className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-foreground">{item.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-lg border bg-card p-4">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-card-foreground">
          <Filter className="h-4 w-4 text-primary" /> Filtros
        </div>
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
          <label className="text-xs font-medium text-muted-foreground">
            Acao
            <select
              value={filters.action}
              onChange={e => setFilters(prev => ({ ...prev, action: e.target.value }))}
              className="mt-1 w-full rounded border border-input bg-background px-3 py-2 text-sm text-foreground"
            >
              {actionOptions.map(action => (
                <option key={action || 'all'} value={action}>{action ? labelAction(action) : 'Todas'}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Usuario
            <select
              value={filters.userEmail}
              onChange={e => setFilters(prev => ({ ...prev, userEmail: e.target.value }))}
              className="mt-1 w-full rounded border border-input bg-background px-3 py-2 text-sm text-foreground"
            >
              <option value="">Todos</option>
              {userOptions.map(email => <option key={email} value={email}>{email}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            De
            <input type="date" value={filters.from} onChange={e => setFilters(prev => ({ ...prev, from: e.target.value }))}
              className="mt-1 w-full rounded border border-input bg-background px-3 py-2 text-sm text-foreground" />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Ate
            <input type="date" value={filters.to} onChange={e => setFilters(prev => ({ ...prev, to: e.target.value }))}
              className="mt-1 w-full rounded border border-input bg-background px-3 py-2 text-sm text-foreground" />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Limite
            <select value={filters.limit} onChange={e => setFilters(prev => ({ ...prev, limit: Number(e.target.value) }))}
              className="mt-1 w-full rounded border border-input bg-background px-3 py-2 text-sm text-foreground">
              {[200, 500, 1000, 2000].map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Buscar
            <div className="relative mt-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input value={filters.q} onChange={e => setFilters(prev => ({ ...prev, q: e.target.value }))}
                className="w-full rounded border border-input bg-background py-2 pl-9 pr-3 text-sm text-foreground"
                placeholder="usuario, pagina, protocolo..." />
            </div>
          </label>
        </div>
        <div className="mt-3 flex justify-end">
          <button onClick={() => void loadLogs()} className="rounded bg-muted px-3 py-2 text-xs font-medium text-foreground hover:bg-muted/80">
            Aplicar filtros
          </button>
        </div>
      </div>

      <div className="rounded-lg border bg-card p-4">
        <h2 className="mb-3 text-sm font-semibold text-card-foreground">Resumo por usuario</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                {['Usuario', 'Perfil', 'Logins', 'Paginas', 'Cliques', 'Uploads', 'Pontos', 'Tempo', 'Ultima acao'].map(head => (
                  <th key={head} className="px-3 py-2 font-semibold">{head}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {userRows.map(row => (
                <tr key={row.key} className="border-b border-border/50">
                  <td className="px-3 py-2">
                    <p className="font-medium text-card-foreground">{row.name}</p>
                    <p className="text-[11px] text-muted-foreground">{row.email}</p>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{row.role}</td>
                  <td className="px-3 py-2 text-foreground">{row.logins}</td>
                  <td className="px-3 py-2 text-foreground">{row.pages}</td>
                  <td className="px-3 py-2 text-foreground">{row.clicks}</td>
                  <td className="px-3 py-2 text-foreground">{row.uploads}</td>
                  <td className="px-3 py-2 text-primary">{row.points}</td>
                  <td className="px-3 py-2 text-foreground">{formatDuration(row.seconds)}</td>
                  <td className="px-3 py-2 text-muted-foreground">{formatDateTime(row.lastSeen)}</td>
                </tr>
              ))}
              {userRows.length === 0 && (
                <tr><td colSpan={9} className="px-3 py-8 text-center text-muted-foreground">Nenhum registro encontrado.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-lg border bg-card p-4">
        <h2 className="mb-3 text-sm font-semibold text-card-foreground">Eventos detalhados</h2>
        <div className="space-y-2">
          {logs.map(log => {
            const file = filePayload(log);
            return (
              <div key={log.id} className="rounded-lg border bg-muted/20 p-3">
                <div className="grid gap-2 md:grid-cols-[170px_220px_1fr_auto] md:items-start">
                  <div>
                    <p className="text-xs font-medium text-card-foreground">{formatDateTime(log.createdAt)}</p>
                    <p className="text-[11px] text-muted-foreground">{log.ip || '-'}</p>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-card-foreground">{log.userName || '-'}</p>
                    <p className="text-[11px] text-muted-foreground">{log.userEmail || '-'}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-primary">{labelAction(log.action)}</p>
                    <p className="text-xs text-muted-foreground break-words">{log.page || log.metadata?.path || '-'}</p>
                    {file && (
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Arquivo: <span className="text-card-foreground">{file.name}</span>
                        {file.size ? ` (${Math.round(file.size / 1024)} KB)` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    {file?.dataUrl && (
                      <button onClick={() => downloadFile(log)}
                        className="inline-flex items-center gap-1 rounded bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground">
                        <Download className="h-3.5 w-3.5" /> Baixar arquivo
                      </button>
                    )}
                  </div>
                </div>
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Inspecionar detalhes</summary>
                  <pre className="mt-2 max-h-80 overflow-auto rounded bg-background p-3 text-[11px] text-muted-foreground">
{JSON.stringify(cleanMetadata(log.metadata), null, 2)}
                  </pre>
                </details>
              </div>
            );
          })}
          {logs.length === 0 && (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              Nenhum evento encontrado para os filtros atuais.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
