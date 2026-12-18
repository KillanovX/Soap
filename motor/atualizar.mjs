// =====================================================================================
// VolktraEditor — ATUALIZAÇÃO. Só Node puro: funciona mesmo com node_modules quebrado.
//
// A versão nova vem SEMPRE do GitHub (ramo main de o-dev-oculto/volktra-editor):
//   - pasta clonada com git (tem .git e o git está instalado): git fetch + avança para o main do GitHub. Arquivo do programa
//     mudado neste computador que a versão nova também muda → o do usuário é guardado (projetos\atualizacao-<versão>\seu\)
//     e volta pelo Claude; mudanças em arquivos que a versão nova não mexe continuam onde estão. Commits locais ficam num ramo
//     "volktra-antes-de-atualizar-<data>".
//   - pasta sem git (baixada como .zip): baixa o .zip do commit do GitHub e aplica com o mesmo cuidado do pacote .zip (abaixo).
//     O commit instalado fica em %APPDATA%\VolktraEditor\atualizacao\github.json.
//   "Tem atualização" = o commit do GitHub é mais novo que o instalado (não depende do número da versão).
//
//   node motor\atualizar.mjs --verificar          confere no GitHub se tem atualização
//   node motor\atualizar.mjs --agora [--sem-npm]  confere no GitHub e já atualiza, sem perguntas
//   node motor\atualizar.mjs --zip ARQ.zip        prepara e aplica um pacote .zip (VolktraEditor-x.y.z.zip)
//   node motor\atualizar.mjs --aplicar            aplica a atualização já preparada (a tela "Atualizações" prepara)
//        [--esperar PID] [--reabrir]               (a tela usa: espera o programa fechar, aplica e abre de novo)
//   node motor\atualizar.mjs --assistente         o "Atualizar VolktraEditor.bat": rodando no pacote NOVO extraído,
//                                                 pergunta onde está a instalação antiga; rodando na instalação,
//                                                 procura na internet ou pede o .zip
//
// Como não estraga o que é do usuário:
//   - nunca toca em projetos\, sons\, cenas\ (cenas criadas pelo usuário), premium\ (Kit Premium), modelos-voz\, node_modules\, pastas trabalho\, motor\instalacao.json, ícone…
//   - cada pacote leva motor\arquivos.json (impressão digital de cada arquivo) e motor\versoes-anteriores.json
//     (a das versões vendidas antes). Com isso dá para saber se um arquivo do programa foi MUDADO neste computador
//     (ex.: estilos criados pelo usuário com o Claude mexem no motor\visuais.mjs e na skill video-animado):
//       arquivo igual ao original → troca pelo novo · mudado aqui → instala o novo e guarda o do usuário em
//       projetos\atualizacao-<versão>\seu\ (+ original\ = como veio) para o Claude trazer as mudanças de volta.
//   - arquivo que saiu do programa só é apagado se ninguém mexeu nele. fontes\fontes.json é mesclado.
//   - antes de trocar, guarda o que estava em %APPDATA%\VolktraEditor\atualizacao\backup-<de>-para-<para>\;
//     se algo falhar no meio, desfaz sozinho. package-lock.json mudou → roda "npm.cmd ci".
// =====================================================================================
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import readline from 'node:readline';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PASTA_APP = path.join(process.env.APPDATA || path.join(os.homedir(), '.config'), 'VolktraEditor');
export const PASTA_ATU = path.join(PASTA_APP, 'atualizacao');
// de onde vem a versão nova: o repositório do GitHub (VOLKTRA_REPO_ATUALIZACAO troca, VOLKTRA_GIT_ATUALIZACAO troca o endereço do git: testes)
export const REPO = process.env.VOLKTRA_REPO_ATUALIZACAO || 'o-dev-oculto/volktra-editor';
const RAMO = 'main';
const URL_GIT = process.env.VOLKTRA_GIT_ATUALIZACAO || `https://github.com/${REPO}.git`;
const REF_GIT = 'refs/volktra/atualizacao'; // onde o fetch guarda o main do GitHub quando o "origin" da pasta é outro
const NOME_PACOTE = 'volktra-editor';
const MESCLAR_JSON = ['fontes/fontes.json'];
const SEMPRE_TROCAR = ['motor/arquivos.json', 'motor/versoes-anteriores.json', 'package.json', 'package-lock.json'];

const arq = {
  preparada: path.join(PASTA_ATU, 'preparada.json'),   // pacote extraído e conferido, esperando o "Atualizar agora"
  aplicar: path.join(PASTA_ATU, 'aplicar.json'),       // usuário confirmou: aplicar ao fechar/abrir
  aplicando: path.join(PASTA_ATU, 'aplicando.json'),   // diário da troca (se cair no meio, desfaz)
  ultima: path.join(PASTA_ATU, 'ultima.json'),         // resultado da última atualização (a tela mostra)
  verificacao: path.join(PASTA_ATU, 'verificacao.json'),
  novo: path.join(PASTA_ATU, 'novo'),                  // pacote novo extraído
  base: path.join(PASTA_ATU, 'base'),                  // cópia original da versão instalada (para comparar na próxima)
  github: path.join(PASTA_ATU, 'github.json'),         // commit do GitHub instalado em cada pasta (instalações sem git)
  baseGithub: path.join(PASTA_ATU, 'base-github.json'),// impressões digitais (git) de como os arquivos vieram do GitHub
};

const rel = (raiz, f) => path.relative(raiz, f).split(path.sep).join('/');
const lerJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const gravarJson = (f, d) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(d, null, 1)); };
export const hashArquivo = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

/** o que nunca é tocado pela atualização (é do usuário ou é gerado neste computador) */
export function protegido(r) {
  const p = r.split('/');
  if (['projetos', 'sons', 'cenas', 'modelos-voz', 'node_modules', 'pacote', 'examples-libs', '.git', '.github', 'premium'].includes(p[0])) return true; // premium = Kit Premium (tem o instalador dele); .github = prints do README
  if (p.includes('trabalho')) return true;
  if (/^(motor\/instalacao\.json|interface\/icone\.(ico|png)|CLAUDE\.local\.md)$/i.test(r)) return true;
  if (p[0] === '.claude' && p.length > 1 && !['skills', 'docs'].includes(p[1])) return true; // settings do Claude Code do usuário
  return false;
}

