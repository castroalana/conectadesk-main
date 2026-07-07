import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, ChevronUp, Users, AlertCircle, Hash, Calendar, User as UserIcon, Phone, ExternalLink, ShieldCheck } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { getChatTicketEffectiveReason } from '@/types';

interface Props {
  month: string;
  techId?: string;          // se omitido, geral
  title?: string;
  minTickets?: number;      // mínimo de retornos para considerar recorrente (default 2)
}

const reasonColor = (reason: string) => {
  const r = reason.toLowerCase();
  if (r.includes('inval')) return 'text-destructive bg-destructive/10';
  if (r.includes('duvid')) return 'text-muted-foreground bg-muted';
  if (r.includes('não resolv') || r.includes('nao resolv')) return 'text-destructive bg-destructive/10';
  if (r.includes('sem retorno')) return 'text-warning bg-warning/10';
  if (r.includes('spam')) return 'text-muted-foreground bg-muted';
  if (r.includes('agendad')) return 'text-accent bg-accent/10';
  if (r.includes('resolv')) return 'text-success bg-success/10';
  return 'text-primary bg-primary/10';
};

export default function RecurrentClientsPanel({ month, techId, title, minTickets = 2 }: Props) {
  const { getRecurrentClients, getChatTickets } = useData();
  const recurrents = getRecurrentClients(month, techId, minTickets);
  const allTickets = getChatTickets(month, techId);
  const [expanded, setExpanded] = useState<string | null>(null);

  if (allTickets.length === 0) {
    return (
      <div className="rounded-xl border bg-card p-5">
        <h3 className="font-display text-sm font-semibold text-card-foreground flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" /> {title || 'Clientes Recorrentes'}
        </h3>
        <p className="text-xs text-muted-foreground mt-2">
          Nenhum ticket capturado neste mês. Importe um arquivo de chat com colunas <strong>Cliente</strong> e <strong>Protocolo</strong> para visualizar recorrências.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h3 className="font-display text-sm font-semibold text-card-foreground flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" />
          {title || 'Clientes Recorrentes'}
          <span className="text-xs font-normal text-muted-foreground">
            ({recurrents.length} cliente{recurrents.length !== 1 ? 's' : ''} · {allTickets.length} tickets)
          </span>
        </h3>
        <Link to={techId ? `/recorrencias?tech=${techId}` : '/recorrencias'}
          className="flex items-center gap-1 text-xs font-medium text-primary hover:text-primary/80 transition-colors">
          Detalhamento completo <ExternalLink className="h-3 w-3" />
        </Link>
      </div>

      {recurrents.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhum cliente com {minTickets}+ retornos neste período. 🎉</p>
      ) : (
        <div className="space-y-2">
          {recurrents.map((rc) => {
            const isOpen = expanded === rc.client;
            const breakdown = Object.entries(rc.closureBreakdown).sort((a, b) => b[1] - a[1]);
            return (
              <div key={rc.client} className="rounded-lg border border-border bg-muted/30 overflow-hidden">
                <button
                  onClick={() => setExpanded(isOpen ? null : rc.client)}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors text-left"
                >
                  <div className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold ${
                    rc.totalTickets >= 4 ? 'bg-destructive/20 text-destructive' :
                    rc.totalTickets >= 3 ? 'bg-warning/20 text-warning' :
                    'bg-primary/20 text-primary'
                  }`}>
                    {rc.totalTickets}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-card-foreground truncate">{rc.client}</p>
                      {rc.contact && (
                        <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                          <Phone className="h-2.5 w-2.5" /> {rc.contact}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {breakdown.slice(0, 3).map(([reason, count]) => (
                        <span key={reason} className={`text-[10px] px-1.5 py-0.5 rounded ${reasonColor(reason)}`}>
                          {reason}: {count}
                        </span>
                      ))}
                      {breakdown.length > 3 && (
                        <span className="text-[10px] text-muted-foreground">+{breakdown.length - 3}</span>
                      )}
                    </div>
                  </div>
                  {!techId && rc.technicians.length > 0 && (
                    <span className="text-[10px] text-muted-foreground hidden sm:block max-w-[120px] truncate">
                      {rc.technicians.join(', ')}
                    </span>
                  )}
                  {isOpen ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                </button>

                <AnimatePresence>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden border-t border-border bg-background"
                    >
                      <div className="p-3 space-y-1.5">
                        {rc.tickets.map((t) => {
                          const effectiveReason = getChatTicketEffectiveReason(t);
                          return (
                          <div key={t.id} className="flex items-center gap-2 rounded-md bg-muted/40 px-3 py-2 text-xs">
                            <Hash className="h-3 w-3 text-muted-foreground shrink-0" />
                            <span className="font-mono text-card-foreground shrink-0">{t.protocol}</span>
                            <span className="text-muted-foreground shrink-0">·</span>
                            <Calendar className="h-3 w-3 text-muted-foreground shrink-0" />
                            <span className="text-muted-foreground shrink-0">{t.date}</span>
                            <span className="text-muted-foreground shrink-0">·</span>
                            <UserIcon className="h-3 w-3 text-muted-foreground shrink-0" />
                            <span className="text-card-foreground truncate">{t.technicianName}</span>
                            {t.auditStatus && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary shrink-0">
                                <ShieldCheck className="h-3 w-3" /> Vistoriado
                              </span>
                            )}
                            <span className={`ml-auto px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 ${reasonColor(effectiveReason)}`}>
                              {effectiveReason}
                            </span>
                            {typeof t.rating === 'number' && (
                              <span className="text-[10px] text-primary shrink-0">★ {t.rating}</span>
                            )}
                          </div>
                          );
                        })}
                        <div className="flex items-start gap-2 mt-2 pt-2 border-t border-border text-[10px] text-muted-foreground">
                          <AlertCircle className="h-3 w-3 mt-0.5 shrink-0" />
                          <p>
                            Use o detalhamento de motivos para distinguir <strong>recorrência real</strong> (não resolvido) de <strong>SPAM</strong>, sem retorno ou múltiplas dúvidas legítimas.
                          </p>
                        </div>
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
