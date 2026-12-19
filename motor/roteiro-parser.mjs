// =====================================================================================
// Soap — PARSER DE ROTEIRO (extrai falas limpas e timestamps [0:00–0:03] para narração)
// Remove rubricas visuais ("Na tela:", "Visual:", "Cena:"), títulos e blocos de post/hashtags.
// =====================================================================================

function paraSegundos(str) {
  const partes = String(str || '').trim().split(':').map(Number);
  if (partes.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (partes.length === 2) return partes[0] * 60 + partes[1];
  if (partes.length === 3) return partes[0] * 3600 + partes[1] * 60 + partes[2];
  return null;
}

function limparFala(txt) {
  return String(txt || '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*(?:fala|narra[çc][ãa]o|locu[çc][ãa]o|voz)\s*:\s*/i, '')
    .replace(/^["“]|["”]$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const RE_SECAO_FIM = /^\s*(?:LEGENDA(?:\s+DO\s+POST)?|DESCRI[ÇC][ÃA]O(?:\s+DO\s+V[ÍI]DEO)?|HASHTAGS?|TAGS?|MINIATURA|THUMBNAIL|CAPA|OBSERVA[ÇC][ÕO]ES)\s*:/i;
const RE_RUBRICA = /^\s*(?:na\s+tela|visual|cena|c[âa]mera|imagem|gr[áa]fico|texto\s+na\s+tela|b-?roll|sfx|som|efeito|m[úu]sica|transi[çc][ãa]o|a[çc][ãa]o)\s*:/i;
const RE_CABECALHO_ROTEIRO = /^\s*(?:ROTEIRO|SCRIPT|FALAS?)\s*:?\s*$/i;
const RE_TITULO = /^\s*T[ÍI]TULO\s*:\s*(.+)$/i;
const RE_INTERVALO = /^\s*[\[(]?\s*(\d{1,2}:\d{2}(?::\d{2})?)\s*[–—\-aà]\s*(\d{1,2}:\d{2}(?::\d{2})?)\s*[\])]?\s*[:\-–—]?\s*(.*)$/;
const RE_MARCA_UNICA = /^\s*[\[(]\s*(\d{1,2}:\d{2}(?::\d{2})?)\s*[\])]\s*[:\-–—]?\s*(.*)$/;

/**
 * Extrai blocos falados e timestamps de um roteiro gerado ou digitado.
 * @param {string} bruto
 * @returns {{ tituloSugerido: string, temTimestamps: boolean, duracaoTotal: number, blocos: Array<{ id: number, inicio: number|null, fim: number|null, texto: string }>, textoFalado: string }}
 */
export function extrairFalasDoRoteiro(bruto) {
  const linhas = String(bruto || '').replace(/\r\n/g, '\n').split('\n');
  let tituloSugerido = '';
  const blocosTs = [];
  const linhasLivres = [];
  let atual = null;

  for (const linhaRaw of linhas) {
    const linha = linhaRaw.trim();
    if (!linha) {
      atual = null;
      continue;
    }
    if (RE_SECAO_FIM.test(linha)) break;
    if (/^#[\p{L}\d_]+(?:\s+#[\p{L}\d_]+)+$/u.test(linha)) break;

    const mTit = linha.match(RE_TITULO);
    if (mTit) {
      if (!tituloSugerido) tituloSugerido = limparFala(mTit[1]);
      continue;
    }
    if (RE_CABECALHO_ROTEIRO.test(linha)) continue;
    if (RE_RUBRICA.test(linha)) {
      atual = null;
      continue;
    }
    // Linha inteira entre parênteses/colchetes sem dígitos de tempo = rubrica de cena
    if (/^[\[(][^0-9\])]+[\])]$/.test(linha)) continue;

    const mInt = linha.match(RE_INTERVALO);
    if (mInt) {
      const inicio = paraSegundos(mInt[1]);
      const fim = paraSegundos(mInt[2]);
      const texto = limparFala(mInt[3]);
      if (inicio !== null && fim !== null && fim > inicio) {
        atual = { id: blocosTs.length + 1, inicio, fim, texto };
        blocosTs.push(atual);
        continue;
      }
    }

    const mUni = linha.match(RE_MARCA_UNICA);
    if (mUni) {
      const inicio = paraSegundos(mUni[1]);
      const texto = limparFala(mUni[2]);
      if (inicio !== null) {
        atual = { id: blocosTs.length + 1, inicio, fim: null, texto };
        blocosTs.push(atual);
        continue;
      }
    }

    const textoLimpo = limparFala(linha);
    if (!textoLimpo) continue;

    if (atual) {
      atual.texto = atual.texto ? `${atual.texto} ${textoLimpo}` : textoLimpo;
    } else {
      linhasLivres.push(textoLimpo);
    }
  }

  // Se havia blocos com timestamp, preenche fim ausente usando o próximo início
  const blocosComFala = blocosTs.filter((b) => b.texto);
  if (blocosComFala.length > 0) {
    for (let i = 0; i < blocosComFala.length; i++) {
      blocosComFala[i].id = i + 1;
      if (blocosComFala[i].fim === null) {
        const prox = blocosComFala[i + 1];
        blocosComFala[i].fim = prox ? prox.inicio : blocosComFala[i].inicio + 4;
      }
    }
    const duracaoTotal = Math.max(...blocosComFala.map((b) => b.fim || 0));
    const textoFalado = blocosComFala.map((b) => b.texto).join('\n');
    if (!tituloSugerido) tituloSugerido = blocosComFala[0].texto.slice(0, 70);
    return { tituloSugerido, temTimestamps: true, duracaoTotal, blocos: blocosComFala, textoFalado };
  }

  // Fallback: roteiro sem timestamps (texto corrido / parágrafos)
  const blocosLivres = linhasLivres.map((texto, idx) => ({ id: idx + 1, inicio: null, fim: null, texto }));
  const textoFalado = linhasLivres.join('\n');
  if (!tituloSugerido && linhasLivres.length) tituloSugerido = linhasLivres[0].slice(0, 70);
  return { tituloSugerido, temTimestamps: false, duracaoTotal: 0, blocos: blocosLivres, textoFalado };
}
