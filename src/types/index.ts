export type UserRole = 'admin' | 'gerente' | 'rh' | 'tecnico';
export type TechLevel = 'junior' | 'pleno' | 'senior';
export type TechStatus = 'ativo' | 'inativo';
export type CareerTrack = 'especialista_suporte' | 'lideranca' | 'implantacao' | 'desenvolvimento' | 'comercial' | '';
export type ObjectiveDeadline = '6_meses' | '1_ano';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
}

export interface AuditLogEntry {
  id: string;
  createdAt: string;
  userId: string;
  userName: string;
  userEmail: string;
  userRole: string;
  action: string;
  sessionId?: string;
  page?: string;
  metadata: Record<string, any>;
  ip?: string;
  userAgent?: string;
}

export interface TechnicianChatData {
  totalChamados: number;
  resolvidos: number;
  naoResolvidos: number;
  semRetorno: number;
  agendados: number;
  nps: number;
  notaCliente: number;
  tempoMedio: string;
  closureReasons: Record<string, number>;
}

export interface TechnicianPartsData {
  coletaPont1: number;
  coletaPont2: number;
  coletaPont3: number;
  coletaPont4: number;
  coletaTotal: number;
  envioPont1: number;
  envioPont2: number;
  envioPont3: number;
  envioTotal: number;
  partsTotal: number;
  /** Nº de chamados de coleta concluídos (cada um vale 0-50 pts já validados no Jira). */
  coletaTickets?: number;
  /** Nº de chamados de envio concluídos (cada um vale 0-50 pts já validados no Jira). */
  envioTickets?: number;
}

export interface TechnicianExtraData {
  id: string;
  description: string;
  points: number;
  createdAt: string;
}

/**
 * Pedido de ponto extra criado pelo técnico para revisão pelo gestor/admin.
 * - O ponto só é validado e somado quando `status === 'aprovado'`.
 * - `serviceMonth` guarda o mês do atendimento; a pontuação aprovada entra no mês/semana da aprovação.
 * - Permanece no histórico mesmo após aprovação/rejeição.
 */
export type ExtraPointRequestStatus = 'pendente' | 'aprovado' | 'rejeitado';

/**
 * Tipo do pedido:
 *  - 'ponto_extra'           → Pedido tradicional de pontuação extra (gestor define os pontos).
 *  - 'atendimento_transferido' → Atendimento que o técnico iniciou mas transferiu para outro setor.
 *    Vale 1 ponto (mesmo peso de um chamado resolvido). Protocolo é obrigatório.
 */
export type ExtraPointRequestKind = 'ponto_extra' | 'atendimento_transferido';

export type DemandOrigin =
  | 'onboarding'
  | 'comercial'
  | 'suporte_tecnico'
  | 'adm'
  | 'atendimento'
  | 'gestores';

export const DEMAND_ORIGIN_OPTIONS: Array<{ value: DemandOrigin; label: string }> = [
  { value: 'onboarding', label: 'Onboarding' },
  { value: 'comercial', label: 'Comercial' },
  { value: 'suporte_tecnico', label: 'Suporte tecnico' },
  { value: 'adm', label: 'ADM' },
  { value: 'atendimento', label: 'Atendimento' },
  { value: 'gestores', label: 'Gestores' },
];

export interface ExtraPointRequest {
  id: string;
  technicianId: string;
  technicianName: string;
  /** Resumo livre do atendimento. */
  summary: string;
  /** Nome do cliente atendido. */
  clientName: string;
  /** Telefone/contato do cliente. */
  clientPhone: string;
  /** Data do atendimento (YYYY-MM-DD). */
  serviceDate: string;
  /** Mês do atendimento derivado de `serviceDate` (YYYY-MM). */
  serviceMonth: string;
  /** Protocolo/identificador do chat. */
  protocol: string;
  /** Departamento/origem que pediu a demanda. */
  originDepartment?: DemandOrigin;
  /** Pessoa solicitante dentro da origem informada. */
  originRequester?: string;
  /** Pontos solicitados. */
  points: number;
  /** Status do fluxo de aprovação. */
  status: ExtraPointRequestStatus;
  /** Data de criação do pedido (ISO). */
  createdAt: string;
  /** Quem revisou (nome ou e-mail), se já houve decisão. */
  reviewedBy?: string;
  /** ISO da decisão. */
  reviewedAt?: string;
  /** Comentário opcional do revisor. */
  reviewerNote?: string;
  /** Tipo do pedido (default: 'ponto_extra'). */
  kind?: ExtraPointRequestKind;
  /** Origem opcional do pedido, usada para ligar chamados prioritários ao fluxo atual de aprovação. */
  source?: 'manual' | 'priority_ticket';
  /** ID do chamado prioritário que originou o pedido, quando houver. */
  priorityTicketId?: string;
}