// ------------------------------------------------------------------ versões
export const versaoDe = (raiz = RAIZ) => lerJson(path.join(raiz, 'package.json'))?.version || '0.0.0';
export function compararVersoes(a, b) {
  const pa = String(a).split(/[.-]/).map((x) => parseInt(x, 10) || 0), pb = String(b).split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return Math.sign(d); }
  return 0;
}

// ------------------------------------------------------------------ .zip (leitura, sem programa externo)
export function lerZip(arquivo) {
  const buf = fs.readFileSync(arquivo);
  let fim = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66_000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { fim = i; break; }
  if (fim < 0) throw new Error('Esse arquivo não é um .zip válido.');
  const total = buf.readUInt16LE(fim + 10);
  let pos = buf.readUInt32LE(fim + 16);
  if (pos === 0xFFFFFFFF) throw new Error('Esse .zip usa um formato que o atualizador não lê (ZIP64). Use o pacote original do VolktraEditor.');
  const entradas = [];
  for (let i = 0; i < total; i++) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) throw new Error('O .zip está corrompido (baixe de novo).');
    const flags = buf.readUInt16LE(pos + 8), metodo = buf.readUInt16LE(pos + 10);
    const tamComp = buf.readUInt32LE(pos + 20), tam = buf.readUInt32LE(pos + 24);
    const n = buf.readUInt16LE(pos + 28), x = buf.readUInt16LE(pos + 30), c = buf.readUInt16LE(pos + 32);
    const off = buf.readUInt32LE(pos + 42);
    const nome = buf.subarray(pos + 46, pos + 46 + n).toString(flags & 0x800 ? 'utf8' : 'latin1').replace(/\\/g, '/');
    entradas.push({ nome, metodo, tamComp, tam, off });
    pos += 46 + n + x + c;
  }
  const dados = (e) => {
    const n = buf.readUInt16LE(e.off + 26), x = buf.readUInt16LE(e.off + 28);
    const corpo = buf.subarray(e.off + 30 + n + x, e.off + 30 + n + x + e.tamComp);
    if (e.metodo === 0) return Buffer.from(corpo);
    if (e.metodo === 8) return zlib.inflateRawSync(corpo);
    throw new Error(`O .zip usa uma compressão que o atualizador não lê (${e.nome}).`);
  };
  return { entradas, dados };
}

/** extrai o pacote em `destino`, tirando a pasta de cima (VolktraEditor-x.y.z/). Recusa caminhos que saem da pasta. */
export function extrairPacote(arquivo, destino) {
  const { entradas, dados } = lerZip(arquivo);
  const arquivos = entradas.filter((e) => !e.nome.endsWith('/'));
  const topo = arquivos.length && arquivos.every((e) => e.nome.includes('/') && e.nome.split('/')[0] === arquivos[0].nome.split('/')[0]) ? arquivos[0].nome.split('/')[0] + '/' : '';
  fs.rmSync(destino, { recursive: true, force: true });
  fs.mkdirSync(destino, { recursive: true });
  for (const e of entradas) {
    const r = e.nome.slice(topo.length);
    if (!r) continue;
    if (r.split('/').some((p) => p === '..') || path.isAbsolute(r) || /^[a-z]:/i.test(r)) throw new Error(`O .zip tem um caminho inválido (${e.nome}).`);
    const alvo = path.join(destino, r);
    if (e.nome.endsWith('/')) { fs.mkdirSync(alvo, { recursive: true }); continue; }
    fs.mkdirSync(path.dirname(alvo), { recursive: true });
    fs.writeFileSync(alvo, dados(e));
  }
}

/** todos os arquivos de uma pasta → { 'motor/x.mjs': caminho } (sem os protegidos) */
function listar(raiz, pasta = raiz, saida = {}) {
  if (!fs.existsSync(pasta)) return saida;
  for (const d of fs.readdirSync(pasta, { withFileTypes: true })) {
    const f = path.join(pasta, d.name), r = rel(raiz, f);
    if (protegido(r)) continue;
    if (d.isDirectory()) listar(raiz, f, saida); else saida[r] = f;
  }
  return saida;
}

