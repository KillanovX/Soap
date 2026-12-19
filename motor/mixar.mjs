// =====================================================================================
// Soap — MIXADOR ESTÚDIO EM 3 PISTAS (Música + Efeitos + Narração)
// Qualidade padrão estúdio:
//   - 3 stems separados em trabalho\ (musica.wav, efeitos.wav, narracao.wav) a 48 kHz
//   - Sidechain compression real na música (ducking suave guiado pela voz)
//   - Loudnorm em 2 passagens cravado em -14,0 LUFS e pico real <= -1,5 dBTP
//   - Suporte a clips editados (audioEditor: cortar, dividir, mover, volume, fade, mudo)
//   - Remixagem rápida sem reencodar vídeo (-c:v copy)
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { exigirFfmpeg, resolverPasta } from './dependencias.mjs';
import { criarMesa } from './efeitos.mjs';
import { gravarWav } from './musica.mjs';

const SR = 48000;

function rodarFfmpeg(ffmpegBin, args, cwd) {
  const r = spawnSync(ffmpegBin, ['-hide_banner', '-loglevel', 'error', ...args], {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 20 * 1024 * 1024,
  });
  if (r.status !== 0) {
    throw new Error(`ffmpeg falhou: ${(r.stderr || r.stdout || '').trim().slice(-600) || `código ${r.status}`}`);
  }
  return r;
}

export function medirLoudness(ffmpegBin, arquivo) {
  const r = spawnSync(ffmpegBin, [
    '-hide_banner', '-i', arquivo,
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json',
    '-f', 'null', '-',
  ], { encoding: 'utf8', windowsHide: true, maxBuffer: 10 * 1024 * 1024 });
  const m = String(r.stderr || '').match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
  if (!m) throw new Error('Não foi possível medir loudness do áudio.');
  return JSON.parse(m[0]);
}

