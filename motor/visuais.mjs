// =====================================================================================
// VolktraEditor — VISUAIS do vídeo animado (paletas de cores + ícones desenhados por código)
// Usado pelo motor\animado.mjs (manda para a página animado.html) e pela interface (/api/visuais).
//
//   node motor\visuais.mjs            lista as paletas e os nomes dos ícones
//
// Paleta: fundo [cima, baixo], acento (cor principal: destaques, ícones, barras), acento2 (2º destaque),
//         texto, fraco (texto secundário), card (fundo dos cartões), borda, grade (desenho do fundo), claro (fundo claro?)
// Ícones: traço 24x24 (estilo linha), desenhados com Path2D na cor do acento. Também vale emoji ("💰")
//         ou um arquivo de imagem da pasta materiais\ do vídeo ("materiais/logo.png").
// =====================================================================================
import { fileURLToPath } from 'node:url';
import { carregarPremium } from './premium.mjs';

// O PROGRAMA traz só o básico: a paleta Volktra, o estilo Explicativo e o corte seco.
// Estilos, paletas e transições prontos vêm do KIT PREMIUM (premium\visuais.mjs) ou são criados pelo usuário
// (menu Importar biblioteca / Estilos de vídeo → o Claude acrescenta aqui, nas listas abaixo).
export const PALETAS = {
  'oficina-8bit': {
    nome: 'Oficina 8-bit', fundo: ['#10122B', '#222449'], acento: '#F6D649', acento2: '#91D4FA',
    texto: '#F0EFFF', fraco: '#9696B9', card: '#0D0D1C', borda: '#E1E0EF', grade: '#25284C', claro: false,
  },
  volktra:  { nome: 'Volktra (preto e verde)', fundo: ['#050605', '#0b160d'], acento: '#22F23C', acento2: '#FFE500', texto: '#FFFFFF', fraco: '#9DB5A1', card: 'rgba(255,255,255,0.06)', borda: 'rgba(34,242,60,0.55)', grade: 'rgba(34,242,60,0.06)' },
};
export const PALETA_PADRAO = 'volktra';

// ESTILOS DE EDIÇÃO do vídeo animado
//   fonteTitulo  títulos e palavras grandes · fonteTexto  texto corrido (null = Segoe UI negrito)
//   fundo        padrao | (os do kit: cinema | pixel | noticia | caderno | neon | ...) · transicao padrão
//   brutal = cartões com contorno grosso e sombra dura · tituloFixo  o "titulo" de cada cena fica no topo (2 linhas, a 2ª colorida)
//   paletaAlt = fundo que alterna a cada cena · legenda  ajustes padrão da legenda (só com narração; false = sem legenda)
//   musica       música padrão (id do motor\musica.mjs ou da biblioteca de sons do usuário; false = sem música)
export const ESTILOS = {
  'oficina-8bit': {
    nome: 'Oficina 8-bit', desc: 'Motor em corte com peças em movimento, partículas, conta-giros e cartelas pixeladas. Do detalhe em câmera lenta ao som da rotação plena.',
    paleta: 'oficina-8bit', fonteTitulo: 'press-start-2p-400.ttf', fonteTexto: 'press-start-2p-400.ttf',
    fundo: 'padrao', transicao: 'corte', musica: false, legenda: false, progresso: false,
  },
  padrao: {
    nome: 'Explicativo', desc: 'Cards, listas, números e gráficos com ícones, fundo animado suave.',
    paleta: null, fonteTitulo: 'ariblk.ttf', fonteTexto: null, fundo: 'padrao', transicao: 'corte', musica: false,
  },
};
// fontes extras da página (Serifa ~palavra~, Mono, Script, Fina): vêm com o kit
export const FONTES_EXTRAS = {};
export const ESTILO_PADRAO = 'padrao';

// TRANSIÇÕES (troca de uma cena para a outra). "movimento" = a própria cena se mexe; "cobre" = algo cobre a tela e revela a próxima.
export const TRANSICOES = {
  corte:    { nome: 'Corte seco', desc: 'Troca na hora, os elementos pulam na tela.', tipo: 'movimento' },
};
export let TRANSICOES_MISTURA = [];

