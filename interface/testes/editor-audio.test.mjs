import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { exigirFfmpeg, RAIZ } from '../../motor/dependencias.mjs';
import { criarEditorCenas } from '../editor-cenas.mjs';
import { medirLoudness, duracaoMidia } from '../../motor/mixar.mjs';

function mkTempDir(p) {
  return fs.mkdtempSync(path.join(os.tmpdir(), p));
}

function criarStemWav(arquivo, freq, dur = 4, sr = 48000, ch = 2) {
  const n = Math.floor(dur * sr);
  const pcm = Buffer.alloc(n * 2 * ch);
  for (let i = 0; i < n; i++) {
    const v = Math.round(Math.sin(2 * Math.PI * freq * (i / sr)) * 14000);
    for (let c = 0; c < ch; c++) pcm.writeInt16LE(v, (i * ch + c) * 2);
  }
  const hdr = Buffer.alloc(44);
  hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + pcm.length, 4); hdr.write('WAVE', 8);
  hdr.write('fmt ', 12); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(ch, 22);
  hdr.writeUInt32LE(sr, 24); hdr.writeUInt32LE(sr * 2 * ch, 28); hdr.writeUInt16LE(2 * ch, 32); hdr.writeUInt16LE(16, 34);
  hdr.write('data', 36); hdr.writeUInt32LE(pcm.length, 40);
  fs.writeFileSync(arquivo, Buffer.concat([hdr, pcm]));
}

test('editor-cenas expõe 3 stems, picos de waveform e aplica remixagem rápida só-áudio (-c:v copy)', async () => {
  const dir = mkTempDir('soap-editor-audio-');
  const ff = exigirFfmpeg();
  try {
    const proj = path.join(dir, 'video-demo');
    const trab = path.join(proj, 'trabalho');
    fs.mkdirSync(trab, { recursive: true });

    // Cria vídeo MP4 sintético de 4s
    const mp4 = path.join(proj, 'video_editado.mp4');
    const mk = spawnSync(ff, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'lavfi', '-i', 'color=c=black:s=320x180:d=4:r=30',
      '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
      '-t', '4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
      mp4,
    ], { windowsHide: true });
    assert.equal(mk.status, 0);

    criarStemWav(path.join(trab, 'musica.wav'), 110, 4, 48000, 2);
    criarStemWav(path.join(trab, 'narracao.wav'), 260, 4, 48000, 1);
    criarStemWav(path.join(trab, 'efeitos.wav'), 520, 4, 48000, 2);

    const edicaoInicial = {
      tipo: 'animado',
      estilo: 'padrao',
      orientacao: 'vertical',
      narracao: 'trabalho/narracao.wav',
      cenas: [{ tipo: 'titulo', txt: 'TESTE', dur: 4 }],
      carimbos: [],
      sons: [{ t: 0.5, som: 'pop', vol: 0.45 }],
    };
    fs.writeFileSync(path.join(proj, 'edicao.json'), JSON.stringify(edicaoInicial, null, 1));

    const ec = criarEditorCenas({
      RAIZ,
      pastaDoProjeto: () => proj,
      ffmpeg: () => ff,
      enviarArquivo: async (_req, res) => { res.status = 200; },
      editorClaude: { status: () => 'livre' },
      log: () => {},
    });

    // 1. Verifica audio-picos
    let resPicos = null;
    const handledPicos = await ec.rotas(
      { method: 'GET' },
      {},
      '/api/projetos/demo/cenas/audio-picos',
      new URL('http://127.0.0.1/api/projetos/demo/cenas/audio-picos'),
      { json: (_r, code, d) => { resPicos = { code, d }; }, lerCorpo: async () => '', slug: (s) => s },
    );
    assert.equal(handledPicos, true);
    assert.equal(resPicos.code, 200);
    assert.ok(resPicos.d.musica.length > 50);
    assert.ok(resPicos.d.narracao.length > 50);

    // 2. Aplica alteração SOMENTE de áudio (novo efeito + música dividida em 2 clips + ducking)
    const novoPayload = {
      cenas: edicaoInicial.cenas,
      carimbos: edicaoInicial.carimbos,
      sons: [{ t: 0.3, som: 'whoosh', vol: 0.45 }, { t: 2.2, som: 'ding', vol: 0.5 }],
      audioEditor: {
        musica: {
          volume: 0.30, mudo: false, ducking: true,
          clips: [
            { id: 'm1', inicio: 0, origemDe: 0, origemAte: 1.8, volume: 1, fadeIn: 0.05, fadeOut: 0.05 },
            { id: 'm2', inicio: 2.0, origemDe: 2.0, origemAte: 4.0, volume: 0.9, fadeIn: 0.05, fadeOut: 0.2 },
          ],
        },
        narracao: {
          volume: 1.0, mudo: false,
          clips: [{ id: 'n1', inicio: 0.2, origemDe: 0, origemAte: 3.5, volume: 1, fadeIn: 0.02, fadeOut: 0.05 }],
        },
        efeitos: { volume: 0.55, mudo: false },
      },
    };

    let resAplicar = null;
    await ec.rotas(
      { method: 'POST' },
      {},
      '/api/projetos/demo/cenas/aplicar',
      new URL('http://127.0.0.1/api/projetos/demo/cenas/aplicar'),
      { json: (_r, code, d) => { resAplicar = { code, d }; }, lerCorpo: async () => JSON.stringify(novoPayload), slug: (s) => s },
    );
    assert.equal(resAplicar.code, 200);

    // Aguarda job rápido de remixagem finalizar
    let jobFinal = null;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 150));
      await ec.rotas(
        { method: 'GET' },
        {},
        '/api/projetos/demo/cenas/job',
        new URL('http://127.0.0.1/api/projetos/demo/cenas/job'),
        { json: (_r, _c, d) => { jobFinal = d; }, lerCorpo: async () => '', slug: (s) => s },
      );
      if (jobFinal && !jobFinal.rodando) break;
    }

    assert.equal(jobFinal?.pronto, true, `Job falhou: ${jobFinal?.erro}`);
    assert.equal(jobFinal?.erro, null);
    const dur = duracaoMidia(ff, mp4);
    assert.ok(Math.abs(dur - 4.0) < 0.15, `Duração alterada: ${dur}s`);
    const med = medirLoudness(ff, mp4);
    assert.ok(Number(med.input_i) >= -15.5 && Number(med.input_i) <= -12.5, `LUFS fora do padrão: ${med.input_i}`);
    assert.ok(Number(med.input_tp) <= -1.2, `True Peak alto: ${med.input_tp}`);

    const salvo = JSON.parse(fs.readFileSync(path.join(proj, 'edicao.json'), 'utf8'));
    assert.equal(salvo.sons.length, 2);
    assert.equal(salvo.audioEditor.musica.clips.length, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