export function duracaoMidia(ffmpegBin, arquivo) {
  const r = spawnSync(ffmpegBin, ['-hide_banner', '-i', arquivo], {
    encoding: 'utf8', windowsHide: true, maxBuffer: 4 * 1024 * 1024,
  });
  const m = String(r.stderr || '').match(/Duration:\s*(\d+):(\d+):([\d.]+)/);
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/**
 * Normaliza uma faixa de voz WAV (48 kHz mono) em 2 passagens para -14 LUFS / -1.5 dBTP
 * e gera também uma versão MP3 (192 kbps) opcional.
 */
export function normalizarVozWav({ entradaWav, saidaWav, saidaMp3 = null, ffmpegBin = exigirFfmpeg() }) {
  const tmpPre = saidaWav + '.pre.wav';
  rodarFfmpeg(ffmpegBin, [
    '-y', '-i', entradaWav,
    '-af', 'highpass=f=60',
    '-ar', String(SR), '-ac', '1', '-c:a', 'pcm_s16le',
    tmpPre,
  ]);
  const med = medirLoudness(ffmpegBin, tmpPre);
  const filtro = Number.isFinite(Number(med.input_i)) && Number(med.input_i) > -60
    ? `loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${med.input_i}:measured_TP=${med.input_tp}:measured_LRA=${med.input_lra}:measured_thresh=${med.input_thresh}:offset=${med.target_offset}:linear=true,alimiter=limit=0.84:attack=2:release=50:level=false`
    : 'loudnorm=I=-14:TP=-1.5:LRA=11';

  const tmpWav = saidaWav + '.tmp.wav';
  rodarFfmpeg(ffmpegBin, [
    '-y', '-i', tmpPre,
    '-af', filtro,
    '-ar', String(SR), '-ac', '1', '-c:a', 'pcm_s16le',
    tmpWav,
  ]);
  fs.rmSync(tmpPre, { force: true });
  fs.renameSync(tmpWav, saidaWav);

  if (saidaMp3) {
    const tmpMp3 = saidaMp3 + '.tmp.mp3';
    rodarFfmpeg(ffmpegBin, [
      '-y', '-i', saidaWav,
      '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', String(SR), '-ac', '1',
      tmpMp3,
    ]);
    fs.renameSync(tmpMp3, saidaMp3);
  }
  return medirLoudness(ffmpegBin, saidaWav);
}

/**
 * Monta uma pista de áudio (48 kHz stereo, duração fixa) a partir de clips editáveis.
 * Cada clip: { inicio, origemDe, origemAte, volume?, fadeIn?, fadeOut? }
 */
function montarPistaDeClips({ ffmpegBin, origemWav, clips, duracao, volumePista = 1, mudo = false, saidaWav }) {
  const ativos = (!mudo && origemWav && fs.existsSync(origemWav) && Array.isArray(clips))
    ? clips.filter((c) => Number(c.origemAte) - Number(c.origemDe) > 0.03 && Number(c.volume ?? 1) > 0)
    : [];

  if (!ativos.length || volumePista <= 0) {
    rodarFfmpeg(ffmpegBin, [
      '-y', '-f', 'lavfi', '-i', `anullsrc=r=${SR}:cl=stereo`,
      '-t', duracao.toFixed(3), '-ar', String(SR), '-ac', '2', '-c:a', 'pcm_s16le',
      saidaWav,
    ]);
    return false;
  }

  const filtros = [`anullsrc=r=${SR}:cl=stereo,atrim=0:${duracao.toFixed(3)}[base]`];
  const mixEntradas = ['[base]'];
  ativos.forEach((c, i) => {
    const de = Math.max(0, Number(c.origemDe) || 0);
    const ate = Math.max(de + 0.03, Number(c.origemAte) || duracao);
    const tam = ate - de;
    const ini = Math.max(0, Number(c.inicio) || 0);
    const delayMs = Math.round(ini * 1000);
    const vol = Math.max(0, Math.min(3, (Number(c.volume ?? 1)) * volumePista));
    const fi = Math.max(0, Math.min(tam / 2, Number(c.fadeIn ?? 0.015)));
    const fo = Math.max(0, Math.min(tam / 2, Number(c.fadeOut ?? 0.015)));
    const partes = [
      `[0:a]aresample=${SR},aformat=channel_layouts=stereo`,
      `atrim=start=${de.toFixed(3)}:end=${ate.toFixed(3)}`,
      'asetpts=PTS-STARTPTS',
    ];
    if (fi > 0.005) partes.push(`afade=t=in:st=0:d=${fi.toFixed(3)}`);
    if (fo > 0.005) partes.push(`afade=t=out:st=${Math.max(0, tam - fo).toFixed(3)}:d=${fo.toFixed(3)}`);
    partes.push(`volume=${vol.toFixed(4)}`);
    if (delayMs > 0) partes.push(`adelay=${delayMs}|${delayMs}`);
    filtros.push(`${partes.join(',')}[c${i}]`);
    mixEntradas.push(`[c${i}]`);
  });

  filtros.push(`${mixEntradas.join('')}amix=inputs=${mixEntradas.length}:duration=first:dropout_transition=0:normalize=0,atrim=0:${duracao.toFixed(3)}[out]`);
  rodarFfmpeg(ffmpegBin, [
    '-y', '-i', origemWav,
    '-filter_complex', filtros.join(';'),
    '-map', '[out]',
    '-ar', String(SR), '-ac', '2', '-c:a', 'pcm_s16le',
    saidaWav,
  ]);
  return true;
}

/**
 * Reconstrói trabalho\efeitos.wav a partir da lista de sons do edicao.json ({ t, som, vol }).
 * Usa a mesa oficial do motor\efeitos.mjs (suporta Kit Premium + efeitos importados pelo usuário).
 */
export function reconstruirEfeitosWav({ sons = [], duracao, volumeEfeitos = 0.45, variar = true, saidaWav }) {
  const mesa = criarMesa({ dur: Math.max(1, Number(duracao) || 1), sr: SR, volume: Number(volumeEfeitos) || 0.45, variar });
  for (const s of sons) {
    if (!s || !s.som || !Number.isFinite(Number(s.t))) continue;
    mesa.tocar(s.som, Number(s.t), Number.isFinite(Number(s.vol)) ? Number(s.vol) : undefined);
  }
  fs.mkdirSync(path.dirname(saidaWav), { recursive: true });
  gravarWav(saidaWav, mesa.L, mesa.R, SR);
  return saidaWav;
}

/**
 * Mixagem estúdio em 3 pistas (Narração + Música com sidechain ducking + Efeitos equilibrados)
 * com loudnorm 2-pass cravado em -14,0 LUFS / -1,5 dBTP.
 * Pode gerar apenas o áudio master (saidaAudioWav) e/ou remuxar direto no MP4 (-c:v copy).
 */
export function mixarTresPistas({
  duracao,
  narracaoWav = null,
  musicaWav = null,
  efeitosWav = null,
  videoEntrada = null,
  videoSaida = null,
  saidaAudioWav = null,
  trabalhoDir,
  audioEditor = null,
  musicaVolume = 0.30,
  efeitosVolume = 0.55,
  ducking = true,
  ffmpegBin = exigirFfmpeg(),
}) {
  fs.mkdirSync(trabalhoDir, { recursive: true });
  const dur = Number(duracao) > 0 ? Number(duracao) : (videoEntrada ? duracaoMidia(ffmpegBin, videoEntrada) : 0);
  if (dur <= 0) throw new Error('Duração inválida para mixagem.');

  const ed = audioEditor || {};
  const musCfg = ed.musica || {};
  const narrCfg = ed.narracao || {};
  const sfxCfg = ed.efeitos || {};

  const volMus = Number.isFinite(Number(musCfg.volume)) ? Number(musCfg.volume) : musicaVolume;
  const volNarr = Number.isFinite(Number(narrCfg.volume)) ? Number(narrCfg.volume) : 1.0;
  const volSfx = Number.isFinite(Number(sfxCfg.volume)) ? Number(sfxCfg.volume) : efeitosVolume;
  const usarDucking = musCfg.ducking !== undefined ? Boolean(musCfg.ducking) : Boolean(ducking);

  const tmpNarr = path.join(trabalhoDir, '_mix_narr.wav');
  const tmpMus = path.join(trabalhoDir, '_mix_mus.wav');
  const tmpSfx = path.join(trabalhoDir, '_mix_sfx.wav');
  const tmpRaw = path.join(trabalhoDir, '_mix_raw.wav');
  const tmpMaster = saidaAudioWav || path.join(trabalhoDir, '_mix_master.wav');

  // 1. Prepara pista de Narração
  let temNarr = false;
  if (narracaoWav && fs.existsSync(narracaoWav) && !narrCfg.mudo && volNarr > 0) {
    if (Array.isArray(narrCfg.clips)) {
      temNarr = montarPistaDeClips({ ffmpegBin, origemWav: narracaoWav, clips: narrCfg.clips, duracao: dur, volumePista: volNarr, mudo: Boolean(narrCfg.mudo), saidaWav: tmpNarr });
    } else {
      rodarFfmpeg(ffmpegBin, [
        '-y', '-i', narracaoWav,
        '-af', `aresample=${SR},aformat=channel_layouts=stereo,apad,atrim=0:${dur.toFixed(3)},volume=${volNarr.toFixed(4)}`,
        '-ar', String(SR), '-ac', '2', '-c:a', 'pcm_s16le', tmpNarr,
      ]);
      temNarr = true;
    }
  }

  // 2. Prepara pista de Música
  let temMus = false;
  if (musicaWav && fs.existsSync(musicaWav) && !musCfg.mudo && volMus > 0) {
    if (Array.isArray(musCfg.clips)) {
      temMus = montarPistaDeClips({ ffmpegBin, origemWav: musicaWav, clips: musCfg.clips, duracao: dur, volumePista: volMus, mudo: Boolean(musCfg.mudo), saidaWav: tmpMus });
    } else {
      const fadeSt = Math.max(0, dur - 1.8);
      rodarFfmpeg(ffmpegBin, [
        '-y', '-i', musicaWav,
        '-af', `aresample=${SR},aformat=channel_layouts=stereo,atrim=0:${dur.toFixed(3)},asetpts=PTS-STARTPTS,volume=${volMus.toFixed(4)},afade=t=out:st=${fadeSt.toFixed(3)}:d=1.8`,
        '-ar', String(SR), '-ac', '2', '-c:a', 'pcm_s16le', tmpMus,
      ]);
      temMus = true;
    }
  }

  // 3. Prepara pista de Efeitos
  let temSfx = false;
  if (efeitosWav && fs.existsSync(efeitosWav) && !sfxCfg.mudo && volSfx > 0) {
    rodarFfmpeg(ffmpegBin, [
      '-y', '-i', efeitosWav,
      '-af', `aresample=${SR},aformat=channel_layouts=stereo,apad,atrim=0:${dur.toFixed(3)},volume=${volSfx.toFixed(4)}`,
      '-ar', String(SR), '-ac', '2', '-c:a', 'pcm_s16le', tmpSfx,
    ]);
    temSfx = true;
  }

  // 4. Combina pistas com sidechaincompress real na música quando há narração
  const entradas = [];
  const filtros = [];
  const mixInputs = [];
  let idxNarr = -1, idxMus = -1, idxSfx = -1;

  if (temNarr) { idxNarr = entradas.length / 2; entradas.push('-i', tmpNarr); }
  if (temMus) { idxMus = entradas.length / 2; entradas.push('-i', tmpMus); }
  if (temSfx) { idxSfx = entradas.length / 2; entradas.push('-i', tmpSfx); }

  if (!entradas.length) {
    rodarFfmpeg(ffmpegBin, [
      '-y', '-f', 'lavfi', '-i', `anullsrc=r=${SR}:cl=stereo`,
      '-t', dur.toFixed(3), '-ar', String(SR), '-ac', '2', '-c:a', 'pcm_s16le', tmpRaw,
    ]);
  } else {
    if (temNarr && temMus && usarDucking) {
      filtros.push(`[${idxNarr}:a]asplit=2[voz_mix][voz_sc]`);
      filtros.push(`[${idxMus}:a][voz_sc]sidechaincompress=threshold=0.012:ratio=8:attack=35:release=340:level_sc=1.6:makeup=1[mus_duck]`);
      mixInputs.push('[voz_mix]', '[mus_duck]');
    } else {
      if (temNarr) mixInputs.push(`[${idxNarr}:a]`);
      if (temMus) mixInputs.push(`[${idxMus}:a]`);
    }
    if (temSfx) mixInputs.push(`[${idxSfx}:a]`);

    if (mixInputs.length === 1) {
      filtros.push(`${mixInputs[0]}atrim=0:${dur.toFixed(3)}[mix]`);
    } else {
      filtros.push(`${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=first:dropout_transition=0:normalize=0,atrim=0:${dur.toFixed(3)}[mix]`);
    }
    rodarFfmpeg(ffmpegBin, [
      '-y', ...entradas,
      '-filter_complex', filtros.join(';'),
      '-map', '[mix]',
      '-ar', String(SR), '-ac', '2', '-c:a', 'pcm_s16le', tmpRaw,
    ]);
  }

  // 5. Loudnorm 2-pass (-14.0 LUFS / -1.5 dBTP)
  const med = medirLoudness(ffmpegBin, tmpRaw);
  const silencioso = !Number.isFinite(Number(med.input_i)) || Number(med.input_i) <= -60;
  const filtroNorm = silencioso
    ? 'anull'
    : `loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${med.input_i}:measured_TP=${med.input_tp}:measured_LRA=${med.input_lra}:measured_thresh=${med.input_thresh}:offset=${med.target_offset}:linear=true,alimiter=limit=0.84:attack=2:release=50:level=false`;

  rodarFfmpeg(ffmpegBin, [
    '-y', '-i', tmpRaw,
    '-af', filtroNorm,
    '-ar', String(SR), '-ac', '2', '-c:a', 'pcm_s16le',
    tmpMaster,
  ]);

  // 6. Remux opcional no vídeo (-c:v copy)
  if (videoEntrada && videoSaida) {
    const tmpMp4 = path.join(trabalhoDir, '_mix_video_temp.mp4');
    rodarFfmpeg(ffmpegBin, [
      '-y',
      '-i', videoEntrada,
      '-i', tmpMaster,
      '-map', '0:v:0',
      '-map', '1:a:0',
      '-c:v', 'copy',
      '-c:a', 'aac', '-b:a', '192k', '-ar', String(SR), '-ac', '2',
      '-shortest',
      '-movflags', '+faststart',
      tmpMp4,
    ]);
    try {
      fs.renameSync(tmpMp4, videoSaida);
    } catch {
      fs.copyFileSync(tmpMp4, videoSaida);
      fs.rmSync(tmpMp4, { force: true });
    }
  }

  const finalMed = medirLoudness(ffmpegBin, videoSaida || tmpMaster);

  // Limpeza dos arquivos temporários internos
  for (const f of [tmpNarr, tmpMus, tmpSfx, tmpRaw]) fs.rmSync(f, { force: true });
  if (!saidaAudioWav) fs.rmSync(tmpMaster, { force: true });

  return {
    duracao: dur,
    lufs: Number(finalMed.input_i),
    truePeak: Number(finalMed.input_tp),
    lra: Number(finalMed.input_lra),
    temNarr, temMus, temSfx,
  };
}

// CLI: node motor\mixar.mjs --pasta video-X [--somente-audio]
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  const idxP = process.argv.indexOf('--pasta');
  if (idxP === -1 || !process.argv[idxP + 1]) {
    console.error('Uso: node motor\\mixar.mjs --pasta video-NOME [--somente-audio]');
    process.exit(2);
  }
  const pasta = resolverPasta(process.argv[idxP + 1]);
  const trab = path.join(pasta, 'trabalho');
  const cfg = JSON.parse(fs.readFileSync(path.join(pasta, 'edicao.json'), 'utf8'));
  const video = path.join(pasta, 'video_editado.mp4');
  const backup = path.join(trab, 'video_sem_narracao.mp4');
  const videoFonte = fs.existsSync(backup) ? backup : video;
  const dur = duracaoMidia(exigirFfmpeg(), videoFonte);
  const narr = cfg.narracao ? path.join(pasta, cfg.narracao) : (fs.existsSync(path.join(trab, 'narracao.wav')) ? path.join(trab, 'narracao.wav') : null);
  const mus = fs.existsSync(path.join(trab, 'musica.wav')) ? path.join(trab, 'musica.wav') : null;
  const sfx = fs.existsSync(path.join(trab, 'efeitos.wav')) ? path.join(trab, 'efeitos.wav') : null;

  if (Array.isArray(cfg.sons)) {
    reconstruirEfeitosWav({ sons: cfg.sons, duracao: dur, volumeEfeitos: cfg.volumeEfeitos ?? 0.45, saidaWav: path.join(trab, 'efeitos.wav') });
  }
  const r = mixarTresPistas({
    duracao: dur,
    narracaoWav: narr,
    musicaWav: mus,
    efeitosWav: fs.existsSync(path.join(trab, 'efeitos.wav')) ? path.join(trab, 'efeitos.wav') : sfx,
    videoEntrada: videoFonte,
    videoSaida: video,
    trabalhoDir: trab,
    audioEditor: cfg.audioEditor || null,
  });
  console.log(`Mixagem concluída: ${r.lufs.toFixed(2)} LUFS | TP ${r.truePeak.toFixed(2)} dBTP | ${r.duracao.toFixed(2)}s`);
}