// ---------- Kit Premium (pasta premium\): soma os estilos, paletas e transições prontos
const KIT = await carregarPremium('visuais.mjs');
if (KIT) {
  Object.assign(PALETAS, KIT.PALETAS || {});
  for (const [id, aj] of Object.entries(KIT.AJUSTES_ESTILOS || {})) if (ESTILOS[id]) Object.assign(ESTILOS[id], aj);
  for (const [id, e] of Object.entries(KIT.ESTILOS || {})) if (!ESTILOS[id]) ESTILOS[id] = e; // estilo criado pelo usuário com o mesmo id vale primeiro
  Object.assign(FONTES_EXTRAS, KIT.FONTES_EXTRAS || {});
  Object.assign(TRANSICOES, KIT.TRANSICOES || {});
  if (KIT.TRANSICOES_MISTURA) TRANSICOES_MISTURA = KIT.TRANSICOES_MISTURA;
}
// transição padrão: a do estilo; sem o kit, o corte seco
export const TRANSICAO_PADRAO = TRANSICOES.deslizar ? 'deslizar' : 'corte';


// cores com significado (iguais aos textos que pulam): verde sucesso · vermelho erro/perigo · ouro destaque/final
export const CORES = { verde: '#2BE36B', vermelho: '#FF4545', ouro: '#FFC400', branco: '#FFFFFF', azul: '#3DA5FF', roxo: '#B15CFF', laranja: '#FF8A1F', rosa: '#FF5FA8', preto: '#0E1726' };

// paleta pronta para a página: base + "cores" do edicao.json por cima (ex.: { "acento": "#FF0000" })
export function resolverPaleta(nome, cores = {}) {
  const base = PALETAS[nome] || PALETAS[PALETA_PADRAO];
  const p = { ...base };
  for (const [k, v] of Object.entries(cores || {})) if (k in base && v) p[k] = CORES[v] || v;
  return p;
}

