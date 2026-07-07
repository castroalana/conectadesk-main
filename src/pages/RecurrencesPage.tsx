import { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle, Users, Hash, Calendar, User as UserIcon, Phone,
  Filter, X, Download, ChevronDown, ChevronUp, Search,
  ShieldCheck, Save, RotateCcw,
} from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';
import { formatMonthLabel } from '@/lib/utils';
import {
  CHAT_TICKET_AUDIT_STATUS_OPTIONS,
  getChatTicketEffectiveReason,
  isInformativeRecurrentReason,
  isRankingRecurrentReason,
} from '@/types';
import type { ChatTicketAuditStatus } from '@/types';

const reasonClass = (reason: string) => {
  const r = (reason || '').toLowerCase();
  if (r.includes('inval')) return 'text-destructive bg-destructive/15 border-destructive/40';
  if (r.includes('duvid')) return 'text-muted-foreground bg-muted border-border';
  if (r.includes('não resolv') || r.includes('nao resolv')) return 'text-destructive bg-destructive/10 border-destructive/30';
  if (r.includes('sem retorno')) return 'text-warning bg-warning/10 border-warning/30';
  if (r.includes('spam')) return 'text-muted-foreground bg-muted border-border';
  if (r.includes('agendad')) return 'text-accent bg-accent/10 border-accent/30';
  if (r.includes('massa')) return 'text-muted-foreground bg-muted/60 border-border';
  if (r.includes('chamado aberto')) return 'text-primary bg-primary/10 border-primary/30';
  if (r.includes('resolv')) return 'text-success bg-success/10 border-success/30';
  return 'text-primary bg-primary/10 border-primary/30';
};

const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'];

type ChatTicketRowData = ReturnType<ReturnType<typeof useData>['getChatTickets']>[number];

function auditStatusCountsInChatTotal(status?: ChatTicketAuditStatus): boolean {
  return !!status && !['duvida', 'spam', 'invalido'].includes(status);
}

function ticketCountsAfterAudit(ticket: ChatTicketRowData): boolean {
  return !ticket.auditStatus || auditStatusCountsInChatTotal(ticket.auditStatus);
}

