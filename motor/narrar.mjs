// =====================================================================================
// Soap — MOTOR DE NARRAÇÃO POR IA (Google AI Studio Gemini 3.8 TTS + Google Cloud Chirp 3: HD)
// Suporta:
//   - Catálogo curado de 30 vozes estúdio em PT-BR (ambos provedores)
//   - Estilo/tom configurável + presets rápidos
//   - Modo "natural" (fala fluida) ou "timestamps" (alinhamento exato nos blocos [0:00–0:03])
//   - Exportação em WAV 48 kHz (-14 LUFS / -1.5 dBTP) e MP3 192 kbps
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { exigirFfmpeg } from './dependencias.mjs';
import { extrairFalasDoRoteiro } from './roteiro-parser.mjs';
import { normalizarVozWav, duracaoMidia } from './mixar.mjs';

export const VOZES_ESTUDIO = [
  { id: 'Puck', nome: 'Puck', genero: 'masculino', perfil: 'Animada e didática', categoria: 'Dinâmica' },
  { id: 'Charon', nome: 'Charon', genero: 'masculino', perfil: 'Informativa / documentário', categoria: 'Narrador' },
  { id: 'Fenrir', nome: 'Fenrir', genero: 'masculino', perfil: 'Empolgada / Shorts', categoria: 'Dinâmica' },
  { id: 'Kore', nome: 'Kore', genero: 'feminino', perfil: 'Firme e clara', categoria: 'Impacto' },
  { id: 'Aoede', nome: 'Aoede', genero: 'feminino', perfil: 'Leve e conversacional', categoria: 'Conversa' },
  { id: 'Zephyr', nome: 'Zephyr', genero: 'feminino', perfil: 'Brilhante e ágil', categoria: 'Dinâmica' },
  { id: 'Orus', nome: 'Orus', genero: 'masculino', perfil: 'Firme e segura', categoria: 'Impacto' },
  { id: 'Algenib', nome: 'Algenib', genero: 'masculino', perfil: 'Grave e marcante', categoria: 'Impacto' },
  { id: 'Sulafat', nome: 'Sulafat', genero: 'feminino', perfil: 'Calorosa / storytelling', categoria: 'Suave' },
  { id: 'Iapetus', nome: 'Iapetus', genero: 'masculino', perfil: 'Clara e direta', categoria: 'Conversa' },
  { id: 'Rasalgethi', nome: 'Rasalgethi', genero: 'masculino', perfil: 'Informativa equilibrada', categoria: 'Narrador' },
  { id: 'Sadaltager', nome: 'Sadaltager', genero: 'masculino', perfil: 'Especialista / técnica', categoria: 'Narrador' },
  { id: 'Gacrux', nome: 'Gacrux', genero: 'feminino', perfil: 'Madura e confiante', categoria: 'Narrador' },
  { id: 'Leda', nome: 'Leda', genero: 'feminino', perfil: 'Jovem e expressiva', categoria: 'Dinâmica' },
  { id: 'Callirrhoe', nome: 'Callirrhoe', genero: 'feminino', perfil: 'Descontraída', categoria: 'Conversa' },
  { id: 'Umbriel', nome: 'Umbriel', genero: 'masculino', perfil: 'Descontraída e natural', categoria: 'Conversa' },
  { id: 'Achird', nome: 'Achird', genero: 'masculino', perfil: 'Amigável', categoria: 'Conversa' },
  { id: 'Zubenelgenubi', nome: 'Zubenelgenubi', genero: 'masculino', perfil: 'Casual', categoria: 'Conversa' },
  { id: 'Autonoe', nome: 'Autonoe', genero: 'feminino', perfil: 'Brilhante', categoria: 'Dinâmica' },
  { id: 'Laomedeia', nome: 'Laomedeia', genero: 'feminino', perfil: 'Animada', categoria: 'Dinâmica' },
  { id: 'Sadachbia', nome: 'Sadachbia', genero: 'masculino', perfil: 'Viva e energética', categoria: 'Dinâmica' },
  { id: 'Erinome', nome: 'Erinome', genero: 'feminino', perfil: 'Clara', categoria: 'Conversa' },
  { id: 'Algieba', nome: 'Algieba', genero: 'masculino', perfil: 'Suave', categoria: 'Suave' },
  { id: 'Despina', nome: 'Despina', genero: 'feminino', perfil: 'Suave e fluida', categoria: 'Suave' },
  { id: 'Achernar', nome: 'Achernar', genero: 'feminino', perfil: 'Macia', categoria: 'Suave' },
  { id: 'Vindemiatrix', nome: 'Vindemiatrix', genero: 'feminino', perfil: 'Gentil', categoria: 'Suave' },
  { id: 'Enceladus', nome: 'Enceladus', genero: 'masculino', perfil: 'Intimista / sussurrada', categoria: 'Suave' },
  { id: 'Alnilam', nome: 'Alnilam', genero: 'masculino', perfil: 'Firme', categoria: 'Impacto' },
  { id: 'Schedar', nome: 'Schedar', genero: 'masculino', perfil: 'Constante e neutra', categoria: 'Narrador' },
  { id: 'Pulcherrima', nome: 'Pulcherrima', genero: 'feminino', perfil: 'Direta e assertiva', categoria: 'Impacto' },
];

