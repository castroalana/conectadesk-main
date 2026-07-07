import { useState } from 'react';
import { useData } from '@/contexts/DataContext';
import { Plus, Send, Sparkles, ArrowRightLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { DEMAND_ORIGIN_OPTIONS } from '@/types';
import type { DemandOrigin, ExtraPointRequestKind } from '@/types';
import { logAudit } from '@/lib/audit';

interface Props {
  technicianId: string;
  technicianName: string;
}

const empty = {
  summary: '',
  clientName: '',
  clientPhone: '',
  serviceDate: new Date().toISOString().split('T')[0],
  protocol: '',
  originDepartment: '' as DemandOrigin | '',
  originRequester: '',
};

export default function ExtraPointRequestForm({ technicianId, technicianName }: Props) {
  const { submitExtraPointRequest, getExtraPointRequests } = useData();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ExtraPointRequestKind>('ponto_extra');
  const [form, setForm] = useState({ ...empty });

  const myRequests = getExtraPointRequests({ techId: technicianId });
  const transferred = myRequests.filter(r => r.kind === 'atendimento_transferido');
  const extras = myRequests.filter(r => r.kind !== 'atendimento_transferido');

  const pendingExtras = extras.filter(r => r.status === 'pendente').length;
  const approvedExtras = extras.filter(r => r.status === 'aprovado').length;
  const rejectedExtras = extras.filter(r => r.status === 'rejeitado').length;
  const totalApprovedPoints = extras
    .filter(r => r.status === 'aprovado')
    .reduce((s, r) => s + r.points, 0);

  const transferredPending = transferred.filter(r => r.status === 'pendente').length;
  const transferredApproved = transferred.filter(r => r.status === 'aprovado').length;
  const transferredRejected = transferred.filter(r => r.status === 'rejeitado').length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (kind === 'atendimento_transferido') {
      if (!form.protocol.trim()) {
        toast.error('Protocolo é obrigatório para atendimento transferido.');
        return;
      }
    } else {
      if (!form.summary.trim() || !form.clientName.trim() || !form.protocol.trim()) {
        toast.error('Preencha todos os campos obrigatórios.');
        return;
      }
    }
    if (!form.originDepartment || !form.originRequester.trim()) {
      toast.error('Informe a origem e quem solicitou a demanda.');
      return;
    }
    submitExtraPointRequest({
      technicianId,
      technicianName,
      summary: form.summary.trim(),
      clientName: form.clientName.trim(),
      clientPhone: form.clientPhone.trim(),
      serviceDate: form.serviceDate,
      protocol: form.protocol.trim(),
      originDepartment: form.originDepartment,
      originRequester: form.originRequester.trim(),
      points: kind === 'atendimento_transferido' ? 1 : 0,
      kind,
    });
    void logAudit('extra_point_requested', {
      technicianId,
      technicianName,
      summary: form.summary.trim(),
      clientName: form.clientName.trim(),
      clientPhone: form.clientPhone.trim(),
      serviceDate: form.serviceDate,
      protocol: form.protocol.trim(),
      originDepartment: form.originDepartment,
      originRequester: form.originRequester.trim(),
      points: kind === 'atendimento_transferido' ? 1 : 0,
      kind,
    });
    toast.success(
      kind === 'atendimento_transferido'
        ? 'Atendimento transferido enviado para aprovação (vale 1 ponto).'
        : 'Pedido enviado para aprovação do gestor.'
    );
    setForm({ ...empty });
    setOpen(false);
  };

  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-display text-lg font-semibold text-card-foreground flex items-center gap-2">
          <Send className="h-5 w-5 text-primary" /> Solicitar Ponto Extra
        </h2>
        <button onClick={() => setOpen(!open)}
          className="flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90">
          <Plus className="h-3 w-3" /> {open ? 'Fechar' : 'Novo pedido'}
        </button>
      </div>

      {/* Resumo Ponto Extra */}
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 flex items-center gap-1">
        <Sparkles className="h-3 w-3" /> Pontos extras
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
        <div className="rounded-lg bg-warning/10 p-3 text-center">
          <p className="text-xl font-display font-bold text-warning">{pendingExtras}</p>
          <p className="text-[10px] text-muted-foreground">Pendentes</p>
        </div>
        <div className="rounded-lg bg-success/10 p-3 text-center">
          <p className="text-xl font-display font-bold text-success">{approvedExtras}</p>
          <p className="text-[10px] text-muted-foreground">Aprovados</p>
        </div>
        <div className="rounded-lg bg-destructive/10 p-3 text-center">
          <p className="text-xl font-display font-bold text-destructive">{rejectedExtras}</p>
          <p className="text-[10px] text-muted-foreground">Rejeitados</p>
        </div>
        <div className="rounded-lg bg-primary/10 p-3 text-center">
          <p className="text-xl font-display font-bold text-primary">+{totalApprovedPoints}</p>
          <p className="text-[10px] text-muted-foreground">Pts aprovados (total)</p>
        </div>
      </div>

      {/* Resumo Atendimentos Transferidos */}
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 flex items-center gap-1">
        <ArrowRightLeft className="h-3 w-3" /> Atendimentos transferidos (1 pt cada)
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
        <div className="rounded-lg bg-warning/10 p-3 text-center">
          <p className="text-xl font-display font-bold text-warning">{transferredPending}</p>
          <p className="text-[10px] text-muted-foreground">Pendentes</p>
        </div>
        <div className="rounded-lg bg-success/10 p-3 text-center">
          <p className="text-xl font-display font-bold text-success">{transferredApproved}</p>
          <p className="text-[10px] text-muted-foreground">Aprovados</p>
        </div>
        <div className="rounded-lg bg-destructive/10 p-3 text-center">
          <p className="text-xl font-display font-bold text-destructive">{transferredRejected}</p>
          <p className="text-[10px] text-muted-foreground">Rejeitados</p>
        </div>
        <div className="rounded-lg bg-primary/10 p-3 text-center">
          <p className="text-xl font-display font-bold text-primary">+{transferredApproved}</p>
          <p className="text-[10px] text-muted-foreground">Pts transferidos</p>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.form
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            onSubmit={handleSubmit}
            className="space-y-3 border rounded-lg p-4 bg-muted/30 overflow-hidden"
          >
            {/* Seletor de tipo */}
            <div className="grid grid-cols-2 gap-2">
              <button type="button"
                onClick={() => setKind('ponto_extra')}
                className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                  kind === 'ponto_extra'
                    ? 'border-primary bg-primary/10'
                    : 'border-border bg-background hover:bg-muted/50'
                }`}>
                <div className="flex items-center gap-2 text-xs font-semibold text-card-foreground">
                  <Sparkles className="h-3.5 w-3.5 text-primary" /> Ponto extra
                </div>
                <p className="text-[10px] text-muted-foreground mt-1">Gestor define a pontuação.</p>
              </button>
              <button type="button"
                onClick={() => setKind('atendimento_transferido')}
                className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                  kind === 'atendimento_transferido'
                    ? 'border-primary bg-primary/10'
                    : 'border-border bg-background hover:bg-muted/50'
                }`}>
                <div className="flex items-center gap-2 text-xs font-semibold text-card-foreground">
                  <ArrowRightLeft className="h-3.5 w-3.5 text-primary" /> Atendimento transferido
                </div>
                <p className="text-[10px] text-muted-foreground mt-1">Vale 1 ponto (= 1 resolvido). Protocolo obrigatório.</p>
              </button>
            </div>

            <p className="text-xs text-muted-foreground">
              {kind === 'atendimento_transferido' ? (
                <>Atendimento que você iniciou mas precisou <strong>transferir para outro setor</strong>. Após aprovação, vale <strong>1 ponto</strong> (mesmo peso de um chamado resolvido).</>
              ) : (
                <>O ponto será validado apenas para o mês da <strong>data do atendimento</strong> após aprovação do gestor.</>
              )}
            </p>

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="sm:col-span-2 grid gap-2 sm:grid-cols-[220px_1fr]">
                <label className="block text-[11px] font-medium text-muted-foreground">
                  Origem *
                  <select
                    value={form.originDepartment}
                    onChange={e => setForm({ ...form, originDepartment: e.target.value as DemandOrigin | '' })}
                    required
                    className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-xs text-foreground"
                  >
                    <option value="">Selecione</option>
                    {DEMAND_ORIGIN_OPTIONS.map(option => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-[11px] font-medium text-muted-foreground">
                  Quem solicitou *
                  <input
                    value={form.originRequester}
                    onChange={e => setForm({ ...form, originRequester: e.target.value })}
                    required
                    maxLength={100}
                    placeholder="Nome da pessoa solicitante"
                    className="mt-1 w-full rounded border border-input bg-background px-2 py-1.5 text-xs text-foreground"
                  />
                </label>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted-foreground mb-1">
                  Cliente atendido {kind === 'ponto_extra' && '*'}
                </label>
                <input value={form.clientName}
                  onChange={e => setForm({ ...form, clientName: e.target.value })}
                  required={kind === 'ponto_extra'} maxLength={100}
                  className="w-full rounded border border-input bg-background px-2 py-1.5 text-xs text-foreground" />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted-foreground mb-1">Telefone</label>
                <input value={form.clientPhone}
                  onChange={e => setForm({ ...form, clientPhone: e.target.value })}
                  maxLength={30}
                  placeholder="(00) 00000-0000"
                  className="w-full rounded border border-input bg-background px-2 py-1.5 text-xs text-foreground" />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted-foreground mb-1">Data do atendimento *</label>
                <input type="date" value={form.serviceDate}
                  onChange={e => setForm({ ...form, serviceDate: e.target.value })}
                  required
                  className="w-full rounded border border-input bg-background px-2 py-1.5 text-xs text-foreground" />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted-foreground mb-1">Protocolo do chat *</label>
                <input value={form.protocol}
                  onChange={e => setForm({ ...form, protocol: e.target.value })}
                  required maxLength={50}
                  placeholder="Obrigatório"
                  className="w-full rounded border border-input bg-background px-2 py-1.5 text-xs text-foreground" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-muted-foreground mb-1">
                  Resumo do atendimento {kind === 'ponto_extra' && '*'}
                </label>
                <textarea value={form.summary}
                  onChange={e => setForm({ ...form, summary: e.target.value })}
                  required={kind === 'ponto_extra'} rows={3} maxLength={1000}
                  placeholder={kind === 'atendimento_transferido'
                    ? 'Opcional. Ex.: "Transferido para Setor X — caso de garantia."'
                    : 'Conte rapidamente o que foi feito e por que merece pontuação extra.'}
                  className="w-full rounded border border-input bg-background px-2 py-1.5 text-xs text-foreground resize-none" />
              </div>
              <div className="sm:col-span-2 rounded border border-dashed border-border p-2 text-[11px] text-muted-foreground">
                {kind === 'atendimento_transferido'
                  ? <>Pontuação fixa: <strong>1 ponto</strong> por atendimento transferido aprovado.</>
                  : 'A pontuação será definida pelo gestor no momento da aprovação.'}
              </div>
            </div>
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => { setOpen(false); setForm({ ...empty }); }}
                className="rounded bg-muted px-3 py-1 text-xs text-muted-foreground">Cancelar</button>
              <button type="submit"
                className="flex items-center gap-1 rounded bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">
                <Send className="h-3 w-3" /> Enviar pedido
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
