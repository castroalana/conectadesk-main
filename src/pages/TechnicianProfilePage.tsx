import { useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useData } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';
import { ArrowLeft, Target, TrendingUp, Award, MessageSquare, Trophy, BarChart3, Plus, CheckCircle, Circle, Trash2, Calendar, AlertTriangle, Shield, Wrench, Edit3, Package } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { CareerMilestone } from '@/types';
import RecurrentClientsPanel from '@/components/RecurrentClientsPanel';
import ExtraPointRequestForm from '@/components/ExtraPointRequestForm';
import ExtraPointRequestsPanel from '@/components/ExtraPointRequestsPanel';
import { formatMonthLabel, splitExtraBreakdown } from '@/lib/utils';
import ExtraPointsMonthlyHistory from '@/components/ExtraPointsMonthlyHistory';
import TechAvatar from '@/components/TechAvatar';
import AccountSettings from '@/components/AccountSettings';
import MonthlyResolvedBonusMedal from '@/components/MonthlyResolvedBonusMedal';

const levelLabel: Record<string, string> = { junior: 'Júnior', pleno: 'Pleno', senior: 'Sênior' };
const trackLabel: Record<string, string> = { especialista_suporte: 'Especialista Suporte', lideranca: 'Liderança', implantacao: 'Implantação', desenvolvimento: 'Desenvolvimento', comercial: 'Comercial', '': 'Não definida' };
const milestoneTypeLabel: Record<string, string> = { objetivo: '🎯 Objetivo', acao: '⚡ Ação', conquista: '🏆 Conquista', feedback: '💬 Feedback', treinamento: '📚 Treinamento' };
const milestoneTypeColors: Record<string, string> = { objetivo: 'text-primary', acao: 'text-accent', conquista: 'text-warning', feedback: 'text-success', treinamento: 'text-muted-foreground' };

const severityColors = { ok: 'text-success', alert: 'text-warning', critical: 'text-destructive' };
const severityBg = { ok: 'bg-success/10', alert: 'bg-warning/10', critical: 'bg-destructive/10' };
const severityLabel = { ok: 'Aceitável', alert: 'Alerta', critical: 'Crítico' };