/** impressão digital do git de um arquivo (a mesma que o GitHub mostra na árvore do commit) */
const blobGit = (f) => { const b = fs.readFileSync(f); return crypto.createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex'); };
const chaveRaiz = (raiz) => path.resolve(raiz).toLowerCase();

/**
 * como os arquivos vieram na versão instalada: { caminhos, original(r, arquivoLocal) } ou null (desconhecido).
 * Pacote .zip do vendedor → motor\arquivos.json / versoes-anteriores.json; instalação vinda do GitHub → base-github.json.
 */
function baseDaInstalacao(raiz, novoDir) {
  const local = lerJson(path.join(raiz, 'motor', 'arquivos.json'))?.arquivos
    || (lerJson(path.join(novoDir, 'motor', 'versoes-anteriores.json')) || {})[versaoDe(raiz)];
  if (local) return { caminhos: Object.keys(local), exata: true, original: (r, f) => local[r] === hashArquivo(f) };
  const gh = lerJson(arq.baseGithub);
  if (gh?.arquivos && gh.raiz && chaveRaiz(gh.raiz) === chaveRaiz(raiz)) // exata = um commit só (o instalado); senão, os últimos commits
    return { caminhos: Object.keys(gh.arquivos), exata: !!gh.sha && gh.exata !== false, original: (r, f) => (gh.arquivos[r] || []).includes(blobGit(f)) };
  return null;
}

// ------------------------------------------------------------------ plano da troca
/** compara a instalação (raiz) com o pacote novo (novoDir): o que adicionar, trocar, apagar e o que o usuário mudou */
export function planejar(raiz, novoDir) {
  const novos = listar(novoDir);
  const base = baseDaInstalacao(raiz, novoDir);
  const plano = { adicionar: [], trocar: [], conflitos: [], mesclar: [], apagar: [], mantidos: [], iguais: 0, temBase: !!base };
  for (const [r, fNovo] of Object.entries(novos)) {
    const fLocal = path.join(raiz, r);
    if (!fs.existsSync(fLocal)) { plano.adicionar.push(r); continue; }
    const hLocal = hashArquivo(fLocal);
    if (hLocal === hashArquivo(fNovo)) { plano.iguais++; continue; }
    if (MESCLAR_JSON.includes(r)) plano.mesclar.push(r);
    else if (SEMPRE_TROCAR.includes(r) || base?.original(r, fLocal)) plano.trocar.push(r);
    else if (base?.exata && base.original(r, fNovo)) plano.mantidos.push(r); // a versão nova não mexeu nele: fica a mudança deste computador
    else plano.conflitos.push(r); // mudado neste computador (ou versão desconhecida): instala o novo e guarda o do usuário
  }
  for (const r of base?.caminhos || []) {
    if (novos[r] || protegido(r)) continue;
    const fLocal = path.join(raiz, r);
    if (!fs.existsSync(fLocal)) continue;
    if (base.original(r, fLocal)) plano.apagar.push(r); else plano.mantidos.push(r);
  }
  return plano;
}

// ------------------------------------------------------------------ preparar (extrair + conferir)
/**
 * Prepara a atualização a partir de um .zip (ou de uma pasta já extraída, com `pasta`).
 * Grava preparada.json. Não muda nada na instalação.
 */
export function preparar({ zip, pasta, raiz = RAIZ, origem = 'arquivo', forcar = false, github = null } = {}) {
  fs.mkdirSync(PASTA_ATU, { recursive: true });
  let novoDir = pasta;
  if (zip) { extrairPacote(zip, arq.novo); novoDir = arq.novo; }
  const pkg = lerJson(path.join(novoDir, 'package.json'));
  if (pkg?.name !== NOME_PACOTE || !fs.existsSync(path.join(novoDir, 'interface', 'servidor.mjs')))
    throw new Error('Esse arquivo não é um pacote do VolktraEditor (procure o VolktraEditor-x.y.z.zip que você recebeu).');
  const de = versaoDe(raiz), para = pkg.version;
  // do GitHub: a mesma versão com commits novos também vale (só não volta para uma versão mais velha)
  if (!forcar && compararVersoes(para, de) < (github ? 0 : 1)) throw new Error(`Esse pacote é a versão ${para}, e a instalada já é a ${de}. Nada para atualizar.`);
  const plano = planejar(raiz, novoDir);
  const info = lerJson(path.join(novoDir, 'motor', 'arquivos.json')) || {};
  const prep = { de, para, origem, novoDir, raiz, em: new Date().toISOString(), novidades: github?.novidades || info.novidades || [], data: github?.data || info.data || null,
    sha: github?.sha || null, rotulo: github ? rotulo(para, github.data) : para,
    resumo: { adicionar: plano.adicionar.length, trocar: plano.trocar.length + plano.mesclar.length, apagar: plano.apagar.length, iguais: plano.iguais },
    conflitos: plano.conflitos,
    dependencias: plano.trocar.includes('package-lock.json') && bibliotecasMudaram(path.join(raiz, 'package-lock.json'), path.join(novoDir, 'package-lock.json')) };
  gravarJson(arq.preparada, prep);
  return prep;
}
export const preparada = () => lerJson(arq.preparada);
export function descartar() {
  for (const f of [arq.preparada, arq.aplicar]) fs.rmSync(f, { force: true });
  fs.rmSync(arq.novo, { recursive: true, force: true });
}
/** a tela confirmou: aplica quando o programa fechar (o .bat de abrir também aplica, se sobrar) */
export function marcarParaAplicar() { if (!preparada()) throw new Error('Nenhuma atualização preparada.'); gravarJson(arq.aplicar, { em: new Date().toISOString() }); }

// ------------------------------------------------------------------ aplicar
/** nome da pasta projetos\atualizacao-<id> (do GitHub a versão pode se repetir: leva o commit) */
const idDaMescla = (versao, sha) => (sha ? `${versao}-${sha.slice(0, 7)}` : versao);
function copiar(de, para) { fs.mkdirSync(path.dirname(para), { recursive: true }); fs.copyFileSync(de, para); }

/** desfaz uma troca que parou no meio (o diário aplicando.json diz o que já foi trocado) */
export function recuperar(log = console.log) {
  const d = lerJson(arq.aplicando);
  if (!d) return false;
  log('A última atualização parou no meio. Voltando os arquivos como estavam...');
  for (const r of [...d.feitos].reverse()) {
    const salvo = path.join(d.backup, r), alvo = path.join(d.raiz, r);
    try { if (fs.existsSync(salvo)) copiar(salvo, alvo); else fs.rmSync(alvo, { force: true }); } catch (e) { log(`  não consegui voltar ${r}: ${e.message}`); }
  }
  fs.rmSync(arq.aplicando, { force: true });
  log('Pronto: o VolktraEditor voltou para a versão ' + d.de + '.');
  return true;
}

function mesclarFontes(local, novo) {
  const a = lerJson(local) || {}, b = lerJson(novo) || {};
  return JSON.stringify({ ...a, ...b, ...Object.fromEntries(Object.entries(a).filter(([, v]) => /enviada/i.test(v?.origem || ''))) }, null, 1);
}

/** as bibliotecas mudaram? (compara o package-lock sem o número de versão do próprio VolktraEditor) */
function bibliotecasMudaram(localLock, novoLock, { textos = false } = {}) {
  const limpar = (x) => { let j; try { j = JSON.parse(textos ? x : fs.readFileSync(x, 'utf8')); } catch { return null; } delete j.version; if (j.packages?.['']) delete j.packages[''].version; return JSON.stringify(j); };
  const a = limpar(localLock), b = limpar(novoLock);
  return !a || !b || a !== b;
}

function rodarNpm(raiz, log) {
  log('As bibliotecas mudaram: instalando (npm ci). Precisa de internet, pode levar alguns minutos...');
  const r = spawnSync('npm.cmd', ['ci', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: raiz, stdio: 'inherit', shell: true, windowsHide: false });
  return r.status === 0;
}

/**
 * Aplica a atualização preparada. Precisa do programa FECHADO (node_modules e arquivos abertos).
 * Devolve o resultado (também gravado em ultima.json).
 */
export function aplicar({ log = console.log, npm = true } = {}) {
  recuperar(log);
  const prep = preparada();
  if (!prep) throw new Error('Nenhuma atualização preparada.');
  if (prep.modo === 'git') return aplicarGit(prep, { log, npm });
  const raiz = prep.raiz || RAIZ, novoDir = prep.novoDir;
  if (!fs.existsSync(path.join(novoDir, 'package.json'))) { descartar(); throw new Error('Os arquivos da atualização sumiram. Prepare de novo.'); }
  const de = versaoDe(raiz), para = prep.para;
  const plano = planejar(raiz, novoDir);
  const precisaNpm = !fs.existsSync(path.join(raiz, 'node_modules')) ||
    (plano.trocar.includes('package-lock.json') && bibliotecasMudaram(path.join(raiz, 'package-lock.json'), path.join(novoDir, 'package-lock.json')));
  const backup = path.join(PASTA_ATU, `backup-${de}-para-${para}`);
  fs.rmSync(backup, { recursive: true, force: true });
  const diario = { de, para, raiz, backup, feitos: [] };
  gravarJson(arq.aplicando, diario);
  const passo = (r, fazer) => {
    const alvo = path.join(raiz, r);
    if (fs.existsSync(alvo)) copiar(alvo, path.join(backup, r));
    diario.feitos.push(r); gravarJson(arq.aplicando, diario);
    fazer(alvo);
  };
  log(`Atualizando o VolktraEditor ${de} → ${prep.rotulo || para}...`);
  try {
    for (const r of [...plano.adicionar, ...plano.trocar, ...plano.conflitos]) passo(r, (alvo) => copiar(path.join(novoDir, r), alvo));
    for (const r of plano.mesclar) passo(r, (alvo) => fs.writeFileSync(alvo, mesclarFontes(alvo, path.join(novoDir, r))));
    for (const r of plano.apagar) passo(r, (alvo) => fs.rmSync(alvo, { force: true }));
  } catch (e) {
    log(`Erro ao trocar os arquivos: ${e.message}`);
    recuperar(log);
    throw new Error(`Não consegui atualizar (${e.message}). Nada mudou: o VolktraEditor continua na versão ${de}. Feche o programa e tente de novo.`);
  }
  fs.rmSync(arq.aplicando, { force: true });
  log(`  ${plano.adicionar.length} arquivos novos, ${plano.trocar.length + plano.mesclar.length} atualizados, ${plano.apagar.length} removidos.`);

  // arquivos que este computador tinha mudado: o novo já está no lugar; o do usuário vai para o Claude trazer de volta
  let pastaMescla = null;
  const idMescla = idDaMescla(para, prep.sha);
  if (plano.conflitos.length) {
    pastaMescla = path.join(raiz, 'projetos', `atualizacao-${idMescla}`);
    for (const r of plano.conflitos) {
      copiar(path.join(backup, r), path.join(pastaMescla, 'seu', r));
      const orig = path.join(arq.base, r);
      if (fs.existsSync(orig) && versaoDe(arq.base) === de) copiar(orig, path.join(pastaMescla, 'original', r));
    }
    gravarJson(path.join(pastaMescla, 'pedido.json'), { tipo: 'atualizacao', titulo: `Atualização ${de} → ${prep.rotulo || para}`, de, para: prep.rotulo || para, conflitos: plano.conflitos, status: 'pendente' });
    log(`  ${plano.conflitos.length} arquivo(s) tinham mudanças feitas neste computador (ex.: estilos criados por você).`);
    log('  A versão nova foi instalada e a sua foi guardada: na tela Atualizações, peça ao Claude para trazer suas mudanças de volta.');
  }

  let dependencias = null;
  if (precisaNpm) {
    dependencias = npm ? rodarNpm(raiz, log) : false;
    if (!dependencias) log('ATENÇÃO: as bibliotecas não foram instaladas. Rode o "Instalar VolktraEditor.bat" antes de abrir o programa.');
  }

  // guarda a cópia original desta versão (para comparar na próxima atualização) e limpa o que sobrou
  try {
    fs.rmSync(arq.base, { recursive: true, force: true });
    if (path.resolve(novoDir) === path.resolve(arq.novo)) fs.renameSync(novoDir, arq.base);
    else fs.cpSync(novoDir, arq.base, { recursive: true, filter: (f) => !protegido(rel(novoDir, f) || '.') || f === novoDir });
  } catch {}
  if (prep.sha) anotarSha(raiz, prep.sha); // veio do GitHub: a próxima conferência compara com este commit
  const antigos = fs.readdirSync(PASTA_ATU).filter((n) => n.startsWith('backup-')).map((n) => ({ n, t: fs.statSync(path.join(PASTA_ATU, n)).mtimeMs })).sort((a, b) => b.t - a.t);
  for (const { n } of antigos.slice(2)) fs.rmSync(path.join(PASTA_ATU, n), { recursive: true, force: true });
  for (const f of [arq.preparada, arq.aplicar]) fs.rmSync(f, { force: true });

  const resultado = { de, para, rotulo: prep.rotulo || para, sha: prep.sha || null, idMescla, em: new Date().toISOString(), novidades: prep.novidades || [], conflitos: plano.conflitos,
    pastaMescla: pastaMescla ? rel(raiz, pastaMescla) : null, dependencias, backup };
  gravarJson(arq.ultima, resultado);
  log(`Pronto! VolktraEditor ${prep.rotulo || para} instalado.`);
  return resultado;
}
export const ultima = () => lerJson(arq.ultima);

// ------------------------------------------------------------------ GitHub (de onde vem a versão nova)
const rotulo = (versao, data) => { const d = data ? new Date(data) : null; return d && !isNaN(d) ? `${versao} de ${d.toLocaleDateString('pt-BR')}` : String(versao); };
const titulo = (mensagem) => String(mensagem || '').split('\n')[0].trim();

/** roda o git na pasta; erro vira exceção com a última linha do git (ou null, com ok: true) */
function git(raiz, args, { ok = false } = {}) {
  const r = spawnSync('git', args, { cwd: raiz, encoding: 'utf8', windowsHide: true, maxBuffer: 256 * 1024 * 1024 });
  if (r.error || r.status !== 0) {
    if (ok) return null;
    throw new Error(`git ${args[0]}: ${String(r.stderr || r.error?.message || 'falhou').trim().split('\n').pop()}`);
  }
  return r.stdout;
}
/** a pasta foi clonada com git e o git está instalado? */
export const temGit = (raiz = RAIZ) => fs.existsSync(path.join(raiz, '.git')) && git(raiz, ['rev-parse', '--is-inside-work-tree'], { ok: true })?.trim() === 'true';

/** busca o main do GitHub (pelo "origin" se ele aponta para o repositório oficial; senão pelo endereço) → o ref local dele */
function buscarGit(raiz) {
  const origem = (git(raiz, ['remote', 'get-url', 'origin'], { ok: true }) || '').trim().replace(/\.git$/i, '').replace(/\/+$/, '').toLowerCase();
  if (!process.env.VOLKTRA_GIT_ATUALIZACAO && (origem.endsWith('/' + REPO.toLowerCase()) || origem.endsWith(':' + REPO.toLowerCase()))) {
    git(raiz, ['fetch', '--quiet', '--no-tags', 'origin', `+${RAMO}:refs/remotes/origin/${RAMO}`]);
    return `refs/remotes/origin/${RAMO}`;
  }
  git(raiz, ['fetch', '--quiet', '--no-tags', URL_GIT, `+${RAMO}:${REF_GIT}`]);
  return REF_GIT;
}

/** commit do GitHub instalado nesta pasta (null = não se sabe: instalada por um pacote .zip) */
export function shaInstalado(raiz = RAIZ) {
  if (temGit(raiz)) return git(raiz, ['rev-parse', 'HEAD'], { ok: true })?.trim() || null;
  return (lerJson(arq.github) || {})[chaveRaiz(raiz)] || null;
}
function anotarSha(raiz, sha) { const g = lerJson(arq.github) || {}; g[chaveRaiz(raiz)] = sha; gravarJson(arq.github, g); }

async function githubApi(caminho) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/${caminho}`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'VolktraEditor' }, signal: AbortSignal.timeout(20_000) });
  if (r.status === 403 || r.status === 429) throw new Error('o GitHub pediu para esperar (limite de consultas); tente de novo daqui a 1 hora');
  if (!r.ok) throw new Error(`o GitHub respondeu ${r.status}`);
  return r.json();
}

/**
 * Confere no GitHub se tem atualização. { fonte: 'github', modo: 'git'|'zip', disponivel, versao, rotulo, sha, novidades, data, zip? }
 * O resultado fica guardado (a tela mostra sem perguntar de novo).
 */
export async function verificarOnline({ raiz = RAIZ } = {}) {
  const instalada = versaoDe(raiz);
  let v;
  try {
    if (temGit(raiz)) {
      const ref = buscarGit(raiz);
      const sha = git(raiz, ['rev-parse', ref]).trim();
      const pkg = JSON.parse(git(raiz, ['show', `${ref}:package.json`]));
      const novidades = git(raiz, ['log', '--no-merges', '--format=%s', `HEAD..${ref}`]).split('\n').map((x) => x.trim()).filter(Boolean);
      v = { modo: 'git', sha, versao: pkg.version, disponivel: novidades.length > 0 || +git(raiz, ['rev-list', '--count', `HEAD..${ref}`]).trim() > 0,
        novidades: novidades.slice(0, 30), data: git(raiz, ['log', '-1', '--format=%cI', ref]).trim() };
    } else {
      const c = await githubApi(`commits/${RAMO}`);
      const sha = c.sha, base = shaInstalado(raiz);
      let disponivel = base !== sha, novidades = base === sha ? [] : [titulo(c.commit?.message)];
      if (base && base !== sha) {
        try { const cmp = await githubApi(`compare/${base}...${sha}`); disponivel = cmp.ahead_by > 0; novidades = (cmp.commits || []).map((x) => titulo(x.commit?.message)).reverse(); } catch { }
      }
      const r = await fetch(`https://raw.githubusercontent.com/${REPO}/${sha}/package.json`, { headers: { 'User-Agent': 'VolktraEditor' }, signal: AbortSignal.timeout(20_000) });
      if (!r.ok) throw new Error(`o GitHub respondeu ${r.status}`);
      v = { modo: 'zip', sha, versao: (await r.json()).version, disponivel, novidades: novidades.filter(Boolean).slice(0, 30),
        data: c.commit?.committer?.date || null, zip: `https://codeload.github.com/${REPO}/zip/${sha}` };
    }
  } catch (e) {
    const semNet = ['AbortError', 'TimeoutError'].includes(e.name) || /fetch failed|could not resolve|unable to access/i.test(e.message);
    throw new Error(`Não consegui conferir as atualizações no GitHub (${semNet ? 'sem resposta da internet' : e.message}).`);
  }
  if (compararVersoes(v.versao, instalada) < 0) v.disponivel = false; // nunca volta para uma versão mais velha
  v = { fonte: 'github', instalada, ...v, rotulo: rotulo(v.versao, v.data), conferidoEm: new Date().toISOString() };
  gravarJson(arq.verificacao, v);
  return v;
}
export const ultimaVerificacao = () => lerJson(arq.verificacao);
/** a atualização conferida ainda serve para esta pasta? (depois de atualizar, o commit instalado muda) */
export function aindaDisponivel(v, raiz = RAIZ) {
  if (!v?.disponivel) return false;
  if (v.fonte === 'github') return !!v.sha && shaInstalado(raiz) !== v.sha;
  return compararVersoes(v.versao, versaoDe(raiz)) > 0;
}

