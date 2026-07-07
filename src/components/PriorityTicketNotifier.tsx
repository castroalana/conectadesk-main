import { useEffect, useMemo, useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';

export default function PriorityTicketNotifier() {
  const { user } = useAuth();
  const { getPriorityTickets, acknowledgePriorityTicket } = useData();
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState<Record<string, boolean>>({});

  const ticket = useMemo(() => {
    if (!user || user.role !== 'tecnico') return null;
    return getPriorityTickets({ techId: user.id, status: 'abertos' })
      .find(t => (t.status === 'nao_iniciado' || t.status === 'novo') && !t.acknowledgedAt && !dismissed[t.id]) || null;
  }, [user, getPriorityTickets, dismissed]);

  useEffect(() => {
    if (!ticket) return;
    if (!('Notification' in window)) return;

    const show = () => {
      if (Notification.permission === 'granted') {
        new Notification('Atendimento prioritário', {
          body: `${ticket.clientName}: ${ticket.description}`,
        });
      }
    };

    if (Notification.permission === 'default') {
      Notification.requestPermission().then(permission => {
        if (permission === 'granted') show();
      });
    } else {
      show();
    }
  }, [ticket]);

  if (!ticket) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 w-[min(360px,calc(100vw-2rem))] rounded-lg border border-primary/30 bg-card p-4 shadow-xl">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <BellRing className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-card-foreground">Atendimento prioritário</p>
          <p className="mt-1 text-sm text-card-foreground break-words">{ticket.clientName}</p>
          {ticket.clientPhone && <p className="text-xs text-muted-foreground">{ticket.clientPhone}</p>}
          <p className="mt-2 text-xs text-muted-foreground line-clamp-3">{ticket.description}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={() => {
                acknowledgePriorityTicket(ticket.id);
                navigate('/prioritarios');
              }}
              className="rounded bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
            >
              Abrir
            </button>
            <button
              onClick={() => setDismissed(prev => ({ ...prev, [ticket.id]: true }))}
              className="rounded bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground"
            >
              Depois
            </button>
          </div>
        </div>
        <button
          onClick={() => setDismissed(prev => ({ ...prev, [ticket.id]: true }))}
          className="text-muted-foreground hover:text-foreground"
          aria-label="Fechar notificação"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
