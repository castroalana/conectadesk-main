import { cn } from '@/lib/utils';

interface Props {
  points: number;
  className?: string;
  compact?: boolean;
}

/**
 * Medalhinha exibida no resumo das notas representando o bônus MENSAL
 * "Maior quantidade de atendimentos resolvidos no mês"
 * (1º=+300, 2º=+200, 3º=+100, demais=+25, último=0).
 * Mostra o valor exato e deixa explícito que se refere à maior quantidade de chats resolvidos.
 */
export default function MonthlyResolvedBonusMedal({ points, className, compact = false }: Props) {
  if (!points) return null;

  let tone = 'bg-primary/10 text-primary border-primary/30';
  let placement = '';
  let emoji = '🏅';
  if (points >= 300) { tone = 'bg-warning/15 text-warning border-warning/40'; placement = '1º lugar'; emoji = '🥇'; }
  else if (points >= 200) { tone = 'bg-muted text-foreground border-border'; placement = '2º lugar'; emoji = '🥈'; }
  else if (points >= 100) { tone = 'bg-accent/15 text-accent border-accent/40'; placement = '3º lugar'; emoji = '🥉'; }
  else { tone = 'bg-success/10 text-success border-success/30'; placement = 'Participação'; emoji = '🏅'; }

  const title = `Extra mensal de resolvidos — maior quantidade de atendimentos resolvidos no mês — ${placement} (+${points} pts)`;

  if (compact) {
    return (
      <span
        className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap', tone, className)}
        title={title}
      >
        <span aria-hidden>{emoji}</span>
        <span>+{points} Extra mensal de resolvidos · {placement}</span>
      </span>
    );
  }

  return (
    <div
      className={cn('flex items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-[11px]', tone, className)}
      title={title}
    >
      <span className="flex items-center gap-1.5 font-medium min-w-0">
        <span className="text-base leading-none" aria-hidden>{emoji}</span>
        <span className="leading-tight">
          Extra mensal de resolvidos · Maior quantidade de atendimentos resolvidos
          <span className="block text-[9px] opacity-80 font-normal">{placement} — pago 1x no último dia útil do mês</span>
        </span>
      </span>
      <span className="font-display font-bold text-sm shrink-0">+{points}</span>
    </div>
  );
}