/** instalação sem git: como os arquivos vieram do GitHub (o commit instalado; sem ele, os últimos 10), para separar o que o usuário mudou */
async function prepararBaseGithub(raiz) {
  const sha = shaInstalado(raiz);
  let arvores = [];
  if (sha) try { arvores = [(await githubApi(`commits/${sha}`)).commit.tree.sha]; } catch { }
  const exata = arvores.length === 1;
  if (!arvores.length) arvores = (await githubApi(`commits?sha=${RAMO}&per_page=10`)).map((c) => c.commit.tree.sha);
  const arquivos = {};
  for (const a of arvores) {
    const t = await githubApi(`git/trees/${a}?recursive=1`);
    for (const it of t.tree || []) if (it.type === 'blob') { const l = (arquivos[it.path] ||= []); if (!l.includes(it.sha)) l.push(it.sha); }
  }
  gravarJson(arq.baseGithub, { raiz, sha, exata, em: new Date().toISOString(), arquivos });
}

/** baixa do GitHub e prepara (com git: só busca os commits; sem git: baixa o .zip do commit) */
export async function baixarEPreparar(info, aoProgresso = () => {}) {
  fs.mkdirSync(PASTA_ATU, { recursive: true });
  if (info.fonte === 'github' && info.modo === 'git' && temGit(RAIZ)) { aoProgresso({ baixado: 0, total: 0 }); return prepararGit(info); }
  if (info.fonte === 'github') { try { await prepararBaseGithub(RAIZ); } catch { fs.rmSync(arq.baseGithub, { force: true }); } }
  const destino = path.join(PASTA_ATU, `VolktraEditor-${info.versao}.zip`), temp = destino + '.parcial';
  const r = await fetch(info.zip, { headers: { 'User-Agent': 'VolktraEditor' } });
  if (!r.ok || !r.body) throw new Error(`Não consegui baixar a atualização (o servidor respondeu ${r.status}).`);
  const total = Number(r.headers.get('content-length')) || info.tamanho || 0;
  const h = crypto.createHash('sha256'); const fd = fs.openSync(temp, 'w'); let n = 0;
  try {
    for await (const pedaco of r.body) { const b = Buffer.from(pedaco); h.update(b); fs.writeSync(fd, b); n += b.length; aoProgresso({ baixado: n, total }); }
  } finally { fs.closeSync(fd); }
  if (info.sha256 && h.digest('hex') !== info.sha256) { fs.rmSync(temp, { force: true }); throw new Error('O arquivo baixado não confere (veio incompleto ou diferente). Tente de novo.'); }
  fs.renameSync(temp, destino);
  try { return preparar({ zip: destino, origem: info.fonte === 'github' ? 'GitHub' : 'internet', github: info.fonte === 'github' ? info : null }); }
  finally { fs.rmSync(destino, { force: true }); }
}

