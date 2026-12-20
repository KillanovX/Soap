// VolktraEditor — servidor da interface gráfica (sem dependências, só Node).
// Uso: node interface\servidor.mjs   → abre em http://localhost:4600
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec, spawn, spawnSync } from 'node:child_process';
import { ffmpeg } from '../motor/dependencias.mjs';
import { listarFontes, lerNomes, registrar, baixarGoogle, PASTA_FONTES, FONTE_PADRAO } from '../motor/fontes.mjs';
import { aprimorarVoz } from '../motor/voz.mjs';
import { lerBiblioteca, importarSom, atualizarSom, tirarDoCatalogo, PASTA_SONS, EXT_AUDIO as EXT_SONS, LIMITES as LIMITES_SONS } from '../motor/sons.mjs';
import { EFEITOS } from '../motor/efeitos.mjs';
import { MUSICAS as MUSICAS_PROGRAMA } from '../motor/musica.mjs';
import { TEMAS, TEMA_PADRAO, limparTema } from '../motor/temas.mjs';
import { criarEditor } from './edicao-claude.mjs';
import { escolha as escolhaClaude, salvarEscolha as salvarEscolhaClaude, contasIA, infoIA } from './claude-escolha.mjs';
import { gerarRoteiro } from './roteiro-claude.mjs';
import { promptEstilo, modeloDoEstilo } from './biblioteca.mjs';
import { pathToFileURL } from 'node:url';
import { criarModuloYouTube, SESSAO, hostLocal } from './youtube/rotas.mjs';
import { abrirJanela, abrirNoNavegadorPadrao, criarVigia, garantirIcone, PASTA_APP } from './janela.mjs';
import { info as infoDoLink, baixar as baixarLink, segundos } from '../motor/ytdlp.mjs';
import { normalizarLayout } from '../motor/layout.mjs';
import { criarAoVivo } from './aovivo.mjs';
import { criarRevisao } from './revisao.mjs';
import { criarRotasAnimado } from './animado-rotas.mjs';
import { rotasMarcas, noPedido } from './marcas.mjs';
import { rotasPerfis } from './roteiro-perfis.mjs';
import { criarGerenciadorChaves } from './chaves-api.mjs';
import { criarArmazemRoteiros } from './roteiros-salvos.mjs';
import { criarGerenciadorNarracoes } from './narracoes.mjs';
import { criarCatalogoExplainer } from './explainer-catalogo.mjs';
import { criarEditorTela } from './editor-tela.mjs';
import { criarEditorCenas } from './editor-cenas.mjs';
import { criarMidia } from './midia.mjs';
import { criarCenasUsuario } from './cenas-usuario.mjs';
import { criarAtualizacoes } from './atualizacoes.mjs';
import { temPremium, infoKit, PASTA_PREMIUM, sincronizarFontes, listarJsonKit, lerJsonKit } from '../motor/premium.mjs';
import { planejarLimpeza, limpar as limparTemporarios } from './limpeza.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..');          // pasta principal do VolktraEditor

// ---------- abrir como PROGRAMA ----------
//   --janela   (o .bat/atalho usa): o servidor roda escondido (sem a janela preta), abre a janela do app e fecha junto com ela
//   --console  com --janela: mostra o registro no console (para ver erros)
//   --navegador abre numa aba do navegador padrão (como era antes) · --sem-navegador não abre nada (testes)
const ARGS = process.argv.slice(2);
const MODO_JANELA = ARGS.includes('--janela');
if (MODO_JANELA && !ARGS.includes('--filho') && !ARGS.includes('--console')) {
  fs.mkdirSync(PASTA_APP, { recursive: true });
  const arqLog = path.join(PASTA_APP, 'servidor.log');
  try { if (fs.statSync(arqLog).size > 5_000_000) fs.truncateSync(arqLog, 0); } catch {}
  const fd = fs.openSync(arqLog, 'a');
  fs.writeSync(fd, `\n===== ${new Date().toLocaleString('pt-BR')} =====\n`);
  const filho = spawn(process.execPath, [fileURLToPath(import.meta.url), ...ARGS, '--filho'], { detached: true, windowsHide: true, stdio: ['ignore', fd, fd], cwd: process.cwd() });
  filho.unref();
  const porta = Number(process.env.PORTA || 4600);
  // espera o servidor escondido responder (ou outro VolktraEditor que já estava aberto) e fecha este console
  for (let i = 0; i < 80; i++) {
    await new Promise((ok) => setTimeout(ok, 500));
    try { if ((await fetch(`http://127.0.0.1:${porta}/api/info`)).ok) process.exit(0); } catch {}
    if (filho.exitCode !== null && filho.exitCode !== 0) break;
  }
  console.log('\n  O VolktraEditor não conseguiu abrir. Últimas linhas do registro (' + arqLog + '):\n');
  try { console.log(fs.readFileSync(arqLog, 'utf8').split('\n').slice(-25).join('\n')); } catch {}
  process.exit(1);
}
const PROJETOS = path.join(RAIZ, 'projetos');   // todos os vídeos (video-*) e narrações (voz-*) do usuário
fs.mkdirSync(PROJETOS, { recursive: true });
// botão "Editar agora" (chama o Claude Code). O que conta como "pronto" depende do tipo do pedido (cortes, carrossel...)
let aoVivo = null; // criado logo abaixo do editor (live ao vivo nos Cortes: interface\aovivo.mjs)
const editor = criarEditor(RAIZ, PROJETOS, { saida: (id) => {
  try {
    const p = JSON.parse(fs.readFileSync(path.join(PROJETOS, 'video-' + id, 'pedido.json'), 'utf8'));
    if (p.tipo === 'cortes' && p.revisar && !fs.existsSync(path.join(PROJETOS, 'video-' + id, 'cortes', 'cortes.json'))) return 'edicao.json';
    return saidaDoPedido(p);
  } catch { return 'video_editado.mp4'; }
} });
const editorCenas = criarEditorCenas({ RAIZ, pastaDoProjeto: (id) => pastaDoProjeto(id), ffmpeg, enviarArquivo: (...a) => enviarArquivo(...a), editorClaude: editor, log: (...a) => console.log(...a) });
const midia = criarMidia({ pastaDoProjeto: (id) => pastaDoProjeto(id), log: (...a) => console.log(...a) });
const cenasUsuario = criarCenasUsuario({ RAIZ, enviarArquivo: (...a) => enviarArquivo(...a), log: (...a) => console.log(...a) }); // menu Cenas (cenas\)
const editorTela = criarEditorTela({ RAIZ, pastaDoProjeto: (id) => pastaDoProjeto(id), ffmpeg, enviarArquivo: (...a) => enviarArquivo(...a), editorClaude: editor, log: (...a) => console.log(...a) });
const animados = criarRotasAnimado({ RAIZ, PROJETOS, pastaDoProjeto: (id) => pastaDoProjeto(id), slug: (t) => slug(t), ffmpeg }); // cortes em pé de animado + foto da thumbnail
const revisao = criarRevisao({ RAIZ, pastaDoProjeto: (id) => pastaDoProjeto(id), ffmpeg, log: (...a) => console.log(...a) });
aoVivo = criarAoVivo({ RAIZ, pastaDoProjeto: (id) => pastaDoProjeto(id), editor, log: (...a) => console.log(...a) });
// menu "Importar biblioteca": o Claude estuda vídeos de exemplo e cria um estilo de edição novo (projetos\estilo-<nome>\)
// também faz os ajustes e as variações de qualquer estilo (menu "Estilos de vídeo")
const lerJsonSeguro = (arq) => { try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch { return null; } };
const criadorEstilos = criarEditor(RAIZ, PROJETOS, {
  prefixo: 'estilo-', saida: 'exemplo.mp4', textoPronto: 'Estilo pronto!',
  prompt: (id, ajuste, temSaida) => promptEstilo(id, ajuste, temSaida, {
    pedido: lerJsonSeguro(path.join(PROJETOS, `estilo-${id}`, 'pedido.json')) || {},
    estilo: lerJsonSeguro(path.join(PROJETOS, `estilo-${id}`, 'estilo.json')),
  }),
});

// paletas/estilos/transições do motor\visuais.mjs — relidos quando o arquivo muda (um estilo novo criado pelo
// "Importar biblioteca" aparece na tela sem precisar fechar e abrir o servidor)
const ARQ_VISUAIS = path.join(RAIZ, 'motor', 'visuais.mjs');
let cacheVisuais = null;
async function visuais() {
  const mt = fs.statSync(ARQ_VISUAIS).mtimeMs;
  if (!cacheVisuais || cacheVisuais.mt !== mt) {
    try { cacheVisuais = { mt, ...(await import(pathToFileURL(ARQ_VISUAIS).href + '?v=' + mt)) }; }
    catch (e) { if (!cacheVisuais) throw e; console.error('visuais.mjs com erro, usando a versão anterior:', e.message); }
  }
  return cacheVisuais;
}
await visuais();
const PORTA = Number(process.env.PORTA || 4600);
// área YouTube (APIs oficiais do Google; dados em %APPDATA%\VolktraEditor\youtube) — interface\youtube\
const youtube = await criarModuloYouTube({ porta: PORTA, lerCorpo, json });
// tela "Atualizações" (motoratualizar.mjs): conferir/baixar/aplicar a versão nova e o Claude trazer de volta as mudanças do usuário
const atualizacoes = criarAtualizacoes({ RAIZ, lerCorpo, json, trabalhoRodando: () => trabalhoRodando(), log: (...a) => console.log(...a),
  sessaoOk: (req) => hostLocal(req, PORTA) && req.headers['x-volktra-sessao'] === SESSAO });
const chavesApi = criarGerenciadorChaves();
const roteirosSalvos = criarArmazemRoteiros();
const narracoes = criarGerenciadorNarracoes({ chavesApi, enviarArquivo: (...a) => enviarArquivo(...a) });
const explainerCatalogo = criarCatalogoExplainer({ RAIZ, raiz: RAIZ, enviarArquivo: (...a) => enviarArquivo(...a) });

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.json': 'application/json',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.m4v': 'video/mp4', '.mkv': 'video/x-matroska', '.srt': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.flac': 'audio/flac',
};
const EXT_VIDEO = ['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v'];
const EXT_AUDIO = ['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.opus', '.flac', '.webm']; // .webm = narração gravada no próprio app (Gravar narração)
const EXT_IMAGEM = ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif']; // materiais de apoio do vídeo animado (cards, ícones, prints)

