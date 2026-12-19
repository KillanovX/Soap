// =====================================================================================
// VolktraEditor (Soap) — CLIENTE ACP DO ANTIGRAVITY (JSON-RPC 2.0 sobre stdin/stdout)
// Implementação em Node puro (zero dependências externas), seguindo o protocolo ACP v1
// usado pelo OpenBot com o CLI oficial do Google Antigravity (`agy acp`).
//
// Recursos:
//   - Isolamento por conta (envDaConta: USERPROFILE/HOME próprios + --include-default-customizations=false)
//   - Seleção de modelo (todos os modelos da conta via `session/set_model` / `session/set_config_option`)
//     e nível de esforço (`thought_level`: low, medium, high, xhigh)
//   - Controle granular de permissões via `session/request_permission`:
//       • modo 'agente': só aprova leitura/escrita dentro do projeto e comandos node/Get-ChildItem/Get-Content/ls/cat
//       • modo 'texto' (Roteiro/YouTube): desabilita tools e nega qualquer pedido de tool call
//   - Cancelamento seguro (`session/cancel` + taskkill da árvore no Windows)
//   - Classificador de erros (cota/429/RESOURCE_EXHAUSTED, login, verificação Google) + cauda de log do CLI
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { envDaConta, pastaPerfilConta, resolverBinarioAntigravity } from './ia-contas.mjs';

