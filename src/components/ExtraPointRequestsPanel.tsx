import { useState } from 'react';
import { useData } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';
import { DEMAND_ORIGIN_OPTIONS } from '@/types';
import type { DemandOrigin, ExtraPointRequest } from '@/types';
import { CheckCircle, XCircle, Clock, Trash2, Phone, User, Hash, Calendar, MessageSquare, Pencil, Save, X, ArrowRightLeft, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import TechAvatar from '@/components/TechAvatar';
import { formatMonthLabel } from '@/lib/utils';
import { logAudit } from '@/lib/audit';

interface Props {
  /** Se passado, mostra apenas pedidos desse técnico. */
  techId?: string;
  /** Título do painel. */
  title?: string;
  /** Aba aberta por padrão. */
  initialTab?: ExtraPointRequest['status'] | 'todos';
  /** Quando true, esconde a coluna do técnico (já implícita). */
  hideTechnician?: boolean;
}

const statusConfig = {
  pendente: { label: 'Pendente', icon: Clock, color: 'text-warning', bg: 'bg-warning/10' },
  aprovado: { label: 'Aprovado', icon: CheckCircle, color: 'text-success', bg: 'bg-success/10' },
  rejeitado: { label: 'Rejeitado', icon: XCircle, color: 'text-destructive', bg: 'bg-destructive/10' },
};

function formatMonth(yyyymm: string) {
  if (!yyyymm) return '—';
  return formatMonthLabel(yyyymm, 'short');
}

function formatDate(iso: string) {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleDateString('pt-BR'); } catch { return iso; }
}

function originLabel(origin?: DemandOrigin) {
  return DEMAND_ORIGIN_OPTIONS.find(option => option.value === origin)?.label || '-';
}