// "Meu Vídeo Novo!" → "meu-video-novo"
function slug(txt) {
  return String(txt || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}
// nome de arquivo seguro (sem pastas, sem caracteres proibidos no Windows)
function nomeSeguro(nome) {
  const base = path.basename(String(nome || '')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  return base && base !== '.' && base !== '..' ? base.slice(0, 150) : null;
}
function pastaDoProjeto(id) {
  const s = slug(id);
  if (!s) return null;
  return path.join(PROJETOS, `video-${s}`);
}
// pedido vindo da própria tela do programa? (navegador manda Origin/Sec-Fetch-Site; programa sem navegador não manda nenhum)
function origemLocal(req) {
  const origem = req.headers.origin;
  if (origem !== undefined) return origem === `http://localhost:${PORTA}` || origem === `http://127.0.0.1:${PORTA}`;
  const site = req.headers['sec-fetch-site'];
  return site === undefined || site === 'same-origin' || site === 'none';
}
function json(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}
async function lerCorpo(req, limite = 2_000_000, bruto = false) {
  let tam = 0; const partes = [];
  for await (const p of req) { tam += p.length; if (tam > limite) throw new Error('corpo grande demais'); partes.push(p); }
  const b = Buffer.concat(partes);
  return bruto ? b : b.toString('utf8');
}

// ---------- aprimorador de voz: uma pasta voz-<nome> por narração ----------
function pastaDaVoz(id) {
  const s = slug(id);
  return s ? path.join(PROJETOS, `voz-${s}`) : null;
}
async function lerInfoVoz(pasta) {
  try { return JSON.parse(await fsp.readFile(path.join(pasta, 'voz.json'), 'utf8')); } catch { return {}; }
}
async function listarVozes() {
  const itens = await fsp.readdir(PROJETOS, { withFileTypes: true });
  const lista = [];
  for (const d of itens) {
    if (!d.isDirectory() || !d.name.startsWith('voz-')) continue;
    const pasta = path.join(PROJETOS, d.name);
    const info = await lerInfoVoz(pasta);
    const st = await fsp.stat(pasta);
    lista.push({
      id: d.name.slice(4), pasta: d.name,
      titulo: info.titulo || d.name.slice(4),
      original: info.original || null,
      pronto: fs.existsSync(path.join(pasta, 'voz_aprimorada.mp3')),
      ultimo: info.ultimo || null,
      criadoEm: info.criadoEm || st.birthtime.toISOString(),
    });
  }
  lista.sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
  return lista;
}
const vozesOcupadas = new Set();
const downloads = new Map(); // id do projeto → { status, pct, fase, velocidade, eta, erro, ctrl } (vídeo baixado por link)

// ---------- importar biblioteca: uma pasta estilo-<nome> por importação ----------
function pastaDoEstilo(id) {
  const s = slug(id);
  return s ? path.join(PROJETOS, `estilo-${s}`) : null;
}
const baixandoEstilo = new Map(); // id do estilo → { status: baixando|erro, pct, erro, ctrl } ("Clonar estilo" da área YouTube)
async function listarImportacoes() {
  const itens = await fsp.readdir(PROJETOS, { withFileTypes: true });
  const lista = [];
  for (const d of itens) {
    if (!d.isDirectory() || !d.name.startsWith('estilo-')) continue;
    const pasta = path.join(PROJETOS, d.name);
    let pedido = {}, estilo = null;
    try { pedido = JSON.parse(await fsp.readFile(path.join(pasta, 'pedido.json'), 'utf8')); } catch {}
    try { estilo = JSON.parse(await fsp.readFile(path.join(pasta, 'estilo.json'), 'utf8')); } catch {}
    const id = d.name.slice(7);
    const ed = criadorEstilos.estado(id);
    const pronto = fs.existsSync(path.join(pasta, 'exemplo.mp4'));
    const dl = baixandoEstilo.get(id); // "Clonar estilo" (área YouTube): baixando o vídeo de referência
    const status = ['editando', 'na-fila'].includes(ed?.status) ? ed.status : pronto ? 'pronto'
      : dl?.status === 'baixando' ? 'baixando' : dl?.status === 'erro' || pedido.status === 'erro-download' ? 'erro-download'
      : ed?.status === 'erro' ? 'erro' : (pedido.status === 'enviando' || pedido.status === 'baixando' ? 'enviando' : 'aguardando');
    lista.push({
      id, pasta: d.name, titulo: pedido.titulo || id, observacoes: pedido.observacoes || '', videos: pedido.videos || [],
      embutido: !!pedido.embutido, baseDe: pedido.baseDe || null, doPrompt: !!pedido.doPrompt,
      origem: pedido.origem || null, baixando: dl ? { pct: Math.round(dl.pct || 0), erro: dl.erro || null } : null,
      estilo, pronto, status, criadoEm: pedido.criadoEm || (await fsp.stat(pasta)).birthtime.toISOString(),
      ultimaEtapa: ed?.etapas?.at(-1)?.texto || null, posicaoFila: ed?.posicaoFila || 0,
      versao: pronto ? Math.round(fs.statSync(path.join(pasta, 'exemplo.mp4')).mtimeMs) : 0,
    });
  }
  lista.sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
  return lista;
}

// ---------- biblioteca de estilos (menu "Estilos de vídeo"): todos os estilos do ESTILOS, os de fábrica e os criados ----------
// pasta estilo-* de cada estilo (pelo estilo.json; a importação/variação ganha da pasta de ajustes de fábrica)
function pastasPorEstilo() {
  const mapa = new Map();
  for (const d of fs.readdirSync(PROJETOS, { withFileTypes: true })) {
    if (!d.isDirectory() || !d.name.startsWith('estilo-')) continue;
    const est = lerJsonSeguro(path.join(PROJETOS, d.name, 'estilo.json'));
    if (!est?.id) continue;
    const embutido = !!lerJsonSeguro(path.join(PROJETOS, d.name, 'pedido.json'))?.embutido;
    const atual = mapa.get(est.id);
    if (!atual || (atual.embutido && !embutido)) mapa.set(est.id, { pasta: d.name.slice(7), embutido });
  }
  return mapa;
}
// vídeo de exemplo de um estilo: o mais novo entre o exemplo.mp4 da pasta e o vídeo do modelo em exemplos\
function exemploDoEstilo(estiloId, pastaId) {
  let melhor = null;
  for (const arq of [pastaId && path.join(PROJETOS, `estilo-${pastaId}`, 'exemplo.mp4'), path.join(RAIZ, modeloDoEstilo(estiloId), 'video_editado.mp4')]) {
    if (!arq) continue;
    try { const m = fs.statSync(arq).mtimeMs; if (!melhor || m > melhor.m) melhor = { arq, m }; } catch {}
  }
  return melhor;
}
// prévias curtas do estilo (motor\previas-estilos.mjs): { vertical: versão, horizontal: versão } — 0 = não tem
function previasDoEstilo(id) {
  const v = (o) => { for (const p of [path.join(AQUI, 'publico'), path.join(PASTA_PREMIUM, 'publico')]) { try { return Math.round(fs.statSync(path.join(p, 'estilos', 'previas', `${id}-${o}.mp4`)).mtimeMs); } catch {} } return 0; };
  return { vertical: v('vertical'), horizontal: v('horizontal') };
}
function anotarAjuste(pastaId, texto) {
  const arq = path.join(PROJETOS, `estilo-${pastaId}`, 'pedido.json');
  const p = lerJsonSeguro(arq); if (!p) return;
  p.ajustes = [...(p.ajustes || []), { texto: String(texto).slice(0, 2000), em: new Date().toISOString() }].slice(-30);
  fs.writeFileSync(arq, JSON.stringify(p, null, 1), 'utf8');
}
async function listarBiblioteca() {
  const { ESTILOS } = await visuais();
  const pastas = pastasPorEstilo();
  const estado = (pastaId) => {
    const ed = pastaId ? criadorEstilos.estado(pastaId) : null;
    return { status: ed?.status || null, ultimaEtapa: ed?.etapas?.at(-1)?.texto || null, posicaoFila: ed?.posicaoFila || 0, resumo: ed?.status === 'pronto' ? ed.resumo || null : null };
  };
  const lista = Object.entries(ESTILOS).map(([id, x]) => {
    const pastaId = pastas.get(id)?.pasta || null;
    const ped = pastaId ? lerJsonSeguro(path.join(PROJETOS, `estilo-${pastaId}`, 'pedido.json')) || {} : {};
    const ex = exemploDoEstilo(id, pastaId);
    return {
      id, nome: x.nome || id, desc: x.desc || '', pasta: pastaId,
      origem: !pastaId || ped.embutido ? 'fabrica' : ped.baseDe ? 'variacao' : ped.doPrompt ? 'descricao' : ped.origem ? 'clonado' : 'importado', baseDe: ped.baseDe || null,
      ajustes: (ped.ajustes || []).slice(-5).reverse(), exemplo: ex ? Math.round(ex.m) : 0,
      miniatura: fs.existsSync(path.join(AQUI, 'publico', 'estilos', `${id}.jpg`)) || fs.existsSync(path.join(PASTA_PREMIUM, 'publico', 'estilos', `${id}.jpg`)), ...estado(pastaId),
      previa: previasDoEstilo(id),
    };
  });
  // variações ainda sendo criadas (o estilo novo ainda não está no ESTILOS)
  for (const d of fs.readdirSync(PROJETOS, { withFileTypes: true })) {
    if (!d.isDirectory() || !d.name.startsWith('estilo-')) continue;
    const ped = lerJsonSeguro(path.join(PROJETOS, d.name, 'pedido.json'));
    const est = lerJsonSeguro(path.join(PROJETOS, d.name, 'estilo.json'));
    if (!(ped?.baseDe || ped?.doPrompt) || (est?.id && ESTILOS[est.id])) continue;
    lista.push({ id: null, nome: ped.titulo, desc: ped.baseDe ? `Variação de "${ESTILOS[ped.baseDe]?.nome || ped.baseDe}": ${ped.observacoes || ''}` : ped.observacoes || '', pasta: d.name.slice(7),
      origem: ped.baseDe ? 'variacao' : 'descricao', baseDe: ped.baseDe || null, ajustes: [], exemplo: 0, miniatura: false, ...estado(d.name.slice(7)) });
  }
  // excluídos: vão no fim com excluido: true (a tela mostra só a opção de trazer de volta)
  const ocultos = estilosExcluidos();
  return lista.map((x) => (x.id && ocultos.has(x.id) ? { ...x, excluido: true } : x));
}

// ---------- excluir estilo (Estilos de vídeo / Importar biblioteca) ----------
// O código do estilo continua no motor\visuais.mjs (vídeos já feitos com ele refazem igual); excluir = tirar o estilo das listas
// (projetos\estilos-excluidos.json: id → data) + as pastas projetos\estilo-*\ dele (vídeos de exemplo, análise) vão para a Lixeira.
// Um estilo criado depois com o mesmo id (estilo.json mais novo que a exclusão) volta a aparecer sozinho.
const ARQ_EXCLUIDOS = path.join(PROJETOS, 'estilos-excluidos.json');
function estilosExcluidos() {
  const lista = lerJsonSeguro(ARQ_EXCLUIDOS) || {};
  const ocultos = new Set(Object.keys(lista));
  if (!ocultos.size) return ocultos;
  for (const d of fs.readdirSync(PROJETOS, { withFileTypes: true })) {
    if (!d.isDirectory() || !d.name.startsWith('estilo-')) continue;
    const arq = path.join(PROJETOS, d.name, 'estilo.json'), id = lerJsonSeguro(arq)?.id;
    try { if (ocultos.has(id) && fs.statSync(arq).mtimeMs > Date.parse(lista[id])) ocultos.delete(id); } catch {}
  }
  return ocultos;
}
function marcarExcluido(id, excluir) {
  const lista = lerJsonSeguro(ARQ_EXCLUIDOS) || {};
  if (excluir) lista[id] = new Date().toISOString(); else delete lista[id];
  fs.writeFileSync(ARQ_EXCLUIDOS, JSON.stringify(lista, null, 1), 'utf8');
}
// { estiloId } = estilo da biblioteca (+ todas as pastas dele) · { pastaId } = uma importação (+ o estilo que ela criou)
async function excluirEstilo({ estiloId, pastaId }) {
  const { ESTILOS, ESTILO_PADRAO } = await visuais();
  const pastas = new Set();
  if (pastaId) {
    if (!fs.existsSync(pastaDoEstilo(pastaId))) throw Object.assign(new Error('Essa importação não existe mais.'), { status: 404 });
    pastas.add(slug(pastaId));
    const id = lerJsonSeguro(path.join(pastaDoEstilo(pastaId), 'estilo.json'))?.id;
    if (id && ESTILOS[id]) estiloId = id;
  }
  if (estiloId) {
    if (!ESTILOS[estiloId]) throw Object.assign(new Error('Não achei esse estilo.'), { status: 404 });
    if (estiloId === ESTILO_PADRAO) throw new Error('Esse é o estilo padrão do Vídeo animado: ele não pode ser excluído.');
    for (const d of fs.readdirSync(PROJETOS, { withFileTypes: true })) {
      if (d.isDirectory() && d.name.startsWith('estilo-') && lerJsonSeguro(path.join(PROJETOS, d.name, 'estilo.json'))?.id === estiloId) pastas.add(d.name.slice(7));
    }
  }
  for (const p of pastas) {
    if (['editando', 'na-fila'].includes(criadorEstilos.estado(p)?.status)) throw new Error('O Claude está mexendo nesse estilo agora. Cancele (botão Acompanhar → Cancelar) e tente de novo.');
    if (baixandoEstilo.get(p)?.status === 'baixando') throw new Error('O vídeo de referência desse estilo ainda está baixando. Espere terminar e tente de novo.');
  }
  // arquivo aberto (player, Explorer) = o Windows não deixa mover: avisa antes de apagar pela metade
  for (const p of pastas) {
    const pasta = pastaDoEstilo(p), teste = pasta + '.excluindo';
    try { await fsp.rename(pasta, teste); await fsp.rename(teste, pasta); }
    catch {
      if (fs.existsSync(teste) && !fs.existsSync(pasta)) await fsp.rename(teste, pasta).catch(() => {});
      throw new Error('Algum arquivo desse estilo está aberto (no player, no Explorer ou em outro programa). Feche e tente de novo.');
    }
  }
  const lixeira = await paraLixeira([...pastas].map(pastaDoEstilo));
  for (const p of pastas) { criadorEstilos.esquecer(p); baixandoEstilo.delete(p); }
  if (estiloId) marcarExcluido(estiloId, true);
  console.log(`[excluir] estilo ${estiloId || '-'} · pastas ${[...pastas].join(', ') || '-'} → ${lixeira ? 'Lixeira' : 'apagado'}`);
  return { ok: true, lixeira, estilo: estiloId || null, pastas: [...pastas] };
}

// o que conta como "pronto" em cada tipo de pedido (o "Editar agora" usa a mesma regra)
function saidaDoPedido(pedido) {
  return pedido?.tipo === 'cortes' ? 'cortes/cortes.json' : pedido?.tipo === 'carrossel' ? 'carrossel/carrossel.json' : 'video_editado.mp4';
}
// cortes (vários vídeos curtos) e carrossel (vários slides): lista do que foi gerado
function pecasDoProjeto(pasta, pedido) {
  try {
    if (pedido?.tipo === 'cortes') return JSON.parse(fs.readFileSync(path.join(pasta, 'cortes', 'cortes.json'), 'utf8')).cortes.map((c) => ({ n: c.n, inicio: c.inicio, fim: c.fim, titulo: c.titulo, arquivo: c.arquivo, srt: c.srt, txt: c.txt, duracao: c.duracao, legendaPost: c.legendaPost || '', hashtags: c.hashtags || [] }));
    if (pedido?.tipo === 'carrossel') { const c = JSON.parse(fs.readFileSync(path.join(pasta, 'carrossel', 'carrossel.json'), 'utf8')); return c.slides.map((arquivo) => ({ arquivo, largura: c.largura, altura: c.altura })); }
  } catch {}
  return [];
}

async function listarProjetos() {
  const itens = await fsp.readdir(PROJETOS, { withFileTypes: true });
  const lista = [];
  for (const d of itens) {
    if (!d.isDirectory() || !d.name.startsWith('video-')) continue;
    const pasta = path.join(PROJETOS, d.name);
    const arquivos = await fsp.readdir(pasta).catch(() => []);
    if (arquivos.includes('oculto.txt')) continue; // escondido da interface (a pasta continua no disco, ex.: modelos)
    let pedido = null;
    try { pedido = JSON.parse(await fsp.readFile(path.join(pasta, 'pedido.json'), 'utf8')); } catch {}
    const st = await fsp.stat(pasta);
    const id = d.name.slice(6);
    const ed = editor.estado(id);
    const saida = saidaDoPedido(pedido), temSaida = fs.existsSync(path.join(pasta, saida));
    // status: editando / na fila / erro (vem do "Editar agora") têm prioridade; senão pronto se já tem o resultado
    // cortes: quantos foram escolhidos e ainda não viraram vídeo (revisão)
    let revisaoResumo = null;
    if (pedido?.tipo === 'cortes') {
      try {
        const cfg = JSON.parse(fs.readFileSync(path.join(pasta, 'edicao.json'), 'utf8'));
        if (Array.isArray(cfg.cortes) && cfg.cortes.length) {
          const ger = new Set((JSON.parse(fs.readFileSync(path.join(pasta, 'cortes', 'cortes.json'), 'utf8').toString()).cortes || []).map((c) => c.n));
          const vivos = cfg.cortes.map((c, i) => ({ c, n: i + 1 })).filter((x) => !x.c.descartado);
          revisaoResumo = { sugeridos: vivos.length, gerados: vivos.filter((x) => ger.has(x.n)).length };
        }
      } catch { try { const cfg = JSON.parse(fs.readFileSync(path.join(pasta, 'edicao.json'), 'utf8')); if (cfg.cortes?.length) revisaoResumo = { sugeridos: cfg.cortes.filter((c) => !c.descartado).length, gerados: 0 }; } catch {} }
    }
    const pendentes = revisaoResumo ? revisaoResumo.sugeridos - revisaoResumo.gerados : 0;
    const status = ['editando', 'na-fila'].includes(ed?.status) ? ed.status
      : pedido?.revisar && pendentes > 0 && ed?.status !== 'erro' ? 'revisar'
      : temSaida ? 'pronto'
      : ed?.status === 'erro' ? 'erro' : (pedido?.status === 'enviando' ? 'enviando' : 'aguardando');
    lista.push({
      id,
      pasta: d.name,
      titulo: pedido?.titulo || d.name.slice(6),
      formato: pedido?.formato || null,
      orientacao: pedido?.orientacao || 'vertical',
      criadoEm: pedido?.criadoEm || st.birthtime.toISOString(),
      videos: arquivos.filter(a => EXT_VIDEO.includes(path.extname(a).toLowerCase()) && a !== 'video_editado.mp4' && a !== pedido?.webcam?.arquivo),
      materiais: Array.isArray(pedido?.materiais) ? pedido.materiais.length : 0,
      editado: temSaida,
      tipo: pedido?.tipo || null,
      revisao: revisaoResumo,
      aovivo: pedido?.aovivo ? (() => { const e = aoVivo.estado(id); return e && { status: e.status, gravadoSeg: e.gravadoSeg, transcritoSeg: e.transcritoSeg, cortesACada: e.cortesACada, cortadoAte: e.cortadoAte, cortes: e.cortes }; })() : null,
      pecas: pecasDoProjeto(pasta, pedido),
      temVideoEditado: arquivos.includes('video_editado.mp4'),
      thumb: arquivos.includes('thumb.jpg') ? 'thumb.jpg' : null,
      status,
      temPedido: !!pedido,
      ultimaEtapa: ed?.etapas?.at(-1)?.texto || null,
      posicaoFila: ed?.posicaoFila || 0,
      versao: temSaida ? Math.round(fs.statSync(path.join(pasta, saida)).mtimeMs) : 0,
    });
  }
  lista.sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
  return lista;
}

// ícone do programa (janela, barra de tarefas e atalho): gerado uma vez em interface\icone.png/.ico
try { garantirIcone({ RAIZ, ffmpeg: ffmpeg() }); } catch {}
// com --janela, o programa fecha quando a janela fecha — mas nunca no meio de uma edição, upload ou voz
function trabalhoRodando() {
  if (editor.ocupado() || criadorEstilos.ocupado()) return 'tem edição do Claude rodando';
  if (atualizacoes?.ocupado()) return 'tem atualização sendo baixada ou mesclada';
  if (vozesOcupadas.size) return 'tem voz sendo aprimorada';
  if ([...downloads.values(), ...baixandoEstilo.values()].some((d) => d.status === 'baixando')) return 'tem vídeo sendo baixado';
  if (aoVivo?.ocupado()) return 'tem live sendo gravada';
  if (revisao.ocupado()) return 'tem cortes sendo gerados';
  if (editorTela.ocupado() || editorCenas.ocupado()) return 'tem vídeo sendo gerado pelo editor';
  if (cenasUsuario.ocupado()) return 'tem uma cena sendo testada';
  try { if (youtube.contexto()?.uploads?.listar().some((i) => ['enviando', 'na-fila', 'thumb'].includes(i.status))) return 'tem upload do YouTube em andamento'; } catch {}
  return null;
}
// o que impede excluir UM projeto (null = pode)
function projetoOcupado(id, pasta) {
  if (['editando', 'na-fila'].includes(editor.estado(id)?.status)) return 'o Claude está editando esse vídeo (ou ele está na fila)';
  const live = aoVivo.estado(id);
  if (live && (['gravando', 'encerrando'].includes(live.status) || live.juntando)) return 'a live ainda está sendo gravada';
  if (downloads.get(id)?.status === 'baixando') return 'o vídeo ainda está sendo baixado';
  if (revisao.rodandoEm(id)) return 'os cortes estão sendo gerados';
  if (editorTela.rodandoEm(id) || editorCenas.rodandoEm(id)) return 'o Editor está gerando esse vídeo';
  try {
    const dentro = (a) => a && path.resolve(a).toLowerCase().startsWith(pasta.toLowerCase() + path.sep);
    if (youtube.contexto()?.uploads?.listar().some((i) => ['enviando', 'na-fila', 'thumb'].includes(i.status) && dentro(i.arquivo))) return 'tem um vídeo dele na fila de upload do YouTube';
  } catch {}
  return null;
}
// limpeza dos temporários: o que está em uso não é tocado (motivo aparece na tela)
let limpando = false;
function opcoesLimpeza() {
  return {
    raizes: [PROJETOS, path.join(RAIZ, 'exemplos')],
    ocupado: (pasta) => {
      const nome = path.basename(pasta);
      if (path.dirname(pasta) !== PROJETOS) return null;
      if (nome.startsWith('video-')) return projetoOcupado(nome.slice(6), pasta);
      if (nome.startsWith('voz-')) return vozesOcupadas.has(pasta) ? 'a voz está sendo aprimorada' : null;
      if (nome.startsWith('estilo-')) return criadorEstilos.ocupado() ? 'o Claude está criando ou ajustando um estilo' : null;
      return null;
    },
  };
}
// pasta inteira → Lixeira do Windows (dá para recuperar); sem Lixeira (disco sem ela, pasta grande demais) apaga de vez
async function excluirProjeto(id, pasta) {
  // arquivo aberto (player, Explorer, outro programa) = o Windows não deixa renomear: avisa antes de apagar pela metade
  const teste = pasta + '.excluindo';
  try { await fsp.rename(pasta, teste); await fsp.rename(teste, pasta); }
  catch (e) {
    if (fs.existsSync(teste) && !fs.existsSync(pasta)) await fsp.rename(teste, pasta).catch(() => {});
    throw new Error('Algum arquivo desse vídeo está aberto (no player, no Explorer ou em outro programa). Feche e tente de novo.');
  }
  const lixeira = await paraLixeira([pasta]);
  downloads.delete(id);
  editor.esquecer(id);
  console.log(`[excluir] ${path.basename(pasta)} → ${lixeira ? 'Lixeira' : 'apagado'}`);
  return { ok: true, lixeira };
}
// projeto de cortes: tira os cortes (vídeos, lista escolhida, estado da edição) e mantém o vídeo longo, a fala reconhecida e as
// medições (energia, imagem, chat) → "Editar agora" ou o menu Cortes (Já baixados) fazem cortes novos do zero, sem baixar/transcrever de novo
async function excluirCortes(id, pasta) {
  let pedido = {}; try { pedido = JSON.parse(await fsp.readFile(path.join(pasta, 'pedido.json'), 'utf8')); } catch {}
  if (pedido.tipo !== 'cortes') throw new Error('Esse vídeo não é de cortes.');
  const cortes = path.join(pasta, 'cortes');
  if (fs.existsSync(cortes)) {
    const teste = cortes + '-excluindo';
    try { await fsp.rename(cortes, teste); await fsp.rename(teste, cortes); }
    catch {
      if (fs.existsSync(teste) && !fs.existsSync(cortes)) await fsp.rename(teste, cortes).catch(() => {});
      throw new Error('Algum corte está aberto (no player, no Explorer ou em outro programa). Feche e tente de novo.');
    }
  }
  const lixeira = await paraLixeira([cortes, path.join(pasta, 'edicao.json')].filter((c) => fs.existsSync(c)));
  // intermediários dos cortes e o estado da edição do Claude (senão a tela mostraria a edição antiga)
  for (const c of ['cortes', 'claude.json']) await fsp.rm(path.join(pasta, 'trabalho', c), { recursive: true, force: true }).catch(() => {});
  editor.esquecer(id);
  // live que já acabou: o trecho volta a ser "não cortado", mas sem rodada automática (cortes novos só quando o usuário pedir)
  const agenda = path.join(pasta, 'trabalho', 'aovivo-cortes.json');
  try { const a = JSON.parse(await fsp.readFile(agenda, 'utf8')); await fsp.writeFile(agenda, JSON.stringify({ ...a, cortadoAte: 0, rodadas: 0, ultimaRodada: null, cortesACada: 0 }, null, 1)); } catch {}
  console.log(`[excluir] cortes de ${path.basename(pasta)} → ${lixeira ? 'Lixeira' : 'apagados'}`);
  return { ok: true, lixeira };
}
// manda pastas/arquivos para a Lixeira do Windows; o que não couber (disco sem Lixeira, grande demais) é apagado de vez.
// Devolve true se tudo foi para a Lixeira.
async function paraLixeira(caminhos) {
  if (!caminhos.length) return true;
  const ps = await new Promise((ok) => {
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      'Add-Type -AssemblyName Microsoft.VisualBasic; $F = [Microsoft.VisualBasic.FileIO.FileSystem]; ' +
      'foreach ($c in ($env:VOLKTRA_EXCLUIR | ConvertFrom-Json)) { ' +
      "if (Test-Path -LiteralPath $c -PathType Container) { $F::DeleteDirectory($c, 'OnlyErrorDialogs', 'SendToRecycleBin') } " +
      "elseif (Test-Path -LiteralPath $c) { $F::DeleteFile($c, 'OnlyErrorDialogs', 'SendToRecycleBin') } }"],
      { windowsHide: true, env: { ...process.env, VOLKTRA_EXCLUIR: JSON.stringify(caminhos) } });
    const t = setTimeout(() => p.kill(), 300_000);
    p.on('error', () => { clearTimeout(t); ok(false); });
    p.on('close', (c) => { clearTimeout(t); ok(c === 0); });
  });
  const sobrou = caminhos.filter((c) => fs.existsSync(c));
  for (const c of sobrou) {
    try { await fsp.rm(c, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 }); }
    catch { throw new Error('Não consegui apagar tudo: algum arquivo está aberto em outro programa. Feche e tente de novo.'); }
  }
  return ps && !sobrou.length;
}
const vigia = MODO_JANELA ? criarVigia({ ocupado: trabalhoRodando, aoFechar: () => process.exit(0), log: console.log }) : null;