// ícones em linha (viewBox 24x24). Pontos usam "h.01" (com ponta redonda viram bolinhas).
export const ICONES = {
  check: 'M5 12.5l4.5 4.5L19 7',
  lapis: 'M4 20l4.5-1 11-11a2.1 2.1 0 0 0-3-3l-11 11z M14.5 6.5l3 3',
  x: 'M6 6l12 12M18 6L6 18',
  mais: 'M12 5v14M5 12h14',
  menos: 'M5 12h14',
  alerta: 'M12 3.5L2.5 20h19L12 3.5z M12 10v4.5 M12 17.4h.01',
  info: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0 M12 11v5.5 M12 7.6h.01',
  pergunta: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0 M9.4 9.3a2.7 2.7 0 1 1 3.8 2.5c-.7.3-1.2 1-1.2 1.8v.5 M12 17.2h.01',
  dinheiro: 'M2.5 6.5h19v11h-19z M9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0 M5.5 9.5v5 M18.5 9.5v5',
  moeda: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0 M15 9.3c-.5-.9-1.6-1.4-3-1.4-1.7 0-3 .9-3 2.1 0 2.9 6 1.5 6 4.4 0 1.3-1.3 2.1-3 2.1-1.4 0-2.6-.6-3.1-1.5 M12 6.3v1.6 M12 16.5v1.4',
  carteira: 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M3 7l12-3.5V7 M16 13.5h.01',
  cofrinho: 'M4 12c0-3.5 3.5-6 8-6s8 2.5 8 6c0 2-1 3.6-2.6 4.6V20h-3v-2.2a10 10 0 0 1-4.8 0V20h-3v-3.4C5 15.6 4 14 4 12z M20 10.5h1.5 M9 6.5l-1-3 3 1.5 M15.5 11h.01',
  documento: 'M6 2.5h8.5L19 7v14.5H6z M14 2.5V7.5h5 M9 12.5h7 M9 16.5h7',
  calendario: 'M3.5 5.5h17v15h-17z M3.5 10h17 M8 3v5 M16 3v5 M8 14h.01 M12 14h.01 M16 14h.01 M8 17h.01 M12 17h.01',
  relogio: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0 M12 7v5l3.3 2',
  casa: 'M3 11l9-7.5 9 7.5 M5 9.5V20h14V9.5 M10 20v-6h4v6',
  carro: 'M3 13l2.2-6h13.6L21 13v5H3z M3 13h18 M6.5 18v2 M17.5 18v2 M7 15.5h.01 M17 15.5h.01',
  maleta: 'M3 7.5h18v12.5H3z M8.5 7.5V4.5h7v3 M3 13h18 M12 12v2',
  banco: 'M3 9.5L12 4l9 5.5 M5 10v8 M9.6 10v8 M14.4 10v8 M19 10v8 M3 20.5h18',
  cartao: 'M2.5 5.5h19v13h-19z M2.5 10h19 M6.5 15h4',
  calculadora: 'M5 2.5h14v19H5z M8 5.5h8v4H8z M8.5 13.5h.01 M12 13.5h.01 M15.5 13.5h.01 M8.5 17.5h.01 M12 17.5h.01 M15.5 17.5h.01',
  porcentagem: 'M19 5L5 19 M5 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M15 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  'grafico-sobe': 'M3 3v18h18 M7 15l4-4 3 3 6-6 M15 8h5v5',
  'grafico-cai': 'M3 3v18h18 M7 9l4 4 3-3 6 6 M15 16h5v-5',
  barras: 'M3 21h18 M6 17v-5 M10.5 17V7 M15 17v-8 M19.5 17V4',
  pizza: 'M12 3a9 9 0 1 0 9 9h-9z M15 2.8A9 9 0 0 1 21.2 9H15z',
  usuario: 'M8 7.5a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7',
  familia: 'M5 6.5a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M14.5 8a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0 M2 20.5c0-3.6 2.7-6.3 6-6.3s6 2.7 6 6.3 M14.5 20.5c0-2.6 1.1-4.6 2.5-4.6s4.5 1.4 4.5 4.6',
  saude: 'M12 21s-8.5-5-8.5-11.2A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 2.8C20.5 16 12 21 12 21z M12 10.5v5 M9.5 13h5',
  coracao: 'M12 20.5s-8.5-5-8.5-11A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 2.5c0 6-8.5 11-8.5 11z',
  educacao: 'M2 9.5l10-5 10 5-10 5z M6 11.5v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5 M22 9.5v6',
  celular: 'M7 2.5h10v19H7z M11 18.5h2',
  computador: 'M3 4h18v12H3z M8 20.5h8 M12 16v4.5',
  cadeado: 'M5 11h14v10H5z M8 11V7.5a4 4 0 0 1 8 0V11 M12 15v2.5',
  escudo: 'M12 3l8 3v6c0 5-3.5 8.2-8 9.5-4.5-1.3-8-4.5-8-9.5V6z M8.5 12l2.5 2.5 4.5-5',
  lampada: 'M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z',
  estrela: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z',
  trofeu: 'M7.5 4h9v5a4.5 4.5 0 0 1-9 0z M7.5 6H4c0 2.8 1.6 4.4 3.8 4.6 M16.5 6H20c0 2.8-1.6 4.4-3.8 4.6 M12 13.5v3.5 M8 21h8 M9.5 17h5v4h-5z',
  alvo: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0 M7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0 M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0',
  presente: 'M3 8h18v4H3z M5 12v9h14v-9 M12 8v13 M12 8C10 4 6 4 6 6.3S10 8 12 8z M12 8c2-4 6-4 6-1.7S14 8 12 8z',
  carrinho: 'M2.5 4h2.2l2.6 11h11.2L21 7.5H6.2 M8.5 19.5a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0 M15.5 19.5a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0',
  lupa: 'M4 10.5a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0 M15.5 15.5L21 21',
  olho: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  sino: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l2 2H4z M10 21a2 2 0 0 0 4 0',
  chat: 'M4 4.5h16v11H9l-5 4z M8 9h8 M8 12h5',
  marcador: 'M6 3.5h12v17l-6-4.5-6 4.5z',
  enviar: 'M21 3.5L10.5 14 M21 3.5l-6.5 17-4-6.5-6.5-4z',
  raio: 'M13 2.5L4.5 14H11l-1 7.5L18.5 10H12z',
  fogo: 'M12 21.5c3.9 0 7-2.7 7-6.8 0-3.9-2.9-5.9-4-8.7-1 1.9-2 2.9-3 2.9 0-2.1-1-4.1-3-6.4 0 4.1-4 6.2-4 12.2 0 4.1 3.1 6.8 7 6.8z',
  mundo: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0 M3 12h18 M12 3c2.6 2.5 4 5.7 4 9s-1.4 6.5-4 9c-2.6-2.5-4-5.7-4-9s1.4-6.5 4-9z',
  play: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0 M10 8.5v7l6-3.5z',
  seta: 'M4 12h16 M14 6l6 6-6 6',
  'seta-cima': 'M12 20V4 M6 10l6-6 6 6',
  'seta-baixo': 'M12 4v16 M6 14l6 6 6-6',
  recibo: 'M5.5 2.5h13v19l-2.2-1.5-2.1 1.5-2.2-1.5-2.2 1.5-2.1-1.5-2.2 1.5z M9 7.5h6 M9 11h6 M9 14.5h4',
  imposto: 'M5.5 2.5h13v19l-2.2-1.5-2.1 1.5-2.2-1.5-2.2 1.5-2.1-1.5-2.2 1.5z M15 7L9 15 M9.2 7.6h.01 M14.8 14.4h.01',
  aviao: 'M2.5 13l8-2.5L14 3.5h2l-1.5 7.5 5.5 1.5v2l-5.5-.5-1.5 6.5h-2l-1.5-6-7 .5z',
  ferramenta: 'M14.5 6.5a4 4 0 0 0 5 5l-9.5 9.5a2.1 2.1 0 0 1-3-3L16.5 8.5a4 4 0 0 1-2-2z',
  engrenagem: 'M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M12 2.5v3 M12 18.5v3 M2.5 12h3 M18.5 12h3 M5.3 5.3l2.1 2.1 M16.6 16.6l2.1 2.1 M5.3 18.7l2.1-2.1 M16.6 7.4l2.1-2.1',
  joia: 'M7 10.5v10H3.5v-10z M7 10.5l4-7.5c1.5 0 2.5 1 2.2 2.6L12.5 9.5h6.3c1.2 0 2 1.1 1.7 2.3l-1.8 7c-.2.9-1 1.7-2 1.7H7',
};

