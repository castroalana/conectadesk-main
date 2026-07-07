import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Activity, AlertTriangle, MessageSquare, Trophy, Users, ChevronDown, ChevronUp, BarChart3, Phone, Wrench, ExternalLink, Package } from 'lucide-react';
import StatCard from '@/components/StatCard';
import TechAvatar from '@/components/TechAvatar';
import MonthPicker from '@/components/MonthPicker';
import { useData } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';
import { bonification } from '@/data/mockData';
import { formatMonthLabel, splitExtraBreakdown } from '@/lib/utils';
import MonthlyResolvedBonusMedal from '@/components/MonthlyResolvedBonusMedal';

const severityColors = {
  ok: 'text-success',
  alert: 'text-warning',
  critical: 'text-destructive',
};
const severityBg = {
  ok: 'bg-success/10 border-success/20',
  alert: 'bg-warning/10 border-warning/20',
  critical: 'bg-destructive/10 border-destructive/20',
};
const severityLabel = {
  ok: 'Ideal (≤10%)',
  alert: 'Alerta (>10%)',
  critical: 'Crítico (>25%)',
};

type ExpandableKey = 'qualAtend' | 'qualTecn' | 'recurrence' | 'recurrenceInfo' | 'feedbacks' | null;

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { selectedMonth, setSelectedMonth, getRanking, getMonthData, getWeekData, getPartTickets, getTransferredCount, state } = useData();
  const ranking = getRanking(selectedMonth);
  const [expandedTech, setExpandedTech] = useState<string | null>(null);
  const [expandedCard, setExpandedCard] = useState<ExpandableKey>(null);

  // Team-wide aggregation
  const teamChat = { total: 0, resolvidos: 0, naoResolvidos: 0, semRetorno: 0, agendados: 0 };
  const teamClosureReasons: Record<string, number> = {};
  let totalQualityAtend = 0, totalQualityTecn = 0, qualityCount = 0;

  ranking.forEach(r => {
    const md = getMonthData(r.id, selectedMonth);
    teamChat.total += md.chatTotal.totalChamados;
    teamChat.resolvidos += md.chatTotal.resolvidos;
    teamChat.naoResolvidos += md.chatTotal.naoResolvidos;
    teamChat.semRetorno += md.chatTotal.semRetorno;
    teamChat.agendados += md.chatTotal.agendados;
    if (md.chatTotal.totalChamados > 0) {
      totalQualityAtend += md.qualityAtendimento;
      totalQualityTecn += md.qualityTecnica;
      qualityCount++;
    }
    if (md.chatTotal.closureReasons) {
      Object.entries(md.chatTotal.closureReasons).forEach(([reason, count]) => {
        teamClosureReasons[reason] = (teamClosureReasons[reason] || 0) + count;
      });
    }
  });

  const resolveRate = teamChat.total > 0 ? Math.round(teamChat.resolvidos / teamChat.total * 1000) / 10 : 0;
  const avgQualityAtend = qualityCount > 0 ? Math.round(totalQualityAtend / qualityCount * 10) / 10 : 0;

  // Resumo de chamados de peças do mês — substitui % de Qualidade Técnica no card
  const partTicketsMonth = getPartTickets(selectedMonth);
  const teamColetaTickets = partTicketsMonth.filter(t => t.type === 'coleta').length;
  const teamEnvioTickets = partTicketsMonth.filter(t => t.type === 'envio').length;
  // Fallback para técnicos sem tickets ainda capturados (usa contagem agregada)
  const teamColetaCount = teamColetaTickets || ranking.reduce((s, r) => {
    const md = getMonthData(r.id, selectedMonth);
    return s + (md.partsTotal.coletaTickets || 0);
  }, 0);
  const teamEnvioCount = teamEnvioTickets || ranking.reduce((s, r) => {
    const md = getMonthData(r.id, selectedMonth);
    return s + (md.partsTotal.envioTickets || 0);
  }, 0);

  const avgRecurrence = ranking.length > 0
    ? Math.round(ranking.reduce((s, r) => s + r.recurrence, 0) / ranking.length * 10) / 10
    : 0;
  const avgRecurrenceInformative = ranking.length > 0
    ? Math.round(ranking.reduce((s, r) => s + (r.recurrenceInformative || 0), 0) / ranking.length * 10) / 10
    : 0;

  const alertTechnicians = ranking.filter(r => r.recurrence > 15);
  const criticalTechnicians = ranking.filter(r => r.recurrence > 30);
  const pendingScheduled = state.scheduledFeedbacks.filter(sf => !sf.completed);

  const toggleExpand = (id: string) => setExpandedTech(prev => prev === id ? null : id);
  const toggleCard = (key: Exclude<ExpandableKey, null>) => setExpandedCard(prev => prev === key ? null : key);
  const sortedReasons = Object.entries(teamClosureReasons).sort((a, b) => b[1] - a[1]);

  // Helpers para listas expansíveis
  const techsByQualityAtend = [...ranking].sort((a, b) => b.qualityAtendimento - a.qualityAtendimento);
  // Conta tickets de peças por técnico a partir dos partTickets reais do mês
  // (fallback para o agregado em weekData quando ainda não há tickets capturados)
  const partsByTech: Record<string, { coleta: number; envio: number }> = {};
  partTicketsMonth.forEach(t => {
    if (!partsByTech[t.technicianId]) partsByTech[t.technicianId] = { coleta: 0, envio: 0 };
    if (t.type === 'coleta') partsByTech[t.technicianId].coleta += 1;
    else if (t.type === 'envio') partsByTech[t.technicianId].envio += 1;
  });
  const techsByPartsTickets = [...ranking].map(r => {
    const md = getMonthData(r.id, selectedMonth);
    const fromTickets = partsByTech[r.id];
    const coleta = fromTickets ? fromTickets.coleta : (md.partsTotal.coletaTickets || 0);
    const envio = fromTickets ? fromTickets.envio : (md.partsTotal.envioTickets || 0);
    return { ...r, coletaTickets: coleta, envioTickets: envio, totalTickets: coleta + envio };
  }).sort((a, b) => b.totalTickets - a.totalTickets);
  const techsByRecurrence = [...ranking].sort((a, b) => b.recurrence - a.recurrence);
  const techsByRecurrenceInfo = [...ranking].sort((a, b) => (b.recurrenceInformative || 0) - (a.recurrenceInformative || 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Bem-vindo, {user?.name} — {formatMonthLabel(selectedMonth)}
          </p>
          <p className="text-[11px] text-muted-foreground/70 mt-1">
            💡 Clique nos cards abaixo para ver o detalhamento por técnico.
          </p>
        </div>
        <div className="text-right">
          <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
          {state.lastUpdated && (
            <p className="text-[11px] text-muted-foreground mt-1">
              Última atualização: {state.lastUpdated}
            </p>
          )}
        </div>
      </div>

      {/* Main Stats — clicáveis */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <ExpandableStat
          active={expandedCard === 'qualAtend'}
          onToggle={() => toggleCard('qualAtend')}
        >
          <StatCard title="Qual. Atendimento" value={`${avgQualityAtend}%`} subtitle="50% NPS + 50% (100-Rec)" icon={Activity} variant="primary" />
        </ExpandableStat>

        <ExpandableStat
          active={expandedCard === 'qualTecn'}
          onToggle={() => toggleCard('qualTecn')}
        >
          <StatCard
            title="Chamados de Peças"
            value={teamColetaCount + teamEnvioCount}
            subtitle={`${teamEnvioCount} envio · ${teamColetaCount} coleta`}
            icon={Wrench}
            variant="accent"
          />
        </ExpandableStat>

        <ExpandableStat
          active={expandedCard === 'recurrence'}
          onToggle={() => toggleCard('recurrence')}
        >
          <StatCard title="Recorrência (Ranking)" value={`${avgRecurrence}%`} subtitle={`Resolv+N.Resolv 2+ em 30d · ${alertTechnicians.length} alerta(s)`} icon={AlertTriangle} variant={criticalTechnicians.length > 0 ? 'destructive' : alertTechnicians.length > 0 ? 'warning' : 'default'} />
        </ExpandableStat>

        <ExpandableStat
          active={expandedCard === 'recurrenceInfo'}
          onToggle={() => toggleCard('recurrenceInfo')}
        >
          <StatCard title="Rec. Informativa" value={`${avgRecurrenceInformative}%`} subtitle="Sem Retorno · fora do ranking" icon={MessageSquare} variant="default" />
        </ExpandableStat>

        <ExpandableStat
          active={expandedCard === 'feedbacks'}
          onToggle={() => toggleCard('feedbacks')}
        >
          <StatCard title="Feedbacks Pendentes" value={pendingScheduled.length} subtitle="agendados" icon={MessageSquare} variant="warning" />
        </ExpandableStat>
      </motion.div>

      {/* Painéis expansíveis */}
      <AnimatePresence mode="wait">
        {expandedCard === 'qualAtend' && (
          <ExpandPanel key="qa" title="Qualidade do Atendimento por Técnico" icon={Activity} hint="Ordenado do melhor para o pior. Clique para abrir o perfil.">
            <TechMetricGrid
              techs={techsByQualityAtend}
              metric={(r) => `${r.qualityAtendimento}%`}
              sub={(r) => `NPS ${r.nps}% · Rec ${r.recurrence}%`}
              colorOf={(r) => r.qualityAtendimento >= 70 ? 'text-success' : r.qualityAtendimento >= 50 ? 'text-warning' : 'text-destructive'}
              onClick={(r) => navigate(`/tecnicos/${r.id}?tab=qualidades`)}
            />
          </ExpandPanel>
        )}
        {expandedCard === 'qualTecn' && (
          <ExpandPanel key="qt" title="Chamados de Peças por Técnico" icon={Wrench} hint="Total de chamados de coleta e envio do mês. Clique para abrir o detalhamento.">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {techsByPartsTickets.map(r => (
                <button key={r.id}
                  onClick={() => navigate('/pecas')}
                  className="text-left rounded-lg border border-border bg-muted/30 p-4 hover:bg-muted/50 hover:scale-[1.02] hover:shadow-md transition-all">
                  <div className="flex justify-between items-start mb-1 gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <TechAvatar techId={r.id} name={r.name} size="xs" />
                      <p className="text-sm font-semibold text-card-foreground truncate">{r.name}</p>
                    </div>
                    <span className="text-base font-bold text-accent shrink-0">{r.totalTickets}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {r.envioTickets} envio · {r.coletaTickets} coleta
                  </p>
                </button>
              ))}
            </div>
            <div className="mt-3 flex justify-end">
              <button onClick={() => navigate('/pecas')} className="flex items-center gap-1.5 text-xs font-medium text-primary hover:text-primary/80">
                <Package className="h-3.5 w-3.5" /> Abrir menu Peças <ExternalLink className="h-3 w-3" />
              </button>
            </div>
          </ExpandPanel>
        )}
        {expandedCard === 'recurrence' && (
          <ExpandPanel key="rec" title="Recorrência (Ranking) por Técnico" icon={AlertTriangle} hint="Resolvido + Não Resolvido com 2+ tickets do mesmo cliente em 30d.">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {techsByRecurrence.map(r => (
                <button key={r.id}
                  onClick={() => navigate(`/recorrencias?tech=${r.id}`)}
                  className={`text-left rounded-lg border p-4 transition-all hover:scale-[1.02] hover:shadow-md ${severityBg[r.recurrenceSeverity]}`}>
                  <div className="flex justify-between items-start mb-2 gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <TechAvatar techId={r.id} name={r.name} size="xs" />
                      <p className="text-sm font-semibold text-card-foreground truncate">{r.name}</p>
                    </div>
                    <span className={`text-sm font-bold shrink-0 ${severityColors[r.recurrenceSeverity]}`}>{r.recurrence}%</span>
                  </div>
                  <p className={`text-[10px] font-medium ${severityColors[r.recurrenceSeverity]}`}>
                    {severityLabel[r.recurrenceSeverity]}
                  </p>
                  <div className="mt-2 text-xs text-muted-foreground">
                    <span>Não resolv: {getMonthData(r.id, selectedMonth).chatTotal.naoResolvidos}</span>
                    <span className="mx-2">·</span>
                    <span>Total: {getMonthData(r.id, selectedMonth).chatTotal.totalChamados}</span>
                  </div>
                  <p className="mt-2 text-[10px] text-primary flex items-center gap-1">
                    Ver clientes recorrentes <ExternalLink className="h-2.5 w-2.5" />
                  </p>
                </button>
              ))}
            </div>
          </ExpandPanel>
        )}
        {expandedCard === 'recurrenceInfo' && (
          <ExpandPanel key="recInfo" title="Recorrência Informativa por Técnico" icon={MessageSquare} hint="'Sem Retorno do Cliente' — não impacta ranking.">
            <TechMetricGrid
              techs={techsByRecurrenceInfo}
              metric={(r) => `${r.recurrenceInformative || 0}%`}
              sub={(r) => `Sem Retorno: ${getMonthData(r.id, selectedMonth).chatTotal.semRetorno}`}
              colorOf={(r) => (r.recurrenceInformative || 0) <= 15 ? 'text-success' : (r.recurrenceInformative || 0) <= 30 ? 'text-warning' : 'text-destructive'}
              onClick={(r) => navigate(`/recorrencias?tech=${r.id}&view=informative`)}
            />
          </ExpandPanel>
        )}
        {expandedCard === 'feedbacks' && (
          <ExpandPanel key="fb" title="Feedbacks Agendados Pendentes" icon={MessageSquare} hint="Sessões marcadas que ainda não foram concluídas.">
            {pendingScheduled.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum feedback pendente. 🎉</p>
            ) : (
              <div className="space-y-2">
                {pendingScheduled.map(sf => (
                  <button key={sf.id}
                    onClick={() => navigate(`/tecnicos/${sf.technicianId}`)}
                    className="w-full text-left rounded-lg border bg-warning/5 border-warning/20 px-4 py-3 hover:bg-warning/10 transition-colors flex justify-between items-center">
                    <div>
                      <p className="text-sm font-medium text-card-foreground">{sf.technicianName}</p>
                      <p className="text-xs text-muted-foreground">{sf.topic}</p>
                    </div>
                    <span className="text-xs text-warning font-medium">
                      {new Date(sf.scheduledDate).toLocaleDateString('pt-BR')}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </ExpandPanel>
        )}
      </AnimatePresence>

      {/* Team Attendance Overview */}
      {teamChat.total > 0 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border bg-card p-5">
          <h2 className="font-display text-lg font-semibold text-card-foreground mb-4 flex items-center gap-2">
            <Phone className="h-5 w-5 text-primary" /> Atendimentos do Período — Time
          </h2>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6 mb-4">
            {[
              { label: 'Total', value: teamChat.total, color: 'text-foreground' },
              { label: 'Resolvidos', value: teamChat.resolvidos, color: 'text-success' },
              { label: 'Não Resolvidos', value: teamChat.naoResolvidos, color: 'text-destructive' },
              { label: 'Sem Retorno', value: teamChat.semRetorno, color: 'text-warning' },
              { label: 'Agendados', value: teamChat.agendados, color: 'text-muted-foreground' },
              { label: '% Resolução', value: `${resolveRate}%`, color: 'text-primary' },
            ].map(s => (
              <div key={s.label} className="text-center rounded-lg bg-muted/50 p-3">
                <p className={`text-xl font-display font-bold ${s.color}`}>{s.value}</p>
                <p className="text-[10px] text-muted-foreground mt-1">{s.label}</p>
              </div>
            ))}
          </div>

          {sortedReasons.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
                <BarChart3 className="h-3.5 w-3.5" /> Motivos de Fechamento
              </h3>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {sortedReasons.map(([reason, count]) => {
                  const pct = teamChat.total > 0 ? Math.round(count / teamChat.total * 1000) / 10 : 0;
                  return (
                    <div key={reason} className="flex items-center justify-between rounded-lg bg-muted/30 px-3 py-2">
                      <span className="text-xs text-card-foreground truncate mr-2">{reason}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-semibold text-primary">{count}</span>
                        <span className="text-[10px] text-muted-foreground">({pct}%)</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </motion.div>
      )}

      {ranking.length === 0 ? (
        <div className="rounded-xl border bg-card p-12 text-center">
          <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="font-display text-lg font-semibold text-card-foreground mb-2">Nenhum dado importado</h2>
          <p className="text-sm text-muted-foreground">Vá para a aba <strong>Dados</strong> e importe os arquivos de chat e peças para ver o dashboard.</p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            {bonification.map((b, i) => {
              const tech = ranking[i];
              const podiumSizes = ['text-5xl', 'text-4xl', 'text-3xl'];
              const delays = [0.2, 0.1, 0.3];
              return (
                <motion.div
                  key={b.place}
                  initial={{ opacity: 0, scale: 0.5, y: 30 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ delay: delays[i], type: 'spring', stiffness: 200, damping: 15 }}
                  className="rounded-xl border bg-card p-6 text-center hover:shadow-lg transition-shadow"
                >
                  <motion.p
                    className={podiumSizes[i]}
                    animate={{ rotateY: [0, 360] }}
                    transition={{ delay: delays[i] + 0.3, duration: 0.8, ease: 'easeOut' }}
                  >
                    {b.label.split(' ')[0]}
                  </motion.p>
                  <p className="font-display text-lg font-bold gradient-text mt-2">{b.label.split(' ').slice(1).join(' ')}</p>
                  {tech ? (
                    <>
                      <div className="flex justify-center mt-2"><TechAvatar techId={tech.id} name={tech.name} size="md" /></div>
                      <p className="text-sm font-semibold text-card-foreground mt-2">{tech.name}</p>
                      <p className="text-xs text-muted-foreground">{tech.finalScore} pts · NPS: {tech.nps}%</p>
                    </>
                  ) : (
                    <p className="text-xs text-muted-foreground mt-2">—</p>
                  )}
                </motion.div>
              );
            })}
          </div>

          <div className="rounded-xl border bg-card p-5">
            <h2 className="font-display text-lg font-semibold text-card-foreground mb-4 flex items-center gap-2">
              <Trophy className="h-5 w-5 text-primary" /> Ranking do Mês
            </h2>
            <div className="space-y-2">
              {ranking.slice(0, 8).map((r) => {
                let monthlyResolvedBonus = 0;
                for (let w = 1; w <= 5; w++) {
                  monthlyResolvedBonus += splitExtraBreakdown(getWeekData(r.id, selectedMonth, w).extras).extraTicketsResolvidos;
                }
                return (
                <div key={r.id}>
                  <div
                    className="flex items-center gap-3 rounded-lg bg-muted/50 px-4 py-3 cursor-pointer hover:bg-muted/70 transition-colors"
                    onClick={() => toggleExpand(r.id)}
                  >
                    <span className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${r.rank <= 3 ? 'gradient-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                      {r.rank}
                    </span>
                    <TechAvatar techId={r.id} name={r.name} size="sm" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-card-foreground">{r.name}</p>
                      <div className="flex gap-3 text-xs text-muted-foreground flex-wrap items-center">
                        <span>Chat: {r.chatResolvidos}</span>
                        {getTransferredCount(r.id, selectedMonth) > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 text-primary px-1.5 py-0.5 text-[10px] font-medium" title="Atendimentos transferidos aprovados — 1 pt cada">
                            ↔ Transf: {getTransferredCount(r.id, selectedMonth)}
                          </span>
                        )}
                        <span>Peças: {r.partsTotal}</span>
                        <span>NPS: {r.nps}%</span>
                        <span className={severityColors[r.recurrenceSeverity]}>Rec: {r.recurrence}%</span>
                        {monthlyResolvedBonus !== 0 && (
                          <MonthlyResolvedBonusMedal points={monthlyResolvedBonus} compact />
                        )}
                      </div>
                    </div>
                    <div className="text-right flex items-center gap-2">
                      <div>
                        <span className="font-display text-lg font-bold text-primary">{r.finalScore}</span>
                        <p className="text-xs text-muted-foreground">pts</p>
                      </div>
                      {expandedTech === r.id ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                    </div>
                  </div>
                  <AnimatePresence>
                    {expandedTech === r.id && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <TechMonthDetail techId={r.id} month={selectedMonth} />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );})}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function ExpandableStat({ active, onToggle, children }: { active: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onToggle}
      className={`text-left transition-all ${active ? 'ring-2 ring-primary rounded-xl' : ''}`}>
      {children}
    </button>
  );
}

function ExpandPanel({ title, icon: Icon, hint, children }: { title: string; icon: any; hint?: string; children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      className="overflow-hidden"
    >
      <div className="rounded-xl border bg-card p-5">
        <h2 className="font-display text-lg font-semibold text-card-foreground mb-1 flex items-center gap-2">
          <Icon className="h-5 w-5 text-primary" /> {title}
        </h2>
        {hint && <p className="text-xs text-muted-foreground mb-4">{hint}</p>}
        {children}
      </div>
    </motion.div>
  );
}

function TechMetricGrid({
  techs, metric, sub, colorOf, onClick,
}: {
  techs: ReturnType<ReturnType<typeof useData>['getRanking']>;
  metric: (r: any) => string;
  sub: (r: any) => string;
  colorOf: (r: any) => string;
  onClick: (r: any) => void;
}) {
  if (techs.length === 0) {
    return <p className="text-sm text-muted-foreground">Sem dados de técnicos.</p>;
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {techs.map(r => (
        <button key={r.id} onClick={() => onClick(r)}
          className="text-left rounded-lg border border-border bg-muted/30 p-4 hover:bg-muted/50 hover:scale-[1.02] hover:shadow-md transition-all">
          <div className="flex justify-between items-start mb-1 gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <TechAvatar techId={r.id} name={r.name} size="xs" />
              <p className="text-sm font-semibold text-card-foreground truncate">{r.name}</p>
            </div>
            <span className={`text-base font-bold shrink-0 ${colorOf(r)}`}>{metric(r)}</span>
          </div>
          <p className="text-[11px] text-muted-foreground">{sub(r)}</p>
        </button>
      ))}
    </div>
  );
}

function TechMonthDetail({ techId, month }: { techId: string; month: string }) {
  const { getWeekData } = useData();
  const navigate = useNavigate();
  return (
    <div className="px-4 py-3 bg-muted/20 rounded-b-lg border-x border-b mb-1">
      <p className="text-xs font-semibold text-card-foreground mb-3">Desempenho Semanal</p>
      <div className="grid gap-3 sm:grid-cols-5">
        {[1, 2, 3, 4, 5].map(w => {
          const wd = getWeekData(techId, month, w);
          const hasData = wd.chat.totalChamados > 0 || wd.parts.partsTotal > 0 || wd.extrasTotal !== 0;
          const breakdown = splitExtraBreakdown(wd.extras);
          const totalSemana = wd.chat.resolvidos + wd.parts.partsTotal + wd.extrasTotal;
          return (
            <div key={w} className={`rounded-lg border p-3 text-xs ${hasData ? 'bg-card' : 'bg-muted/30 opacity-50'}`}>
              <div className="flex items-start justify-between gap-2 mb-2">
                <p className="font-semibold text-card-foreground">Semana {w}</p>
                <div className="text-right leading-tight" title="Total de chats da semana (resolvidos + não resolvidos + sem retorno + agendados)">
                  <p className="text-sm font-display font-bold text-primary">{wd.chat.totalChamados}</p>
                  <p className="text-[9px] text-muted-foreground uppercase tracking-wider">Chats</p>
                </div>
              </div>
              <div className="space-y-1 text-muted-foreground">
                <p>Chat: <span className="text-success">{wd.chat.resolvidos}</span> resolv.</p>
                <p>N.Resolv: <span className="text-destructive">{wd.chat.naoResolvidos}</span></p>
                <p>Sem Ret: {wd.chat.semRetorno} | Agend: {wd.chat.agendados}</p>
                <p>Nota: <span className="text-primary">{wd.chat.notaCliente}</span> ({wd.chat.nps}%)</p>
                <p>Coleta: <span className="text-accent">{wd.parts.coletaTotal}</span></p>
                <p>Envio: <span className="text-warning">{wd.parts.envioTotal}</span></p>
              </div>
              <div className="mt-2 pt-2 border-t border-border/50 space-y-0.5 text-[10px]">
                <p className="font-semibold uppercase tracking-wider text-muted-foreground mb-0.5">Bônus / Extras</p>
                <ExtraLine label="Extra NPS" value={breakdown.extraNps} />
                <ExtraLine label="Extra Tickets Atendidos" value={breakdown.extraTicketsAtendidos} />
                {breakdown.extraTicketsResolvidos !== 0 && (
                  <MonthlyResolvedBonusMedal points={breakdown.extraTicketsResolvidos} className="mt-1" />
                )}
                {breakdown.outros.map(e => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => navigate('/dados?tab=extras&status=aprovado')}
                    title="Ver pedidos de ponto extra aprovados"
                    className="flex w-full items-center justify-between gap-1 rounded px-1 -mx-1 py-0.5 hover:bg-muted/40 transition-colors text-left"
                  >
                    <span className="text-muted-foreground underline-offset-2 hover:underline">Ticket extra</span>
                    <span className={`font-semibold shrink-0 ${e.points < 0 ? 'text-destructive' : 'text-success'}`}>
                      {e.points > 0 ? '+' : ''}{e.points}
                    </span>
                  </button>
                ))}
              </div>
              <div className="mt-2 pt-2 border-t border-border rounded-md bg-primary/5 px-2 py-1.5">
                <p className="text-[10px] text-muted-foreground">Pontuação total da semana</p>
                <p className="text-base font-display font-bold text-primary">{totalSemana} pts</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ExtraLine({ label, value }: { label: string; value: number }) {
  const color = value < 0 ? 'text-destructive' : value > 0 ? 'text-success' : 'text-muted-foreground';
  return (
    <div className="flex items-center justify-between gap-1">
      <span className="text-muted-foreground">{label}</span>
      <span className={`font-semibold shrink-0 ${color}`}>{value > 0 ? '+' : ''}{value}</span>
    </div>
  );
}