export const PRESETS_ESTILO = [
  { id: 'didatico', rotulo: 'Didático animado', style: 'Brazilian Portuguese native speaker, upbeat, clear, engaging and didactic YouTube explainer tone, natural brisk rhythm, articulate pronunciation' },
  { id: 'shorts', rotulo: 'Energético (Shorts/Reels)', style: 'Brazilian Portuguese native speaker, energetic, fast-paced, punchy short-form video host tone, high clarity and enthusiasm' },
  { id: 'documentario', rotulo: 'Curiosidades / Documentário', style: 'Brazilian Portuguese native speaker, intriguing, calm, authoritative documentary narrator tone, clear articulation' },
  { id: 'storytelling', rotulo: 'Storytelling envolvente', style: 'Brazilian Portuguese native speaker, warm, expressive storytelling voice, natural pauses and emotional nuance' },
  { id: 'vendas', rotulo: 'Persuasivo / Vendas', style: 'Brazilian Portuguese native speaker, confident, persuasive, friendly commercial narrator tone' },
];

export function listarVozesCatalogo(provedor = 'ai-studio') {
  if (provedor === 'cloud-tts') {
    return VOZES_ESTUDIO.map((v) => ({
      ...v,
      id: `pt-BR-Chirp3-HD-${v.id}`,
      nomeCurto: v.nome,
      provedor: 'cloud-tts',
    }));
  }
  return VOZES_ESTUDIO.map((v) => ({ ...v, nomeCurto: v.nome, provedor: 'ai-studio' }));
}

export async function listarVozesCloudAoVivo(credencial, fetchImpl = fetch) {
  const url = credencial.tipo === 'api_key'
    ? `https://texttospeech.googleapis.com/v1/voices?languageCode=pt-BR&key=${encodeURIComponent(credencial.apiKey)}`
    : 'https://texttospeech.googleapis.com/v1/voices?languageCode=pt-BR';
  const headers = credencial.tipo === 'service_account' ? { Authorization: `Bearer ${credencial.accessToken}` } : {};
  const res = await fetchImpl(url, { headers });
  if (!res.ok) return listarVozesCatalogo('cloud-tts');
  const dados = await res.json().catch(() => ({}));
  const mapaCurado = new Map(VOZES_ESTUDIO.map((v) => [v.id.toLowerCase(), v]));
  const chirp = (dados.voices || [])
    .filter((v) => /^pt-BR-Chirp3-HD-/i.test(v.name))
    .map((v) => {
      const curto = v.name.replace(/^pt-BR-Chirp3-HD-/i, '');
      const ref = mapaCurado.get(curto.toLowerCase());
      return {
        id: v.name,
        nome: ref?.nome || curto,
        nomeCurto: curto,
        genero: v.ssmlGender === 'FEMALE' ? 'feminino' : 'masculino',
        perfil: ref?.perfil || 'Chirp 3: HD (pt-BR)',
        categoria: ref?.categoria || 'Chirp 3 HD',
        provedor: 'cloud-tts',
      };
    });
  return chirp.length ? chirp : listarVozesCatalogo('cloud-tts');
}

/**
 * Chama Google AI Studio (Gemini 3.8 Flash TTS / Flash-Lite TTS) e retorna Buffer WAV.
 */
