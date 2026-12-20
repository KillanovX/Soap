// =====================================================================================
// Soap — MOTOR EXPLAINER (ponte entre explainer-video 2D/3D e o pipeline de áudio do Soap)
// Renderiza cena-explainer.html quadro a quadro (Playwright + Three.js 0.170, 100% Node)
// e finaliza com motor\editar.mjs + motor\mixar.mjs (3 pistas, sidechain ducking, -14 LUFS).
//
// Uso:
//   node motor\explainer.mjs --pasta video-NOME --check [--aspect 9:16|16:9|both]
//   node motor\explainer.mjs --pasta video-NOME [--duracao N] [--fps 30] [--so-video]
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { RAIZ, resolverPasta, exigirFfmpeg } from './dependencias.mjs';
import { duracaoMidia } from './mixar.mjs';
import { renderExplainer } from '../explainer/core/render/render-video.mjs';
import { runReadcheck } from '../explainer/core/render/readcheck.mjs';

const MOTOR = path.dirname(fileURLToPath(import.meta.url));
const lerJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch { return null; } };

export async function verificarCenaExplainer({ pasta, html = null, aspect = null, samples = 8 }) {
  const P = resolverPasta(pasta);
  const cfg = lerJson(path.join(P, 'edicao.json')) || {};
  const ped = lerJson(path.join(P, 'pedido.json')) || {};
  const arqHtml = html ? path.resolve(P, html) : path.join(P, cfg.html || 'cena-explainer.html');
  if (!fs.existsSync(arqHtml)) throw new Error(`Cena Explainer não encontrada: ${arqHtml}`);
  const orient = cfg.orientacao || ped.orientacao || 'vertical';
  const aspects = aspect === 'both'
    ? ['16:9', '9:16']
    : [aspect || (orient === 'horizontal' ? '16:9' : '9:16')];
  return runReadcheck({ target: arqHtml, aspects, samples });
}

export async function renderizarProjetoExplainer({ pasta, html = null, duracao = null, fps = 30, soVideo = false }) {
  const P = resolverPasta(pasta);
  const trab = path.join(P, 'trabalho');
  fs.mkdirSync(trab, { recursive: true });
  const cfg = lerJson(path.join(P, 'edicao.json')) || {};
  const ped = lerJson(path.join(P, 'pedido.json')) || {};
  const arqHtml = html ? path.resolve(P, html) : path.join(P, cfg.html || 'cena-explainer.html');
  if (!fs.existsSync(arqHtml)) throw new Error(`Cena Explainer não encontrada: ${arqHtml}`);

  const horizontal = (cfg.orientacao || ped.orientacao) === 'horizontal';
  const aspect = horizontal ? '16:9' : '9:16';
  const narrArq = cfg.narracao || ped.narracao || (fs.existsSync(path.join(P, 'narracao.wav')) ? 'narracao.wav' : null);
  const narrPath = narrArq && fs.existsSync(path.join(P, narrArq)) ? path.join(P, narrArq) : null;
  const narrIni = narrPath ? (cfg.narracaoInicio ?? 0) : 0;

  let durFinal = duracao !== null ? Number(duracao) : (Number(cfg.duracao) || null);
  if (!durFinal && narrPath) {
    const dNarr = duracaoMidia(exigirFfmpeg(), narrPath);
    if (dNarr > 0) durFinal = +(dNarr + narrIni).toFixed(2);
  }

  const baseMp4 = path.join(trab, 'base.mp4');
  console.log(`1/2 Renderizando Explainer (${aspect}, ${fps} fps${durFinal ? `, ${durFinal}s` : ''})...`);
  const renderRes = await renderExplainer({
    target: arqHtml,
    aspect,
    fps,
    duration: durFinal,
    outMp4: baseMp4,
  });

  if (soVideo) {
    return { baseMp4, aspect, meta: renderRes.meta };
  }

  // 2/2 Finalização pelo motor\editar.mjs (música + efeitos + narração + legenda + sidechain + -14 LUFS)
  const finalCfg = {
    video: 'trabalho/base.mp4',
    marca: cfg.marca || ped.marca || undefined,
    orientacao: horizontal ? 'horizontal' : 'vertical',
    saida: cfg.saida || 'video_editado.mp4',
    narracao: narrPath ? narrArq : undefined,
    narracaoInicio: narrIni,
    palavras: cfg.palavras,
    correcoes: cfg.correcoes || {},
    musica: cfg.musica !== undefined ? cfg.musica : (ped.musica || false),
    musicaSemente: cfg.musicaSemente,
    musicaInicio: cfg.musicaInicio,
    musicaVolume: cfg.musicaVolume || (narrPath ? { normal: 0.30, narrando: 0.10 } : { normal: 0.40, narrando: 0.40 }),
    carimbos: cfg.carimbos || [],
    carimboY: cfg.carimboY,
    zooms: cfg.zooms || [],
    legenda: cfg.legenda !== undefined ? cfg.legenda : (narrPath && ped.legenda?.ativa !== false ? ped.legenda : false),
    sons: Array.isArray(cfg.sons) ? cfg.sons : [],
    volumeEfeitos: cfg.volumeEfeitos ?? 0.45,
    musicaHumor: cfg.musicaHumor,
    musicaSilencio: cfg.musicaSilencio,
    ambiente: cfg.ambiente,
    eco: cfg.eco,
    compressor: cfg.compressor ?? !narrPath,
    zoomInicio: false,
    whooshInicio: false,
    webcam: cfg.webcam,
    audioEditor: cfg.audioEditor || undefined,
  };

  fs.writeFileSync(path.join(trab, 'edicao-final.json'), JSON.stringify(finalCfg, null, 1), 'utf8');
  console.log('2/2 Finalizando com música, efeitos, narração (sidechain + -14 LUFS)...');
  const r = spawnSync(process.execPath, [
    path.join(MOTOR, 'editar.mjs'),
    '--pasta', P,
    '--config', 'trabalho/edicao-final.json',
  ], { cwd: RAIZ, stdio: 'inherit', windowsHide: true });
  if (r.status !== 0) throw new Error(`editar.mjs falhou (código ${r.status}).`);

  return {
    baseMp4,
    saida: path.join(P, finalCfg.saida),
    aspect,
    meta: renderRes.meta,
  };
}

// CLI
const selfAbs = path.resolve(fileURLToPath(import.meta.url));
if (process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === selfAbs.toLowerCase()) {
  const arg = (n, d = null) => { const i = process.argv.indexOf('--' + n); return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; };
  const pasta = arg('pasta');
  if (!pasta) {
    console.error('Uso: node motor\\explainer.mjs --pasta video-NOME [--check] [--aspect 9:16|16:9|both] [--duracao N] [--fps 30] [--so-video]');
    process.exit(2);
  }
  const html = arg('html');
  if (process.argv.includes('--check')) {
    verificarCenaExplainer({ pasta, html, aspect: arg('aspect') })
      .then((rep) => {
        console.log(JSON.stringify(rep, null, 2));
        process.exit(rep.passed ? 0 : 1);
      })
      .catch((e) => { console.error(e.message); process.exit(1); });
  } else {
    renderizarProjetoExplainer({
      pasta,
      html,
      duracao: arg('duracao') ? Number(arg('duracao')) : null,
      fps: Number(arg('fps', '30')),
      soVideo: process.argv.includes('--so-video'),
    })
      .then((res) => { console.log('Explainer pronto:', res.saida || res.baseMp4); })
      .catch((e) => { console.error(e.message); process.exit(1); });
  }
}
