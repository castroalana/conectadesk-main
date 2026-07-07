---
name: peças — campos e ranking
description: Importação de chamados de peças (CDP/EDP) usa campos personalizados específicos. Pontuação real soma Pontuação 1+2+3+4 do CDP.
type: feature
---

# Peças (Coleta/CDP & Envio/EDP)

## Mapeamento de campos personalizados (Jira)

### Envio (EDP)
- **Peça** → "Campo personalizado (Peça a Enviar)"
- **Motivo** → "Campo personalizado (Motivo do Envio)" (VENDA, REPARO EM GARANTIA, REPARO SEM GARANTIA, NOVA PEÇA EM GARANTIA)
- **Cliente** → "Campo personalizado (Nome do Cliente)" (fallback: Resumo)
- **Status** → "Status" (ENVIO REALIZADO, CONCLUÍDO, ARQUIVO, ACOMPANHAMENTO)
- **Pontos** → "Campo personalizado (Pontuação 1)" (uma única pontuação)

### Coleta (CDP)
- **Peça** → "Campo personalizado (Peça Solicitada)"
- **Garantia** → "Campo personalizado (Status da Garantia)" (EM GARANTIA, SEM GARANTIA)
- **Status** → "Status" (CONCLUÍDO, ARQUIVO)
- **Pontos** → soma de "Campo personalizado (Pontuação 1)" + (Pontuação 2) + (Pontuação 3) + (Pontuação 4) por linha

## Ranking de pontos
- Calculado a partir dos PartTickets reais (`getPartsRanking`)
- Coluna "Pontos" = soma dos `points` de cada ticket do técnico no mês
- `togglePartsRankingExclusion` permite remover/incluir um técnico do ranking de peças
- Independente do `excludedFromRanking` geral

## Página /pecas
- **Topo**: dashboard com cards clicáveis (Total, Concluídos, Abertos/Fechados no mês, Vendas, Garantias, Top técnico, Produtividade)
- **Meio**: cards colapsáveis com filtros (Status Jira, Peças por tipo envio/coleta, Motivos, Garantia)
- **Fim**: lista detalhada de chamados + ranking
- Cards do topo navegam (scroll + filtro) para a seção correspondente
