// =====================================================================================
// VolktraEditor (Soap) — CONTAS DE IA (Claude Code + Antigravity) e FILA DE FALLBACK
// Guarda apenas metadados em projetos\ia-contas.json (a atualização não mexe em projetos\).
// Credenciais e sessões isoladas ficam FORA do repositório, em:
//   %APPDATA%\VolktraEditor\contas\<provedor>\<id>\
//
// Isolamento verificado no agy 1.6.1:
//   Só --app-data-dir NÃO separa a autenticação no mesmo USERPROFILE.
//   Isolando USERPROFILE/HOME/HOMEDRIVE/HOMEPATH por conta (preservando APPDATA, LOCALAPPDATA,
//   TEMP, PATH e PLAYWRIGHT_BROWSERS_PATH), cada conta tem OAuth e cota (agy usage --json) próprios.
// Para o Claude Code, cada conta extra usa CLAUDE_CONFIG_DIR isolado; a conta "padraoSistema"
// usa o login já existente no sistema.
// =====================================================================================
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ_PADRAO = path.join(AQUI, '..');

// apelidos do Claude Code (--model): sempre apontam para a versão mais nova de cada família ('' = padrão da conta)
export const MODELOS_CLAUDE = {
  '': 'Padrão da conta',
  fable: 'Fable',
  opus: 'Opus — mais caprichado',
  sonnet: 'Sonnet — equilíbrio',
  haiku: 'Haiku — mais rápido, gasta menos',
};

export const ESFORCOS_CLAUDE = {
  '': 'Padrão do modelo',
  low: 'Baixo — mais rápido, gasta menos',
  medium: 'Médio',
  high: 'Alto',
  xhigh: 'Muito alto',
  max: 'Máximo — pensa mais, demora e gasta mais',
};

export const ESFORCOS_ANTIGRAVITY = {
  '': 'Padrão do modelo',
  low: 'Baixo',
  medium: 'Médio',
  high: 'Alto',
  xhigh: 'Muito alto',
};

// fallback caso o CLI ainda não tenha respondido `agy models`
const MODELOS_AG_FALLBACK = [
  { id: 'gemini-4-neon-high', nome: 'Gemini Neon (High)' },
  { id: 'gemini-4-neon-xhigh', nome: 'Gemini Neon (XHigh)' },
  { id: 'gemini-4-neon-medium', nome: 'Gemini Neon (Medium)' },
  { id: 'gemini-4-neon-low', nome: 'Gemini Neon (Low)' },
  { id: 'gemini-4-carbon-high', nome: 'Gemini Carbon (High)' },
  { id: 'gemini-4-carbon-medium', nome: 'Gemini Carbon (Medium)' },
  { id: 'gemini-4-carbon-low', nome: 'Gemini Carbon (Low)' },
  { id: 'gemini-helium-high', nome: 'Gemini Helium (High)' },
  { id: 'gemini-helium-xhigh', nome: 'Gemini Helium (XHigh)' },
  { id: 'gemini-helium-medium', nome: 'Gemini Helium (Medium)' },
  { id: 'gemini-helium-low', nome: 'Gemini Helium (Low)' },
  { id: 'gemini-4-hydrogen-high', nome: 'Gemini Hydrogen (High)' },
  { id: 'gemini-4-hydrogen-xhigh', nome: 'Gemini Hydrogen (XHigh)' },
  { id: 'gemini-4-hydrogen-medium', nome: 'Gemini Hydrogen (Medium)' },
  { id: 'gemini-4-hydrogen-low', nome: 'Gemini Hydrogen (Low)' },
  { id: 'gemini-pro-orchestrator-neon', nome: 'Orchestrator (Neon)' },
  { id: 'gemini-pro-orchestrator', nome: 'Orchestrator (Carbon)' },
  { id: 'claude-opus-5-5-high', nome: 'Claude Opus 5.5 (High)' },
  { id: 'claude-opus-5-5-medium', nome: 'Claude Opus 5.5 (Medium)' },
  { id: 'claude-opus-5-5-low', nome: 'Claude Opus 5.5 (Low)' },
  { id: 'claude-sonnet-5-5-high', nome: 'Claude Sonnet 5.5 (High)' },
  { id: 'claude-sonnet-5-5-medium', nome: 'Claude Sonnet 5.5 (Medium)' },
  { id: 'claude-sonnet-5-5-low', nome: 'Claude Sonnet 5.5 (Low)' },
];

