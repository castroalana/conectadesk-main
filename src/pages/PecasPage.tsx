import { useMemo, useState, useRef } from 'react';
import { useData } from '@/contexts/DataContext';
import {
  Package, Wrench, TrendingUp, Search, Filter, X, CheckCircle2, Clock, Truck, PackageOpen,
  ChevronDown, ChevronRight, Boxes, Tag, ShieldCheck, Trophy, EyeOff, Eye, Crown,
} from 'lucide-react';
import { PartTicket } from '@/types';
import TechAvatar from '@/components/TechAvatar';

const STATUS_COMPLETED_KEYS = ['concluido', 'concluído', 'resolvido', 'finalizado', 'fechado', 'done'];

function isCompletedStatus(status: string): boolean {
  const s = (status || '').toLowerCase().trim();
  return STATUS_COMPLETED_KEYS.some(k => s.includes(k));
}

function parseDate(d?: string): Date | null {
  if (!d) return null;
  const iso = new Date(d);
  if (!isNaN(iso.getTime())) return iso;
  const m = d.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{1,2}))?/);
  if (m) {
    const [, dd, mm, yyyy, hh = '0', mi = '0'] = m;
    const year = yyyy.length === 2 ? 2000 + Number(yyyy) : Number(yyyy);
    return new Date(year, Number(mm) - 1, Number(dd), Number(hh), Number(mi));
  }
  // Jira format like "13/ago/25 9:20 AM"
  const months: Record<string, number> = {
    jan: 0, fev: 1, mar: 2, abr: 3, mai: 4, jun: 5,
    jul: 6, ago: 7, set: 8, out: 9, nov: 10, dez: 11,
  };
  const j = d.match(/^(\d{1,2})\/([a-zç]{3})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{1,2}))?/i);
  if (j) {
    const mon = months[j[2].toLowerCase()];
    if (mon !== undefined) {
      const year = j[3].length === 2 ? 2000 + Number(j[3]) : Number(j[3]);
      return new Date(year, mon, Number(j[1]), Number(j[4] || '0'), Number(j[5] || '0'));
    }
  }
  return null;
}

function inMonth(date: Date | null, monthYM: string): boolean {
  if (!date) return false;
  const [y, m] = monthYM.split('-').map(Number);
  return date.getFullYear() === y && date.getMonth() === m - 1;
}

function formatMonthLabel(ym: string): string {
  const MONTHS = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  const m = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!m) return ym;
  return `${MONTHS[parseInt(m[2],10)-1]} de ${m[1]}`;
}

const AVAILABLE_MONTHS = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'];

