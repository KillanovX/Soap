// =====================================================================================
// VolktraEditor (Soap) — ORQUESTRADOR DE IA (Claude Code + Antigravity ACP) COM FALLBACK
// Recebe a fila de contas do gerenciador (ia-contas.mjs) e executa o pedido em:
//   - Claude Code (`claude -p`, stream-json, com CLAUDE_CONFIG_DIR isolado quando conta extra)
//   - Antigravity (`agy acp`, JSON-RPC 2.0, com USERPROFILE/HOME isolados)
//
// Quando uma conta atinge limite/cota (429, RESOURCE_EXHAUSTED, usage limit, rate limit...)
// ou está desconectada, marca o cooldown dela e continua automaticamente na próxima conta
// ativa da lista:
//   - modo 'texto': reenvia o prompt limpo e avisa a troca via evento.
//   - modo 'agente': mantém tudo o que já foi gravado no disco e envia um prompt de retomada
//                    com o resumo das etapas já realizadas.
// =====================================================================================
import { spawn, spawnSync } from 'node:child_process';
import {
  envDaConta,
  esforcosDoProvedor,
  MODELOS_CLAUDE,
  modelosDoProvedor,
  resolverBinarioClaude,
} from './ia-contas.mjs';
import { executarAntigravityAcp } from './antigravity-acp.mjs';

export const FERRAMENTAS_CLAUDE = [
  'Read', 'Write', 'Edit', 'Glob', 'Grep', 'Skill',
  'PowerShell(node:*)', 'PowerShell(Get-ChildItem:*)', 'PowerShell(Get-Content:*)',
  'Bash(node:*)', 'Bash(ls:*)', 'Bash(cat:*)',
];

const RE_CLAUDE_QUOTA = /usage limit|rate limit|limit reached|quota|overloaded|\b429\b|too many requests|out of extra usage/i;
const RE_CLAUDE_AUTH = /not logged in|\/login|authentication|invalid api key|oauth|please run claude/i;

export function classificarErroClaude(texto = '') {
  const t = String(texto || '');
  if (RE_CLAUDE_QUOTA.test(t)) {
    return { tipo: 'cota', recuperavel: true, mensagem: 'O limite de uso desta conta Claude acabou por agora (ou o serviço está ocupado).' };
  }
  if (RE_CLAUDE_AUTH.test(t)) {
    return { tipo: 'auth', recuperavel: true, mensagem: 'Esta conta Claude Code não está conectada. Abra o terminal e faça login nela.' };
  }
  if (/ENOENT|not recognized|não é reconhecido/i.test(t)) {
    return { tipo: 'binario', recuperavel: true, mensagem: 'Não encontrei o Claude Code neste computador.' };
  }
  return { tipo: 'outro', recuperavel: false, mensagem: t.trim().slice(0, 600) || 'O Claude parou sem explicar o motivo.' };
}

let cacheEsforcoClaude = null;
export function claudeSuportaEsforco(forcar = false) {
  if (!forcar && cacheEsforcoClaude && (cacheEsforcoClaude.ok || Date.now() - cacheEsforcoClaude.em < 60_000)) return cacheEsforcoClaude.ok;
  const bin = resolverBinarioClaude();
  if (!bin.ok) return false;
  const r = spawnSync(bin.caminho, ['--help'], {
    shell: !bin.caminho.includes('/') && !bin.caminho.includes('\\') && process.platform === 'win32',
    encoding: 'utf8',
    windowsHide: true,
    timeout: 8000,
  });
  cacheEsforcoClaude = { em: Date.now(), ok: /--effort\b/.test(r.stdout || '') };
  return cacheEsforcoClaude.ok;
}