export const PROVEDORES = new Set(['claude', 'antigravity']);
const ID_SEGURO = /^[a-z0-9][a-z0-9_-]{0,48}$/i;

export function pastaDadosBase() {
  if (process.env.VOLKTRA_CONTAS_DIR) return path.resolve(process.env.VOLKTRA_CONTAS_DIR);
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'VolktraEditor', 'contas');
  return path.join(os.homedir(), '.config', 'VolktraEditor', 'contas');
}

function arquivoConfig(projetosDir = path.join(RAIZ_PADRAO, 'projetos')) {
  return path.join(projetosDir, 'ia-contas.json');
}

function limparId(id) {
  const s = String(id || '').trim();
  return ID_SEGURO.test(s) ? s : '';
}

function limparConta(c = {}) {
  const provedor = PROVEDORES.has(c.provedor) ? c.provedor : 'antigravity';
  const id = limparId(c.id);
  if (!id) return null;
  return {
    id,
    provedor,
    nome: String(c.nome || (provedor === 'claude' ? 'Claude Code' : 'Antigravity')).trim().slice(0, 60),
    padraoSistema: !!c.padraoSistema,
    ativa: c.ativa !== false,
    email: c.email ? String(c.email).slice(0, 120) : null,
    modelo: String(c.modelo || '').slice(0, 120),
    esforco: String(c.esforco || '').slice(0, 40),
    esgotadaAte: typeof c.esgotadaAte === 'number' && c.esgotadaAte > 0 ? c.esgotadaAte : null,
    ultimoErro: c.ultimoErro ? String(c.ultimoErro).slice(0, 300) : null,
    criadaEm: c.criadaEm || new Date().toISOString(),
  };
}

function estadoInicial() {
  return {
    fallbackAutomatico: true,
    contas: [
      limparConta({
        id: 'claude-padrao',
        provedor: 'claude',
        nome: 'Claude Code (padrão)',
        padraoSistema: true,
        ativa: true,
      }),
    ],
  };
}

/** garante que um arquivo salvo antigo / corrompido sempre tenha estrutura válida */
function normalizarConfig(d) {
  if (!d || typeof d !== 'object') return estadoInicial();
  const contas = [];
  const vistos = new Set();
  for (const item of Array.isArray(d.contas) ? d.contas : []) {
    const c = limparConta(item);
    if (!c || vistos.has(c.id)) continue;
    vistos.add(c.id);
    contas.push(c);
  }
  if (!contas.length) return estadoInicial();
  return {
    fallbackAutomatico: d.fallbackAutomatico !== false,
    contas,
  };
}

export function lerConfigContas(projetosDir = path.join(RAIZ_PADRAO, 'projetos')) {
  const arq = arquivoConfig(projetosDir);
  try {
    return normalizarConfig(JSON.parse(fs.readFileSync(arq, 'utf8')));
  } catch {
    return estadoInicial();
  }
}

export function salvarConfigContas(config, projetosDir = path.join(RAIZ_PADRAO, 'projetos')) {
  const arq = arquivoConfig(projetosDir);
  const norm = normalizarConfig(config);
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  fs.writeFileSync(arq, JSON.stringify(norm, null, 2), 'utf8');
  return norm;
}

export function pastaPerfilConta(conta) {
  if (!conta || conta.padraoSistema) return null;
  const prov = conta.provedor === 'claude' ? 'claude' : 'antigravity';
  const id = limparId(conta.id);
  if (!id) throw new Error('Identificador de conta inválido.');
  return path.join(pastaDadosBase(), prov, id);
}

export function garantirPastaPerfil(conta) {
  const dir = pastaPerfilConta(conta);
  if (!dir) return null;
  fs.mkdirSync(dir, { recursive: true });
  if (conta.provedor === 'antigravity') {
    fs.mkdirSync(path.join(dir, '.gemini', 'antigravity-acp'), { recursive: true });
  }
  return dir;
}