export type PriorityTicketStatus =
  | 'nao_iniciado'
  | 'iniciado'
  | 'pendente'
  | 'sem_retorno'
  | 'concluido'
  | 'reagendado'
  | 'cancelado'
  // Status antigos mantidos para compatibilidade com dados ja salvos.
  | 'novo'
  | 'em_atendimento'
  | 'resolvido'
  | 'finalizado';

export interface PriorityTicket {
  id: string;
  technicianId: string;
  technicianName: string;
  clientName: string;
  clientPhone: string;
  description: string;
  /** Departamento/origem que pediu a demanda. */
  originDepartment?: DemandOrigin;
  /** Pessoa solicitante dentro da origem informada. */
  originRequester?: string;
  status: PriorityTicketStatus;
  createdAt: string;
  createdBy: string;
  assignedAt: string;
  updatedAt?: string;
  acknowledgedAt?: string;
  startedAt?: string;
  completedAt?: string;
  serviceDate?: string;
  rescheduledDate?: string;
  protocol?: string;
  technicianComment?: string;
  extraPointRequestId?: string;
}

export interface PriorityRotationState {
  order: string[];
  lastAssignedId?: string;
  lastAssignedAt?: string;
  lastSkippedId?: string;
  lastSkippedAt?: string;
}

export interface ScoreAdjustment {
  id: string;
  technicianId: string;
  month: string;
  week: number;
  type: 'remove_points' | 'invalidate' | 'manual';
  description: string;
  pointsAdjusted: number;
  createdAt: string;
  createdBy: string;
}

export interface TechnicianWeekData {
  week: number;
  chat: TechnicianChatData;
  parts: TechnicianPartsData;
  extras: TechnicianExtraData[];
  extrasTotal: number;
}

export interface TechnicianMonthData {
  weeks: TechnicianWeekData[];
  chatTotal: TechnicianChatData;
  partsTotal: TechnicianPartsData;
  extrasTotal: number;
  totalScore: number;
  quality: number;
  qualityAtendimento: number;
  qualityTecnica: number;
  /** Recorrência que conta no ranking: 2+ tickets 'Resolvido' do mesmo cliente no mês vigente (≤30d). */
  recurrence: number;
  recurrenceSeverity: 'ok' | 'alert' | 'critical';
  /** Recorrência informativa: % de tickets fechados como 'Não Resolvido' + 'Sem Retorno'. NÃO entra no cálculo do ranking. */
  recurrenceInformative: number;
  recurrenceInformativeSeverity: 'ok' | 'alert' | 'critical';
  adjustments: number;
  finalScore: number;
}

export interface TechnicianProfile {
  id: string;
  name: string;
  email: string;
  password: string;
  cargo: string;
  level: TechLevel;
  careerTrack: CareerTrack;
  objective: string;
  objectiveDeadline: ObjectiveDeadline;
  objectiveProgress: number;
  status: TechStatus;
  /** Foto do perfil em base64 (data URL). Refletida em todos os locais que mostram o técnico. */
  avatar?: string;
}

export interface CareerMilestone {
  id: string;
  technicianId: string;
  date: string;
  title: string;
  description: string;
  type: 'objetivo' | 'acao' | 'conquista' | 'feedback' | 'treinamento';
  completed: boolean;
}

export interface TechnicianRanking {
  id: string;
  name: string;
  rank: number;
  chatResolvidos: number;
  partsColeta: number;
  partsEnvio: number;
  partsTotal: number;
  extras: number;
  nps: number;
  notaCliente: number;
  quality: number;
  qualityAtendimento: number;
  qualityTecnica: number;
  recurrence: number;
  recurrenceSeverity: 'ok' | 'alert' | 'critical';
  recurrenceInformative: number;
  recurrenceInformativeSeverity: 'ok' | 'alert' | 'critical';
  totalBruto: number;
  finalScore: number;
}

export interface Feedback {
  id: string;
  technicianId: string;
  technicianName: string;
  date: string;
  theme: string;
  perception: string;
  nextStep: string;
  visibility: 'publico' | 'privado';
  createdBy: string;
}

export interface ScheduledFeedback {
  id: string;
  technicianId: string;
  technicianName: string;
  scheduledDate: string;
  topic: string;
  notified: boolean;
  completed: boolean;
}

export interface MonthlyHistory {
  month: string;
  rank: number;
  finalScore: number;
  chatResolvidos: number;
  partsTotal: number;
  nps: number;
  notaCliente: number;
  quality: number;
}

export interface RecurrenceAlert {
  client: string;
  returns: number;
  possibleProblem: string;
  technicianName: string;
}

