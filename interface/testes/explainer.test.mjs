import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RAIZ, exigirFfmpeg } from '../../motor/dependencias.mjs';
import { criarCatalogoExplainer } from '../explainer-catalogo.mjs';
import { verificarCenaExplainer, renderizarProjetoExplainer } from '../../motor/explainer.mjs';
import { duracaoMidia, medirLoudness } from '../../motor/mixar.mjs';

function mkTempDir(p) {
  return fs.mkdtempSync(path.join(os.tmpdir(), p));
}

function criarWavVoz(arquivo, dur = 2, sr = 48000) {
  const n = Math.floor(dur * sr);
  const pcm = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    const env = Math.sin(Math.PI * (i / n));
    const v = Math.round(Math.sin(2 * Math.PI * 240 * (i / sr)) * 18000 * env);
    pcm.writeInt16LE(v, i * 2);
  }
  const hdr = Buffer.alloc(44);
  hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + pcm.length, 4); hdr.write('WAVE', 8);
  hdr.write('fmt ', 12); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(1, 22);
  hdr.writeUInt32LE(sr, 24); hdr.writeUInt32LE(sr * 2, 28); hdr.writeUInt16LE(2, 32); hdr.writeUInt16LE(16, 34);
  hdr.write('data', 36); hdr.writeUInt32LE(pcm.length, 40);
  fs.writeFileSync(arquivo, Buffer.concat([hdr, pcm]));
}

test('catalogo explainer carrega os 132 estilos e valida IDs', () => {
  const cat = criarCatalogoExplainer({ raiz: RAIZ });
  const d = cat.listar();
  assert.equal(d.total, 132);
  assert.ok(d.categorias.length >= 6);
  assert.equal(cat.existe('3d-globe-network'), true);
  assert.equal(cat.existe('estilo-que-nao-existe'), false);
  const sample = d.estilos.find((e) => e.id === '3d-globe-network');
  assert.ok(sample);
  assert.equal(sample.eh3d, true);
  assert.ok(sample.paleta.length >= 3);
  assert.ok(sample.urlDemo.includes('3d-globe-network'));
});

test('readcheck e renderizador explainer funcionam 100% em Node (Playwright + 3 pistas -14 LUFS)', { timeout: 90000 }, async () => {
  const dir = mkTempDir('soap-explainer-real-');
  try {
    const demoOrigem = path.join(RAIZ, 'explainer', 'styles', '3d-globe-network', 'demo', 'index.html');
    const cenaHtml = path.join(dir, 'cena-explainer.html');
    fs.copyFileSync(demoOrigem, cenaHtml);
    criarWavVoz(path.join(dir, 'narracao.wav'), 2.0);
    fs.writeFileSync(path.join(dir, 'pedido.json'), JSON.stringify({
      titulo: 'Teste Explainer',
      formato: 'animado',
      orientacao: 'vertical',
      motorEstilo: 'explainer',
      estiloExplainer: '3d-globe-network',
      musica: 'alegre',
      narracao: 'narracao.wav',
    }, null, 1));
    fs.writeFileSync(path.join(dir, 'edicao.json'), JSON.stringify({
      tipo: 'explainer',
      motorEstilo: 'explainer',
      estiloExplainer: '3d-globe-network',
      html: 'cena-explainer.html',
      orientacao: 'vertical',
      narracao: 'narracao.wav',
      narracaoInicio: 0,
      musica: 'alegre',
      volumeEfeitos: 0.45,
      sons: [{ t: 0.2, som: 'whoosh' }],
      legenda: { ativa: false },
    }, null, 1));

    // 1. Readcheck 100% Node (sem Python)
    const qa = await verificarCenaExplainer({ pasta: dir, aspect: '9:16', samples: 4 });
    assert.equal(qa.aspects['9:16'].passed, true, `Readcheck falhou: ${JSON.stringify(qa.aspects['9:16'].issues)}`);
    assert.ok(qa.aspects['9:16'].minPixelStd > 4.5);
    assert.ok(qa.aspects['9:16'].maxMotionDiff > 1.2);

    // 2. Render determinístico de 2s em 9:16 + acabamento Soap 3 pistas (-14 LUFS)
    const res = await renderizarProjetoExplainer({ pasta: dir, duracao: 2, fps: 15 });
    assert.ok(fs.existsSync(res.baseMp4), 'trabalho/base.mp4 deve existir');
    assert.ok(fs.existsSync(res.saida), 'video_editado.mp4 deve existir');
    assert.ok(fs.existsSync(path.join(dir, 'trabalho', 'narracao.wav')), 'stem narracao.wav deve existir');
    assert.ok(fs.existsSync(path.join(dir, 'trabalho', 'musica.wav')), 'stem musica.wav deve existir');
    assert.ok(fs.existsSync(path.join(dir, 'trabalho', 'efeitos.wav')), 'stem efeitos.wav deve existir');

    const ff = exigirFfmpeg();
    const dur = duracaoMidia(ff, res.saida);
    assert.ok(Math.abs(dur - 2.0) < 0.3, `Esperado ~2s, veio ${dur}s`);
    const med = medirLoudness(ff, res.saida);
    assert.ok(Number(med.input_i) >= -16.0 && Number(med.input_i) <= -12.0, `Loudness fora da faixa: ${med.input_i}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