/** monta as variáveis de ambiente isoladas para executar o CLI de uma conta */
export function envDaConta(conta, envBase = process.env) {
  const env = { ...envBase };
  if (!conta) return env;

  if (conta.provedor === 'antigravity') {
    env.AGY_CLI_DISABLE_AUTO_UPDATE = 'true';
    if (!conta.padraoSistema) {
      const dir = garantirPastaPerfil(conta);
      // preserva diretórios reais do Windows para que node, ffmpeg, playwright e cache funcionem normalmente
      const origHome = envBase.USERPROFILE || os.homedir();
      if (!env.APPDATA && process.platform === 'win32') env.APPDATA = path.join(origHome, 'AppData', 'Roaming');
      if (!env.LOCALAPPDATA && process.platform === 'win32') env.LOCALAPPDATA = path.join(origHome, 'AppData', 'Local');
      if (!env.TEMP && envBase.TMP) env.TEMP = envBase.TMP;
      if (!env.TMP && envBase.TEMP) env.TMP = envBase.TEMP;
      if (!env.PLAYWRIGHT_BROWSERS_PATH && env.LOCALAPPDATA) {
        const pw = path.join(env.LOCALAPPDATA, 'ms-playwright');
        if (fs.existsSync(pw)) env.PLAYWRIGHT_BROWSERS_PATH = pw;
      }
      env.USERPROFILE = dir;
      env.HOME = dir;
      env.GEMINI_HOME = path.join(dir, '.gemini');
      if (process.platform === 'win32' && /^[A-Za-z]:/.test(dir)) {
        env.HOMEDRIVE = dir.slice(0, 2);
        env.HOMEPATH = dir.slice(2);
      }
    }
    return env;
  }

  if (conta.provedor === 'claude' && !conta.padraoSistema) {
    const dir = garantirPastaPerfil(conta);
    env.CLAUDE_CONFIG_DIR = dir;
  }
  return env;
}

// ---------- Descoberta enxuta dos binários ----------

let cacheBinAg = null;
export function resolverBinarioAntigravity(forcar = false) {
  if (!forcar && cacheBinAg && Date.now() - cacheBinAg.em < 60_000) return cacheBinAg;
  const candidatos = [];
  if (process.env.AGY_CLI_PATH) candidatos.push(process.env.AGY_CLI_PATH);
  if (process.platform === 'win32') {
    const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    candidatos.push(
      path.join(local, 'agy', 'bin', 'agy.EXE'),
      path.join(local, 'agy', 'bin', 'agy.exe'),
      path.join(local, 'Programs', 'antigravity', 'antigravity.exe'),
    );
  }
  candidatos.push('agy', 'antigravity');

  for (const c of candidatos) {
    const ehCaminho = c.includes(path.sep) || c.includes('/');
    if (ehCaminho && !fs.existsSync(c)) continue;
    const r = spawnSync(c, ['--version'], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 8000,
      shell: !ehCaminho && process.platform === 'win32',
    });
    const out = `${r.stdout || ''}\n${r.stderr || ''}`.trim();
    if (r.status === 0 && /\d+\.\d+/.test(out)) {
      const m = out.match(/\d+\.\d+\.\d+/);
      cacheBinAg = { ok: true, caminho: c, versao: m ? m[0] : out.split(/\r?\n/)[0], em: Date.now() };
      return cacheBinAg;
    }
  }
  cacheBinAg = { ok: false, caminho: null, versao: '', em: Date.now() };
  return cacheBinAg;
}

