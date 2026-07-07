import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useData } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';
import { bonification } from '@/data/mockData';
import { Trophy, Info, ChevronDown, ChevronUp, UserMinus, UserPlus } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import TechAvatar from '@/components/TechAvatar';
import MonthPicker from '@/components/MonthPicker';
import { formatMonthLabel, splitExtraBreakdown } from '@/lib/utils';
import MonthlyResolvedBonusMedal from '@/components/MonthlyResolvedBonusMedal';

export default function RankingPage() {
  const { selectedMonth, setSelectedMonth, getRanking, getWeeklyRanking, getWeekData, getTransferredCount, toggleRankingExclusion, isExcludedFromRanking, state, isMonthClosed, closeMonth, reopenMonth } = useData();
  const { hasRole } = useAuth();
  const [tab, setTab] = useState<'mensal' | 'semanal'>('mensal');
  const [selectedWeek, setSelectedWeek] = useState(1);
  const [expandedTech, setExpandedTech] = useState<string | null>(null);
  const [showExcluded, setShowExcluded] = useState(false);

  const ranking = tab === 'mensal' ? getRanking(selectedMonth) : getWeeklyRanking(selectedMonth, selectedWeek);

  const excludedTechs = Object.entries(state.profiles)
    .filter(([id]) => isExcludedFromRanking(id))
    .map(([id, p]) => ({ id, name: p.name }));

  const toggleExpand = (id: string) => setExpandedTech(prev => prev === id ? null : id);

  const monthClosed = isMonthClosed(selectedMonth);

  const handleCloseMonth = () => {
    const msg = `Encerrar ${formatMonthLabel(selectedMonth)} agora?\n\nIsto aplicará o BÔNUS MENSAL de chats resolvidos (1º=+300, 2º=+200, 3º=+100, demais=+25, último=0) a todos os técnicos ativos do ranking.\n\nVocê pode reabrir o mês a qualquer momento.`;
    if (window.confirm(msg)) closeMonth(selectedMonth);
  };
  const handleReopenMonth = () => {
    if (window.confirm(`Reabrir ${formatMonthLabel(selectedMonth)}?\n\nO bônus mensal deixará de ser aplicado até o próximo encerramento (manual ou automático no último dia útil às 20h).`)) {
      reopenMonth(selectedMonth);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Ranking</h1>
          <p className="text-sm text-muted-foreground">
            {formatMonthLabel(selectedMonth)}
            {monthClosed && <span className="ml-2 inline-flex items-center rounded-full bg-success/15 px-2 py-0.5 text-xs font-semibold text-success">Mês encerrado</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hasRole(['admin']) && (
            monthClosed ? (
              <button
                onClick={handleReopenMonth}
                className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs font-semibold text-warning hover:bg-warning/20 transition-colors"
                title="Reabrir mês (remove o bônus mensal)"
              >
                Reabrir mês
              </button>
            ) : (
              <button
                onClick={handleCloseMonth}
                className="rounded-lg gradient-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity shadow-sm"
                title="Encerrar mês e aplicar o bônus mensal de chats resolvidos"
              >
                Encerrar mês
              </button>
            )
          )}
          <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
        </div>
      </div>

      <div className="flex gap-2 items-center flex-wrap">
        <button onClick={() => setTab('mensal')}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${tab === 'mensal' ? 'gradient-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}>
          Mensal
        </button>
        <button onClick={() => setTab('semanal')}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${tab === 'semanal' ? 'gradient-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}>
          Semanal
        </button>
        {tab === 'semanal' && (
          <div className="flex gap-1 ml-2">
            {[1, 2, 3, 4, 5].map(w => (
              <button key={w} onClick={() => setSelectedWeek(w)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${selectedWeek === w ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}>
                S{w}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Excluded technicians */}
      {hasRole(['admin', 'gerente']) && excludedTechs.length > 0 && (
        <div className="rounded-xl border border-warning/20 bg-warning/5 p-4">
          <button onClick={() => setShowExcluded(!showExcluded)}
            className="flex items-center gap-2 text-sm font-medium text-warning w-full">
            <UserMinus className="h-4 w-4" />
            {excludedTechs.length} técnico(s) excluído(s) do ranking
            {showExcluded ? <ChevronUp className="h-4 w-4 ml-auto" /> : <ChevronDown className="h-4 w-4 ml-auto" />}
          </button>
          {showExcluded && (
            <div className="mt-3 space-y-2">
              {excludedTechs.map(t => (
                <div key={t.id} className="flex items-center justify-between rounded-lg bg-background px-3 py-2">
                  <span className="text-sm text-card-foreground">{t.name}</span>
                  <button onClick={() => toggleRankingExclusion(t.id)}
                    className="flex items-center gap-1 text-xs text-success hover:text-success/80 transition-colors">
                    <UserPlus className="h-3 w-3" /> Reincluir
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Podium (only monthly) */}
      {tab === 'mensal' && (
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
                className="rounded-xl border bg-card p-6 text-center hover:shadow-lg transition-shadow flex flex-col items-center"
              >
                <motion.p
                  className={podiumSizes[i]}
                  animate={{ rotateY: [0, 360] }}
                  transition={{ delay: delays[i] + 0.3, duration: 0.8, ease: 'easeOut' }}
                >
                  {b.label.split(' ')[0]}
                </motion.p>
                <p className="font-display text-lg font-bold gradient-text mt-2">{b.label.split(' ').slice(1).join(' ')}</p>
                {tech && (
                  <>
                    <div className="mt-3">
                      <TechAvatar techId={tech.id} name={tech.name} size="lg" />
                    </div>
                    <p className="text-sm font-medium text-card-foreground mt-2">{tech.name} — {tech.finalScore} pts</p>
                  </>
                )}
              </motion.div>
            );
          })}
        </div>
      )}

      {ranking.length === 0 ? (
        <div className="rounded-xl border bg-card p-12 text-center">
          <Trophy className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-sm text-muted-foreground">Importe dados na aba <strong>Dados</strong> para gerar o ranking.</p>
        </div>
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  {['Pos', 'Técnico', 'Chat', 'Transf', 'Peças', 'Extras', 'NPS%', 'Q.Atend', 'Recorr.', 'Final', ...(hasRole(['admin', 'gerente']) ? ['Ações'] : []), ''].map(h => (
                    <th key={h} className="px-3 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ranking.map((r, i) => {
                  let monthlyResolvedBonus = 0;
                  for (let w = 1; w <= 5; w++) {
                    monthlyResolvedBonus += splitExtraBreakdown(getWeekData(r.id, selectedMonth, w).extras).extraTicketsResolvidos;
                  }
                  return (
                  <React.Fragment key={r.id}>
                    <motion.tr initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }}
                      className="border-b border-border/50 hover:bg-muted/30 transition-colors cursor-pointer"
                      onClick={() => toggleExpand(r.id)}>
                      <td className="px-3 py-3">
                        <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${i < 3 ? 'gradient-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                          {r.rank}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-medium text-card-foreground">
                        <div className="flex items-center gap-2 flex-wrap">
                          <TechAvatar techId={r.id} name={r.name} size="sm" />
                          <span>{r.name}</span>
                          {monthlyResolvedBonus !== 0 && (
                            <MonthlyResolvedBonusMedal points={monthlyResolvedBonus} compact />
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-card-foreground">{r.chatResolvidos}</td>
                      <td className="px-3 py-3" title="Atendimentos transferidos aprovados — cada um vale 1 ponto (= 1 resolvido)">
                        {getTransferredCount(r.id, selectedMonth) > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 text-primary px-2 py-0.5 text-xs font-semibold">
                            ↔ {getTransferredCount(r.id, selectedMonth)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 font-medium text-card-foreground">{r.partsTotal}</td>
                      <td className="px-3 py-3 text-card-foreground">{r.extras}</td>
                      <td className="px-3 py-3 text-primary">{r.nps}%</td>
                      <td className="px-3 py-3 text-primary">{r.qualityAtendimento}%</td>
                      
                      <td className="px-3 py-3">
                        <span className={r.recurrenceSeverity === 'critical' ? 'text-destructive font-bold' : r.recurrenceSeverity === 'alert' ? 'text-warning font-semibold' : 'text-success'}>{r.recurrence}%</span>
                      </td>
                      <td className="px-3 py-3 font-display text-lg font-bold text-primary">{r.finalScore}</td>
                      {hasRole(['admin', 'gerente']) && (
                        <td className="px-3 py-3">
                          <button
                            onClick={(e) => { e.stopPropagation(); toggleRankingExclusion(r.id); }}
                            className="flex items-center gap-1 text-xs text-destructive hover:text-destructive/80 transition-colors"
                            title="Remover do ranking"
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                      <td className="px-3 py-3">
                        {expandedTech === r.id ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                      </td>
                    </motion.tr>
                    <AnimatePresence>
                      {expandedTech === r.id && (
                        <motion.tr key={`${r.id}-detail`} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                          <td colSpan={hasRole(['admin', 'gerente']) ? 14 : 13} className="px-4 py-4 bg-muted/20">
                            <TechnicianWeekDetail techId={r.id} month={selectedMonth} />
                          </td>
                        </motion.tr>
                      )}
                    </AnimatePresence>
                  </React.Fragment>
                );})}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="rounded-xl border bg-card p-6">
        <h2 className="font-display text-lg font-semibold text-card-foreground mb-4 flex items-center gap-2">
          <Info className="h-5 w-5 text-primary" /> Como a pontuação é calculada
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            { title: 'NPS', desc: 'NPS = média das notas (0 a 5) dos clientes via chat, exibida como porcentagem (0-100%).' },
            { title: 'Atendimentos (Chat)', desc: 'Apenas "Resolvido" pontua. "Não resolvido", "Sem retorno" e "Agendado" são rastreados separadamente.' },
            { title: 'Peças (Coleta + Envio)', desc: 'Coleta: 4 pontuações (4 arquivos). Envio: 3 pontuações (3 arquivos). Total = soma de todas.' },
            { title: 'Pontuação Final', desc: '(Chat + Peças + Extras) × (NPS%/100) × (1 - Recorrência/100).' },
          ].map(item => (
            <div key={item.title} className="rounded-lg bg-muted/50 p-4">
              <h3 className="text-sm font-semibold text-card-foreground mb-1">{item.title}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

import React from 'react';

function TechnicianWeekDetail({ techId, month }: { techId: string; month: string }) {
  const { getWeekData } = useData();
  const navigate = useNavigate();
  return (
    <div className="grid gap-3 sm:grid-cols-5">
      {[1, 2, 3, 4, 5].map(w => {
        const wd = getWeekData(techId, month, w);
        const hasData = wd.chat.totalChamados > 0 || wd.parts.partsTotal > 0 || wd.extrasTotal !== 0;
        const totalSemana = wd.chat.resolvidos + wd.parts.partsTotal + wd.extrasTotal;
        return (
          <div key={w} className={`rounded-lg border p-3 text-xs ${hasData ? 'bg-card' : 'bg-muted/30 opacity-50'}`}>
            <div className="flex items-start justify-between gap-2 mb-2">
              <p className="font-semibold text-card-foreground">Semana {w}</p>
              <div className="text-right leading-tight" title="Total de atendimentos no chat (resolvidos + não resolvidos + sem retorno + agendados)">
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
            {(() => {
              const b = splitExtraBreakdown(wd.extras);
              return (
                <div className="mt-2 pt-2 border-t border-border/50 space-y-0.5 text-[10px]">
                  <p className="font-semibold uppercase tracking-wider text-muted-foreground mb-0.5">Bônus / Extras</p>
                  <ExtraLineRow label="Extra NPS" value={b.extraNps} />
                  <ExtraLineRow label="Extra Tickets Atendidos" value={b.extraTicketsAtendidos} />
                  {b.extraTicketsResolvidos !== 0 && (
                    <MonthlyResolvedBonusMedal points={b.extraTicketsResolvidos} className="mt-1" />
                  )}
                  {b.outros.map(e => (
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
                  <p className="flex justify-between pt-0.5">
                    <span className="text-muted-foreground">Subtotal extras</span>
                    <span className={`font-semibold ${wd.extrasTotal < 0 ? 'text-destructive' : 'text-card-foreground'}`}>
                      {wd.extrasTotal > 0 ? '+' : ''}{wd.extrasTotal}
                    </span>
                  </p>
                </div>
              );
            })()}
            <div className="mt-2 pt-2 border-t border-border rounded-md bg-primary/5 px-2 py-1.5">
              <p className="text-[10px] text-muted-foreground">Pontuação total da semana</p>
              <p className="text-base font-display font-bold text-primary">{totalSemana} pts</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ExtraLineRow({ label, value }: { label: string; value: number }) {
  const color = value < 0 ? 'text-destructive' : value > 0 ? 'text-success' : 'text-muted-foreground';
  return (
    <div className="flex items-center justify-between gap-1">
      <span className="text-muted-foreground">{label}</span>
      <span className={`font-semibold shrink-0 ${color}`}>{value > 0 ? '+' : ''}{value}</span>
    </div>
  );
}
