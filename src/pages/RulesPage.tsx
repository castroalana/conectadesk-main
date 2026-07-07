import { BookOpen, Calculator, Trophy, BarChart3, AlertTriangle, Target, MessageSquare, Shield } from 'lucide-react';

const sections = [
  {
    icon: Calculator,
    title: 'Pontuação Bruta',
    content: [
      'A pontuação é composta por: Atendimentos válidos (chats Resolvidos) + Peças (coleta + envio) + Extras + Bônus + Ajustes manuais.',
      'Cada chamado de peças tem 4 pontuações de coleta e 3 de envio importadas do Jira.',
      'Atendimentos extras (pedidos aprovados de ponto extra) somam à pontuação.',
      'Bônus automáticos (Extra NPS, Extra Tickets Resolvidos e Extra Tickets Atendidos) são calculados pelo sistema e detalhados abaixo.',
      'Fórmula: Pontuação Bruta = Chats Resolvidos + Peças + Extras + Bônus + Ajustes',
    ],
  },
  {
    icon: MessageSquare,
    title: 'Extra NPS — Bônus semanal por satisfação do cliente',
    content: [
      'Calculado automaticamente toda semana com base no NPS (Nota Cliente / 5 × 100).',
      'Quando a semana tem chats mas ainda não recebeu avaliações, o NPS inicial é 100%.',
      'NPS ≥ 95% → +300 pontos',
      'NPS ≥ 90% → +200 pontos',
      'NPS ≥ 85% → +100 pontos',
      'NPS < 85% → 0 pontos',
      'Aparece em cada semana no detalhamento (Dashboard, Ranking e Perfil do Técnico).',
    ],
  },
  {
    icon: BarChart3,
    title: 'Extra Tickets Atendidos — Bônus semanal por volume',
    content: [
      'Premia o volume total de atendimentos no chat por semana.',
      'Conta: Resolvidos + Não Resolvidos + Agendados (Sem Retorno NÃO entra).',
      '60 a 101 atendimentos → +100 pontos',
      '102 a 149 atendimentos → +200 pontos',
      '150+ atendimentos → +300 pontos',
      'Abaixo de 60 → 0 pontos.',
    ],
  },
  {
    icon: Trophy,
    title: 'Extra Tickets Resolvidos — Bônus mensal de ranking',
    content: [
      'Premia quem mais resolveu chats no mês — APENAS no próprio mês vigente.',
      'Pago uma única vez por mês, no último dia útil do mês (segunda a sexta), a partir das 20h (horário de Brasília — fim do expediente).',
      'Encerramento manual: o administrador pode encerrar o mês a qualquer momento pelo botão "Encerrar mês" no Ranking, antecipando o pagamento do bônus.',
      '1º lugar em chats resolvidos → +300 pontos 🥇',
      '2º lugar → +200 pontos 🥈',
      '3º lugar → +100 pontos 🥉',
      'Do 4º até o penúltimo → +25 pontos 🏅',
      'Último colocado → 0 pontos',
    ],
  },
  {
    icon: Shield,
    title: 'Qualidade do Atendimento',
    content: [
      'Combina a satisfação do cliente (NPS do chat) com a recorrência do ranking.',
      'NPS (%) = (Nota do Cliente / 5) × 100',
      'Qualidade Atendimento = (NPS + (100 − Recorrência Ranking)) / 2',
      'Alto NPS com baixa recorrência = melhor qualidade.',
      'Detalhamento por técnico disponível na aba "Qualidades" dentro do perfil em /tecnicos.',
    ],
  },
  {
    icon: Trophy,
    title: 'Ranking',
    content: [
      'Calculado automaticamente com base na Pontuação Final.',
      'Pontuação Final = Pontuação Bruta × Fator de Qualidade.',
      'Fator de Qualidade = (Qualidade / 100) × (1 − Recorrência/100).',
      'Bonificação financeira: 1º R$1.000 | 2º R$500 | 3º R$300.',
    ],
  },
  {
    icon: AlertTriangle,
    title: 'Recorrência (regra do Ranking)',
    content: [
      'Conta como recorrência quando o MESMO CLIENTE possui tickets fechados como "Resolvido" OU "Não Resolvido" no mês vigente, em janela QUINZENAL (até 15 dias) entre tickets consecutivos.',
      'A partir do 3º ticket do mesmo cliente, cada ocorrência adicional soma na recorrência (penaliza a pontuação). Os 2 primeiros não contam.',
      'Chave de identificação: contato (telefone) — fallback para o nome.',
      'Fórmula: Recorrência Ranking (%) = Tickets repetidos / Total × 100',
      'Severidade: <10% Ideal · >10% Alerta · >25% Crítico.',
    ],
  },
  {
    icon: AlertTriangle,
    title: 'Recorrência Informativa (não impacta ranking)',
    content: [
      'O motivo "Sem Retorno do Cliente" é exibido como recorrência INFORMATIVA.',
      'Aparece em dashboards e cards para análise — mas NÃO entra no cálculo do ranking.',
      'Fórmula: Recorrência Informativa (%) = Sem Retorno / Total × 100',
    ],
  },
  {
    icon: MessageSquare,
    title: 'Motivos de Fechamento',
    content: [
      'Os motivos são extraídos automaticamente ao importar o relatório de chat.',
      'Monitorados: Resolvido, Não Resolvido, Sem Retorno do Cliente, Agendado e demais motivos do relatório.',
      'Apenas "Resolvido" pontua diretamente. Os demais alimentam métricas de qualidade e recorrência.',
    ],
  },
  {
    icon: Target,
    title: 'Objetivo do Sistema',
    content: [
      'Medir produtividade com qualidade — evitar manipulação de métricas.',
      'Incentivar volume (Extra Tickets Atendidos e Resolvidos) sem abrir mão da satisfação do cliente (Extra NPS).',
      'Garantir transparência para gestão e RH.',
      'Apoiar desenvolvimento de carreira dos técnicos.',
    ],
  },
];