function CollapsibleCard({
  title, icon: Icon, defaultOpen = true, children, badge, accent = 'primary', id,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultOpen?: boolean;
  children: React.ReactNode;
  badge?: React.ReactNode;
  accent?: 'primary' | 'accent' | 'warning' | 'success';
  id?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const accentClass = {
    primary: 'text-primary',
    accent: 'text-accent',
    warning: 'text-warning',
    success: 'text-success',
  }[accent];
  return (
    <div id={id} className="rounded-xl border bg-card overflow-hidden scroll-mt-4">
      <button
        onClick={() => setOpen(!open)}
        className="w-full px-5 py-3 border-b border-border flex items-center justify-between gap-3 hover:bg-muted/30 transition-colors"
      >
        <div className="flex items-center gap-2">
          <Icon className={`h-4 w-4 ${accentClass}`} />
          <h2 className="font-display text-sm font-semibold text-card-foreground text-left">{title}</h2>
          {badge}
        </div>
        {open ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
      </button>
      {open && <div>{children}</div>}
    </div>
  );
}

export default function PecasPage() {
  const {
    selectedMonth, setSelectedMonth, getTechnicianNames, getPartTickets,
    getPartsRanking, togglePartsRankingExclusion, isExcludedFromPartsRanking,
  } = useData();
  const techs = getTechnicianNames();

  const allTickets = getPartTickets(selectedMonth);

  const detailsRef = useRef<HTMLDivElement>(null);

  // Filtros
  const [statusFilter, setStatusFilter] = useState<string>('todos');
  const [typeFilter, setTypeFilter] = useState<'todos' | 'coleta' | 'envio'>('todos');
  const [techFilter, setTechFilter] = useState<string>('todos');
  const [reasonFilter, setReasonFilter] = useState<string>('todos');
  const [partTypeFilter, setPartTypeFilter] = useState<string>('todos');
  const [warrantyFilter, setWarrantyFilter] = useState<string>('todos');
  const [search, setSearch] = useState('');

  // ===== Métricas baseadas em datas reais =====
  const openedInMonth = useMemo(
    () => allTickets.filter(t => inMonth(parseDate(t.dateOpened), selectedMonth)),
    [allTickets, selectedMonth]
  );
  // "Fechados no mês" = tickets com status concluído cuja dateClosed esteja no mês.
  // Se o ticket não tem dateClosed (Jira nem sempre exporta), usamos dateOpened como
  // fallback para que ele ainda seja contado quando estiver dentro do período.
  const closedInMonth = useMemo(
    () => allTickets.filter(t => {
      if (!isCompletedStatus(t.status)) return false;
      const closed = parseDate(t.dateClosed);
      if (closed) return inMonth(closed, selectedMonth);
      const opened = parseDate(t.dateOpened);
      return opened ? inMonth(opened, selectedMonth) : true;
    }),
    [allTickets, selectedMonth]
  );
  const completedTickets = useMemo(
    () => allTickets.filter(t => isCompletedStatus(t.status)),
    [allTickets]
  );

  const openedColeta = openedInMonth.filter(t => t.type === 'coleta').length;
  const openedEnvio = openedInMonth.filter(t => t.type === 'envio').length;
  const closedColeta = closedInMonth.filter(t => t.type === 'coleta').length;
  const closedEnvio = closedInMonth.filter(t => t.type === 'envio').length;

  // Breakdown por status
  const statusBreakdown = useMemo(() => {
    const map: Record<string, number> = {};
    allTickets.forEach(t => {
      const key = t.status || 'Sem status';
      map[key] = (map[key] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [allTickets]);

  // Tipo de peça (envios) — usando "Peça a Enviar"
  const partTypeBreakdownEnvio = useMemo(() => {
    const map: Record<string, number> = {};
    allTickets.filter(t => t.type === 'envio').forEach(t => {
      const k = (t.partType || 'Não informado').trim() || 'Não informado';
      map[k] = (map[k] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [allTickets]);

  // Tipo de peça (coleta) — usando "Peça Solicitada"
  const partTypeBreakdownColeta = useMemo(() => {
    const map: Record<string, number> = {};
    allTickets.filter(t => t.type === 'coleta').forEach(t => {
      const k = (t.partType || 'Não informado').trim() || 'Não informado';
      map[k] = (map[k] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [allTickets]);

  // Motivo do envio (Venda, Garantia, etc.)
  const reasonBreakdownEnvio = useMemo(() => {
    const map: Record<string, number> = {};
    allTickets.filter(t => t.type === 'envio').forEach(t => {
      const k = (t.reason || 'Não informado').trim() || 'Não informado';
      map[k] = (map[k] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [allTickets]);

  // Status da garantia (coleta reversa)
  const warrantyBreakdown = useMemo(() => {
    const map: Record<string, number> = {};
    allTickets.filter(t => t.type === 'coleta').forEach(t => {
      const k = (t.warrantyStatus || 'Não informado').trim() || 'Não informado';
      map[k] = (map[k] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [allTickets]);

  // Resumão para os cards do topo
  const totalEnvio = allTickets.filter(t => t.type === 'envio').length;
  const totalColeta = allTickets.filter(t => t.type === 'coleta').length;
  const totalVendas = allTickets.filter(t => (t.reason || '').toUpperCase().includes('VENDA')).length;
  const totalGarantiaEnvio = allTickets.filter(t => t.type === 'envio' && (t.reason || '').toUpperCase().includes('GARANTIA')).length;
  const totalEmGarantiaColeta = allTickets.filter(t => t.type === 'coleta' && (t.warrantyStatus || '').toUpperCase().includes('EM GARANTIA') && !(t.warrantyStatus || '').toUpperCase().includes('SEM')).length;
  const totalSemGarantiaColeta = allTickets.filter(t => t.type === 'coleta' && (t.warrantyStatus || '').toUpperCase().includes('SEM GARANTIA')).length;

  // Breakdown detalhado para os cards expansíveis de coleta e envio
  const coletaBreakdown = useMemo(() => {
    const coletas = allTickets.filter(t => t.type === 'coleta');
    const map: Record<string, number> = {};
    coletas.forEach(t => {
      const w = (t.warrantyStatus || '').toUpperCase();
      const r = (t.reason || '').toUpperCase();
      if (w.includes('EM GARANTIA') && !w.includes('SEM')) {
        map['Em garantia'] = (map['Em garantia'] || 0) + 1;
      } else if (w.includes('SEM GARANTIA')) {
        map['Sem garantia'] = (map['Sem garantia'] || 0) + 1;
      }
      if (r.includes('REPARO')) map['Reparo'] = (map['Reparo'] || 0) + 1;
      else if (r.includes('ENVIO') && r.includes('PEÇA')) map['Envio peça nova'] = (map['Envio peça nova'] || 0) + 1;
      else if (r) map[t.reason!] = (map[t.reason!] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [allTickets]);

  const envioBreakdown = useMemo(() => {
    const envios = allTickets.filter(t => t.type === 'envio');
    const map: Record<string, number> = {};
    envios.forEach(t => {
      const r = (t.reason || 'Não informado').toUpperCase();
      if (r.includes('VENDA')) map['Venda'] = (map['Venda'] || 0) + 1;
      else if (r.includes('NOVA') && r.includes('GARANTIA')) map['Nova peça em garantia'] = (map['Nova peça em garantia'] || 0) + 1;
      else if (r.includes('REPARO') && r.includes('SEM') && r.includes('GARANTIA')) map['Reparo sem garantia'] = (map['Reparo sem garantia'] || 0) + 1;
      else if (r.includes('REPARO') && r.includes('GARANTIA')) map['Reparo em garantia'] = (map['Reparo em garantia'] || 0) + 1;
      else if (r.includes('GARANTIA')) map['Garantia'] = (map['Garantia'] || 0) + 1;
      else map[t.reason || 'Não informado'] = (map[t.reason || 'Não informado'] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [allTickets]);

  // Tickets filtrados (para a tabela)
  const filteredTickets = useMemo(() => {
    return allTickets.filter(t => {
      if (statusFilter !== 'todos' && t.status !== statusFilter) return false;
      if (typeFilter !== 'todos' && t.type !== typeFilter) return false;
      if (techFilter !== 'todos' && t.technicianId !== techFilter) return false;
      if (reasonFilter !== 'todos' && (t.reason || 'Não informado') !== reasonFilter) return false;
      if (partTypeFilter !== 'todos' && (t.partType || 'Não informado') !== partTypeFilter) return false;
      if (warrantyFilter !== 'todos' && (t.warrantyStatus || 'Não informado') !== warrantyFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        if (
          !t.protocol.toLowerCase().includes(q)
          && !t.technicianName.toLowerCase().includes(q)
          && !(t.reason || '').toLowerCase().includes(q)
          && !(t.partType || '').toLowerCase().includes(q)
          && !(t.client || '').toLowerCase().includes(q)
        ) return false;
      }
      return true;
    });
  }, [allTickets, statusFilter, typeFilter, techFilter, reasonFilter, partTypeFilter, warrantyFilter, search]);

  // ===== Ranking real (pontos do Jira) =====
  const partsRanking = getPartsRanking(selectedMonth);
  const visibleRanking = partsRanking.filter(r => !r.excluded);
  const topTech = visibleRanking[0];

  // Produtividade detalhada por técnico — separa coleta x envio com sub-categorias
  const techProductivity = useMemo(() => {
    return techs.map(t => {
      const techTickets = allTickets.filter(x => x.technicianId === t.id);
      const coletaTickets = techTickets.filter(x => x.type === 'coleta');
      const envioTickets = techTickets.filter(x => x.type === 'envio');

      const coletaEmGarantia = coletaTickets.filter(x => {
        const w = (x.warrantyStatus || '').toUpperCase();
        return w.includes('EM GARANTIA') && !w.includes('SEM');
      }).length;
      const coletaSemGarantia = coletaTickets.filter(x => (x.warrantyStatus || '').toUpperCase().includes('SEM GARANTIA')).length;
      const coletaReparo = coletaTickets.filter(x => (x.reason || '').toUpperCase().includes('REPARO')).length;

      const envioVenda = envioTickets.filter(x => (x.reason || '').toUpperCase().includes('VENDA')).length;
      const envioGarantia = envioTickets.filter(x => (x.reason || '').toUpperCase().includes('GARANTIA')).length;
      const envioReparoSemGarantia = envioTickets.filter(x => {
        const r = (x.reason || '').toUpperCase();
        return r.includes('REPARO') && r.includes('SEM') && r.includes('GARANTIA');
      }).length;

      return {
        ...t,
        total: techTickets.length,
        coleta: coletaTickets.length,
        envio: envioTickets.length,
        coletaEmGarantia,
        coletaSemGarantia,
        coletaReparo,
        envioVenda,
        envioGarantia,
        envioReparoSemGarantia,
        venda: envioVenda,
        garantia: envioGarantia + coletaEmGarantia,
      };
    }).filter(r => r.total > 0).sort((a, b) => b.total - a.total);
  }, [techs, allTickets]);

  const clearFilters = () => {
    setStatusFilter('todos');
    setTypeFilter('todos');
    setTechFilter('todos');
    setReasonFilter('todos');
    setPartTypeFilter('todos');
    setWarrantyFilter('todos');
    setSearch('');
  };

  const hasActiveFilters =
    statusFilter !== 'todos' || typeFilter !== 'todos' || techFilter !== 'todos'
    || reasonFilter !== 'todos' || partTypeFilter !== 'todos' || warrantyFilter !== 'todos'
    || search !== '';

  const scrollTo = (id: string, applyFilter?: () => void) => {
    if (applyFilter) applyFilter();
    setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground flex items-center gap-2">
            <Package className="h-6 w-6 text-accent" /> Peças — Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            Resumo no topo · Detalhamento ao final · Clique nos cards para filtrar
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-muted-foreground">Mês:</label>
          <select
            value={selectedMonth}
            onChange={e => setSelectedMonth(e.target.value)}
            className="rounded-lg border border-input bg-background px-3 py-1.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring capitalize"
          >
            {AVAILABLE_MONTHS.map(m => (
              <option key={m} value={m} className="capitalize">{formatMonthLabel(m)}</option>
            ))}
          </select>
        </div>
      </div>

      {/* ============ DASHBOARD — RESUMO ============ */}

      {/* Linha 1: Volume geral */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <BigStat
          label="Total de chamados"
          value={allTickets.length}
          sub={`${completedTickets.length} concluídos`}
          icon={Package}
          accent="primary"
          onClick={() => scrollTo('lista-chamados', clearFilters)}
        />
        <BigStat
          label="Abertos no mês"
          value={openedInMonth.length}
          sub={`${openedColeta} coleta · ${openedEnvio} envio`}
          icon={PackageOpen}
          accent="warning"
        />
        <BigStat
          label="Fechados no mês"
          value={closedInMonth.length}
          sub={`${closedColeta} coleta · ${closedEnvio} envio`}
          icon={Truck}
          accent="accent"
        />
        <BigStat
          label="Concluídos (total)"
          value={completedTickets.length}
          sub="Status final"
          icon={CheckCircle2}
          accent="success"
          onClick={() => scrollTo('lista-chamados', () => { clearFilters(); setStatusFilter(statusBreakdown.find(([s]) => isCompletedStatus(s))?.[0] || 'todos'); })}
        />
      </div>

      {/* Linha 1.5: Coleta x Envio expansíveis com breakdown */}
      <div className="grid gap-3 lg:grid-cols-2">
        <ExpandableTypeCard
          label="Chamados de coleta (CDP)"
          value={totalColeta}
          icon={PackageOpen}
          accent="accent"
          breakdown={coletaBreakdown}
          onItemClick={(k) => {
            clearFilters();
            setTypeFilter('coleta');
            const lower = k.toLowerCase();
            if (lower.includes('em garantia') && !lower.includes('sem')) {
              const w = warrantyBreakdown.find(([x]) => x.toUpperCase().includes('EM GARANTIA') && !x.toUpperCase().includes('SEM'))?.[0];
              if (w) setWarrantyFilter(w);
            } else if (lower.includes('sem garantia')) {
              const w = warrantyBreakdown.find(([x]) => x.toUpperCase().includes('SEM GARANTIA'))?.[0];
              if (w) setWarrantyFilter(w);
            }
            scrollTo('lista-chamados');
          }}
        />
        <ExpandableTypeCard
          label="Chamados de envio (EDP)"
          value={totalEnvio}
          icon={Truck}
          accent="warning"
          breakdown={envioBreakdown}
          onItemClick={(k) => {
            clearFilters();
            setTypeFilter('envio');
            const r = reasonBreakdownEnvio.find(([x]) => x.toLowerCase().includes(k.toLowerCase().split(' ')[0]))?.[0];
            if (r) setReasonFilter(r);
            scrollTo('lista-chamados');
          }}
        />
      </div>

      {/* Linha 2: Categorias chave (motivos & garantias) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <BigStat
          label="Vendas"
          value={totalVendas}
          sub="Envio para venda"
          icon={Tag}
          accent="primary"
          onClick={() => scrollTo('motivo-envio', () => {
            clearFilters();
            const venda = reasonBreakdownEnvio.find(([k]) => k.toUpperCase().includes('VENDA'))?.[0];
            if (venda) { setReasonFilter(venda); setTypeFilter('envio'); }
          })}
        />
        <BigStat
          label="Envio em garantia"
          value={totalGarantiaEnvio}
          sub="Reparo / nova peça"
          icon={ShieldCheck}
          accent="success"
          onClick={() => scrollTo('motivo-envio', () => {
            clearFilters();
            setTypeFilter('envio');
          })}
        />
        <BigStat
          label="Coleta em garantia"
          value={totalEmGarantiaColeta}
          sub="Reversa em garantia"
          icon={ShieldCheck}
          accent="success"
          onClick={() => scrollTo('garantia-coleta', () => {
            clearFilters();
            const k = warrantyBreakdown.find(([w]) => w.toUpperCase().includes('EM GARANTIA') && !w.toUpperCase().includes('SEM'))?.[0];
            if (k) { setWarrantyFilter(k); setTypeFilter('coleta'); }
          })}
        />
        <BigStat
          label="Coleta sem garantia"
          value={totalSemGarantiaColeta}
          sub="Reversa fora de garantia"
          icon={ShieldCheck}
          accent="warning"
          onClick={() => scrollTo('garantia-coleta', () => {
            clearFilters();
            const k = warrantyBreakdown.find(([w]) => w.toUpperCase().includes('SEM GARANTIA'))?.[0];
            if (k) { setWarrantyFilter(k); setTypeFilter('coleta'); }
          })}
        />
      </div>

      {/* Top técnico + produtividade */}
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="rounded-xl border bg-card p-5 lg:col-span-1">
          <div className="flex items-center gap-2 mb-3">
            <Crown className="h-4 w-4 text-warning" />
            <h3 className="font-display text-sm font-semibold text-card-foreground">Top Técnico (pontuação)</h3>
          </div>
          {topTech ? (
            <div>
              <div className="flex items-center gap-3">
                <TechAvatar techId={topTech.id} name={topTech.name} size="md" />
                <p className="font-display text-xl font-bold text-foreground">{topTech.name}</p>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {topTech.totalTickets} chamados · {topTech.coletaTickets} coleta · {topTech.envioTickets} envio
              </p>
              <p className="font-display text-2xl font-bold text-primary mt-2">{topTech.totalPts} <span className="text-xs font-normal text-muted-foreground">pts</span></p>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Sem dados de pontuação importados.</p>
          )}
        </div>

        <div className="rounded-xl border bg-card p-5 lg:col-span-2">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="h-4 w-4 text-primary" />
            <h3 className="font-display text-sm font-semibold text-card-foreground">Produtividade — Top 5 técnicos</h3>
          </div>
          {techProductivity.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhum chamado importado para este mês.</p>
          ) : (
            <div className="space-y-2">
              {techProductivity.slice(0, 5).map(t => (
                <div key={t.id} className="flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <TechAvatar techId={t.id} name={t.name} size="xs" />
                    <span className="font-medium text-card-foreground truncate">{t.name}</span>
                  </div>
                  <span className="text-accent">{t.coleta} coleta</span>
                  <span className="text-warning">{t.envio} envio</span>
                  <span className="text-primary">{t.venda} venda</span>
                  <span className="text-success">{t.garantia} garantia</span>
                  <span className="font-display font-bold text-foreground w-8 text-right">{t.total}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Produtividade detalhada por técnico (coleta vs envio com sub-categorias) */}
      <CollapsibleCard
        title="Produtividade detalhada por técnico"
        icon={TrendingUp}
        accent="primary"
        defaultOpen={false}
        badge={<span className="text-[10px] text-muted-foreground">({techProductivity.length} técnicos)</span>}
      >
        {techProductivity.length === 0 ? (
          <p className="p-8 text-sm text-muted-foreground text-center">Nenhum chamado importado para este mês.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/30 text-[10px] uppercase tracking-wider text-muted-foreground">
                <tr className="text-left">
                  <th className="px-4 py-2 font-medium">Técnico</th>
                  <th className="px-3 py-2 font-medium text-right">Coleta total</th>
                  <th className="px-3 py-2 font-medium text-right text-success">Em garantia</th>
                  <th className="px-3 py-2 font-medium text-right text-warning">Sem garantia</th>
                  <th className="px-3 py-2 font-medium text-right text-accent">Reparo</th>
                  <th className="px-3 py-2 font-medium text-right border-l border-border/40">Envio total</th>
                  <th className="px-3 py-2 font-medium text-right text-primary">Venda</th>
                  <th className="px-3 py-2 font-medium text-right text-success">Garantia</th>
                  <th className="px-3 py-2 font-medium text-right text-warning">Reparo s/ garantia</th>
                  <th className="px-3 py-2 font-medium text-right border-l border-border/40">Total</th>
                </tr>
              </thead>
              <tbody>
                {techProductivity.map(t => (
                  <tr key={t.id} className="border-t border-border/40 hover:bg-muted/20">
                    <td className="px-4 py-2 font-medium text-card-foreground">
                      <div className="flex items-center gap-2"><TechAvatar techId={t.id} name={t.name} size="xs" /><span>{t.name}</span></div>
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-accent">{t.coleta}</td>
                    <td className="px-3 py-2 text-right text-success">{t.coletaEmGarantia}</td>
                    <td className="px-3 py-2 text-right text-warning">{t.coletaSemGarantia}</td>
                    <td className="px-3 py-2 text-right text-accent">{t.coletaReparo}</td>
                    <td className="px-3 py-2 text-right font-semibold text-warning border-l border-border/40">{t.envio}</td>
                    <td className="px-3 py-2 text-right text-primary">{t.envioVenda}</td>
                    <td className="px-3 py-2 text-right text-success">{t.envioGarantia}</td>
                    <td className="px-3 py-2 text-right text-warning">{t.envioReparoSemGarantia}</td>
                    <td className="px-3 py-2 text-right font-display font-bold text-foreground border-l border-border/40">{t.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CollapsibleCard>

      {/* ============ DETALHAMENTO ============ */}
      <div ref={detailsRef} className="pt-4 border-t border-border/40">
        <h2 className="font-display text-lg font-semibold text-foreground mb-3 flex items-center gap-2">
          <Filter className="h-5 w-5 text-muted-foreground" /> Detalhamento
        </h2>
      </div>

      {/* Status Jira */}
      {statusBreakdown.length > 0 && (
        <CollapsibleCard
          id="status-jira"
          title="Chamados por status (Jira)"
          icon={Clock}
          accent="primary"
          badge={<span className="text-[10px] text-muted-foreground">({statusBreakdown.length})</span>}
        >
          <div className="p-5">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {statusBreakdown.map(([status, count]) => {
                const active = statusFilter === status;
                return (
                  <button
                    key={status}
                    onClick={() => {
                      setStatusFilter(active ? 'todos' : status);
                      scrollTo('lista-chamados');
                    }}
                    className={`text-left rounded-lg border px-3 py-2.5 transition-all hover:border-primary/40 ${
                      active ? 'border-primary bg-primary/10' : 'border-border bg-muted/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-card-foreground truncate">{status}</span>
                      <span className={`font-display text-base font-bold ${active ? 'text-primary' : 'text-foreground'}`}>{count}</span>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] text-muted-foreground mt-2">💡 Clique em um status para filtrar a lista de chamados.</p>
          </div>
        </CollapsibleCard>
      )}

      {/* Tipo de peça — ENVIO */}
      <CollapsibleCard
        id="pecas-envio"
        title="Peças enviadas — por tipo (Peça a Enviar)"
        icon={Boxes}
        accent="warning"
        badge={<span className="text-[10px] text-muted-foreground">({partTypeBreakdownEnvio.reduce((s, [, c]) => s + c, 0)} chamados)</span>}
      >
        <FilterableBreakdown
          items={partTypeBreakdownEnvio}
          activeKey={partTypeFilter}
          onSelect={(k) => {
            setPartTypeFilter(partTypeFilter === k ? 'todos' : k);
            setTypeFilter('envio');
            scrollTo('lista-chamados');
          }}
          accent="warning"
          emptyMsg="Nenhuma peça enviada importada. Confira se o arquivo do Jira tem a coluna 'Peça a Enviar'."
          searchPlaceholder="Buscar peça..."
        />
      </CollapsibleCard>

      {/* Tipo de peça — COLETA */}
      <CollapsibleCard
        id="pecas-coleta"
        title="Peças coletadas — por tipo (Peça Solicitada)"
        icon={Boxes}
        accent="accent"
        badge={<span className="text-[10px] text-muted-foreground">({partTypeBreakdownColeta.reduce((s, [, c]) => s + c, 0)} chamados)</span>}
      >
        <FilterableBreakdown
          items={partTypeBreakdownColeta}
          activeKey={partTypeFilter}
          onSelect={(k) => {
            setPartTypeFilter(partTypeFilter === k ? 'todos' : k);
            setTypeFilter('coleta');
            scrollTo('lista-chamados');
          }}
          accent="accent"
          emptyMsg="Nenhuma peça coletada importada. Confira se o arquivo do Jira tem a coluna 'Peça Solicitada'."
          searchPlaceholder="Buscar peça..."
        />
      </CollapsibleCard>

      {/* Motivo de envio */}
      <CollapsibleCard
        id="motivo-envio"
        title="Motivo do envio (Venda, Reparo, Garantia…)"
        icon={Tag}
        accent="primary"
        badge={<span className="text-[10px] text-muted-foreground">({reasonBreakdownEnvio.length} motivos)</span>}
      >
        <FilterableBreakdown
          items={reasonBreakdownEnvio}
          activeKey={reasonFilter}
          onSelect={(k) => {
            setReasonFilter(reasonFilter === k ? 'todos' : k);
            setTypeFilter('envio');
            scrollTo('lista-chamados');
          }}
          accent="primary"
          emptyMsg="Nenhum motivo de envio importado. Confira a coluna 'Motivo do Envio' no Jira."
        />
      </CollapsibleCard>

      {/* Garantia (coleta reversa) */}
      <CollapsibleCard
        id="garantia-coleta"
        title="Coleta reversa — Status da garantia"
        icon={ShieldCheck}
        accent="success"
        badge={<span className="text-[10px] text-muted-foreground">({warrantyBreakdown.reduce((s, [, c]) => s + c, 0)} coletas)</span>}
      >
        <FilterableBreakdown
          items={warrantyBreakdown}
          activeKey={warrantyFilter}
          onSelect={(k) => {
            setWarrantyFilter(warrantyFilter === k ? 'todos' : k);
            setTypeFilter('coleta');
            scrollTo('lista-chamados');
          }}
          accent="success"
          emptyMsg="Nenhum status de garantia importado. Confira a coluna 'Status da Garantia' no arquivo de coleta."
        />
      </CollapsibleCard>

      {/* Lista de chamados */}
      <CollapsibleCard
        id="lista-chamados"
        title={`Lista de chamados (${filteredTickets.length})`}
        icon={Filter}
        accent="primary"
        defaultOpen={false}
        badge={hasActiveFilters ? (
          <button
            onClick={(e) => { e.stopPropagation(); clearFilters(); }}
            className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-destructive transition-colors ml-2"
          >
            <X className="h-3 w-3" /> Limpar filtros
          </button>
        ) : undefined}
      >
        <div className="px-5 py-3 border-b border-border bg-muted/20 flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              type="text"
              placeholder="Buscar por chamado, técnico, motivo, peça, cliente..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full rounded-lg border border-input bg-background pl-7 pr-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <select value={typeFilter} onChange={e => setTypeFilter(e.target.value as 'todos' | 'coleta' | 'envio')}
            className="rounded-lg border border-input bg-background px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
            <option value="todos">Todos os tipos</option>
            <option value="coleta">Coleta</option>
            <option value="envio">Envio</option>
          </select>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
            className="rounded-lg border border-input bg-background px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
            <option value="todos">Todos os status</option>
            {statusBreakdown.map(([s]) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select value={techFilter} onChange={e => setTechFilter(e.target.value)}
            className="rounded-lg border border-input bg-background px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
            <option value="todos">Todos os técnicos</option>
            {techs.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <select value={reasonFilter} onChange={e => setReasonFilter(e.target.value)}
            className="rounded-lg border border-input bg-background px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
            <option value="todos">Todos os motivos</option>
            {reasonBreakdownEnvio.map(([r]) => <option key={r} value={r}>{r}</option>)}
          </select>
          <select value={partTypeFilter} onChange={e => setPartTypeFilter(e.target.value)}
            className="rounded-lg border border-input bg-background px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
            <option value="todos">Todas as peças</option>
            {[...new Set([...partTypeBreakdownEnvio, ...partTypeBreakdownColeta].map(([k]) => k))].map(p => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <select value={warrantyFilter} onChange={e => setWarrantyFilter(e.target.value)}
            className="rounded-lg border border-input bg-background px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
            <option value="todos">Todas garantias</option>
            {warrantyBreakdown.map(([w]) => <option key={w} value={w}>{w}</option>)}
          </select>
        </div>

        {filteredTickets.length === 0 ? (
          <p className="p-8 text-sm text-muted-foreground text-center">
            {allTickets.length === 0
              ? 'Nenhum chamado de peça importado para este mês. Faça upload do arquivo do Jira na aba Dados.'
              : 'Nenhum chamado corresponde aos filtros aplicados.'}
          </p>
        ) : (
          <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/30 sticky top-0 text-[10px] uppercase tracking-wider text-muted-foreground">
                <tr className="text-left">
                  <th className="px-4 py-2 font-medium">Chamado</th>
                  <th className="px-3 py-2 font-medium">Tipo</th>
                  <th className="px-3 py-2 font-medium">Técnico</th>
                  <th className="px-3 py-2 font-medium">Peça</th>
                  <th className="px-3 py-2 font-medium">Motivo</th>
                  <th className="px-3 py-2 font-medium">Garantia</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Aberto</th>
                  <th className="px-3 py-2 font-medium">Fechado</th>
                </tr>
              </thead>
              <tbody>
                {filteredTickets.map(t => <TicketRow key={t.id} ticket={t} />)}
              </tbody>
            </table>
          </div>
        )}
      </CollapsibleCard>

      {/* Ranking por técnico (pontos REAIS) */}
      <CollapsibleCard
        id="ranking-pecas"
        title="Ranking de Peças por Técnico"
        icon={Trophy}
        accent="primary"
        badge={topTech ? <span className="text-[10px] text-muted-foreground">Top: {topTech.name}</span> : undefined}
      >
        {partsRanking.length === 0 ? (
          <p className="p-8 text-sm text-muted-foreground text-center">Nenhum técnico ativo cadastrado.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/30 text-[10px] uppercase tracking-wider text-muted-foreground">
                <tr className="text-left">
                  <th className="px-4 py-2 font-medium">#</th>
                  <th className="px-3 py-2 font-medium">Técnico</th>
                  <th className="px-3 py-2 font-medium text-right">Coleta (chamados / pts)</th>
                  <th className="px-3 py-2 font-medium text-right">Envio (chamados / pts)</th>
                  <th className="px-3 py-2 font-medium text-right">Total chamados</th>
                  <th className="px-3 py-2 font-medium text-right">Pontos</th>
                  <th className="px-3 py-2 font-medium text-center">Ações</th>
                </tr>
              </thead>
              <tbody>
                {partsRanking.map((r, i) => (
                  <tr
                    key={r.id}
                    className={`border-t border-border/40 hover:bg-muted/20 ${r.excluded ? 'opacity-50' : ''}`}
                  >
                    <td className="px-4 py-2 font-mono text-muted-foreground">{r.excluded ? '—' : i + 1}</td>
                    <td className="px-3 py-2 font-medium text-card-foreground">
                      <div className="flex items-center gap-2"><TechAvatar techId={r.id} name={r.name} size="xs" /><span>{r.name}</span></div>
                    </td>
                    <td className="px-3 py-2 text-right text-accent">
                      {r.coletaTickets} <span className="text-[10px] text-muted-foreground">({r.coletaPts}pts)</span>
                    </td>
                    <td className="px-3 py-2 text-right text-warning">
                      {r.envioTickets} <span className="text-[10px] text-muted-foreground">({r.envioPts}pts)</span>
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-card-foreground">{r.totalTickets}</td>
                    <td className="px-3 py-2 text-right font-display font-bold text-primary">{r.totalPts}</td>
                    <td className="px-3 py-2 text-center">
                      <button
                        onClick={() => togglePartsRankingExclusion(r.id)}
                        title={r.excluded ? 'Incluir no ranking' : 'Remover do ranking'}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] transition-colors ${
                          r.excluded
                            ? 'bg-success/10 text-success hover:bg-success/20'
                            : 'bg-muted text-muted-foreground hover:bg-destructive/15 hover:text-destructive'
                        }`}
                      >
                        {r.excluded ? <><Eye className="h-3 w-3" /> Incluir</> : <><EyeOff className="h-3 w-3" /> Remover</>}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CollapsibleCard>

      <div className="rounded-xl border border-dashed border-border bg-muted/20 p-5">
        <h3 className="font-display text-sm font-semibold text-card-foreground mb-2 flex items-center gap-2">
          <Wrench className="h-4 w-4 text-muted-foreground" /> Dica
        </h3>
        <p className="text-xs text-muted-foreground">
          Os campos de <strong>Peça a Enviar</strong> (envio), <strong>Peça Solicitada</strong> (coleta),
          <strong> Motivo do Envio</strong> e <strong>Status da Garantia</strong> são lidos como campos
          personalizados do Jira. Os pontos somam <strong>Pontuação 1 + 2 + 3 + 4</strong> de cada chamado.
        </p>
      </div>
    </div>
  );
}

function BigStat({
  label, value, sub, icon: Icon, accent, onClick,
}: {
  label: string;
  value: number;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: 'primary' | 'accent' | 'warning' | 'success';
  onClick?: () => void;
}) {
  const accentMap = {
    primary: 'text-primary bg-primary/10',
    accent: 'text-accent bg-accent/10',
    warning: 'text-warning bg-warning/10',
    success: 'text-success bg-success/10',
  }[accent];
  const Wrapper: any = onClick ? 'button' : 'div';
  return (
    <Wrapper
      onClick={onClick}
      className={`h-full text-left flex flex-col rounded-xl border bg-card p-4 transition-all ${
        onClick ? 'hover:border-primary/40 hover:shadow-lg cursor-pointer' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3 flex-1">
        <div className="flex flex-col flex-1 min-w-0">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{label}</p>
          <p className="mt-2 font-display text-2xl font-bold text-foreground">{value}</p>
          {sub && <p className="mt-auto pt-1 text-[11px] text-muted-foreground">{sub}</p>}
        </div>
        <div className={`rounded-lg p-2.5 shrink-0 ${accentMap}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </Wrapper>
  );
}

function FilterableBreakdown({
  items, activeKey, onSelect, accent, emptyMsg, searchPlaceholder = 'Buscar...',
}: {
  items: [string, number][];
  activeKey: string;
  onSelect: (key: string) => void;
  accent: 'primary' | 'accent' | 'warning' | 'success';
  emptyMsg: string;
  searchPlaceholder?: string;
}) {
  const [q, setQ] = useState('');
  const accentBorder = {
    primary: 'border-primary bg-primary/10 text-primary',
    accent: 'border-accent bg-accent/10 text-accent',
    warning: 'border-warning bg-warning/10 text-warning',
    success: 'border-success bg-success/10 text-success',
  }[accent];
  const allEmpty = items.length === 0 || (items.length === 1 && items[0][0] === 'Não informado');
  if (allEmpty) {
    return <p className="p-8 text-xs text-muted-foreground text-center">{emptyMsg}</p>;
  }
  const filtered = q
    ? items.filter(([k]) => k.toLowerCase().includes(q.toLowerCase()))
    : items;
  return (
    <div className="p-5 space-y-3">
      <div className="relative max-w-xs">
        <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
        <input
          type="text"
          placeholder={searchPlaceholder}
          value={q}
          onChange={e => setQ(e.target.value)}
          className="w-full rounded-lg border border-input bg-background pl-7 pr-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map(([key, count]) => {
          const active = activeKey === key;
          return (
            <button
              key={key}
              onClick={() => onSelect(key)}
              className={`text-left rounded-lg border px-3 py-2.5 transition-all hover:border-primary/40 ${
                active ? accentBorder : 'border-border bg-muted/30'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-card-foreground truncate" title={key}>{key}</span>
                <span className={`font-display text-base font-bold shrink-0 ${active ? '' : 'text-foreground'}`}>{count}</span>
              </div>
            </button>
          );
        })}
      </div>
      <p className="text-[10px] text-muted-foreground">💡 Clique para filtrar a lista de chamados abaixo.</p>
    </div>
  );
}

function TicketRow({ ticket }: { ticket: PartTicket }) {
  const completed = isCompletedStatus(ticket.status);
  const opened = parseDate(ticket.dateOpened);
  const closed = parseDate(ticket.dateClosed);
  return (
    <tr className="border-t border-border/40 hover:bg-muted/20">
      <td className="px-4 py-2 font-mono text-[11px] text-card-foreground">{ticket.protocol}</td>
      <td className="px-3 py-2">
        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${
          ticket.type === 'coleta' ? 'bg-accent/15 text-accent' : 'bg-warning/15 text-warning'
        }`}>
          {ticket.type}
        </span>
      </td>
      <td className="px-3 py-2 text-card-foreground">{ticket.technicianName}</td>
      <td className="px-3 py-2 text-muted-foreground max-w-[200px] truncate" title={ticket.partType || ''}>{ticket.partType || '—'}</td>
      <td className="px-3 py-2 text-muted-foreground">{ticket.reason || '—'}</td>
      <td className="px-3 py-2 text-muted-foreground">{ticket.warrantyStatus || '—'}</td>
      <td className="px-3 py-2">
        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${
          completed ? 'bg-success/15 text-success' : 'bg-muted text-muted-foreground'
        }`}>
          {ticket.status}
        </span>
      </td>
      <td className="px-3 py-2 text-muted-foreground">{opened ? opened.toLocaleDateString('pt-BR') : '—'}</td>
      <td className="px-3 py-2 text-muted-foreground">{closed ? closed.toLocaleDateString('pt-BR') : '—'}</td>
    </tr>
  );
}

function ExpandableTypeCard({
  label, value, icon: Icon, accent, breakdown, onItemClick,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  accent: 'primary' | 'accent' | 'warning' | 'success';
  breakdown: [string, number][];
  onItemClick?: (key: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const accentMap = {
    primary: 'text-primary bg-primary/10',
    accent: 'text-accent bg-accent/10',
    warning: 'text-warning bg-warning/10',
    success: 'text-success bg-success/10',
  }[accent];
  return (
    <div className="rounded-xl border bg-card overflow-hidden transition-all hover:shadow-md">
      <button
        onClick={() => setOpen(!open)}
        className="w-full p-4 flex items-start justify-between gap-3 text-left hover:bg-muted/20 transition-colors"
      >
        <div className="flex flex-col flex-1 min-w-0">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{label}</p>
          <p className="mt-2 font-display text-2xl font-bold text-foreground">{value}</p>
          <p className="mt-1 text-[11px] text-muted-foreground flex items-center gap-1">
            {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            {open ? 'Recolher' : 'Clique para ver detalhes'}
          </p>
        </div>
        <div className={`rounded-lg p-2.5 shrink-0 ${accentMap}`}>
          <Icon className="h-5 w-5" />
        </div>
      </button>
      {open && (
        <div className="border-t border-border/40 p-4 bg-muted/10">
          {breakdown.length === 0 ? (
            <p className="text-xs text-muted-foreground">Sem dados de motivo importados.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {breakdown.map(([k, c]) => (
                <button
                  key={k}
                  onClick={() => onItemClick?.(k)}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-left transition-all hover:border-primary/40 hover:shadow-sm"
                >
                  <span className="text-xs text-card-foreground truncate">{k}</span>
                  <span className="font-display text-sm font-bold text-foreground shrink-0">{c}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
