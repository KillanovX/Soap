// =====================================================================================
// VolktraEditor (Soap) — CONTA, MODELO e ESFORÇO de IA (vale para TUDO que o app pede)
// A tela manda a escolha (POST /api/claude/escolha) quando o usuário troca o seletor e ao abrir;
// o servidor guarda em projetos\claude-escolha.json (a atualização não mexe em projetos\).
//   contaId = '' significa "Automático (fila de fallback)" — usa a ordem definida em projetos\ia-contas.json.
// Mantém compatibilidade total com os exports anteriores usados pelo app.
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  criarGerenciadorContas,
  ESFORCOS_ANTIGRAVITY,
  ESFORCOS_CLAUDE,
  MODELOS_CLAUDE,
  modelosDoProvedor,
  esforcosDoProvedor,
  resolverBinarioAntigravity,
  resolverBinarioClaude,
} from './ia-contas.mjs';
import { claudeSuportaEsforco } from './ia-executor.mjs';

export const MODELOS = MODELOS_CLAUDE;
export const ESFORCOS = ESFORCOS_CLAUDE;
export { ESFORCOS_ANTIGRAVITY };

const PROJETOS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'projetos');
const ARQ = path.join(PROJETOS, 'claude-escolha.json');

export const contasIA = criarGerenciadorContas(PROJETOS);

function limpar(d = {}) {
  const contaId = String(d.contaId ?? '').trim().slice(0, 60);
  const modelo = String(d.modelo ?? '').trim().slice(0, 120);
  const esforco = String(d.esforco ?? '').trim().slice(0, 40);
  // valida apenas se contaId não existe mais
  const contaValida = contaId && contasIA.buscar(contaId) ? contaId : '';
  return { contaId: contaValida, modelo, esforco };
}

let atual = null;
export function escolha() {
  if (!atual) {
    try { atual = limpar(JSON.parse(fs.readFileSync(ARQ, 'utf8'))); }
    catch { atual = { contaId: '', modelo: '', esforco: '' }; }
  }
  // se a conta guardada foi removida depois, volta para automático
  if (atual.contaId && !contasIA.buscar(atual.contaId)) atual.contaId = '';
  return { ...atual };
}

export function salvarEscolha(d = {}) {
  const base = escolha();
  const proximo = {
    contaId: d.contaId !== undefined ? String(d.contaId || '') : base.contaId,
    modelo: d.modelo !== undefined ? String(d.modelo || '') : base.modelo,
    esforco: d.esforco !== undefined ? String(d.esforco || '') : base.esforco,
  };
  atual = limpar(proximo);
  try {
    fs.mkdirSync(path.dirname(ARQ), { recursive: true });
    fs.writeFileSync(ARQ, JSON.stringify(atual, null, 1), 'utf8');
  } catch {}
  return escolha();
}

export function esforcoSuportado() {
  return claudeSuportaEsforco();
}

/** conta, modelo e esforço que valem para um pedido: o que veio no pedido ou, se vazio, a escolha guardada */
export function resolver(modelo = '', esforco = '', contaId = undefined) {
  const g = escolha();
  const cid = contaId !== undefined && contaId !== null ? String(contaId) : g.contaId;
  const conta = cid ? contasIA.buscar(cid) : (contasIA.filaExecucao('')[0] || null);
  const prov = conta?.provedor || 'claude';
  const m = String(modelo || g.modelo || '');
  const e = String(esforco || g.esforco || '');
  return {
    contaId: cid && contasIA.buscar(cid) ? cid : '',
    provedor: prov,
    modelo: m,
    esforco: e,
  };
}

/** argumentos do "claude -p" (mantido por compatibilidade) */
export function argsModelo(modelo = '', esforco = '') {
  const r = resolver(modelo, esforco);
  return [
    ...(r.modelo && Object.hasOwn(MODELOS_CLAUDE, r.modelo) ? ['--model', r.modelo] : []),
    ...(r.esforco && esforcoSuportado() ? ['--effort', r.esforco] : []),
  ];
}

/** resumo completo de provedores, modelos, esforços e contas para a tela */
export async function infoIA(opcoes = {}) {
  const dadosContas = await contasIA.listarParaTela(opcoes);
  const esc = escolha();
  const binCl = resolverBinarioClaude();
  const binAg = resolverBinarioAntigravity();
  const contaAtiva = esc.contaId ? contasIA.buscar(esc.contaId) : (contasIA.filaExecucao('')[0] || null);
  const provAtivo = contaAtiva?.provedor || 'claude';
  return {
    // campos legados de /api/claude
    instalado: binCl.ok || binAg.ok,
    versao: provAtivo === 'antigravity' ? (binAg.versao || binCl.versao) : (binCl.versao || binAg.versao),
    modelos: modelosDoProvedor(provAtivo, contaAtiva),
    esforcos: esforcosDoProvedor(provAtivo),
    esforcoSuportado: provAtivo === 'antigravity' ? binAg.ok : (binCl.ok && esforcoSuportado()),
    escolha: esc,
    // campos novos multi-conta / fallback
    provedorAtivo: provAtivo,
    ...dadosContas,
  };
}