let cacheBinClaude = null;
export function resolverBinarioClaude(forcar = false) {
  if (!forcar && cacheBinClaude && Date.now() - cacheBinClaude.em < 60_000) return cacheBinClaude;
  const candidatos = [];
  if (process.env.CLAUDE_CLI_PATH) candidatos.push(process.env.CLAUDE_CLI_PATH);
  if (process.platform === 'win32') {
    candidatos.push(path.join(os.homedir(), '.local', 'bin', 'claude.exe'));
  }
  candidatos.push('claude');

  for (const c of candidatos) {
    const ehCaminho = c.includes(path.sep) || c.includes('/');
    if (ehCaminho && !fs.existsSync(c)) continue;
    const r = spawnSync(c, ['--version'], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 8000,
      shell: !ehCaminho && process.platform === 'win32',
    });
    const out = `${r.stdout || ''}\n${r.stderr || ''}`.trim();
    if (r.status === 0 && /\d+\.\d+/.test(out)) {
      cacheBinClaude = { ok: true, caminho: c, versao: out.split(/\r?\n/)[0], em: Date.now() };
      return cacheBinClaude;
    }
  }
  cacheBinClaude = { ok: false, caminho: null, versao: '', em: Date.now() };
  return cacheBinClaude;
}

// ---------- Modelos disponíveis (Antigravity dinâmico via `agy models`) ----------

let cacheModelosAg = null;
export function listarModelosAntigravity(conta = null, forcar = false) {
  if (!forcar && cacheModelosAg && Date.now() - cacheModelosAg.em < 10 * 60_000) return cacheModelosAg.modelos;
  const bin = resolverBinarioAntigravity();
  if (!bin.ok) return { '': 'Padrão da conta', ...Object.fromEntries(MODELOS_AG_FALLBACK.map((m) => [m.id, m.nome])) };

  const r = spawnSync(bin.caminho, ['models'], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 15_000,
    env: conta ? envDaConta(conta) : envDaConta({ provedor: 'antigravity', padraoSistema: true }),
  });
  const linhas = String(r.stdout || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const mapa = { '': 'Padrão da conta' };
  for (const l of linhas) {
    const partes = l.split('\t');
    if (partes.length >= 2 && /^[a-z0-9][a-z0-9._-]+$/i.test(partes[0].trim())) {
      mapa[partes[0].trim()] = partes[1].trim();
    }
  }
  const ok = Object.keys(mapa).length > 1;
  if (!ok) {
    for (const m of MODELOS_AG_FALLBACK) mapa[m.id] = m.nome;
  }
  cacheModelosAg = { em: Date.now(), modelos: mapa };
  return mapa;
}

export function modelosDoProvedor(provedor, conta = null) {
  if (provedor === 'antigravity') return listarModelosAntigravity(conta);
  return { ...MODELOS_CLAUDE };
}

export function esforcosDoProvedor(provedor) {
  if (provedor === 'antigravity') return { ...ESFORCOS_ANTIGRAVITY };
  return { ...ESFORCOS_CLAUDE };
}

// ---------- E-mail, status de autenticação e cota ----------

export function lerEmailTokenAntigravity(conta) {
  try {
    const base = conta.padraoSistema ? path.join(os.homedir(), '.gemini') : path.join(pastaPerfilConta(conta), '.gemini');
    const candidatos = [
      path.join(base, 'antigravity-acp', 'antigravity-oauth-token'),
      path.join(base, 'antigravity-cli', 'antigravity-oauth-token'),
      path.join(base, 'antigravity', 'antigravity-oauth-token'),
    ];
    for (const arq of candidatos) {
      if (!fs.existsSync(arq)) continue;
      const d = JSON.parse(fs.readFileSync(arq, 'utf8'));
      if (d?.id_token_email) return String(d.id_token_email);
    }
  } catch {}
  return null;
}