export default function ExtraPointRequestsPanel({ techId, title = 'Pedidos de Ponto Extra', initialTab = 'pendente', hideTechnician }: Props) {
  const { user, hasRole } = useAuth();
  const { getExtraPointRequests, approveExtraPointRequest, rejectExtraPointRequest, removeExtraPointRequest, updateExtraPointRequest } = useData();
  const [tab, setTab] = useState<ExtraPointRequest['status'] | 'todos'>(initialTab);
  const [noteByReq, setNoteByReq] = useState<Record<string, string>>({});
  const [pointsByReq, setPointsByReq] = useState<Record<string, number>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Partial<ExtraPointRequest>>({});

  const isAdmin = hasRole(['admin']);
  const isReviewer = hasRole(['admin', 'gerente']);
  const requests = getExtraPointRequests({ techId, status: tab === 'todos' ? undefined : tab });

  const startEdit = (req: ExtraPointRequest) => {
    setEditingId(req.id);
    setEditDraft({
      points: req.points,
      summary: req.summary,
      clientName: req.clientName,
      clientPhone: req.clientPhone,
      protocol: req.protocol,
      serviceDate: req.serviceDate,
      originDepartment: req.originDepartment,
      originRequester: req.originRequester,
      reviewerNote: req.reviewerNote,
      status: req.status,
    });
  };

  const cancelEdit = () => { setEditingId(null); setEditDraft({}); };

  const saveEdit = (req: ExtraPointRequest) => {
    const patch: any = {};
    (['points','summary','clientName','clientPhone','protocol','serviceDate','originDepartment','originRequester','reviewerNote','status'] as const).forEach(k => {
      if (editDraft[k] !== undefined && editDraft[k] !== (req as any)[k]) patch[k] = editDraft[k];
    });
    if (Object.keys(patch).length === 0) { cancelEdit(); return; }
    const finalStatus = (patch.status ?? req.status) as ExtraPointRequest['status'];
    if (finalStatus === 'aprovado' && Number(patch.points ?? req.points) <= 0) {
      toast.error('Defina uma pontuação maior que zero para aprovar.');
      return;
    }
    if (patch.status && patch.status !== req.status) {
      patch.reviewedBy = user?.name || user?.email || 'Gestor';
      patch.reviewedAt = new Date().toISOString();
    }
    updateExtraPointRequest(req.id, patch);
    void logAudit('extra_point_edited', {
      requestId: req.id,
      technicianId: req.technicianId,
      technicianName: req.technicianName,
      previousStatus: req.status,
      patch,
      protocol: req.protocol,
      clientName: req.clientName,
    }, { user });
    toast.success('Pedido atualizado');
    cancelEdit();
  };

  const handleRemove = (req: ExtraPointRequest) => {
    if (!window.confirm(`Remover este pedido de ${req.technicianName}? Essa ação não pode ser desfeita.`)) return;
    removeExtraPointRequest(req.id);
    void logAudit('extra_point_removed', {
      requestId: req.id,
      technicianId: req.technicianId,
      technicianName: req.technicianName,
      status: req.status,
      points: req.points,
      protocol: req.protocol,
      clientName: req.clientName,
    }, { user });
    toast('Pedido removido');
  };

  const handleDecision = (req: ExtraPointRequest, decision: 'aprovado' | 'rejeitado') => {
    const reviewer = user?.name || user?.email || 'Gestor';
    const note = noteByReq[req.id]?.trim() || undefined;
    if (decision === 'aprovado') {
      // Atendimento transferido: pontuação fixa = 1 (não pede ao gestor).
      const pts = req.kind === 'atendimento_transferido' ? 1 : pointsByReq[req.id];
      if (req.kind !== 'atendimento_transferido' && (!pts || pts <= 0)) {
        toast.error('Defina a pontuação antes de aprovar.');
        return;
      }
      approveExtraPointRequest(req.id, reviewer, note, pts);
      void logAudit('extra_point_approved', {
        requestId: req.id,
        technicianId: req.technicianId,
        technicianName: req.technicianName,
        points: pts,
        note,
        protocol: req.protocol,
        clientName: req.clientName,
        kind: req.kind || 'ponto_extra',
        source: req.source || 'manual',
      }, { user });
      toast.success(`Pedido aprovado: +${pts} pts`);
    } else {
      rejectExtraPointRequest(req.id, reviewer, note);
      void logAudit('extra_point_rejected', {
        requestId: req.id,
        technicianId: req.technicianId,
        technicianName: req.technicianName,
        points: req.points,
        note,
        protocol: req.protocol,
        clientName: req.clientName,
        kind: req.kind || 'ponto_extra',
        source: req.source || 'manual',
      }, { user });
      toast.error('Pedido rejeitado');
    }
    setNoteByReq(prev => { const n = { ...prev }; delete n[req.id]; return n; });
    setPointsByReq(prev => { const n = { ...prev }; delete n[req.id]; return n; });
  };

  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display text-lg font-semibold text-card-foreground flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-primary" /> {title}
        </h2>
        <div className="flex gap-1">
          {(['pendente', 'aprovado', 'rejeitado', 'todos'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                tab === t ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'
              }`}>
              {t === 'todos' ? 'Todos' : statusConfig[t].label}
            </button>
          ))}
        </div>
      </div>

      {requests.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-6">
          Nenhum pedido {tab !== 'todos' ? statusConfig[tab].label.toLowerCase() : ''} no momento.
        </p>
      ) : (
        <div className="space-y-3">
          <AnimatePresence>
            {requests.map(req => {
              const cfg = statusConfig[req.status];
              const Icon = cfg.icon;
              return (
                <motion.div key={req.id}
                  initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className="rounded-lg border bg-muted/20 p-4">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {!hideTechnician && (
                          <span className="inline-flex items-center gap-2">
                            <TechAvatar techId={req.technicianId} name={req.technicianName} size="xs" />
                            <span className="text-sm font-semibold text-card-foreground">{req.technicianName}</span>
                          </span>
                        )}
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${cfg.bg} ${cfg.color}`}>
                          <Icon className="h-3 w-3" /> {cfg.label}
                        </span>
                        {req.kind === 'atendimento_transferido' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 text-primary px-2 py-0.5 text-[10px] font-medium">
                            <ArrowRightLeft className="h-3 w-3" /> Atendimento transferido · 1 pt
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 text-accent px-2 py-0.5 text-[10px] font-medium">
                            <Sparkles className="h-3 w-3" /> Ponto extra
                          </span>
                        )}
                        <span className="text-[10px] text-muted-foreground">
                          Mês: {formatMonth(req.serviceMonth)}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Criado em {formatDate(req.createdAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      {req.status === 'aprovado' ? (
                        <>
                          <p className="text-2xl font-display font-bold text-success">+{req.points}</p>
                          <p className="text-[10px] text-muted-foreground">pts aprovados</p>
                        </>
                      ) : req.status === 'pendente' ? (
                        <>
                          <p className="text-xs font-medium text-warning">A definir</p>
                          <p className="text-[10px] text-muted-foreground">pelo gestor</p>
                        </>
                      ) : (
                        <p className="text-[10px] text-muted-foreground">—</p>
                      )}
                    </div>
                  </div>

                  {editingId === req.id ? (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2 text-xs">
                      <label className="flex flex-col gap-1">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Cliente</span>
                        <input className="rounded border border-input bg-background px-2 py-1 text-foreground"
                          value={editDraft.clientName ?? ''} onChange={e => setEditDraft(d => ({ ...d, clientName: e.target.value }))} />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Telefone</span>
                        <input className="rounded border border-input bg-background px-2 py-1 text-foreground"
                          value={editDraft.clientPhone ?? ''} onChange={e => setEditDraft(d => ({ ...d, clientPhone: e.target.value }))} />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Protocolo</span>
                        <input className="rounded border border-input bg-background px-2 py-1 text-foreground"
                          value={editDraft.protocol ?? ''} onChange={e => setEditDraft(d => ({ ...d, protocol: e.target.value }))} />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Data atendimento</span>
                        <input type="date" className="rounded border border-input bg-background px-2 py-1 text-foreground"
                          value={editDraft.serviceDate ?? ''} onChange={e => setEditDraft(d => ({ ...d, serviceDate: e.target.value }))} />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Origem</span>
                        <select
                          className="rounded border border-input bg-background px-2 py-1 text-foreground"
                          value={editDraft.originDepartment ?? ''}
                          onChange={e => setEditDraft(d => ({
                            ...d,
                            originDepartment: e.target.value ? e.target.value as DemandOrigin : undefined,
                          }))}
                        >
                          <option value="">Selecione</option>
                          {DEMAND_ORIGIN_OPTIONS.map(option => (
                            <option key={option.value} value={option.value}>{option.label}</option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Quem solicitou</span>
                        <input className="rounded border border-input bg-background px-2 py-1 text-foreground"
                          value={editDraft.originRequester ?? ''} onChange={e => setEditDraft(d => ({ ...d, originRequester: e.target.value }))} />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Pontuação</span>
                        <input type="number" min={0} max={500} className="rounded border border-input bg-background px-2 py-1 text-foreground"
                          value={editDraft.points ?? 0} onChange={e => setEditDraft(d => ({ ...d, points: Number(e.target.value) }))} />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Status</span>
                        <select
                          className="rounded border border-input bg-background px-2 py-1 text-foreground"
                          value={editDraft.status ?? req.status}
                          onChange={e => setEditDraft(d => ({ ...d, status: e.target.value as ExtraPointRequest['status'] }))}
                        >
                          <option value="pendente">Pendente</option>
                          <option value="aprovado">Aprovado</option>
                          <option value="rejeitado">Rejeitado</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 sm:col-span-2">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Resumo</span>
                        <textarea rows={2} className="rounded border border-input bg-background px-2 py-1 text-foreground"
                          value={editDraft.summary ?? ''} onChange={e => setEditDraft(d => ({ ...d, summary: e.target.value }))} />
                      </label>
                      <label className="flex flex-col gap-1 sm:col-span-2">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Comentário do revisor</span>
                        <input className="rounded border border-input bg-background px-2 py-1 text-foreground"
                          value={editDraft.reviewerNote ?? ''} onChange={e => setEditDraft(d => ({ ...d, reviewerNote: e.target.value }))} />
                      </label>
                      <div className="sm:col-span-2 flex justify-end gap-2 mt-1">
                        <button onClick={cancelEdit}
                          className="flex items-center gap-1 rounded bg-muted px-3 py-1 text-xs font-medium text-foreground hover:bg-muted/80">
                          <X className="h-3 w-3" /> Cancelar
                        </button>
                        <button onClick={() => saveEdit(req)}
                          className="flex items-center gap-1 rounded bg-primary px-3 py-1 text-xs font-medium text-primary-foreground hover:opacity-90">
                          <Save className="h-3 w-3" /> Salvar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="grid gap-2 sm:grid-cols-2 mt-3 text-xs">
                        <div className="flex items-start gap-2">
                          <User className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Cliente</p>
                            <p className="text-card-foreground break-words">{req.clientName}</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <Phone className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Telefone</p>
                            <p className="text-card-foreground break-words">{req.clientPhone}</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <Hash className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Protocolo</p>
                            <p className="text-card-foreground break-words">{req.protocol}</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <Calendar className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Data atendimento</p>
                            <p className="text-card-foreground">{formatDate(req.serviceDate)}</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <MessageSquare className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Origem</p>
                            <p className="text-card-foreground break-words">{originLabel(req.originDepartment)}</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <User className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Quem solicitou</p>
                            <p className="text-card-foreground break-words">{req.originRequester || '-'}</p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 rounded bg-muted/50 p-2">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Resumo</p>
                        <p className="text-xs text-card-foreground whitespace-pre-wrap">{req.summary}</p>
                      </div>

                      {req.reviewedBy && (
                        <p className="text-[11px] text-muted-foreground mt-2">
                          Revisado por <strong>{req.reviewedBy}</strong> em {formatDate(req.reviewedAt || '')}
                          {req.reviewerNote && <> — “{req.reviewerNote}”</>}
                        </p>
                      )}

                      {isReviewer && req.status === 'pendente' && (
                        <div className="mt-3 space-y-2">
                          <div className="flex flex-col sm:flex-row gap-2">
                            {req.kind === 'atendimento_transferido' ? (
                              <div className="sm:w-44 rounded border border-dashed border-primary/40 bg-primary/5 px-2 py-1.5 text-[11px] text-primary flex items-center gap-1">
                                <ArrowRightLeft className="h-3 w-3" /> Pontuação fixa: <strong>+1</strong>
                              </div>
                            ) : (
                              <div className="sm:w-32">
                                <label className="block text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Pontuação *</label>
                                <input
                                  type="number" min={1} max={500}
                                  value={pointsByReq[req.id] || ''}
                                  onChange={e => setPointsByReq(prev => ({ ...prev, [req.id]: Number(e.target.value) }))}
                                  placeholder="Ex: 10"
                                  className="w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground"
                                />
                              </div>
                            )}
                            <div className="flex-1">
                              <label className="block text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Comentário (opcional)</label>
                              <input
                                value={noteByReq[req.id] || ''}
                                onChange={e => setNoteByReq(prev => ({ ...prev, [req.id]: e.target.value }))}
                                placeholder="Justificativa, observação..."
                                className="w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground"
                              />
                            </div>
                          </div>
                          <div className="flex gap-2 justify-end flex-wrap">
                            {isAdmin && (
                              <button onClick={() => startEdit(req)}
                                className="flex items-center gap-1 rounded bg-muted px-3 py-1 text-xs font-medium text-foreground hover:bg-muted/80">
                                <Pencil className="h-3 w-3" /> Editar
                              </button>
                            )}
                            <button onClick={() => handleDecision(req, 'aprovado')}
                              className="flex items-center gap-1 rounded bg-success px-3 py-1 text-xs font-medium text-success-foreground hover:opacity-90">
                              <CheckCircle className="h-3 w-3" /> Aprovar
                            </button>
                            <button onClick={() => handleDecision(req, 'rejeitado')}
                              className="flex items-center gap-1 rounded bg-destructive px-3 py-1 text-xs font-medium text-destructive-foreground hover:opacity-90">
                              <XCircle className="h-3 w-3" /> Rejeitar
                            </button>
                          </div>
                        </div>
                      )}

                      {isReviewer && req.status !== 'pendente' && (
                        <div className="mt-2 flex justify-end gap-3">
                          {isAdmin && (
                            <button onClick={() => startEdit(req)}
                              className="text-[11px] text-muted-foreground hover:text-primary flex items-center gap-1">
                              <Pencil className="h-3 w-3" /> Editar
                            </button>
                          )}
                          <button onClick={() => handleRemove(req)}
                            className="text-[11px] text-muted-foreground hover:text-destructive flex items-center gap-1">
                            <Trash2 className="h-3 w-3" /> Remover do histórico
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
