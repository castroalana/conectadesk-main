import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Upload, Trash2, Package, MessageCircle, Award, CheckCircle, AlertTriangle, RotateCcw, BellRing } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { TechnicianChatData, ChatTicket, PartTicket } from '@/types';
import { motion } from 'framer-motion';
import * as XLSX from 'xlsx';
import { fixMojibake, fixMojibakeOptional } from '@/lib/textNormalize';
import ExtraPointRequestsPanel from '@/components/ExtraPointRequestsPanel';
import ExtraPointsMonthlyHistory from '@/components/ExtraPointsMonthlyHistory';
import TechAvatar from '@/components/TechAvatar';
import MonthPicker from '@/components/MonthPicker';
import { fileToAuditFile, logAudit } from '@/lib/audit';

export default function DataPage() {
  const {
    selectedMonth, setSelectedMonth, getTechnicianNames,
    getWeekData, addExtra, removeExtra, getMonthData,
    importChatForWeek, importColetaForWeek, importEnvioForWeek,
    clearWeekChat, clearWeekColeta, clearWeekEnvio, clearAllData,
    getUploadedFile, setUploadedFile, clearUploadedFile,
    state,
  } = useData();

  const [selectedWeek, setSelectedWeek] = useState(1);
  const [extraForm, setExtraForm] = useState({ technicianId: '', description: '', points: 0 });
  const [uploadStatus, setUploadStatus] = useState<Record<string, { msg: string; type: 'success' | 'error' | 'loading' }>>({});
  const [showClearAllConfirm, setShowClearAllConfirm] = useState(false);

  const weeks = [1, 2, 3, 4, 5];
  const technicians = getTechnicianNames();

  const setStatus = (key: string, msg: string, type: 'success' | 'error' | 'loading') => {
    setUploadStatus(prev => ({ ...prev, [key]: { msg, type } }));
  };

  const logDataClear = (dataType: string, pontIndex?: number) => {
    void logAudit('data_clear', {
      dataType,
      pontIndex,
      month: selectedMonth,
      week: selectedWeek,
    });
  };

  // Normaliza o NOME da coluna. Aplica fixMojibake antes para que headers vindos com
  // encoding errado ("PeÃ§a a Enviar") sejam reconvertidos para "Peça a Enviar" antes
  // de remover acentos. Sem isso, "Ã§" virava "a a" e quebrava a busca por "peca a enviar".
  const normalizeHeader = (value: string) => fixMojibake(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  const findHeader = (row: Record<string, unknown>, candidates: string[]) => {
    const keys = Object.keys(row);

    return keys.find((key) => {
      const normalizedKey = normalizeHeader(key);
      return candidates.some((candidate) => {
        const normalizedCandidate = normalizeHeader(candidate);
        return normalizedKey.includes(normalizedCandidate);
      });
    }) || keys.find((key) => {
      const normalizedKey = normalizeHeader(key);
      return normalizedKey.includes('respons') || normalizedKey.includes('tecnic') || normalizedKey.includes('agent');
    }) || null;
  };

  // Conta quantas linhas têm valor preenchido em uma coluna
  const countFilled = (rows: Record<string, unknown>[], key: string) =>
    rows.reduce((acc, row) => {
      const v = row[key];
      return v !== '' && v !== null && v !== undefined ? acc + 1 : acc;
    }, 0);

  // Quando o CSV do Jira repete o mesmo cabeçalho (ex: "Motivo do Envio" duas vezes),
  // o parser cria "Nome" e "Nome_1". Sempre escolhemos a coluna com MAIS valores preenchidos.
  const pickBestColumn = (rows: Record<string, unknown>[], candidates: string[]): string | null => {
    if (rows.length === 0) return null;
    const keys = Object.keys(rows[0]);
    const normalizedCands = candidates.map(normalizeHeader);
    const matching = keys.filter(k => {
      const nk = normalizeHeader(k);
      return normalizedCands.some(c => nk.includes(c));
    });
    if (matching.length === 0) return null;
    let best = matching[0];
    let bestCount = countFilled(rows, best);
    for (const k of matching.slice(1)) {
      const c = countFilled(rows, k);
      if (c > bestCount) { best = k; bestCount = c; }
    }
    return best;
  };

  const findScoreHeader = (rows: Record<string, unknown>[], pontIndex: number) => {
    const keys = Object.keys(rows[0] || {});

    const matches = keys.filter((key) => {
      const normalizedKey = normalizeHeader(key);
      return normalizedKey.includes('pont') && normalizedKey.includes(String(pontIndex));
    });

    if (matches.length === 0) {
      return keys.find((key) => {
        const normalizedKey = normalizeHeader(key);
        return normalizedKey.includes(`pont ${pontIndex}`) || normalizedKey.includes(`pont${pontIndex}`);
      }) || null;
    }

    // Prefere a coluna duplicada com MAIS valores preenchidos
    let best = matches[0];
    let bestCount = countFilled(rows, best);
    for (const k of matches.slice(1)) {
      const c = countFilled(rows, k);
      if (c > bestCount) { best = k; bestCount = c; }
    }
    return best;
  };

  const toCellText = (value: unknown) => fixMojibake(String(value ?? '')).trim();

  const normalizeNameForMatch = (value: string) => fixMojibake(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const looksLikeBotOrEmptyTech = (value: string) => {
    const normalized = normalizeNameForMatch(value);
    return !normalized || normalized === 'bot' || normalized === 'bot actuar' || normalized === 'actuar bot';
  };

  const valueMatchesKnownTechnician = (value: string) => {
    const normalizedValue = normalizeNameForMatch(value);
    if (!normalizedValue) return false;

    return technicians.some(tech => {
      const normalizedTech = normalizeNameForMatch(tech.name);
      if (!normalizedTech) return false;
      const valueFirst = normalizedValue.split(' ')[0];
      const techFirst = normalizedTech.split(' ')[0];

      return normalizedValue === normalizedTech
        || normalizedValue.includes(normalizedTech)
        || normalizedTech.includes(normalizedValue)
        || (valueFirst.length >= 4 && valueFirst === techFirst);
    });
  };

  const findTechnicianHeaders = (rows: Record<string, unknown>[]): string[] => {
    if (rows.length === 0) return [];

    const keys = Object.keys(rows[0]);
    const includeTokens = ['agente', 'agent', 'responsavel', 'respons', 'tecnico', 'tecnic', 'atendente', 'operador', 'analista', 'assignee'];
    const excludeTokens = ['cliente', 'consumidor', 'contato', 'telefone', 'departamento', 'depto', 'fila', 'motivo', 'fechamento', 'protocolo', 'ticket', 'chamado', 'nota', 'avaliacao', 'data', 'status'];

    return keys
      .filter(key => {
        const normalizedKey = normalizeHeader(key);
        return includeTokens.some(token => normalizedKey.includes(token))
          && !excludeTokens.some(token => normalizedKey.includes(token));
      })
      .map(key => {
        const values = rows.map(row => toCellText(row[key])).filter(value => !looksLikeBotOrEmptyTech(value));
        const knownMatches = values.filter(valueMatchesKnownTechnician).length;
        const filledRatio = rows.length > 0 ? values.length / rows.length : 0;
        const knownRatio = values.length > 0 ? knownMatches / values.length : 0;
        return { key, score: knownMatches * 10 + knownRatio * 5 + filledRatio };
      })
      .filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .map(item => item.key);
  };

  const looksLikeProtocolValue = (value: string) => {
    const normalized = value.trim();
    if (!normalized || normalized.length < 4) return false;
    if (/^(chat|atendimento|humano|bot|sim|nao|não|resolvido|finalizado|encerrado)$/i.test(normalized)) return false;
    return /\d{3,}/.test(normalized) || /^[A-Z]{2,}[-_/]?\d{2,}/i.test(normalized);
  };

  const protocolColumnScore = (rows: Record<string, unknown>[], key: string) => {
    const values = rows.map(row => toCellText(row[key])).filter(Boolean);
    if (values.length === 0) return 0;

    const protocolLike = values.filter(looksLikeProtocolValue).length;
    const unique = new Set(values.map(v => v.toLowerCase())).size;
    const filledRatio = values.length / rows.length;
    const protocolRatio = protocolLike / values.length;
    const uniqueRatio = unique / values.length;

    return (protocolRatio * 0.6) + (uniqueRatio * 0.3) + (filledRatio * 0.1);
  };

  const findProtocolHeader = (rows: Record<string, unknown>[]): string | null => {
    if (rows.length === 0) return null;

    const keys = Object.keys(rows[0]);
    const strictCandidates = ['protocolo', 'ticket', 'chamado', 'numero', 'número', 'id'];
    const matching = keys.filter(key => {
      const normalizedKey = normalizeHeader(key);
      return strictCandidates.some(candidate => normalizedKey.includes(normalizeHeader(candidate)));
    });

    const scored = matching
      .map(key => ({ key, score: protocolColumnScore(rows, key) }))
      .filter(item => item.score >= 0.45)
      .sort((a, b) => b.score - a.score);

    if (scored.length > 0) return scored[0].key;

    const atendimentoScored = keys
      .filter(key => normalizeHeader(key).includes('atendimento'))
      .map(key => ({ key, score: protocolColumnScore(rows, key) }))
      .filter(item => item.score >= 0.75)
      .sort((a, b) => b.score - a.score);

    return atendimentoScored[0]?.key || null;
  };

  const handleChatUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatus('chat', `Processando: ${file.name}...`, 'loading');

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows: any[] = XLSX.utils.sheet_to_json(sheet, { defval: '' });

        if (rows.length === 0) {
          setStatus('chat', 'Arquivo vazio ou formato inválido', 'error');
          return;
        }

        const sample = rows[0] as Record<string, unknown>;
        console.log('[Chat Import] Colunas detectadas:', Object.keys(sample));
        // ATENÇÃO ao mapeamento: "Nome" = NOME DO CLIENTE; "Agente" = NOME DO TÉCNICO
        const techCols = findTechnicianHeaders(rows);
        const techCol = techCols[0] || findHeader(sample, ['agente', 'responsável', 'responsavel', 'técnico', 'tecnico']);
        const motivoCol = findHeader(sample, ['motivo de fechamento', 'motivo', 'fechamento']);
        const notaCol = findHeader(sample, ['nota', 'avaliação', 'avaliacao', 'score']);
        // Cliente PRIMEIRO tenta "Nome" do XLSX, depois alternativas
        const clienteCol = findHeader(sample, ['nome', 'cliente', 'nome do cliente', 'consumidor']);
        const contatoCol = findHeader(sample, ['contato', 'telefone', 'whatsapp', 'celular']);
        const protocoloCol = findProtocolHeader(rows);
        const dataAberturaCol = findHeader(sample, ['data abertura', 'data de abertura', 'abertura', 'criado em', 'created']);
        const dataFechamentoCol = findHeader(sample, ['data fechamento', 'data de fechamento', 'fechado em']);
        const departamentoCol = findHeader(sample, ['departamento', 'depto', 'fila']);
        console.log('[Chat Import] cols:', { techCol, techCols, motivoCol, notaCol, clienteCol, contatoCol, protocoloCol, dataAberturaCol, dataFechamentoCol });

        if (!clienteCol) {
          setStatus('chat', 'Coluna "Nome" (cliente) não encontrada no arquivo.', 'error');
          return;
        }

        const formatTechName = (fullName: string) => {
          const parts = fullName.trim().split(/[\s._-]+/).filter(Boolean);
          return parts.map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ');
        };

        const techData: Record<string, { total: number; resolvidos: number; naoResolvidos: number; semRetorno: number; agendados: number; notas: number[]; closureReasons: Record<string, number> }> = {};
        const tickets: ChatTicket[] = [];
        const seenProtocols = new Set<string>();
        let duplicatesSkipped = 0;

        rows.forEach((row, rowIdx) => {
          // Dedupe por protocolo: se houver número de protocolo real e ele já apareceu,
          // ignora a linha (não conta no total, não vira ticket, não pontua nem recorrência).
          const protocoloRaw = protocoloCol ? toCellText(row[protocoloCol]) : '';
          if (protocoloRaw && looksLikeProtocolValue(protocoloRaw)) {
            const protocolKey = protocoloRaw.toLowerCase();
            if (seenProtocols.has(protocolKey)) {
              duplicatesSkipped++;
              return;
            }
            seenProtocols.add(protocolKey);
          }

          // Técnico — se vazio, atribuímos "Bot Actuar"
          const rawTechName = techCols
            .map(col => toCellText(row[col]))
            .find(value => !looksLikeBotOrEmptyTech(value))
            || (techCol ? toCellText(row[techCol]) : '');
          const techName = rawTechName ? formatTechName(rawTechName) : 'Bot Actuar';

          if (!techData[techName]) {
            techData[techName] = { total: 0, resolvidos: 0, naoResolvidos: 0, semRetorno: 0, agendados: 0, notas: [], closureReasons: {} };
          }
          techData[techName].total++;

          const motivo = motivoCol ? toCellText(row[motivoCol]) || 'Sem motivo' : 'Sem motivo';
          const motivoLower = motivo.toLowerCase();
          // Normaliza nome do motivo (capitaliza primeira letra)
          const reasonKey = motivo.charAt(0).toUpperCase() + motivo.slice(1);
          techData[techName].closureReasons[reasonKey] = (techData[techName].closureReasons[reasonKey] || 0) + 1;

          if (motivoLower.includes('não resolv') || motivoLower.includes('nao resolv')) {
            techData[techName].naoResolvidos++;
          } else if (motivoLower.includes('sem retorno')) {
            techData[techName].semRetorno++;
          } else if (motivoLower.includes('agendado')) {
            techData[techName].agendados++;
          } else if (motivoLower.includes('resolvido') || motivoLower.includes('chamado aberto') || motivoLower.includes('fechamento em massa')) {
            techData[techName].resolvidos++;
          } else {
            // SPAM e outros → não pontuam mas contam no total
          }

          let nota: number | undefined;
          if (notaCol) {
            const parsed = parseFloat(toCellText(row[notaCol]).replace(',', '.'));
            if (!isNaN(parsed) && parsed >= 0 && parsed <= 5) {
              techData[techName].notas.push(parsed);
              nota = parsed;
            }
          }

          // Per-ticket capture for recurrence analysis
          const cliente = toCellText(row[clienteCol]);
          const contato = contatoCol ? toCellText(row[contatoCol]) : '';
          const protocolo = protocoloRaw;
          const dataAbertura = dataAberturaCol ? toCellText(row[dataAberturaCol]) : '';
          const dataFechamento = dataFechamentoCol ? toCellText(row[dataFechamentoCol]) : '';
          const departamento = departamentoCol ? toCellText(row[departamentoCol]) : '';

          if (cliente) {
            tickets.push({
              id: `${selectedMonth}_${selectedWeek}_${rowIdx}_${Date.now()}`,
              protocol: protocolo || `#${rowIdx + 1}`,
              client: cliente,
              contact: contato,
              technicianId: '', // resolved in importChatForWeek
              technicianName: techName,
              date: dataAbertura || `${selectedMonth}-01`,
              dateClosed: dataFechamento || undefined,
              closureReason: reasonKey,
              rating: nota,
              department: departamento,
              month: selectedMonth,
              week: selectedWeek,
            });
          }
        });

        if (duplicatesSkipped > 0) {
          console.log(`[Chat Import] ${duplicatesSkipped} linha(s) ignorada(s) por protocolo duplicado.`);
        }

        const chatImport: Record<string, TechnicianChatData> = {};
        Object.entries(techData).forEach(([name, d]) => {
          const avgNota = d.notas.length > 0 ? d.notas.reduce((a, b) => a + b, 0) / d.notas.length : 0;
          const nps = avgNota > 0 ? Math.round((avgNota / 5) * 100 * 10) / 10 : 0;
          chatImport[name] = {
            totalChamados: d.total,
            resolvidos: d.resolvidos,
            naoResolvidos: d.naoResolvidos,
            semRetorno: d.semRetorno,
            agendados: d.agendados,
            nps,
            notaCliente: Math.round(avgNota * 100) / 100,
            tempoMedio: '00:00',
            closureReasons: d.closureReasons,
          };
        });

        importChatForWeek(selectedMonth, selectedWeek, chatImport, tickets);
        setUploadedFile(selectedMonth, selectedWeek, 'chat', file.name);
        void fileToAuditFile(file).then(filePayload => logAudit('data_upload', {
          dataType: 'chat',
          month: selectedMonth,
          week: selectedWeek,
          file: filePayload,
          techniciansCount: Object.keys(chatImport).length,
          ticketsCount: tickets.length,
          duplicatesSkipped,
          columns: { techCol, motivoCol, notaCol, clienteCol, contatoCol, protocoloCol, dataAberturaCol, dataFechamentoCol, departamentoCol },
          totalsByTechnician: Object.entries(chatImport).map(([name, data]) => ({
            name,
            totalChamados: data.totalChamados,
            resolvidos: data.resolvidos,
            naoResolvidos: data.naoResolvidos,
            semRetorno: data.semRetorno,
            agendados: data.agendados,
            nps: data.nps,
            notaCliente: data.notaCliente,
          })),
        }));
        const count = Object.keys(chatImport).length;
        const ticketInfo = tickets.length > 0 ? ` · ${tickets.length} tickets capturados` : ' (sem dados de cliente — recorrência indisponível)';
        setStatus('chat', `✅ ${count} técnicos importados${ticketInfo}`, 'success');
      } catch (err) {
        setStatus('chat', `Erro ao processar: ${(err as Error).message}`, 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handlePartsUpload = (type: 'coleta' | 'envio', pontIndex: number) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const key = `${type}_${pontIndex}`;
    setStatus(key, `Processando: ${file.name}...`, 'loading');

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows: any[] = XLSX.utils.sheet_to_json(sheet, { defval: '' });

        if (rows.length === 0) {
          setStatus(key, 'Arquivo vazio', 'error');
          return;
        }

        const sample = rows[0] as Record<string, unknown>;
        const allKeys = Object.keys(sample);
        const techCol = findHeader(sample, ['responsável', 'responsavel', 'responsÃ¡vel', 'técnico', 'tecnico', 'agente', 'nome']);
        const pontCol = findScoreHeader(rows as Record<string, unknown>[], pontIndex);
        // Colunas Jira para tickets individuais (apenas captura no Pont1 para evitar duplicação).
        const statusCol = findHeader(sample, ['status', 'situação', 'situacao']);
        const protocolCol = findHeader(sample, ['chave da item', 'chave do item', 'chave', 'key', 'protocolo', 'ticket', 'chamado', 'número', 'numero']);

        // Motivo do envio (campo personalizado específico do Jira). NÃO usar 'motivo' genérico
        // pra evitar pegar "motivo de fechamento" do chat. CSVs do Jira repetem o cabeçalho
        // (uma cópia vazia + uma com valores) — pickBestColumn escolhe a com mais dados.
        const allRows = rows as Record<string, unknown>[];
        const reasonCol = type === 'envio'
          ? pickBestColumn(allRows, ['motivo do envio', 'motivo de envio'])
            || pickBestColumn(allRows, ['finalidade', 'tipo de envio'])
          : pickBestColumn(allRows, ['sugestao', 'sugestão']) // CDP usa "Sugestão" (REPARO, ENVIO DE PEÇA NOVA…)
            || pickBestColumn(allRows, ['motivo da coleta', 'motivo de coleta']);

        // Peça: ENVIO usa "Peça a Enviar", COLETA usa "Peça Solicitada".
        const partTypeCol = type === 'envio'
          ? pickBestColumn(allRows, ['peca a enviar', 'peça a enviar'])
            || pickBestColumn(allRows, ['peca enviar', 'peça enviar'])
          : pickBestColumn(allRows, ['peca solicitada', 'peça solicitada'])
            || pickBestColumn(allRows, ['peca solicit', 'peça solicit']);

        const warrantyCol = pickBestColumn(allRows, ['status da garantia', 'situacao da garantia', 'situação da garantia']);
        const clientCol = pickBestColumn(allRows, ['nome do cliente', 'cliente', 'empresa', 'razao social', 'razão social', 'resumo']);
        const dateOpenedCol = pickBestColumn(allRows, ['criado', 'data de criacao', 'data de criação', 'data abertura', 'abertura', 'created']);
        const dateClosedCol = pickBestColumn(allRows, ['data de resolucao', 'data de resolução', 'resolvido em', 'data fechamento', 'fechado em', 'concluido em', 'concluído em']);

        console.log(`[Parts Import ${type}] Cols detectadas:`, { techCol, pontCol, statusCol, reasonCol, partTypeCol, warrantyCol, clientCol, dateOpenedCol });

        if (!techCol) {
          setStatus(key, 'Coluna do responsável/técnico não encontrada. Verifique o CSV do Jira.', 'error');
          return;
        }

        if (!pontCol) {
          setStatus(key, `Coluna de Pontuação ${pontIndex} não encontrada no arquivo.`, 'error');
          return;
        }

        // Tanto CDP/Coleta quanto EDP/Envio podem ter Pontuação 1+2+3+4 na mesma linha.
        // Quando estamos no pontIndex 1, somamos todas para o "ticketPoints" do chamado.
        const pontCol2 = pontIndex === 1 ? findScoreHeader(allRows, 2) : null;
        const pontCol3 = pontIndex === 1 ? findScoreHeader(allRows, 3) : null;
        const pontCol4 = pontIndex === 1 ? findScoreHeader(allRows, 4) : null;

        // Format technician name: "felipe.jose" → "Felipe José", "watson cruz" → "Watson Cruz"
        const formatTechName = (fullName: string) => {
          const parts = fullName.trim().split(/[\s._-]+/).filter(Boolean);
          return parts.map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ');
        };

        const techPoints: Record<string, number> = {};
        const tickets: PartTicket[] = [];

        // Para coleta no Pont1: somamos Pontuação 1+2+3+4 da linha como pontos do ticket.
        // Para envio: somamos só a Pontuação do índice atual.
        rows.forEach((row, rowIdx) => {
          const rawName = fixMojibake(String(row[techCol] || '')).trim();
          if (!rawName) return;
          const techName = formatTechName(rawName);

          // Soma de pontuações para o ticket
          let ticketPoints = 0;
          const p1 = parseFloat(row[pontCol]);
          if (!isNaN(p1)) ticketPoints += p1;
          if (pontCol2) { const p = parseFloat(row[pontCol2]); if (!isNaN(p)) ticketPoints += p; }
          if (pontCol3) { const p = parseFloat(row[pontCol3]); if (!isNaN(p)) ticketPoints += p; }
          if (pontCol4) { const p = parseFloat(row[pontCol4]); if (!isNaN(p)) ticketPoints += p; }

          // Valor que vai pro acumulador desta pontuação específica
          let value = !isNaN(p1) ? p1 : 0;
          techPoints[techName] = (techPoints[techName] || 0) + value;

          // Captura ticket individual apenas no Pont1 (a fonte canônica do chamado).
          if (pontIndex === 1) {
            const rawStatus = statusCol ? String(row[statusCol] || '').trim() : '';
            const status = fixMojibake(rawStatus) || 'Sem status';
            const protocol = protocolCol ? String(row[protocolCol] || '').trim() : `${type}-${rowIdx + 1}`;
            const reason = reasonCol ? fixMojibakeOptional(row[reasonCol]) : undefined;
            const partType = partTypeCol ? fixMojibakeOptional(row[partTypeCol]) : undefined;
            const warrantyStatus = warrantyCol ? fixMojibakeOptional(row[warrantyCol]) : undefined;
            const client = clientCol ? fixMojibakeOptional(row[clientCol]) : undefined;
            const dateOpened = dateOpenedCol ? String(row[dateOpenedCol] || '').trim() : '';
            const dateClosed = dateClosedCol ? String(row[dateClosedCol] || '').trim() : '';
            tickets.push({
              id: `${type}_${selectedMonth}_${selectedWeek}_${rowIdx}_${Date.now()}`,
              protocol,
              technicianId: '',
              technicianName: techName,
              type,
              status,
              reason,
              partType,
              warrantyStatus,
              client,
              dateOpened: dateOpened || undefined,
              dateClosed: dateClosed || undefined,
              points: ticketPoints > 0 ? ticketPoints : undefined,
              month: selectedMonth,
              week: selectedWeek,
            });
          }
        });

        if (type === 'coleta') {
          importColetaForWeek(selectedMonth, selectedWeek, pontIndex, techPoints, pontIndex === 1 ? tickets : undefined);
        } else {
          importEnvioForWeek(selectedMonth, selectedWeek, pontIndex, techPoints, pontIndex === 1 ? tickets : undefined);
        }
        setUploadedFile(selectedMonth, selectedWeek, `${type}_${pontIndex}`, file.name);
        void fileToAuditFile(file).then(filePayload => logAudit('data_upload', {
          dataType: type,
          pontIndex,
          month: selectedMonth,
          week: selectedWeek,
          file: filePayload,
          techniciansCount: Object.keys(techPoints).length,
          ticketsCount: pontIndex === 1 ? tickets.length : 0,
          totalPoints: Object.values(techPoints).reduce((sum, value) => sum + value, 0),
          columns: { techCol, pontCol, statusCol, protocolCol, reasonCol, partTypeCol, warrantyCol, clientCol, dateOpenedCol, dateClosedCol },
          pointsByTechnician: techPoints,
        }));

        const count = Object.keys(techPoints).length;
        const ticketInfo = pontIndex === 1 && tickets.length > 0 ? ` · ${tickets.length} chamados capturados` : '';
        setStatus(key, `✅ ${count} técnicos — Pont. ${pontIndex} importada${ticketInfo}`, 'success');
      } catch (err) {
        setStatus(key, `Erro: ${(err as Error).message}`, 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleAddExtra = (e: React.FormEvent) => {
    e.preventDefault();
    if (!extraForm.technicianId || !extraForm.description || extraForm.points <= 0) return;
    const tech = technicians.find(t => t.id === extraForm.technicianId);
    addExtra(extraForm.technicianId, selectedMonth, selectedWeek, extraForm.description, extraForm.points);
    void logAudit('manual_extra_added', {
      technicianId: extraForm.technicianId,
      technicianName: tech?.name || '',
      month: selectedMonth,
      week: selectedWeek,
      description: extraForm.description,
      points: extraForm.points,
    });
    setExtraForm({ technicianId: '', description: '', points: 0 });
  };

  const handleRemoveExtra = (techId: string, techName: string, ex: { id: string; description: string; points: number; createdAt?: string }) => {
    removeExtra(techId, selectedMonth, selectedWeek, ex.id);
    void logAudit('manual_extra_removed', {
      technicianId: techId,
      technicianName: techName,
      month: selectedMonth,
      week: selectedWeek,
      extraId: ex.id,
      description: ex.description,
      points: ex.points,
      createdAt: ex.createdAt,
    });
  };

  const StatusBadge = ({ statusKey }: { statusKey: string }) => {
    const s = uploadStatus[statusKey];
    if (!s) return null;
    return (
      <div className={`flex items-center gap-1 mt-1 text-xs ${s.type === 'success' ? 'text-success' : s.type === 'error' ? 'text-destructive' : 'text-warning'}`}>
        {s.type === 'success' ? <CheckCircle className="h-3 w-3" /> : s.type === 'error' ? <AlertTriangle className="h-3 w-3" /> : null}
        {s.msg}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Dados</h1>
          <p className="text-sm text-muted-foreground">Importação e gestão de dados operacionais — apenas Admin</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Link
            to="/prioritarios"
            className="inline-flex items-center gap-2 rounded-lg border border-primary/30 px-3 py-2 text-xs font-medium text-primary hover:bg-primary/10 transition-colors"
          >
            <BellRing className="h-3.5 w-3.5" /> Prioritários
          </Link>
          {state.lastUpdated && (
            <p className="text-[11px] text-muted-foreground">
              Última atualização: {state.lastUpdated}
            </p>
          )}
        </div>
      </div>

      {/* Month/Week selector + Clear All */}
      <div className="flex gap-3 flex-wrap items-center justify-between">
        <div className="flex gap-3 flex-wrap items-center">
          <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
          <div className="flex gap-1">
            {weeks.map(w => (
              <button key={w} onClick={() => setSelectedWeek(w)}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${selectedWeek === w ? 'gradient-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}>
                S{w}
              </button>
            ))}
          </div>
        </div>
        {showClearAllConfirm ? (
          <div className="flex items-center gap-2">
            <span className="text-xs text-destructive font-medium">Apagar TODOS os dados importados?</span>
            <button onClick={() => { clearAllData(); void logAudit('data_clear_all', { month: selectedMonth, week: selectedWeek }); setShowClearAllConfirm(false); setUploadStatus({}); }}
              className="rounded-lg bg-destructive px-3 py-1.5 text-xs font-medium text-destructive-foreground hover:bg-destructive/90 transition-colors">
              Confirmar
            </button>
            <button onClick={() => setShowClearAllConfirm(false)}
              className="rounded-lg bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted/80 transition-colors">
              Cancelar
            </button>
          </div>
        ) : (
          <button onClick={() => setShowClearAllConfirm(true)}
            className="flex items-center gap-2 rounded-lg border border-destructive/30 px-3 py-2 text-xs font-medium text-destructive hover:bg-destructive/10 transition-colors">
            <RotateCcw className="h-3.5 w-3.5" /> Limpar todos os dados
          </button>
        )}
      </div>

      {/* Chat Upload */}
      <div className="rounded-xl border bg-card p-5">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-display text-lg font-semibold text-card-foreground flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-primary" /> Importar Atendimentos de Chat (XLSX)
          </h2>
          <button onClick={() => { clearWeekChat(selectedMonth, selectedWeek); clearUploadedFile(selectedMonth, selectedWeek, 'chat'); logDataClear('chat'); setUploadStatus(prev => { const n = {...prev}; delete n['chat']; return n; }); }}
            className="flex items-center gap-1 rounded-lg border border-destructive/30 px-2 py-1 text-xs text-destructive hover:bg-destructive/10 transition-colors">
            <Trash2 className="h-3 w-3" /> Limpar S{selectedWeek}
          </button>
        </div>
        <p className="text-xs text-muted-foreground mb-4">
          O arquivo deve conter colunas: <strong>Técnico</strong> (nome), <strong>Motivo</strong> (de fechamento), <strong>Nota</strong> (0 a 5).
          Apenas "Resolvido" pontua. NPS = média das notas como %.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <label className={`flex cursor-pointer items-center justify-center gap-3 rounded-lg border p-6 transition-all w-full ${getUploadedFile(selectedMonth, selectedWeek, 'chat') ? 'border-success/50 bg-success/5' : 'border-dashed border-border hover:border-primary/50 hover:bg-primary/5'}`}>
            {getUploadedFile(selectedMonth, selectedWeek, 'chat') ? <CheckCircle className="h-6 w-6 text-success" /> : <Upload className="h-6 w-6 text-muted-foreground" />}
            <div className="text-center">
              <p className="text-sm font-medium text-card-foreground">
                {getUploadedFile(selectedMonth, selectedWeek, 'chat') || 'Upload arquivo de chat'}
              </p>
              <p className="text-xs text-muted-foreground">Semana {selectedWeek} - {selectedMonth}</p>
            </div>
            <input type="file" accept=".xlsx,.csv,.xls" className="hidden" onChange={handleChatUpload} />
          </label>
          <div className="rounded-lg bg-muted/50 p-4 text-xs text-muted-foreground space-y-1">
            <p className="font-medium text-card-foreground">Dados extraídos por técnico:</p>
            <p>• Chamados resolvidos (pontuam)</p>
            <p>• Não resolvidos / Sem retorno / Agendados</p>
            <p>• NPS (%) = média das notas (0-5) como porcentagem</p>
            <StatusBadge statusKey="chat" />
          </div>
        </div>
      </div>

      {/* Parts - Coleta */}
      <div className="rounded-xl border bg-card p-5">
        <h2 className="font-display text-lg font-semibold text-card-foreground mb-2 flex items-center gap-2">
          <Package className="h-5 w-5 text-accent" /> Peças — Coleta (4 pontuações)
        </h2>
        <p className="text-xs text-muted-foreground mb-4">
          Envie 4 arquivos. Arquivo 1 = Pontuação 1, Arquivo 2 = Pontuação 2, etc. Colunas: <strong>Técnico</strong> + <strong>Pontuação/Valor</strong>.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
           {[1, 2, 3, 4].map(n => {
              const savedFile = getUploadedFile(selectedMonth, selectedWeek, `coleta_${n}`);
              return (
              <div key={n}>
              <div className="flex flex-col items-center gap-2">
                <label className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border p-4 transition-all w-full ${savedFile ? 'border-success/50 bg-success/5' : 'border-dashed border-border hover:border-accent/50 hover:bg-accent/5'}`}>
                  {savedFile ? <CheckCircle className="h-5 w-5 text-success" /> : <Upload className="h-5 w-5 text-muted-foreground" />}
                  <p className="text-sm font-medium text-card-foreground">{savedFile || `Coleta — Pont. ${n}`}</p>
                  <p className="text-xs text-muted-foreground">S{selectedWeek}</p>
                  <input type="file" accept=".xlsx,.csv,.xls" className="hidden" onChange={handlePartsUpload('coleta', n)} />
                </label>
                <button onClick={() => { clearWeekColeta(selectedMonth, selectedWeek, n); clearUploadedFile(selectedMonth, selectedWeek, `coleta_${n}`); logDataClear('coleta', n); setUploadStatus(prev => { const ne = {...prev}; delete ne[`coleta_${n}`]; return ne; }); }}
                  className="flex items-center gap-1 text-xs text-destructive hover:text-destructive/80 transition-colors">
                  <Trash2 className="h-3 w-3" /> Limpar
                </button>
              </div>
              <StatusBadge statusKey={`coleta_${n}`} />
            </div>
            );})}

        </div>
      </div>

      {/* Parts - Envio */}
      <div className="rounded-xl border bg-card p-5">
        <h2 className="font-display text-lg font-semibold text-card-foreground mb-2 flex items-center gap-2">
          <Package className="h-5 w-5 text-warning" /> Peças — Envio (3 pontuações)
        </h2>
        <p className="text-xs text-muted-foreground mb-4">
          Envie 3 arquivos. Mesmo princípio da coleta, porém envio possui apenas 3 pontuações.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          {[1, 2, 3].map(n => {
            const savedFile = getUploadedFile(selectedMonth, selectedWeek, `envio_${n}`);
            return (
            <div key={n}>
              <div className="flex flex-col items-center gap-2">
                <label className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border p-4 transition-all w-full ${savedFile ? 'border-success/50 bg-success/5' : 'border-dashed border-border hover:border-warning/50 hover:bg-warning/5'}`}>
                  {savedFile ? <CheckCircle className="h-5 w-5 text-success" /> : <Upload className="h-5 w-5 text-muted-foreground" />}
                  <p className="text-sm font-medium text-card-foreground">{savedFile || `Envio — Pont. ${n}`}</p>
                  <p className="text-xs text-muted-foreground">S{selectedWeek}</p>
                  <input type="file" accept=".xlsx,.csv,.xls" className="hidden" onChange={handlePartsUpload('envio', n)} />
                </label>
                <button onClick={() => { clearWeekEnvio(selectedMonth, selectedWeek, n); clearUploadedFile(selectedMonth, selectedWeek, `envio_${n}`); logDataClear('envio', n); setUploadStatus(prev => { const ne = {...prev}; delete ne[`envio_${n}`]; return ne; }); }}
                  className="flex items-center gap-1 text-xs text-destructive hover:text-destructive/80 transition-colors">
                  <Trash2 className="h-3 w-3" /> Limpar
                </button>
              </div>
              <StatusBadge statusKey={`envio_${n}`} />
            </div>
            );
          })}
        </div>
      </div>

      {/* Extras */}
      <div className="rounded-xl border bg-card p-5">
        <h2 className="font-display text-lg font-semibold text-card-foreground mb-4 flex items-center gap-2">
          <Award className="h-5 w-5 text-primary" /> Atendimentos Extras
        </h2>
        <form onSubmit={handleAddExtra} className="flex gap-3 mb-4 flex-wrap">
          <select value={extraForm.technicianId} onChange={e => setExtraForm({ ...extraForm, technicianId: e.target.value })} required
            className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring min-w-[180px]">
            <option value="">Técnico...</option>
            {technicians.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <input value={extraForm.description} onChange={e => setExtraForm({ ...extraForm, description: e.target.value })} required placeholder="Descrição"
            className="flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring min-w-[200px]" />
          <input type="number" value={extraForm.points || ''} onChange={e => setExtraForm({ ...extraForm, points: Number(e.target.value) })} required placeholder="Pontos" min={1}
            className="w-24 rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring" />
          <button type="submit" className="rounded-lg gradient-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 transition-opacity">Adicionar</button>
        </form>
        {technicians.map(tech => {
          const wd = getWeekData(tech.id, selectedMonth, selectedWeek);
          if (wd.extras.length === 0) return null;
          return (
            <div key={tech.id} className="mb-3">
              <div className="flex items-center gap-2 mb-1">
                <TechAvatar techId={tech.id} name={tech.name} size="xs" />
                <p className="text-xs font-medium text-muted-foreground">{tech.name}</p>
              </div>
              {wd.extras.map(ex => (
                <div key={ex.id} className="flex items-center justify-between rounded-lg bg-muted/50 px-4 py-2 mb-1">
                  <div className="flex flex-col">
                    <span className="text-sm text-card-foreground">{ex.description}</span>
                    {ex.createdAt && (
                      <span className="text-[10px] text-muted-foreground">
                        {new Date(ex.createdAt).toLocaleDateString('pt-BR')} às {new Date(ex.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-display font-bold text-accent">{ex.points} pts</span>
                    <button onClick={() => handleRemoveExtra(tech.id, tech.name, ex)} className="text-muted-foreground hover:text-destructive transition-colors">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {/* Pedidos de Ponto Extra (gestão centralizada) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <ExtraPointRequestsPanel title="Pedidos de Ponto Extra" />
        <ExtraPointsMonthlyHistory />
      </div>

      <div className="rounded-xl border bg-card p-5">
        <h2 className="font-display text-lg font-semibold text-card-foreground mb-4">Consolidação do Mês</h2>
        {technicians.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">Nenhum técnico cadastrado. Importe dados para começar.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  {['Técnico', 'Total', 'Resolv.', 'N.Resolv.', 'Sem Ret.', 'Agend.', 'NPS%', 'Nota', 'Coleta', 'Envio', 'Extras', 'Final'].map(h => (
                    <th key={h} className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {technicians.map(tech => {
                  const md = getMonthData(tech.id, selectedMonth);
                  return (
                    <motion.tr key={tech.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="border-b border-border/50">
                      <td className="px-3 py-2 font-medium text-card-foreground">
                        <div className="flex items-center gap-2"><TechAvatar techId={tech.id} name={tech.name} size="xs" /><span>{tech.name}</span></div>
                      </td>
                      <td className="px-3 py-2 font-semibold text-foreground">{md.chatTotal.totalChamados}</td>
                      <td className="px-3 py-2 text-success">{md.chatTotal.resolvidos}</td>
                      <td className="px-3 py-2 text-destructive">{md.chatTotal.naoResolvidos}</td>
                      <td className="px-3 py-2 text-muted-foreground">{md.chatTotal.semRetorno}</td>
                      <td className="px-3 py-2 text-muted-foreground">{md.chatTotal.agendados}</td>
                      <td className="px-3 py-2 text-primary">{md.chatTotal.nps}%</td>
                      <td className="px-3 py-2 text-primary">{md.chatTotal.notaCliente}</td>
                      <td className="px-3 py-2 text-accent">{md.partsTotal.coletaTotal}</td>
                      <td className="px-3 py-2 text-warning">{md.partsTotal.envioTotal}</td>
                      <td className="px-3 py-2 text-card-foreground">{md.extrasTotal}</td>
                      <td className="px-3 py-2 font-display font-bold text-primary">{md.finalScore}</td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Closure Reasons per Technician */}
      {technicians.some(t => {
        const md = getMonthData(t.id, selectedMonth);
        return md.chatTotal.closureReasons && Object.keys(md.chatTotal.closureReasons).length > 0;
      }) && (
        <div className="rounded-xl border bg-card p-5">
          <h2 className="font-display text-lg font-semibold text-card-foreground mb-4 flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-accent" /> Motivos de Fechamento por Técnico
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {technicians.map(tech => {
              const md = getMonthData(tech.id, selectedMonth);
              const reasons = md.chatTotal.closureReasons;
              if (!reasons || Object.keys(reasons).length === 0) return null;
              const sorted = Object.entries(reasons).sort((a, b) => b[1] - a[1]);
              return (
                <div key={tech.id} className="rounded-lg border bg-muted/30 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <TechAvatar techId={tech.id} name={tech.name} size="xs" />
                    <p className="text-sm font-semibold text-card-foreground">{tech.name}</p>
                  </div>
                  <p className="text-xs text-muted-foreground mb-2">Total: {md.chatTotal.totalChamados}</p>
                  <div className="space-y-1">
                    {sorted.map(([reason, count]) => {
                      const pct = md.chatTotal.totalChamados > 0 ? Math.round(count / md.chatTotal.totalChamados * 1000) / 10 : 0;
                      return (
                        <div key={reason} className="flex justify-between items-center text-xs">
                          <span className="text-card-foreground truncate mr-2">{reason}</span>
                          <span className="text-muted-foreground shrink-0">{count} <span className="text-[10px]">({pct}%)</span></span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
