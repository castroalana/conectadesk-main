// Conecta Desk DataContext
import React, { createContext, useContext, useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { api, isLocal } from '@/services/api';
import { toast } from '@/hooks/use-toast';
import {
  TechnicianProfile,
  TechnicianWeekData,
  TechnicianMonthData,
  TechnicianChatData,
  TechnicianPartsData,
  TechnicianExtraData,
  TechnicianRanking,
  Feedback,
  ScheduledFeedback,
  MonthlyHistory,
  CareerMilestone,
  ScoreAdjustment,
  ChatTicket,
  ChatTicketAuditStatus,
  PartTicket,
  RecurrentClient,
  ExtraPointRequest,
  PriorityTicket,
  PriorityRotationState,
  PriorityTicketStatus,
  isRecurrentReason,
  isInformativeRecurrentReason,
  isRankingRecurrentReason,
  getChatTicketEffectiveReason,
} from '@/types';
import { fixMojibake, fixMojibakeOptional } from '@/lib/textNormalize';

function emptyChatData(): TechnicianChatData {
  return { totalChamados: 0, resolvidos: 0, naoResolvidos: 0, semRetorno: 0, agendados: 0, nps: 0, notaCliente: 0, tempoMedio: '00:00', closureReasons: {} };
}

function emptyPartsData(): TechnicianPartsData {
  return { coletaPont1: 0, coletaPont2: 0, coletaPont3: 0, coletaPont4: 0, coletaTotal: 0, envioPont1: 0, envioPont2: 0, envioPont3: 0, envioTotal: 0, partsTotal: 0 };
}

function emptyWeek(week: number): TechnicianWeekData {
  return { week, chat: emptyChatData(), parts: emptyPartsData(), extras: [], extrasTotal: 0 };
}

function sumChat(weeks: TechnicianWeekData[]): TechnicianChatData {
  const sum = emptyChatData();
  const allNotas: number[] = [];
  const mergedReasons: Record<string, number> = {};
  weeks.forEach(w => {
    sum.totalChamados += w.chat.totalChamados;
    sum.resolvidos += w.chat.resolvidos;
    sum.naoResolvidos += w.chat.naoResolvidos;
    sum.semRetorno += w.chat.semRetorno;
    sum.agendados += w.chat.agendados;
    if (w.chat.notaCliente > 0) allNotas.push(w.chat.notaCliente);
    if (w.chat.closureReasons) {
      Object.entries(w.chat.closureReasons).forEach(([reason, count]) => {
        mergedReasons[reason] = (mergedReasons[reason] || 0) + count;
      });
    }
  });
  sum.closureReasons = mergedReasons;
  if (allNotas.length > 0) {
    const avgNota = allNotas.reduce((a, b) => a + b, 0) / allNotas.length;
    sum.notaCliente = Math.round(avgNota * 100) / 100;
    sum.nps = Math.round((avgNota / 5) * 100 * 10) / 10;
  }
  return sum;
}

function sumParts(weeks: TechnicianWeekData[]): TechnicianPartsData {
  const sum = emptyPartsData();
  let coletaTickets = 0;
  let envioTickets = 0;
  weeks.forEach(w => {
    sum.coletaPont1 += w.parts.coletaPont1;
    sum.coletaPont2 += w.parts.coletaPont2;
    sum.coletaPont3 += w.parts.coletaPont3;
    sum.coletaPont4 += w.parts.coletaPont4;
    sum.envioPont1 += w.parts.envioPont1;
    sum.envioPont2 += w.parts.envioPont2;
    sum.envioPont3 += w.parts.envioPont3;
    coletaTickets += w.parts.coletaTickets || 0;
    envioTickets += w.parts.envioTickets || 0;
  });
  sum.coletaTotal = sum.coletaPont1 + sum.coletaPont2 + sum.coletaPont3 + sum.coletaPont4;
  sum.envioTotal = sum.envioPont1 + sum.envioPont2 + sum.envioPont3;
  sum.partsTotal = sum.coletaTotal + sum.envioTotal;
  sum.coletaTickets = coletaTickets;
  sum.envioTickets = envioTickets;
  return sum;
}

type ChatCountBucket = 'resolvidos' | 'naoResolvidos' | 'semRetorno' | 'agendados';

function normalizeReasonText(value: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function auditStatusFromReason(reason: string): ChatTicketAuditStatus | undefined {
  const r = normalizeReasonText(reason);
  if (r.includes('nao resolv')) return 'nao_resolvido';
  if (r.includes('sem retorno')) return 'sem_retorno';
  if (r.includes('agend')) return 'agendado';
  if (r.includes('duvid')) return 'duvida';
  if (r.includes('spam')) return 'spam';
  if (r.includes('invalid')) return 'invalido';
  if (r.includes('fechamento em massa')) return 'fechamento_massa';
  if (r.includes('chamado aberto')) return 'chamado_aberto';
  if (r.includes('resolv')) return 'resolvido';
  return undefined;
}

function auditStatusBucket(status?: ChatTicketAuditStatus): ChatCountBucket | null {
  switch (status) {
    case 'resolvido':
    case 'chamado_aberto':
    case 'fechamento_massa':
      return 'resolvidos';
    case 'nao_resolvido':
      return 'naoResolvidos';
    case 'sem_retorno':
      return 'semRetorno';
    case 'agendado':
      return 'agendados';
    default:
      return null;
  }
}

function auditedStatusCountsInChatTotal(status?: ChatTicketAuditStatus): boolean {
  return !!auditStatusBucket(status);
}

function addClosureReasonCount(reasons: Record<string, number>, reason: string, delta: number) {
  const key = reason || 'Sem motivo';
  const next = (reasons[key] || 0) + delta;
  if (next <= 0) delete reasons[key];
  else reasons[key] = next;
}

function applyChatTicketAuditsToWeek(state: DataState, techId: string, month: string, week: number, base: TechnicianWeekData): TechnicianWeekData {
  const auditedTickets = (state.chatTickets || []).filter(t =>
    t.technicianId === techId
    && t.month === month
    && t.week === week
    && !!t.auditStatus
  );
  if (auditedTickets.length === 0) return base;

  const chat = {
    ...base.chat,
    closureReasons: { ...(base.chat.closureReasons || {}) },
  };

  auditedTickets.forEach(ticket => {
    const originalStatus = auditStatusFromReason(ticket.closureReason);
    const originalBucket = auditStatusBucket(originalStatus);
    const auditedBucket = auditStatusBucket(ticket.auditStatus);

    if (originalBucket) {
      chat[originalBucket] = Math.max(0, (chat[originalBucket] || 0) - 1);
    }
    if (auditedBucket) {
      chat[auditedBucket] = (chat[auditedBucket] || 0) + 1;
    }

    if (!auditedStatusCountsInChatTotal(ticket.auditStatus)) {
      chat.totalChamados = Math.max(0, (chat.totalChamados || 0) - 1);
    }

    addClosureReasonCount(chat.closureReasons, ticket.closureReason, -1);
    addClosureReasonCount(chat.closureReasons, getChatTicketEffectiveReason(ticket), 1);
  });

  return { ...base, chat };
}

function ticketCountsInRankingTotal(ticket: ChatTicket): boolean {
  return !ticket.auditStatus || auditedStatusCountsInChatTotal(ticket.auditStatus);
}

function getRealProtocolKey(protocol?: string): string | null {
  const value = (protocol || '').trim();
  if (!value || value.startsWith('#')) return null;
  return value.toLowerCase();
}

function getTicketAuditPayload(ticket: ChatTicket) {
  return {
    auditStatus: ticket.auditStatus,
    auditNote: ticket.auditNote,
    auditedAt: ticket.auditedAt,
    auditedBy: ticket.auditedBy,
  };
}

/** Normaliza uma data ISO para YYYY-MM-DD no horario de Brasilia. */
function isoToBrasiliaDateKey(value?: string): string {
  if (!value) return '';
  const fallback = value.slice(0, 10);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return /^\d{4}-\d{2}-\d{2}$/.test(fallback) ? fallback : '';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const year = parts.find(part => part.type === 'year')?.value;
    const month = parts.find(part => part.type === 'month')?.value;
    const day = parts.find(part => part.type === 'day')?.value;
    return year && month && day ? `${year}-${month}-${day}` : fallback;
  } catch {
    return fallback;
  }
}

function getExtraPointScoringDate(req: ExtraPointRequest): string {
  return req.status === 'aprovado' && req.reviewedAt
    ? isoToBrasiliaDateKey(req.reviewedAt)
    : req.serviceDate;
}

function getExtraPointScoringMonth(req: ExtraPointRequest): string {
  return getExtraPointScoringDate(req).slice(0, 7) || req.serviceMonth;
}

function weekFromDateKey(dateKey: string): number | null {
  const m = /^\d{4}-\d{2}-(\d{2})$/.exec(dateKey || '');
  if (!m) return null;
  const day = parseInt(m[1], 10);
  return Math.min(5, Math.max(1, Math.floor(day / 7) + 1));
}

/** Bônus semanal de volume de atendimentos (Resolvido + Não Resolvido + Agendado). */
function attendanceWeeklyBonus(count: number): number {
  if (count >= 150) return 300;
  if (count >= 102) return 200;
  if (count >= 60) return 100;
  return 0;
}

/** Bônus semanal de NPS, baseado no % de NPS da semana. */
function npsWeeklyBonus(npsPct: number): number {
  if (npsPct >= 95) return 300;
  if (npsPct >= 90) return 200;
  if (npsPct >= 85) return 100;
  return 0;
}

/** Aplica os bônus semanais (atendimento + NPS) como entradas em `extras` da semana. */
function withWeeklyBonuses(week: TechnicianWeekData): TechnicianWeekData {
  // Total de chats atendidos na semana = resolvidos + não resolvidos + sem retorno + agendados
  // (mesmo número exibido no card "Chats" do dashboard/ranking).
  const attendCount = week.chat.totalChamados
    || ((week.chat.resolvidos || 0) + (week.chat.naoResolvidos || 0) + (week.chat.semRetorno || 0) + (week.chat.agendados || 0));
  const aPts = attendanceWeeklyBonus(attendCount);
  const hasNps = (week.chat.notaCliente || 0) > 0;
  const npsPct = week.chat.nps || 0;
  const nPts = hasNps ? npsWeeklyBonus(npsPct) : 0;
  const bonuses: TechnicianExtraData[] = [];
  if (aPts !== 0) bonuses.push({
    id: `bonus-att-w${week.week}`,
    description: `Ponto extra semanal de atendimento (${attendCount} chats)`,
    points: aPts,
    createdAt: '',
  });
  if (hasNps && nPts !== 0) bonuses.push({
    id: `bonus-nps-w${week.week}`,
    description: `Bônus semanal de NPS (${npsPct}%)`,
    points: nPts,
    createdAt: '',
  });
  if (bonuses.length === 0) return week;
  const extras = [...week.extras, ...bonuses];
  return { ...week, extras, extrasTotal: extras.reduce((s, e) => s + e.points, 0) };
}

/** Retorna a hora atual em horário de Brasília (UTC-3, sem DST). */
function nowBrasilia(): { y: number; mo: number; d: number; h: number; min: number } {
  const d = new Date(Date.now() - 3 * 3600 * 1000);
  return {
    y: d.getUTCFullYear(),
    mo: d.getUTCMonth() + 1,
    d: d.getUTCDate(),
    h: d.getUTCHours(),
    min: d.getUTCMinutes(),
  };
}

/** É o último dia útil (seg-sex) do mês y/mo (1-12)? */
function isLastBusinessDayOfMonth(y: number, mo: number, day: number): boolean {
  return getLastBusinessDayOfMonth(y, mo) === day;
}

/** Retorna o dia (1-31) do último dia útil (seg-sex) do mês y/mo (1-12). */
function getLastBusinessDayOfMonth(y: number, mo: number): number {
  const lastDay = new Date(y, mo, 0).getDate();
  for (let d = lastDay; d >= 1; d--) {
    const dow = new Date(y, mo - 1, d).getDay();
    if (dow >= 1 && dow <= 5) return d;
  }
  return lastDay;
}

function weekHasImportedData(w: TechnicianWeekData): boolean {
  return (w.chat?.totalChamados || 0) > 0
    || (w.chat?.resolvidos || 0) > 0
    || (w.parts?.partsTotal || 0) > 0
    || (w.extras?.length || 0) > 0
    || (w.extrasTotal || 0) !== 0;
}

function getMonthlyResolvedBonusWeek(state: DataState, month: string): number {
  let lastImportedWeek = 0;
  Object.values(state.weekData || {}).forEach(byMonth => {
    (byMonth?.[month] || []).forEach(w => {
      if (w.week >= 1 && w.week <= 5 && weekHasImportedData(w)) {
        lastImportedWeek = Math.max(lastImportedWeek, w.week);
      }
    });
  });
  if (lastImportedWeek > 0) return lastImportedWeek;

  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return 5;
  const y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  return Math.min(5, Math.max(1, Math.ceil(getLastBusinessDayOfMonth(y, mo) / 7)));
}

function buildMonthlyChatBonus(state: DataState, techId: string, month: string, monthClosed: boolean): TechnicianExtraData | null {
  if (!monthClosed) return null;
  const excluded = state.excludedFromRanking || [];
  const ranked = Object.entries(state.profiles)
    .filter(([id, p]) => p.status === 'ativo' && !excluded.includes(id))
    .map(([id]) => {
      const weeks = state.weekData[id]?.[month] || [];
      const resolved = weeks.reduce((s, w) => {
        const adjusted = applyChatTicketAuditsToWeek(state, id, month, w.week, w);
        return s + (adjusted.chat?.resolvidos || 0);
      }, 0);
      return { id, resolved };
    })
    .filter(t => t.resolved > 0)
    .sort((a, b) => b.resolved - a.resolved);
  const idx = ranked.findIndex(t => t.id === techId);
  if (idx === -1) return null;
  const total = ranked.length;
  let pts = 0;
  let label = `${idx + 1}º lugar`;
  if (idx === 0) { pts = 300; label = '1º lugar'; }
  else if (idx === 1) { pts = 200; label = '2º lugar'; }
  else if (idx === 2) { pts = 100; label = '3º lugar'; }
  else if (total > 3 && idx === total - 1) { pts = 0; label = 'último lugar'; }
  else { pts = 25; }
  if (pts === 0) return null;
  return {
    id: `bonus-month-chat:${month}`,
    description: `Bônus mensal de resolvidos — ${label} em maior quantidade de atendimentos resolvidos (${ranked[idx].resolved} resolvidos no mês)`,
    points: pts,
    createdAt: '',
  };
}

/**
 * Mês encerrado AUTOMATICAMENTE por horário?
 * Retorna true APENAS no próprio último dia útil do mês, a partir das 20h
 * (horário de Brasília — fim do expediente). Não encerra automaticamente
 * no mês seguinte — para isso o administrador deve usar o botão "Encerrar mês".
 */
function isMonthAutoClosedByTime(month: string): boolean {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return false;
  const y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  const nb = nowBrasilia();
  return (
    nb.y === y &&
    nb.mo === mo &&
    isLastBusinessDayOfMonth(y, mo, nb.d) &&
    nb.h >= 20
  );
}

function getRecurrenceSeverity(recurrence: number): 'ok' | 'alert' | 'critical' {
  if (recurrence > 25) return 'critical';
  if (recurrence > 10) return 'alert';
  return 'ok';
}

/**
 * RECORRÊNCIA DO RANKING (regra oficial Conecta Desk — quinzenal):
 * Conta como recorrência quando o mesmo cliente (chave = contato/telefone, fallback = nome)
 * tem tickets fechados como "Resolvido" OU "Não Resolvido" no mês vigente, em janela QUINZENAL
 * (até 15 dias) entre tickets consecutivos.
 *
 * Regra: a partir do 3º ticket do mesmo cliente, cada ocorrência adicional dentro da janela
 * quinzenal soma na recorrência (penaliza a pontuação). Os 2 primeiros tickets NÃO contam.
 */
function computeRankingRecurrence(tickets: ChatTicket[]): { count: number; total: number; pct: number } {
  const rankingTickets = tickets.filter(ticketCountsInRankingTotal);
  const total = rankingTickets.length;
  if (total === 0) return { count: 0, total: 0, pct: 0 };

  const grouped: Record<string, ChatTicket[]> = {};
  rankingTickets.forEach(t => {
    if (!isRankingRecurrentReason(getChatTicketEffectiveReason(t))) return;
    const key = (t.contact?.trim() || t.client?.trim() || '').toLowerCase();
    if (!key) return;
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(t);
  });

  const WINDOW_DAYS = 15;
  let count = 0;
  Object.values(grouped).forEach(arr => {
    if (arr.length < 3) return;
    const sorted = [...arr].sort((a, b) => (a.date < b.date ? -1 : 1));
    // A partir do 3º ticket (índice 2) — verifica se está dentro de 15d do anterior.
    for (let i = 2; i < sorted.length; i++) {
      const prev = new Date(sorted[i - 1].date).getTime();
      const curr = new Date(sorted[i].date).getTime();
      if (isNaN(prev) || isNaN(curr)) {
        count++;
        continue;
      }
      const diffDays = (curr - prev) / (1000 * 60 * 60 * 24);
      if (diffDays <= WINDOW_DAYS) count++;
    }
  });

  return { count, total, pct: Math.round((count / total) * 100 * 10) / 10 };
}

/** Recorrência informativa: % de tickets fechados como "Não Resolvido" + "Sem Retorno". */
function computeInformativeRecurrence(tickets: ChatTicket[], fallbackChat?: { totalChamados: number; naoResolvidos: number; semRetorno: number }): number {
  const rankingTickets = tickets.filter(ticketCountsInRankingTotal);
  if (rankingTickets.length > 0) {
    const informativeCount = rankingTickets.filter(t => isInformativeRecurrentReason(getChatTicketEffectiveReason(t))).length;
    return Math.round((informativeCount / rankingTickets.length) * 100 * 10) / 10;
  }
  if (fallbackChat && fallbackChat.totalChamados > 0) {
    return Math.round(((fallbackChat.naoResolvidos + fallbackChat.semRetorno) / fallbackChat.totalChamados) * 100 * 10) / 10;
  }
  return 0;
}

function calculateMonth(
  techId: string,
  weeks: TechnicianWeekData[],
  adjustments: ScoreAdjustment[] = [],
  tickets: ChatTicket[] = [],
  extraMonthlyEntries: TechnicianExtraData[] = [],
): TechnicianMonthData {
  const chatTotal = sumChat(weeks);
  const partsTotal = sumParts(weeks);
  const weekExtras = weeks.reduce((s, w) => s + w.extrasTotal, 0);
  const monthlyExtras = extraMonthlyEntries.reduce((s, e) => s + e.points, 0);
  const extrasTotal = weekExtras + monthlyExtras;
  const totalAdjustments = adjustments.reduce((s, a) => s + a.pointsAdjusted, 0);
  const totalScore = chatTotal.resolvidos + partsTotal.partsTotal + extrasTotal + totalAdjustments;

  const csat = chatTotal.nps; // já em %

  // Recorrência do RANKING (Resolvido + Não Resolvido, janela quinzenal de até 15 dias)
  const ranking = computeRankingRecurrence(tickets);
  const recurrence = ranking.pct;

  // Recorrência INFORMATIVA (Sem Retorno) — não impacta pontuação
  const recurrenceInformative = computeInformativeRecurrence(tickets, chatTotal);

  // Qualidade Atendimento = 50% NPS + 50% (100 - Recorrência Ranking)
  const qualityAtendimento = csat > 0
    ? Math.round((csat + (100 - recurrence)) / 2 * 10) / 10
    : 0;

  // Qualidade Técnica = % de aproveitamento dos pontos das peças (cada chamado vale 0-50 pts)
  // Como o Jira já valida, somamos o partsTotal e dividimos pelo máximo possível (tickets × 50)
  const partsTickets = (partsTotal.coletaTickets || 0) + (partsTotal.envioTickets || 0);
  const qualityTecnica = partsTickets > 0
    ? Math.min(100, Math.round((partsTotal.partsTotal / (partsTickets * 50)) * 100 * 10) / 10)
    : 100; // sem peças no mês → não penaliza

  const quality = qualityAtendimento > 0
    ? Math.round((qualityAtendimento + qualityTecnica) / 2 * 10) / 10
    : qualityTecnica;

  const recurrenceSeverity = getRecurrenceSeverity(recurrence);
  const recurrenceInformativeSeverity = getRecurrenceSeverity(recurrenceInformative);

  const qualityFactor = quality > 0 ? (quality / 100) * (1 - recurrence / 100) : 1;
  const finalScore = Math.round(totalScore * qualityFactor * 10) / 10;

  return {
    weeks, chatTotal, partsTotal, extrasTotal, totalScore,
    quality, qualityAtendimento, qualityTecnica,
    recurrence, recurrenceSeverity,
    recurrenceInformative, recurrenceInformativeSeverity,
    adjustments: totalAdjustments,
    finalScore,
  };
}

function calculateWeekRanking(techId: string, week: TechnicianWeekData, tickets: ChatTicket[] = []) {
  const chat = week.chat;
  const parts = week.parts;
  const extras = week.extrasTotal;
  const totalScore = chat.resolvidos + parts.partsTotal + extras;
  const notaCliente = chat.notaCliente;
  const nps = notaCliente > 0 ? Math.round((notaCliente / 5) * 100 * 10) / 10 : 0;
  const csat = nps;

  const ranking = computeRankingRecurrence(tickets);
  const recurrence = ranking.pct;
  const recurrenceInformative = computeInformativeRecurrence(tickets, chat);

  const qualityAtendimento = csat > 0 ? Math.round((csat + (100 - recurrence)) / 2 * 10) / 10 : 0;
  const partsTickets = (parts.coletaTickets || 0) + (parts.envioTickets || 0);
  const qualityTecnica = partsTickets > 0
    ? Math.min(100, Math.round((parts.partsTotal / (partsTickets * 50)) * 100 * 10) / 10)
    : 100;
  const quality = qualityAtendimento > 0 ? Math.round((qualityAtendimento + qualityTecnica) / 2 * 10) / 10 : qualityTecnica;
  const recurrenceSeverity = getRecurrenceSeverity(recurrence);
  const recurrenceInformativeSeverity = getRecurrenceSeverity(recurrenceInformative);
  const qualityFactor = quality > 0 ? (quality / 100) * (1 - recurrence / 100) : 1;
  const finalScore = Math.round(totalScore * qualityFactor * 10) / 10;
  return {
    chatResolvidos: chat.resolvidos, partsColeta: parts.coletaTotal,
    partsEnvio: parts.envioTotal, partsTotal: parts.partsTotal,
    extras, nps, notaCliente, quality, qualityAtendimento, qualityTecnica,
    recurrence, recurrenceSeverity,
    recurrenceInformative, recurrenceInformativeSeverity,
    totalBruto: totalScore, finalScore,
  };
}

function makeDefaultProfile(id: string, name: string): TechnicianProfile {
  return {
    id, name, email: '', password: '', cargo: 'Técnico de Suporte', level: 'junior',
    careerTrack: '', objective: '', objectiveDeadline: '6_meses', objectiveProgress: 0, status: 'ativo'
  };
}

interface DataState {
  selectedMonth: string;
  profiles: Record<string, TechnicianProfile>;
  weekData: Record<string, Record<string, TechnicianWeekData[]>>;
  feedbacks: Feedback[];
  scheduledFeedbacks: ScheduledFeedback[];
  monthlyHistory: Record<string, MonthlyHistory[]>;
  excludedFromRanking: string[];
  excludedFromPartsRanking: string[];
  careerMilestones: CareerMilestone[];
  uploadedFiles: Record<string, string>;
  scoreAdjustments: ScoreAdjustment[];
  chatTickets: ChatTicket[];
  partTickets: PartTicket[];
  extraPointRequests: ExtraPointRequest[];
  priorityTickets: PriorityTicket[];
  priorityRotation: PriorityRotationState;
  closedMonths: string[];
  lastUpdated: string;
}

interface DataContextType {
  state: DataState;
  selectedMonth: string;
  setSelectedMonth: (m: string) => void;
  getTechnicianNames: () => { id: string; name: string }[];
  getProfile: (id: string) => TechnicianProfile | undefined;
  updateProfile: (id: string, profile: Partial<TechnicianProfile>) => void;
  addTechnician: (name: string) => string;
  createTechnicianManual: (data: Omit<TechnicianProfile, 'id'>) => string;
  removeTechnician: (id: string) => void;
  getWeekData: (techId: string, month: string, week: number) => TechnicianWeekData;
  updateChatData: (techId: string, month: string, week: number, data: TechnicianChatData) => void;
  updatePartsColeta: (techId: string, month: string, week: number, pontIndex: number, value: number) => void;
  updatePartsEnvio: (techId: string, month: string, week: number, pontIndex: number, value: number) => void;
  addExtra: (techId: string, month: string, week: number, desc: string, pts: number) => void;
  removeExtra: (techId: string, month: string, week: number, extraId: string) => void;
  importChatForWeek: (month: string, week: number, data: Record<string, TechnicianChatData>, tickets?: ChatTicket[]) => void;
  importColetaForWeek: (month: string, week: number, pontIndex: number, data: Record<string, number>, tickets?: PartTicket[]) => void;
  importEnvioForWeek: (month: string, week: number, pontIndex: number, data: Record<string, number>, tickets?: PartTicket[]) => void;
  getRecurrentClients: (month: string, techId?: string, minTickets?: number) => RecurrentClient[];
  getChatTickets: (month: string, techId?: string) => ChatTicket[];
  updateChatTicketAudit: (ticketId: string, audit: { status: ChatTicketAuditStatus; note?: string; auditedBy?: string }) => void;
  clearChatTicketAudit: (ticketId: string) => void;
  getPartTickets: (month: string, techId?: string, type?: 'coleta' | 'envio') => PartTicket[];
  getMonthData: (techId: string, month: string) => TechnicianMonthData;
  getRanking: (month: string) => TechnicianRanking[];
  getWeeklyRanking: (month: string, week: number) => TechnicianRanking[];
  addFeedback: (fb: Omit<Feedback, 'id'>) => void;
  scheduleFeedback: (sf: Omit<ScheduledFeedback, 'id'>) => void;
  markFeedbackNotified: (id: string) => void;
  markFeedbackCompleted: (id: string) => void;
  getHistory: (techId: string) => MonthlyHistory[];
  clearWeekChat: (month: string, week: number) => void;
  clearWeekColeta: (month: string, week: number, pontIndex: number) => void;
  clearWeekEnvio: (month: string, week: number, pontIndex: number) => void;
  clearAllData: () => void;
  getUploadedFile: (month: string, week: number, type: string) => string | undefined;
  setUploadedFile: (month: string, week: number, type: string, filename: string) => void;
  clearUploadedFile: (month: string, week: number, type: string) => void;
  toggleRankingExclusion: (techId: string) => void;
  isExcludedFromRanking: (techId: string) => boolean;
  togglePartsRankingExclusion: (techId: string) => void;
  isExcludedFromPartsRanking: (techId: string) => boolean;
  getPartsRanking: (month: string) => Array<{
    id: string; name: string;
    coletaTickets: number; envioTickets: number; totalTickets: number;
    coletaPts: number; envioPts: number; totalPts: number;
    excluded: boolean;
  }>;
  addCareerMilestone: (milestone: Omit<CareerMilestone, 'id'>) => void;
  updateCareerMilestone: (id: string, data: Partial<CareerMilestone>) => void;
  removeCareerMilestone: (id: string) => void;
  getCareerMilestones: (techId: string) => CareerMilestone[];
  findTechByFirstName: (name: string) => string | undefined;
  addScoreAdjustment: (adj: Omit<ScoreAdjustment, 'id' | 'createdAt'>) => void;
  removeScoreAdjustment: (id: string) => void;
  getScoreAdjustments: (techId: string, month: string) => ScoreAdjustment[];
  // Pedidos de ponto extra
  submitExtraPointRequest: (req: Omit<ExtraPointRequest, 'id' | 'createdAt' | 'status' | 'serviceMonth'>) => void;
  approveExtraPointRequest: (id: string, reviewer: string, note?: string, points?: number) => void;
  rejectExtraPointRequest: (id: string, reviewer: string, note?: string) => void;
  removeExtraPointRequest: (id: string) => void;
  updateExtraPointRequest: (id: string, patch: Partial<Pick<ExtraPointRequest, 'points' | 'summary' | 'clientName' | 'clientPhone' | 'protocol' | 'serviceDate' | 'originDepartment' | 'originRequester' | 'reviewerNote' | 'status' | 'reviewedBy' | 'reviewedAt'>>) => void;
  getExtraPointRequests: (filters?: { techId?: string; status?: ExtraPointRequest['status']; month?: string }) => ExtraPointRequest[];
  pendingExtraPointRequestsCount: number;
  createPriorityTicket: (ticket: Omit<PriorityTicket, 'id' | 'status' | 'createdAt' | 'assignedAt' | 'createdBy'> & { createdBy?: string }) => Promise<void>;
  updatePriorityTicket: (id: string, patch: Partial<PriorityTicket>) => Promise<void>;
  removePriorityTicket: (id: string) => Promise<void>;
  skipPriorityRotationTurn: (techId?: string) => Promise<void>;
  getPriorityRotation: () => {
    order: Array<{ id: string; name: string }>;
    lastAssigned?: { id: string; name: string };
    nextTechnician?: { id: string; name: string };
    lastSkipped?: { id: string; name: string };
  };
  acknowledgePriorityTicket: (id: string) => Promise<void>;
  startPriorityTicket: (id: string) => Promise<void>;
  completePriorityTicket: (id: string, data: { protocol: string; technicianComment: string; serviceDate: string; status: Extract<PriorityTicketStatus, 'concluido' | 'sem_retorno' | 'resolvido' | 'finalizado'> }) => Promise<void>;
  getPriorityTickets: (filters?: { techId?: string; status?: PriorityTicketStatus | 'abertos' | 'concluidos' }) => PriorityTicket[];
  openPriorityTicketsCount: number;
  /** Quantidade de atendimentos transferidos aprovados no mês para o técnico. */
  getTransferredCount: (techId: string, month: string) => number;
  // Encerramento de mês (aplica bônus mensal de chats resolvidos)
  isMonthClosed: (month: string) => boolean;
  closeMonth: (month: string) => void;
  reopenMonth: (month: string) => void;
}

declare global {
  var __ppstDataContext__: React.Context<DataContextType | null> | undefined;
}

const DataContext = globalThis.__ppstDataContext__ ?? createContext<DataContextType | null>(null);

if (import.meta.env.DEV) {
  globalThis.__ppstDataContext__ = DataContext;
}

DataContext.displayName = 'PPSTDataContext';

function generateId() {
  return Math.random().toString(36).substring(2, 10);
}

function currentMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatLastUpdated(): string {
  return new Date().toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isPriorityTicketOpen(status: PriorityTicketStatus): boolean {
  return !['concluido', 'resolvido', 'finalizado', 'cancelado'].includes(status);
}

function getActivePriorityTechs(st: Pick<DataState, 'profiles'>): Array<{ id: string; name: string }> {
  return Object.entries(st.profiles)
    .filter(([_, p]) => p.status === 'ativo')
    .map(([id, p]) => ({ id, name: p.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function normalizePriorityRotation(rotation: PriorityRotationState | undefined, techs: Array<{ id: string; name: string }>): PriorityRotationState {
  const activeIds = techs.map(t => t.id);
  const seen = new Set<string>();
  const order = [
    ...((rotation?.order || []).filter(id => activeIds.includes(id))),
    ...activeIds,
  ].filter(id => {
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });

  return {
    order,
    lastAssignedId: rotation?.lastAssignedId && activeIds.includes(rotation.lastAssignedId) ? rotation.lastAssignedId : rotation?.lastAssignedId,
    lastAssignedAt: rotation?.lastAssignedAt,
    lastSkippedId: rotation?.lastSkippedId && activeIds.includes(rotation.lastSkippedId) ? rotation.lastSkippedId : undefined,
    lastSkippedAt: rotation?.lastSkippedAt,
  };
}

function advancePriorityRotation(rotation: PriorityRotationState | undefined, techs: Array<{ id: string; name: string }>, assignedId: string, now: string): PriorityRotationState {
  const normalized = normalizePriorityRotation(rotation, techs);
  const order = normalized.order.filter(id => id !== assignedId);
  if (techs.some(t => t.id === assignedId)) order.push(assignedId);
  return {
    ...normalized,
    order,
    lastAssignedId: assignedId,
    lastAssignedAt: now,
  };
}

function skipPriorityRotation(rotation: PriorityRotationState | undefined, techs: Array<{ id: string; name: string }>, techId: string | undefined, now: string): PriorityRotationState {
  const normalized = normalizePriorityRotation(rotation, techs);
  const targetId = techId || normalized.order[0];
  if (!targetId) return normalized;
  const order = normalized.order.filter(id => id !== targetId);
  if (techs.some(t => t.id === targetId)) order.push(targetId);
  return {
    ...normalized,
    order,
    lastSkippedId: targetId,
    lastSkippedAt: now,
  };
}

const initialState: DataState = {
  selectedMonth: currentMonthKey(),
  profiles: {},
  weekData: {},
  feedbacks: [],
  scheduledFeedbacks: [],
  monthlyHistory: {},
  excludedFromRanking: [],
  excludedFromPartsRanking: [],
  careerMilestones: [],
  uploadedFiles: {},
  scoreAdjustments: [],
  chatTickets: [],
  partTickets: [],
  extraPointRequests: [],
  priorityTickets: [],
  priorityRotation: { order: [] },
  closedMonths: [],
  lastUpdated: '',
};

/** Aplica fixMojibake nos campos de texto de PartTicket (migração para dados antigos). */
function normalizePartTicket(t: PartTicket): PartTicket {
  return {
    ...t,
    technicianName: fixMojibake(t.technicianName),
    status: fixMojibake(t.status),
    reason: fixMojibakeOptional(t.reason),
    partType: fixMojibakeOptional(t.partType),
    warrantyStatus: fixMojibakeOptional(t.warrantyStatus),
    client: fixMojibakeOptional(t.client),
  };
}

// === Normalização de nomes para casamento tolerante a acentos/mojibake ===
const TRANSLIT_MAP: Record<string, string> = {
  'à':'a','á':'a','â':'a','ã':'a','ä':'a','å':'a',
  'ç':'c','è':'e','é':'e','ê':'e','ë':'e',
  'ì':'i','í':'i','î':'i','ï':'i','ñ':'n',
  'ò':'o','ó':'o','ô':'o','õ':'o','ö':'o',
  'ù':'u','ú':'u','û':'u','ü':'u','ý':'y','ÿ':'y',
};
/** Reduz nome a apenas [a-z] após translit; remove diacríticos/símbolos soltos. */
function canonicalNameKey(s: string): string {
  if (!s) return '';
  const fixed = fixMojibake(s).toLowerCase();
  // Aplica NFD + remove combining marks, depois translit por char, depois mantém só a-z
  const nfd = fixed.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let out = '';
  for (const c of nfd) {
    if (/[a-z]/.test(c)) out += c;
    else if (TRANSLIT_MAP[c]) out += TRANSLIT_MAP[c];
  }
  return out;
}
function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) dp[j] = j;
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : Math.min(prev, dp[j], dp[j - 1]) + 1;
      prev = tmp;
    }
  }
  return dp[b.length];
}
/** True se os dois nomes (primeiro nome) são "o mesmo" tolerando acento/mojibake. */
function firstNamesMatch(a: string, b: string): boolean {
  const firstA = (a || '').trim().split(/[\s._-]+/)[0] || '';
  const firstB = (b || '').trim().split(/[\s._-]+/)[0] || '';
  const ka = canonicalNameKey(firstA);
  const kb = canonicalNameKey(firstB);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  if (ka.length < 6 || kb.length < 6) return false;
  // Substring (cobre "ant" ⊂ "antonio")
  // Levenshtein tolerante para mojibake remanescente (até 15% do menor, mínimo 1)
  const minLen = Math.min(ka.length, kb.length);
  const tol = Math.max(1, Math.floor(minLen * 0.2));
  return levenshtein(ka, kb) <= tol;
}

// (Migração de realinhamento 2026-05 → 2026-04 removida a pedido do usuário.)
function runRealignMonthsMigration(s: DataState): DataState { return s; }

/**
 * Migração: mescla perfis duplicados que diferem apenas por mojibake/acentos
 * (ex.: "Antônio Junior" + "Antã´nio Junior" → um único técnico).
 * Mantém o perfil "canônico" (mais dados de chat ou nome mais limpo) e move
 * weekData / tickets / extras / feedbacks / ajustes do duplicado para ele.
 */
function mergeDuplicateProfilesMigration(s: DataState): DataState {
  const profileIds = Object.keys(s.profiles);
  if (profileIds.length < 2) return s;

  // Agrupa por canonical do primeiro nome
  const groups: Record<string, string[]> = {};
  for (const id of profileIds) {
    const p = s.profiles[id];
    if (!p) continue;
    const key = canonicalNameKey((p.name || '').split(/\s+/)[0] || '');
    if (!key) continue;
    (groups[key] = groups[key] || []).push(id);
  }

  // Confere também os grupos "vizinhos" via firstNamesMatch para juntar canonicals próximos
  const merged: string[][] = [];
  const used = new Set<string>();
  const keys = Object.keys(groups);
  for (let i = 0; i < keys.length; i++) {
    if (used.has(keys[i])) continue;
    const cluster = [...groups[keys[i]]];
    used.add(keys[i]);
    const nameI = s.profiles[groups[keys[i]][0]]?.name || '';
    for (let j = i + 1; j < keys.length; j++) {
      if (used.has(keys[j])) continue;
      const nameJ = s.profiles[groups[keys[j]][0]]?.name || '';
      if (firstNamesMatch(nameI, nameJ)) {
        cluster.push(...groups[keys[j]]);
        used.add(keys[j]);
      }
    }
    if (cluster.length > 1) merged.push(cluster);
  }

  if (merged.length === 0) return s;

  let next = { ...s, profiles: { ...s.profiles }, weekData: { ...s.weekData } };

  const scoreProfile = (id: string): number => {
    // Score maior = mais "canônico"
    const p = next.profiles[id];
    if (!p) return -Infinity;
    // Penaliza nomes com chars suspeitos de mojibake (´ solto, sequências raras)
    const badChars = ((p.name || '').match(/[´`^¨~]/g) || []).length;
    const wd = next.weekData[id] || {};
    let chatSum = 0;
    let partsSum = 0;
    Object.values(wd).forEach(weeks => weeks.forEach(w => {
      chatSum += w.chat.totalChamados || 0;
      partsSum += w.parts.partsTotal || 0;
    }));
    return chatSum * 10 + partsSum - badChars * 1000;
  };

  for (const cluster of merged) {
    const ordered = [...cluster].sort((a, b) => scoreProfile(b) - scoreProfile(a));
    const keepId = ordered[0];
    const dups = ordered.slice(1);
    if (!keepId) continue;

    for (const dupId of dups) {
      // 1) Mescla weekData
      const dupWd = next.weekData[dupId] || {};
      const keepWd = next.weekData[keepId] || {};
      const newWdForKeep: Record<string, TechnicianWeekData[]> = { ...keepWd };
      Object.entries(dupWd).forEach(([month, weeks]) => {
        const base = newWdForKeep[month] ? [...newWdForKeep[month]] : [];
        weeks.forEach(dupW => {
          const idx = base.findIndex(w => w.week === dupW.week);
          if (idx < 0) {
            base.push(dupW);
          } else {
            const cur = base[idx];
            // soma chat + parts; concatena extras
            const mergedChat: TechnicianChatData = {
              totalChamados: (cur.chat.totalChamados || 0) + (dupW.chat.totalChamados || 0),
              resolvidos: (cur.chat.resolvidos || 0) + (dupW.chat.resolvidos || 0),
              naoResolvidos: (cur.chat.naoResolvidos || 0) + (dupW.chat.naoResolvidos || 0),
              semRetorno: (cur.chat.semRetorno || 0) + (dupW.chat.semRetorno || 0),
              agendados: (cur.chat.agendados || 0) + (dupW.chat.agendados || 0),
              nps: cur.chat.nps || dupW.chat.nps || 0,
              notaCliente: cur.chat.notaCliente || dupW.chat.notaCliente || 0,
              tempoMedio: cur.chat.tempoMedio || dupW.chat.tempoMedio || '00:00',
              closureReasons: { ...(cur.chat.closureReasons || {}) },
            };
            Object.entries(dupW.chat.closureReasons || {}).forEach(([k, v]) => {
              mergedChat.closureReasons![k] = (mergedChat.closureReasons![k] || 0) + (v as number);
            });
            const mergedParts: TechnicianPartsData = {
              coletaPont1: (cur.parts.coletaPont1 || 0) + (dupW.parts.coletaPont1 || 0),
              coletaPont2: (cur.parts.coletaPont2 || 0) + (dupW.parts.coletaPont2 || 0),
              coletaPont3: (cur.parts.coletaPont3 || 0) + (dupW.parts.coletaPont3 || 0),
              coletaPont4: (cur.parts.coletaPont4 || 0) + (dupW.parts.coletaPont4 || 0),
              envioPont1: (cur.parts.envioPont1 || 0) + (dupW.parts.envioPont1 || 0),
              envioPont2: (cur.parts.envioPont2 || 0) + (dupW.parts.envioPont2 || 0),
              envioPont3: (cur.parts.envioPont3 || 0) + (dupW.parts.envioPont3 || 0),
              coletaTotal: 0, envioTotal: 0, partsTotal: 0,
            };
            mergedParts.coletaTotal = mergedParts.coletaPont1 + mergedParts.coletaPont2 + mergedParts.coletaPont3 + mergedParts.coletaPont4;
            mergedParts.envioTotal = mergedParts.envioPont1 + mergedParts.envioPont2 + mergedParts.envioPont3;
            mergedParts.partsTotal = mergedParts.coletaTotal + mergedParts.envioTotal;
            const mergedExtras = [...(cur.extras || []), ...(dupW.extras || [])];
            base[idx] = {
              week: cur.week,
              chat: mergedChat,
              parts: mergedParts,
              extras: mergedExtras,
              extrasTotal: mergedExtras.reduce((a, e) => a + (e.points || 0), 0),
            };
          }
        });
        newWdForKeep[month] = base;
      });
      next.weekData = { ...next.weekData, [keepId]: newWdForKeep };
      // remove weekData do duplicado
      const { [dupId]: _omit, ...restWd } = next.weekData;
      next.weekData = restWd;

      // 2) Rebind nas outras coleções
      next.chatTickets = (next.chatTickets || []).map(t => t.technicianId === dupId ? { ...t, technicianId: keepId, technicianName: next.profiles[keepId]?.name || t.technicianName } : t);
      next.partTickets = (next.partTickets || []).map(t => t.technicianId === dupId ? { ...t, technicianId: keepId, technicianName: next.profiles[keepId]?.name || t.technicianName } : t);
      next.feedbacks = (next.feedbacks || []).map(f => f.technicianId === dupId ? { ...f, technicianId: keepId } : f);
      next.scheduledFeedbacks = (next.scheduledFeedbacks || []).map(f => f.technicianId === dupId ? { ...f, technicianId: keepId } : f);
      next.scoreAdjustments = (next.scoreAdjustments || []).map(a => a.technicianId === dupId ? { ...a, technicianId: keepId } : a);
      next.careerMilestones = (next.careerMilestones || []).map(m => m.technicianId === dupId ? { ...m, technicianId: keepId } : m);
      next.extraPointRequests = (next.extraPointRequests || []).map(r => r.technicianId === dupId ? { ...r, technicianId: keepId } : r);
      next.excludedFromRanking = (next.excludedFromRanking || []).map(x => x === dupId ? keepId : x).filter((v, i, arr) => arr.indexOf(v) === i);
      next.excludedFromPartsRanking = (next.excludedFromPartsRanking || []).map(x => x === dupId ? keepId : x).filter((v, i, arr) => arr.indexOf(v) === i);

      // 3) Remove perfil duplicado
      const { [dupId]: _p, ...restProfiles } = next.profiles;
      next.profiles = restProfiles;
    }
  }

  return next;
}

function loadState(): DataState {
  try {
    const saved = localStorage.getItem('ppst_data');
    if (saved) {
      const parsed = JSON.parse(saved);
      const partTickets: PartTicket[] = (parsed.partTickets || []).map(normalizePartTicket);
      const loaded = runRealignMonthsMigration({
        ...initialState,
        ...parsed,
        excludedFromRanking: parsed.excludedFromRanking || [],
        excludedFromPartsRanking: parsed.excludedFromPartsRanking || [],
        careerMilestones: parsed.careerMilestones || [],
        uploadedFiles: parsed.uploadedFiles || {},
        scoreAdjustments: parsed.scoreAdjustments || [],
        chatTickets: parsed.chatTickets || [],
        partTickets,
        extraPointRequests: parsed.extraPointRequests || [],
        priorityTickets: parsed.priorityTickets || [],
        priorityRotation: parsed.priorityRotation || { order: [] },
        closedMonths: parsed.closedMonths || [],
      });
      return mergeDuplicateProfilesMigration(loaded);
    }
  } catch {}
  return initialState;
}

function normalizeIncomingState(remote: any): DataState {
  const partTickets: PartTicket[] = (remote.partTickets || []).map(normalizePartTicket);
  const merged: DataState = {
    ...initialState,
    ...remote,
    excludedFromRanking: remote.excludedFromRanking || [],
    excludedFromPartsRanking: remote.excludedFromPartsRanking || [],
    careerMilestones: remote.careerMilestones || [],
    uploadedFiles: remote.uploadedFiles || {},
    scoreAdjustments: remote.scoreAdjustments || [],
    chatTickets: remote.chatTickets || [],
    partTickets,
    extraPointRequests: remote.extraPointRequests || [],
    priorityTickets: remote.priorityTickets || [],
    priorityRotation: remote.priorityRotation || { order: [] },
    closedMonths: remote.closedMonths || [],
  };

  try {
    const me = JSON.parse(localStorage.getItem('cd_user') || 'null');
    if (me?.id && me?.avatar && merged.profiles[me.id]) {
      merged.profiles = { ...merged.profiles, [me.id]: { ...merged.profiles[me.id], avatar: me.avatar } };
    }
  } catch {}

  return mergeDuplicateProfilesMigration(runRealignMonthsMigration(merged));
}

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<DataState>(loadState);
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey());
  const hasLoadedRemote = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedJson = useRef<string>('');
  const lastWarnRef = useRef<number>(0);

  // Carrega snapshot do servidor sempre que o token muda (login) ou no mount
  useEffect(() => {
    if (isLocal) { hasLoadedRemote.current = true; return; }

    const loadRemote = () => {
      const token = localStorage.getItem('cd_token');
      if (!token) {
        // Sem token: garante que não vamos sobrescrever o servidor com lixo
        hasLoadedRemote.current = false;
        return;
      }
      hasLoadedRemote.current = false;
      api.getState()
        .then(({ state: remote }) => {
          if (remote && typeof remote === 'object') {
            const migrated = normalizeIncomingState(remote);
            // Mescla avatar do usuário logado no profile correspondente (se existir),
            // garantindo que a foto apareça no Ranking mesmo logo após o login.
            // Migração única: realinha dados ao mês correto a partir das datas reais
            setState(migrated);
            localStorage.setItem('ppst_data', JSON.stringify(migrated));
            lastSavedJson.current = JSON.stringify(migrated);
            // Persiste no servidor se a migração mudou algo (admin/gerente/rh)
            try {
              const u = JSON.parse(localStorage.getItem('cd_user') || 'null');
              if (u && u.role !== 'tecnico' && JSON.stringify(remote) !== JSON.stringify(migrated)) {
                api.saveState(migrated).catch(() => {});
              }
            } catch {}
          } else {
            // Banco vazio: começa com estado inicial limpo (sem reaproveitar lixo do localStorage)
            setState(initialState);
            lastSavedJson.current = JSON.stringify(initialState);
          }
        })
        .catch(err => {
          console.warn('[DataContext] Falha ao carregar snapshot remoto:', err?.message || err);
        })
        .finally(() => { hasLoadedRemote.current = true; });
    };

    // Carga inicial
    loadRemote();

    // Reage a login/logout disparados pelo AuthContext
    const onAuthChange = () => loadRemote();
    const onLogout = () => {
      hasLoadedRemote.current = false;
      lastSavedJson.current = '';
      localStorage.removeItem('ppst_data');
      setState(initialState);
    };
    window.addEventListener('cd:auth-changed', onAuthChange);
    window.addEventListener('cd:logout', onLogout);
    const onAvatarUpdated = (e: Event) => {
      const detail = (e as CustomEvent).detail as { userId: string; avatar: string } | undefined;
      if (!detail?.userId) return;
      setState(prev => {
        if (!prev.profiles[detail.userId]) return prev;
        const nextProfiles = { ...prev.profiles, [detail.userId]: { ...prev.profiles[detail.userId], avatar: detail.avatar } };
        const next = { ...prev, profiles: nextProfiles };
        try { localStorage.setItem('ppst_data', JSON.stringify(next)); } catch {}
        return next;
      });
    };
    window.addEventListener('cd:avatar-updated', onAvatarUpdated as EventListener);
    return () => {
      window.removeEventListener('cd:auth-changed', onAuthChange);
      window.removeEventListener('cd:logout', onLogout);
      window.removeEventListener('cd:avatar-updated', onAvatarUpdated as EventListener);
    };
  }, []);

  useEffect(() => {
    if (isLocal) return;

    let cancelled = false;
    const refreshTechnicianState = () => {
      const token = localStorage.getItem('cd_token');
      if (!token) return;

      try {
        const u = JSON.parse(localStorage.getItem('cd_user') || 'null');
        if (u?.role !== 'tecnico') return;
      } catch {
        return;
      }

      api.getState()
        .then(({ state: remote }) => {
          if (cancelled || !remote || typeof remote !== 'object') return;
          const migrated = normalizeIncomingState(remote);
          setState(migrated);
          localStorage.setItem('ppst_data', JSON.stringify(migrated));
          lastSavedJson.current = JSON.stringify(migrated);
          hasLoadedRemote.current = true;
        })
        .catch(err => {
          console.warn('[DataContext] Falha ao sincronizar chamados prioritarios:', err?.message || err);
        });
    };

    const timer = window.setInterval(refreshTechnicianState, 20_000);
    window.addEventListener('cd:auth-changed', refreshTechnicianState);
    refreshTechnicianState();

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('cd:auth-changed', refreshTechnicianState);
    };
  }, []);

  // Salva no servidor com debounce de 1s sempre que o estado mudar.
  // Técnicos NÃO podem gravar o snapshot global (state.php exige admin/gerente/rh) —
  // eles persistem dados via endpoints dedicados (extra_point_request.php, avatar.php, etc.).
  useEffect(() => {
    if (isLocal || !hasLoadedRemote.current) return;
    const token = localStorage.getItem('cd_token');
    if (!token) return;
    try {
      const u = JSON.parse(localStorage.getItem('cd_user') || 'null');
      if (u && u.role === 'tecnico') return;
    } catch {}
    const json = JSON.stringify(state);
    if (json === lastSavedJson.current) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      api.saveState(state)
        .then(() => { lastSavedJson.current = json; })
        .catch(err => {
          // só avisa no máximo 1x/min para não floodar
          const now = Date.now();
          if (now - lastWarnRef.current > 60_000) {
            lastWarnRef.current = now;
            const msg = String(err?.message || '');
            if (!msg.includes('Sem permissão')) {
              toast({
                title: 'Não foi possível salvar no servidor',
                description: msg || 'Os dados continuam salvos localmente.',
                variant: 'destructive',
              });
            }
          }
        });
    }, 1000);
    return () => { if (saveTimer.current) clearTimeout(saveTimer.current); };
  }, [state]);

  // Sincroniza perfis de técnicos com a tabela `users` (cria/atualiza usuários reais
  // para que os técnicos consigam logar pelo PHP). Roda com debounce de 1.5s e só
  // envia o que mudou desde o último envio.
  const lastTechHashRef = useRef<string>('');
  useEffect(() => {
    if (isLocal || !hasLoadedRemote.current) return;
    const token = localStorage.getItem('cd_token');
    if (!token) return;
    try {
      const u = JSON.parse(localStorage.getItem('cd_user') || 'null');
      if (u && u.role === 'tecnico') return;
    } catch {}
    const list = Object.values(state.profiles);
    if (list.length === 0) return;
    const hash = JSON.stringify(list.map(p => [p.id, p.name, p.email, p.password, p.status, p.cargo, p.level, p.careerTrack]));
    if (hash === lastTechHashRef.current) return;
    const timer = setTimeout(() => {
      api.upsertTechnicians(list.map(p => ({
        id: p.id,
        name: p.name,
        email: p.email || undefined,
        password: p.password || undefined,
        cargo: p.cargo,
        level: p.level,
        careerTrack: p.careerTrack,
        status: p.status,
        avatar: p.avatar,
      })))
        .then(() => { lastTechHashRef.current = hash; })
        .catch(err => console.warn('[DataContext] upsertTechnicians falhou:', err?.message || err));
    }, 1500);
    return () => clearTimeout(timer);
  }, [state.profiles]);

  const save = useCallback((newStateOrUpdater: DataState | ((prev: DataState) => DataState)) => {
    setState(prev => {
      const newState = typeof newStateOrUpdater === 'function' ? newStateOrUpdater(prev) : newStateOrUpdater;
      localStorage.setItem('ppst_data', JSON.stringify(newState));
      return newState;
    });
  }, []);

  const saveStateNow = useCallback((nextState: DataState) => {
    if (isLocal || !hasLoadedRemote.current || !localStorage.getItem('cd_token')) return Promise.resolve();
    const json = JSON.stringify(nextState);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    return api.saveState(nextState)
      .then(() => { lastSavedJson.current = json; })
      .catch(err => {
        const msg = String(err?.message || '');
        if (!msg.includes('Sem permissão')) {
          toast({
            title: 'Não foi possível salvar no servidor',
            description: msg || 'Os dados continuam salvos localmente.',
            variant: 'destructive',
          });
        }
        throw err;
      });
  }, []);

  const mergeExtraPointRequest = useCallback((requestData: ExtraPointRequest) => {
    save((prev) => {
      const existing = prev.extraPointRequests.some(r => r.id === requestData.id);
      return {
        ...prev,
        extraPointRequests: existing
          ? prev.extraPointRequests.map(r => r.id === requestData.id ? requestData : r)
          : [requestData, ...prev.extraPointRequests],
      };
    });
  }, [save]);

  const ensureTech = useCallback((st: DataState, techId: string, month: string): DataState => {
    const newState = { ...st };
    if (!newState.weekData[techId]) newState.weekData = { ...newState.weekData, [techId]: {} };
    if (!newState.weekData[techId][month]) {
      newState.weekData = {
        ...newState.weekData,
        [techId]: { ...newState.weekData[techId], [month]: [1, 2, 3, 4, 5].map(w => emptyWeek(w)) }
      };
    }
    return newState;
  }, []);

  const getTechnicianNames = useCallback(() => {
    return Object.entries(state.profiles)
      .filter(([_, p]) => p.status === 'ativo')
      .map(([id, p]) => ({ id, name: p.name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [state.profiles]);

  const getProfile = useCallback((id: string) => state.profiles[id], [state.profiles]);

  const updateProfile = useCallback((id: string, profile: Partial<TechnicianProfile>) => {
    save({
      ...state,
      profiles: { ...state.profiles, [id]: { ...state.profiles[id], ...profile } }
    });
  }, [state, save]);

  const formatTechName = (fullName: string) => {
    const parts = fullName.trim().split(/[\s._-]+/).filter(Boolean);
    return parts.map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ');
  };

  const findTechByName = (profiles: Record<string, TechnicianProfile>, techName: string): string | undefined => {
    const cleaned = fixMojibake(techName);
    const formatted = formatTechName(cleaned);
    const cleanedParts = formatted.split(/[\s._-]+/).filter(Boolean);
    const cleanedFirst = canonicalNameKey(cleanedParts[0] || '');
    const cleanedLast = canonicalNameKey(cleanedParts[cleanedParts.length - 1] || '');

    // 1) Match exato pelo nome completo formatado.
    const exact = Object.entries(profiles).find(([_, p]) =>
      formatTechName(p.name) === formatted
    )?.[0];
    if (exact) return exact;

    // 2) Match tolerante somente quando primeiro e último nome batem.
    return Object.entries(profiles).find(([_, p]) => {
      const profileParts = formatTechName(p.name).split(/[\s._-]+/).filter(Boolean);
      const profileFirst = canonicalNameKey(profileParts[0] || '');
      const profileLast = canonicalNameKey(profileParts[profileParts.length - 1] || '');

      if (!cleanedFirst || !profileFirst) return false;
      if (cleanedParts.length > 1 && profileParts.length > 1) {
        return firstNamesMatch(p.name, cleaned) && cleanedLast === profileLast;
      }

      return cleanedFirst === profileFirst;
    })?.[0];
  };

  const findTechByFirstName = useCallback((name: string): string | undefined => {
    return findTechByName(state.profiles, name);
  }, [state.profiles]);

  const addTechnician = useCallback((name: string): string => {
    const existing = findTechByName(state.profiles, name);
    if (existing) return existing;
    const id = generateId();
    save({ ...state, profiles: { ...state.profiles, [id]: makeDefaultProfile(id, name) } });
    return id;
  }, [state, save]);

  const createTechnicianManual = useCallback((data: Omit<TechnicianProfile, 'id'>): string => {
    const id = generateId();
    const profile: TechnicianProfile = { ...data, id };
    save({ ...state, profiles: { ...state.profiles, [id]: profile } });
    return id;
  }, [state, save]);

  const removeTechnician = useCallback((id: string) => {
    const { [id]: _, ...restProfiles } = state.profiles;
    const { [id]: __, ...restWeekData } = state.weekData;
    save({
      ...state,
      profiles: restProfiles,
      weekData: restWeekData,
      feedbacks: state.feedbacks.filter(f => f.technicianId !== id),
      scheduledFeedbacks: state.scheduledFeedbacks.filter(sf => sf.technicianId !== id),
      excludedFromRanking: state.excludedFromRanking.filter(eid => eid !== id),
      careerMilestones: state.careerMilestones.filter(cm => cm.technicianId !== id),
      scoreAdjustments: state.scoreAdjustments.filter(sa => sa.technicianId !== id),
    });
    if (!isLocal) {
      api.deleteTechnicianUser(id).catch(err => {
        console.warn('[DataContext] deleteTechnicianUser falhou:', err?.message || err);
      });
    }
  }, [state, save]);

  const composeWeek = useCallback((techId: string, month: string, week: number): TechnicianWeekData => {
    const baseWeeks = state.weekData[techId]?.[month];
    const rawBase = baseWeeks?.find(w => w.week === week) || emptyWeek(week);
    const base = applyChatTicketAuditsToWeek(state, techId, month, week, rawBase);
    // Pedidos aprovados pontuam na semana em que foram aprovados.
    const approvedExtras = state.extraPointRequests
      .filter(r => r.technicianId === techId && r.status === 'aprovado' && getExtraPointScoringMonth(r) === month)
      .filter(r => {
        const w = weekFromDateKey(getExtraPointScoringDate(r));
        return w === week;
      })
      .map(r => ({
        id: `req:${r.id}`,
        description: r.kind === 'atendimento_transferido'
          ? `[Atendimento transferido] Protocolo ${r.protocol}${r.clientName ? ` — ${r.clientName}` : ''}`
          : `[Aprovado] ${r.summary || r.protocol || r.clientName || 'Pedido extra'}`,
        points: r.kind === 'atendimento_transferido' ? 1 : r.points,
        createdAt: r.reviewedAt || r.createdAt,
      }));
    const merged = approvedExtras.length === 0
      ? base
      : { ...base, extras: [...base.extras, ...approvedExtras], extrasTotal: base.extrasTotal + approvedExtras.reduce((s, e) => s + e.points, 0) };
    const targetBonusWeek = getMonthlyResolvedBonusWeek(state, month);
    const monthClosed = (state.closedMonths || []).includes(month) || isMonthAutoClosedByTime(month);
    const monthlyBonus = week === targetBonusWeek ? buildMonthlyChatBonus(state, techId, month, monthClosed) : null;
    const withMonthlyBonus = monthlyBonus
      ? { ...merged, extras: [...merged.extras.filter(e => !e.id.startsWith(`bonus-month-chat:${month}`)), monthlyBonus] }
      : merged;
    const withInitialNps = (
      (withMonthlyBonus.chat.totalChamados || 0) > 0
      && (withMonthlyBonus.chat.notaCliente || 0) <= 0
    )
      ? {
          ...withMonthlyBonus,
          chat: {
            ...withMonthlyBonus.chat,
            notaCliente: 5,
            nps: 100,
          },
        }
      : withMonthlyBonus;
    return withWeeklyBonuses({
      ...withInitialNps,
      extrasTotal: withInitialNps.extras.reduce((s, e) => s + e.points, 0),
    });
  }, [state]);

  const getWeekData = useCallback((techId: string, month: string, week: number): TechnicianWeekData => {
    return composeWeek(techId, month, week);
  }, [composeWeek]);

  /** Mês está encerrado? (manual via botão admin, OU automaticamente no último dia útil às 20h Brasília). */
  const isMonthClosed = useCallback((month: string): boolean => {
    if ((state.closedMonths || []).includes(month)) return true;
    return isMonthAutoClosedByTime(month);
  }, [state.closedMonths]);

  const closeMonth = useCallback((month: string) => {
    if (!/^\d{4}-\d{2}$/.test(month)) return;
    if ((state.closedMonths || []).includes(month)) return;
    save({ ...state, closedMonths: [...(state.closedMonths || []), month] });
  }, [state, save]);

  const reopenMonth = useCallback((month: string) => {
    if (!(state.closedMonths || []).includes(month)) return;
    save({ ...state, closedMonths: (state.closedMonths || []).filter(m => m !== month) });
  }, [state, save]);

  /** Bônus mensal por chats resolvidos (1º=300, 2º=200, 3º=100, 4º até penúltimo=25, último=0). Só conta se o mês está encerrado. */
  const getMonthlyChatBonus = useCallback((techId: string, month: string): TechnicianExtraData | null => {
    return buildMonthlyChatBonus(state, techId, month, isMonthClosed(month));
  }, [isMonthClosed, state]);



  const updateWeek = useCallback((techId: string, month: string, week: number, updater: (w: TechnicianWeekData) => TechnicianWeekData) => {
    let newState = ensureTech(state, techId, month);
    const weeks = [...newState.weekData[techId][month]];
    const idx = weeks.findIndex(w => w.week === week);
    if (idx >= 0) weeks[idx] = updater(weeks[idx]);
    newState = {
      ...newState,
      weekData: { ...newState.weekData, [techId]: { ...newState.weekData[techId], [month]: weeks } }
    };
    save(newState);
  }, [state, save, ensureTech]);

  const updateChatData = useCallback((techId: string, month: string, week: number, data: TechnicianChatData) => {
    updateWeek(techId, month, week, w => ({ ...w, chat: data }));
  }, [updateWeek]);

  const updatePartsColeta = useCallback((techId: string, month: string, week: number, pontIndex: number, value: number) => {
    updateWeek(techId, month, week, w => {
      const parts = { ...w.parts };
      if (pontIndex === 1) parts.coletaPont1 = value;
      else if (pontIndex === 2) parts.coletaPont2 = value;
      else if (pontIndex === 3) parts.coletaPont3 = value;
      else if (pontIndex === 4) parts.coletaPont4 = value;
      parts.coletaTotal = parts.coletaPont1 + parts.coletaPont2 + parts.coletaPont3 + parts.coletaPont4;
      parts.partsTotal = parts.coletaTotal + parts.envioTotal;
      return { ...w, parts };
    });
  }, [updateWeek]);

  const updatePartsEnvio = useCallback((techId: string, month: string, week: number, pontIndex: number, value: number) => {
    updateWeek(techId, month, week, w => {
      const parts = { ...w.parts };
      if (pontIndex === 1) parts.envioPont1 = value;
      else if (pontIndex === 2) parts.envioPont2 = value;
      else if (pontIndex === 3) parts.envioPont3 = value;
      parts.envioTotal = parts.envioPont1 + parts.envioPont2 + parts.envioPont3;
      parts.partsTotal = parts.coletaTotal + parts.envioTotal;
      return { ...w, parts };
    });
  }, [updateWeek]);

  const addExtra = useCallback((techId: string, month: string, week: number, desc: string, pts: number) => {
    updateWeek(techId, month, week, w => {
      const extras: TechnicianExtraData[] = [...w.extras, { id: generateId(), description: desc, points: pts, createdAt: new Date().toISOString() }];
      return { ...w, extras, extrasTotal: extras.reduce((s, e) => s + e.points, 0) };
    });
  }, [updateWeek]);

  const removeExtra = useCallback((techId: string, month: string, week: number, extraId: string) => {
    updateWeek(techId, month, week, w => {
      const extras = w.extras.filter(e => e.id !== extraId);
      return { ...w, extras, extrasTotal: extras.reduce((s, e) => s + e.points, 0) };
    });
  }, [updateWeek]);

  const importChatForWeek = useCallback((month: string, week: number, data: Record<string, TechnicianChatData>, tickets?: ChatTicket[]) => {
    save((prev) => {
      let newState = { ...prev };
      Object.entries(data).forEach(([techName, chatData]) => {
        let techId = findTechByName(newState.profiles, techName);
        if (!techId) {
          techId = generateId();
          newState.profiles = { ...newState.profiles, [techId]: makeDefaultProfile(techId, techName) };
        }
        newState = ensureTech(newState, techId, month);
        const weeks = [...newState.weekData[techId][month]];
        const idx = weeks.findIndex(w => w.week === week);
        if (idx >= 0) {
          weeks[idx] = { ...weeks[idx], chat: chatData };
          newState.weekData = { ...newState.weekData, [techId]: { ...newState.weekData[techId], [month]: weeks } };
        }
      });
      // Replace tickets for this month/week
      if (tickets && tickets.length > 0) {
        const auditByProtocol = new Map(
          (newState.chatTickets || [])
            .filter(t => !!t.auditStatus && !!getRealProtocolKey(t.protocol))
            .map(t => [getRealProtocolKey(t.protocol)!, getTicketAuditPayload(t)])
        );
        // Resolve technicianId for each ticket from the (possibly newly-created) profiles
        const resolvedTickets: ChatTicket[] = tickets.map(t => {
          const techId = findTechByName(newState.profiles, t.technicianName) || t.technicianId;
          const protocolKey = getRealProtocolKey(t.protocol);
          const audit = protocolKey
            ? auditByProtocol.get(protocolKey)
            : undefined;
          return { ...t, technicianId: techId, ...audit };
        });
        const remaining = newState.chatTickets.filter(t => !(t.month === month && t.week === week));
        newState.chatTickets = [...remaining, ...resolvedTickets];
      } else if (tickets) {
        // empty array passed → just remove this week
        newState.chatTickets = newState.chatTickets.filter(t => !(t.month === month && t.week === week));
      }
      newState.lastUpdated = formatLastUpdated();
      return newState;
    });
  }, [save, ensureTech]);

  const importColetaForWeek = useCallback((month: string, week: number, pontIndex: number, data: Record<string, number>, tickets?: PartTicket[]) => {
    save((prev) => {
      let newState = { ...prev };
      Object.entries(data).forEach(([techName, value]) => {
        let techId = findTechByName(newState.profiles, techName);
        if (!techId) {
          techId = generateId();
          newState.profiles = { ...newState.profiles, [techId]: makeDefaultProfile(techId, techName) };
        }
        newState = ensureTech(newState, techId, month);
        const weeks = [...newState.weekData[techId][month]];
        const idx = weeks.findIndex(w => w.week === week);
        if (idx >= 0) {
          const parts = { ...weeks[idx].parts };
          if (pontIndex === 1) parts.coletaPont1 = value;
          else if (pontIndex === 2) parts.coletaPont2 = value;
          else if (pontIndex === 3) parts.coletaPont3 = value;
          else if (pontIndex === 4) parts.coletaPont4 = value;
          parts.coletaTotal = parts.coletaPont1 + parts.coletaPont2 + parts.coletaPont3 + parts.coletaPont4;
          parts.partsTotal = parts.coletaTotal + parts.envioTotal;
          weeks[idx] = { ...weeks[idx], parts };
          newState.weekData = { ...newState.weekData, [techId]: { ...newState.weekData[techId], [month]: weeks } };
        }
      });
      // Replace coleta tickets for this month/week (only on Pont1 import to avoid duplication when 4 files are uploaded)
      if (tickets && tickets.length > 0) {
        const resolved: PartTicket[] = tickets.map(t => {
          const techId = findTechByName(newState.profiles, t.technicianName) || t.technicianId;
          return { ...t, technicianId: techId };
        });
      const remaining = newState.partTickets.filter(t => !(t.month === month && t.week === week && t.type === 'coleta'));
        newState.partTickets = [...remaining, ...resolved];
      }
      newState.lastUpdated = formatLastUpdated();
      return newState;
    });
  }, [save, ensureTech]);

  const importEnvioForWeek = useCallback((month: string, week: number, pontIndex: number, data: Record<string, number>, tickets?: PartTicket[]) => {
    save((prev) => {
      let newState = { ...prev };
      Object.entries(data).forEach(([techName, value]) => {
        let techId = findTechByName(newState.profiles, techName);
        if (!techId) {
          techId = generateId();
          newState.profiles = { ...newState.profiles, [techId]: makeDefaultProfile(techId, techName) };
        }
        newState = ensureTech(newState, techId, month);
        const weeks = [...newState.weekData[techId][month]];
        const idx = weeks.findIndex(w => w.week === week);
        if (idx >= 0) {
          const parts = { ...weeks[idx].parts };
          if (pontIndex === 1) parts.envioPont1 = value;
          else if (pontIndex === 2) parts.envioPont2 = value;
          else if (pontIndex === 3) parts.envioPont3 = value;
          parts.envioTotal = parts.envioPont1 + parts.envioPont2 + parts.envioPont3;
          parts.partsTotal = parts.coletaTotal + parts.envioTotal;
          weeks[idx] = { ...weeks[idx], parts };
          newState.weekData = { ...newState.weekData, [techId]: { ...newState.weekData[techId], [month]: weeks } };
        }
      });
      if (tickets && tickets.length > 0) {
        const resolved: PartTicket[] = tickets.map(t => {
          const techId = findTechByName(newState.profiles, t.technicianName) || t.technicianId;
          return { ...t, technicianId: techId };
        });
      const remaining = newState.partTickets.filter(t => !(t.month === month && t.week === week && t.type === 'envio'));
        newState.partTickets = [...remaining, ...resolved];
      }
      newState.lastUpdated = formatLastUpdated();
      return newState;
    });
  }, [save, ensureTech]);

  const getScoreAdjustments = useCallback((techId: string, month: string): ScoreAdjustment[] => {
    return state.scoreAdjustments.filter(a => a.technicianId === techId && a.month === month);
  }, [state.scoreAdjustments]);

  // Tickets deduplicados por protocolo (dentro do mesmo mês). Protocolos vazios ou
  // marcadores tipo "#123" (fallback de import sem coluna) NÃO são deduplicados.
  // Garante que protocolos duplicados não contem como recorrência nem como atendimento.
  const dedupedChatTickets = useMemo(() => {
    const seen = new Set<string>();
    const out: ChatTicket[] = [];
    for (const t of state.chatTickets) {
      const proto = (t.protocol || '').trim();
      const isRealProtocol = proto.length > 0 && !proto.startsWith('#');
      if (isRealProtocol) {
        const key = `${t.month}::${proto}`;
        if (seen.has(key)) continue;
        seen.add(key);
      }
      out.push(t);
    }
    return out;
  }, [state.chatTickets]);

  const getMonthData = useCallback((techId: string, month: string): TechnicianMonthData => {
    // Compõe todas as semanas com extras aprovados + bônus semanais já injetados.
    const weeks = [1, 2, 3, 4, 5].map(w => composeWeek(techId, month, w));
    const adjustments = state.scoreAdjustments.filter(a => a.technicianId === techId && a.month === month);
    const tickets = dedupedChatTickets.filter(t => t.technicianId === techId && t.month === month);
    return calculateMonth(techId, weeks, adjustments, tickets, []);
  }, [composeWeek, state.scoreAdjustments, dedupedChatTickets]);



  const getRanking = useCallback((month: string): TechnicianRanking[] => {
    const techs = Object.entries(state.profiles)
      .filter(([id, p]) => p.status === 'ativo' && !state.excludedFromRanking.includes(id));
    const rankings: TechnicianRanking[] = techs.map(([id, p]) => {
      const md = getMonthData(id, month);
      return {
        id, name: p.name, rank: 0,
        chatResolvidos: md.chatTotal.resolvidos,
        partsColeta: md.partsTotal.coletaTotal,
        partsEnvio: md.partsTotal.envioTotal,
        partsTotal: md.partsTotal.partsTotal,
        extras: md.extrasTotal,
        nps: md.chatTotal.nps,
        notaCliente: md.chatTotal.notaCliente,
        quality: md.quality,
        qualityAtendimento: md.qualityAtendimento,
        qualityTecnica: md.qualityTecnica,
        recurrence: md.recurrence,
        recurrenceSeverity: md.recurrenceSeverity,
        recurrenceInformative: md.recurrenceInformative,
        recurrenceInformativeSeverity: md.recurrenceInformativeSeverity,
        totalBruto: md.totalScore,
        finalScore: md.finalScore,
      };
    });
    rankings.sort((a, b) => b.finalScore - a.finalScore);
    rankings.forEach((r, i) => { r.rank = i + 1; });
    return rankings;
  }, [state.profiles, state.excludedFromRanking, getMonthData]);

  const getWeeklyRanking = useCallback((month: string, week: number): TechnicianRanking[] => {
    const techs = Object.entries(state.profiles)
      .filter(([id, p]) => p.status === 'ativo' && !state.excludedFromRanking.includes(id));
    const rankings: TechnicianRanking[] = techs.map(([id, p]) => {
      const wd = composeWeek(id, month, week);
      const tickets = dedupedChatTickets.filter(t => t.technicianId === id && t.month === month && t.week === week);
      const calc = calculateWeekRanking(id, wd, tickets);
      return { id, name: p.name, rank: 0, ...calc };
    });
    rankings.sort((a, b) => b.finalScore - a.finalScore);
    rankings.forEach((r, i) => { r.rank = i + 1; });
    return rankings;
  }, [state.profiles, state.excludedFromRanking, dedupedChatTickets, composeWeek]);

  const addFeedback = useCallback((fb: Omit<Feedback, 'id'>) => {
    save({ ...state, feedbacks: [{ ...fb, id: generateId() }, ...state.feedbacks] });
  }, [state, save]);

  const scheduleFeedback = useCallback((sf: Omit<ScheduledFeedback, 'id'>) => {
    save({ ...state, scheduledFeedbacks: [{ ...sf, id: generateId() }, ...state.scheduledFeedbacks] });
  }, [state, save]);

  const markFeedbackNotified = useCallback((id: string) => {
    save({ ...state, scheduledFeedbacks: state.scheduledFeedbacks.map(sf => sf.id === id ? { ...sf, notified: true } : sf) });
  }, [state, save]);

  const markFeedbackCompleted = useCallback((id: string) => {
    save({ ...state, scheduledFeedbacks: state.scheduledFeedbacks.map(sf => sf.id === id ? { ...sf, completed: true } : sf) });
  }, [state, save]);

  const getHistory = useCallback((techId: string): MonthlyHistory[] => {
    return state.monthlyHistory[techId] || [];
  }, [state.monthlyHistory]);

  const clearWeekChat = useCallback((month: string, week: number) => {
    const newWeekData = { ...state.weekData };
    Object.keys(newWeekData).forEach(techId => {
      if (newWeekData[techId]?.[month]) {
        newWeekData[techId] = { ...newWeekData[techId], [month]: newWeekData[techId][month].map(w =>
          w.week === week ? { ...w, chat: emptyChatData() } : w
        )};
      }
    });
    const newTickets = state.chatTickets.filter(t => !(t.month === month && t.week === week));
    save({ ...state, weekData: newWeekData, chatTickets: newTickets, lastUpdated: formatLastUpdated() });
  }, [state, save]);

  const clearWeekColeta = useCallback((month: string, week: number, pontIndex: number) => {
    const newWeekData = { ...state.weekData };
    Object.keys(newWeekData).forEach(techId => {
      if (newWeekData[techId]?.[month]) {
        newWeekData[techId] = { ...newWeekData[techId], [month]: newWeekData[techId][month].map(w => {
          if (w.week !== week) return w;
          const parts = { ...w.parts };
          (parts as any)[`coletaPont${pontIndex}`] = 0;
          parts.coletaTotal = parts.coletaPont1 + parts.coletaPont2 + parts.coletaPont3 + parts.coletaPont4;
          parts.partsTotal = parts.coletaTotal + parts.envioTotal;
          return { ...w, parts };
        })};
      }
    });
    // Pont1 carrega os tickets — se limpar Pont1, limpa também os tickets de coleta da semana.
    const newPartTickets = pontIndex === 1
      ? state.partTickets.filter(t => !(t.month === month && t.week === week && t.type === 'coleta'))
      : state.partTickets;
    save({ ...state, weekData: newWeekData, partTickets: newPartTickets, lastUpdated: formatLastUpdated() });
  }, [state, save]);

  const clearWeekEnvio = useCallback((month: string, week: number, pontIndex: number) => {
    const newWeekData = { ...state.weekData };
    Object.keys(newWeekData).forEach(techId => {
      if (newWeekData[techId]?.[month]) {
        newWeekData[techId] = { ...newWeekData[techId], [month]: newWeekData[techId][month].map(w => {
          if (w.week !== week) return w;
          const parts = { ...w.parts };
          (parts as any)[`envioPont${pontIndex}`] = 0;
          parts.envioTotal = parts.envioPont1 + parts.envioPont2 + parts.envioPont3;
          parts.partsTotal = parts.coletaTotal + parts.envioTotal;
          return { ...w, parts };
        })};
      }
    });
    const newPartTickets = pontIndex === 1
      ? state.partTickets.filter(t => !(t.month === month && t.week === week && t.type === 'envio'))
      : state.partTickets;
    save({ ...state, weekData: newWeekData, partTickets: newPartTickets, lastUpdated: formatLastUpdated() });
  }, [state, save]);

  const clearAllData = useCallback(() => {
    save({
      ...initialState,
      profiles: state.profiles,
    });
  }, [save, state.profiles]);

  const getUploadedFile = useCallback((month: string, week: number, type: string): string | undefined => {
    return state.uploadedFiles[`${month}_${week}_${type}`];
  }, [state.uploadedFiles]);

  const setUploadedFile = useCallback((month: string, week: number, type: string, filename: string) => {
    save((prev) => ({ ...prev, uploadedFiles: { ...prev.uploadedFiles, [`${month}_${week}_${type}`]: filename } }));
  }, [save]);

  const clearUploadedFile = useCallback((month: string, week: number, type: string) => {
    save((prev) => {
      const newFiles = { ...prev.uploadedFiles };
      delete newFiles[`${month}_${week}_${type}`];
      return { ...prev, uploadedFiles: newFiles };
    });
  }, [save]);

  const toggleRankingExclusion = useCallback((techId: string) => {
    const excluded = state.excludedFromRanking.includes(techId)
      ? state.excludedFromRanking.filter(id => id !== techId)
      : [...state.excludedFromRanking, techId];
    save({ ...state, excludedFromRanking: excluded });
  }, [state, save]);

  const isExcludedFromRanking = useCallback((techId: string) => {
    return state.excludedFromRanking.includes(techId);
  }, [state.excludedFromRanking]);

  const togglePartsRankingExclusion = useCallback((techId: string) => {
    save((prev) => {
      const excluded = prev.excludedFromPartsRanking.includes(techId)
        ? prev.excludedFromPartsRanking.filter(id => id !== techId)
        : [...prev.excludedFromPartsRanking, techId];
      return { ...prev, excludedFromPartsRanking: excluded };
    });
  }, [save]);

  const isExcludedFromPartsRanking = useCallback((techId: string) => {
    return state.excludedFromPartsRanking.includes(techId);
  }, [state.excludedFromPartsRanking]);

  /**
   * Ranking real de peças baseado nos PartTickets (pontos validados no Jira).
   * Cada ticket carrega `points` (soma das Pontuações 1-4 do CDP, ou Pontuação do EDP).
   */
  const getPartsRanking = useCallback((month: string) => {
    const tickets = state.partTickets.filter(t => t.month === month);
    const byTech: Record<string, { coletaTickets: number; envioTickets: number; coletaPts: number; envioPts: number }> = {};
    tickets.forEach(t => {
      if (!t.technicianId) return;
      if (!byTech[t.technicianId]) byTech[t.technicianId] = { coletaTickets: 0, envioTickets: 0, coletaPts: 0, envioPts: 0 };
      const pts = t.points || 0;
      if (t.type === 'coleta') {
        byTech[t.technicianId].coletaTickets++;
        byTech[t.technicianId].coletaPts += pts;
      } else {
        byTech[t.technicianId].envioTickets++;
        byTech[t.technicianId].envioPts += pts;
      }
    });
    return Object.entries(state.profiles)
      .filter(([_, p]) => p.status === 'ativo')
      .map(([id, p]) => {
        const d = byTech[id] || { coletaTickets: 0, envioTickets: 0, coletaPts: 0, envioPts: 0 };
        const totalTickets = d.coletaTickets + d.envioTickets;
        const totalPts = Math.round((d.coletaPts + d.envioPts) * 10) / 10;
        return {
          id, name: p.name,
          coletaTickets: d.coletaTickets,
          envioTickets: d.envioTickets,
          totalTickets,
          coletaPts: Math.round(d.coletaPts * 10) / 10,
          envioPts: Math.round(d.envioPts * 10) / 10,
          totalPts,
          excluded: state.excludedFromPartsRanking.includes(id),
        };
      })
      .sort((a, b) => b.totalPts - a.totalPts);
  }, [state.partTickets, state.profiles, state.excludedFromPartsRanking]);

  const addCareerMilestone = useCallback((milestone: Omit<CareerMilestone, 'id'>) => {
    save({ ...state, careerMilestones: [...state.careerMilestones, { ...milestone, id: generateId() }] });
  }, [state, save]);

  const updateCareerMilestone = useCallback((id: string, data: Partial<CareerMilestone>) => {
    save({
      ...state,
      careerMilestones: state.careerMilestones.map(cm => cm.id === id ? { ...cm, ...data } : cm)
    });
  }, [state, save]);

  const removeCareerMilestone = useCallback((id: string) => {
    save({ ...state, careerMilestones: state.careerMilestones.filter(cm => cm.id !== id) });
  }, [state, save]);

  const getCareerMilestones = useCallback((techId: string): CareerMilestone[] => {
    return state.careerMilestones
      .filter(cm => cm.technicianId === techId)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [state.careerMilestones]);

  const addScoreAdjustment = useCallback((adj: Omit<ScoreAdjustment, 'id' | 'createdAt'>) => {
    const newAdj: ScoreAdjustment = { ...adj, id: generateId(), createdAt: new Date().toISOString() };
    save({ ...state, scoreAdjustments: [...state.scoreAdjustments, newAdj] });
  }, [state, save]);

  const removeScoreAdjustment = useCallback((id: string) => {
    save({ ...state, scoreAdjustments: state.scoreAdjustments.filter(a => a.id !== id) });
  }, [state, save]);

  // ----- Pedidos de ponto extra -----
  const submitExtraPointRequest = useCallback((req: Omit<ExtraPointRequest, 'id' | 'createdAt' | 'status' | 'serviceMonth'>) => {
    const serviceMonth = (req.serviceDate || '').slice(0, 7); // YYYY-MM
    const newReq: ExtraPointRequest = {
      ...req,
      id: generateId(),
      createdAt: new Date().toISOString(),
      status: 'pendente',
      serviceMonth,
    };
    save((prev) => {
      const next = { ...prev, extraPointRequests: [newReq, ...prev.extraPointRequests] };
      return next;
    });
    if (!isLocal) {
      api.submitExtraPointRequest(newReq)
        .then(({ request }) => mergeExtraPointRequest(request as ExtraPointRequest))
        .catch(err => {
          toast({
            title: 'Pedido salvo só neste navegador',
            description: String(err?.message || 'Não foi possível gravar o pedido no banco.'),
            variant: 'destructive',
          });
        });
    }
  }, [save, mergeExtraPointRequest]);

  const approveExtraPointRequest = useCallback((id: string, reviewer: string, note?: string, points?: number) => {
    save((prev) => {
      const next: DataState = {
        ...prev,
        extraPointRequests: prev.extraPointRequests.map(r => {
          if (r.id !== id) return r;
          // Atendimento transferido: sempre 1 ponto, independente do input.
          const finalPoints = r.kind === 'atendimento_transferido'
            ? 1
            : (typeof points === 'number' && points > 0 ? points : r.points);
          return {
            ...r,
            status: 'aprovado',
            reviewedBy: reviewer,
            reviewedAt: new Date().toISOString(),
            reviewerNote: note,
            points: finalPoints,
          };
        }),
      };
      saveStateNow(next);
      return next;
    });
  }, [save, saveStateNow]);

  const rejectExtraPointRequest = useCallback((id: string, reviewer: string, note?: string) => {
    save((prev) => {
      const next: DataState = {
        ...prev,
        extraPointRequests: prev.extraPointRequests.map(r =>
        r.id === id
          ? { ...r, status: 'rejeitado', reviewedBy: reviewer, reviewedAt: new Date().toISOString(), reviewerNote: note }
          : r
        ),
      };
      saveStateNow(next);
      return next;
    });
  }, [save, saveStateNow]);

  const removeExtraPointRequest = useCallback((id: string) => {
    save((prev) => {
      const next: DataState = { ...prev, extraPointRequests: prev.extraPointRequests.filter(r => r.id !== id) };
      saveStateNow(next);
      return next;
    });
  }, [save, saveStateNow]);

  const updateExtraPointRequest = useCallback<DataContextType['updateExtraPointRequest']>((id, patch) => {
    save((prev) => {
      const next: DataState = {
        ...prev,
        extraPointRequests: prev.extraPointRequests.map(r => {
          if (r.id !== id) return r;
          const merged = { ...r, ...patch } as ExtraPointRequest;
          if (patch.serviceDate && /^\d{4}-\d{2}-\d{2}$/.test(patch.serviceDate)) {
            merged.serviceMonth = patch.serviceDate.slice(0, 7);
          }
          return merged;
        }),
      };
      saveStateNow(next);
      return next;
    });
  }, [save, saveStateNow]);

  const getExtraPointRequests = useCallback((filters?: { techId?: string; status?: ExtraPointRequest['status']; month?: string }): ExtraPointRequest[] => {
    const { techId, status, month } = filters || {};
    return state.extraPointRequests
      .filter(r =>
        (!techId || r.technicianId === techId)
        && (!status || r.status === status)
        && (!month || getExtraPointScoringMonth(r) === month)
      )
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }, [state.extraPointRequests]);

  const pendingExtraPointRequestsCount = useMemo(
    () => state.extraPointRequests.filter(r => r.status === 'pendente').length,
    [state.extraPointRequests],
  );

  /** Quantidade de atendimentos transferidos APROVADOS no mês para o técnico. */
  const getTransferredCount = useCallback((techId: string, month: string): number => {
    return state.extraPointRequests.filter(r =>
      r.technicianId === techId
      && r.status === 'aprovado'
      && r.kind === 'atendimento_transferido'
      && getExtraPointScoringMonth(r) === month
    ).length;
  }, [state.extraPointRequests]);

  const mergePriorityTicket = useCallback((ticketData: PriorityTicket) => {
    save((prev) => ({
      ...prev,
      priorityTickets: [
        ticketData,
        ...(prev.priorityTickets || []).filter(t => t.id !== ticketData.id),
      ],
    }));
  }, [save]);

  const createPriorityTicket = useCallback<DataContextType['createPriorityTicket']>(async (ticketInput) => {
    const now = new Date().toISOString();
    const ticket: PriorityTicket = {
      ...ticketInput,
      id: generateId(),
      status: 'nao_iniciado',
      createdAt: now,
      assignedAt: now,
      createdBy: ticketInput.createdBy || 'Gestor',
    };

    save((prev) => {
      const techs = getActivePriorityTechs(prev);
      return {
        ...prev,
        priorityTickets: [
          ticket,
          ...(prev.priorityTickets || []).filter(t => t.id !== ticket.id),
        ],
        priorityRotation: advancePriorityRotation(prev.priorityRotation, techs, ticket.technicianId, now),
      };
    });

    if (!isLocal) {
      try {
        const res = await api.priorityTicket('create', { ticket });
        if (res.ticket) mergePriorityTicket(res.ticket as PriorityTicket);
      } catch (err) {
        toast({
          title: 'Chamado salvo só neste navegador',
          description: String((err as Error)?.message || 'Não foi possível gravar o chamado prioritário no banco.'),
          variant: 'destructive',
        });
      }
    }
  }, [save, mergePriorityTicket]);

  const updatePriorityTicket = useCallback<DataContextType['updatePriorityTicket']>(async (id, patch) => {
    const now = new Date().toISOString();
    const nextPatch: Partial<PriorityTicket> = { ...patch, updatedAt: now };
    if (patch.status === 'iniciado' || patch.status === 'em_atendimento') {
      nextPatch.startedAt = patch.startedAt || now;
    }

    save((prev) => ({
      ...prev,
      priorityTickets: (prev.priorityTickets || []).map(t => t.id === id ? { ...t, ...nextPatch } : t),
    }));

    if (!isLocal) {
      try {
        const res = await api.priorityTicket('update', { id, patch: nextPatch });
        if (res.ticket) mergePriorityTicket(res.ticket as PriorityTicket);
      } catch (err) {
        toast({
          title: 'Atualização salva só neste navegador',
          description: String((err as Error)?.message || 'Não foi possível atualizar o chamado prioritário no banco.'),
          variant: 'destructive',
        });
      }
    }
  }, [save, mergePriorityTicket]);

  const removePriorityTicket = useCallback<DataContextType['removePriorityTicket']>(async (id) => {
    save((prev) => ({
      ...prev,
      priorityTickets: (prev.priorityTickets || []).filter(t => t.id !== id),
    }));

    if (!isLocal) {
      try {
        await api.priorityTicket('delete', { id });
      } catch (err) {
        toast({
          title: 'Prioritario removido so neste navegador',
          description: String((err as Error)?.message || 'Nao foi possivel excluir o prioritario no banco.'),
          variant: 'destructive',
        });
      }
    }
  }, [save]);

  const getPriorityRotation = useCallback<DataContextType['getPriorityRotation']>(() => {
    const techs = getActivePriorityTechs(state);
    const rotation = normalizePriorityRotation(state.priorityRotation, techs);
    const byId = new Map(techs.map(t => [t.id, t]));
    const order = rotation.order
      .map(id => byId.get(id))
      .filter((t): t is { id: string; name: string } => Boolean(t));
    const lastAssigned = rotation.lastAssignedId ? byId.get(rotation.lastAssignedId) : undefined;
    const lastSkipped = rotation.lastSkippedId ? byId.get(rotation.lastSkippedId) : undefined;

    return {
      order,
      lastAssigned,
      nextTechnician: order[0],
      lastSkipped,
    };
  }, [state]);

  const skipPriorityRotationTurn = useCallback<DataContextType['skipPriorityRotationTurn']>(async (techId) => {
    const now = new Date().toISOString();
    save((prev) => {
      const techs = getActivePriorityTechs(prev);
      const next: DataState = {
        ...prev,
        priorityRotation: skipPriorityRotation(prev.priorityRotation, techs, techId, now),
      };
      saveStateNow(next).catch(() => {});
      return next;
    });
  }, [save, saveStateNow]);

  const acknowledgePriorityTicket = useCallback<DataContextType['acknowledgePriorityTicket']>(async (id) => {
    const acknowledgedAt = new Date().toISOString();
    save((prev) => ({
      ...prev,
      priorityTickets: (prev.priorityTickets || []).map(t => t.id === id ? { ...t, acknowledgedAt, updatedAt: acknowledgedAt } : t),
    }));
    if (!isLocal) {
      try {
        const res = await api.priorityTicket('acknowledge', { id });
        if (res.ticket) mergePriorityTicket(res.ticket as PriorityTicket);
      } catch (err) {
        toast({
          title: 'Nao foi possivel confirmar a notificacao',
          description: String((err as Error)?.message || 'Tente abrir novamente em alguns instantes.'),
          variant: 'destructive',
        });
      }
    }
  }, [save, mergePriorityTicket]);

  const startPriorityTicket = useCallback<DataContextType['startPriorityTicket']>(async (id) => {
    const startedAt = new Date().toISOString();
    save((prev) => ({
      ...prev,
      priorityTickets: (prev.priorityTickets || []).map(t => t.id === id ? { ...t, status: 'iniciado', startedAt, updatedAt: startedAt } : t),
    }));
    if (!isLocal) {
      try {
        const res = await api.priorityTicket('start', { id });
        if (res.ticket) mergePriorityTicket(res.ticket as PriorityTicket);
      } catch (err) {
        toast({
          title: 'Nao foi possivel iniciar o prioritario',
          description: String((err as Error)?.message || 'Tente abrir novamente em alguns instantes.'),
          variant: 'destructive',
        });
      }
    }
  }, [save, mergePriorityTicket]);

  const completePriorityTicket = useCallback<DataContextType['completePriorityTicket']>(async (id, data) => {
    const ticket = state.priorityTickets.find(t => t.id === id);
    if (!ticket) return;

    const now = new Date().toISOString();
    const requestId = ticket.extraPointRequestId || generateId();
    const serviceMonth = data.serviceDate.slice(0, 7);
    const request: ExtraPointRequest = {
      id: requestId,
      technicianId: ticket.technicianId,
      technicianName: ticket.technicianName,
      summary: `[Atendimento prioritário] ${data.technicianComment}`,
      clientName: ticket.clientName,
      clientPhone: ticket.clientPhone,
      serviceDate: data.serviceDate,
      serviceMonth,
      protocol: data.protocol,
      originDepartment: ticket.originDepartment,
      originRequester: ticket.originRequester,
      points: 0,
      status: 'pendente',
      createdAt: now,
      kind: 'ponto_extra',
      source: 'priority_ticket',
      priorityTicketId: id,
    };

    const patch: Partial<PriorityTicket> = {
      status: data.status,
      protocol: data.protocol,
      technicianComment: data.technicianComment,
      serviceDate: data.serviceDate,
      completedAt: now,
      updatedAt: now,
      extraPointRequestId: requestId,
    };

    save((prev) => ({
      ...prev,
      priorityTickets: (prev.priorityTickets || []).map(t => t.id === id ? { ...t, ...patch } : t),
      extraPointRequests: [
        request,
        ...prev.extraPointRequests.filter(r => r.id !== requestId),
      ],
    }));

    if (!isLocal) {
      try {
        const res = await api.priorityTicket('complete', { id, ...data, requestId });
        if (res.ticket) mergePriorityTicket(res.ticket as PriorityTicket);
        if (res.request) mergeExtraPointRequest(res.request as ExtraPointRequest);
      } catch (err) {
        toast({
          title: 'Conclusão salva só neste navegador',
          description: String((err as Error)?.message || 'Não foi possível enviar a conclusão para aprovação no banco.'),
          variant: 'destructive',
        });
      }
    }
  }, [state.priorityTickets, save, mergePriorityTicket, mergeExtraPointRequest]);

  const getPriorityTickets = useCallback<DataContextType['getPriorityTickets']>((filters) => {
    const { techId, status } = filters || {};
    return (state.priorityTickets || [])
      .filter(t => {
        if (techId && t.technicianId !== techId) return false;
        if (status === 'abertos') return isPriorityTicketOpen(t.status);
        if (status === 'concluidos') return !isPriorityTicketOpen(t.status);
        if (status && t.status !== status) return false;
        return true;
      })
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }, [state.priorityTickets]);

  const openPriorityTicketsCount = useMemo(
    () => (state.priorityTickets || []).filter(t => isPriorityTicketOpen(t.status)).length,
    [state.priorityTickets],
  );




  const getChatTickets = useCallback((month: string, techId?: string): ChatTicket[] => {
    return dedupedChatTickets.filter(t =>
      t.month === month && (!techId || t.technicianId === techId)
    );
  }, [dedupedChatTickets]);

  const updateChatTicketAudit = useCallback<DataContextType['updateChatTicketAudit']>((ticketId, audit) => {
    const now = new Date().toISOString();
    save((prev) => {
      const targetTicket = (prev.chatTickets || []).find(ticket => ticket.id === ticketId);
      const targetProtocolKey = getRealProtocolKey(targetTicket?.protocol);
      const next: DataState = {
        ...prev,
        chatTickets: (prev.chatTickets || []).map(ticket =>
          ticket.id === ticketId || (!!targetProtocolKey && getRealProtocolKey(ticket.protocol) === targetProtocolKey)
            ? {
                ...ticket,
                auditStatus: audit.status,
                auditNote: audit.note?.trim() || undefined,
                auditedAt: now,
                auditedBy: audit.auditedBy?.trim() || 'Admin',
              }
            : ticket
        ),
        lastUpdated: formatLastUpdated(),
      };
      saveStateNow(next).catch(() => {});
      return next;
    });
  }, [save, saveStateNow]);

  const clearChatTicketAudit = useCallback<DataContextType['clearChatTicketAudit']>((ticketId) => {
    save((prev) => {
      const targetTicket = (prev.chatTickets || []).find(ticket => ticket.id === ticketId);
      const targetProtocolKey = getRealProtocolKey(targetTicket?.protocol);
      const next: DataState = {
        ...prev,
        chatTickets: (prev.chatTickets || []).map(ticket => {
          if (ticket.id !== ticketId && (!targetProtocolKey || getRealProtocolKey(ticket.protocol) !== targetProtocolKey)) return ticket;
          const { auditStatus, auditNote, auditedAt, auditedBy, ...cleanTicket } = ticket;
          return cleanTicket;
        }),
        lastUpdated: formatLastUpdated(),
      };
      saveStateNow(next).catch(() => {});
      return next;
    });
  }, [save, saveStateNow]);


  const getPartTickets = useCallback((month: string, techId?: string, type?: 'coleta' | 'envio'): PartTicket[] => {
    return state.partTickets.filter(t =>
      t.month === month
      && (!techId || t.technicianId === techId)
      && (!type || t.type === type)
    );
  }, [state.partTickets]);

  const getRecurrentClients = useCallback((month: string, techId?: string, minTickets = 2): RecurrentClient[] => {
    const tickets = dedupedChatTickets.filter(t =>
      t.month === month && (!techId || t.technicianId === techId)
    );
    const grouped: Record<string, ChatTicket[]> = {};
    tickets.forEach(t => {
      // chave preferencial: contato (telefone) — mais confiável que nome
      const key = (t.contact?.trim() || t.client.trim()).toLowerCase();
      if (!key) return;
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(t);
    });
    const result: RecurrentClient[] = Object.values(grouped)
      .filter(arr => arr.length >= minTickets)
      .map(arr => {
        const closureBreakdown: Record<string, number> = {};
        const techs = new Set<string>();
        let recurrentCount = 0;
        arr.forEach(t => {
          const reason = getChatTicketEffectiveReason(t);
          closureBreakdown[reason] = (closureBreakdown[reason] || 0) + 1;
          techs.add(t.technicianName);
          if (ticketCountsInRankingTotal(t) && isRecurrentReason(reason)) recurrentCount++;
        });
        return {
          client: arr[0].client,
          contact: arr[0].contact || '',
          totalTickets: arr.length,
          recurrentTickets: recurrentCount,
          tickets: arr.sort((a, b) => (a.date > b.date ? -1 : 1)),
          closureBreakdown,
          technicians: Array.from(techs),
        };
      })
      .sort((a, b) => b.totalTickets - a.totalTickets);
    return result;
  }, [dedupedChatTickets]);

  const value = useMemo(() => ({
    state, selectedMonth, setSelectedMonth,
    getTechnicianNames, getProfile, updateProfile, addTechnician,
    createTechnicianManual, removeTechnician,
    getWeekData, updateChatData, updatePartsColeta, updatePartsEnvio,
    addExtra, removeExtra,
    importChatForWeek, importColetaForWeek, importEnvioForWeek,
    getMonthData, getRanking, getWeeklyRanking,
    addFeedback, scheduleFeedback, markFeedbackNotified, markFeedbackCompleted,
    getHistory, clearWeekChat, clearWeekColeta, clearWeekEnvio,
    clearAllData, getUploadedFile, setUploadedFile, clearUploadedFile,
    toggleRankingExclusion, isExcludedFromRanking,
    togglePartsRankingExclusion, isExcludedFromPartsRanking, getPartsRanking,
    addCareerMilestone, updateCareerMilestone, removeCareerMilestone, getCareerMilestones,
    findTechByFirstName,
    addScoreAdjustment, removeScoreAdjustment, getScoreAdjustments,
    getRecurrentClients, getChatTickets, updateChatTicketAudit, clearChatTicketAudit, getPartTickets,
    submitExtraPointRequest, approveExtraPointRequest, rejectExtraPointRequest,
    removeExtraPointRequest, updateExtraPointRequest, getExtraPointRequests, pendingExtraPointRequestsCount,
    createPriorityTicket, updatePriorityTicket, removePriorityTicket, skipPriorityRotationTurn, getPriorityRotation, acknowledgePriorityTicket, startPriorityTicket,
    completePriorityTicket, getPriorityTickets, openPriorityTicketsCount,
    getTransferredCount,
    isMonthClosed, closeMonth, reopenMonth,
  }), [state, selectedMonth, setSelectedMonth, getTechnicianNames, getProfile, updateProfile, addTechnician, createTechnicianManual, removeTechnician, getWeekData, updateChatData, updatePartsColeta, updatePartsEnvio, addExtra, removeExtra, importChatForWeek, importColetaForWeek, importEnvioForWeek, getMonthData, getRanking, getWeeklyRanking, addFeedback, scheduleFeedback, markFeedbackNotified, markFeedbackCompleted, getHistory, clearWeekChat, clearWeekColeta, clearWeekEnvio, clearAllData, getUploadedFile, setUploadedFile, clearUploadedFile, toggleRankingExclusion, isExcludedFromRanking, togglePartsRankingExclusion, isExcludedFromPartsRanking, getPartsRanking, addCareerMilestone, updateCareerMilestone, removeCareerMilestone, getCareerMilestones, findTechByFirstName, addScoreAdjustment, removeScoreAdjustment, getScoreAdjustments, getRecurrentClients, getChatTickets, updateChatTicketAudit, clearChatTicketAudit, getPartTickets, submitExtraPointRequest, approveExtraPointRequest, rejectExtraPointRequest, removeExtraPointRequest, updateExtraPointRequest, getExtraPointRequests, pendingExtraPointRequestsCount, createPriorityTicket, updatePriorityTicket, removePriorityTicket, skipPriorityRotationTurn, getPriorityRotation, acknowledgePriorityTicket, startPriorityTicket, completePriorityTicket, getPriorityTickets, openPriorityTicketsCount, getTransferredCount, isMonthClosed, closeMonth, reopenMonth]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
};

export const useData = () => {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
};