const RE_QUOTA = /RESOURCE_EXHAUSTED|quota|rate.?limit|usage.?limit|limit.?reached|\b429\b|overloaded|too many requests|exhausted/i;
const RE_AUTH = /not signed in|not logged in|authentication|unauthenticated|invalid api key|oauth|run 'agy(?:\.exe)? login'|sign in/i;
const RE_VERIFY = /verification required|verify your account/i;
const RE_VERIFY_URL = /https:\/\/accounts\.google\.com\/[^\s"'<>]*auth_success_gemini[^\s"'<>]*/i;
const RE_REGIAO = /region|location is not supported|unsupported country/i;

export function classificarErroAntigravity(texto = '') {
  const t = String(texto || '');
  const mUrl = t.match(RE_VERIFY_URL);
  if (RE_VERIFY.test(t) || mUrl) {
    return { tipo: 'verificacao', recuperavel: false, url: mUrl ? mUrl[0] : null, mensagem: `A conta Google precisa de verificação${mUrl ? `: ${mUrl[0]}` : '.'}` };
  }
  if (RE_QUOTA.test(t)) {
    return { tipo: 'cota', recuperavel: true, url: null, mensagem: 'O limite de uso desta conta Antigravity acabou por agora.' };
  }
  if (RE_AUTH.test(t)) {
    return { tipo: 'auth', recuperavel: true, url: null, mensagem: 'Esta conta Antigravity não está conectada. Reconecte em Contas de IA.' };
  }
  if (RE_REGIAO.test(t)) {
    return { tipo: 'regiao', recuperavel: false, url: null, mensagem: 'Região/conta não suportada pelo Antigravity.' };
  }
  return { tipo: 'outro', recuperavel: false, url: null, mensagem: t.trim().slice(0, 600) || 'O Antigravity parou sem informar o motivo.' };
}

/** lê o final do log mais recente do ACP (útil para descobrir a causa real de erros silenciosos) */
export function lerCaudaLogAcp(conta) {
  try {
    const base = conta?.padraoSistema
      ? path.join(process.env.USERPROFILE || '', '.gemini')
      : path.join(pastaPerfilConta(conta) || '', '.gemini');
    const pastas = [path.join(base, 'antigravity-acp', 'log'), path.join(base, 'antigravity-cli', 'log')];
    let maisNovo = null;
    for (const p of pastas) {
      if (!fs.existsSync(p)) continue;
      for (const f of fs.readdirSync(p)) {
        if (!f.endsWith('.log')) continue;
        const full = path.join(p, f);
        const st = fs.statSync(full);
        if (!maisNovo || st.mtimeMs > maisNovo.mtime) maisNovo = { full, mtime: st.mtimeMs };
      }
    }
    if (!maisNovo) return '';
    const txt = fs.readFileSync(maisNovo.full, 'utf8');
    return txt.slice(-3000);
  } catch {
    return '';
  }
}

/** escolhe a opção de aprovação ou recusa enviada em `session/request_permission` */
function escolherOpcaoPermissao(options = [], permitir = false) {
  if (!Array.isArray(options) || !options.length) return null;
  if (permitir) {
    return options.find((o) => o.kind === 'allow_once')
      || options.find((o) => o.kind === 'allow_always')
      || options.find((o) => /allow/i.test(o.optionId || o.name || ''))
      || options[0];
  }
  return options.find((o) => o.kind === 'reject_once')
    || options.find((o) => o.kind === 'reject_always')
    || options.find((o) => /reject|deny/i.test(o.optionId || o.name || ''))
    || null;
}

/** verifica se um comando shell é permitido no modo agente do VolktraEditor (mesma política do Claude Code) */
export function comandoPermitido(cmd = '') {
  const s = String(cmd || '').trim();
  if (!s) return false;
  // bloqueia encadeamentos perigosos com subcomandos não permitidos fora de aspas simples
  const primeiro = s.replace(/^(&\s*)?["']?/, '');
  const prefixosOk = [
    /^node(?:\.exe)?\s+/i,
    /^Get-ChildItem\b/i,
    /^Get-Content\b/i,
    /^Test-Path\b/i,
    /^ls\b/i,
    /^cat\b/i,
    /^dir\b/i,
    /^type\b/i,
  ];
  if (!prefixosOk.some((re) => re.test(primeiro))) return false;
  // recusa comandos destrutivos comuns mesmo se vierem concatenados
  if (/(^|[;&|]\s*)(rm|del|erase|rmdir|Remove-Item|format|reg|schtasks|curl|wget|Invoke-WebRequest|iwr)\b/i.test(s)) return false;
  return true;
}

function caminhoDentroDaRaiz(alvo, raiz) {
  if (!alvo || !raiz) return false;
  try {
    const absRaiz = path.resolve(raiz).toLowerCase();
    const absAlvo = path.resolve(raiz, String(alvo)).toLowerCase();
    return absAlvo === absRaiz || absAlvo.startsWith(absRaiz + path.sep);
  } catch {
    return false;
  }
}

/** decide se uma chamada de ferramenta do ACP deve ser aprovada automaticamente */
export function avaliarPermissao(params = {}, { modo = 'agente', cwd = '' } = {}) {
  if (modo !== 'agente') return false;
  const tc = params.toolCall || params.tool_call || {};
  const kind = String(tc.kind || '').toLowerCase();
  const title = String(tc.title || '').toLowerCase();
  const raw = tc.rawInput || tc.raw_input || tc.input || {};
  const nomeTool = String(raw.toolName || raw.name || title || '').toLowerCase();

  // comandos de terminal
  if (kind === 'execute' || raw.CommandLine || raw.command || /run_command|shell|terminal/.test(nomeTool)) {
    const cmd = raw.CommandLine || raw.command || tc.title || '';
    return comandoPermitido(cmd);
  }

  // leitura/busca dentro do workspace
  if (kind === 'read' || kind === 'search' || kind === 'fetch' || /view_file|read_file|list_dir|find_by_name|grep_search/.test(nomeTool)) {
    const arq = raw.AbsolutePath || raw.Path || raw.file_path || raw.SearchPath || raw.DirectoryPath || raw.SearchDirectory;
    if (!arq) return true;
    return caminhoDentroDaRaiz(arq, cwd);
  }

  // escrita/edição somente dentro do workspace
  if (kind === 'edit' || kind === 'write' || /write_to_file|write_file|replace_file_content|multi_replace_file_content|edit_file|sed_file/.test(nomeTool)) {
    const arq = raw.TargetFile || raw.Path || raw.file_path;
    if (!arq) return false;
    return caminhoDentroDaRaiz(arq, cwd);
  }

  // por segurança, nega o resto (browser, mcp externo, delete arbitrário, etc.)
  return false;
}

/** extrai nome e argumentos legíveis de uma tool_call do ACP para exibir na interface */
function extrairInfoTool(update = {}) {
  const raw = update.rawInput || update.raw_input || update.input || {};
  const nome = String(update.name || raw.toolName || update.kind || update.title || 'ferramenta');
  const command = raw.CommandLine || raw.command || '';
  const file_path = raw.TargetFile || raw.AbsolutePath || raw.Path || raw.file_path || '';
  const description = raw.toolSummary || update.title || '';
  return { nome, input: { command, file_path, description } };
}

/** encontra o modelId adequado quando o usuário escolhe modelo + esforço separados */
function resolverModelId(modelo, esforco, availableModels = []) {
  const lista = Array.isArray(availableModels) ? availableModels : [];
  if (!modelo) return null;
  if (lista.some((m) => m.modelId === modelo)) {
    if (!esforco) return modelo;
    // se já existe sufixo de esforço (-low/-medium/-high/-xhigh), tenta trocar para o esforço escolhido
    const base = modelo.replace(/-(low|medium|high|xhigh)$/i, '');
    const candidato = `${base}-${esforco}`;
    if (lista.some((m) => m.modelId === candidato)) return candidato;
    return modelo;
  }
  if (esforco && lista.some((m) => m.modelId === `${modelo}-${esforco}`)) return `${modelo}-${esforco}`;
  const porPrefixo = lista.find((m) => m.modelId.startsWith(modelo));
  return porPrefixo ? porPrefixo.modelId : modelo;
}

function matarArvore(proc) {
  if (!proc) return;
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true });
    else proc.kill('SIGTERM');
  } catch {}
}

