/**
 * Corrige strings com mojibake (UTF-8 lido como Latin-1).
 * Exemplos vindos do Jira: "Ã§" → "ç", "Ã£" → "ã", "Ã©" → "é", "Ãº" → "ú", "PEÃA" → "PEÇA".
 *
 * Estratégia:
 * 1) Detecta sequências típicas de mojibake (Ã + char latino).
 * 2) Reconverte: cada char (latin1) → bytes → decodifica como UTF-8.
 * 3) Se a reconversão falhar ou piorar a string, devolve o original.
 * 4) Aplica também substituições conhecidas (HTML entities, &amp;, ™, etc.).
 */
const MOJIBAKE_HINT = /[ÃÂ][\x80-\xBF\u0080-\u00BF€™œŠŽšžŸ¡-ÿ]/;

export function fixMojibake(input: unknown): string {
  if (input == null) return '';
  let s = String(input);
  if (!s) return s;

  // Heurística: só tenta reconverter se houver sinal claro de mojibake
  if (MOJIBAKE_HINT.test(s)) {
    try {
      // Latin1 → bytes → UTF-8
      const bytes = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i) & 0xff;
      const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      // Só aceita se o resultado tiver MENOS marcadores de mojibake
      const beforeHits = (s.match(/Ã/g) || []).length;
      const afterHits = (decoded.match(/Ã/g) || []).length;
      if (decoded && afterHits < beforeHits) s = decoded;
    } catch {
      // ignora
    }
  }

  // Substituições explícitas extras
  s = s
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return s;
}

/** Aplica fixMojibake e devolve undefined se vazio (para campos opcionais). */
export function fixMojibakeOptional(input: unknown): string | undefined {
  const v = fixMojibake(input);
  return v ? v : undefined;
}