export async function sintetizarAiStudio({ texto, voz = 'Puck', modelo = 'gemini-3.8-flash-tts', estilo = '', credencial, fetchImpl = fetch }) {
  const modeloValido = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'].includes(modelo)
    ? modelo
    : 'gemini-3.8-flash-tts';
  const styleText = String(estilo || PRESETS_ESTILO[0].style).trim();

  const body = {
    model: modeloValido,
    input: [{
      type: 'user_input',
      content: [{
        type: 'text',
        text: texto,
        annotations: [{
          type: 'speech_metadata',
          style: styleText,
        }],
      }],
    }],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [{ voice: String(voz || 'Puck').replace(/^pt-BR-Chirp3-HD-/i, '') }],
    },
  };

  const res = await fetchImpl('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'x-goog-api-key': credencial.apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    if (res.status === 429) {
      throw new Error('Limite diário/por minuto atingido no Google AI Studio (HTTP 429). Aguarde 1 minuto, troque para Flash-Lite TTS ou use o Google Cloud TTS.');
    }
    throw new Error(`Erro Google AI Studio (HTTP ${res.status}): ${errText.slice(0, 320)}`);
  }

  const data = await res.json();
  let ultimoAudio = null;
  for (const step of data.steps ?? []) {
    if (step.type === 'model_output') {
      for (const part of step.content ?? []) {
        if (part.type === 'audio' && part.data) ultimoAudio = part;
      }
    }
  }
  if (!ultimoAudio?.data) throw new Error('A resposta do Google AI Studio não trouxe áudio.');
  return Buffer.from(ultimoAudio.data, 'base64');
}

/**
 * Chama Google Cloud Text-to-Speech (Chirp 3: HD) e retorna Buffer WAV (LINEAR16 24kHz).
 * Para textos maiores que 4500 bytes, divide em partes seguras e concatena via ffmpeg.
 */