const servidor = http.createServer(async (req, res) => {
  try {
    // Trava de segurança: só a tela do próprio programa fala com o servidor.
    // - Host diferente de localhost/127.0.0.1 = outro site apontando um endereço para este PC: recusa tudo.
    // - Pedido que muda coisas (POST/PUT/DELETE) vindo de outro site aberto no navegador: recusa. Sem isso, qualquer
    //   página aberta podia mandar um "Editar agora" com um pedido dela e o Claude rodaria comandos neste computador.
    if (!hostLocal(req, PORTA)) { res.writeHead(403); return res.end(); }
    if (!['GET', 'HEAD'].includes(req.method) && !origemLocal(req)) return json(res, 403, { erro: 'Acesso negado.' });

    const url = new URL(req.url, `http://${req.headers.host}`);
    const rota = url.pathname;

    // área YouTube: /api/youtube/* (com token de sessão) e /oauth/callback (volta do login do Google)
    if (await youtube.tratar(req, res, url)) return;
    // tela Atualizações: /api/atualizacao/*
    if (await atualizacoes.tratar(req, res, url)) return;

    // página principal com o token de sessão da API local do YouTube embutido (só para quem abriu por localhost)
    if ((rota === '/' || rota === '/index.html') && req.method === 'GET') {
      if (!hostLocal(req, PORTA)) { res.writeHead(403); return res.end(); }
      const html = (await fsp.readFile(path.join(AQUI, 'publico', 'index.html'), 'utf8')).replace('__VOLKTRA_SESSAO__', SESSAO);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(html);
    }

    // janela do programa: "estou aberta" a cada 4 s / "saí" (fechou ou recarregou)
    if (rota === '/api/janela/sinal' && req.method === 'POST') { if (!hostLocal(req, PORTA)) { res.writeHead(403); return res.end(); } vigia?.sinal(); res.writeHead(204); return res.end(); }
    if (rota === '/api/janela/saiu' && req.method === 'POST') { if (!hostLocal(req, PORTA)) { res.writeHead(403); return res.end(); } vigia?.saiu(); res.writeHead(204); return res.end(); }
    // link externo clicado dentro da janela do programa: abre no navegador do usuário (onde ele já está logado)
    if (rota === '/api/abrir-link' && req.method === 'POST') {
      if (!hostLocal(req, PORTA) || req.headers['x-volktra-sessao'] !== SESSAO) return json(res, 403, { erro: 'Acesso negado.' });
      const d = JSON.parse((await lerCorpo(req, 10_000)) || '{}');
      let u; try { u = new URL(String(d.url || '')); } catch { return json(res, 400, { erro: 'Endereço inválido.' }); }
      if (!['http:', 'https:'].includes(u.protocol)) return json(res, 400, { erro: 'Endereço inválido.' });
      abrirNoNavegadorPadrao(u.href);
      return json(res, 200, { ok: true });
    }
    if (rota === '/icone') {
      const png = path.join(AQUI, 'icone.png');
      return enviarArquivo(req, res, fs.existsSync(png) ? png : path.join(AQUI, 'logo.jpg'));
    }

    // pasta principal (a interface mostra os caminhos a partir dela)
    if (rota === '/api/info' && req.method === 'GET') return json(res, 200, { raiz: RAIZ + path.sep, projetos: PROJETOS + path.sep });

    // ---------- limpar arquivos temporários (interface\limpeza.mjs) ----------
    // GET = quanto dá para liberar (nada é apagado) · POST /api/limpeza/limpar = apaga (rota própria: servidor antigo responde 404)
    if (rota === '/api/limpeza' && req.method === 'GET') {
      const p = await planejarLimpeza(opcoesLimpeza());
      return json(res, 200, { bytes: p.bytes, projetos: p.projetos.map((x) => ({ nome: x.nome, origem: x.origem, bytes: x.bytes })), pulados: p.pulados });
    }
    if (rota === '/api/limpeza/limpar' && req.method === 'POST') {
      if (limpando) return json(res, 409, { erro: 'A limpeza já está rodando. Espere terminar.' });
      limpando = true;
      try { return json(res, 200, await limparTemporarios(opcoesLimpeza())); }
      finally { limpando = false; }
    }

    // ---------- API: biblioteca de fontes ----------
    if (rota === '/api/fontes' && req.method === 'GET') return json(res, 200, listarFontes());
    // temas da legenda (cores + jeito de destacar a palavra falada) — motor\temas.mjs
    // Kit Premium: está instalado? (a tela mostra o selo e esconde o que depende dele)
    if (rota === '/api/premium' && req.method === 'GET') return json(res, 200, { instalado: temPremium(), kit: infoKit() });
    // modelos prontos do kit: ?tipo=edicao (premium\\modelos, por área) | carrossel | thumbnail (premium\\carrossel)
    if (rota === '/api/modelos' && req.method === 'GET') {
      const tipo = url.searchParams.get('tipo') || 'edicao';
      const lista = tipo === 'edicao' ? listarJsonKit('modelos') : listarJsonKit('carrossel').filter((m) => m.tipo === tipo);
      return json(res, 200, { modelos: lista });
    }
    // banco de ganchos e chamadas finais do kit (menu Roteiro)
    if (rota === '/api/ganchos' && req.method === 'GET') return json(res, 200, lerJsonKit('ganchos.json') || { ganchos: [], chamadas: [] });
    if (rota === '/api/temas' && req.method === 'GET') return json(res, 200, { temas: TEMAS, padrao: TEMA_PADRAO });
    // paletas do vídeo animado (motor\visuais.mjs)
    if (rota === '/api/visuais' && req.method === 'GET') {
      const v = await visuais();
      // estilos excluídos pelo usuário (Estilos de vídeo → 🗑) não vão para a tela; a lista deles vai junto para esconder os cartões fixos
      const excluidos = [...estilosExcluidos()].filter((id) => id !== v.ESTILO_PADRAO);
      const estilos = Object.fromEntries(Object.entries(v.ESTILOS).filter(([id]) => !excluidos.includes(id)));
      return json(res, 200, { paletas: v.PALETAS, padrao: v.PALETA_PADRAO, estilos, excluidos, estiloPadrao: v.ESTILO_PADRAO, transicoes: v.TRANSICOES });
    }

    // ---------- API: chaves API (DPAPI) + roteiros salvos + narrações + catálogo explainer + perfis ----------
    if (await chavesApi.rotas(req, res, rota, { json, lerCorpo })) return;
    if (await roteirosSalvos.rotas(req, res, rota, { json, lerCorpo })) return;
    if (await narracoes.rotas(req, res, rota, { json, lerCorpo, url })) return;
    if (await explainerCatalogo.rotas(req, res, rota, { json })) return;
    if (await rotasPerfis(req, res, rota, { json, lerCorpo })) return;
    // ---------- API: gerador de roteiro (o roteiro não é guardado; o texto só volta para a tela) ----------
    if (rota === '/api/roteiro' && req.method === 'POST') {
      // resposta em NDJSON ao vivo: uma linha por evento (etapa / texto / fim / erro)
      const d = JSON.parse(await lerCorpo(req, 100_000));
      let matar = null, respondeu = false;
      res.on('close', () => { if (!respondeu) matar?.(); }); // fechou a tela/cancelou = para o Claude
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
      const enviar = (ev) => { if (!res.writableEnded) res.write(JSON.stringify(ev) + '\n'); };
      try { const texto = await gerarRoteiro(d, (m) => { matar = m; }, enviar); respondeu = true; enviar({ tipo: 'fim', texto }); }
      catch (e) { respondeu = true; enviar({ tipo: 'erro', erro: e.message }); }
      return res.end();
    }
    // enviar uma fonte: PUT /api/fontes?nome=MinhaFonte.ttf (corpo = arquivo)
    if (rota === '/api/fontes' && req.method === 'PUT') {
      const nome = nomeSeguro(url.searchParams.get('nome'));
      if (!nome || !['.ttf', '.otf'].includes(path.extname(nome).toLowerCase())) return json(res, 400, { erro: 'Envie um arquivo .ttf ou .otf.' });
      const destino = path.join(PASTA_FONTES, nome);
      if (fs.existsSync(destino)) return json(res, 409, { erro: `Já existe ${nome} na biblioteca.` });
      const corpo = Buffer.from(await lerCorpo(req, 30_000_000, true));
      fs.mkdirSync(PASTA_FONTES, { recursive: true });
      const temp = destino + '.parcial';
      await fsp.writeFile(temp, corpo);
      try { lerNomes(temp); } catch (e) { await fsp.rm(temp, { force: true }); return json(res, 400, { erro: `Arquivo não é uma fonte válida (${e.message}).` }); }
      await fsp.rename(temp, destino);
      registrar(nome, { origem: 'Enviada por você', licenca: 'confira se a licença permite uso em vídeo', enviadaEm: new Date().toISOString() });
      return json(res, 200, { ok: true, arquivo: nome });
    }
    // baixar do Google Fonts: POST /api/fontes/google { familia, peso }
    if (rota === '/api/fontes/google' && req.method === 'POST') {
      const d = JSON.parse(await lerCorpo(req));
      try { return json(res, 200, { ok: true, arquivo: await baixarGoogle(d.familia, d.peso) }); }
      catch (e) { return json(res, 400, { erro: e.message }); }
    }
    if (rota === '/api/fontes/abrir' && req.method === 'POST') { exec(`explorer "${PASTA_FONTES}"`, { windowsHide: true }); return json(res, 200, { ok: true }); }
    let mf = rota.match(/^\/fontes\/([^/]+)$/);
    if (mf && req.method === 'GET') {
      const nome = nomeSeguro(decodeURIComponent(mf[1]));
      if (!nome || !['.ttf', '.otf'].includes(path.extname(nome).toLowerCase())) { res.writeHead(404); return res.end(); }
      return enviarArquivo(req, res, path.join(PASTA_FONTES, nome));
    }

    // ---------- API: biblioteca de sons (tela "Sons e músicas"; motor\sons.mjs + efeitos.mjs + musica.mjs) ----------
    if (rota === '/api/sons' && req.method === 'GET') {
      const url = (s) => `/biblioteca-sons/${s.arquivo.split('/').map(encodeURIComponent).join('/')}`;
      const meus = lerBiblioteca().map((s) => ({ ...s, url: url(s) }));
      return json(res, 200, {
        musicas: [
          ...Object.entries(MUSICAS_PROGRAMA).map(([id, m]) => ({ id, nome: m.nome, desc: m.desc, programa: true, url: `/musicas/${id}.mp3` })),
          ...meus.filter((s) => s.tipo === 'musica'),
        ],
        efeitos: [
          ...Object.entries(EFEITOS).map(([id, desc]) => ({ id, nome: id, desc, programa: true, url: `/efeitos/${id}.mp3` })),
          ...meus.filter((s) => s.tipo === 'efeito'),
        ],
        limites: LIMITES_SONS, extensoes: EXT_SONS,
      });
    }
    // importar: PUT /api/sons?nome=arquivo.mp3&tipo=auto|efeito|musica[&rotulo=Nome bonito] (corpo = arquivo)
    if (rota === '/api/sons' && req.method === 'PUT') {
      const nome = nomeSeguro(url.searchParams.get('nome'));
      if (!nome || !EXT_SONS.includes(path.extname(nome).toLowerCase())) return json(res, 400, { erro: `Envie um arquivo de áudio (${EXT_SONS.join(' ')}).` });
      const dir = path.join(PASTA_SONS, '.importando'); fs.mkdirSync(dir, { recursive: true });
      const temp = path.join(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${path.extname(nome).toLowerCase()}`);
      try {
        let tam = 0;
        await new Promise((ok, falha) => {
          const out = fs.createWriteStream(temp);
          req.on('data', (p) => { tam += p.length; if (tam > 300_000_000) { req.destroy(); falha(new Error('Arquivo grande demais (máximo 300 MB).')); } });
          req.pipe(out); out.on('finish', ok); out.on('error', falha); req.on('error', falha);
        });
        const s = await importarSom(temp, { nomeOriginal: nome, tipo: url.searchParams.get('tipo') || 'auto', nome: url.searchParams.get('rotulo') || undefined });
        console.log(`[sons] importado ${s.id} (${s.tipo})`);
        return json(res, 200, { ok: true, som: s });
      } catch (e) { return json(res, 400, { erro: e.message }); }
      finally { fsp.rm(temp, { force: true }).catch(() => {}); }
    }
    if (rota === '/api/sons/abrir' && req.method === 'POST') {
      fs.mkdirSync(PASTA_SONS, { recursive: true });
      exec(`explorer "${PASTA_SONS}"`, { windowsHide: true }); return json(res, 200, { ok: true });
    }
    let msom = rota.match(/^\/api\/sons\/([a-z0-9-]{1,60})$/);
    // POST /api/sons/<id> { nome, volume, licenca } — muda os dados de um som seu (o id não muda: os vídeos usam o id)
    if (msom && req.method === 'POST') {
      try { return json(res, 200, { ok: true, som: atualizarSom(msom[1], JSON.parse(await lerCorpo(req))) }); }
      catch (e) { return json(res, 400, { erro: e.message }); }
    }
    // DELETE /api/sons/<id> — o arquivo vai para a Lixeira do Windows
    if (msom && req.method === 'DELETE') {
      try {
        const arq = tirarDoCatalogo(msom[1]);
        const lixeira = await paraLixeira([arq]);
        console.log(`[sons] ${msom[1]} → ${lixeira ? 'Lixeira' : 'apagado'}`);
        return json(res, 200, { ok: true, lixeira });
      } catch (e) { return json(res, 400, { erro: e.message }); }
    }
    msom = rota.match(/^\/biblioteca-sons\/(efeitos|musicas)\/([^/]+)$/);
    if (msom && req.method === 'GET') {
      const nome = nomeSeguro(decodeURIComponent(msom[2]));
      if (!nome || !EXT_SONS.includes(path.extname(nome).toLowerCase())) { res.writeHead(404); return res.end(); }
      return enviarArquivo(req, res, path.join(PASTA_SONS, msom[1], nome));
    }

    // ---------- API: aprimorador de voz ----------
    if (rota === '/api/vozes' && req.method === 'GET') return json(res, 200, await listarVozes());
    // cria voz-<nome> (se o nome já existe, vira voz-<nome>-2, -3…)
    if (rota === '/api/vozes' && req.method === 'POST') {
      const d = JSON.parse(await lerCorpo(req));
      const titulo = String(d.titulo || '').trim();
      const base = slug(titulo);
      if (!base) return json(res, 400, { erro: 'Dê um nome para a narração.' });
      let id = base, n = 2;
      while (fs.existsSync(pastaDaVoz(id))) id = `${base}-${n++}`;
      const pasta = pastaDaVoz(id);
      await fsp.mkdir(path.join(pasta, 'trabalho'), { recursive: true });
      await fsp.writeFile(path.join(pasta, 'voz.json'), JSON.stringify({ titulo, id, original: null, status: 'enviando', criadoEm: new Date().toISOString() }, null, 1), 'utf8');
      return json(res, 201, { id, pasta: `projetos\\voz-${id}` });
    }
    // envio da narração original: PUT /api/vozes/<id>/arquivo?nome=minha-voz.mp3
    let mv = rota.match(/^\/api\/vozes\/([a-z0-9-]+)\/arquivo$/);
    if (mv && req.method === 'PUT') {
      const pasta = pastaDaVoz(mv[1]);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Narração não encontrada.' });
      const nome = nomeSeguro(url.searchParams.get('nome'));
      if (!nome || !EXT_AUDIO.includes(path.extname(nome).toLowerCase())) return json(res, 400, { erro: 'Envie um áudio (MP3, WAV, M4A, OGG, FLAC).' });
      if (/^(voz_aprimorada|original_cortado)\./i.test(nome)) return json(res, 400, { erro: 'Renomeie o arquivo (esse nome é o do resultado).' });
      const destino = path.join(pasta, nome);
      await new Promise((ok, falha) => {
        const out = fs.createWriteStream(destino + '.parcial');
        req.pipe(out);
        out.on('finish', ok); out.on('error', falha); req.on('error', falha);
      });
      await fsp.rename(destino + '.parcial', destino);
      const info = await lerInfoVoz(pasta);
      Object.assign(info, { original: nome, status: 'aguardando' });
      await fsp.writeFile(path.join(pasta, 'voz.json'), JSON.stringify(info, null, 1), 'utf8');
      return json(res, 200, { ok: true, nome });
    }
    // aprimorar (pode repetir com outros ajustes sem reenviar): POST /api/vozes/<id>/aprimorar { ruido, estilo, ambiente, tom, ... }
    mv = rota.match(/^\/api\/vozes\/([a-z0-9-]+)\/aprimorar$/);
    if (mv && req.method === 'POST') {
      const pasta = pastaDaVoz(mv[1]);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Narração não encontrada.' });
      const info = await lerInfoVoz(pasta);
      if (!info.original) return json(res, 400, { erro: 'Envie o áudio primeiro.' });
      if (vozesOcupadas.has(pasta)) return json(res, 409, { erro: 'Essa narração já está sendo aprimorada. Espere terminar.' });
      vozesOcupadas.add(pasta);
      try { return json(res, 200, await aprimorarVoz(pasta, info.original, JSON.parse(await lerCorpo(req) || '{}'))); }
      catch (e) { return json(res, 500, { erro: e.message }); }
      finally { vozesOcupadas.delete(pasta); }
    }
    mv = rota.match(/^\/api\/vozes\/([a-z0-9-]+)\/abrir$/);
    if (mv && req.method === 'POST') {
      const pasta = pastaDaVoz(mv[1]);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Narração não encontrada.' });
      exec(`explorer "${pasta}"`, { windowsHide: true });
      return json(res, 200, { ok: true });
    }
    // ouvir/baixar: GET /vozes/<id>/<arquivo de áudio>
    mv = rota.match(/^\/vozes\/([a-z0-9-]+)\/([^/]+)$/);
    if (mv && req.method === 'GET') {
      const nome = nomeSeguro(decodeURIComponent(mv[2]));
      if (!nome || !EXT_AUDIO.includes(path.extname(nome).toLowerCase())) { res.writeHead(404); return res.end(); }
      const baixar = url.searchParams.has('baixar') ? (nome.startsWith('voz_aprimorada') ? `${mv[1]}-aprimorada${path.extname(nome)}` : nome) : null;
      return enviarArquivo(req, res, path.join(pastaDaVoz(mv[1]), nome), baixar);
    }

    // ---------- API ----------
    if (rota === '/api/projetos' && req.method === 'GET') {
      return json(res, 200, await listarProjetos());
    }

    // cria a pasta video-<nome> e grava pedido.json + roteiro.txt
    if (rota === '/api/projetos' && req.method === 'POST') {
      const dados = JSON.parse(await lerCorpo(req));
      const { PALETAS, ESTILOS, ESTILO_PADRAO, TRANSICOES } = await visuais();
      const titulo = String(dados.titulo || '').trim();
      const id = slug(titulo);
      if (!id) return json(res, 400, { erro: 'Dê um nome para o vídeo.' });
      if (!['somente-video', 'video-narracao', 'tutorial', 'animado', 'cortes', 'carrossel'].includes(dados.formato))
        return json(res, 400, { erro: 'Escolha o formato da edição.' });
      // estilo/transição que este servidor não conhece = servidor aberto antes de o estilo existir:
      // avisar em vez de trocar escondido pelo padrão (foi o que aconteceu com video-iphone/iphone3 em 11/11/2026)
      if (dados.formato === 'animado' && dados.motorEstilo === 'explainer') {
        if (!dados.estiloExplainer || !explainerCatalogo.existe(dados.estiloExplainer)) {
          return json(res, 400, { erro: `Estilo Explainer "${dados.estiloExplainer || ''}" não encontrado no catálogo.` });
        }
      } else if (dados.formato === 'animado' && dados.estilo && dados.estilo !== 'livre' && !ESTILOS[dados.estilo])
        return json(res, 400, { erro: `O estilo "${dados.estilo}" é novo e este servidor foi aberto antes dele existir. Feche a janela do VolktraEditor, espere uns 30 segundos, abra de novo pelo atalho e envie outra vez.` });
      if (dados.formato === 'carrossel' && dados.visual && !PALETAS[dados.visual])
        return json(res, 400, { erro: 'Essa paleta de cores é nova e o VolktraEditor foi aberto antes dela existir. Feche a janela, espere uns 30 segundos, abra de novo pelo atalho e envie outra vez.' });
      if (dados.formato === 'animado' && dados.transicao && !TRANSICOES[dados.transicao])
        return json(res, 400, { erro: `A transição "${dados.transicao}" é nova e este servidor foi aberto antes dela existir. Feche a janela do VolktraEditor, espere uns 30 segundos, abra de novo pelo atalho e envie outra vez.` });
      const pasta = pastaDoProjeto(id);
      // "continuar": o projeto foi criado antes para baixar o vídeo pelo link; agora grava o pedido final mantendo o vídeo
      let existente = null;
      if (fs.existsSync(pasta)) {
        try { existente = JSON.parse(fs.readFileSync(path.join(pasta, 'pedido.json'), 'utf8')); } catch {}
        if (!(dados.continuar && existente?.link)) return json(res, 409, { erro: `Já existe a pasta video-${id}. Use outro nome.` });
      }
      let layout = null;
      if (dados.formato === 'cortes' && dados.layout) { try { layout = normalizarLayout(dados.layout); } catch (e) { return json(res, 400, { erro: e.message }); } }
      await fsp.mkdir(path.join(pasta, 'trabalho'), { recursive: true });
      const pedido = {
        titulo, id, formato: dados.formato,
        // vertical = 9:16 1080x1920 (Shorts/Reels/TikTok/Kwai) · horizontal = 16:9 1920x1080 (YouTube longo)
        orientacao: dados.orientacao === 'horizontal' && !['cortes', 'carrossel'].includes(dados.formato) ? 'horizontal' : 'vertical',
        roteiro: String(dados.roteiro || ''),
        musica: dados.musica || null,
        // modelo pronto do Kit Premium (premium\\modelos\\<id>.json ou premium\\carrossel\\<id>.json): o Claude usa como base
        ...(/^[a-z0-9-]{1,40}$/.test(String(dados.modelo || '')) && temPremium() && (fs.existsSync(path.join(PASTA_PREMIUM, 'modelos', dados.modelo + '.json')) || fs.existsSync(path.join(PASTA_PREMIUM, 'carrossel', dados.modelo + '.json'))) ? { modelo: dados.modelo } : {}),
        plataformas: Array.isArray(dados.plataformas) ? dados.plataformas : [],
        // legenda: { ativa, fonte (arquivo em fontes\), y (px na saída; null = padrão), tamanho (% do aprovado),
        //            tema + cores mudadas (estilo, cor, destaque, contorno, caixaTexto, maiusculas) — motor\temas.mjs }
        legenda: (() => {
          const l = dados.legenda || {};
          const fonte = nomeSeguro(l.fonte) && fs.existsSync(path.join(PASTA_FONTES, nomeSeguro(l.fonte))) ? nomeSeguro(l.fonte) : FONTE_PADRAO;
          const maxY = dados.orientacao === 'horizontal' ? 1080 : 1920;
          const y = Number.isFinite(+l.y) && l.y !== null && l.y !== '' ? Math.round(Math.min(maxY - 40, Math.max(40, +l.y))) : null;
          const tamanho = Math.round(Math.min(150, Math.max(60, +l.tamanho || 100)));
          return { ativa: l.ativa !== false, fonte, y, tamanho, ...limparTema(l) };
        })(),
        // só no tutorial: passos, de onde vem a fala, efeitos escolhidos e a chamada do final
        ...(dados.formato === 'tutorial' ? {
          tipo: 'tutorial',
          passos: (Array.isArray(dados.passos) ? dados.passos : []).map(String).filter((p) => p.trim()),
          fala: ['nenhuma', 'narracao', 'gravacao'].includes(dados.fala) ? dados.fala : 'nenhuma',
          efeitos: Array.isArray(dados.efeitos) ? dados.efeitos.map(String) : [],
          chamadaFinal: String(dados.chamadaFinal || ''),
        } : {}),
        // só no vídeo animado (feito do zero): fala, paleta, duração, chamada e materiais de apoio (opcionais)
        ...(dados.formato === 'animado' ? {
          tipo: 'animado',
          fala: dados.fala === 'narracao' ? 'narracao' : 'nenhuma',
          motorEstilo: dados.motorEstilo === 'explainer' ? 'explainer' : 'soap',
          ...(dados.motorEstilo === 'explainer' ? { estiloExplainer: String(dados.estiloExplainer) } : {}),
          // estilo de edição (motor\visuais.mjs) — o estilo traz paleta, fontes e transições próprias e guia o vídeo;
          // o que o roteiro pedir a mais também entra. 'livre' = sem estilo fixo: o vídeo segue o roteiro (skill video-animado)
          estilo: dados.motorEstilo === 'explainer' ? 'livre' : (dados.estilo === 'livre' || ESTILOS[dados.estilo] ? dados.estilo : ESTILO_PADRAO),
          visual: PALETAS[dados.visual] ? dados.visual : null,
          transicao: TRANSICOES[dados.transicao] ? dados.transicao : null, // null = a do estilo
          duracao: ['auto', '30', '60', '90', '180'].includes(String(dados.duracao)) ? String(dados.duracao) : 'auto',
          chamadaFinal: String(dados.chamadaFinal || ''),
          // elementos 3D (three.js): nenhum | auto (o Claude decide pelo roteiro) | destaques (1–3 cenas) | muito
          tresD: ['nenhum', 'auto', 'destaques', 'muito'].includes(dados.tresD) ? dados.tresD : 'auto',
          materiais: [],
          apresentador: [], // poses do personagem do usuário (materiais\apresentador\)
        } : {}),
        // somente vídeo (fala para a câmera): cortar pausas, "éé" e repetições (motor\enxugar.mjs) — nao | sim | zoom (jump cut com zoom)
        ...(dados.formato === 'somente-video' ? { enxugar: ['sim', 'zoom'].includes(dados.enxugar) ? dados.enxugar : 'nao' } : {}),
        // "Pessoa na câmera" (Editar novo vídeo): trocar o fundo / esconder o rosto → o app roda motor\fundo.mjs antes do Claude
        ...(['somente-video', 'video-narracao'].includes(dados.formato) && dados.fundoNovo ? (() => {
          const tipo = ['volktra', 'preto', 'desfocado'].includes(dados.fundoNovo.tipo) ? dados.fundoNovo.tipo : false;
          const rosto = ['mosaico', 'borrao'].includes(dados.fundoNovo.rosto) ? dados.fundoNovo.rosto : false;
          return tipo || rosto ? { fundoNovo: { tipo, rosto } } : {};
        })() : {}),
        // "Recortar uma área do vídeo" (Editar novo vídeo): usa só essa parte do quadro (0–1) → edicao.json "recorte" + "encaixe"
        ...(['somente-video', 'video-narracao'].includes(dados.formato) && dados.recorte ? (() => {
          const c = (v) => Math.min(1, Math.max(0, Number(v) || 0)), r = dados.recorte;
          const x = c(r.x), y = c(r.y), w = Math.min(1 - x, c(r.w)), h = Math.min(1 - y, c(r.h));
          return w >= 0.03 && h >= 0.03 ? { recorte: { x: +x.toFixed(4), y: +y.toFixed(4), w: +w.toFixed(4), h: +h.toFixed(4), encaixe: r.encaixe === 'fundo-borrado' ? 'fundo-borrado' : 'cortar' } } : {};
        })() : {}),
        // webcam por cima (picture-in-picture, editar.mjs): "acompanhar" = vídeo inteiro no mesmo tempo · "loop" = clipe curto repetindo.
        // O arquivo chega depois por PUT /api/projetos/<id>/webcam (rota própria) → pedido.webcam.arquivo
        ...(['somente-video', 'video-narracao', 'tutorial', 'animado'].includes(dados.formato) && dados.webcam ? (() => {
          const w = dados.webcam;
          return { webcam: {
            arquivo: null,
            modo: w.modo === 'loop' ? 'loop' : 'acompanhar',
            posicao: ['sup-dir', 'sup-esq', 'inf-dir', 'inf-esq'].includes(w.posicao) ? w.posicao : 'sup-dir',
            formato: ['retangulo', 'quadrado', 'circulo'].includes(w.formato) ? w.formato : 'retangulo',
            tamanho: Math.round(Math.min(60, Math.max(15, +w.tamanho || 36))),
            borda: w.borda === false ? false : /^#[0-9a-f]{6}$/i.test(String(w.borda)) ? String(w.borda) : '#FFFFFF',
            som: w.som === true,
            ajuste: Math.max(-600, Math.min(600, +w.ajuste || 0)),
          } };
        })() : {}),
        // cortes: vídeo longo → vários curtos 9:16 (motor\cortes.mjs)
        ...(dados.formato === 'cortes' ? {
          tipo: 'cortes',
          // "melhores" = MELHORES MOMENTOS: cada corte junta vários trechos do vídeo inteiro (1–3 vídeos de 30/60/90 s)
          modo: dados.modo === 'melhores' ? 'melhores' : 'separados',
          quantidade: dados.modo === 'melhores' ? (['1', '2', '3'].includes(String(dados.quantidade)) ? String(dados.quantidade) : '1')
            : ['auto', '3', '5', '8', '10', '15', '20', '30'].includes(String(dados.quantidade)) ? String(dados.quantidade) : 'auto',
          duracaoCorte: dados.modo === 'melhores' ? (['30', '60', '90'].includes(String(dados.duracaoCorte)) ? String(dados.duracaoCorte) : '60')
            : ['auto', '30', '60', '90'].includes(String(dados.duracaoCorte)) ? String(dados.duracaoCorte) : 'auto',
          chat: dados.chat !== false, // usar o chat da live (YouTube/Twitch) como sinal de momento bom
          revisar: dados.revisar !== false, // o Claude escolhe os trechos e PARA: o usuário revisa na tela e gera (interface\revisao.mjs)
          seguirRosto: dados.seguirRosto !== false, // layout Normal: o 9:16 segue o rosto de quem fala (motor\rosto.mjs)
          enxugar: ['nao', 'sim', 'zoom'].includes(dados.enxugar) ? dados.enxugar : 'sim',
          chamadaFinal: String(dados.chamadaFinal || ''),
          // live com webcam: onde está a cam/o jogo no original, layout 9:16 e lugar da legenda (motor\layout.mjs)
          layout,
        } : {}),
        // carrossel / post em imagens (motor\carrossel.mjs)
        ...(dados.formato === 'carrossel' ? {
          tipo: 'carrossel',
          formatoPost: dados.formatoPost === 'stories' ? 'stories' : 'feed',
          visual: PALETAS[dados.visual] ? dados.visual : 'volktra',
          slides: ['auto', '5', '7', '10'].includes(String(dados.slides)) ? String(dados.slides) : 'auto',
          fonteTitulo: nomeSeguro(dados.fonteTitulo) && fs.existsSync(path.join(PASTA_FONTES, nomeSeguro(dados.fonteTitulo))) ? nomeSeguro(dados.fonteTitulo) : null,
          perfil: String(dados.perfil || '').trim().slice(0, 40),
          chamadaFinal: String(dados.chamadaFinal || ''),
          materiais: [],
        } : {}),
        videos: [], narracao: null,
        ...(dados.roteiroSalvoId ? { roteiroSalvoId: String(dados.roteiroSalvoId) } : {}),
        ...(dados.narracaoGeradaId ? { narracaoGeradaId: String(dados.narracaoGeradaId) } : {}),
        status: 'enviando',
        criadoEm: new Date().toISOString(),
      };
      if (dados.narracaoGeradaId) {
        try {
          const cop = narracoes.copiarParaProjeto(String(dados.narracaoGeradaId), pasta);
          pedido.narracao = cop.arquivo;
          if (pedido.formato === 'animado' || pedido.formato === 'tutorial') pedido.fala = 'narracao';
        } catch (e) {
          return json(res, 400, { erro: e.message });
        }
      }
      if (existente) Object.assign(pedido, { videos: existente.videos || [], link: existente.link, origem: existente.origem || null, trecho: existente.trecho || null, criadoEm: existente.criadoEm || pedido.criadoEm, ...(existente.aovivo ? { aovivo: existente.aovivo } : {}) });
      // marca (Brand Kit): a escolhida no formulário ('' = nenhuma); sem o campo, vale a padrão
      noPedido(pedido, dados.marca !== undefined ? String(dados.marca) : (await import('../motor/marca.mjs')).marcaPadrao()?.id, { FONTE_PADRAO });
      await fsp.writeFile(path.join(pasta, 'pedido.json'), JSON.stringify(pedido, null, 1), 'utf8');
      await fsp.writeFile(path.join(pasta, 'roteiro.txt'), pedido.roteiro, 'utf8');
      return json(res, 201, { id, pasta: `projetos\\video-${id}` });
    }

    // envio de arquivo: PUT /api/projetos/<id>/arquivo?nome=x.mp4&tipo=video|narracao|material  (corpo = arquivo bruto)
    // material = imagem de apoio do vídeo animado → video-<id>\materiais\
    let m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/arquivo$/);
    if (m && req.method === 'PUT') {
      const pasta = pastaDoProjeto(m[1]);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Projeto não encontrado.' });
      const nome = nomeSeguro(url.searchParams.get('nome'));
      const tipo = ['narracao', 'material', 'apresentador'].includes(url.searchParams.get('tipo')) ? url.searchParams.get('tipo') : 'video';
      if (!nome) return json(res, 400, { erro: 'Nome de arquivo inválido.' });
      const ext = path.extname(nome).toLowerCase();
      const permitidas = tipo === 'video' ? EXT_VIDEO : ['material', 'apresentador'].includes(tipo) ? EXT_IMAGEM : EXT_AUDIO;
      if (!permitidas.includes(ext)) return json(res, 400, { erro: `Tipo de arquivo não aceito: ${ext}` });
      const sub = tipo === 'material' ? 'materiais' : tipo === 'apresentador' ? path.join('materiais', 'apresentador') : '';
      if (sub) await fsp.mkdir(path.join(pasta, sub), { recursive: true });
      const destino = path.join(pasta, sub, nome);
      const temp = destino + '.parcial';
      await new Promise((ok, falha) => {
        const out = fs.createWriteStream(temp);
        req.pipe(out);
        out.on('finish', ok); out.on('error', falha); req.on('error', falha);
      });
      await fsp.rename(temp, destino);
      const arqPedido = path.join(pasta, 'pedido.json');
      const pedido = JSON.parse(await fsp.readFile(arqPedido, 'utf8'));
      if (tipo === 'video') { if (!pedido.videos.includes(nome)) pedido.videos.push(nome); }
      else if (tipo === 'apresentador') { pedido.apresentador = pedido.apresentador || []; if (!pedido.apresentador.includes('materiais/apresentador/' + nome)) pedido.apresentador.push('materiais/apresentador/' + nome); }
      else if (tipo === 'material') { pedido.materiais = pedido.materiais || []; if (!pedido.materiais.includes('materiais/' + nome)) pedido.materiais.push('materiais/' + nome); }
      else pedido.narracao = nome;
      await fsp.writeFile(arqPedido, JSON.stringify(pedido, null, 1), 'utf8');
      return json(res, 200, { ok: true, nome });
    }

    // webcam por cima: PUT /api/projetos/<id>/webcam?nome=x.mp4 (corpo = arquivo) → webcam-<nome> na pasta + pedido.webcam.arquivo.
    // Rota própria (não um "tipo" da /arquivo): um servidor antigo responderia "video" e juntaria a webcam no vídeo principal
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/webcam$/);
    if (m && req.method === 'PUT') {
      const pasta = pastaDoProjeto(m[1]);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Projeto não encontrado.' });
      const nome0 = nomeSeguro(url.searchParams.get('nome'));
      if (!nome0) return json(res, 400, { erro: 'Nome de arquivo inválido.' });
      if (!EXT_VIDEO.includes(path.extname(nome0).toLowerCase())) return json(res, 400, { erro: `A webcam precisa ser um vídeo (${EXT_VIDEO.join(', ')}).` });
      const nome = nome0.startsWith('webcam') ? nome0 : 'webcam-' + nome0;
      const destino = path.join(pasta, nome), temp = destino + '.parcial';
      await new Promise((ok, falha) => { const out = fs.createWriteStream(temp); req.pipe(out); out.on('finish', ok); out.on('error', falha); req.on('error', falha); });
      await fsp.rename(temp, destino);
      const arqPedido = path.join(pasta, 'pedido.json');
      const pedido = JSON.parse(await fsp.readFile(arqPedido, 'utf8'));
      pedido.webcam = { modo: 'acompanhar', ...(pedido.webcam || {}), arquivo: nome };
      await fsp.writeFile(arqPedido, JSON.stringify(pedido, null, 1), 'utf8');
      return json(res, 200, { ok: true, nome });
    }

    // fim do envio: marca o pedido como pronto para editar
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/concluir$/);
    if (m && req.method === 'POST') {
      const pasta = pastaDoProjeto(m[1]);
      const arqPedido = path.join(pasta, 'pedido.json');
      const pedido = JSON.parse(await fsp.readFile(arqPedido, 'utf8'));
      pedido.status = 'aguardando';
      await fsp.writeFile(arqPedido, JSON.stringify(pedido, null, 1), 'utf8');
      return json(res, 200, { ok: true });
    }

    // ---------- API: biblioteca de estilos (menu "Estilos de vídeo") ----------
    if (rota === '/api/estilos/biblioteca' && req.method === 'GET') return json(res, 200, await listarBiblioteca());
    // POST /api/estilos/biblioteca/<estilo>/ajustar { ajuste, modo: mudar|copia, nome?, modelo? }
    //   mudar = o Claude muda o PRÓPRIO estilo (vale para todos os vídeos futuros com ele); estilo de fábrica ganha a pasta
    //           projetos\estilo-<id>\ na 1ª vez (pedido.embutido) · copia = estilo novo a partir dele, o original não muda
    let mb = rota.match(/^\/api\/estilos\/biblioteca\/([a-z0-9-]+)\/ajustar$/);
    if (mb && req.method === 'POST') {
      const { ESTILOS } = await visuais();
      const estiloId = mb[1], x = ESTILOS[estiloId];
      if (!x) return json(res, 404, { erro: 'Não achei esse estilo. Feche a janela do VolktraEditor, espere uns 30 segundos e abra de novo.' });
      const d = JSON.parse((await lerCorpo(req, 50_000)) || '{}');
      const ajuste = String(d.ajuste || '').trim().slice(0, 2000);
      if (!ajuste) return json(res, 400, { erro: 'Escreva o que você quer mudar no estilo.' });
      const novaPasta = async (base, pedido, estilo) => {
        let id = base, n = 2;
        while (fs.existsSync(pastaDoEstilo(id))) id = `${base}-${n++}`;
        await fsp.mkdir(path.join(pastaDoEstilo(id), 'trabalho'), { recursive: true });
        await fsp.writeFile(path.join(pastaDoEstilo(id), 'pedido.json'), JSON.stringify({ ...pedido, id, criadoEm: new Date().toISOString() }, null, 1), 'utf8');
        if (estilo) await fsp.writeFile(path.join(pastaDoEstilo(id), 'estilo.json'), JSON.stringify(estilo, null, 1), 'utf8');
        return id;
      };
      let pastaId, ajusteClaude = ajuste;
      if (d.modo === 'copia') {
        const titulo = String(d.nome || '').trim().slice(0, 60) || `${x.nome || estiloId} (variação)`;
        pastaId = await novaPasta(slug(titulo) || 'variacao', { tipo: 'estilo', titulo, baseDe: estiloId, observacoes: ajuste, videos: [], status: 'aguardando' });
        ajusteClaude = '';
      } else {
        pastaId = pastasPorEstilo().get(estiloId)?.pasta;
        if (!pastaId) pastaId = await novaPasta(estiloId, { tipo: 'estilo', titulo: x.nome || estiloId, embutido: true, estiloId, observacoes: '', videos: [], status: 'aguardando' },
          { id: estiloId, nome: x.nome || estiloId, descricao: x.desc || '' });
        anotarAjuste(pastaId, ajuste);
      }
      try { criadorEstilos.iniciar(pastaId, ajusteClaude, String(d.modelo || '')); }
      catch (e) { return json(res, 400, { erro: e.message.replace('Esse vídeo já está', 'Esse estilo já está') }); }
      return json(res, 200, { pasta: pastaId });
    }
    // POST /api/estilos/biblioteca/novo { nome, descricao, modelo } — estilo NOVO do zero, só pela descrição (sem vídeo de exemplo)
    if (rota === '/api/estilos/biblioteca/novo' && req.method === 'POST') {
      const d = JSON.parse((await lerCorpo(req, 50_000)) || '{}');
      const titulo = String(d.nome || '').trim().slice(0, 60), descricao = String(d.descricao || '').trim().slice(0, 4000);
      if (!slug(titulo)) return json(res, 400, { erro: 'Dê um nome para o estilo.' });
      if (descricao.length < 15) return json(res, 400, { erro: 'Descreva o estilo com um pouco mais de detalhe (cores, letras, ritmo, cenas…).' });
      let id = slug(titulo), n = 2;
      while (fs.existsSync(pastaDoEstilo(id))) id = `${slug(titulo)}-${n++}`;
      await fsp.mkdir(path.join(pastaDoEstilo(id), 'trabalho'), { recursive: true });
      const pedido = { tipo: 'estilo', titulo, id, doPrompt: true, observacoes: descricao, videos: [], status: 'aguardando', criadoEm: new Date().toISOString() };
      await fsp.writeFile(path.join(pastaDoEstilo(id), 'pedido.json'), JSON.stringify(pedido, null, 1), 'utf8');
      try { criadorEstilos.iniciar(id, '', String(d.modelo || '')); }
      catch (e) { return json(res, 400, { erro: e.message + ' (o pedido ficou salvo: dá para começar depois em Importar biblioteca)' }); }
      return json(res, 200, { pasta: id });
    }
    // DELETE /api/estilos/biblioteca/<estilo> — exclui o estilo (some das listas; as pastas estilo-* dele vão para a Lixeira).
    // DELETE /api/estilos/<pasta>/excluir — exclui uma importação (e o estilo que ela criou). Rotas próprias: servidor antigo responde 404.
    // POST /api/estilos/biblioteca/<estilo>/restaurar — traz de volta um estilo excluído (o código dele continua no motor).
    mb = rota.match(/^\/api\/estilos\/([a-z0-9-]+)\/excluir$/);
    if (mb && req.method === 'DELETE') {
      try { return json(res, 200, await excluirEstilo({ pastaId: mb[1] })); }
      catch (e) { return json(res, e.status || 400, { erro: e.message }); }
    }
    mb = rota.match(/^\/api\/estilos\/biblioteca\/([a-z0-9-]+)$/);
    if (mb && req.method === 'DELETE') {
      try { return json(res, 200, await excluirEstilo({ estiloId: mb[1] })); }
      catch (e) { return json(res, e.status || 400, { erro: e.message }); }
    }
    mb = rota.match(/^\/api\/estilos\/biblioteca\/([a-z0-9-]+)\/restaurar$/);
    if (mb && req.method === 'POST') { marcarExcluido(mb[1], false); return json(res, 200, { ok: true }); }
    mb = rota.match(/^\/estilos-exemplo\/([a-z0-9-]+)\.mp4$/);
    if (mb && req.method === 'GET') {
      const ex = exemploDoEstilo(mb[1], pastasPorEstilo().get(mb[1])?.pasta);
      if (!ex) return json(res, 404, { erro: 'Esse estilo ainda não tem vídeo de exemplo.' });
      return enviarArquivo(req, res, ex.arq, url.searchParams.has('baixar') ? `estilo-${mb[1]}.mp4` : null);
    }

    // ---------- API: importar biblioteca (vídeos de exemplo → estilo de edição novo) ----------
    if (rota === '/api/estilos' && req.method === 'GET') return json(res, 200, await listarImportacoes());
    if (rota === '/api/estilos' && req.method === 'POST') {
      const d = JSON.parse(await lerCorpo(req));
      const titulo = String(d.titulo || '').trim();
      const base = slug(titulo);
      if (!base) return json(res, 400, { erro: 'Dê um nome para o estilo.' });
      let id = base, n = 2;
      while (fs.existsSync(pastaDoEstilo(id))) id = `${base}-${n++}`;
      const pasta = pastaDoEstilo(id);
      await fsp.mkdir(path.join(pasta, 'trabalho'), { recursive: true });
      const pedido = { tipo: 'estilo', titulo, id, observacoes: String(d.observacoes || '').slice(0, 4000), videos: [], status: 'enviando', criadoEm: new Date().toISOString() };
      await fsp.writeFile(path.join(pasta, 'pedido.json'), JSON.stringify(pedido, null, 1), 'utf8');
      return json(res, 201, { id, pasta: `projetos\\estilo-${id}` });
    }
    // POST /api/estilos/de-link { link, titulo, canal, ate?, observacoes?, modelo? } — "🧬 Clonar estilo" da área YouTube:
    // baixa o vídeo (motor\ytdlp.mjs; vídeo longo = só o começo, `ate` em s) para projetos\estilo-<id>\referencia.mp4 e já
    // manda o Claude criar o estilo (mesmo fluxo do Importar biblioteca). Só a gramática de edição: nada de logo/rosto/voz/música.
    if (rota === '/api/estilos/de-link' && req.method === 'POST') {
      const d = JSON.parse((await lerCorpo(req, 20_000)) || '{}');
      const link = String(d.link || '').trim();
      if (!/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(link)) return json(res, 400, { erro: 'Link do YouTube inválido.' });
      const original = String(d.titulo || '').trim().slice(0, 120) || 'vídeo do YouTube';
      const titulo = `Estilo de "${original.slice(0, 50)}"`;
      const base = slug('clone ' + original).slice(0, 40).replace(/-+$/, '') || 'clone';
      let id = base, n = 2;
      while (fs.existsSync(pastaDoEstilo(id))) id = `${base}-${n++}`;
      const pasta = pastaDoEstilo(id), arqPedido = path.join(pasta, 'pedido.json');
      await fsp.mkdir(path.join(pasta, 'trabalho'), { recursive: true });
      const ate = Number(d.ate) > 0 ? Math.min(600, Number(d.ate)) : null;
      const observacoes = [
        `Clonado da área YouTube: "${original}"${d.canal ? ` (canal ${String(d.canal).slice(0, 80)})` : ''} — ${link}${ate ? ` (só os primeiros ${ate} s)` : ''}.`,
        'Vídeo de TERCEIROS: aprenda só a gramática de edição (ritmo dos cortes, enquadramento, legenda, textos na tela, zoom, transições, sons).',
        'Não copie logo, marca, rosto, personagem, voz, música nem texto do vídeo.',
        String(d.observacoes || '').trim(),
      ].filter(Boolean).join('\n');
      const pedido = { tipo: 'estilo', titulo, id, observacoes, videos: [], status: 'baixando', origem: { link, titulo: original, canal: d.canal || null, ate }, criadoEm: new Date().toISOString() };
      await fsp.writeFile(arqPedido, JSON.stringify(pedido, null, 1), 'utf8');
      const job = { status: 'baixando', pct: 0, ctrl: new AbortController() };
      baixandoEstilo.set(id, job);
      baixarLink({ pasta, link, de: ate ? 0 : null, ate, sinal: job.ctrl.signal, aoProgresso: (p) => Object.assign(job, { pct: p.pct ?? job.pct }) })
        .then(async () => {
          await fsp.rename(path.join(pasta, 'original.mp4'), path.join(pasta, 'referencia.mp4'));
          Object.assign(pedido, { videos: ['referencia.mp4'], status: 'aguardando' });
          await fsp.writeFile(arqPedido, JSON.stringify(pedido, null, 1), 'utf8');
          baixandoEstilo.delete(id);
          try { criadorEstilos.iniciar(id, '', String(d.modelo || '')); } catch (e) { console.log(`[clonar estilo] ${id}: ${e.message}`); }
        })
        .catch(async (e) => {
          Object.assign(job, { status: 'erro', erro: e.message });
          pedido.status = 'erro-download'; await fsp.writeFile(arqPedido, JSON.stringify(pedido, null, 1), 'utf8').catch(() => {});
        });
      return json(res, 201, { id, pasta: `projetos\\estilo-${id}` });
    }
    let me = rota.match(/^\/api\/estilos\/([a-z0-9-]+)\/(arquivo|concluir|criar|edicao|cancelar|abrir)$/);
    if (me) {
      const id = slug(me[1]), pasta = pastaDoEstilo(id), acao = me[2];
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Importação não encontrada.' });
      const arqPedido = path.join(pasta, 'pedido.json');
      if (acao === 'arquivo' && req.method === 'PUT') {
        const nome = nomeSeguro(url.searchParams.get('nome'));
        if (!nome || !EXT_VIDEO.includes(path.extname(nome).toLowerCase())) return json(res, 400, { erro: 'Envie um vídeo (MP4, MOV, MKV, WEBM, AVI).' });
        if (/^exemplo\./i.test(nome)) return json(res, 400, { erro: 'Renomeie o arquivo (exemplo.mp4 é o nome do resultado).' });
        const destino = path.join(pasta, nome);
        await new Promise((ok, falha) => { const out = fs.createWriteStream(destino + '.parcial'); req.pipe(out); out.on('finish', ok); out.on('error', falha); req.on('error', falha); });
        await fsp.rename(destino + '.parcial', destino);
        const pedido = JSON.parse(await fsp.readFile(arqPedido, 'utf8'));
        if (!pedido.videos.includes(nome)) pedido.videos.push(nome);
        await fsp.writeFile(arqPedido, JSON.stringify(pedido, null, 1), 'utf8');
        return json(res, 200, { ok: true, nome });
      }
      if (acao === 'concluir' && req.method === 'POST') {
        const pedido = JSON.parse(await fsp.readFile(arqPedido, 'utf8'));
        pedido.status = 'aguardando';
        await fsp.writeFile(arqPedido, JSON.stringify(pedido, null, 1), 'utf8');
        return json(res, 200, { ok: true });
      }
      if (acao === 'criar' && req.method === 'POST') {
        const d = JSON.parse((await lerCorpo(req)) || '{}');
        try { const r = criadorEstilos.iniciar(id, d.ajuste, String(d.modelo || '')); if (String(d.ajuste || '').trim()) anotarAjuste(id, String(d.ajuste).trim()); return json(res, 200, r); }
        catch (e) { return json(res, 400, { erro: e.message }); }
      }
      if (acao === 'edicao' && req.method === 'GET') return json(res, 200, criadorEstilos.estado(id) || { status: null, etapas: [] });
      if (acao === 'cancelar' && req.method === 'POST') return json(res, 200, { ok: criadorEstilos.cancelar(id) });
      if (acao === 'abrir' && req.method === 'POST') { exec(`explorer "${pasta}"`, { windowsHide: true }); return json(res, 200, { ok: true }); }
    }
    me = rota.match(/^\/estilos-importados\/([a-z0-9-]+)\/exemplo\.mp4$/);
    if (me && req.method === 'GET') return enviarArquivo(req, res, path.join(pastaDoEstilo(me[1]), 'exemplo.mp4'), url.searchParams.has('baixar') ? `estilo-${me[1]}.mp4` : null);

    // ---------- "Editar agora": Claude Code e Antigravity (ACP) com múltiplas contas e fallback ----------
    if (rota === '/api/claude' && req.method === 'GET') {
      const atualizar = url.searchParams.get('atualizar') === '1';
      return json(res, 200, await infoIA({ atualizarStatus: atualizar, atualizarCota: atualizar }));
    }
    // POST /api/claude/escolha { contaId?, modelo?, esforco? } — vale para TUDO que o app pede às IAs
    if (rota === '/api/claude/escolha' && req.method === 'POST') {
      let d = {}; try { d = JSON.parse((await lerCorpo(req, 10_000)) || '{}'); } catch {}
      return json(res, 200, salvarEscolhaClaude(d));
    }

    // ---------- Contas de IA (Antigravity + Claude) e fila ordenável de fallback ----------
    if (rota === '/api/ia/contas' && req.method === 'GET') {
      const atualizar = url.searchParams.get('atualizar') === '1';
      return json(res, 200, await infoIA({ atualizarStatus: atualizar, atualizarCota: atualizar }));
    }
    if (rota === '/api/ia/contas' && req.method === 'POST') {
      const d = JSON.parse((await lerCorpo(req, 10_000)) || '{}');
      try { return json(res, 201, contasIA.criarConta(d)); }
      catch (e) { return json(res, 400, { erro: e.message }); }
    }
    if (rota === '/api/ia/contas/ordem' && req.method === 'POST') {
      const d = JSON.parse((await lerCorpo(req, 10_000)) || '{}');
      try { return json(res, 200, contasIA.reordenar(d.ordem, d.fallbackAutomatico)); }
      catch (e) { return json(res, 400, { erro: e.message }); }
    }
    m = rota.match(/^\/api\/ia\/contas\/([a-zA-Z0-9_-]+)(?:\/(login|login-codigo|login-cancelar|verificar|cota|limpar-cooldown|excluir))?$/);
    if (m) {
      const cid = m[1], acao = m[2];
      try {
        if (!acao && req.method === 'PUT') {
          const d = JSON.parse((await lerCorpo(req, 10_000)) || '{}');
          return json(res, 200, contasIA.atualizarConta(cid, d));
        }
        if (acao === 'login' && req.method === 'POST') {
          const d = JSON.parse((await lerCorpo(req, 10_000)) || '{}');
          return json(res, 200, contasIA.iniciarLogin(cid, { modo: d.modo === 'codigo' ? 'codigo' : 'navegador' }));
        }
        if (acao === 'login' && req.method === 'GET') return json(res, 200, contasIA.estadoLogin(cid) || { status: null });
        if (acao === 'login-codigo' && req.method === 'POST') {
          const d = JSON.parse((await lerCorpo(req, 10_000)) || '{}');
          return json(res, 200, contasIA.enviarCodigoLogin(cid, d.codigo));
        }
        if (acao === 'login-cancelar' && req.method === 'POST') return json(res, 200, { ok: contasIA.cancelarLogin(cid) });
        if (acao === 'verificar' && req.method === 'POST') return json(res, 200, await contasIA.verificarStatusConta(cid));
        if (acao === 'cota' && req.method === 'GET') return json(res, 200, await contasIA.consultarCotaConta(cid));
        if (acao === 'limpar-cooldown' && req.method === 'POST') return json(res, 200, contasIA.limparCooldown(cid));
        if (acao === 'excluir' && req.method === 'DELETE') return json(res, 200, contasIA.removerConta(cid));
      } catch (e) {
        return json(res, 400, { erro: e.message });
      }
    }
    if (await aoVivo.rotas(req, res, rota, { json, lerCorpo, slug })) return;
    if (await revisao.rotas(req, res, rota, { json, lerCorpo, slug })) return;
    if (await animados.rotas(req, res, rota, url, { json, lerCorpo })) return;
    if (await rotasMarcas(req, res, rota, url, { json, lerCorpo })) return;
    if (await editorTela.rotas(req, res, rota, { json, lerCorpo, slug })) return;
    if (await editorCenas.rotas(req, res, rota, url, { json, lerCorpo, slug })) return;
    if (await midia.rotas(req, res, rota, { json, lerCorpo })) return;
    if (await cenasUsuario.rotas(req, res, rota, { json, lerCorpo })) return;

    // POST /api/projetos/<id>/editar { ajuste?, modelo? }  (sem ajuste = edição completa a partir do pedido;
    // modelo = fable|opus|sonnet|haiku, vazio = padrão da conta — lista em interface\edicao-claude.mjs)
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/editar$/);
    if (m && req.method === 'POST') {
      const pasta = pastaDoProjeto(m[1]);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Projeto não encontrado.' });
      const d = JSON.parse((await lerCorpo(req)) || '{}');
      const live = aoVivo.estado(slug(m[1]));
      if (live && !d.ajuste) { // "Editar agora" de uma live = cortes do trecho que ainda não virou corte
        try { return json(res, 200, await aoVivo.rodadaDeCortes(slug(m[1]), { modelo: String(d.modelo || ''), forcar: true })); }
        catch (e) { return json(res, 400, { erro: e.message }); }
      }
      // ajuste/mais cortes numa live ainda gravando: o ao-vivo.mp4 precisa ter o que já foi gravado
      if (live && ['gravando', 'parado'].includes(live.status)) {
        try { await new Promise((ok, falha) => { const p = spawn(process.execPath, [path.join(RAIZ, 'motor', 'aovivo.mjs'), '--pasta', pasta, '--juntar'], { windowsHide: true }); p.on('close', (c) => (c === 0 ? ok() : falha(new Error('Não consegui juntar a gravação da live.')))); }); }
        catch (e) { return json(res, 400, { erro: e.message }); }
      }
      try { return json(res, 200, editor.iniciar(slug(m[1]), d.ajuste, String(d.modelo || ''), String(d.esforco || ''), d.contaId)); }
      catch (e) { return json(res, 400, { erro: e.message }); }
    }
    // GET /api/projetos/<id>/previsto?ajuste=1 — quanto uma edição do Claude costuma levar (mediana das últimas do mesmo tipo)
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/previsto$/);
    if (m && req.method === 'GET') return json(res, 200, editor.previsto(slug(m[1]), url.searchParams.get('ajuste') === '1'));
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/edicao$/);
    if (m && req.method === 'GET') return json(res, 200, editor.estado(slug(m[1])) || { status: null, etapas: [] });
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/cancelar$/);
    if (m && req.method === 'POST') return json(res, 200, { ok: editor.cancelar(slug(m[1])) });

    // abre a pasta do projeto no Explorer
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/abrir$/);
    if (m && req.method === 'POST') {
      const pasta = pastaDoProjeto(m[1]);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Projeto não encontrado.' });
      exec(`explorer "${pasta}"`, { windowsHide: true });
      return json(res, 200, { ok: true });
    }

    // DELETE /api/projetos/<id> — exclui o vídeo (a pasta inteira vai para a Lixeira do Windows)
    // DELETE /api/projetos/<id>/cortes — projeto de cortes: apaga SÓ os cortes e mantém o vídeo longo e a fala reconhecida.
    // Rota própria (não um parâmetro): uma tela nova falando com um servidor antigo recebe "rota não encontrada" em vez de apagar tudo.
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)(\/cortes)?$/);
    if (m && req.method === 'DELETE') {
      const id = slug(m[1]), pasta = pastaDoProjeto(id);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Esse vídeo não existe mais.' });
      const motivo = projetoOcupado(id, pasta);
      if (motivo) return json(res, 409, { erro: `Não dá para excluir agora: ${motivo}. Espere terminar (ou cancele) e tente de novo.` });
      try { return json(res, 200, m[2] ? await excluirCortes(id, pasta) : await excluirProjeto(id, pasta)); }
      catch (e) { return json(res, 409, { erro: e.message }); }
    }

    // ---------- vídeos JÁ BAIXADOS por link (Cortes): reaproveitar sem baixar de novo ----------
    // projetos video-* com "link" no pedido e original.mp4 completo (download que terminou)
    if (rota === '/api/baixados' && req.method === 'GET') {
      const lista = [];
      for (const d of await fsp.readdir(PROJETOS, { withFileTypes: true }).catch(() => [])) {
        if (!d.isDirectory() || !d.name.startsWith('video-')) continue;
        const pasta = path.join(PROJETOS, d.name), id = d.name.slice(6);
        let p; try { p = JSON.parse(await fsp.readFile(path.join(pasta, 'pedido.json'), 'utf8')); } catch { continue; }
        if (!p.link) continue;
        const dl = downloads.get(id);
        if (dl?.status === 'baixando') continue;
        const arq = path.join(pasta, 'original.mp4');
        let st; try { st = await fsp.stat(arq); } catch { continue; }
        const info = String(spawnSync(ffmpeg(), ['-hide_banner', '-i', arq], { windowsHide: true }).stderr);
        const md = info.match(/Duration: (\d+):(\d+):([\d.]+)/);
        if (!md) continue; // arquivo incompleto
        let transcrito = false; try { transcrito = fs.existsSync(path.join(pasta, 'palavras.json')); } catch {}
        lista.push({
          id, titulo: p.titulo, link: p.link, origem: p.origem || null, trecho: p.trecho || null,
          duracao: +md[1] * 3600 + +md[2] * 60 + +md[3], tamanho: st.size, em: st.mtime.toISOString(),
          temCortes: fs.existsSync(path.join(pasta, 'cortes', 'cortes.json')), transcrito, status: p.status || null,
          layout: p.layout || null, // a webcam marcada da última vez volta sozinha
        });
      }
      return json(res, 200, lista.sort((a, b) => b.em.localeCompare(a.em)));
    }

    // ---------- vídeo por LINK (Cortes): informações e download com progresso (motor\ytdlp.mjs) ----------
    if (rota === '/api/link/info' && req.method === 'POST') {
      const d = JSON.parse((await lerCorpo(req, 10_000)) || '{}');
      if (!/^https?:\/\//i.test(String(d.link || '').trim())) return json(res, 400, { erro: 'Cole o link completo do vídeo (começa com https://).' });
      try {
        const i = await infoDoLink(String(d.link).trim());
        // live no ar: a tela oferece "Acompanhar a live" (grava a partir de agora e faz cortes durante) em vez de baixar
        return json(res, 200, i);
      } catch (e) { return json(res, 400, { erro: e.message }); }
    }
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/baixar$/);
    if (m) {
      const id = slug(m[1]), pasta = pastaDoProjeto(id);
      if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Projeto não encontrado.' });
      const job = downloads.get(id);
      if (req.method === 'GET') return json(res, 200, job ? { status: job.status, pct: job.pct, fase: job.fase, velocidade: job.velocidade, eta: job.eta, erro: job.erro } : { status: null });
      if (req.method === 'DELETE') { job?.ctrl.abort(); return json(res, 200, { ok: !!job }); }
      if (req.method === 'POST') {
        if (job?.status === 'baixando') return json(res, 409, { erro: 'Esse vídeo já está sendo baixado.' });
        const d = JSON.parse((await lerCorpo(req, 20_000)) || '{}');
        let de, ate;
        try { de = segundos(d.de); ate = segundos(d.ate); } catch (e) { return json(res, 400, { erro: e.message }); }
        if (de !== null && ate !== null && ate <= de) return json(res, 400, { erro: 'O fim do trecho tem que ser depois do começo.' });
        const novo = { status: 'baixando', pct: 0, fase: 'iniciando', ctrl: new AbortController() };
        downloads.set(id, novo);
        baixarLink({ pasta, link: String(d.link || '').trim(), de, ate, sinal: novo.ctrl.signal, aoProgresso: (p) => Object.assign(novo, p) })
          .then(async () => {
            const arq = path.join(pasta, 'pedido.json');
            const pedido = JSON.parse(await fsp.readFile(arq, 'utf8'));
            Object.assign(pedido, { videos: ['original.mp4'], link: String(d.link).trim(), origem: d.origem || null, trecho: de !== null || ate !== null ? { de, ate } : null });
            await fsp.writeFile(arq, JSON.stringify(pedido, null, 1), 'utf8');
            Object.assign(novo, { status: 'pronto', pct: 100 });
          })
          .catch((e) => Object.assign(novo, { status: 'erro', erro: e.message }));
        return json(res, 200, { ok: true });
      }
    }

    // roteiro de um projeto (teleprompter do "Gravar narração")
    m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/roteiro$/);
    if (m && req.method === 'GET') {
      const pasta = pastaDoProjeto(m[1]);
      let roteiro = '';
      try { roteiro = await fsp.readFile(path.join(pasta, 'roteiro.txt'), 'utf8'); } catch {}
      return json(res, 200, { roteiro });
    }
    // arquivo de mídia de dentro de um projeto (vídeos originais para a thumbnail, cortes, slides, textos):
    // GET /projetos/<id>/arq/<caminho>   (?baixar = baixar). A pasta trabalho\ fica de fora.
    m = rota.match(/^\/projetos\/([a-z0-9-]+)\/arq\/(.+)$/);
    if (m && req.method === 'GET') {
      const pasta = pastaDoProjeto(m[1]);
      const arq = pasta && path.resolve(pasta, decodeURIComponent(m[2]));
      const permitidas = [...EXT_VIDEO, ...EXT_IMAGEM, '.srt', '.txt'];
      const dentro = arq && arq.startsWith(pasta + path.sep) && !path.relative(pasta, arq).split(path.sep).includes('trabalho');
      if (!dentro || !permitidas.includes(path.extname(arq).toLowerCase())) { res.writeHead(404); return res.end(); }
      return enviarArquivo(req, res, arq, url.searchParams.has('baixar') ? `${m[1]}-${path.basename(arq)}` : null);
    }
    // salvar thumbnail/capa do editor de thumbnail: PUT /api/thumbs?projeto=<id>&nome=<nome>&formato=16x9|9x16 (corpo = PNG)
    // com projeto → projetos\video-<id>\thumb.jpg (16:9) ou capa.jpg (9:16); sem → projetos\thumbs\<nome>.jpg. JPG ≤ 2 MB (limite do YouTube).
    if (rota === '/api/thumbs' && req.method === 'PUT') {
      const projeto = url.searchParams.get('projeto');
      const vertical = url.searchParams.get('formato') === '9x16';
      let destino;
      if (projeto) {
        const pasta = pastaDoProjeto(projeto);
        if (!pasta || !fs.existsSync(pasta)) return json(res, 404, { erro: 'Projeto não encontrado.' });
        destino = path.join(pasta, vertical ? 'capa.jpg' : 'thumb.jpg');
      } else {
        const nome = slug(url.searchParams.get('nome')) || 'thumbnail';
        await fsp.mkdir(path.join(PROJETOS, 'thumbs'), { recursive: true });
        let n = 1; destino = path.join(PROJETOS, 'thumbs', nome + (vertical ? '-capa' : '') + '.jpg');
        while (fs.existsSync(destino)) destino = path.join(PROJETOS, 'thumbs', `${nome}${vertical ? '-capa' : ''}-${++n}.jpg`);
      }
      const png = Buffer.from(await lerCorpo(req, 40_000_000, true));
      if (png.subarray(1, 4).toString() !== 'PNG') return json(res, 400, { erro: 'Imagem inválida.' });
      const temp = destino + '.png';
      await fsp.writeFile(temp, png);
      let ok = false;
      for (const q of [2, 3, 5, 8, 12]) {
        const r = spawnSync(ffmpeg(), ['-hide_banner', '-loglevel', 'error', '-y', '-i', temp, '-q:v', String(q), destino], { windowsHide: true });
        if (r.status === 0 && fs.statSync(destino).size <= 2 * 1024 * 1024) { ok = true; break; }
      }
      await fsp.rm(temp, { force: true });
      if (!ok) return json(res, 500, { erro: 'Não consegui salvar a imagem em JPG.' });
      return json(res, 200, { ok: true, arquivo: path.relative(PROJETOS, destino), caminho: destino, tamanho: fs.statSync(destino).size, url: '/thumbs-salvas/' + encodeURIComponent(path.relative(PROJETOS, destino).split(path.sep).join('/')) });
    }
    // ver/abrir uma thumbnail salva
    m = rota.match(/^\/thumbs-salvas\/(.+)$/);
    if (m && req.method === 'GET') {
      const alvo = path.resolve(PROJETOS, decodeURIComponent(m[1]));
      if (!alvo.startsWith(PROJETOS + path.sep) || path.extname(alvo).toLowerCase() !== '.jpg') { res.writeHead(404); return res.end(); }
      return enviarArquivo(req, res, alvo, url.searchParams.has('baixar') ? path.basename(alvo) : null);
    }
    if (rota === '/api/thumbs/abrir' && req.method === 'POST') {
      const d = JSON.parse((await lerCorpo(req)) || '{}');
      const alvo = path.resolve(PROJETOS, String(d.arquivo || ''));
      if (!alvo.startsWith(PROJETOS + path.sep) || !fs.existsSync(alvo)) return json(res, 404, { erro: 'Arquivo não encontrado.' });
      exec(`explorer /select,"${alvo}"`, { windowsHide: true });
      return json(res, 200, { ok: true });
    }

    // vídeo editado (para assistir na interface)
    // vídeo editado e legenda.srt (?baixar = baixar com o nome do vídeo)
    m = rota.match(/^\/projetos\/([a-z0-9-]+)\/(video_editado\.mp4|legenda\.srt)$/);
    if (m && req.method === 'GET') {
      const arq = path.join(pastaDoProjeto(m[1]), m[2]);
      return enviarArquivo(req, res, arq, url.searchParams.has('baixar') ? `${m[1]}${path.extname(m[2])}` : null);
    }

    // ---------- arquivos da interface ----------
    // logo da raiz em qualquer formato (logo.png, logo.jpg, logo.jpeg ou logo.webp)
    if (rota === '/logo' || rota === '/logo.png') {
      // procura em interface\ (onde fica desde 11/11/2026) e, se não achar, na pasta principal
      const achada = [AQUI, RAIZ].flatMap((p) => ['logo.png', 'logo.jpg', 'logo.jpeg', 'logo.webp'].map((n) => path.join(p, n))).find((f) => fs.existsSync(f));
      return enviarArquivo(req, res, achada || path.join(RAIZ, 'logo.png'));
    }
    if (rota === '/fonte.ttf') return enviarArquivo(req, res, path.join(RAIZ, 'fontes', 'ariblk.ttf'));
    const relPub = rota === '/' ? 'index.html' : path.normalize(rota).replace(/^([/\\])+/, '');
    let arq = path.join(AQUI, 'publico', relPub);
    if (!arq.startsWith(path.join(AQUI, 'publico'))) { res.writeHead(403); return res.end(); }
    // miniaturas, prévias e amostras do Kit Premium (premium\\publico): estilos, transições, músicas e efeitos
    if (!fs.existsSync(arq) && temPremium()) { const k = path.join(PASTA_PREMIUM, 'publico', relPub); if (k.startsWith(path.join(PASTA_PREMIUM, 'publico') + path.sep) && fs.existsSync(k)) arq = k; }
    return enviarArquivo(req, res, arq);
  } catch (e) {
    console.error(e);
    json(res, 500, { erro: e.message });
  }
});

// o .pipe() não fecha o arquivo quando o player desiste no meio (pular no vídeo, fechar a janela): o arquivo ficava aberto
// e o Windows não deixava trocá-lo (ex.: o editor da tela refazendo o vídeo-fonte). Aqui ele fecha junto com a resposta.
function enviarStream(st, res) {
  st.pipe(res);
  res.on('close', () => st.destroy());
  st.on('error', () => { if (!res.headersSent) res.writeHead(500); res.end(); });
}
// envia arquivo com suporte a Range (para o player de vídeo poder avançar)
async function enviarArquivo(req, res, arq, baixarComo = null) {
  let st;
  try { st = await fsp.stat(arq); if (!st.isFile()) throw 0; } catch { res.writeHead(404); return res.end('não encontrado'); }
  const tipo = TIPOS[path.extname(arq).toLowerCase()] || 'application/octet-stream';
  if (baixarComo) res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(baixarComo)}`);
  const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
  if (range) {
    const ini = range[1] ? Number(range[1]) : 0;
    const fim = range[2] ? Number(range[2]) : st.size - 1;
    res.writeHead(206, { 'Content-Type': tipo, 'Content-Range': `bytes ${ini}-${fim}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': fim - ini + 1 });
    return enviarStream(fs.createReadStream(arq, { start: ini, end: fim }), res);
  }
  res.writeHead(200, { 'Content-Type': tipo, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
  enviarStream(fs.createReadStream(arq), res);
}

servidor.requestTimeout = 0; // vídeos grandes podem demorar para enviar
// abre a janela do programa (ou a aba, com --navegador)
function abrirInterface() {
  if (ARGS.includes('--sem-navegador') || process.env.VOLKTRA_SEM_NAVEGADOR === '1') return;
  const end = `http://localhost:${PORTA}`;
  if (ARGS.includes('--navegador')) return abrirNoNavegadorPadrao(end);
  abrirJanela(`${end}/?janela=1`, { log: console.log });
}
servidor.listen(PORTA, '127.0.0.1', () => {
  try { const n = sincronizarFontes(); if (n) console.log(`  Kit Premium: ${n} fontes copiadas para a biblioteca.`); } catch {}
  console.log(`\n  VolktraEditor rodando em http://localhost:${PORTA}\n  ${MODO_JANELA ? '(fecha junto com a janela do programa)' : '(feche esta janela para desligar)'}\n`);
  abrirInterface();
});
servidor.on('error', e => {
  if (e.code === 'EADDRINUSE') {
    // já estava aberto: só abre outra janela para ele
    console.log(`O VolktraEditor já está rodando em http://localhost:${PORTA}: abrindo a janela.`);
    abrirInterface();
    if (MODO_JANELA) setTimeout(() => process.exit(0), 1500);
  } else console.error(e);
});
