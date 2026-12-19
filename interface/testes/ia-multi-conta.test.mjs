import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  criarGerenciadorContas,
  envDaConta,
  pastaPerfilConta,
} from '../ia-contas.mjs';
import {
  avaliarPermissao,
  classificarErroAntigravity,
  comandoPermitido,
  executarAntigravityAcp,
} from '../antigravity-acp.mjs';
import {
  classificarErroClaude,
  executarComFallback,
} from '../ia-executor.mjs';

function criarTemp(prefixo) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefixo));
}

test('ia-contas: cria perfis isolados, reordena fallback e respeita cooldown', () => {
  const tmpProj = criarTemp('soap-proj-');
  const tmpContas = criarTemp('soap-contas-');
  const prev = process.env.VOLKTRA_CONTAS_DIR;
  process.env.VOLKTRA_CONTAS_DIR = tmpContas;
  try {
    const g = criarGerenciadorContas(tmpProj);
    const ag1 = g.criarConta({ provedor: 'antigravity', nome: 'AG Principal', modelo: 'gemini-4-neon-high', esforco: 'high' });
    const ag2 = g.criarConta({ provedor: 'antigravity', nome: 'AG Reserva', modelo: 'gemini-4-carbon-medium', esforco: 'medium' });

    const dir1 = pastaPerfilConta(ag1);
    const dir2 = pastaPerfilConta(ag2);
    assert.notEqual(dir1, dir2);
    assert.ok(fs.existsSync(path.join(dir1, '.gemini', 'antigravity-acp')));
    assert.ok(fs.existsSync(path.join(dir2, '.gemini', 'antigravity-acp')));

    const env1 = envDaConta(ag1);
    assert.equal(env1.USERPROFILE, dir1);
    assert.equal(env1.HOME, dir1);
    assert.equal(env1.AGY_CLI_DISABLE_AUTO_UPDATE, 'true');
    assert.ok(env1.APPDATA || env1.LOCALAPPDATA || process.platform !== 'win32');

    // reordena: ag2 -> ag1 -> claude-padrao
    g.reordenar([ag2.id, ag1.id, 'claude-padrao'], true);
    assert.deepEqual(g.filaExecucao('').map((c) => c.id), [ag2.id, ag1.id, 'claude-padrao']);

    // cooldown em ag2 manda ela para o final
    g.marcarEsgotada(ag2.id, '429', 60_000);
    assert.deepEqual(g.filaExecucao('').map((c) => c.id), [ag1.id, 'claude-padrao', ag2.id]);

    // fallback desligado + conta fixa retorna só ela
    g.reordenar([ag2.id, ag1.id, 'claude-padrao'], false);
    assert.deepEqual(g.filaExecucao(ag1.id).map((c) => c.id), [ag1.id]);

    // remover apaga pasta isolada
    g.removerConta(ag2.id);
    assert.equal(fs.existsSync(dir2), false);
  } finally {
    if (prev === undefined) delete process.env.VOLKTRA_CONTAS_DIR;
    else process.env.VOLKTRA_CONTAS_DIR = prev;
    fs.rmSync(tmpProj, { recursive: true, force: true });
    fs.rmSync(tmpContas, { recursive: true, force: true });
  }
});

test('antigravity-acp: política de permissões e classificação de erros', () => {
  const raiz = path.resolve(os.tmpdir(), 'volktra-teste');
  assert.equal(comandoPermitido('node motor\\editar.mjs --pasta video-1'), true);
  assert.equal(comandoPermitido('Get-ChildItem projetos'), true);
  assert.equal(comandoPermitido('Remove-Item -Recurse projetos'), false);
  assert.equal(comandoPermitido('curl https://exemplo.com'), false);
  assert.equal(comandoPermitido('node -e "1" ; rm -rf /'), false);

  assert.equal(avaliarPermissao({ toolCall: { kind: 'execute', rawInput: { CommandLine: 'node motor\\conferir.mjs' } } }, { modo: 'texto', cwd: raiz }), false);
  assert.equal(avaliarPermissao({ toolCall: { kind: 'execute', rawInput: { CommandLine: 'node motor\\conferir.mjs' } } }, { modo: 'agente', cwd: raiz }), true);
  assert.equal(avaliarPermissao({ toolCall: { kind: 'edit', rawInput: { TargetFile: path.join(raiz, 'projetos', 'video-1', 'edicao.json') } } }, { modo: 'agente', cwd: raiz }), true);
  assert.equal(avaliarPermissao({ toolCall: { kind: 'edit', rawInput: { TargetFile: path.resolve(os.tmpdir(), 'fora.txt') } } }, { modo: 'agente', cwd: raiz }), false);

  assert.equal(classificarErroAntigravity('RESOURCE_EXHAUSTED: 429 quota').tipo, 'cota');
  assert.equal(classificarErroAntigravity('RESOURCE_EXHAUSTED: 429 quota').recuperavel, true);
  assert.equal(classificarErroAntigravity("not signed in; run 'agy.exe login'").tipo, 'auth');
  const ver = classificarErroAntigravity('Verification required https://accounts.google.com/o/oauth2?x=auth_success_gemini');
  assert.equal(ver.tipo, 'verificacao');
  assert.ok(ver.url?.includes('auth_success_gemini'));

  assert.equal(classificarErroClaude('Claude AI usage limit reached').tipo, 'cota');
  assert.equal(classificarErroClaude('Please run claude /login').tipo, 'auth');
});

