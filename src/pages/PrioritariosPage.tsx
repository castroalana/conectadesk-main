import { useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit3,
  PlayCircle,
  Plus,
  Save,
  Search,
  Send,
  SkipForward,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { DEMAND_ORIGIN_OPTIONS } from '@/types';
import type { DemandOrigin, ExtraPointRequest, PriorityTicket, PriorityTicketStatus } from '@/types';
import TechAvatar from '@/components/TechAvatar';
import { logAudit } from '@/lib/audit';

type CanonicalStatus = Extract<
  PriorityTicketStatus,
  'nao_iniciado' | 'iniciado' | 'pendente' | 'sem_retorno' | 'concluido' | 'reagendado' | 'cancelado'
>;
type ProgressStatus = Extract<CanonicalStatus, 'nao_iniciado' | 'iniciado' | 'pendente' | 'sem_retorno' | 'reagendado'>;
type FinishStatus = Extract<CanonicalStatus, 'concluido' | 'sem_retorno'>;
type MainFilter = 'abertos' | 'concluidos' | 'todos';
type GroupBy = 'nenhum' | 'status' | 'tecnico' | 'data';

type EditDraft = {
  technicianId: string;
  clientName: string;
  clientPhone: string;
  description: string;
  originDepartment: DemandOrigin | '';
  originRequester: string;
  status: CanonicalStatus;
  rescheduledDate: string;
};

const statusLabels: Record<PriorityTicketStatus, string> = {
  nao_iniciado: 'Nao iniciado',
  iniciado: 'Iniciado',
  pendente: 'Pendente',
  sem_retorno: 'Sem retorno',
  concluido: 'Concluido',
  reagendado: 'Reagendado',
  cancelado: 'Cancelado',
  novo: 'Nao iniciado',
  em_atendimento: 'Iniciado',
  resolvido: 'Concluido',
  finalizado: 'Concluido',
};

const statusClasses: Record<PriorityTicketStatus, string> = {
  nao_iniciado: 'bg-warning/10 text-warning',
  iniciado: 'bg-primary/10 text-primary',
  pendente: 'bg-accent/10 text-accent',
  sem_retorno: 'bg-muted text-muted-foreground',
  concluido: 'bg-success/10 text-success',
  reagendado: 'bg-orange-500/10 text-orange-400',
  cancelado: 'bg-destructive/10 text-destructive',
  novo: 'bg-warning/10 text-warning',
  em_atendimento: 'bg-primary/10 text-primary',
  resolvido: 'bg-success/10 text-success',
  finalizado: 'bg-success/10 text-success',
};

const statusOrder: CanonicalStatus[] = [
  'nao_iniciado',
  'iniciado',
  'pendente',
  'sem_retorno',
  'reagendado',
  'concluido',
  'cancelado',
];

const statusFilterOptions: Array<{ value: 'todos' | CanonicalStatus; label: string }> = [
  { value: 'todos', label: 'Todos os status' },
  { value: 'nao_iniciado', label: 'Nao iniciado' },
  { value: 'iniciado', label: 'Iniciado' },
  { value: 'pendente', label: 'Pendente' },
  { value: 'sem_retorno', label: 'Sem retorno' },
  { value: 'reagendado', label: 'Reagendado' },
  { value: 'concluido', label: 'Concluido' },
  { value: 'cancelado', label: 'Cancelado' },
];

const progressStatusOptions: Array<{ value: ProgressStatus; label: string }> = [
  { value: 'nao_iniciado', label: 'Nao iniciado' },
  { value: 'iniciado', label: 'Iniciado' },
  { value: 'pendente', label: 'Pendente' },
  { value: 'sem_retorno', label: 'Sem retorno' },
  { value: 'reagendado', label: 'Reagendado' },
];

const today = () => new Date().toISOString().slice(0, 10);

function normalizeStatus(status: PriorityTicketStatus): CanonicalStatus {
  if (status === 'novo') return 'nao_iniciado';
  if (status === 'em_atendimento') return 'iniciado';
  if (status === 'resolvido' || status === 'finalizado') return 'concluido';
  return status as CanonicalStatus;
}

function isClosedStatus(status: PriorityTicketStatus): boolean {
  return ['concluido', 'resolvido', 'finalizado', 'cancelado'].includes(status);
}

function formatDateTime(value?: string) {
  if (!value) return '-';
  try { return new Date(value).toLocaleString('pt-BR'); } catch { return value; }
}

function formatDate(value?: string) {
  if (!value) return '-';
  try {
    const [year, month, day] = value.slice(0, 10).split('-');
    if (year && month && day) return `${day}/${month}/${year}`;
    return new Date(value).toLocaleDateString('pt-BR');
  } catch {
    return value;
  }
}

function originLabel(origin?: DemandOrigin) {
  return DEMAND_ORIGIN_OPTIONS.find(option => option.value === origin)?.label || '-';
}

function ticketDateKey(ticket: PriorityTicket) {
  return (ticket.assignedAt || ticket.createdAt || '').slice(0, 10);
}

function scoreStatusLabel(request?: ExtraPointRequest) {
  if (!request) return 'Sem pontuacao enviada';
  if (request.status === 'aprovado') return `Pontuado: +${request.points} pts`;
  if (request.status === 'rejeitado') return 'Pontuacao rejeitada';
  return 'Aguardando pontuacao';
}

export default function PrioritariosPage() {
  const { user, hasRole } = useAuth();
  const {
    getTechnicianNames,
    createPriorityTicket,
    updatePriorityTicket,
    removePriorityTicket,
    startPriorityTicket,
    completePriorityTicket,
    getPriorityTickets,
    getExtraPointRequests,
    approveExtraPointRequest,
    getPriorityRotation,
    skipPriorityRotationTurn,
  } = useData();

  const isReviewer = hasRole(['admin', 'gerente', 'rh']);
  const isAdmin = hasRole(['admin']);
  const technicians = getTechnicianNames();
  const extraRequests = getExtraPointRequests();
  const rotation = getPriorityRotation();
  const myRotationPosition = user?.role === 'tecnico'
    ? rotation.order.findIndex(t => t.id === user.id) + 1
    : 0;

  const [mainFilter, setMainFilter] = useState<MainFilter>('abertos');
  const [statusFilter, setStatusFilter] = useState<'todos' | CanonicalStatus>('todos');
  const [technicianFilter, setTechnicianFilter] = useState('todos');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [groupBy, setGroupBy] = useState<GroupBy>('status');
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [scoreDraft, setScoreDraft] = useState<Record<string, { points: string; note: string }>>({});
  const [form, setForm] = useState({
    technicianId: technicians[0]?.id || '',
    clientName: '',
    clientPhone: '',
    description: '',
    originDepartment: '' as DemandOrigin | '',
    originRequester: '',
  });
  const [progressDraft, setProgressDraft] = useState<Record<string, {
    status: ProgressStatus;
    technicianComment: string;
    rescheduledDate: string;
  }>>({});
  const [finishDraft, setFinishDraft] = useState<Record<string, {
    protocol: string;
    technicianComment: string;
    serviceDate: string;
    status: FinishStatus;
  }>>({});

  const visibleTickets = useMemo(() => {
    const base = getPriorityTickets({
      techId: isReviewer ? undefined : user?.id,
      status: mainFilter === 'todos' ? undefined : mainFilter,
    });
    const q = query.trim().toLowerCase();

    return base.filter(ticket => {
      const normalized = normalizeStatus(ticket.status);
      const dateKey = ticketDateKey(ticket);

      if (isReviewer && technicianFilter !== 'todos' && ticket.technicianId !== technicianFilter) return false;
      if (statusFilter !== 'todos' && normalized !== statusFilter) return false;
      if (dateFrom && dateKey < dateFrom) return false;
      if (dateTo && dateKey > dateTo) return false;
      if (!q) return true;

      return ticket.clientName.toLowerCase().includes(q)
        || ticket.clientPhone.toLowerCase().includes(q)
        || ticket.technicianName.toLowerCase().includes(q)
        || ticket.description.toLowerCase().includes(q)
        || originLabel(ticket.originDepartment).toLowerCase().includes(q)
        || (ticket.originRequester || '').toLowerCase().includes(q)
        || (ticket.protocol || '').toLowerCase().includes(q)
        || (ticket.technicianComment || '').toLowerCase().includes(q);
    });
  }, [getPriorityTickets, mainFilter, query, isReviewer, user?.id, technicianFilter, statusFilter, dateFrom, dateTo]);

  const statusCounts = useMemo(() => {
    const counts: Record<CanonicalStatus, number> = {
      nao_iniciado: 0,
      iniciado: 0,
      pendente: 0,
      sem_retorno: 0,
      concluido: 0,
      reagendado: 0,
      cancelado: 0,
    };
    visibleTickets.forEach(ticket => {
      counts[normalizeStatus(ticket.status)] += 1;
    });
    return counts;
  }, [visibleTickets]);

  const groupedTickets = useMemo(() => {
    if (groupBy === 'nenhum') {
      return [{ key: 'todos', label: 'Lista de atendimentos', tickets: visibleTickets }];
    }

    const map = new Map<string, { key: string; label: string; tickets: PriorityTicket[] }>();
    visibleTickets.forEach(ticket => {
      const normalized = normalizeStatus(ticket.status);
      const key =
        groupBy === 'status' ? normalized :
        groupBy === 'tecnico' ? ticket.technicianName :
        ticketDateKey(ticket) || 'sem-data';
      const label =
        groupBy === 'status' ? statusLabels[normalized] :
        groupBy === 'tecnico' ? ticket.technicianName :
        formatDate(ticketDateKey(ticket));

      if (!map.has(key)) map.set(key, { key, label, tickets: [] });
      map.get(key)!.tickets.push(ticket);
    });

    const groups = Array.from(map.values());
    groups.sort((a, b) => {
      if (groupBy === 'status') return statusOrder.indexOf(a.key as CanonicalStatus) - statusOrder.indexOf(b.key as CanonicalStatus);
      if (groupBy === 'data') return a.key < b.key ? 1 : -1;
      return a.label.localeCompare(b.label);
    });
    return groups;
  }, [visibleTickets, groupBy]);

  const getRequestForTicket = (ticket: PriorityTicket) => {
    if (!ticket.extraPointRequestId) return undefined;
    return extraRequests.find(req => req.id === ticket.extraPointRequestId);
  };

  const toggleExpanded = (id: string) => {
    setExpanded(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const tech = rotation.nextTechnician || technicians.find(t => t.id === form.technicianId);
    if (!tech || !form.clientName.trim() || !form.description.trim() || !form.originDepartment || !form.originRequester.trim()) {
      toast.error('Preencha cliente, origem, solicitante e descricao. Verifique se existe tecnico ativo no rodizio.');
      return;
    }

    await createPriorityTicket({
      technicianId: tech.id,
      technicianName: tech.name,
      clientName: form.clientName.trim(),
      clientPhone: form.clientPhone.trim(),
      description: form.description.trim(),
      originDepartment: form.originDepartment,
      originRequester: form.originRequester.trim(),
      createdBy: user?.name || user?.email || 'Gestor',
    });

    void logAudit('priority_ticket_created', {
      technicianId: tech.id,
      technicianName: tech.name,
      clientName: form.clientName.trim(),
      clientPhone: form.clientPhone.trim(),
      description: form.description.trim(),
      originDepartment: form.originDepartment,
      originRequester: form.originRequester.trim(),
      rotationLastAssigned: rotation.lastAssigned?.name || '',
      rotationNextAtCreation: rotation.nextTechnician?.name || '',
    }, { user });
    toast.success('Atendimento prioritario atribuido.');
    setForm({ technicianId: tech.id, clientName: '', clientPhone: '', description: '', originDepartment: '', originRequester: '' });
    setCreating(false);
  };

  const handleSkipNext = async () => {
    if (!rotation.nextTechnician) {
      toast.error('Nao ha tecnico ativo no rodizio.');
      return;
    }
    await skipPriorityRotationTurn(rotation.nextTechnician.id);
    void logAudit('priority_rotation_skipped', {
      technicianId: rotation.nextTechnician.id,
      technicianName: rotation.nextTechnician.name,
      previousLastAssigned: rotation.lastAssigned?.name || '',
    }, { user });
    toast.success(`${rotation.nextTechnician.name} foi pulado e voltou para o fim da fila.`);
  };

  const startEdit = (ticket: PriorityTicket) => {
    setExpanded(prev => ({ ...prev, [ticket.id]: true }));
    setEditingId(ticket.id);
    setEditDraft({
      technicianId: ticket.technicianId,
      clientName: ticket.clientName,
      clientPhone: ticket.clientPhone,
      description: ticket.description,
      originDepartment: ticket.originDepartment || '',
      originRequester: ticket.originRequester || '',
      status: normalizeStatus(ticket.status),
      rescheduledDate: ticket.rescheduledDate || '',
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditDraft(null);
  };

  const saveEdit = async (ticket: PriorityTicket) => {
    if (!editDraft) return;
    const tech = technicians.find(t => t.id === editDraft.technicianId);
    if (!tech || !editDraft.clientName.trim() || !editDraft.description.trim()) {
      toast.error('Preencha tecnico, cliente e descricao.');
      return;
    }

    await updatePriorityTicket(ticket.id, {
      technicianId: tech.id,
      technicianName: tech.name,
      clientName: editDraft.clientName.trim(),
      clientPhone: editDraft.clientPhone.trim(),
      description: editDraft.description.trim(),
      originDepartment: editDraft.originDepartment || undefined,
      originRequester: editDraft.originRequester.trim(),
      status: editDraft.status,
      rescheduledDate: editDraft.status === 'reagendado' ? editDraft.rescheduledDate : undefined,
    });
    void logAudit('priority_ticket_edited', {
      ticketId: ticket.id,
      previous: {
        technicianId: ticket.technicianId,
        technicianName: ticket.technicianName,
        clientName: ticket.clientName,
        status: ticket.status,
      },
      next: {
        technicianId: tech.id,
        technicianName: tech.name,
        clientName: editDraft.clientName.trim(),
        clientPhone: editDraft.clientPhone.trim(),
        description: editDraft.description.trim(),
        originDepartment: editDraft.originDepartment || undefined,
        originRequester: editDraft.originRequester.trim(),
        status: editDraft.status,
        rescheduledDate: editDraft.status === 'reagendado' ? editDraft.rescheduledDate : undefined,
      },
    }, { user });
    toast.success('Prioritario atualizado.');
    cancelEdit();
  };

  const handleDelete = async (ticket: PriorityTicket) => {
    const ok = window.confirm(`Excluir o prioritario de ${ticket.clientName}? Essa acao remove o item da lista, mas nao desfaz pontuacao ja aprovada.`);
    if (!ok) return;
    await removePriorityTicket(ticket.id);
    void logAudit('priority_ticket_deleted', {
      ticketId: ticket.id,
      technicianId: ticket.technicianId,
      technicianName: ticket.technicianName,
      clientName: ticket.clientName,
      clientPhone: ticket.clientPhone,
      status: ticket.status,
      protocol: ticket.protocol,
    }, { user });
    toast.success('Prioritario excluido.');
  };

  const ensureProgressDraft = (ticket: PriorityTicket) => {
    if (progressDraft[ticket.id]) return progressDraft[ticket.id];
    const normalized = normalizeStatus(ticket.status);
    const status: ProgressStatus = isClosedStatus(ticket.status)
      ? 'iniciado'
      : (normalized === 'concluido' || normalized === 'cancelado' ? 'iniciado' : normalized);
    return {
      status,
      technicianComment: ticket.technicianComment || '',
      rescheduledDate: ticket.rescheduledDate || '',
    };
  };

  const setProgress = (id: string, patch: Partial<{ status: ProgressStatus; technicianComment: string; rescheduledDate: string }>) => {
    setProgressDraft(prev => ({
      ...prev,
      [id]: { ...(prev[id] || { status: 'pendente', technicianComment: '', rescheduledDate: '' }), ...patch },
    }));
  };

  const handleSaveProgress = async (ticket: PriorityTicket) => {
    const draft = ensureProgressDraft(ticket);
    if (draft.status === 'reagendado' && !draft.rescheduledDate) {
      toast.error('Informe a data do reagendamento.');
      return;
    }

    await updatePriorityTicket(ticket.id, {
      status: draft.status,
      technicianComment: draft.technicianComment.trim(),
      rescheduledDate: draft.status === 'reagendado' ? draft.rescheduledDate : undefined,
    });
    void logAudit('priority_ticket_status_changed', {
      ticketId: ticket.id,
      technicianId: ticket.technicianId,
      technicianName: ticket.technicianName,
      clientName: ticket.clientName,
      previousStatus: ticket.status,
      nextStatus: draft.status,
      technicianComment: draft.technicianComment.trim(),
      rescheduledDate: draft.status === 'reagendado' ? draft.rescheduledDate : undefined,
    }, { user });
    toast.success('Andamento atualizado.');
  };

  const ensureFinishDraft = (ticket: PriorityTicket) => {
    if (finishDraft[ticket.id]) return finishDraft[ticket.id];
    return {
      protocol: ticket.protocol || '',
      technicianComment: ticket.technicianComment || '',
      serviceDate: ticket.serviceDate || today(),
      status: normalizeStatus(ticket.status) === 'sem_retorno' ? 'sem_retorno' : 'concluido',
    };
  };

  const setFinish = (id: string, patch: Partial<{ protocol: string; technicianComment: string; serviceDate: string; status: FinishStatus }>) => {
    setFinishDraft(prev => ({
      ...prev,
      [id]: { ...(prev[id] || { protocol: '', technicianComment: '', serviceDate: today(), status: 'concluido' }), ...patch },
    }));
  };

  const handleFinish = async (ticket: PriorityTicket) => {
    const draft = ensureFinishDraft(ticket);
    if (!draft.protocol.trim() || !draft.technicianComment.trim() || !draft.serviceDate) {
      toast.error('Informe protocolo, relatorio e data do atendimento.');
      return;
    }
    await completePriorityTicket(ticket.id, {
      protocol: draft.protocol.trim(),
      technicianComment: draft.technicianComment.trim(),
      serviceDate: draft.serviceDate,
      status: draft.status,
    });
    void logAudit('priority_ticket_completed', {
      ticketId: ticket.id,
      technicianId: ticket.technicianId,
      technicianName: ticket.technicianName,
      clientName: ticket.clientName,
      clientPhone: ticket.clientPhone,
      protocol: draft.protocol.trim(),
      technicianComment: draft.technicianComment.trim(),
      serviceDate: draft.serviceDate,
      status: draft.status,
    }, { user });
    toast.success('Atendimento concluido. Agora fica aguardando pontuacao do admin.');
  };

  const handleApproveScore = (request: ExtraPointRequest) => {
    const draft = scoreDraft[request.id] || { points: '', note: '' };
    const points = Number(draft.points || request.points || 0);
    if (!points || points <= 0) {
      toast.error('Informe a pontuacao antes de aprovar.');
      return;
    }
    const reviewer = user?.name || user?.email || 'Admin';
    approveExtraPointRequest(request.id, reviewer, draft.note.trim() || undefined, points);
    void logAudit('priority_extra_approved', {
      requestId: request.id,
      priorityTicketId: request.priorityTicketId,
      technicianId: request.technicianId,
      technicianName: request.technicianName,
      clientName: request.clientName,
      clientPhone: request.clientPhone,
      protocol: request.protocol,
      points,
      note: draft.note.trim() || undefined,
    }, { user });
    toast.success(`Prioritario pontuado: +${points} pts.`);
    setScoreDraft(prev => {
      const next = { ...prev };
      delete next[request.id];
      return next;
    });
  };

  const handleStartTicket = async (ticket: PriorityTicket) => {
    await startPriorityTicket(ticket.id);
    void logAudit('priority_ticket_started', {
      ticketId: ticket.id,
      technicianId: ticket.technicianId,
      technicianName: ticket.technicianName,
      clientName: ticket.clientName,
      clientPhone: ticket.clientPhone,
      previousStatus: ticket.status,
    }, { user });
    toast.success('Atendimento iniciado.');
  };

  const handleReviewerStatusChange = async (ticket: PriorityTicket, status: CanonicalStatus) => {
    await updatePriorityTicket(ticket.id, { status });
    void logAudit('priority_ticket_status_changed', {
      ticketId: ticket.id,
      technicianId: ticket.technicianId,
      technicianName: ticket.technicianName,
      clientName: ticket.clientName,
      previousStatus: ticket.status,
      nextStatus: status,
      changedByReviewer: true,
    }, { user });
  };

  const clearFilters = () => {
    setStatusFilter('todos');
    setTechnicianFilter('todos');
    setDateFrom('');
    setDateTo('');
    setQuery('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground flex items-center gap-2">
            <BellRing className="h-6 w-6 text-primary" /> Atendimentos Prioritarios
          </h1>
          <p className="text-sm text-muted-foreground">
            Atribua atendimentos extras, acompanhe status por tecnico e pontue prioridades concluidas.
          </p>
        </div>
        {isReviewer && (
          <button
            onClick={() => setCreating(v => !v)}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Novo prioritario
          </button>
        )}
      </div>

      <div className="rounded-lg border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Rodizio automatico</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-[11px] text-muted-foreground">Ultimo atribuido</p>
                <p className="text-sm font-semibold text-card-foreground">
                  {rotation.lastAssigned?.name || 'Ainda nenhum'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Proximo atendimento</p>
                <p className="text-sm font-semibold text-primary">
                  {rotation.nextTechnician?.name || 'Sem tecnico ativo'}
                </p>
              </div>
            </div>
            {user?.role === 'tecnico' && myRotationPosition > 0 && (
              <p className="mt-2 text-xs text-muted-foreground">
                Sua posicao no rodizio: <span className="font-semibold text-foreground">{myRotationPosition}</span> de {rotation.order.length}
              </p>
            )}
          </div>
          {isReviewer && rotation.nextTechnician && (
            <button
              onClick={handleSkipNext}
              className="inline-flex items-center gap-2 rounded bg-muted px-3 py-2 text-xs font-medium text-foreground hover:bg-muted/80"
            >
              <SkipForward className="h-4 w-4" /> Pular vez de {rotation.nextTechnician.name}
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {rotation.order.length === 0 ? (
            <span className="text-xs text-muted-foreground">Nenhum tecnico ativo no rodizio.</span>
          ) : (
            rotation.order.map((tech, index) => (
              <span
                key={tech.id}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                  index === 0 ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'
                }`}
              >
                {index + 1}. {tech.name}
              </span>
            ))
          )}
        </div>
      </div>

      {isReviewer && creating && (
        <form onSubmit={handleCreate} className="rounded-lg border bg-card p-4 grid gap-3 md:grid-cols-2">
          <div className="rounded border border-primary/20 bg-primary/5 px-3 py-2">
            <p className="text-xs font-medium text-muted-foreground">Tecnico do rodizio</p>
            <p className="mt-1 text-sm font-semibold text-card-foreground">
              {rotation.nextTechnician?.name || 'Sem tecnico ativo'}
            </p>
          </div>
          <label className="text-xs font-medium text-muted-foreground">
            Cliente
            <input
              value={form.clientName}
              onChange={e => setForm({ ...form, clientName: e.target.value })}
              className="mt-1 w-full rounded border border-input bg-background px-3 py-2 text-sm text-foreground"
              placeholder="Nome do cliente ou empresa"
              required
            />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Telefone
            <input
              value={form.clientPhone}
              onChange={e => setForm({ ...form, clientPhone: e.target.value })}
              className="mt-1 w-full rounded border border-input bg-background px-3 py-2 text-sm text-foreground"
              placeholder="Telefone ou WhatsApp"
            />
          </label>
          <div className="md:col-span-2 grid gap-3 md:grid-cols-[240px_1fr]">
            <label className="text-xs font-medium text-muted-foreground">
              Origem
              <select
                value={form.originDepartment}
                onChange={e => setForm({ ...form, originDepartment: e.target.value as DemandOrigin | '' })}
                className="mt-1 w-full rounded border border-input bg-background px-3 py-2 text-sm text-foreground"
                required
              >
                <option value="">Selecione</option>
                {DEMAND_ORIGIN_OPTIONS.map(option => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-muted-foreground">
              Quem solicitou
              <input
                value={form.originRequester}
                onChange={e => setForm({ ...form, originRequester: e.target.value })}
                className="mt-1 w-full rounded border border-input bg-background px-3 py-2 text-sm text-foreground"
                placeholder="Nome da pessoa solicitante"
                required
              />
            </label>
          </div>
          <label className="text-xs font-medium text-muted-foreground md:col-span-2">
            Descricao do atendimento
            <textarea
              value={form.description}
              onChange={e => setForm({ ...form, description: e.target.value })}
              className="mt-1 w-full rounded border border-input bg-background px-3 py-2 text-sm text-foreground resize-none"
              rows={3}
              placeholder="Descreva o atendimento prioritario"
              required
            />
          </label>
          <div className="md:col-span-2 flex justify-end gap-2">
            <button type="button" onClick={() => setCreating(false)} className="rounded bg-muted px-3 py-2 text-sm text-muted-foreground">
              Cancelar
            </button>
            <button type="submit" className="inline-flex items-center gap-2 rounded bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">
              <Save className="h-4 w-4" /> Atribuir
            </button>
          </div>
        </form>
      )}

      <div className="rounded-lg border bg-card p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1 rounded-lg bg-muted p-1">
            {[
              { key: 'abertos', label: 'Abertos' },
              { key: 'concluidos', label: 'Concluidos' },
              { key: 'todos', label: 'Todos' },
            ].map(item => (
              <button
                key={item.key}
                onClick={() => setMainFilter(item.key as MainFilter)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${mainFilter === item.key ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button onClick={clearFilters} className="text-xs text-muted-foreground hover:text-foreground">
            Limpar filtros
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <label className="text-xs font-medium text-muted-foreground">
            Status
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as typeof statusFilter)}
              className="mt-1 w-full rounded border border-input bg-background px-3 py-2 text-sm text-foreground">
              {statusFilterOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          {isReviewer && (
            <label className="text-xs font-medium text-muted-foreground">
              Tecnico
              <select value={technicianFilter} onChange={e => setTechnicianFilter(e.target.value)}
                className="mt-1 w-full rounded border border-input bg-background px-3 py-2 text-sm text-foreground">
                <option value="todos">Todos os tecnicos</option>
                {technicians.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
          )}
          <label className="text-xs font-medium text-muted-foreground">
            Data inicial
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
              className="mt-1 w-full rounded border border-input bg-background px-3 py-2 text-sm text-foreground" />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Data final
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
              className="mt-1 w-full rounded border border-input bg-background px-3 py-2 text-sm text-foreground" />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Agrupar por
            <select value={groupBy} onChange={e => setGroupBy(e.target.value as GroupBy)}
              className="mt-1 w-full rounded border border-input bg-background px-3 py-2 text-sm text-foreground">
              <option value="status">Status</option>
              <option value="tecnico">Tecnico</option>
              <option value="data">Data</option>
              <option value="nenhum">Sem agrupamento</option>
            </select>
          </label>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="w-full rounded-lg border border-input bg-background pl-9 pr-3 py-2 text-sm text-foreground"
            placeholder="Buscar cliente, tecnico, origem, protocolo ou comentario..."
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {statusOrder.map(status => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${statusClasses[status]}`}
            >
              {statusLabels[status]}: {statusCounts[status]}
            </button>
          ))}
        </div>
      </div>

      {visibleTickets.length === 0 ? (
        <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
          Nenhum atendimento prioritario encontrado.
        </div>
      ) : (
        <div className="space-y-5">
          {groupedTickets.map(group => (
            <section key={group.key} className="space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <h2 className="text-sm font-semibold text-foreground">{group.label}</h2>
                <span className="text-xs text-muted-foreground">{group.tickets.length} atendimento(s)</span>
              </div>
              <div className="grid gap-2">
                {group.tickets.map(ticket => {
                  const normalized = normalizeStatus(ticket.status);
                  const request = getRequestForTicket(ticket);
                  const isOpen = !!expanded[ticket.id];
                  const progress = ensureProgressDraft(ticket);
                  const finish = ensureFinishDraft(ticket);
                  const canTechnicianAct = user?.id === ticket.technicianId && !isClosedStatus(ticket.status);
                  const isEditing = editingId === ticket.id && !!editDraft;
                  const score = request ? scoreDraft[request.id] || { points: request.points > 0 ? String(request.points) : '', note: '' } : undefined;

                  return (
                    <div key={ticket.id} className="rounded-lg border bg-card overflow-hidden">
                      <button
                        type="button"
                        onClick={() => toggleExpanded(ticket.id)}
                        className="w-full p-4 text-left hover:bg-muted/20 transition-colors"
                      >
                        <div className="grid gap-3 md:grid-cols-[160px_220px_1fr_150px_120px] md:items-center">
                          <div className="flex items-center gap-2">
                            {isOpen ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${statusClasses[normalized]}`}>
                              {statusLabels[normalized]}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-2 text-sm font-semibold text-card-foreground">
                            <TechAvatar techId={ticket.technicianId} name={ticket.technicianName} size="xs" />
                            <span className="truncate">{ticket.technicianName}</span>
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-card-foreground truncate">{ticket.clientName}</p>
                            <p className="text-[11px] text-muted-foreground truncate">
                              {originLabel(ticket.originDepartment)}
                              {ticket.originRequester ? `: ${ticket.originRequester}` : ''}
                              {' | '}
                              {scoreStatusLabel(request)}
                            </p>
                          </div>
                          <p className="text-xs text-muted-foreground md:text-right">{formatDate(ticketDateKey(ticket))}</p>
                          <span className="justify-self-start md:justify-self-end rounded bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground">
                            {isOpen ? 'Recolher' : 'Expandir'}
                          </span>
                        </div>
                      </button>

                      {isOpen && (
                        <div className="border-t border-border p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-[11px] text-muted-foreground">
                              <p>Criado em {formatDateTime(ticket.createdAt)}</p>
                              <p className={ticket.startedAt ? 'text-primary' : 'text-warning'}>
                                {ticket.startedAt ? `Iniciado em ${formatDateTime(ticket.startedAt)}` : 'Ainda nao iniciado'}
                              </p>
                            </div>
                            {isReviewer && (
                              <div className="flex flex-wrap gap-2">
                                <button onClick={() => startEdit(ticket)}
                                  className="inline-flex items-center gap-1 rounded bg-muted px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted/80">
                                  <Edit3 className="h-3.5 w-3.5" /> Editar
                                </button>
                                {isAdmin && (
                                  <button onClick={() => handleDelete(ticket)}
                                    className="inline-flex items-center gap-1 rounded bg-destructive/10 px-2.5 py-1.5 text-xs font-medium text-destructive">
                                    <Trash2 className="h-3.5 w-3.5" /> Excluir
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {isEditing ? (
                            <div className="mt-4 rounded-lg border bg-muted/20 p-3">
                              <div className="grid gap-3 md:grid-cols-2">
                                <label className="text-xs font-medium text-muted-foreground">
                                  Tecnico
                                  <select value={editDraft.technicianId} onChange={e => setEditDraft({ ...editDraft, technicianId: e.target.value })}
                                    className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground">
                                    {technicians.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                                  </select>
                                </label>
                                <label className="text-xs font-medium text-muted-foreground">
                                  Status
                                  <select value={editDraft.status} onChange={e => setEditDraft({ ...editDraft, status: e.target.value as CanonicalStatus })}
                                    className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground">
                                    {statusOrder.map(status => <option key={status} value={status}>{statusLabels[status]}</option>)}
                                  </select>
                                </label>
                                <label className="text-xs font-medium text-muted-foreground">
                                  Cliente
                                  <input value={editDraft.clientName} onChange={e => setEditDraft({ ...editDraft, clientName: e.target.value })}
                                    className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground" />
                                </label>
                                <label className="text-xs font-medium text-muted-foreground">
                                  Telefone
                                  <input value={editDraft.clientPhone} onChange={e => setEditDraft({ ...editDraft, clientPhone: e.target.value })}
                                    className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground" />
                                </label>
                                <label className="text-xs font-medium text-muted-foreground">
                                  Origem
                                  <select value={editDraft.originDepartment} onChange={e => setEditDraft({ ...editDraft, originDepartment: e.target.value as DemandOrigin | '' })}
                                    className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground">
                                    <option value="">Selecione</option>
                                    {DEMAND_ORIGIN_OPTIONS.map(option => (
                                      <option key={option.value} value={option.value}>{option.label}</option>
                                    ))}
                                  </select>
                                </label>
                                <label className="text-xs font-medium text-muted-foreground">
                                  Quem solicitou
                                  <input value={editDraft.originRequester} onChange={e => setEditDraft({ ...editDraft, originRequester: e.target.value })}
                                    className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground" />
                                </label>
                                {editDraft.status === 'reagendado' && (
                                  <label className="text-xs font-medium text-muted-foreground md:col-span-2">
                                    Data do reagendamento
                                    <input type="date" value={editDraft.rescheduledDate} onChange={e => setEditDraft({ ...editDraft, rescheduledDate: e.target.value })}
                                      className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground" />
                                  </label>
                                )}
                                <label className="text-xs font-medium text-muted-foreground md:col-span-2">
                                  Descricao
                                  <textarea value={editDraft.description} onChange={e => setEditDraft({ ...editDraft, description: e.target.value })}
                                    rows={3}
                                    className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground resize-none" />
                                </label>
                              </div>
                              <div className="mt-3 flex justify-end gap-2">
                                <button onClick={cancelEdit} className="rounded bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground">
                                  Cancelar
                                </button>
                                <button onClick={() => saveEdit(ticket)} className="inline-flex items-center gap-1 rounded bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
                                  <Save className="h-3.5 w-3.5" /> Salvar
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="mt-3 grid gap-2 md:grid-cols-4 text-sm">
                                <div className="rounded bg-muted/30 p-3">
                                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Cliente</p>
                                  <p className="text-card-foreground break-words">{ticket.clientName}</p>
                                </div>
                                <div className="rounded bg-muted/30 p-3">
                                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Telefone / WhatsApp</p>
                                  <p className="text-card-foreground break-words">{ticket.clientPhone || '-'}</p>
                                </div>
                                <div className="rounded bg-muted/30 p-3">
                                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Origem</p>
                                  <p className="text-card-foreground break-words">{originLabel(ticket.originDepartment)}</p>
                                </div>
                                <div className="rounded bg-muted/30 p-3">
                                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Quem solicitou</p>
                                  <p className="text-card-foreground break-words">{ticket.originRequester || '-'}</p>
                                </div>
                              </div>

                              <div className="mt-3 rounded bg-muted/40 p-3">
                                <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Solicitacao</p>
                                <p className="text-sm text-card-foreground whitespace-pre-wrap">{ticket.description}</p>
                              </div>

                              <div className="mt-3 grid gap-2 md:grid-cols-4 text-sm">
                                <div>
                                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Status</p>
                                  {isReviewer ? (
                                    <select
                                      value={normalized}
                                      onChange={e => { void handleReviewerStatusChange(ticket, e.target.value as CanonicalStatus); }}
                                      className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground"
                                    >
                                      {statusOrder.map(status => <option key={status} value={status}>{statusLabels[status]}</option>)}
                                    </select>
                                  ) : (
                                    <p className="text-card-foreground">{statusLabels[normalized]}</p>
                                  )}
                                </div>
                                <div>
                                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Atualizado</p>
                                  <p className="text-card-foreground">{formatDateTime(ticket.updatedAt || ticket.createdAt)}</p>
                                </div>
                                <div>
                                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Reagendamento</p>
                                  <p className="text-card-foreground">{ticket.rescheduledDate ? formatDate(ticket.rescheduledDate) : '-'}</p>
                                </div>
                                <div>
                                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Pontuacao</p>
                                  <p className="text-card-foreground">{scoreStatusLabel(request)}</p>
                                </div>
                              </div>

                              {(ticket.protocol || ticket.technicianComment || ticket.serviceDate) && (
                                <div className="mt-3 grid gap-2 md:grid-cols-3 text-sm">
                                  {ticket.protocol && (
                                    <div>
                                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Protocolo</p>
                                      <p className="text-card-foreground">{ticket.protocol}</p>
                                    </div>
                                  )}
                                  {ticket.serviceDate && (
                                    <div>
                                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Data atendimento</p>
                                      <p className="text-card-foreground">{formatDate(ticket.serviceDate)}</p>
                                    </div>
                                  )}
                                  {ticket.technicianComment && (
                                    <div className="md:col-span-3">
                                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Relatorio do tecnico</p>
                                      <p className="text-card-foreground whitespace-pre-wrap">{ticket.technicianComment}</p>
                                    </div>
                                  )}
                                </div>
                              )}

                              {isReviewer && request && (
                                <div className="mt-4 rounded-lg border border-success/20 bg-success/5 p-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                      <p className="text-xs font-semibold text-card-foreground">Pontuacao do prioritario</p>
                                      <p className="text-[11px] text-muted-foreground">
                                        {request.status === 'pendente'
                                          ? 'Tecnico concluiu. Agora falta apenas pontuar e aprovar.'
                                          : scoreStatusLabel(request)}
                                      </p>
                                    </div>
                                    {request.status === 'aprovado' && (
                                      <span className="inline-flex items-center gap-1 rounded bg-success/10 px-2 py-1 text-xs font-medium text-success">
                                        <CheckCircle className="h-3.5 w-3.5" /> +{request.points} pts
                                      </span>
                                    )}
                                  </div>
                                  {request.status === 'pendente' && (
                                    <div className="mt-3 grid gap-2 md:grid-cols-[140px_1fr_auto]">
                                      <input
                                        type="number"
                                        min={1}
                                        value={score?.points || ''}
                                        onChange={e => setScoreDraft(prev => ({ ...prev, [request.id]: { ...(prev[request.id] || { points: '', note: '' }), points: e.target.value } }))}
                                        className="rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground"
                                        placeholder="Pontos"
                                      />
                                      <input
                                        value={score?.note || ''}
                                        onChange={e => setScoreDraft(prev => ({ ...prev, [request.id]: { ...(prev[request.id] || { points: '', note: '' }), note: e.target.value } }))}
                                        className="rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground"
                                        placeholder="Observacao opcional"
                                      />
                                      <button onClick={() => handleApproveScore(request)}
                                        className="inline-flex items-center justify-center gap-2 rounded bg-success px-3 py-1.5 text-xs font-medium text-success-foreground">
                                        <CheckCircle className="h-4 w-4" /> Pontuar
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )}

                              {canTechnicianAct && (
                                <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_1fr]">
                                  <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
                                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                      <p className="text-xs font-semibold text-card-foreground">Andamento do atendimento</p>
                                      {normalized === 'nao_iniciado' && (
                                        <button onClick={() => handleStartTicket(ticket)}
                                          className="inline-flex items-center gap-2 rounded bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
                                          <PlayCircle className="h-4 w-4" /> Iniciar
                                        </button>
                                      )}
                                    </div>
                                    <div className="grid gap-2">
                                      <label className="text-xs font-medium text-muted-foreground">
                                        Status atual
                                        <select value={progress.status} onChange={e => setProgress(ticket.id, { status: e.target.value as ProgressStatus })}
                                          className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground">
                                          {progressStatusOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                                        </select>
                                      </label>
                                      {progress.status === 'reagendado' && (
                                        <label className="text-xs font-medium text-muted-foreground">
                                          Nova data
                                          <input type="date" value={progress.rescheduledDate} onChange={e => setProgress(ticket.id, { rescheduledDate: e.target.value })}
                                            className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground" />
                                        </label>
                                      )}
                                      <label className="text-xs font-medium text-muted-foreground">
                                        Comentario de andamento
                                        <textarea value={progress.technicianComment} onChange={e => setProgress(ticket.id, { technicianComment: e.target.value })}
                                          rows={3}
                                          className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground resize-none" />
                                      </label>
                                    </div>
                                    <div className="mt-3 flex justify-end">
                                      <button onClick={() => handleSaveProgress(ticket)}
                                        className="inline-flex items-center gap-2 rounded bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
                                        <Save className="h-4 w-4" /> Salvar andamento
                                      </button>
                                    </div>
                                  </div>

                                  <div className="rounded-lg border border-success/20 bg-success/5 p-3">
                                    <p className="mb-3 text-xs font-semibold text-card-foreground">Conclusao para ponto extra</p>
                                    <div className="grid gap-2">
                                      <label className="text-xs font-medium text-muted-foreground">
                                        Protocolo *
                                        <input value={finish.protocol} onChange={e => setFinish(ticket.id, { protocol: e.target.value })}
                                          className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground" />
                                      </label>
                                      <label className="text-xs font-medium text-muted-foreground">
                                        Data do atendimento *
                                        <input type="date" value={finish.serviceDate} onChange={e => setFinish(ticket.id, { serviceDate: e.target.value })}
                                          className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground" />
                                      </label>
                                      <label className="text-xs font-medium text-muted-foreground">
                                        Status final
                                        <select value={finish.status} onChange={e => setFinish(ticket.id, { status: e.target.value as FinishStatus })}
                                          className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground">
                                          <option value="concluido">Concluido</option>
                                          <option value="sem_retorno">Sem retorno</option>
                                        </select>
                                      </label>
                                      <label className="text-xs font-medium text-muted-foreground">
                                        Relatorio / comentario *
                                        <textarea value={finish.technicianComment} onChange={e => setFinish(ticket.id, { technicianComment: e.target.value })}
                                          rows={3}
                                          className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-sm text-foreground resize-none" />
                                      </label>
                                    </div>
                                    <div className="mt-3 flex justify-end">
                                      <button onClick={() => handleFinish(ticket)}
                                        className="inline-flex items-center gap-2 rounded bg-success px-3 py-1.5 text-xs font-medium text-success-foreground">
                                        <Send className="h-4 w-4" /> Enviar como concluido
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}

                              {isReviewer && (
                                <div className="mt-3 flex flex-wrap justify-end gap-2">
                                  {ticket.status !== 'cancelado' && !isClosedStatus(ticket.status) && (
                                    <button onClick={() => { void handleReviewerStatusChange(ticket, 'cancelado'); }}
                                      className="inline-flex items-center gap-1 rounded bg-destructive/10 px-2.5 py-1 text-xs font-medium text-destructive">
                                      <XCircle className="h-3.5 w-3.5" /> Cancelar
                                    </button>
                                  )}
                                  {normalized === 'nao_iniciado' && (
                                    <span className="inline-flex items-center gap-1 text-xs text-warning">
                                      <Clock className="h-3.5 w-3.5" /> Aguardando tecnico
                                    </span>
                                  )}
                                  {ticket.extraPointRequestId && (
                                    <span className="inline-flex items-center gap-1 text-xs text-success">
                                      <CheckCircle className="h-3.5 w-3.5" /> Aguardando pontuacao/aprovacao
                                    </span>
                                  )}
                                </div>
                              )}

                              {!isReviewer && normalized === 'nao_iniciado' && (
                                <p className="mt-3 inline-flex items-center gap-1 text-xs text-warning">
                                  <UserCheck className="h-3.5 w-3.5" /> Novo atendimento prioritario atribuido a voce.
                                </p>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