// ------------------------------------------------------------------ pasta com git: avança para o main do GitHub
/** o que a atualização muda e o que o usuário mudou nesses mesmos arquivos */
function planoGit(raiz, sha) {
  const linhas = git(raiz, ['-c', 'core.quotepath=off', 'diff', '--name-status', '--no-renames', 'HEAD', sha]).split('\n').filter(Boolean).map((l) => l.split('\t'));
  const adicionados = linhas.filter(([s]) => s === 'A').map(([, r]) => r), apagados = linhas.filter(([s]) => s === 'D').map(([, r]) => r);
  const mudados = linhas.filter(([s]) => s !== 'A' && s !== 'D').map(([, r]) => r);
  const modificados = new Set(git(raiz, ['-c', 'core.quotepath=off', 'status', '--porcelain=v1', '-z', '--untracked-files=no']).split('\0').filter((l) => l.length > 3).map((l) => l.slice(3)));
  const tocados = [...adicionados, ...mudados, ...apagados];
  const descartar = tocados.filter((r) => modificados.has(r));                                  // mudados aqui E na versão nova
  const conflitos = descartar.filter((r) => !MESCLAR_JSON.includes(r) && !SEMPRE_TROCAR.includes(r));
  const noCaminho = adicionados.filter((r) => !modificados.has(r) && fs.existsSync(path.join(raiz, r))); // arquivo solto com o nome de um novo
  return { adicionados, mudados, apagados, descartar, conflitos, noCaminho, mesclar: descartar.filter((r) => MESCLAR_JSON.includes(r)) };
}