/**
 * Executa um prompt via `agy acp`.
 *
 * Opções:
 *   conta        objeto da conta em ia-contas.mjs
 *   cwd          pasta de trabalho (raiz do projeto no modo agente; tmpdir no modo texto)
 *   modo         'agente' | 'texto'
 *   modelo       modelId do Antigravity ('' = padrão da conta)
 *   esforco      '' | 'low' | 'medium' | 'high' | 'xhigh'
 *   timeoutMs    tempo máximo da execução
 *   aoEvento     callback({ tipo: 'init'|'pensando'|'texto'|'acao'|'etapa', ... })
 *   aoCancelar   callback(fnMatar) para cancelamento imediato
 *   binario      caminho opcional (usado em testes com mock ACP)
 *
 * Retorna Promise<{ texto, modelId, usage, errosPermissao }>
 */
export function executarAntigravityAcp(prompt, {
  conta,
  cwd,
  modo = 'texto',
  modelo = '',
  esforco = '',
  timeoutMs = 10 * 60_000,
  aoEvento = () => {},
  aoCancelar,
  binario = null,
} = {}) {
  return new Promise((resolver, rejeitar) => {
    const bin = binario ? { ok: true, caminho: binario } : resolverBinarioAntigravity();
    if (!bin.ok) {
      const err = new Error('Não encontrei o CLI do Antigravity (agy) neste computador.');
      err.classificacao = { tipo: 'binario', recuperavel: true };
      return rejeitar(err);
    }

    const args = ['acp', '--include-default-customizations=false'];
    const isScriptMock = /\.(mjs|js|cjs)$/i.test(bin.caminho);
    const exe = isScriptMock ? process.execPath : bin.caminho;
    const spawnArgs = isScriptMock ? [bin.caminho, ...args] : args;

    const proc = spawn(exe, spawnArgs, {
      cwd: cwd || process.cwd(),
      env: envDaConta(conta),
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let proximoId = 1;
    const pendentes = new Map();
    let resto = '', stderr = '', finalizado = false, cancelado = false;
    let textoTotal = '', pensandoAvisado = false, escrevendoAvisado = false;
    let sessionId = null, modelUsado = null, lastUsage = null;
    const toolsVistas = new Set();
    const negados = [];

    const encerrar = (fn, arg) => {
      if (finalizado) return;
      finalizado = true;
      clearTimeout(limite);
      for (const p of pendentes.values()) { try { p.reject(new Error('Conexão ACP encerrada.')); } catch {} }
      pendentes.clear();
      try { proc.stdin.end(); } catch {}
      matarArvore(proc);
      fn(arg);
    };

    const enviarMsg = (obj) => {
      if (finalizado || !proc.stdin.writable) return;
      try { proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...obj }) + '\n'); } catch {}
    };

    const requisitar = (method, params = {}) => new Promise((ok, falha) => {
      if (finalizado) return falha(new Error('Sessão ACP já encerrada.'));
      const id = proximoId++;
      pendentes.set(id, { resolve: ok, reject: falha });
      enviarMsg({ id, method, params });
    });

    const matar = () => {
      if (finalizado) return;
      cancelado = true;
      if (sessionId) enviarMsg({ method: 'session/cancel', params: { sessionId } });
      const err = new Error(modo === 'agente' ? 'Edição cancelada.' : 'Pedido cancelado.');
      err.cancelado = true;
      err.classificacao = { tipo: 'cancelado', recuperavel: false };
      setTimeout(() => encerrar(rejeitar, err), 80);
    };
    aoCancelar?.(matar);

    const limite = setTimeout(() => {
      const err = new Error('O Antigravity demorou demais para responder. Tente de novo.');
      err.classificacao = { tipo: 'timeout', recuperavel: true };
      encerrar(rejeitar, err);
    }, timeoutMs);

    const tratarMensagem = (msg) => {
      // resposta de requisição enviada por nós
      if (msg.id !== undefined && msg.id !== null && !msg.method) {
        const p = pendentes.get(msg.id);
        if (!p) return;
        pendentes.delete(msg.id);
        if (msg.error) {
          const e = new Error(msg.error.message || JSON.stringify(msg.error));
          e.rpcError = msg.error;
          p.reject(e);
        } else {
          p.resolve(msg.result);
        }
        return;
      }

      // requisição do agente para o cliente (ex.: permissão de tool)
      if (msg.method === 'session/request_permission' && msg.id !== undefined) {
        const permitir = avaliarPermissao(msg.params, { modo, cwd });
        const opcoes = msg.params?.options || [];
        const escolhida = escolherOpcaoPermissao(opcoes, permitir);
        if (!permitir) {
          const title = msg.params?.toolCall?.title || msg.params?.tool_call?.title || 'ferramenta';
          negados.push(String(title).slice(0, 120));
        }
        if (escolhida) {
          enviarMsg({ id: msg.id, result: { outcome: { outcome: 'selected', optionId: escolhida.optionId } } });
        } else {
          enviarMsg({ id: msg.id, result: { outcome: { outcome: 'cancelled' } } });
        }
        return;
      }

      // notificações de streaming
      if (msg.method === 'session/update') {
        const u = msg.params?.update || {};
        const tipo = u.sessionUpdate || u.session_update || '';

        if (tipo === 'agent_thought_chunk') {
          if (!pensandoAvisado) {
            pensandoAvisado = true;
            aoEvento({ tipo: 'pensando' });
          }
          return;
        }

        if (tipo === 'agent_message_chunk') {
          const content = u.content;
          const delta = typeof content === 'string' ? content : (content?.type === 'text' ? content.text : '');
          if (delta) {
            if (!escrevendoAvisado) {
              escrevendoAvisado = true;
              aoEvento({ tipo: 'escrevendo' });
            }
            textoTotal += delta;
            aoEvento({ tipo: 'texto', delta });
          }
          return;
        }

        if (tipo === 'tool_call') {
          const tcId = u.toolCallId || u.tool_call_id || `${u.title}-${toolsVistas.size}`;
          if (!toolsVistas.has(tcId)) {
            toolsVistas.add(tcId);
            const info = extrairInfoTool(u);
            aoEvento({ tipo: 'acao', nome: info.nome, input: info.input });
          }
          return;
        }

        if (tipo === 'usage_update') {
          lastUsage = { used: u.used ?? null, size: u.size ?? null };
        }
      }
    };

    proc.stdout.on('data', (buf) => {
      resto += buf.toString('utf8');
      const linhas = resto.split(/\r?\n/);
      resto = linhas.pop();
      for (const l of linhas) {
        if (!l.trim()) continue;
        let msg; try { msg = JSON.parse(l); } catch { continue; }
        tratarMensagem(msg);
      }
    });

    proc.stderr.on('data', (buf) => {
      stderr += buf.toString('utf8');
      if (stderr.length > 20_000) stderr = stderr.slice(-20_000);
    });

    proc.on('error', (err) => {
      if (finalizado) return;
      err.classificacao = classificarErroAntigravity(err.message);
      encerrar(rejeitar, err);
    });

    proc.on('close', (code) => {
      if (finalizado) return;
      if (cancelado) return;
      const cauda = lerCaudaLogAcp(conta);
      const cls = classificarErroAntigravity(`${stderr}\n${textoTotal}\n${cauda}`);
      const err = new Error(cls.mensagem || `Antigravity encerrou inesperadamente (código ${code}).`);
      err.classificacao = cls;
      encerrar(rejeitar, err);
    });

    // Sequência ACP: initialize -> session/new -> (modelo/esforço/modo) -> session/prompt
    (async () => {
      try {
        aoEvento({ tipo: 'etapa', txt: `Iniciando Antigravity (${conta?.nome || 'conta'})...` });
        await requisitar('initialize', {
          protocolVersion: 1,
          clientCapabilities: {},
          clientInfo: { name: 'volktra-editor-soap', version: '1.1.1' },
        });

        const disabledTools = modo === 'texto'
          ? ['run_command', 'write_file', 'write_to_file', 'edit_file', 'replace_file_content', 'multi_replace_file_content', 'sed_file', 'read_file', 'view_file', 'list_dir', 'find_by_name', 'grep_search', 'schedule', 'run_workflow', 'invoke_subagent', 'define_subagent', 'browser_subagent', 'open_browser_url', 'search_web', 'read_url_content', 'generate_image', 'call_mcp_tool']
          : ['schedule', 'run_workflow'];

        const nova = await requisitar('session/new', {
          cwd: cwd || process.cwd(),
          mcpServers: [],
          _meta: {
            antigravity: {
              disabledTools,
              ...(modo === 'texto' ? { systemPrompt: { append: 'Responda apenas com o texto solicitado, sem usar ferramentas.' } } : {}),
            },
          },
        });

        sessionId = nova?.sessionId;
        if (!sessionId) throw new Error('O Antigravity não retornou um identificador de sessão.');

        const availableModels = nova?.models?.availableModels || [];
        modelUsado = nova?.models?.currentModelId || null;

        // seleciona modelo + esforço se solicitados
        const alvoModelId = resolverModelId(modelo, esforco, availableModels);
        if (alvoModelId && alvoModelId !== modelUsado) {
          try {
            await requisitar('session/set_model', { sessionId, modelId: alvoModelId });
            modelUsado = alvoModelId;
          } catch {
            // fallback para config option se o servidor preferir model/thought_level separados
            const baseModelo = alvoModelId.replace(/-(low|medium|high|xhigh)$/i, '');
            try { await requisitar('session/set_config_option', { sessionId, configId: 'model', value: baseModelo }); modelUsado = baseModelo; } catch {}
          }
        }
        if (esforco && Array.isArray(nova?.configOptions) && nova.configOptions.some((o) => o.id === 'thought_level')) {
          try { await requisitar('session/set_config_option', { sessionId, configId: 'thought_level', value: esforco }); } catch {}
        }

        // no modo agente, accept-edits reduz prompts redundantes mantendo o handler de permissão ativo
        if (modo === 'agente' && Array.isArray(nova?.modes?.availableModes) && nova.modes.availableModes.some((m) => m.id === 'accept-edits')) {
          try { await requisitar('session/set_mode', { sessionId, modeId: 'accept-edits' }); } catch {}
        }

        aoEvento({ tipo: 'init', model: modelUsado || modelo || 'antigravity' });

        const resp = await requisitar('session/prompt', {
          sessionId,
          prompt: [{ type: 'text', text: String(prompt || '') }],
        });

        const textoFinal = textoTotal.trim();
        const stopReason = resp?.stopReason || resp?.stop_reason || 'end_turn';
        const turnUsage = resp?._meta?.antigravity?.turnUsage || resp?.usage || lastUsage || null;

        if (!textoFinal && stopReason !== 'end_turn') {
          const cauda = lerCaudaLogAcp(conta);
          const cls = classificarErroAntigravity(`${stderr}\n${cauda}`);
          const err = new Error(cls.mensagem || `Antigravity finalizou sem resposta (${stopReason}).`);
          err.classificacao = cls;
          return encerrar(rejeitar, err);
        }

        encerrar(resolver, {
          texto: textoFinal,
          modelId: modelUsado,
          stopReason,
          usage: turnUsage,
          negados,
        });
      } catch (e) {
        if (finalizado || cancelado) return;
        const cauda = lerCaudaLogAcp(conta);
        const cls = classificarErroAntigravity(`${e.message || ''}\n${stderr}\n${cauda}`);
        const err = new Error(cls.mensagem || e.message || 'Erro ao comunicar com o Antigravity.');
        err.classificacao = cls;
        err.original = e;
        encerrar(rejeitar, err);
      }
    })();
  });
}