/** resolve qual modelo e esforço enviar para uma conta específica */
export function resolverModeloEsforcoParaConta(conta, { modelo = '', esforco = '', ehFallback = false } = {}) {
  const prov = conta?.provedor || 'claude';
  const modelosValidos = modelosDoProvedor(prov, conta);
  const esforcosValidos = esforcosDoProvedor(prov);

  // no fallback, prioriza o modelo/esforço padrão da nova conta se o pedido era de outro provedor
  const mCand = ehFallback ? (conta?.modelo || modelo || '') : (modelo || conta?.modelo || '');
  const eCand = ehFallback ? (conta?.esforco || esforco || '') : (esforco || conta?.esforco || '');

  const m = mCand && Object.hasOwn(modelosValidos, mCand) ? mCand : (conta?.modelo && Object.hasOwn(modelosValidos, conta.modelo) ? conta.modelo : '');
  const e = eCand && Object.hasOwn(esforcosValidos, eCand) ? eCand : (conta?.esforco && Object.hasOwn(esforcosValidos, conta.esforco) ? conta.esforco : '');
  return { modelo: m, esforco: e };
}

function matarArvore(proc) {
  if (!proc) return;
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true });
    else proc.kill('SIGTERM');
  } catch {}
}

/** executa Claude Code via `claude -p --output-format stream-json` */
export function executarClaudeCli(prompt, {
  conta,
  cwd,
  modo = 'texto',
  modelo = '',
  esforco = '',
  timeoutMs = 5 * 60_000,
  aoEvento = () => {},
  aoCancelar,
} = {}) {
  return new Promise((ok, falha) => {
    const bin = resolverBinarioClaude();
    if (!bin.ok) {
      const err = new Error('Não encontrei o Claude Code neste computador.');
      err.classificacao = { tipo: 'binario', recuperavel: true };
      return falha(err);
    }

    const argsModelo = [
      ...(modelo && Object.hasOwn(MODELOS_CLAUDE, modelo) ? ['--model', modelo] : []),
      ...(esforco && claudeSuportaEsforco() ? ['--effort', esforco] : []),
    ];

    const args = modo === 'agente'
      ? ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits',
          ...argsModelo,
          '--allowedTools', ...FERRAMENTAS_CLAUDE.map((f) => `"${f}"`)]
      : ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
          '--tools', '""', '--no-session-persistence', ...argsModelo];

    const ehCaminho = bin.caminho.includes('/') || bin.caminho.includes('\\');
    const proc = spawn(bin.caminho, args, {
      cwd: cwd || process.cwd(),
      shell: !ehCaminho && process.platform === 'win32',
      windowsHide: true,
      env: envDaConta(conta),
    });

    aoEvento({ tipo: 'etapa', txt: `Chamando ${conta?.nome || 'Claude Code'}...` });

    let resto = '', escrito = '', ultimoTexto = '', final = '', stderr = '';
    let acabou = false, cancelado = false, pensando = false, escrevendo = false, falhou = false;
    let custo = null, turnos = null, negados = [], modelUsado = modelo || null;

    const matar = () => {
      if (acabou) return;
      cancelado = true;
      matarArvore(proc);
    };
    aoCancelar?.(matar);

    const limite = timeoutMs > 0 ? setTimeout(() => {
      if (acabou) return;
      matarArvore(proc);
      const err = new Error('O Claude demorou demais para responder. Tente de novo.');
      err.classificacao = { tipo: 'timeout', recuperavel: true };
      acabou = true;
      falha(err);
    }, timeoutMs) : null;

    proc.stdout.on('data', (b) => {
      resto += b.toString('utf8');
      const linhas = resto.split('\n'); resto = linhas.pop();
      for (const l of linhas) {
        let j; try { j = JSON.parse(l); } catch { continue; }
        if (j.type === 'system' && j.subtype === 'init') {
          modelUsado = j.model || modelUsado;
          aoEvento({ tipo: 'init', model: j.model || '' });
        }
        if (j.type === 'stream_event') {
          const ev = j.event || {};
          if (ev.type === 'content_block_start' && ev.content_block?.type === 'thinking' && !pensando) {
            pensando = true;
            aoEvento({ tipo: 'pensando' });
          }
          if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') {
            if (!escrevendo) { escrevendo = true; aoEvento({ tipo: 'escrevendo' }); }
            escrito += ev.delta.text;
            aoEvento({ tipo: 'texto', delta: ev.delta.text });
          }
        }
        if (j.type === 'assistant') {
          for (const c of j.message?.content || []) {
            if (c.type === 'text' && c.text?.trim()) {
              ultimoTexto = c.text.trim();
              if (modo === 'agente') aoEvento({ tipo: 'texto-bloco', texto: ultimoTexto });
              else if (!escrevendo) { escrevendo = true; escrito += c.text; aoEvento({ tipo: 'texto', delta: c.text }); }
            }
            if (c.type === 'tool_use') {
              aoEvento({ tipo: 'acao', nome: c.name, input: c.input || {} });
            }
          }
        }
        if (j.type === 'result') {
          final = j.result || '';
          falhou = !!j.is_error || (modo === 'agente' && j.subtype !== 'success');
          custo = j.total_cost_usd ?? null;
          turnos = j.num_turns ?? null;
          if (j.permission_denials?.length) {
            negados = j.permission_denials.map((d) => d.tool_name + (d.tool_input?.command ? `: ${d.tool_input.command}` : '')).slice(0, 10);
          }
        }
      }
    });
    proc.stderr.on('data', (b) => { stderr += b.toString('utf8'); if (stderr.length > 20_000) stderr = stderr.slice(-20_000); });
    proc.on('error', (e) => {
      if (acabou) return;
      acabou = true;
      if (limite) clearTimeout(limite);
      e.classificacao = classificarErroClaude(e.message);
      falha(e);
    });
    proc.on('close', (codigo) => {
      if (acabou) return;
      acabou = true;
      if (limite) clearTimeout(limite);
      if (cancelado) {
        const err = new Error(modo === 'agente' ? 'Edição cancelada.' : 'Pedido cancelado.');
        err.cancelado = true;
        err.classificacao = { tipo: 'cancelado', recuperavel: false };
        return falha(err);
      }
      const texto = (final || ultimoTexto || escrito).trim();
      if (codigo === 0 && !falhou && (texto || modo === 'agente')) {
        return ok({ texto, modelId: modelUsado, custo, turnos, negados });
      }
      const cls = classificarErroClaude(`${final}\n${stderr}\n${texto}`);
      const err = new Error(cls.mensagem);
      err.classificacao = cls;
      err.textoParcial = texto;
      falha(err);
    });

    proc.stdin.end(String(prompt || ''));
  });
}

