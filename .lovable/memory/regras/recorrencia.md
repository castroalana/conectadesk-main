---
name: regras de recorrência
description: Recorrência ranking quinzenal (≤15d) a partir do 3º ticket. Severidade <10/>10/>25. Informativa = Sem Retorno.
type: feature
---

# Recorrência

## Ranking (impacta pontuação)
- Mesmo cliente (chave: contato/telefone, fallback nome) com tickets "Resolvido" OU "Não Resolvido" no mês vigente.
- Janela QUINZENAL: ≤15 dias entre tickets consecutivos.
- A partir do **3º ticket** do mesmo cliente, cada ocorrência adicional dentro da janela soma. Os 2 primeiros NÃO contam.
- Fórmula: `Recorrência (%) = tickets repetidos / total × 100`
- Severidade: <10% Ideal · >10% Alerta · >25% Crítico

## Informativa (NÃO impacta ranking)
- Apenas "Sem Retorno do Cliente".

## Extra NPS (semanal)
- NPS≥95 → +300 · ≥90 → +200 · ≥85 → +100 · <85 → 0 (sem penalidade)

## Qualidade do Atendimento
`50% × NPS + 50% × (100 - Recorrência Ranking)`