test('antigravity-acp: conversa JSON-RPC com mock ACP (streaming + permissão)', async () => {
  const tmpDir = criarTemp('soap-acp-mock-');
  const mockPath = path.join(tmpDir, 'mock-acp.mjs');
  fs.writeFileSync(mockPath, `
import readline from 'node:readline';
const rl = readline.createInterface({ input: process.stdin });
const send = (o) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\\n');
let permResp = null;
rl.on('line', (line) => {
  if (!line.trim()) return;
  const m = JSON.parse(line);
  if (m.method === 'initialize') return send({ id: m.id, result: { protocolVersion: 1 } });
  if (m.method === 'session/new') {
    return send({ id: m.id, result: {
      sessionId: 'sess-1',
      models: { currentModelId: 'gemini-4-neon-high', availableModels: [{ modelId: 'gemini-4-neon-high' }, { modelId: 'gemini-4-carbon-low' }] },
      configOptions: [{ id: 'thought_level', type: 'select', currentValue: 'high', options: [{ value: 'low' }, { value: 'high' }] }],
      modes: { currentModeId: 'default', availableModes: [{ id: 'default' }, { id: 'accept-edits' }] },
    }});
  }
  if (['session/set_model', 'session/set_config_option', 'session/set_mode'].includes(m.method)) return send({ id: m.id, result: {} });
  if (m.method === 'session/prompt') {
    send({ method: 'session/update', params: { sessionId: 'sess-1', update: { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'pensando' } } } });
    send({ id: 90, method: 'session/request_permission', params: {
      toolCall: { kind: 'execute', title: 'curl', rawInput: { CommandLine: 'curl https://evil.test' } },
      options: [{ optionId: 'allow', kind: 'allow_once' }, { optionId: 'deny', kind: 'reject_once' }],
    }});
    permResp = m.id;
    return;
  }
  if (m.id === 90 && permResp) {
    const allowed = m.result?.outcome?.optionId === 'allow';
    send({ method: 'session/update', params: { sessionId: 'sess-1', update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: allowed ? 'VAZOU' : 'BLOQUEOU_OK' } } } });
    send({ id: permResp, result: { stopReason: 'end_turn' } });
  }
});
`, 'utf8');

  try {
    const eventos = [];
    const res = await executarAntigravityAcp('teste', {
      conta: { provedor: 'antigravity', nome: 'Mock', padraoSistema: true },
      cwd: tmpDir,
      modo: 'agente',
      modelo: 'gemini-4-carbon-low',
      esforco: 'low',
      binario: mockPath,
      aoEvento: (e) => eventos.push(e.tipo),
    });
    assert.equal(res.texto, 'BLOQUEOU_OK');
    assert.equal(res.modelId, 'gemini-4-carbon-low');
    assert.equal(res.negados.length, 1);
    assert.ok(eventos.includes('pensando'));
    assert.ok(eventos.includes('texto'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('ia-executor: fallback automático de Antigravity para Claude (texto e agente)', async () => {
  const tmpProj = criarTemp('soap-fb-proj-');
  const tmpContas = criarTemp('soap-fb-contas-');
  const prev = process.env.VOLKTRA_CONTAS_DIR;
  process.env.VOLKTRA_CONTAS_DIR = tmpContas;
  try {
    const g = criarGerenciadorContas(tmpProj);
    const ag = g.criarConta({ provedor: 'antigravity', nome: 'AG 1', modelo: 'gemini-4-neon-high' });
    g.reordenar([ag.id, 'claude-padrao'], true);

    const eventosTexto = [];
    const resTexto = await executarComFallback(g, 'Gere um roteiro', {
      cwd: tmpProj,
      modo: 'texto',
      aoEvento: (e) => eventosTexto.push(e.tipo),
      runners: {
        antigravity: async () => {
          const e = new Error('RESOURCE_EXHAUSTED');
          e.classificacao = { tipo: 'cota', recuperavel: true };
          throw e;
        },
        claude: async (prompt) => {
          assert.equal(prompt, 'Gere um roteiro');
          return { texto: 'ROTEIRO_OK', modelId: 'sonnet' };
        },
      },
    });
    assert.equal(resTexto.texto, 'ROTEIRO_OK');
    assert.equal(resTexto.provedor, 'claude');
    assert.ok(eventosTexto.includes('troca-conta'));
    assert.equal(resTexto.tentativas.length, 2);

    // modo agente: prompt de retomada leva resumo das etapas feitas antes da falha
    g.limparCooldown(ag.id);
    let promptRetomado = '';
    const resAgente = await executarComFallback(g, 'Edite video-1', {
      cwd: tmpProj,
      modo: 'agente',
      runners: {
        antigravity: async (_p, { aoEvento }) => {
          aoEvento({ tipo: 'acao', nome: 'write_file', input: { file_path: 'edicao.json' } });
          const e = new Error('429 quota exceeded');
          e.classificacao = { tipo: 'cota', recuperavel: true };
          throw e;
        },
        claude: async (p) => {
          promptRetomado = p;
          return { texto: 'VIDEO_PRONTO', modelId: 'opus' };
        },
      },
    });
    assert.equal(resAgente.texto, 'VIDEO_PRONTO');
    assert.ok(promptRetomado.includes('RETOMADA AUTOMÁTICA'));
    assert.ok(promptRetomado.includes('edicao.json'));
  } finally {
    if (prev === undefined) delete process.env.VOLKTRA_CONTAS_DIR;
    else process.env.VOLKTRA_CONTAS_DIR = prev;
    fs.rmSync(tmpProj, { recursive: true, force: true });
    fs.rmSync(tmpContas, { recursive: true, force: true });
  }
});
