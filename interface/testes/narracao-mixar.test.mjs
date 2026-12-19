import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { listarVozesCatalogo, gerarNarracaoCompleta } from '../../motor/narrar.mjs';
import { mixarTresPistas, reconstruirEfeitosWav, duracaoMidia } from '../../motor/mixar.mjs';
import { exigirFfmpeg } from '../../motor/dependencias.mjs';
import { criarGerenciadorNarracoes } from '../narracoes.mjs';

function mkTempDir(p) {
  return fs.mkdtempSync(path.join(os.tmpdir(), p));
}

// Gera WAV sintético mono 24 kHz com pulsos de tom separados por silêncio (simula fala em blocos)
function criarWavFalaSintetica(blocosSegundos, sr = 24000) {
  const segmentos = [];
  for (let b = 0; b < blocosSegundos.length; b++) {
    const nFala = Math.floor(blocosSegundos[b] * sr);
    const fala = new Int16Array(nFala);
    for (let i = 0; i < nFala; i++) {
      const env = Math.sin(Math.PI * (i / nFala));
      const v = (Math.sin(2 * Math.PI * (220 + b * 40) * (i / sr)) * 0.55 + Math.sin(2 * Math.PI * 440 * (i / sr)) * 0.2) * env;
      fala[i] = Math.round(v * 22000);
    }
    segmentos.push(fala);
    if (b < blocosSegundos.length - 1) segmentos.push(new Int16Array(Math.floor(0.6 * sr))); // pausa 0.6s
  }
  const total = segmentos.reduce((a, s) => a + s.length, 0);
  const pcm = new Int16Array(total);
  let pos = 0;
  for (const s of segmentos) { pcm.set(s, pos); pos += s.length; }
  const bytes = Buffer.from(pcm.buffer);
  const hdr = Buffer.alloc(44);
  hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + bytes.length, 4); hdr.write('WAVE', 8);
  hdr.write('fmt ', 12); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(1, 22);
  hdr.writeUInt32LE(sr, 24); hdr.writeUInt32LE(sr * 2, 28); hdr.writeUInt16LE(2, 32); hdr.writeUInt16LE(16, 34);
  hdr.write('data', 36); hdr.writeUInt32LE(bytes.length, 40);
  return Buffer.concat([hdr, bytes]);
}

function criarWavMusicaSintetica(durSeg = 8, sr = 48000) {
  const n = Math.floor(durSeg * sr);
  const pcm = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    const v = Math.sin(2 * Math.PI * 110 * (i / sr)) * 0.35 + Math.sin(2 * Math.PI * 330 * (i / sr)) * 0.15;
    const s = Math.round(v * 20000);
    pcm.writeInt16LE(s, i * 4);
    pcm.writeInt16LE(s, i * 4 + 2);
  }
  const hdr = Buffer.alloc(44);
  hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + pcm.length, 4); hdr.write('WAVE', 8);
  hdr.write('fmt ', 12); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(2, 22);
  hdr.writeUInt32LE(sr, 24); hdr.writeUInt32LE(sr * 4, 28); hdr.writeUInt16LE(4, 32); hdr.writeUInt16LE(16, 34);
  hdr.write('data', 36); hdr.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([hdr, pcm]);
}

test('catálogo retorna 30 vozes para AI Studio e Cloud TTS (Chirp 3: HD)', () => {
  const ai = listarVozesCatalogo('ai-studio');
  const cl = listarVozesCatalogo('cloud-tts');
  assert.equal(ai.length, 30);
  assert.equal(cl.length, 30);
  assert.equal(ai[0].id, 'Puck');
  assert.equal(cl[0].id, 'pt-BR-Chirp3-HD-Puck');
});