function prepararGit(info, raiz = RAIZ) {
  const ref = buscarGit(raiz);
  const sha = git(raiz, ['rev-parse', ref]).trim(), head = git(raiz, ['rev-parse', 'HEAD']).trim();
  if (sha === head) throw new Error('Você já tem a versão mais nova do GitHub.');
  const pkg = JSON.parse(git(raiz, ['show', `${sha}:package.json`]));
  const de = versaoDe(raiz);
  if (compararVersoes(pkg.version, de) < 0) throw new Error(`A versão do GitHub (${pkg.version}) é mais velha que a instalada (${de}).`);
  const plano = planoGit(raiz, sha);
  const data = git(raiz, ['log', '-1', '--format=%cI', sha]).trim();
  const novidades = git(raiz, ['log', '--no-merges', '--format=%s', `HEAD..${sha}`]).split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 30);
  const lockNovo = git(raiz, ['show', `${sha}:package-lock.json`], { ok: true });
  let lockLocal = null; try { lockLocal = fs.readFileSync(path.join(raiz, 'package-lock.json'), 'utf8'); } catch { }
  const prep = { modo: 'git', de, para: pkg.version, rotulo: rotulo(pkg.version, data), sha, origem: 'GitHub (git)', raiz, em: new Date().toISOString(),
    novidades: novidades.length ? novidades : info?.novidades || [], data,
    resumo: { adicionar: plano.adicionados.length, trocar: plano.mudados.length, apagar: plano.apagados.length, iguais: 0 },
    conflitos: [...plano.conflitos, ...plano.noCaminho],
    dependencias: !fs.existsSync(path.join(raiz, 'node_modules')) || bibliotecasMudaram(lockLocal, lockNovo, { textos: true }) };
  gravarJson(arq.preparada, prep);
  return prep;
}

