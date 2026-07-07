import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const MONTHS_PT_LONG = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const MONTHS_PT_SHORT = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];

/** Formata 'YYYY-MM' para 'mês de ano' sem usar new Date (evita shift de timezone). */
export function formatMonthLabel(yyyymm: string, variant: 'long' | 'short' = 'long'): string {
  const m = /^(\d{4})-(\d{2})$/.exec(yyyymm);
  if (!m) return yyyymm;
  const year = m[1];
  const monthIdx = parseInt(m[2], 10) - 1;
  if (monthIdx < 0 || monthIdx > 11) return yyyymm;
  const arr = variant === 'long' ? MONTHS_PT_LONG : MONTHS_PT_SHORT;
  return `${arr[monthIdx]} de ${year}`;
}

/**
 * Separa as entradas de `extras` da semana entre os bônus automáticos e os demais
 * (pedidos aprovados, lançamentos manuais).
 *  - extraNps              → Bônus semanal de NPS (id: bonus-nps-*)
 *  - extraTicketsAtendidos → Bônus semanal por volume de atendimentos (id: bonus-att-*)
 *  - extraTicketsResolvidos→ Bônus mensal por chats resolvidos (id: bonus-month-chat*)
 *  - outros                → Demais lançamentos (manual/aprovados), com lista detalhada
 */
export function splitExtraBreakdown<T extends { id: string; description: string; points: number }>(extras: T[]) {
  let extraNps = 0;
  let extraTicketsAtendidos = 0;
  let extraTicketsResolvidos = 0;
  let outrosTotal = 0;
  const outros: T[] = [];
  for (const e of extras) {
    if (e.id.startsWith('bonus-nps-')) extraNps += e.points;
    else if (e.id.startsWith('bonus-att-')) extraTicketsAtendidos += e.points;
    else if (e.id.startsWith('bonus-month-chat')) extraTicketsResolvidos += e.points;
    else { outrosTotal += e.points; outros.push(e); }
  }
  return { extraNps, extraTicketsAtendidos, extraTicketsResolvidos, outrosTotal, outros };
}