export default function RulesPage() {
  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Regras do Sistema</h1>
        <p className="text-sm text-muted-foreground">Entenda como o Conecta Desk funciona</p>
      </div>

      <div className="space-y-4">
        {sections.map((s, i) => (
          <div key={i} className="rounded-xl border bg-card p-6 hover:shadow-md transition-shadow">
            <h2 className="font-display text-lg font-semibold text-card-foreground mb-3 flex items-center gap-2">
              <s.icon className="h-5 w-5 text-primary" /> {s.title}
            </h2>
            <ul className="space-y-2">
              {s.content.map((c, j) => (
                <li key={j} className="flex items-start gap-2 text-sm text-muted-foreground">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                  {c}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="rounded-xl border bg-card p-6">
        <h2 className="font-display text-lg font-semibold text-card-foreground mb-4 flex items-center gap-2">
          <Calculator className="h-5 w-5 text-accent" /> Fórmulas Completas
        </h2>
        <div className="space-y-3 font-mono text-sm">
          <div className="rounded-lg bg-muted/50 p-3">
            <span className="text-primary font-semibold">NPS</span> = (Nota Cliente / 5) × 100
          </div>
          <div className="rounded-lg bg-muted/50 p-3">
            <span className="text-warning font-semibold">Recorrência Ranking (%)</span> = Tickets "Resolvido" + "Não Resolvido" do mesmo cliente a partir do 3º (≤15d, quinzenal) / Total × 100
          </div>
          <div className="rounded-lg bg-muted/50 p-3">
            <span className="text-muted-foreground font-semibold">Recorrência Informativa (%)</span> = Sem Retorno / Total × 100
          </div>
          <div className="rounded-lg bg-muted/50 p-3">
            <span className="text-primary font-semibold">Qualidade Atendimento</span> = 50% × NPS + 50% × (100 - Recorrência Ranking)
          </div>
          <div className="rounded-lg bg-muted/50 p-3">
            <span className="text-success font-semibold">Extra NPS</span> = NPS≥95:+300 · ≥90:+200 · ≥85:+100 · &lt;85:0 (semanal)
          </div>
          <div className="rounded-lg bg-muted/50 p-3">
            <span className="text-success font-semibold">Extra Tickets Atendidos</span> = (Resolv+N.Resolv+Agend) ≥150:+300 · ≥102:+200 · ≥60:+100 (semanal)
          </div>
          <div className="rounded-lg bg-muted/50 p-3">
            <span className="text-success font-semibold">Extra Tickets Resolvidos</span> = Ranking mensal de Resolvidos: 1º+300 · 2º+200 · 3º+100 · demais+25 · último 0 (mês fechado)
          </div>
          <div className="rounded-lg bg-muted/50 p-3">
            <span className="text-primary font-semibold">Pontuação Bruta</span> = Chat Resolvidos + Peças + Extras + Bônus (NPS + Atendidos + Resolvidos) + Ajustes
          </div>
          <div className="rounded-lg bg-muted/50 p-3">
            <span className="text-primary font-semibold">Fator de Qualidade</span> = (Qualidade Média / 100) × (1 - Recorrência Ranking / 100)
          </div>
          <div className="rounded-lg bg-primary/5 border border-primary/20 p-3">
            <span className="text-primary font-semibold">Pontuação Final</span> = Pontuação Bruta × Fator de Qualidade
          </div>
        </div>
      </div>

      {/* Severity Reference */}
      <div className="rounded-xl border bg-card p-6">
        <h2 className="font-display text-lg font-semibold text-card-foreground mb-4 flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-warning" /> Níveis de Recorrência
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg bg-success/10 border border-success/20 p-4 text-center">
            <p className="text-2xl font-display font-bold text-success">&lt; 10%</p>
            <p className="text-xs font-medium text-success mt-1">Ideal</p>
            <p className="text-[10px] text-muted-foreground mt-1">Sem ação necessária</p>
          </div>
          <div className="rounded-lg bg-warning/10 border border-warning/20 p-4 text-center">
            <p className="text-2xl font-display font-bold text-warning">&gt; 10%</p>
            <p className="text-xs font-medium text-warning mt-1">Alerta</p>
            <p className="text-[10px] text-muted-foreground mt-1">Monitorar e investigar</p>
          </div>
          <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-4 text-center">
            <p className="text-2xl font-display font-bold text-destructive">&gt; 25%</p>
            <p className="text-xs font-medium text-destructive mt-1">Crítico</p>
            <p className="text-[10px] text-muted-foreground mt-1">Ação imediata</p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border bg-card p-6">
        <h2 className="font-display text-lg font-semibold text-card-foreground mb-3">Trilhas de Carreira</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { name: 'Especialista Suporte', desc: 'Aprofundar conhecimento técnico e se tornar referência' },
            { name: 'Liderança', desc: 'Desenvolver habilidades de gestão de equipe' },
            { name: 'Implantação', desc: 'Transição para área de implantação de sistemas' },
            { name: 'Desenvolvimento', desc: 'Migrar para desenvolvimento de software' },
            { name: 'Comercial', desc: 'Transição para área comercial e vendas técnicas' },
          ].map(t => (
            <div key={t.name} className="rounded-lg bg-muted/50 p-3">
              <p className="text-sm font-semibold text-card-foreground">{t.name}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{t.desc}</p>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground mt-4">Níveis: Júnior → Pleno → Sênior</p>
      </div>
    </div>
  );
}