export async function sintetizarCloudTts({ texto, voz = 'pt-BR-Chirp3-HD-Puck', velocidade = 1.0, credencial, fetchImpl = fetch, ffmpegBin = exigirFfmpeg(), tmpDir }) {
  const voiceName = /^pt-BR-/i.test(voz) ? voz : `pt-BR-Chirp3-HD-${voz}`;
  const rate = Math.max(0.75, Math.min(1.35, Number(velocidade) || 1.0));
  const url = credencial.tipo === 'api_key'
    ? `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(credencial.apiKey)}`
    : 'https://texttospeech.googleapis.com/v1/text:synthesize';
  const headers = {
    'Content-Type': 'application/json',
    ...(credencial.tipo === 'service_account' ? { Authorization: `Bearer ${credencial.accessToken}` } : {}),
  };

  // Quebra em pedaços <= 4000 bytes (limite seguro do Cloud TTS é 5000 bytes)
  const frases = String(texto || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const lotes = [];
  let atual = '';
  for (const f of frases) {
    const prox = atual ? `${atual}\n${f}` : f;
    if (Buffer.byteLength(prox, 'utf8') > 4000 && atual) {
      lotes.push(atual);
      atual = f;
    } else {
      atual = prox;
    }
  }
  if (atual) lotes.push(atual);

  const buffers = [];
  for (const lote of lotes) {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        input: { text: lote },
        voice: { languageCode: 'pt-BR', name: voiceName },
        audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24000, speakingRate: rate },
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const msg = err?.error?.message || `HTTP ${res.status}`;
      throw new Error(`Erro Google Cloud TTS: ${msg}`);
    }
    const d = await res.json();
    if (!d.audioContent) throw new Error('Google Cloud TTS não retornou áudio.');
    buffers.push(Buffer.from(d.audioContent, 'base64'));
  }

  if (buffers.length === 1) return buffers[0];

  // Concatena múltiplos lotes WAV
  fs.mkdirSync(tmpDir, { recursive: true });
  const listaArq = path.join(tmpDir, '_cloud_concat.txt');
  const arqs = buffers.map((b, i) => {
    const p = path.join(tmpDir, `_cloud_p${i}.wav`);
    fs.writeFileSync(p, b);
    return p;
  });
  fs.writeFileSync(listaArq, arqs.map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'));
  const unido = path.join(tmpDir, '_cloud_unido.wav');
  const r = spawnSync(ffmpegBin, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', listaArq, '-c', 'copy', unido], { windowsHide: true, encoding: 'utf8' });
  const out = r.status === 0 ? fs.readFileSync(unido) : buffers[0];
  for (const p of [...arqs, listaArq, unido]) fs.rmSync(p, { force: true });
  return out;
}

/**
 * Alinha um WAV único contendo N blocos separados por pausas (<long pause>)
 * aos timestamps exatos [{ inicio, fim, texto }] do roteiro.
 * Se algum bloco exceder a janela da cena, aplica atempo sutil só naquele clipe.
 */
export function alinharWavAosTimestamps({ entradaWav, blocos, saidaWav, ffmpegBin = exigirFfmpeg(), tmpDir }) {
  // Garante 24kHz mono 16-bit PCM para análise precisa
  fs.mkdirSync(tmpDir, { recursive: true });
  const pcmWav = path.join(tmpDir, '_alinhar_24k.wav');
  const conv = spawnSync(ffmpegBin, [
    '-hide_banner', '-loglevel', 'error', '-y', '-i', entradaWav,
    '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', pcmWav,
  ], { windowsHide: true, encoding: 'utf8' });
  if (conv.status !== 0) throw new Error('Falha ao preparar áudio para alinhamento.');

  const buf = fs.readFileSync(pcmWav);
  const sr = 24000;
  let off = 12, dataOff = 0, dataSize = 0;
  while (off < buf.length - 8) {
    const id = buf.toString('ascii', off, off + 4);
    const sz = buf.readUInt32LE(off + 4);
    if (id === 'data') { dataOff = off + 8; dataSize = sz; break; }
    off += 8 + sz;
  }
  const totalSamples = Math.floor(dataSize / 2);
  const samples = new Int16Array(buf.buffer, buf.byteOffset + dataOff, totalSamples);
  const totalDur = totalSamples / sr;

  // Detecta pausas via silencedetect
  const sd = spawnSync(ffmpegBin, [
    '-hide_banner', '-i', pcmWav,
    '-af', 'silencedetect=noise=-35dB:d=0.22',
    '-f', 'null', '-',
  ], { windowsHide: true, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });

  const pausas = [];
  let sIni = null;
  for (const linha of String(sd.stderr || '').split(/\r?\n/)) {
    const m1 = linha.match(/silence_start:\s*([\d.]+)/);
    if (m1) sIni = Number(m1[1]);
    const m2 = linha.match(/silence_end:\s*([\d.]+)\s*\|\s*silence_duration:\s*([\d.]+)/);
    if (m2 && sIni !== null) {
      const fim = Number(m2[1]), dur = Number(m2[2]);
      if (sIni > 0.25 && fim < totalDur - 0.25) pausas.push({ inicio: sIni, fim, dur, meio: (sIni + fim) / 2 });
      sIni = null;
    }
  }

  const nCortes = blocos.length - 1;
  let cortes = [];
  if (nCortes <= 0) {
    cortes = [0, totalDur];
  } else {
    // Estima posição esperada de cada fronteira proporcional ao número de caracteres
    const pesos = blocos.map((b) => Math.max(10, b.texto.length));
    const somaPesos = pesos.reduce((a, b) => a + b, 0);
    let acum = 0;
    const alvos = [];
    for (let i = 0; i < nCortes; i++) {
      acum += pesos[i];
      alvos.push((acum / somaPesos) * totalDur);
    }

    // Escolhe para cada alvo a pausa candidata melhor (próxima e longa), garantindo ordem estritamente crescente
    const escolhidos = [];
    let minT = 0.3;
    for (let i = 0; i < nCortes; i++) {
      const alvo = alvos[i];
      const maxT = totalDur - 0.3 * (nCortes - i);
      const candidatas = pausas.filter((p) => p.meio > minT && p.meio < maxT);
      let melhor = null, melhorScore = Infinity;
      for (const p of candidatas) {
        const dist = Math.abs(p.meio - alvo) / Math.max(1, totalDur / blocos.length);
        const bonusDur = Math.min(0.6, p.dur) * 0.9;
        const score = dist - bonusDur;
        if (score < melhorScore) { melhorScore = score; melhor = p; }
      }
      const tCorte = melhor ? melhor.meio : Math.max(minT + 0.2, Math.min(maxT, alvo));
      escolhidos.push(tCorte);
      minT = tCorte + 0.35;
    }
    cortes = [0, ...escolhidos, totalDur];
  }

  const durFinal = Math.max(...blocos.map((b) => Number(b.fim) || 0));
  const outSamples = new Int16Array(Math.ceil(durFinal * sr));
  const thresh = Math.pow(10, -42 / 20) * 32768;
  const fadeLen = Math.floor(sr * 0.015);
  const relatorio = [];

  for (let i = 0; i < blocos.length; i++) {
    const sA = Math.max(0, Math.floor(cortes[i] * sr));
    const sB = Math.min(totalSamples - 1, Math.floor(cortes[i + 1] * sr));
    let first = sA; while (first < sB && Math.abs(samples[first]) < thresh) first++;
    let last = sB; while (last > first && Math.abs(samples[last]) < thresh) last--;
    const segStart = Math.max(sA, first - Math.floor(sr * 0.03));
    const segEnd = Math.min(sB, last + Math.floor(sr * 0.06));
    let segSamples = samples.slice(segStart, segEnd);
    let segDur = segSamples.length / sr;

    const slot = blocos[i];
    const slotDur = Math.max(0.5, (slot.fim ?? slot.inicio + 4) - (slot.inicio ?? 0));
    let fator = 1.0;

    // Se exceder a janela do bloco, acelera sutilmente apenas este bloco com atempo
    if (segDur > slotDur - 0.12 && segSamples.length > 0) {
      fator = Math.min(1.45, segDur / Math.max(0.3, slotDur - 0.18));
      const cIn = path.join(tmpDir, `_c${i}_in.wav`);
      const cOut = path.join(tmpDir, `_c${i}_out.wav`);
      gravarMonoWav24k(cIn, segSamples);
      spawnSync(ffmpegBin, [
        '-hide_banner', '-loglevel', 'error', '-y', '-i', cIn,
        '-af', `atempo=${fator.toFixed(4)}`, '-ar', String(sr), '-ac', '1', '-c:a', 'pcm_s16le', cOut,
      ], { windowsHide: true });
      if (fs.existsSync(cOut)) {
        const b2 = fs.readFileSync(cOut);
        segSamples = new Int16Array(b2.buffer, b2.byteOffset + 44, Math.floor((b2.length - 44) / 2));
        segDur = segSamples.length / sr;
      }
      fs.rmSync(cIn, { force: true });
      fs.rmSync(cOut, { force: true });
    }

    const margem = Math.max(0, slotDur - segDur);
    const leadIn = Math.min(0.18, margem * 0.35);
    const dstStart = Math.floor(((slot.inicio ?? 0) + leadIn) * sr);
    for (let j = 0; j < segSamples.length; j++) {
      let g = 1.0;
      if (j < fadeLen) g = j / fadeLen;
      else if (j > segSamples.length - fadeLen) g = (segSamples.length - j) / fadeLen;
      const idx = dstStart + j;
      if (idx >= 0 && idx < outSamples.length) outSamples[idx] = Math.round(segSamples[j] * g);
    }
    relatorio.push({ id: slot.id, inicio: slot.inicio, fim: slot.fim, falaDur: +segDur.toFixed(2), fator: +fator.toFixed(2) });
  }

  gravarMonoWav24k(saidaWav, outSamples);
  fs.rmSync(pcmWav, { force: true });
  return { duracao: durFinal, blocos: relatorio };
}

function gravarMonoWav24k(arquivo, int16Arr) {
  const sr = 24000;
  const bytes = Buffer.from(int16Arr.buffer, int16Arr.byteOffset, int16Arr.byteLength);
  const hdr = Buffer.alloc(44);
  hdr.write('RIFF', 0);
  hdr.writeUInt32LE(36 + bytes.length, 4);
  hdr.write('WAVE', 8);
  hdr.write('fmt ', 12);
  hdr.writeUInt32LE(16, 16);
  hdr.writeUInt16LE(1, 20);
  hdr.writeUInt16LE(1, 22);
  hdr.writeUInt32LE(sr, 24);
  hdr.writeUInt32LE(sr * 2, 28);
  hdr.writeUInt16LE(2, 32);
  hdr.writeUInt16LE(16, 34);
  hdr.write('data', 36);
  hdr.writeUInt32LE(bytes.length, 40);
  fs.writeFileSync(arquivo, Buffer.concat([hdr, bytes]));
}

/**
 * Orquestra a geração completa de uma narração:
 * extração limpa de falas -> síntese (AI Studio ou Cloud TTS) -> alinhamento opcional -> normalização (-14 LUFS) -> WAV + MP3.
 */
export async function gerarNarracaoCompleta({
  texto,
  provedor = 'ai-studio',
  modelo = 'gemini-3.8-flash-tts',
  voz = 'Puck',
  estilo = '',
  velocidade = 1.0,
  modoTempo = 'natural', // 'natural' | 'timestamps'
  credencial,
  pastaSaida,
  fetchImpl = fetch,
  ffmpegBin = exigirFfmpeg(),
  aoEtapa = () => {},
}) {
  const parsed = extrairFalasDoRoteiro(texto);
  if (!parsed.textoFalado) throw new Error('Nenhuma fala encontrada no texto informado.');

  const usarTimestamps = modoTempo === 'timestamps' && parsed.temTimestamps && parsed.blocos.length > 0;
  const trab = path.join(pastaSaida, 'trabalho');
  fs.mkdirSync(trab, { recursive: true });
  const wavBruto = path.join(trab, 'narracao-bruta.wav');
  const wavAlinhado = path.join(trab, 'narracao-alinhada.wav');
  const wavFinal = path.join(pastaSaida, 'narracao.wav');
  const mp3Final = path.join(pastaSaida, 'narracao.mp3');

  aoEtapa('Sintetizando voz…');
  let textoSintese = parsed.textoFalado;
  if (provedor === 'ai-studio' && usarTimestamps && parsed.blocos.length > 1) {
    textoSintese = parsed.blocos.map((b) => b.texto).join(' <long pause> ');
  }

  let audioBuf;
  if (provedor === 'cloud-tts') {
    audioBuf = await sintetizarCloudTts({ texto: textoSintese, voz, velocidade, credencial, fetchImpl, ffmpegBin, tmpDir: trab });
  } else {
    audioBuf = await sintetizarAiStudio({ texto: textoSintese, voz, modelo, estilo, credencial, fetchImpl });
  }
  fs.writeFileSync(wavBruto, audioBuf);

  let entradaNorm = wavBruto;
  let alinhamento = null;

  // Se AI Studio e velocidade != 1.0 no modo natural, aplica atempo limpo
  if (provedor === 'ai-studio' && !usarTimestamps && Math.abs((Number(velocidade) || 1) - 1) > 0.02) {
    const vel = Math.max(0.75, Math.min(1.35, Number(velocidade)));
    const wavVel = path.join(trab, 'narracao-vel.wav');
    spawnSync(ffmpegBin, ['-hide_banner', '-loglevel', 'error', '-y', '-i', wavBruto, '-af', `atempo=${vel.toFixed(3)}`, wavVel], { windowsHide: true });
    if (fs.existsSync(wavVel)) entradaNorm = wavVel;
  }

  if (usarTimestamps) {
    aoEtapa('Alinhando blocos nos tempos do roteiro…');
    alinhamento = alinharWavAosTimestamps({ entradaWav: wavBruto, blocos: parsed.blocos, saidaWav: wavAlinhado, ffmpegBin, tmpDir: trab });
    entradaNorm = wavAlinhado;
  }

  aoEtapa('Normalizando em -14 LUFS e exportando WAV + MP3…');
  const med = normalizarVozWav({ entradaWav: entradaNorm, saidaWav: wavFinal, saidaMp3: mp3Final, ffmpegBin });
  const dur = duracaoMidia(ffmpegBin, wavFinal);

  return {
    wavFinal,
    mp3Final,
    duracao: +dur.toFixed(2),
    lufs: Number(med.input_i),
    truePeak: Number(med.input_tp),
    modoTempo: usarTimestamps ? 'timestamps' : 'natural',
    blocos: parsed.blocos.length,
    alinhamento,
  };
}