test('gerarNarracaoCompleta sintetiza (AI Studio mock) e alinha aos timestamps em -14 LUFS', async () => {
  const dir = mkTempDir('soap-tts-');
  try {
    const wavFake = criarWavFalaSintetica([1.4, 2.0]);
    const fetchMock = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        steps: [{ type: 'model_output', content: [{ type: 'audio', mime_type: 'audio/wav', data: wavFake.toString('base64') }] }],
      }),
    });

    const roteiro = '[0:00–0:03] Primeira fala do vídeo.\nNa tela: texto\n[0:03–0:07] Segunda fala bem clara e objetiva.';
    const res = await gerarNarracaoCompleta({
      texto: roteiro,
      provedor: 'ai-studio',
      voz: 'Puck',
      modoTempo: 'timestamps',
      credencial: { tipo: 'api_key', apiKey: 'test-key' },
      pastaSaida: dir,
      fetchImpl: fetchMock,
    });

    assert.ok(fs.existsSync(res.wavFinal));
    assert.ok(fs.existsSync(res.mp3Final));
    assert.equal(res.modoTempo, 'timestamps');
    assert.equal(res.blocos, 2);
    assert.ok(Math.abs(res.duracao - 7.0) < 0.15, `Esperado ~7s, veio ${res.duracao}s`);
    assert.ok(res.lufs >= -16 && res.lufs <= -12.5, `Loudness fora da faixa: ${res.lufs}`);
    assert.ok(res.truePeak <= -1.2, `True peak alto: ${res.truePeak}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('mixarTresPistas aplica sidechain ducking, reconstrução de efeitos e loudnorm -14 LUFS', () => {
  const dir = mkTempDir('soap-mix-');
  try {
    const trab = path.join(dir, 'trabalho');
    fs.mkdirSync(trab, { recursive: true });
    const narrWav = path.join(trab, 'narracao.wav');
    const musWav = path.join(trab, 'musica.wav');
    const sfxWav = path.join(trab, 'efeitos.wav');
    const masterWav = path.join(trab, 'master.wav');

    fs.writeFileSync(narrWav, criarWavFalaSintetica([2.5, 2.5], 48000));
    fs.writeFileSync(musWav, criarWavMusicaSintetica(8, 48000));
    reconstruirEfeitosWav({
      sons: [{ t: 0.2, som: 'whoosh' }, { t: 3.1, som: 'pop' }, { t: 6.0, som: 'ding' }],
      duracao: 8,
      volumeEfeitos: 0.45,
      saidaWav: sfxWav,
    });
    assert.ok(fs.existsSync(sfxWav));

    const r = mixarTresPistas({
      duracao: 8,
      narracaoWav: narrWav,
      musicaWav: musWav,
      efeitosWav: sfxWav,
      saidaAudioWav: masterWav,
      trabalhoDir: trab,
      audioEditor: {
        musica: { volume: 0.30, mudo: false, ducking: true, clips: [{ id: 'm1', inicio: 0, origemDe: 0, origemAte: 8, volume: 1, fadeIn: 0.2, fadeOut: 0.5 }] },
        narracao: { volume: 1.0, mudo: false, clips: [{ id: 'n1', inicio: 0.2, origemDe: 0, origemAte: 5.5, volume: 1 }] },
        efeitos: { volume: 0.55, mudo: false },
      },
    });

    assert.ok(fs.existsSync(masterWav));
    const dur = duracaoMidia(exigirFfmpeg(), masterWav);
    assert.ok(Math.abs(dur - 8.0) < 0.1, `Esperado 8s, veio ${dur}s`);
    assert.ok(r.lufs >= -15.0 && r.lufs <= -13.0, `Loudness fora de -14 LUFS: ${r.lufs}`);
    assert.ok(r.truePeak <= -1.2, `True Peak acima do limite: ${r.truePeak}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('gerenciador de narrações gera amostra em cache e copia narração para projeto', async () => {
  const dir = mkTempDir('soap-narr-mgr-');
  const projDir = path.join(dir, 'video-teste');
  fs.mkdirSync(projDir, { recursive: true });
  try {
    let chamadas = 0;
    const wavFake = criarWavFalaSintetica([1.2]);
    const fetchMock = async () => {
      chamadas++;
      return {
        ok: true,
        status: 200,
        json: async () => ({ audioContent: wavFake.toString('base64') }),
      };
    };
    const chavesMock = { obterCredencial: async () => ({ tipo: 'api_key', apiKey: 'k' }) };
    const mgr = criarGerenciadorNarracoes({ pasta: path.join(dir, 'narracoes'), chavesApi: chavesMock, fetchImpl: fetchMock });

    const am1 = await mgr.gerarOuObterAmostra({ provedor: 'cloud-tts', voz: 'pt-BR-Chirp3-HD-Puck' });
    assert.equal(am1.cache, false);
    const am2 = await mgr.gerarOuObterAmostra({ provedor: 'cloud-tts', voz: 'pt-BR-Chirp3-HD-Puck' });
    assert.equal(am2.cache, true);
    assert.equal(chamadas, 1);

    const { jobId, id } = mgr.iniciarGeracao({ titulo: 'Teste Cloud', texto: 'Olá mundo teste.', provedor: 'cloud-tts', voz: 'pt-BR-Chirp3-HD-Puck' });
    // aguarda job completar
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 150));
      if (mgr.lerMeta(id)) break;
    }
    assert.ok(jobId);
    const meta = mgr.lerMeta(id);
    assert.ok(meta, 'Meta da narração deve existir após job');
    const cop = mgr.copiarParaProjeto(id, projDir);
    assert.equal(cop.arquivo, 'narracao.wav');
    assert.ok(fs.existsSync(path.join(projDir, 'narracao.wav')));
    assert.ok(fs.existsSync(path.join(projDir, 'trabalho', 'narracao.wav')));
    assert.equal(mgr.apagar(id), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
