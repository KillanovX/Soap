// =====================================================================================
// VolktraEditor (Soap) — GERADOR DE ROTEIROS e PERGUNTAS DE TEXTO (Roteiro + YouTube)
// Usa o orquestrador multi-conta (ia-executor.mjs): Claude Code (--tools "") ou Antigravity (ACP
// com tools bloqueadas), com fallback automático entre contas da fila se atingir limite.
// O roteiro NÃO é guardado (só os PERFIS de roteiro, em roteiro-perfis.mjs).
// =====================================================================================
import os from 'node:os';
import { contasIA, resolver } from './claude-escolha.mjs';
import { executarComFallback } from './ia-executor.mjs';
import { lerPerfil, blocoDoPerfil } from './roteiro-perfis.mjs';
import { lerJsonKit } from '../motor/premium.mjs';

// banco de ganchos e chamadas finais do Kit Premium (premium\\ganchos.json): entra no prompt como inspiração
function blocoGanchos() {
  const g = lerJsonKit('ganchos.json');
  if (!g?.ganchos?.length) return '';
  return ['BANCO DE GANCHOS QUE FUNCIONAM (inspiração: adapte ao assunto, não copie igual; ___ = complete):',
    ...g.ganchos.map((x) => `- [${x.cat}] ${x.txt}`), 'CHAMADAS FINAIS QUE FUNCIONAM:', ...(g.chamadas || []).map((x) => `- [${x.cat}] ${x.txt}`)].join('\n');
}

const TIPOS = {
  fala: 'vídeo curto em que a própria pessoa fala para a câmera',
  narracao: 'narração em off (a pessoa grava só a voz) por cima de imagens/vídeos',
  animado: 'vídeo animado/explicativo feito do zero (motion graphics, textos e ícones na tela)',
  tutorial: 'tutorial com gravação de tela, passo a passo',
};
const TONS = {
  informativo: 'informativo e direto', engracado: 'engraçado e leve', polemico: 'polêmico, que gera comentário',
  inspirador: 'inspirador/motivacional', vendas: 'de vendas (persuasivo, com oferta e chamada para comprar)', curiosidade: 'de curiosidade/mistério',
};
const DURACOES = { 15: '15 segundos (~40 palavras)', 30: '30 segundos (~80 palavras)', 60: '1 minuto (~150 palavras)', 90: '1 minuto e meio (~220 palavras)', 180: '3 minutos (~450 palavras)', 600: '8 a 10 minutos (vídeo longo do YouTube)' };

function montarPrompt(d, perfil = null) {
  const tipo = TIPOS[d.tipo] || TIPOS.fala;
  const tom = TONS[d.tom] || TONS.informativo;
  const dur = DURACOES[d.duracao] || DURACOES[30];
  return [
    'Você é roteirista de vídeos para redes sociais (Reels, TikTok, YouTube Shorts, Kwai e YouTube). Escreva em português do Brasil.',
    'Não use ferramentas: responda só com o roteiro, pronto para o usuário copiar e colar.',
    '',
    `IDEIA DO USUÁRIO: «${String(d.ideia).slice(0, 4000)}»`,
    `Tipo de vídeo: ${tipo}. Tom: ${tom}. Duração: ${dur}.`,
    d.publico ? `Público: ${String(d.publico).slice(0, 300)}.` : '',
    d.chamada ? `Chamada final que o usuário quer: «${String(d.chamada).slice(0, 200)}».` : perfil ? 'Termine com uma chamada para ação no mesmo jeito dos textos-modelo do canal.' : 'Termine com uma chamada para ação que combine com o assunto (comentar, seguir, salvar ou comprar).',
    '',
    perfil ? blocoDoPerfil(perfil) : '',
    '',
    d.gancho ? `Gancho que o usuário escolheu (adapte ao assunto): «${String(d.gancho).slice(0, 200)}».` : '',
    blocoGanchos(),
    '',
    perfil ? 'Regras gerais (quando o perfil do canal mandar diferente, vale o perfil):' : 'Regras de roteiro que funcionam:',
    '- GANCHO nos primeiros 1,5 segundos: uma frase curta que prende (pergunta, promessa, número ou afirmação forte). Nada de "oi, gente".',
    '- Frases curtas, faladas, fáceis de ler em voz alta. Uma ideia por frase. Ritmo: algo novo a cada 3 a 6 segundos.',
    '- Respeite a duração pedida (conte as palavras).',
    '- Se citar números, leis, preços ou datas, marque com [CONFERIR] para o usuário verificar.',
    '',
    'FORMATO DA RESPOSTA (texto simples, sem tabelas, sem markdown com # ou **):',
    'TÍTULO: <título curto do vídeo>',
    '',
    'ROTEIRO:',
    perfil ? '<o texto que vai ser falado/mostrado, no formato dos textos-modelo do canal; se eles não tiverem formato próprio, em blocos curtos com o tempo aproximado, ex.: [0:00–0:03] ...>'
      : '<o texto que vai ser falado/mostrado, em blocos curtos, cada bloco com o tempo aproximado, ex.: [0:00–0:03] ...>',
    d.tipo === 'animado' || d.tipo === 'tutorial' || d.tipo === 'narracao'
      ? '<em cada bloco, numa linha começando com "Na tela:", diga o que aparece (texto grande, ícone, cena, passo)>' : '<em cada bloco, numa linha começando com "Na tela:", sugira o texto que pula na tela ou o corte>',
    '',
    'LEGENDA DO POST:',
    '<2 a 4 linhas para a descrição do post>',
    '',
    'HASHTAGS:',
    '<8 a 12 hashtags em uma linha>',
  ].join('\n').replace(/\n{3,}/g, '\n\n');
}