export interface ChatTicket {
  id: string;
  protocol: string;        // número do ticket/protocolo (ex: 61413)
  client: string;          // NOME DO CLIENTE (ex: "LR4475 Hallfit")
  contact: string;         // contato/telefone do cliente (ex: "5512997807575")
  technicianId: string;    // técnico responsável
  technicianName: string;  // NOME DO TÉCNICO (ex: "Felipe Lima")
  date: string;            // data de abertura
  dateClosed?: string;     // data de fechamento
  closureReason: string;   // motivo de fechamento (Resolvido, Não Resolvido, SPAM, etc)
  rating?: number;         // nota do cliente 0-5 (opcional)
  department?: string;     // departamento (Catraca, etc)
  /** Status definido manualmente na vistoria. Quando existe, substitui o motivo original no ranking. */
  auditStatus?: ChatTicketAuditStatus;
  auditNote?: string;
  auditedAt?: string;
  auditedBy?: string;
  month: string;           // YYYY-MM
  week: number;            // 1-5
}

export type ChatTicketAuditStatus =
  | 'resolvido'
  | 'nao_resolvido'
  | 'sem_retorno'
  | 'agendado'
  | 'duvida'
  | 'spam'
  | 'chamado_aberto'
  | 'fechamento_massa'
  | 'invalido';

export const CHAT_TICKET_AUDIT_STATUS_OPTIONS: Array<{
  value: ChatTicketAuditStatus;
  label: string;
}> = [
  { value: 'resolvido', label: 'Resolvido' },
  { value: 'nao_resolvido', label: 'Nao resolvido' },
  { value: 'sem_retorno', label: 'Sem retorno' },
  { value: 'agendado', label: 'Agendado' },
  { value: 'duvida', label: 'Duvida' },
  { value: 'spam', label: 'SPAM' },
  { value: 'chamado_aberto', label: 'Chamado aberto' },
  { value: 'fechamento_massa', label: 'Fechamento em massa' },
  { value: 'invalido', label: 'Invalido' },
];

export function getChatTicketAuditStatusLabel(status?: ChatTicketAuditStatus): string {
  return CHAT_TICKET_AUDIT_STATUS_OPTIONS.find(option => option.value === status)?.label || '';
}

export function getChatTicketEffectiveReason(ticket: ChatTicket): string {
  return getChatTicketAuditStatusLabel(ticket.auditStatus) || ticket.closureReason;
}

export interface PartTicket {
  id: string;
  protocol: string;          // chave do Jira (ex: SUP-1234)
  technicianId: string;
  technicianName: string;
  type: 'coleta' | 'envio';
  status: string;            // Status bruto vindo do Jira (Concluído, Pendente, Enviado, Coleta Solicitada, etc.)
  reason?: string;           // Motivo de abertura/envio (Venda, Garantia, Troca, etc.)
  partType?: string;         // Tipo da peça (Kit Reparo, Kit Sensor, Placa, etc.)
  warrantyStatus?: string;   // Status da garantia (Em garantia, Sem garantia, Fora de garantia) — coleta reversa
  client?: string;           // Cliente / empresa
  dateOpened?: string;       // ISO ou string original
  dateClosed?: string;       // ISO ou string original
  points?: number;           // pontuação total validada (0-50), quando disponível
  month: string;             // YYYY-MM (semana de importação)
  week: number;              // 1-5 (semana de importação)
}

export interface RecurrentClient {
  client: string;
  contact: string;         // contato principal do cliente
  totalTickets: number;
  recurrentTickets: number; // só os que contam como recorrência real
  tickets: ChatTicket[];
  closureBreakdown: Record<string, number>;
  technicians: string[];
}

// ----- Recorrência: regras -----
// Regra do RANKING (atual): conta como recorrência quando o mesmo cliente tem 2+ tickets
// fechados como "Resolvido" OU "Não Resolvido" dentro do mês vigente (janela de 30 dias).
// "Sem Retorno do Cliente" continua APENAS informativo.
export const RANKING_RECURRENT_REASONS = ['Resolvido', 'Não Resolvido'];

export function isRankingRecurrentReason(reason: string): boolean {
  const r = (reason || '').toLowerCase().trim();
  // Resolvido (mas não "Não Resolvido")
  const isResolvido = r === 'resolvido' || (r.includes('resolv') && !r.includes('não resolv') && !r.includes('nao resolv'));
  // Não Resolvido
  const isNaoResolvido = r.includes('não resolv') || r.includes('nao resolv');
  return isResolvido || isNaoResolvido;
}

// Regra INFORMATIVA: motivos que sinalizam falha de comunicação/abandono e aparecem
// na UI mas NÃO impactam a pontuação final do ranking.
// Apenas "Sem Retorno do Cliente" — "Não Resolvido" passou a contar no ranking.
export const INFORMATIVE_RECURRENT_REASONS = ['Sem retorno do Cliente', 'Sem retorno do Ciente'];

export function isInformativeRecurrentReason(reason: string): boolean {
  const r = (reason || '').toLowerCase();
  return r.includes('sem retorno');
}

// Compat: alias antigo continua existindo para componentes que classificam visualmente
// motivos como "recorrência real". Mantém o comportamento informativo.
export const RECURRENT_REASONS = INFORMATIVE_RECURRENT_REASONS;
export const isRecurrentReason = isInformativeRecurrentReason;