export default function TechnicianProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, hasRole } = useAuth();
  const { getProfile, selectedMonth, getMonthData, getWeekData, getRanking, state, addCareerMilestone, updateCareerMilestone, removeCareerMilestone, getCareerMilestones, updateProfile, addScoreAdjustment, removeScoreAdjustment, getScoreAdjustments, getChatTickets } = useData();

  const profileId = id || user?.id;
  const profile = profileId ? getProfile(profileId) : undefined;

  const tabParam = (searchParams.get('tab') as 'resumo' | 'qualidades' | 'carreira' | null) || 'resumo';
  const setTab = (t: 'resumo' | 'qualidades' | 'carreira') => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', t);
    setSearchParams(next, { replace: true });
  };

  const [showMilestoneForm, setShowMilestoneForm] = useState(false);
  const [milestoneForm, setMilestoneForm] = useState({ title: '', description: '', type: 'acao' as CareerMilestone['type'], date: new Date().toISOString().split('T')[0] });
  const [showAdjustForm, setShowAdjustForm] = useState(false);
  const [adjForm, setAdjForm] = useState({ description: '', points: 0, week: 1, type: 'manual' as 'remove_points' | 'invalidate' | 'manual' });

  if (!profile) return <div className="text-center text-muted-foreground py-20">Técnico não encontrado</div>;

  const md = getMonthData(profile.id, selectedMonth);
  const ranking = getRanking(selectedMonth);
  const rank = ranking.find(r => r.id === profile.id);
  const adjustments = getScoreAdjustments(profile.id, selectedMonth);
  const techFeedbacks = user?.role === 'tecnico'
    ? state.feedbacks.filter(f => f.technicianId === profile.id && f.visibility === 'publico')
    : state.feedbacks.filter(f => f.technicianId === profile.id);
  const scheduledFbs = state.scheduledFeedbacks.filter(sf => sf.technicianId === profile.id);
  const milestones = getCareerMilestones(profile.id);

  const isAdmin = hasRole(['admin', 'gerente']);
  const isTechViewing = user?.role === 'tecnico' && user?.id === profile.id;

  const months = ['2026-01', '2026-02', '2026-03', '2026-04'];
  const history = months.map(m => {
    const mData = getMonthData(profile.id, m);
    const mRanking = getRanking(m);
    const mRank = mRanking.find(r => r.id === profile.id);
    return {
      month: m,
      label: formatMonthLabel(m, 'short'),
      finalScore: mData.finalScore,
      rank: mRank?.rank || 0,
      isVictory: mRank?.rank === 1,
      chatResolvidos: mData.chatTotal.resolvidos,
      partsTotal: mData.partsTotal.partsTotal,
      nps: mData.chatTotal.nps,
      notaCliente: mData.chatTotal.notaCliente,
      quality: mData.quality,
    };
  });

  const victories = history.filter(h => h.isVictory).length;
  const nextFeedback = scheduledFbs.find(sf => !sf.completed);

  const handleAddMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    addCareerMilestone({
      technicianId: profile.id,
      date: milestoneForm.date,
      title: milestoneForm.title,
      description: milestoneForm.description,
      type: milestoneForm.type,
      completed: false,
    });
    setMilestoneForm({ title: '', description: '', type: 'acao', date: new Date().toISOString().split('T')[0] });
    setShowMilestoneForm(false);
  };

  const handleAddAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    addScoreAdjustment({
      technicianId: profile.id,
      month: selectedMonth,
      week: adjForm.week,
      type: adjForm.type,
      description: adjForm.description,
      pointsAdjusted: adjForm.points,
      createdBy: user?.name || 'Admin',
    });
    setAdjForm({ description: '', points: 0, week: 1, type: 'manual' });
    setShowAdjustForm(false);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {!isTechViewing && (
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-4 w-4" /> Voltar
        </button>
      )}

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        {/* Header */}
        <div className="rounded-xl border bg-card p-6 mb-6">
          <div className="flex items-center gap-4 mb-6">
            <TechAvatar techId={profile.id} name={profile.name} size="lg" />
            <div>
              <h1 className="font-display text-2xl font-bold text-card-foreground">{profile.name}</h1>
              <p className="text-sm text-muted-foreground">{profile.cargo} · {levelLabel[profile.level]} · {trackLabel[profile.careerTrack]}</p>
            </div>
            <span className={`ml-auto rounded-full px-3 py-1 text-xs font-medium ${profile.status === 'ativo' ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive'}`}>
              {profile.status}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Pontuação Final', value: md.finalScore, color: 'text-primary' },
              { label: 'Ranking', value: rank ? `#${rank.rank}` : '—', color: 'text-accent' },
              { label: 'Qual. Atend.', value: `${md.qualityAtendimento}%`, color: 'text-primary' },
              { label: 'Recorrência', value: `${md.recurrence}%`, color: severityColors[md.recurrenceSeverity] },
              { label: 'NPS', value: `${md.chatTotal.nps}%`, color: 'text-primary' },
              { label: 'Vitórias', value: victories, color: 'text-warning' },
            ].map(s => (
              <div key={s.label} className="text-center rounded-lg bg-muted/50 p-3">
                <p className={`text-xl font-display font-bold ${s.color}`}>{s.value}</p>
                <p className="text-[10px] text-muted-foreground mt-1">{s.label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Conta e Foto sempre visíveis (técnico edita o próprio; admin/gerente edita qualquer um) */}
        {(isTechViewing || isAdmin) && (
          <div className="mb-6">
            <AccountSettings targetTechId={isTechViewing ? undefined : profile.id} />
          </div>
        )}

        {/* Tab Navigation */}
        <div className="flex gap-2 border-b border-border mb-6 overflow-x-auto">
          {[
            { key: 'resumo', label: 'Resumo', icon: BarChart3 },
            { key: 'qualidades', label: 'Qualidades', icon: Shield },
            { key: 'carreira', label: 'Carreira & Feedbacks', icon: Target },
          ].map(t => {
            const Icon = t.icon;
            const active = tabParam === t.key;
            return (
              <button key={t.key} onClick={() => setTab(t.key as any)}
                className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  active ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}>
                <Icon className="h-4 w-4" /> {t.label}
              </button>
            );
          })}
        </div>

{tabParam === 'resumo' && (<>

        {md.recurrence > 15 && (
          <div className={`rounded-xl border p-4 mb-6 ${severityBg[md.recurrenceSeverity]} border-${md.recurrenceSeverity === 'critical' ? 'destructive' : 'warning'}/30`}>
            <div className="flex items-center gap-3">
              <AlertTriangle className={`h-5 w-5 ${severityColors[md.recurrenceSeverity]}`} />
              <div>
                <p className={`text-sm font-semibold ${severityColors[md.recurrenceSeverity]}`}>
                  Recorrência {severityLabel[md.recurrenceSeverity]} — {md.recurrence}%
                </p>
                <p className="text-xs text-muted-foreground">
                  {md.chatTotal.naoResolvidos} não resolvidos de {md.chatTotal.totalChamados} atendimentos
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Next feedback alert */}
        {(isTechViewing || isAdmin) && nextFeedback && (
          <div className="rounded-xl border border-warning/30 bg-warning/5 p-4 mb-6">
            <div className="flex items-center gap-3">
              <Calendar className="h-5 w-5 text-warning" />
              <div>
                <p className="text-sm font-semibold text-card-foreground">Próximo Feedback Agendado</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(nextFeedback.scheduledDate).toLocaleDateString('pt-BR')} — {nextFeedback.topic}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Attendance Summary */}
        <div className="rounded-xl border bg-card p-5 mb-6">
          <h2 className="font-display text-lg font-semibold text-card-foreground mb-4 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" /> Resumo de Atendimentos
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4">
            {[
              { label: 'Total Atendimentos', value: md.chatTotal.totalChamados, color: 'text-foreground' },
              { label: 'Resolvidos', value: md.chatTotal.resolvidos, color: 'text-success' },
              { label: 'Não Resolvidos', value: md.chatTotal.naoResolvidos, color: 'text-destructive' },
              { label: 'Sem Retorno', value: md.chatTotal.semRetorno, color: 'text-warning' },
              { label: 'Agendados', value: md.chatTotal.agendados, color: 'text-muted-foreground' },
            ].map(s => (
              <div key={s.label} className="text-center rounded-lg bg-muted/50 p-3">
                <p className={`text-xl font-display font-bold ${s.color}`}>{s.value}</p>
                <p className="text-[10px] text-muted-foreground mt-1">{s.label}</p>
              </div>
            ))}
          </div>

          {md.chatTotal.closureReasons && Object.keys(md.chatTotal.closureReasons).length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Motivos de Fechamento</h3>
              <div className="space-y-1.5">
                {Object.entries(md.chatTotal.closureReasons)
                  .sort((a, b) => b[1] - a[1])
                  .map(([reason, count]) => {
                    const pct = md.chatTotal.totalChamados > 0 ? Math.round(count / md.chatTotal.totalChamados * 1000) / 10 : 0;
                    return (
                      <div key={reason} className="flex items-center gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-center mb-0.5">
                            <span className="text-xs text-card-foreground truncate">{reason}</span>
                            <span className="text-xs text-muted-foreground shrink-0 ml-2">{count} ({pct}%)</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                            <div className="h-full rounded-full bg-primary/60 transition-all" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>

        {/* Quality Metrics */}
        <div className="grid gap-4 mb-6">
          <div className="rounded-xl border bg-card p-5">
            <h3 className="font-display text-sm font-semibold text-card-foreground mb-3 flex items-center gap-2">
              <Shield className="h-4 w-4 text-primary" /> Qualidade do Atendimento
            </h3>
            <p className={`text-3xl font-display font-bold text-primary`}>{md.qualityAtendimento}%</p>
            <p className="text-xs text-muted-foreground mt-1">CSAT ({md.chatTotal.nps}%) + (100 - Recorrência {md.recurrence}%) / 2</p>
            <div className="h-2 rounded-full bg-muted overflow-hidden mt-3">
              <div className="h-full rounded-full gradient-primary transition-all" style={{ width: `${md.qualityAtendimento}%` }} />
            </div>
          </div>
        </div>

        {/* Detalhamento semanal — chats, bônus e total */}
        <div className="rounded-xl border bg-card p-5 mb-6">
          <h2 className="font-display text-lg font-semibold text-card-foreground mb-4 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" /> Detalhamento Semanal
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5].map(w => {
              const wd = getWeekData(profile.id, selectedMonth, w);
              const totalSemana = wd.chat.resolvidos + wd.parts.partsTotal + wd.extrasTotal;
              const hasData = wd.chat.totalChamados > 0 || wd.parts.partsTotal > 0 || wd.extrasTotal !== 0;
              return (
                <div key={w} className={`rounded-lg border p-3 text-xs ${hasData ? 'bg-muted/30' : 'bg-muted/10 opacity-60'}`}>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <p className="font-semibold text-card-foreground">Semana {w}</p>
                    <div className="text-right leading-tight" title="Total de chats da semana">
                      <p className="text-sm font-display font-bold text-primary">{wd.chat.totalChamados}</p>
                      <p className="text-[9px] text-muted-foreground uppercase tracking-wider">Chats</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-[11px] text-muted-foreground">
                    <span>Resolv.: <span className="text-success font-semibold">{wd.chat.resolvidos}</span></span>
                    <span>N.Resolv.: <span className="text-destructive font-semibold">{wd.chat.naoResolvidos}</span></span>
                    <span>Sem Ret.: {wd.chat.semRetorno}</span>
                    <span>Agend.: {wd.chat.agendados}</span>
                    <span>Nota: <span className="text-primary">{wd.chat.notaCliente}</span></span>
                    <span>NPS: <span className="text-primary">{wd.chat.nps}%</span></span>
                    <span>Peças: <span className="text-accent">{wd.parts.partsTotal}</span></span>
                  </div>
                  {(() => {
                    const b = splitExtraBreakdown(wd.extras);
                    const line = (label: string, value: number) => (
                      <div className="flex items-center justify-between gap-1 text-[11px]">
                        <span className="text-muted-foreground">{label}</span>
                        <span className={`font-semibold shrink-0 ${value < 0 ? 'text-destructive' : value > 0 ? 'text-success' : 'text-muted-foreground'}`}>
                          {value > 0 ? '+' : ''}{value}
                        </span>
                      </div>
                    );
                    return (
                      <div className="mt-2 pt-2 border-t border-border/60 space-y-0.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Bônus / Extras</p>
                        {line('Extra NPS', b.extraNps)}
                        {line('Extra Tickets Atendidos', b.extraTicketsAtendidos)}
                        {b.extraTicketsResolvidos !== 0 && (
                          <MonthlyResolvedBonusMedal points={b.extraTicketsResolvidos} className="mt-1" />
                        )}
                        {b.outros.map(e => (
                          <button
                            key={e.id}
                            type="button"
                            onClick={() => navigate('/dados?tab=extras&status=aprovado')}
                            title="Ver pedidos de ponto extra aprovados"
                            className="flex w-full items-center justify-between gap-1 rounded px-1 -mx-1 py-0.5 hover:bg-muted/40 transition-colors text-left text-[11px]"
                          >
                            <span className="text-muted-foreground underline-offset-2 hover:underline">Ticket extra</span>
                            <span className={`font-semibold shrink-0 ${e.points < 0 ? 'text-destructive' : 'text-success'}`}>
                              {e.points > 0 ? '+' : ''}{e.points}
                            </span>
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                  <div className="mt-2 pt-2 border-t border-border rounded-md bg-primary/5 px-2 py-1.5 flex items-center justify-between">
                    <span className="text-[10px] text-muted-foreground">Pontuação total da semana</span>
                    <span className="text-base font-display font-bold text-primary">{totalSemana} pts</span>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-muted-foreground mt-3">
            Bônus semanal de atendimento (Extra Tickets Atendidos): 61–101 chats = +100 · 102–149 = +200 · 150+ = +300 (resolvido + não resolvido + agendado).
            Bônus semanal de NPS (Extra NPS): 90%+ = +300 · 80–89% = +200 · 70–79% = +100 · &lt;70% = −100.
            Bônus mensal de chats resolvidos (Extra Tickets Resolvidos): 1º=+300, 2º=+200, 3º=+100, demais=+25, último=0. Aplicado quando o mês é encerrado (automaticamente no último dia útil às 20h Brasília OU manualmente pelo admin via botão "Encerrar mês" no Ranking).
          </p>
        </div>
        </>)}

        {tabParam === 'qualidades' && (
          <QualidadesTab md={md} profile={profile} selectedMonth={selectedMonth} navigate={navigate} />
        )}

        {tabParam === 'carreira' && (<>

        {/* Admin: Score Adjustments */}
        {isAdmin && (
          <div className="rounded-xl border bg-card p-5 mb-6">
            <h2 className="font-display text-lg font-semibold text-card-foreground mb-4 flex items-center gap-2">
              <Edit3 className="h-5 w-5 text-warning" /> Ajustes Manuais de Pontuação
              <button onClick={() => setShowAdjustForm(!showAdjustForm)}
                className="ml-auto flex items-center gap-1 text-xs text-primary hover:text-primary/80 transition-colors">
                <Plus className="h-3 w-3" /> Novo Ajuste
              </button>
            </h2>

            <AnimatePresence>
              {showAdjustForm && (
                <motion.form initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                  onSubmit={handleAddAdjustment} className="space-y-2 mb-4 border rounded-lg p-3 bg-muted/30">
                  <div className="grid grid-cols-2 gap-2">
                    <select value={adjForm.type} onChange={e => setAdjForm({ ...adjForm, type: e.target.value as any })}
                      className="rounded border border-input bg-background px-2 py-1 text-xs text-foreground">
                      <option value="remove_points">Remover Pontos</option>
                      <option value="invalidate">Invalidar Chamado</option>
                      <option value="manual">Ajuste Manual</option>
                    </select>
                    <select value={adjForm.week} onChange={e => setAdjForm({ ...adjForm, week: Number(e.target.value) })}
                      className="rounded border border-input bg-background px-2 py-1 text-xs text-foreground">
                      {[1, 2, 3, 4, 5].map(w => <option key={w} value={w}>Semana {w}</option>)}
                    </select>
                  </div>
                  <input value={adjForm.description} onChange={e => setAdjForm({ ...adjForm, description: e.target.value })} required
                    placeholder="Motivo do ajuste" className="w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground" />
                  <input type="number" value={adjForm.points || ''} onChange={e => setAdjForm({ ...adjForm, points: Number(e.target.value) })} required
                    placeholder="Pontos (negativo para remover)" className="w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground" />
                  <div className="flex gap-2">
                    <button type="submit" className="rounded bg-primary px-3 py-1 text-xs text-primary-foreground">Aplicar</button>
                    <button type="button" onClick={() => setShowAdjustForm(false)} className="rounded bg-muted px-3 py-1 text-xs text-muted-foreground">Cancelar</button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {adjustments.length > 0 ? (
              <div className="space-y-2">
                {adjustments.map(a => (
                  <div key={a.id} className="flex items-center justify-between rounded-lg bg-muted/50 px-4 py-2">
                    <div>
                      <p className="text-xs font-medium text-card-foreground">{a.description}</p>
                      <p className="text-[10px] text-muted-foreground">
                        S{a.week} · {a.type === 'remove_points' ? 'Remoção' : a.type === 'invalidate' ? 'Invalidação' : 'Manual'} · por {a.createdBy}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-sm font-bold ${a.pointsAdjusted < 0 ? 'text-destructive' : 'text-success'}`}>
                        {a.pointsAdjusted > 0 ? '+' : ''}{a.pointsAdjusted}
                      </span>
                      <button onClick={() => removeScoreAdjustment(a.id)} className="text-muted-foreground hover:text-destructive">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
                <p className="text-xs text-muted-foreground text-right">Total ajustes: <span className={`font-semibold ${md.adjustments < 0 ? 'text-destructive' : 'text-success'}`}>{md.adjustments > 0 ? '+' : ''}{md.adjustments}</span></p>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">Nenhum ajuste manual aplicado neste mês.</p>
            )}
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-2">
          {/* Detailed Points */}
          <div className="rounded-xl border bg-card p-5">
            <h2 className="font-display text-lg font-semibold text-card-foreground mb-4 flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-primary" /> Pontuação Detalhada
            </h2>
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Chat</h3>
              {[
                { label: 'Resolvidos (válidos)', value: md.chatTotal.resolvidos, color: 'text-success' },
                { label: 'Não resolvidos', value: md.chatTotal.naoResolvidos, color: 'text-destructive' },
                { label: 'Sem retorno', value: md.chatTotal.semRetorno, color: 'text-warning' },
                { label: 'Agendados', value: md.chatTotal.agendados, color: 'text-muted-foreground' },
                { label: 'NPS', value: `${md.chatTotal.nps}%`, color: 'text-primary' },
                { label: 'Nota do Cliente', value: md.chatTotal.notaCliente, color: 'text-primary' },
              ].map(r => (
                <div key={r.label} className="flex justify-between items-center py-1.5 border-b border-border/30">
                  <span className="text-xs text-muted-foreground">{r.label}</span>
                  <span className={`text-sm font-semibold ${r.color}`}>{r.value}</span>
                </div>
              ))}
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mt-4">Peças — Coleta</h3>
              {[1, 2, 3, 4].map(n => (
                <div key={n} className="flex justify-between items-center py-1.5 border-b border-border/30">
                  <span className="text-xs text-muted-foreground">Pontuação {n}</span>
                  <span className="text-sm font-semibold text-card-foreground">{md.partsTotal[`coletaPont${n}` as keyof typeof md.partsTotal]}</span>
                </div>
              ))}
              <div className="flex justify-between items-center py-1.5 border-b border-border/30 font-semibold">
                <span className="text-xs text-accent">Total Coleta</span>
                <span className="text-sm text-accent">{md.partsTotal.coletaTotal}</span>
              </div>
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mt-4">Peças — Envio</h3>
              {[1, 2, 3].map(n => (
                <div key={n} className="flex justify-between items-center py-1.5 border-b border-border/30">
                  <span className="text-xs text-muted-foreground">Pontuação {n}</span>
                  <span className="text-sm font-semibold text-card-foreground">{md.partsTotal[`envioPont${n}` as keyof typeof md.partsTotal]}</span>
                </div>
              ))}
              <div className="flex justify-between items-center py-1.5 border-b border-border/30 font-semibold">
                <span className="text-xs text-warning">Total Envio</span>
                <span className="text-sm text-warning">{md.partsTotal.envioTotal}</span>
              </div>
              <div className="flex justify-between items-center py-2 mt-2 rounded-lg bg-primary/5 px-2">
                <span className="text-xs font-semibold text-primary">Total Peças</span>
                <span className="text-sm font-display font-bold text-primary">{md.partsTotal.partsTotal}</span>
              </div>
              <div className="flex justify-between items-center py-1.5">
                <span className="text-xs text-muted-foreground">Extras</span>
                <span className="text-sm font-semibold text-card-foreground">{md.extrasTotal}</span>
              </div>
              {md.adjustments !== 0 && (
                <div className="flex justify-between items-center py-1.5">
                  <span className="text-xs text-muted-foreground">Ajustes</span>
                  <span className={`text-sm font-semibold ${md.adjustments < 0 ? 'text-destructive' : 'text-success'}`}>{md.adjustments > 0 ? '+' : ''}{md.adjustments}</span>
                </div>
              )}
            </div>
          </div>

          {/* Objective & Career */}
          <div className="rounded-xl border bg-card p-5">
            <h2 className="font-display text-lg font-semibold text-card-foreground mb-4 flex items-center gap-2">
              <Target className="h-5 w-5 text-accent" /> Carreira & Objetivo
            </h2>
            {profile.objective ? (
              <div className="rounded-lg bg-muted/50 p-4 space-y-3 mb-4">
                <p className="text-sm font-medium text-card-foreground">{profile.objective}</p>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Prazo: {profile.objectiveDeadline === '6_meses' ? '6 meses' : '1 ano'}</span>
                  <span>{profile.objectiveProgress}%</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div className="h-full rounded-full gradient-primary transition-all" style={{ width: `${profile.objectiveProgress}%` }} />
                </div>
                {isAdmin && (
                  <div className="flex gap-2 mt-2">
                    <input type="range" min={0} max={100} value={profile.objectiveProgress}
                      onChange={e => updateProfile(profile.id, { objectiveProgress: Number(e.target.value) })}
                      className="flex-1 accent-primary" />
                    <span className="text-xs text-muted-foreground w-8">{profile.objectiveProgress}%</span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground mb-4 rounded-lg bg-muted/50 p-4">
                {isAdmin ? 'Defina um objetivo para este técnico na aba Técnicos.' : 'Nenhum objetivo definido ainda.'}
              </p>
            )}

            {/* Career Timeline */}
            <h3 className="font-display text-sm font-semibold text-card-foreground mb-3 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" /> Plano de Carreira
              {isAdmin && (
                <button onClick={() => setShowMilestoneForm(!showMilestoneForm)}
                  className="ml-auto flex items-center gap-1 text-xs text-primary hover:text-primary/80 transition-colors">
                  <Plus className="h-3 w-3" /> Adicionar
                </button>
              )}
            </h3>

            <AnimatePresence>
              {showMilestoneForm && (
                <motion.form initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                  onSubmit={handleAddMilestone} className="space-y-2 mb-4 border rounded-lg p-3 bg-muted/30">
                  <input value={milestoneForm.title} onChange={e => setMilestoneForm({ ...milestoneForm, title: e.target.value })} required
                    placeholder="Título" className="w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground" />
                  <textarea value={milestoneForm.description} onChange={e => setMilestoneForm({ ...milestoneForm, description: e.target.value })}
                    placeholder="Descrição" rows={2} className="w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground resize-none" />
                  <div className="flex gap-2">
                    <select value={milestoneForm.type} onChange={e => setMilestoneForm({ ...milestoneForm, type: e.target.value as CareerMilestone['type'] })}
                      className="rounded border border-input bg-background px-2 py-1 text-xs text-foreground">
                      <option value="objetivo">Objetivo</option>
                      <option value="acao">Ação</option>
                      <option value="conquista">Conquista</option>
                      <option value="feedback">Feedback</option>
                      <option value="treinamento">Treinamento</option>
                    </select>
                    <input type="date" value={milestoneForm.date} onChange={e => setMilestoneForm({ ...milestoneForm, date: e.target.value })}
                      className="rounded border border-input bg-background px-2 py-1 text-xs text-foreground" />
                  </div>
                  <div className="flex gap-2">
                    <button type="submit" className="rounded bg-primary px-3 py-1 text-xs text-primary-foreground">Salvar</button>
                    <button type="button" onClick={() => setShowMilestoneForm(false)} className="rounded bg-muted px-3 py-1 text-xs text-muted-foreground">Cancelar</button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {milestones.length > 0 ? (
              <div className="space-y-3">
                {milestones.map(m => (
                  <div key={m.id} className="relative pl-6 pb-3 border-l-2 border-border/50 last:border-0">
                    <div className={`absolute left-[-5px] top-0.5 ${m.completed ? 'text-success' : milestoneTypeColors[m.type]}`}>
                      {m.completed ? <CheckCircle className="h-2.5 w-2.5" /> : <Circle className="h-2.5 w-2.5" />}
                    </div>
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-xs font-semibold text-card-foreground">{milestoneTypeLabel[m.type]} — {m.title}</p>
                        {m.description && <p className="text-xs text-muted-foreground mt-0.5">{m.description}</p>}
                        <p className="text-[10px] text-muted-foreground mt-0.5">{new Date(m.date).toLocaleDateString('pt-BR')}</p>
                      </div>
                      {isAdmin && (
                        <div className="flex items-center gap-1">
                          <button onClick={() => updateCareerMilestone(m.id, { completed: !m.completed })}
                            className={`text-xs ${m.completed ? 'text-muted-foreground' : 'text-success'} hover:opacity-70`}>
                            {m.completed ? 'Desfazer' : '✓'}
                          </button>
                          <button onClick={() => removeCareerMilestone(m.id)}
                            className="text-muted-foreground hover:text-destructive">
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">Nenhum marco de carreira registrado.</p>
            )}

            {/* Performance History */}
            <h3 className="font-display text-sm font-semibold text-card-foreground mb-3 mt-6 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" /> Histórico de Desempenho
            </h3>
            <div className="space-y-3">
              {history.map((h, idx) => {
                const victoriesUpTo = history.slice(0, idx + 1).filter(x => x.isVictory).length;
                return (
                  <div key={h.month} className="relative pl-6 pb-3 border-l-2 border-border/50 last:border-0">
                    <div className={`absolute left-[-5px] top-0 h-2.5 w-2.5 rounded-full ${h.isVictory ? 'bg-warning' : 'bg-primary'}`} />
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs font-semibold text-card-foreground">{h.label}</p>
                      {h.isVictory && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 text-warning px-2 py-0.5 text-[10px] font-semibold">
                          <Trophy className="h-3 w-3" /> Vitória
                        </span>
                      )}
                    </div>
                    {h.finalScore > 0 ? (
                      <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
                        <p>
                          Ranking: <span className="text-primary font-semibold">#{h.rank}</span>
                          {' · '}Pontuação: <span className="font-semibold text-card-foreground">{h.finalScore}</span>
                          {' · '}Vitórias acumuladas: <span className="text-warning font-semibold">{victoriesUpTo}</span>
                        </p>
                        <p>Chat: {h.chatResolvidos} · Peças: {h.partsTotal} · NPS: {h.nps}%</p>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground mt-1">Sem dados</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Pedidos de Ponto Extra */}
        {isTechViewing && (
          <div className="mt-6">
            <ExtraPointRequestForm technicianId={profile.id} technicianName={profile.name} />
          </div>
        )}
        <div className="mt-6">
          <ExtraPointRequestsPanel
            techId={profile.id}
            hideTechnician
            initialTab="todos"
            title={isAdmin ? 'Pedidos de ponto extra deste técnico' : 'Meus pedidos de ponto extra'}
          />
        </div>

        {/* Histórico mensal de pontos extras aprovados (do próprio técnico) */}
        <div className="mt-6">
          <ExtraPointsMonthlyHistory techId={profile.id} />
        </div>

        {/* Feedbacks */}
        <div className="rounded-xl border bg-card p-5 mt-6">
          <h2 className="font-display text-lg font-semibold text-card-foreground mb-4 flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-accent" /> Feedbacks ({techFeedbacks.length})
          </h2>
          {techFeedbacks.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">Nenhum feedback registrado</p>
          ) : (
            <div className="space-y-3">
              {techFeedbacks.map(f => (
                <div key={f.id} className="rounded-lg border bg-muted/30 p-4">
                  <div className="flex justify-between items-start mb-2">
                    <span className="text-xs font-medium text-primary">{f.theme}</span>
                    <span className="text-xs text-muted-foreground">{new Date(f.date).toLocaleDateString('pt-BR')}</span>
                  </div>
                  <p className="text-sm text-card-foreground">{f.perception}</p>
                  <p className="text-xs text-muted-foreground mt-2">Próximo passo: {f.nextStep}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Scheduled Feedbacks */}
        {scheduledFbs.length > 0 && (
          <div className="rounded-xl border bg-card p-5 mt-6">
            <h2 className="font-display text-lg font-semibold text-card-foreground mb-4 flex items-center gap-2">
              <Award className="h-5 w-5 text-warning" /> Feedbacks Agendados
            </h2>
            <div className="space-y-2">
              {scheduledFbs.map(sf => (
                <div key={sf.id} className={`rounded-lg border px-4 py-3 ${sf.completed ? 'bg-success/5 border-success/20' : 'bg-warning/5 border-warning/20'}`}>
                  <div className="flex justify-between items-center">
                    <div>
                      <p className="text-sm font-medium text-card-foreground">{sf.topic}</p>
                      <p className="text-xs text-muted-foreground">{new Date(sf.scheduledDate).toLocaleDateString('pt-BR')}</p>
                    </div>
                    <span className={`text-xs font-medium ${sf.completed ? 'text-success' : 'text-warning'}`}>
                      {sf.completed ? 'Concluído' : 'Pendente'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        </>)}
      </motion.div>
    </div>
  );
}

function QualidadesTab({ md, profile, selectedMonth, navigate }: { md: any; profile: any; selectedMonth: string; navigate: (p: string) => void }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4">
        <div className="rounded-xl border bg-card p-6">
          <h3 className="font-display text-sm font-semibold text-card-foreground mb-3 flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" /> Qualidade do Atendimento
          </h3>
          <p className="text-4xl font-display font-bold text-primary">{md.qualityAtendimento}%</p>
          <p className="text-xs text-muted-foreground mt-2">
            <strong>50% × NPS</strong> + <strong>50% × (100 - Recorrência Ranking)</strong>
          </p>
          <div className="h-2 rounded-full bg-muted overflow-hidden mt-3">
            <div className="h-full rounded-full gradient-primary transition-all" style={{ width: `${md.qualityAtendimento}%` }} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-muted/40 p-3 text-center">
              <p className="text-xl font-bold text-primary">{md.chatTotal.nps}%</p>
              <p className="text-[10px] text-muted-foreground mt-1">NPS (Nota {md.chatTotal.notaCliente}/5)</p>
            </div>
            <div className="rounded-lg bg-muted/40 p-3 text-center">
              <p className="text-xl font-bold text-warning">{md.recurrence}%</p>
              <p className="text-[10px] text-muted-foreground mt-1">Recorrência Ranking</p>
            </div>
          </div>
          <button onClick={() => navigate('/pecas')}
            className="mt-4 w-full text-xs text-primary hover:text-primary/80 flex items-center justify-center gap-1">
            <Package className="h-3 w-3" /> Ver detalhamento de peças no menu Peças →
          </button>
        </div>
      </div>

      <div className="rounded-xl border bg-card p-5">
        <h3 className="font-display text-sm font-semibold text-card-foreground mb-4 flex items-center gap-2">
          <Package className="h-4 w-4 text-accent" /> Breakdown de Peças
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-muted/40 p-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Coleta</p>
            <p className="text-2xl font-display font-bold text-accent">{md.partsTotal.coletaTotal} pts</p>
            <p className="text-xs text-muted-foreground">{md.partsTotal.coletaTickets || 0} chamado(s)</p>
            <div className="mt-2 grid grid-cols-4 gap-1 text-center">
              {[1,2,3,4].map(n => (
                <div key={n}>
                  <p className="text-xs font-semibold text-card-foreground">{md.partsTotal[`coletaPont${n}`]}</p>
                  <p className="text-[9px] text-muted-foreground">P{n}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-lg bg-muted/40 p-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Envio</p>
            <p className="text-2xl font-display font-bold text-warning">{md.partsTotal.envioTotal} pts</p>
            <p className="text-xs text-muted-foreground">{md.partsTotal.envioTickets || 0} chamado(s)</p>
            <div className="mt-2 grid grid-cols-3 gap-1 text-center">
              {[1,2,3].map(n => (
                <div key={n}>
                  <p className="text-xs font-semibold text-card-foreground">{md.partsTotal[`envioPont${n}`]}</p>
                  <p className="text-[9px] text-muted-foreground">P{n}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <RecurrentClientsPanel month={selectedMonth} techId={profile.id} title="Clientes Recorrentes do Técnico" minTickets={2} />
    </div>
  );
}