function aplicarGit(prep, { log = console.log, npm = true } = {}) {
  const raiz = prep.raiz || RAIZ, sha = prep.sha, de = versaoDe(raiz), para = prep.para;
  if (!temGit(raiz)) throw new Error('O git não está disponível nesta pasta. Rode o "Atualizar VolktraEditor.bat" de novo.');
  if (git(raiz, ['cat-file', '-e', `${sha}^{commit}`], { ok: true }) === null) buscarGit(raiz);
  const head = git(raiz, ['rev-parse', 'HEAD']).trim();
  if (head === sha) { descartar(); log('Já está na versão mais nova.'); return { de, para, rotulo: prep.rotulo, sha, em: new Date().toISOString(), novidades: [], conflitos: [], pastaMescla: null, dependencias: null }; }
  const plano = planoGit(raiz, sha);
  let lockAntes = null; try { lockAntes = fs.readFileSync(path.join(raiz, 'package-lock.json'), 'utf8'); } catch { }
  const backup = path.join(PASTA_ATU, `backup-${de}-${head.slice(0, 7)}-para-${sha.slice(0, 7)}`);
  fs.rmSync(backup, { recursive: true, force: true });
  const guardar = [...plano.descartar, ...plano.noCaminho];
  for (const r of guardar) { const f = path.join(raiz, r); if (fs.existsSync(f)) copiar(f, path.join(backup, r)); }
  log(`Atualizando o VolktraEditor ${de} → ${prep.rotulo || para} (GitHub)...`);
  let ramoGuardado = null;
  try {
    if (plano.descartar.length) git(raiz, ['checkout', 'HEAD', '--', ...plano.descartar]);
    for (const r of plano.noCaminho) fs.rmSync(path.join(raiz, r), { force: true });
    if (git(raiz, ['merge-base', '--is-ancestor', 'HEAD', sha], { ok: true }) !== null) git(raiz, ['merge', '--ff-only', '--quiet', sha]);
    else { // tem commits feitos neste computador: ficam guardados num ramo, e a pasta vai para o main do GitHub
      ramoGuardado = `volktra-antes-de-atualizar-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}`;
      git(raiz, ['branch', '-f', ramoGuardado, 'HEAD']);
      git(raiz, ['reset', '--keep', '--quiet', sha]);
    }
  } catch (e) {
    for (const r of guardar) { const s = path.join(backup, r); if (fs.existsSync(s)) copiar(s, path.join(raiz, r)); }
    log(`Erro ao atualizar: ${e.message}`);
    throw new Error(`Não consegui atualizar (${e.message}). Nada mudou: o VolktraEditor continua como estava. Feche o programa e tente de novo.`);
  }
  log(`  ${plano.adicionados.length} arquivos novos, ${plano.mudados.length} atualizados, ${plano.apagados.length} removidos.`);
  if (ramoGuardado) log(`  Os commits feitos neste computador ficaram no ramo "${ramoGuardado}".`);
  for (const r of plano.mesclar) { const meu = path.join(backup, r), alvo = path.join(raiz, r); if (fs.existsSync(meu) && fs.existsSync(alvo)) fs.writeFileSync(alvo, mesclarFontes(meu, alvo)); }

  // arquivos que este computador tinha mudado e que a versão nova também mudou: o do usuário vai para o Claude trazer de volta
  let pastaMescla = null;
  const idMescla = idDaMescla(para, sha);
  const guardados = [...plano.conflitos, ...plano.noCaminho];
  if (guardados.length) {
    pastaMescla = path.join(raiz, 'projetos', `atualizacao-${idMescla}`);
    for (const r of guardados) {
      const s = path.join(backup, r); if (fs.existsSync(s)) copiar(s, path.join(pastaMescla, 'seu', r));
      const orig = spawnSync('git', ['show', `${head}:${r}`], { cwd: raiz, windowsHide: true, maxBuffer: 256 * 1024 * 1024 });
      if (orig.status === 0) { fs.mkdirSync(path.dirname(path.join(pastaMescla, 'original', r)), { recursive: true }); fs.writeFileSync(path.join(pastaMescla, 'original', r), orig.stdout); }
    }
    gravarJson(path.join(pastaMescla, 'pedido.json'), { tipo: 'atualizacao', titulo: `Atualização ${de} → ${prep.rotulo || para}`, de, para: prep.rotulo || para, conflitos: guardados, status: 'pendente' });
    log(`  ${guardados.length} arquivo(s) tinham mudanças feitas neste computador (ex.: estilos criados por você).`);
    log('  A versão nova foi instalada e a sua foi guardada: na tela Atualizações, peça ao Claude para trazer suas mudanças de volta.');
  }

  let dependencias = null;
  let lockDepois = null; try { lockDepois = fs.readFileSync(path.join(raiz, 'package-lock.json'), 'utf8'); } catch { }
  if (!fs.existsSync(path.join(raiz, 'node_modules')) || bibliotecasMudaram(lockAntes, lockDepois, { textos: true })) {
    dependencias = npm ? rodarNpm(raiz, log) : false;
    if (!dependencias) log('ATENÇÃO: as bibliotecas não foram instaladas. Rode o "Instalar VolktraEditor.bat" antes de abrir o programa.');
  }
  const antigos = fs.readdirSync(PASTA_ATU).filter((n) => n.startsWith('backup-')).map((n) => ({ n, t: fs.statSync(path.join(PASTA_ATU, n)).mtimeMs })).sort((a, b) => b.t - a.t);
  for (const { n } of antigos.slice(2)) fs.rmSync(path.join(PASTA_ATU, n), { recursive: true, force: true });
  for (const f of [arq.preparada, arq.aplicar]) fs.rmSync(f, { force: true });
  const resultado = { de, para, rotulo: prep.rotulo || para, sha, idMescla, em: new Date().toISOString(), novidades: prep.novidades || [], conflitos: guardados,
    pastaMescla: pastaMescla ? rel(raiz, pastaMescla) : null, dependencias, backup, ramoGuardado };
  gravarJson(arq.ultima, resultado);
  log(`Pronto! VolktraEditor ${prep.rotulo || para} instalado.`);
  return resultado;
}