export default function RecurrencesPage() {
  const { user, hasRole } = useAuth();
  const {
    selectedMonth,
    setSelectedMonth,
    getChatTickets,
    getRecurrentClients,
    getTechnicianNames,
    updateChatTicketAudit,
    clearChatTicketAudit,
  } = useData();
  const [searchParams, setSearchParams] = useSearchParams();
  const isReviewer = hasRole(['admin', 'gerente', 'rh']);

  const technicians = getTechnicianNames();

  // ---- Filtros ----
  const [techFilter, setTechFilter] = useState<string>(searchParams.get('tech') || 'all');
  const [reasonFilter, setReasonFilter] = useState<string>(searchParams.get('reason') || 'all');
  const [auditFilter, setAuditFilter] = useState<string>(searchParams.get('audit') || 'all');
  const [clientFilter, setClientFilter] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [minTickets, setMinTickets] = useState<number>(2);
  const [view, setView] = useState<'clients' | 'tickets'>('clients');
  const [expanded, setExpanded] = useState<string | null>(null);

  // Mantém URL em sincronia (para link compartilhável)
  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    if (techFilter !== 'all') next.set('tech', techFilter); else next.delete('tech');
    if (reasonFilter !== 'all') next.set('reason', reasonFilter); else next.delete('reason');
    if (auditFilter !== 'all') next.set('audit', auditFilter); else next.delete('audit');
    setSearchParams(next, { replace: true });
  }, [techFilter, reasonFilter, auditFilter]);

  // ---- Dados base ----
  const allTickets = getChatTickets(selectedMonth, techFilter !== 'all' ? techFilter : undefined);

  // Lista de motivos disponíveis (dinâmica, baseada nos tickets do período)
  const availableReasons = useMemo(() => {
    const set = new Set<string>();
    allTickets.forEach(t => set.add(getChatTicketEffectiveReason(t)));
    return Array.from(set).sort();
  }, [allTickets]);

  // Tickets filtrados (cliente, data, motivo)
  const filteredTickets = useMemo(() => {
    return allTickets.filter(t => {
      const effectiveReason = getChatTicketEffectiveReason(t);
      if (reasonFilter !== 'all' && effectiveReason !== reasonFilter) return false;
      if (auditFilter === 'audited' && !t.auditStatus) return false;
      if (auditFilter === 'not_audited' && t.auditStatus) return false;
      if (auditFilter === 'invalid' && t.auditStatus !== 'invalido') return false;
      if (clientFilter) {
        const q = clientFilter.toLowerCase();
        if (!t.client?.toLowerCase().includes(q)
          && !t.contact?.toLowerCase().includes(q)
          && !t.protocol?.toLowerCase().includes(q)
          && !effectiveReason.toLowerCase().includes(q)
          && !(t.auditNote || '').toLowerCase().includes(q)) return false;
      }
      if (dateFrom && t.date && t.date < dateFrom) return false;
      if (dateTo && t.date && t.date > dateTo + ' 23:59:59') return false;
      return true;
    });
  }, [allTickets, reasonFilter, auditFilter, clientFilter, dateFrom, dateTo]);

  // Clientes recorrentes (com filtros aplicados)
  const recurrentClients = useMemo(() => {
    const grouped: Record<string, typeof filteredTickets> = {};
    filteredTickets.forEach(t => {
      const key = (t.contact?.trim() || t.client.trim()).toLowerCase();
      if (!key) return;
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(t);
    });
    return Object.values(grouped)
      .filter(arr => arr.length >= minTickets)
      .map(arr => {
        const closureBreakdown: Record<string, number> = {};
        const techs = new Set<string>();
        let informativeCount = 0;
        // Recorrência do RANKING: tickets "Resolvido"/"Não Resolvido" — a partir do 3º ticket
        // do mesmo cliente, dentro de janela QUINZENAL (≤15 dias) entre consecutivos.
        const resolvidos = arr.filter(t => ticketCountsAfterAudit(t) && isRankingRecurrentReason(getChatTicketEffectiveReason(t)));
        let rankingCount = 0;
        if (resolvidos.length >= 3) {
          const sorted = [...resolvidos].sort((a, b) => (a.date < b.date ? -1 : 1));
          for (let i = 2; i < sorted.length; i++) {
            const prev = new Date(sorted[i - 1].date).getTime();
            const curr = new Date(sorted[i].date).getTime();
            if (isNaN(prev) || isNaN(curr)) { rankingCount++; continue; }
            if ((curr - prev) / (1000 * 60 * 60 * 24) <= 15) rankingCount++;
          }
        }
        arr.forEach(t => {
          const effectiveReason = getChatTicketEffectiveReason(t);
          closureBreakdown[effectiveReason] = (closureBreakdown[effectiveReason] || 0) + 1;
          techs.add(t.technicianName);
          if (ticketCountsAfterAudit(t) && isInformativeRecurrentReason(effectiveReason)) informativeCount++;
        });
        return {
          client: arr[0].client,
          contact: arr[0].contact || '',
          totalTickets: arr.length,
          recurrentTickets: rankingCount,           // RANKING
          informativeTickets: informativeCount,     // INFORMATIVO
          tickets: [...arr].sort((a, b) => (a.date > b.date ? -1 : 1)),
          closureBreakdown,
          technicians: Array.from(techs),
        };
      })
      .sort((a, b) => b.recurrentTickets - a.recurrentTickets || b.informativeTickets - a.informativeTickets || b.totalTickets - a.totalTickets);
  }, [filteredTickets, minTickets]);

  // Estatísticas gerais
  const stats = useMemo(() => {
    const total = filteredTickets.length;
    const informative = filteredTickets.filter(t => ticketCountsAfterAudit(t) && isInformativeRecurrentReason(getChatTicketEffectiveReason(t))).length;
    const naoResolvido = filteredTickets.filter(t => /não resolv|nao resolv/i.test(getChatTicketEffectiveReason(t))).length;
    const semRetorno = filteredTickets.filter(t => /sem retorno/i.test(getChatTicketEffectiveReason(t))).length;
    const audited = filteredTickets.filter(t => !!t.auditStatus).length;
    const invalid = filteredTickets.filter(t => t.auditStatus === 'invalido').length;
    const rankingRecurrent = recurrentClients.reduce((s, c) => s + c.recurrentTickets, 0);
    const rankingPct = total > 0 ? Math.round(rankingRecurrent / total * 1000) / 10 : 0;
    const informativePct = total > 0 ? Math.round(informative / total * 1000) / 10 : 0;
    return { total, rankingRecurrent, rankingPct, informative, informativePct, naoResolvido, semRetorno, audited, invalid, clientsCount: recurrentClients.length };
  }, [filteredTickets, recurrentClients]);

  const clearFilters = () => {
    setTechFilter('all');
    setReasonFilter('all');
    setAuditFilter('all');
    setClientFilter('');
    setDateFrom('');
    setDateTo('');
    setMinTickets(2);
  };

  const exportCSV = () => {
    const rows = [['Cliente', 'Contato', 'Protocolo', 'Técnico', 'Data Abertura', 'Data Fechamento', 'Motivo original', 'Status auditado', 'Vistoriado por', 'Data vistoria', 'Nota', 'Departamento']];
    filteredTickets.forEach(t => {
      rows.push([
        t.client, t.contact || '', t.protocol, t.technicianName,
        t.date, t.dateClosed || '', t.closureReason,
        getChatTicketEffectiveReason(t),
        t.auditedBy || '',
        t.auditedAt || '',
        typeof t.rating === 'number' ? String(t.rating) : '',
        t.department || '',
      ]);
    });
    const csv = rows.map(r => r.map(c => `"${(c || '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `recorrencias_${selectedMonth}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground flex items-center gap-2">
            <AlertTriangle className="h-6 w-6 text-warning" /> Detalhamento de Recorrências
          </h1>
          <p className="text-sm text-muted-foreground">
            Análise completa de retornos de clientes. <strong>Recorrência Ranking</strong>: Resolvido + Não Resolvido — a partir do 3º ticket do mesmo cliente em até 15 dias (quinzenal). <strong>Recorrência Informativa</strong>: Sem Retorno do Cliente — não impacta o ranking.
          </p>
        </div>
        <button onClick={exportCSV}
          className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-card-foreground hover:bg-muted transition-colors">
          <Download className="h-3.5 w-3.5" /> Exportar CSV
        </button>
      </div>

      {/* Filtros */}
      <div className="rounded-xl border bg-card p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-sm font-semibold text-card-foreground flex items-center gap-2">
            <Filter className="h-4 w-4 text-primary" /> Filtros
          </h2>
          <button onClick={clearFilters}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive transition-colors">
            <X className="h-3 w-3" /> Limpar
          </button>
        </div>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Mês</label>
            <select value={selectedMonth} onChange={e => setSelectedMonth(e.target.value)}
              className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground">
              {months.map(m => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Técnico</label>
            <select value={techFilter} onChange={e => setTechFilter(e.target.value)}
              className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground">
              <option value="all">Todos os técnicos</option>
              {technicians.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Motivo de Fechamento</label>
            <select value={reasonFilter} onChange={e => setReasonFilter(e.target.value)}
              className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground">
              <option value="all">Todos os motivos</option>
              {availableReasons.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Vistoria</label>
            <select value={auditFilter} onChange={e => setAuditFilter(e.target.value)}
              className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground">
              <option value="all">Todos</option>
              <option value="audited">Vistoriados</option>
              <option value="not_audited">Nao vistoriados</option>
              <option value="invalid">Invalidos</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1">
              <Search className="h-3 w-3" /> Cliente / Contato / Ticket
            </label>
            <input type="text" value={clientFilter} onChange={e => setClientFilter(e.target.value)}
              placeholder="Nome, telefone ou nº do ticket..."
              className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground" />
          </div>
          <div>
            <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Data de</label>
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
              className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground" />
          </div>
          <div>
            <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Data até</label>
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
              className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground" />
          </div>
          <div>
            <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Mín. retornos por cliente</label>
            <select value={minTickets} onChange={e => setMinTickets(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground">
              {[2, 3, 4, 5].map(n => <option key={n} value={n}>{n}+ atendimentos</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* Estatísticas */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
        <StatBox label="Tickets no filtro" value={stats.total} color="text-foreground" />
        <StatBox label="Rec. Ranking" value={stats.rankingRecurrent} color="text-destructive" sub={`${stats.rankingPct}% · Resolv+N.Resolv 2+ em 15d`} />
        <StatBox label="Rec. Informativa" value={stats.informative} color="text-warning" sub={`${stats.informativePct}% · Sem Retorno · fora do ranking`} />
        <StatBox label="Não Resolvidos" value={stats.naoResolvido} color="text-destructive" />
        <StatBox label="Sem Retorno" value={stats.semRetorno} color="text-warning" />
        <StatBox label="Vistoriados" value={stats.audited} color="text-primary" />
        <StatBox label="Invalidos" value={stats.invalid} color="text-destructive" />
        <StatBox label="Clientes recorrentes" value={stats.clientsCount} color="text-primary" sub={`${minTickets}+ atendimentos`} />
      </div>

      {/* Toggle visão */}
      <div className="flex gap-2 border-b border-border">
        <button onClick={() => setView('clients')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${view === 'clients' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
          <Users className="h-4 w-4 inline mr-1.5" /> Por Cliente ({recurrentClients.length})
        </button>
        <button onClick={() => setView('tickets')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${view === 'tickets' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
          <Hash className="h-4 w-4 inline mr-1.5" /> Lista de Tickets ({filteredTickets.length})
        </button>
      </div>

      {/* Conteúdo */}
      {view === 'clients' ? (
        <ClientsView clients={recurrentClients} expanded={expanded} setExpanded={setExpanded} />
      ) : (
        <TicketsList
          tickets={filteredTickets}
          canAudit={isReviewer}
          reviewerName={user?.name || user?.email || 'Admin'}
          onAudit={(ticketId, status, note) => updateChatTicketAudit(ticketId, {
            status,
            note,
            auditedBy: user?.name || user?.email || 'Admin',
          })}
          onClear={clearChatTicketAudit}
        />
      )}
    </div>
  );
}

function StatBox({ label, value, color, sub }: { label: string; value: number; color: string; sub?: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className={`font-display text-2xl font-bold ${color}`}>{value}</p>
      <p className="text-xs text-muted-foreground mt-1">{label}</p>
      {sub && <p className="text-[10px] text-muted-foreground/70 mt-0.5">{sub}</p>}
    </div>
  );
}

type RecurrentClientWithInfo = ReturnType<ReturnType<typeof useData>['getRecurrentClients']>[number] & {
  informativeTickets: number;
};

function ClientsView({
  clients, expanded, setExpanded,
}: {
  clients: RecurrentClientWithInfo[];
  expanded: string | null;
  setExpanded: (v: string | null) => void;
}) {
  if (clients.length === 0) {
    return (
      <div className="rounded-xl border bg-card p-8 text-center">
        <Users className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
        <p className="text-sm text-card-foreground font-medium">Nenhum cliente recorrente encontrado</p>
        <p className="text-xs text-muted-foreground mt-1">Ajuste os filtros ou importe dados na página Dados.</p>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {clients.map((c) => {
        const key = (c.contact || c.client).toLowerCase();
        const isOpen = expanded === key;
        const breakdown = Object.entries(c.closureBreakdown).sort((a, b) => b[1] - a[1]);
        return (
          <motion.div key={key} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
            className="rounded-xl border bg-card overflow-hidden">
            <button onClick={() => setExpanded(isOpen ? null : key)}
              className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors text-left">
              <div className={`flex h-11 w-11 items-center justify-center rounded-full text-base font-bold shrink-0 ${
                c.recurrentTickets >= 4 ? 'bg-destructive/20 text-destructive' :
                c.recurrentTickets >= 2 ? 'bg-warning/20 text-warning' :
                'bg-primary/20 text-primary'
              }`}>
                {c.totalTickets}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-semibold text-card-foreground truncate">{c.client}</p>
                  {c.contact && (
                    <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                      <Phone className="h-2.5 w-2.5" /> {c.contact}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {breakdown.slice(0, 4).map(([reason, count]) => (
                    <span key={reason} className={`text-[10px] px-1.5 py-0.5 rounded border ${reasonClass(reason)}`}>
                      {reason}: {count}
                    </span>
                  ))}
                  {breakdown.length > 4 && (
                    <span className="text-[10px] text-muted-foreground">+{breakdown.length - 4}</span>
                  )}
                </div>
                {c.technicians.length > 0 && (
                  <p className="text-[10px] text-muted-foreground mt-1 truncate">
                    Atendido por: <span className="text-card-foreground">{c.technicians.join(', ')}</span>
                  </p>
                )}
              </div>
              <div className="text-right shrink-0 flex flex-col items-end gap-0.5">
                <div title="Recorrência que conta no Ranking (Resolvido+Não Resolvido 2+ em 15d)">
                  <p className="text-xs font-bold text-destructive leading-none">{c.recurrentTickets}</p>
                  <p className="text-[9px] text-muted-foreground uppercase">Ranking</p>
                </div>
                <div title="Recorrência informativa (Não Resolvido + Sem Retorno)">
                  <p className="text-[10px] font-semibold text-warning leading-none mt-1">{c.informativeTickets}</p>
                  <p className="text-[9px] text-muted-foreground uppercase">Inform.</p>
                </div>
              </div>
              {isOpen ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
            </button>

            <AnimatePresence>
              {isOpen && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden border-t border-border bg-muted/20">
                  <div className="p-3 space-y-1.5">
                    {c.tickets.map((t) => (
                      <TicketRow key={t.id} ticket={t} />
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        );
      })}
    </div>
  );
}

function TicketsList({
  tickets,
  canAudit,
  reviewerName,
  onAudit,
  onClear,
}: {
  tickets: ChatTicketRowData[];
  canAudit: boolean;
  reviewerName: string;
  onAudit: (ticketId: string, status: ChatTicketAuditStatus, note?: string) => void;
  onClear: (ticketId: string) => void;
}) {
  if (tickets.length === 0) {
    return (
      <div className="rounded-xl border bg-card p-8 text-center">
        <Hash className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
        <p className="text-sm text-card-foreground font-medium">Nenhum ticket encontrado</p>
        <p className="text-xs text-muted-foreground mt-1">Ajuste os filtros ou importe dados na página Dados.</p>
      </div>
    );
  }
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <div className="max-h-[600px] overflow-y-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-card border-b border-border z-10">
            <tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground">
              <th className="px-3 py-2 font-medium">Cliente</th>
              <th className="px-3 py-2 font-medium">Contato</th>
              <th className="px-3 py-2 font-medium">Ticket</th>
              <th className="px-3 py-2 font-medium">Técnico</th>
              <th className="px-3 py-2 font-medium">Data</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Vistoria</th>
              <th className="px-3 py-2 font-medium text-right">Nota</th>
              {canAudit && <th className="px-3 py-2 font-medium">Auditoria</th>}
            </tr>
          </thead>
          <tbody>
            {tickets.map((t) => {
              const effectiveReason = getChatTicketEffectiveReason(t);
              return (
              <tr key={t.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                <td className="px-3 py-2 text-card-foreground font-medium truncate max-w-[180px]">{t.client}</td>
                <td className="px-3 py-2 text-muted-foreground font-mono text-xs">{t.contact || '—'}</td>
                <td className="px-3 py-2 text-card-foreground font-mono text-xs">{t.protocol}</td>
                <td className="px-3 py-2 text-muted-foreground truncate max-w-[140px]">{t.technicianName}</td>
                <td className="px-3 py-2 text-muted-foreground text-xs">{t.date}</td>
                <td className="px-3 py-2">
                  <span className={`text-[10px] px-2 py-0.5 rounded border ${reasonClass(effectiveReason)}`}>
                    {effectiveReason}
                  </span>
                  {t.auditStatus && t.closureReason !== effectiveReason && (
                    <p className="mt-1 text-[10px] text-muted-foreground">Original: {t.closureReason}</p>
                  )}
                </td>
                <td className="px-3 py-2 text-xs">
                  {t.auditStatus ? (
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                        <ShieldCheck className="h-3 w-3" /> Vistoriado
                      </span>
                      <p className="text-[10px] text-muted-foreground">{t.auditedBy || reviewerName}</p>
                      {t.auditNote && <p className="max-w-[220px] text-[10px] text-muted-foreground break-words">{t.auditNote}</p>}
                    </div>
                  ) : (
                    <span className="text-[10px] text-muted-foreground">Nao vistoriado</span>
                  )}
                </td>
                <td className="px-3 py-2 text-right text-card-foreground">
                  {typeof t.rating === 'number' ? `★ ${t.rating}` : '—'}
                </td>
                {canAudit && (
                  <td className="px-3 py-2 min-w-[280px]">
                    <TicketAuditControls ticket={t} onAudit={onAudit} onClear={onClear} />
                  </td>
                )}
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TicketAuditControls({
  ticket,
  onAudit,
  onClear,
}: {
  ticket: ChatTicketRowData;
  onAudit: (ticketId: string, status: ChatTicketAuditStatus, note?: string) => void;
  onClear: (ticketId: string) => void;
}) {
  const [status, setStatus] = useState<ChatTicketAuditStatus>(ticket.auditStatus || 'invalido');
  const [note, setNote] = useState(ticket.auditNote || '');

  useEffect(() => {
    setStatus(ticket.auditStatus || 'invalido');
    setNote(ticket.auditNote || '');
  }, [ticket.id, ticket.auditStatus, ticket.auditNote]);

  return (
    <div className="grid gap-1.5">
      <div className="flex gap-1.5">
        <select
          value={status}
          onChange={e => setStatus(e.target.value as ChatTicketAuditStatus)}
          className="min-w-[130px] rounded border border-input bg-background px-2 py-1 text-xs text-foreground"
        >
          {CHAT_TICKET_AUDIT_STATUS_OPTIONS.map(option => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => onAudit(ticket.id, status, note)}
          className="inline-flex items-center gap-1 rounded bg-primary px-2 py-1 text-[11px] font-medium text-primary-foreground"
          title="Salvar vistoria"
        >
          <Save className="h-3 w-3" /> Salvar
        </button>
        {ticket.auditStatus && (
          <button
            type="button"
            onClick={() => onClear(ticket.id)}
            className="inline-flex items-center gap-1 rounded bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground"
            title="Limpar vistoria"
          >
            <RotateCcw className="h-3 w-3" /> Limpar
          </button>
        )}
      </div>
      <input
        value={note}
        onChange={e => setNote(e.target.value)}
        maxLength={180}
        placeholder="Observacao da vistoria"
        className="w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground"
      />
    </div>
  );
}

function TicketRow({ ticket: t }: { ticket: ChatTicketRowData }) {
  const effectiveReason = getChatTicketEffectiveReason(t);
  return (
    <div className="flex items-center gap-2 rounded-md bg-card px-3 py-2 text-xs flex-wrap">
      <Hash className="h-3 w-3 text-muted-foreground shrink-0" />
      <span className="font-mono text-card-foreground shrink-0">{t.protocol}</span>
      <span className="text-muted-foreground/40 shrink-0">·</span>
      <Calendar className="h-3 w-3 text-muted-foreground shrink-0" />
      <span className="text-muted-foreground shrink-0">{t.date}</span>
      <span className="text-muted-foreground/40 shrink-0">·</span>
      <UserIcon className="h-3 w-3 text-muted-foreground shrink-0" />
      <span className="text-card-foreground truncate max-w-[160px]">{t.technicianName}</span>
      {t.auditStatus && (
        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary shrink-0">
          <ShieldCheck className="h-3 w-3" /> Vistoriado
        </span>
      )}
      <span className={`ml-auto px-2 py-0.5 rounded-full text-[10px] font-medium border shrink-0 ${reasonClass(effectiveReason)}`}>
        {effectiveReason}
      </span>
      {typeof t.rating === 'number' && (
        <span className="text-[10px] text-primary shrink-0">★ {t.rating}</span>
      )}
    </div>
  );
}