function montarPromptRetomada(promptOriginal, contaAnterior, erroMsg, etapasFeitas = []) {
  const resumoEtapas = etapasFeitas.slice(-20).map((s) => `- ${s}`).join('\n');
  return [
    `RETOMADA AUTOMÁTICA: a conta anterior (${contaAnterior?.nome || 'IA anterior'}) parou por: ${erroMsg}`,
    'Você assumiu a tarefa no meio. NÃO recomece do zero o que já estiver pronto no disco.',
    'Primeiro confira os arquivos já criados/modificados na pasta do projeto (edicao.json, palavras.json, trabalho\\, cortes\\, carrossel\\, etc.) e continue exatamente de onde parou até concluir tudo.',
    ...(resumoEtapas ? ['', 'Últimas ações já realizadas antes da troca:', resumoEtapas] : []),
    '',
    '--- PEDIDO ORIGINAL ---',
    promptOriginal,
  ].join('\n');
}

/**
 * Executa um prompt usando a fila de contas e fallback automático.
 *
 * `gerenciador`: instância de criarGerenciadorContas()
 * `prompt`: texto ou função `(conta) => string` (permite adaptar instruções por provedor)
 */
export async function executarComFallback(gerenciador, prompt, {
  cwd,
  modo = 'texto',
  contaId = '',
  modelo = '',
  esforco = '',
  timeoutMs,
  aoEvento = () => {},
  aoCancelar,
  runners = null,
} = {}) {
  const fila = gerenciador.filaExecucao(contaId);
  if (!fila.length) throw new Error('Nenhuma conta de IA configurada. Abra "Contas de IA" no menu lateral.');

  let cancelado = false;
  let matarAtual = null;
  const etapasFeitas = [];
  let ultimoErro = null;
  const tentativas = [];

  aoCancelar?.(() => {
    cancelado = true;
    matarAtual?.();
  });

  const runnerClaude = runners?.claude || executarClaudeCli;
  const runnerAntigravity = runners?.antigravity || executarAntigravityAcp;

  for (let i = 0; i < fila.length; i++) {
    if (cancelado) {
      const err = new Error(modo === 'agente' ? 'Edição cancelada.' : 'Pedido cancelado.');
      err.cancelado = true;
      throw err;
    }

    const conta = fila[i];
    const ehFallback = i > 0;
    const { modelo: modFinal, esforco: esfFinal } = resolverModeloEsforcoParaConta(conta, { modelo, esforco, ehFallback });
    const basePrompt = typeof prompt === 'function' ? prompt(conta) : String(prompt || '');
    const promptEnvio = ehFallback && modo === 'agente'
      ? montarPromptRetomada(basePrompt, fila[i - 1], ultimoErro?.message || 'limite atingido', etapasFeitas)
      : basePrompt;

    if (ehFallback) {
      aoEvento({
        tipo: 'troca-conta',
        de: fila[i - 1],
        para: conta,
        motivo: ultimoErro?.message || 'limite atingido',
      });
    }

    try {
      const run = conta.provedor === 'antigravity' ? runnerAntigravity : runnerClaude;
      const res = await run(promptEnvio, {
        conta,
        cwd,
        modo,
        modelo: modFinal,
        esforco: esfFinal,
        timeoutMs: timeoutMs ?? (modo === 'agente' ? 20 * 60_000 : 5 * 60_000),
        aoCancelar: (fn) => { matarAtual = fn; if (cancelado) fn(); },
        aoEvento: (ev) => {
          if (ev.tipo === 'acao') {
            const desc = ev.input?.description || ev.input?.file_path || ev.input?.command || ev.nome || '';
            if (desc) etapasFeitas.push(String(desc).slice(0, 140));
          }
          aoEvento({ ...ev, conta });
        },
      });
      matarAtual = null;
      // sucesso limpa eventual cooldown anterior desta conta
      if (conta.esgotadaAte) gerenciador.limparCooldown(conta.id);
      return {
        ...res,
        conta,
        provedor: conta.provedor,
        modeloUsado: res.modelId || modFinal || '',
        tentativas: [...tentativas, { contaId: conta.id, nome: conta.nome, provedor: conta.provedor, ok: true }],
      };
    } catch (e) {
      matarAtual = null;
      if (cancelado || e.cancelado) {
        const err = new Error(modo === 'agente' ? 'Edição cancelada.' : 'Pedido cancelado.');
        err.cancelado = true;
        throw err;
      }
      ultimoErro = e;
      const cls = e.classificacao || { tipo: 'outro', recuperavel: false };
      tentativas.push({ contaId: conta.id, nome: conta.nome, provedor: conta.provedor, ok: false, tipo: cls.tipo, erro: e.message });

      if (cls.tipo === 'cota') {
        gerenciador.marcarEsgotada(conta.id, e.message, 5 * 60_000);
      } else if (cls.tipo === 'auth') {
        gerenciador.marcarEsgotada(conta.id, e.message, 2 * 60_000);
      }

      const temProxima = i < fila.length - 1;
      if (cls.recuperavel && temProxima) continue;

      e.tentativas = tentativas;
      throw e;
    }
  }

  const err = ultimoErro || new Error('Todas as contas da fila falharam.');
  err.tentativas = tentativas;
  throw err;
}