// nome é ícone, emoji ou arquivo?
export const ehArquivoIcone = (nome) => /\.(png|jpe?g|webp|svg|gif)$/i.test(String(nome || ''));
export const ehNomeIcone = (nome) => /^[a-z][a-z0-9-]*$/.test(String(nome || ''));

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  console.log('Estilos de edição ("estilo" no edicao.json):');
  for (const [id, e] of Object.entries(ESTILOS)) console.log(`  ${id.padEnd(10)} ${e.nome} — ${e.desc}`);
  console.log('');
  console.log('Transições ("transicao" no edicao.json ou em cada cena):');
  for (const [id, x] of Object.entries(TRANSICOES)) console.log(`  ${id.padEnd(10)} ${x.nome} — ${x.desc}`);
  console.log('');
  console.log('Paletas ("visual" no edicao.json):');
  for (const [id, p] of Object.entries(PALETAS)) console.log(`  ${id.padEnd(10)} ${p.nome}  (acento ${p.acento}, acento2 ${p.acento2})`);
  console.log('\nCores com nome (campo "cor"):', Object.keys(CORES).join(', '), '+ "acento", "acento2" ou #RRGGBB');
  console.log(`\nÍcones (${Object.keys(ICONES).length}) — campo "icone"; também vale emoji ("💰") ou "materiais/arquivo.png":`);
  console.log('  ' + Object.keys(ICONES).join(', '));
}