// ------------------------------------------------------------------ linha de comando
const tem = (n) => process.argv.includes('--' + n);
const valor = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };
const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function programaAberto() { try { return (await fetch('http://127.0.0.1:' + (process.env.PORTA || 4600) + '/api/info', { signal: AbortSignal.timeout(2000) })).ok; } catch { return false; } }
function pergunta(texto) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((ok) => rl.question(texto, (r) => { rl.close(); ok(String(r).trim()); }));
}
const sim = async (texto) => /^s/i.test(await pergunta(`${texto} (S/N) `));
function janelaWindows(tipo) {
  const script = tipo === 'pasta'
    ? `Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description = 'Escolha a pasta onde o VolktraEditor ANTIGO está instalado (a que tem a pasta projetos)'; if ($d.ShowDialog() -eq 'OK') { $d.SelectedPath }`
    : `Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.OpenFileDialog; $d.Title = 'Escolha o pacote VolktraEditor-x.y.z.zip'; $d.Filter = 'Pacote do VolktraEditor|*.zip'; if ($d.ShowDialog() -eq 'OK') { $d.FileName }`;
  try { return execFileSync('powershell.exe', ['-STA', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', '[Console]::OutputEncoding = [Text.Encoding]::UTF8; ' + script], { encoding: 'utf8' }).trim() || null; }
  catch { return null; }
}
async function esperarFechar() {
  while (await programaAberto()) {
    console.log('\n O VolktraEditor está aberto. Feche a janela dele e espere uns 30 segundos.');
    await pergunta(' Depois aperte Enter para continuar... ');
  }
}
function mostrarPreparada(p) {
  console.log(`\n Versão instalada: ${p.de}  →  nova: ${p.rotulo || p.para}${p.origem?.startsWith('GitHub') ? ' (GitHub)' : ''}`);
  if (p.novidades?.length) { console.log('\n O que mudou:'); for (const n of p.novidades) console.log('  • ' + n); }
  console.log(`\n ${p.resumo.adicionar} arquivos novos · ${p.resumo.trocar} atualizados · ${p.resumo.apagar} removidos`);
  if (p.conflitos.length) console.log(` ${p.conflitos.length} arquivo(s) foram mudados neste computador (ex.: estilos criados por você). A versão nova entra e a sua fica guardada para o Claude trazer de volta.`);
  console.log(' Seus vídeos, projetos, sons, fontes e marcas NÃO são mexidos.');
}

async function assistente() {
  console.log('\n ==========================================================\n    Atualizar o VolktraEditor\n ==========================================================');
  let raiz = RAIZ, prep;
  const ehPacoteNovo = !fs.existsSync(path.join(RAIZ, 'node_modules')) && !fs.existsSync(path.join(RAIZ, 'motor', 'instalacao.json'));
  if (ehPacoteNovo) {
    console.log(`\n Este é o pacote da versão ${versaoDe(RAIZ)}. Agora escolha a pasta onde o VolktraEditor que você já usa está instalado.`);
    await pergunta(' Aperte Enter para abrir a janela de escolher a pasta... ');
    raiz = janelaWindows('pasta');
    if (!raiz) { console.log(' Nenhuma pasta escolhida.'); return 1; }
    if (lerJson(path.join(raiz, 'package.json'))?.name !== NOME_PACOTE) { console.log(` A pasta ${raiz} não tem o VolktraEditor instalado (procure a que tem "Abrir VolktraEditor.bat" e a pasta projetos).`); return 1; }
    if (path.resolve(raiz) === path.resolve(RAIZ)) { console.log(' Essa é a pasta deste pacote. Escolha a instalação antiga.'); return 1; }
    await esperarFechar();
    prep = preparar({ pasta: RAIZ, raiz, origem: 'pacote extraído' });
  } else {
    await esperarFechar();
    recuperar();
    prep = preparada();
    if (!prep) {
      console.log('\n Conferindo no GitHub se tem atualização...');
      if (fs.existsSync(path.join(RAIZ, '.git')) && !temGit(RAIZ)) console.log(' (O git não está instalado: a atualização vem pelo .zip do GitHub.)');
      try {
        const v = await verificarOnline();
        if (v.disponivel) {
          console.log(` Tem atualização: ${v.rotulo} (você tem a ${v.instalada}).`);
          if (v.novidades?.length) { console.log(' O que mudou:'); for (const n of v.novidades.slice(0, 12)) console.log('  • ' + n); }
          if (await sim(' Baixar agora?')) prep = await baixarEPreparar(v, ({ baixado, total }) => { if (baixado) process.stdout.write(`\r Baixando... ${total ? Math.round(100 * baixado / total) + '%' : (baixado / 1048576).toFixed(1) + ' MB'}   `); });
          console.log('');
        } else console.log(` Você já tem a versão mais nova (${v.instalada}).`);
      } catch (e) { console.log(' ' + e.message); }
      if (!prep && await sim('\n Você tem o arquivo .zip da versão nova no computador? Escolher o arquivo?')) {
        const zip = janelaWindows('zip');
        if (!zip) { console.log(' Nenhum arquivo escolhido.'); return 1; }
        prep = preparar({ zip, origem: 'arquivo' });
      }
      if (!prep) return 0;
    }
  }
  mostrarPreparada(prep);
  if (!await sim('\n Atualizar agora?')) { console.log(' Nada foi mudado.'); if (!ehPacoteNovo) descartar(); return 0; }
  const r = aplicar();
  if (ehPacoteNovo) {
    descartar();
    console.log(`\n Tudo certo. Pode apagar esta pasta (${RAIZ}): o VolktraEditor atualizado é o de ${raiz}.`);
  }
  if (r.conflitos.length) console.log(' Abra o programa → menu Atualizações → "Trazer minhas mudanças de volta".');
  if (r.dependencias === false) return 1;
  return 0;
}

async function principal() {
  if (tem('verificar')) {
    const v = await verificarOnline();
    console.log(v.disponivel ? `Tem atualização (${v.modo === 'git' ? 'git' : '.zip do GitHub'}): ${v.rotulo} (instalada: ${v.instalada})` : `Já está na versão mais nova (${v.instalada}).`);
    for (const n of v.novidades || []) console.log('  • ' + n);
    return 0;
  }
  if (tem('agora')) { // confere no GitHub e atualiza sem perguntas
    await esperarFechar(); recuperar();
    const v = await verificarOnline();
    if (!v.disponivel) { console.log(`Já está na versão mais nova (${v.instalada}).`); return 0; }
    mostrarPreparada(await baixarEPreparar(v));
    const r = aplicar({ npm: !tem('sem-npm') });
    return r.dependencias === false && !tem('sem-npm') ? 1 : 0;
  }
  if (tem('assistente')) return assistente();
  if (valor('zip')) { await esperarFechar(); mostrarPreparada(preparar({ zip: path.resolve(valor('zip')), forcar: tem('forcar') })); aplicar(); return 0; }
  if (tem('aplicar')) {
    const pid = Number(valor('esperar'));
    if (pid) { console.log('Esperando o VolktraEditor fechar...'); for (let i = 0; i < 120 && vivo(pid); i++) await esperar(500); }
    for (let i = 0; i < 30 && await programaAberto(); i++) await esperar(1000);
    let codigo = 0;
    try {
      if (!preparada()) { recuperar(); fs.rmSync(arq.aplicar, { force: true }); }
      else {
        const r = aplicar();
        if (r.dependencias === false) codigo = 1;
      }
    } catch (e) { console.log('\n' + e.message); codigo = 1; }
    if (tem('reabrir')) {
      if (codigo) await pergunta('\n Aperte Enter para abrir o VolktraEditor... ');
      const p = spawn(process.execPath, [path.join(RAIZ, 'interface', 'servidor.mjs'), '--janela'], { cwd: RAIZ, detached: true, stdio: 'ignore', windowsHide: true });
      p.unref();
      console.log('Abrindo o VolktraEditor...');
      await esperar(1500);
    }
    return codigo;
  }
  console.log('Uso: node motor\\atualizar.mjs --verificar | --agora | --assistente | --zip ARQ.zip | --aplicar');
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal().then((c) => { process.exitCode = c; }, async (e) => {
    console.log('\n ' + (e?.message || e));
    if (tem('assistente')) await pergunta(' Aperte Enter para fechar... ');
    process.exitCode = 1;
  });
}