/** verifica se a conta está autenticada e tenta capturar o e-mail (assíncrono para não travar o servidor) */
export function verificarStatusConta(conta) {
  return new Promise((ok) => {
    if (!conta) return ok({ conectado: false, email: null, erro: 'Conta inválida.' });
    if (conta.provedor === 'antigravity') {
      const bin = resolverBinarioAntigravity();
      if (!bin.ok) return ok({ conectado: false, email: null, erro: 'CLI do Antigravity (agy) não encontrado.' });
      const proc = spawn(bin.caminho, ['login', '--status'], {
        env: envDaConta(conta),
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let out = '', err = '';
      const tm = setTimeout(() => { try { proc.kill(); } catch {} ok({ conectado: false, email: conta.email, erro: 'Tempo esgotado ao verificar login.' }); }, 10_000);
      proc.stdout.on('data', (b) => { out += b.toString('utf8'); });
      proc.stderr.on('data', (b) => { err += b.toString('utf8'); });
      proc.on('close', (code) => {
        clearTimeout(tm);
        const txt = `${out}\n${err}`.trim();
        const mEmail = txt.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
        const email = mEmail ? mEmail[1] : lerEmailTokenAntigravity(conta);
        ok({ conectado: code === 0, email: email || null, erro: code === 0 ? null : (txt.slice(0, 200) || 'Não conectado') });
      });
      proc.on('error', (e) => { clearTimeout(tm); ok({ conectado: false, email: null, erro: e.message }); });
      return;
    }

    // Claude Code
    const bin = resolverBinarioClaude();
    if (!bin.ok) return ok({ conectado: false, email: null, erro: 'Claude Code não encontrado.' });
    const env = envDaConta(conta);
    const baseCfg = conta.padraoSistema ? path.join(os.homedir(), '.claude') : env.CLAUDE_CONFIG_DIR;
    const temCred = (() => {
      if (!baseCfg) return false;
      return ['.credentials.json', 'credentials.json', 'settings.json'].some((f) => fs.existsSync(path.join(baseCfg, f)))
        || (conta.padraoSistema && fs.existsSync(path.join(os.homedir(), '.claude.json')));
    })();
    if (conta.padraoSistema) {
      return ok({ conectado: temCred || bin.ok, email: conta.email || null, erro: null });
    }
    ok({ conectado: temCred, email: conta.email || null, erro: temCred ? null : 'Faça login nesta conta do Claude Code.' });
  });
}

/** consulta cota individual da conta Antigravity via `agy usage --json` */
export function consultarCotaConta(conta) {
  return new Promise((ok) => {
    if (!conta || conta.provedor !== 'antigravity') return ok(null);
    const bin = resolverBinarioAntigravity();
    if (!bin.ok) return ok({ erro: 'CLI do Antigravity não encontrado.' });
    const proc = spawn(bin.caminho, ['usage', '--json'], {
      env: envDaConta(conta),
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '', err = '';
    const tm = setTimeout(() => { try { proc.kill(); } catch {} ok({ erro: 'Tempo esgotado ao consultar cota.' }); }, 12_000);
    proc.stdout.on('data', (b) => { out += b.toString('utf8'); });
    proc.stderr.on('data', (b) => { err += b.toString('utf8'); });
    proc.on('close', (code) => {
      clearTimeout(tm);
      if (code !== 0) return ok({ erro: (err || out || 'Não foi possível ler a cota.').trim().slice(0, 200) });
      try {
        const j = JSON.parse(out.trim());
        const grupos = (j?.command?.data?.groups || []).map((g) => ({
          nome: g.name,
          buckets: (g.buckets || []).map((b) => ({
            id: b.id,
            janela: b.window,
            nome: b.name,
            restante: typeof b.remaining_fraction === 'number' ? Math.round(b.remaining_fraction * 100) : null,
            resetEm: b.reset_time || null,
          })),
        }));
        ok({ atualizadoEm: Date.now(), grupos });
      } catch {
        ok({ erro: 'Resposta de cota em formato inesperado.' });
      }
    });
    proc.on('error', (e) => { clearTimeout(tm); ok({ erro: e.message }); });
  });
}

// ---------- Gerenciador com CRUD, reordenação e login interativo ----------

function matarArvore(proc) {
  if (!proc || proc.killed) return;
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true });
    else proc.kill('SIGTERM');
  } catch {}
}

export function criarGerenciadorContas(projetosDir = path.join(RAIZ_PADRAO, 'projetos')) {
  const loginsAtivos = new Map(); // id -> { proc, modo, status, url, erro, inicio }
  const cacheCota = new Map();    // id -> resultado de consultarCotaConta
  const cacheStatus = new Map();  // id -> resultado de verificarStatusConta

  const ler = () => lerConfigContas(projetosDir);
  const gravar = (cfg) => salvarConfigContas(cfg, projetosDir);

  function buscar(id) {
    return ler().contas.find((c) => c.id === id) || null;
  }

  function criarConta({ provedor = 'antigravity', nome = '', modelo = '', esforco = '' } = {}) {
    if (!PROVEDORES.has(provedor)) throw new Error('Provedor inválido. Use "antigravity" ou "claude".');
    const cfg = ler();
    const prefixo = provedor === 'antigravity' ? 'ag' : 'cl';
    const id = `${prefixo}-${crypto.randomBytes(4).toString('hex')}`;
    const nMesmo = cfg.contas.filter((c) => c.provedor === provedor).length + 1;
    const nova = limparConta({
      id,
      provedor,
      nome: nome.trim() || `${provedor === 'antigravity' ? 'Antigravity' : 'Claude'} ${nMesmo}`,
      padraoSistema: false,
      ativa: true,
      modelo: String(modelo || ''),
      esforco: String(esforco || ''),
    });
    garantirPastaPerfil(nova);
    cfg.contas.push(nova);
    gravar(cfg);
    return nova;
  }

  function atualizarConta(id, patch = {}) {
    const cfg = ler();
    const idx = cfg.contas.findIndex((c) => c.id === id);
    if (idx < 0) throw new Error('Conta não encontrada.');
    const atual = cfg.contas[idx];
    const atualizada = limparConta({
      ...atual,
      ...(patch.nome !== undefined ? { nome: patch.nome } : {}),
      ...(patch.ativa !== undefined ? { ativa: !!patch.ativa } : {}),
      ...(patch.modelo !== undefined ? { modelo: patch.modelo } : {}),
      ...(patch.esforco !== undefined ? { esforco: patch.esforco } : {}),
      ...(patch.email !== undefined ? { email: patch.email } : {}),
      ...(patch.esgotadaAte !== undefined ? { esgotadaAte: patch.esgotadaAte } : {}),
      ...(patch.ultimoErro !== undefined ? { ultimoErro: patch.ultimoErro } : {}),
    });
    cfg.contas[idx] = atualizada;
    gravar(cfg);
    return atualizada;
  }

  function removerConta(id) {
    const cfg = ler();
    const c = cfg.contas.find((x) => x.id === id);
    if (!c) throw new Error('Conta não encontrada.');
    if (cfg.contas.length <= 1) throw new Error('Mantenha pelo menos uma conta configurada.');
    cancelarLogin(id);
    cfg.contas = cfg.contas.filter((x) => x.id !== id);
    gravar(cfg);
    cacheCota.delete(id);
    cacheStatus.delete(id);
    if (!c.padraoSistema) {
      const dir = pastaPerfilConta(c);
      try { if (dir && fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true }); } catch {}
    }
    return cfg;
  }

  function reordenar(ordemIds = [], fallbackAutomatico = undefined) {
    const cfg = ler();
    if (typeof fallbackAutomatico === 'boolean') cfg.fallbackAutomatico = fallbackAutomatico;
    if (Array.isArray(ordemIds) && ordemIds.length) {
      const porId = new Map(cfg.contas.map((c) => [c.id, c]));
      const novaLista = [];
      for (const id of ordemIds) {
        if (porId.has(id)) { novaLista.push(porId.get(id)); porId.delete(id); }
      }
      for (const restante of porId.values()) novaLista.push(restante);
      cfg.contas = novaLista;
    }
    return gravar(cfg);
  }

  function marcarEsgotada(id, erroTxt = '', cooldownMs = 5 * 60_000) {
    try {
      const ate = Date.now() + cooldownMs;
      return atualizarConta(id, { esgotadaAte: ate, ultimoErro: String(erroTxt || 'Limite de uso atingido').slice(0, 260) });
    } catch { return null; }
  }

  function limparCooldown(id) {
    try {
      return atualizarConta(id, { esgotadaAte: null, ultimoErro: null });
    } catch { return null; }
  }

  /**
   * Retorna a lista ordenada de contas candidatas para uma execução.
   * - Se `contaId` for especificada, ela entra primeiro; se `fallbackAutomatico` estiver ligado,
   *   as outras contas ativas vêm em seguida na ordem configurada (contas ainda em cooldown ficam por último).
   * - Se `contaId` for vazio ("auto"), usa diretamente a fila ordenada de contas ativas.
   */
  function filaExecucao(contaId = '', { respeitarFallback = true } = {}) {
    const cfg = ler();
    const agora = Date.now();
    const ativas = cfg.contas.filter((c) => c.ativa);
    const disponiveis = ativas.length ? ativas : cfg.contas.slice(0, 1);

    const ordenadas = [];
    const emCooldown = [];
    const ja = new Set();

    const empurrar = (c) => {
      if (!c || ja.has(c.id)) return;
      ja.add(c.id);
      if (c.esgotadaAte && c.esgotadaAte > agora) emCooldown.push(c);
      else ordenadas.push(c);
    };

    if (contaId) {
      const escolhida = cfg.contas.find((c) => c.id === contaId);
      if (escolhida) {
        ja.add(escolhida.id);
        ordenadas.push(escolhida);
      }
    }
    if (!contaId || (respeitarFallback && cfg.fallbackAutomatico)) {
      for (const c of disponiveis) empurrar(c);
    }

    return [...ordenadas, ...emCooldown];
  }

  // ---------- Login OAuth (Antigravity: navegador ou colar código; Claude: abre terminal guiado) ----------

  function iniciarLogin(id, { modo = 'navegador' } = {}) {
    const conta = buscar(id);
    if (!conta) throw new Error('Conta não encontrada.');
    cancelarLogin(id);

    if (conta.provedor === 'antigravity') {
      const bin = resolverBinarioAntigravity();
      if (!bin.ok) throw new Error('CLI do Antigravity (agy) não encontrado neste computador.');
      const args = modo === 'codigo' ? ['login', '--no-browser'] : ['login'];
      const proc = spawn(bin.caminho, args, {
        env: envDaConta(conta),
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      const estado = { proc, modo, status: 'aguardando', url: null, saida: '', erro: null, inicio: Date.now() };
      loginsAtivos.set(id, estado);

      const processar = (chunk) => {
        const txt = chunk.toString('utf8');
        estado.saida = (estado.saida + txt).slice(-6000);
        const mUrl = estado.saida.match(/https:\/\/accounts\.google\.com\/[^\s"'<>]+/);
        if (mUrl && !estado.url) estado.url = mUrl[0];
      };
      proc.stdout.on('data', processar);
      proc.stderr.on('data', processar);
      proc.on('close', async (code) => {
        estado.proc = null;
        if (estado.status === 'cancelado') return;
        if (code === 0) {
          estado.status = 'concluido';
          const st = await verificarStatusConta(conta);
          cacheStatus.set(id, { ...st, verificadoEm: Date.now() });
          if (st.email) try { atualizarConta(id, { email: st.email, esgotadaAte: null, ultimoErro: null }); } catch {}
          cacheCota.delete(id);
        } else {
          estado.status = 'erro';
          estado.erro = estado.saida.trim().slice(-300) || `Login encerrado (código ${code}).`;
        }
      });
      proc.on('error', (e) => {
        estado.proc = null;
        estado.status = 'erro';
        estado.erro = e.message;
      });
      return { ok: true, id, modo, status: estado.status };
    }

    // Claude Code: login interativo requer TTY; abre terminal isolado com CLAUDE_CONFIG_DIR da conta
    const bin = resolverBinarioClaude();
    if (!bin.ok) throw new Error('Claude Code não encontrado neste computador.');
    const env = envDaConta(conta);
    if (process.platform === 'win32') {
      const cmdDir = env.CLAUDE_CONFIG_DIR ? `set "CLAUDE_CONFIG_DIR=${env.CLAUDE_CONFIG_DIR}" && ` : '';
      spawn('cmd.exe', ['/c', 'start', '"Login Claude Code"', 'cmd.exe', '/k', `${cmdDir}claude auth login`], {
        windowsHide: true,
        detached: true,
        stdio: 'ignore',
      }).unref();
      const estado = { proc: null, modo: 'terminal', status: 'aguardando', url: null, saida: 'Janela de login do Claude Code aberta. Conclua o login lá e clique em Verificar.', erro: null, inicio: Date.now() };
      loginsAtivos.set(id, estado);
      return { ok: true, id, modo: 'terminal', status: 'aguardando' };
    }
    throw new Error('No seu sistema, rode "claude auth login" no terminal para esta conta.');
  }

  function enviarCodigoLogin(id, codigo) {
    const estado = loginsAtivos.get(id);
    if (!estado?.proc || estado.status !== 'aguardando') throw new Error('Nenhum login aguardando código para esta conta.');
    estado.proc.stdin.write(String(codigo || '').trim() + '\n');
    return { ok: true };
  }

  function cancelarLogin(id) {
    const estado = loginsAtivos.get(id);
    if (!estado) return false;
    estado.status = 'cancelado';
    matarArvore(estado.proc);
    loginsAtivos.delete(id);
    return true;
  }

  function estadoLogin(id) {
    const e = loginsAtivos.get(id);
    if (!e) return null;
    return { modo: e.modo, status: e.status, url: e.url, erro: e.erro, mensagem: e.saida.slice(-400) };
  }

  async function listarParaTela({ atualizarStatus = false, atualizarCota = false } = {}) {
    const cfg = ler();
    const binAg = resolverBinarioAntigravity();
    const binCl = resolverBinarioClaude();
    const contas = await Promise.all(cfg.contas.map(async (c) => {
      let st = cacheStatus.get(c.id);
      if (atualizarStatus || !st || Date.now() - (st.verificadoEm || 0) > 60_000) {
        st = { ...(await verificarStatusConta(c)), verificadoEm: Date.now() };
        cacheStatus.set(c.id, st);
        if (st.email && st.email !== c.email) {
          try { atualizarConta(c.id, { email: st.email }); c.email = st.email; } catch {}
        }
      }
      let cota = cacheCota.get(c.id) || null;
      if (c.provedor === 'antigravity' && st.conectado && (atualizarCota || !cota || Date.now() - (cota.atualizadoEm || 0) > 5 * 60_000)) {
        cota = await consultarCotaConta(c);
        if (cota && !cota.erro) cacheCota.set(c.id, cota);
      }
      return {
        ...c,
        conectado: !!st.conectado,
        erroStatus: st.erro || null,
        cota: cota || null,
        login: estadoLogin(c.id),
      };
    }));
    const contaAg = cfg.contas.find((c) => c.provedor === 'antigravity') || null;
    return {
      fallbackAutomatico: cfg.fallbackAutomatico,
      contas,
      binarios: {
        claude: { instalado: binCl.ok, versao: binCl.versao },
        antigravity: { instalado: binAg.ok, versao: binAg.versao },
      },
      modelos: {
        claude: { ...MODELOS_CLAUDE },
        antigravity: binAg.ok ? listarModelosAntigravity(contaAg) : { '': 'Padrão da conta' },
      },
      esforcos: {
        claude: { ...ESFORCOS_CLAUDE },
        antigravity: { ...ESFORCOS_ANTIGRAVITY },
      },
    };
  }

  return {
    ler,
    buscar,
    criarConta,
    atualizarConta,
    removerConta,
    reordenar,
    marcarEsgotada,
    limparCooldown,
    filaExecucao,
    iniciarLogin,
    enviarCodigoLogin,
    cancelarLogin,
    estadoLogin,
    listarParaTela,
    verificarStatusConta: async (id) => {
      const c = buscar(id);
      if (!c) throw new Error('Conta não encontrada.');
      const st = { ...(await verificarStatusConta(c)), verificadoEm: Date.now() };
      cacheStatus.set(id, st);
      if (st.email) atualizarConta(id, { email: st.email });
      return st;
    },
    consultarCotaConta: async (id) => {
      const c = buscar(id);
      if (!c) throw new Error('Conta não encontrada.');
      const cota = await consultarCotaConta(c);
      if (cota && !cota.erro) cacheCota.set(id, cota);
      return cota;
    },
  };
}