const ocupados = new Set(); // um pedido por vez em cada tipo (roteiro, ideias, seo...)

// Pergunta texto puro para a IA escolhida (Claude ou Antigravity ACP), com fallback automático entre contas.
// Mantém o nome `perguntarClaude` para compatibilidade com a área YouTube e servidor.mjs.
export function perguntarClaude(prompt, { modelo: m = '', esforco: e = '', contaId, chave = 'roteiro', aoCancelar, aoEvento = () => {}, etapas = {} } = {}) {
  if (ocupados.has(chave)) return Promise.reject(new Error('A IA ainda está respondendo o pedido anterior. Espere terminar.'));
  ocupados.add(chave);
  const esc = resolver(m || '', e || '', contaId);

  return executarComFallback(contasIA, prompt, {
    cwd: os.tmpdir(),
    modo: 'texto',
    contaId: esc.contaId,
    modelo: esc.modelo,
    esforco: esc.esforco,
    timeoutMs: 5 * 60_000,
    aoCancelar,
    aoEvento: (ev) => {
      if (ev.tipo === 'etapa') aoEvento({ tipo: 'etapa', txt: ev.txt });
      else if (ev.tipo === 'init') {
        const provNome = ev.conta?.provedor === 'antigravity' ? 'Antigravity' : 'Claude';
        aoEvento({ tipo: 'etapa', txt: `${provNome} conectado${ev.model ? ` (${ev.model})` : ''}` });
      } else if (ev.tipo === 'pensando') {
        aoEvento({ tipo: 'etapa', txt: etapas.pensando || 'Pensando...' });
      } else if (ev.tipo === 'escrevendo') {
        aoEvento({ tipo: 'etapa', txt: etapas.escrevendo || 'Escrevendo...' });
      } else if (ev.tipo === 'texto') {
        aoEvento({ tipo: 'texto', delta: ev.delta });
      } else if (ev.tipo === 'troca-conta') {
        aoEvento({ tipo: 'etapa', txt: `Limite em "${ev.de?.nome}". Retomando em "${ev.para?.nome}"...` });
      }
    },
  }).then((res) => {
    if (!res.texto) throw new Error('A IA terminou sem devolver texto. Tente de novo.');
    return res.texto;
  }).finally(() => {
    ocupados.delete(chave);
  });
}

// d = { ideia, tipo, tom, duracao, publico, chamada, modelo, esforco?, contaId?, perfil? } -> Promise<texto>
export function gerarRoteiro(d, aoCancelar, aoEvento = () => {}) {
  if (!String(d.ideia || '').trim()) return Promise.reject(new Error('Escreva a ideia do vídeo.'));
  if (ocupados.has('roteiro')) return Promise.reject(new Error('Já estou escrevendo um roteiro. Espere terminar.'));
  const perfil = d.perfil ? lerPerfil(d.perfil) : null;
  if (d.perfil && !perfil) return Promise.reject(new Error('Esse perfil de roteiro não existe mais. Escolha outro.'));
  return perguntarClaude(montarPrompt(d, perfil), {
    modelo: d.modelo,
    esforco: d.esforco,
    contaId: d.contaId,
    chave: 'roteiro',
    aoCancelar,
    aoEvento,
    etapas: { pensando: 'Pensando no gancho e na estrutura...', escrevendo: 'Escrevendo o roteiro...' },
  });
}
