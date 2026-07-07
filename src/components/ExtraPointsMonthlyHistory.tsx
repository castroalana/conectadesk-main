import { useMemo, useState } from 'react';
import { useData } from '@/contexts/DataContext';
import { History, ChevronDown, ChevronRight, User, Hash, Calendar, Phone } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import TechAvatar from '@/components/TechAvatar';
import { formatMonthLabel } from '@/lib/utils';

interface Props {
  /** Mês YYYY-MM. Se não passado, usa o selectedMonth do contexto. */
  month?: string;
  /** Se passado, filtra apenas este técnico. */
  techId?: string;
}

type HistoryItem = {
  id: string;
  technicianId: string;
  technicianName: string;
  clientName: string;
  clientPhone?: string;
  protocol: string;
  serviceDate: string;
  summary: string;
  points: number;
  source: 'pedido' | 'manual';
  reviewedBy?: string;
  reviewedAt?: string;
  reviewerNote?: string;
};

function formatMonth(yyyymm: string) {
  if (!yyyymm) return '—';
  return formatMonthLabel(yyyymm, 'long');
}

function formatDate(iso: string) {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleDateString('pt-BR'); } catch { return iso; }
}

export default function ExtraPointsMonthlyHistory({ month, techId }: Props) {
  const { selectedMonth, getExtraPointRequests, state } = useData();
  const targetMonth = month || selectedMonth;
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const approved = useMemo<HistoryItem[]>(() => {
    const approvedRequests: HistoryItem[] = getExtraPointRequests({ status: 'aprovado', month: targetMonth, techId }).map(r => ({
      id: r.id,
      technicianId: r.technicianId,
      technicianName: r.technicianName,
      clientName: r.clientName,
      clientPhone: r.clientPhone,
      protocol: r.protocol,
      serviceDate: r.serviceDate,
      summary: r.summary,
      points: r.points,
      source: 'pedido',
      reviewedBy: r.reviewedBy,
      reviewedAt: r.reviewedAt,
      reviewerNote: r.reviewerNote,
    }));
    const manualExtras: HistoryItem[] = Object.entries(state.weekData).flatMap(([id, months]) => {
      if (techId && id !== techId) return [];
      const profile = state.profiles[id];
      return (months[targetMonth] || []).flatMap(week => week.extras.map(extra => ({
        id: extra.id,
        technicianId: id,
        technicianName: profile?.name || 'Técnico',
        clientName: 'Lançamento manual',
        protocol: `Semana ${week.week}`,
        serviceDate: extra.createdAt || `${targetMonth}-01`,
        summary: extra.description,
        points: extra.points,
        source: 'manual' as const,
      })));
    });
    return [...approvedRequests, ...manualExtras];
  }, [getExtraPointRequests, state.weekData, state.profiles, targetMonth, techId]);

  const grouped = useMemo(() => {
    const map: Record<string, { name: string; total: number; count: number; items: typeof approved }> = {};
    approved.forEach(r => {
      if (!map[r.technicianId]) {
        map[r.technicianId] = { name: r.technicianName, total: 0, count: 0, items: [] };
      }
      map[r.technicianId].total += r.points;
      map[r.technicianId].count += 1;
      map[r.technicianId].items.push(r);
    });
    return Object.entries(map)
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => b.total - a.total);
  }, [approved]);

  const totalPts = grouped.reduce((s, g) => s + g.total, 0);
  const totalCount = approved.length;

  const toggle = (id: string) => setExpanded(prev => ({ ...prev, [id]: !prev[id] }));

  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h2 className="font-display text-lg font-semibold text-card-foreground flex items-center gap-2">
          <History className="h-5 w-5 text-primary" /> Histórico de Pontos Extras Aprovados
        </h2>
        <span className="text-xs text-muted-foreground capitalize">{formatMonth(targetMonth)}</span>
      </div>

      <div className="grid grid-cols-3 gap-2 mb-4">
        <div className="rounded-lg bg-success/10 p-3 text-center">
          <p className="text-2xl font-display font-bold text-success">+{totalPts}</p>
          <p className="text-[10px] text-muted-foreground">Pontos no mês</p>
        </div>
        <div className="rounded-lg bg-primary/10 p-3 text-center">
          <p className="text-2xl font-display font-bold text-primary">{totalCount}</p>
          <p className="text-[10px] text-muted-foreground">Atendimentos</p>
        </div>
        <div className="rounded-lg bg-accent/10 p-3 text-center">
          <p className="text-2xl font-display font-bold text-accent">{grouped.length}</p>
          <p className="text-[10px] text-muted-foreground">Técnicos beneficiados</p>
        </div>
      </div>

      {grouped.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-6">
          Nenhum ponto extra aprovado em {formatMonth(targetMonth)}.
        </p>
      ) : (
        <div className="space-y-2">
          {grouped.map(g => {
            const isOpen = !!expanded[g.id];
            return (
              <div key={g.id} className="rounded-lg border bg-muted/20 overflow-hidden">
                <button
                  onClick={() => toggle(g.id)}
                  className="w-full flex items-center justify-between gap-2 p-3 hover:bg-muted/40 transition-colors text-left"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isOpen
                      ? <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
                      : <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />}
                    <TechAvatar techId={g.id} name={g.name} size="xs" />
                    <span className="text-sm font-semibold text-card-foreground truncate">{g.name}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[11px] text-muted-foreground">{g.count} atend.</span>
                    <span className="text-sm font-display font-bold text-success">+{g.total} pts</span>
                  </div>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden border-t border-border"
                    >
                      <div className="p-3 space-y-2">
                        {g.items.map(item => (
                          <div key={item.id} className="rounded border bg-background/50 p-3 text-xs space-y-2">
                            <div className="flex items-start justify-between gap-2 flex-wrap">
                              <div className="flex flex-wrap gap-x-4 gap-y-1">
                                <span className="flex items-center gap-1 text-muted-foreground">
                                  <User className="h-3 w-3" /> <strong className="text-card-foreground">{item.clientName}</strong>
                                </span>
                                {item.clientPhone && (
                                  <span className="flex items-center gap-1 text-muted-foreground">
                                    <Phone className="h-3 w-3" /> {item.clientPhone}
                                  </span>
                                )}
                                <span className="flex items-center gap-1 text-muted-foreground">
                                  <Hash className="h-3 w-3" /> {item.protocol}
                                </span>
                                <span className="flex items-center gap-1 text-muted-foreground">
                                  <Calendar className="h-3 w-3" /> {formatDate(item.serviceDate)}
                                </span>
                              </div>
                              <span className="rounded-full bg-success/10 px-2 py-0.5 text-[11px] font-bold text-success shrink-0">
                                +{item.points} pts
                              </span>
                            </div>
                            <p className="text-card-foreground whitespace-pre-wrap">{item.summary}</p>
                            {item.source === 'manual' ? (
                              <p className="text-[10px] text-muted-foreground">Inserido manualmente no menu Dados.</p>
                            ) : item.reviewedBy && (
                              <p className="text-[10px] text-muted-foreground">
                                Aprovado por <strong>{item.reviewedBy}</strong>
                                {item.reviewedAt && <> em {formatDate(item.reviewedAt)}</>}
                                {item.reviewerNote && <> — “{item.reviewerNote}”</>}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
