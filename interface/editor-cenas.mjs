// =====================================================================================
// VolktraEditor — EDITOR DE CENAS (linha do tempo do VÍDEO ANIMADO, sem o Claude)
// O vídeo animado é uma lista de cenas no edicao.json. Esta tela mostra as cenas numa linha do tempo e deixa mudar textos,
// duração, transição e a ordem, apagar/dividir/duplicar, e ver como fica ANTES de gerar (um quadro ou 10 s). "Aplicar e gerar"
// grava no edicao.json e roda o animado.mjs, que só desenha de novo os pedaços de 5 s cujas cenas mudaram (render incremental).
//   GET  /api/projetos/<id>/cenas                 estado: cenas, carimbos, sons, tempos, palavras, transições, job
//   POST /api/projetos/<id>/cenas/estimar          { cenas, carimbos, sons } → tempos de cada cena + quantos pedaços mudam + segundos
//   POST /api/projetos/<id>/cenas/quadro           { cenas, ..., t } → um quadro (trabalho\quadro-<t>.jpg) desenhado com as mudanças
//   POST /api/projetos/<id>/cenas/previa           { cenas, ..., de } → 10 s desenhados (sem legenda/música; com a narração) — job
//   POST /api/projetos/<id>/cenas/aplicar          { cenas, carimbos, sons } → grava e gera o vídeo — job
//   GET  /api/projetos/<id>/cenas/job              andamento ({ tipo, rodando, etapa, erro, pronto, arquivo })
//   GET  /api/projetos/<id>/cenas/arquivo?n=...    imagem/vídeo de prévia (só de trabalho\, só quadro-*.jpg e previa-10s.mp4)
// As mudanças ficam em trabalho\edicao-editor.json (o animado.mjs aceita --config) até o usuário aplicar.
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { mixarTresPistas, reconstruirEfeitosWav, duracaoMidia } from '../motor/mixar.mjs';
import { EFEITOS } from '../motor/efeitos.mjs';
import { lerBiblioteca } from '../motor/sons.mjs';

const lerJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch { return null; } };
const ARQ_RASCUNHO = 'trabalho/edicao-editor.json';

function lerPicosWav(arquivo, barras = 280) {
  if (!arquivo || !fs.existsSync(arquivo)) return [];
  try {
    const buf = fs.readFileSync(arquivo);
    const ch = buf.readUInt16LE(22) || 1;
    const bps = buf.readUInt16LE(34) || 16;
    if (bps !== 16) return [];
    let off = 12, dataOff = 0, dataSize = 0;
    while (off < buf.length - 8) {
      const id = buf.toString('ascii', off, off + 4);
      const sz = buf.readUInt32LE(off + 4);
      if (id === 'data') { dataOff = off + 8; dataSize = sz; break; }
      off += 8 + sz;
    }
    if (!dataOff || !dataSize) return [];
    const frames = Math.floor(dataSize / (2 * ch));
    const passo = Math.max(1, Math.floor(frames / barras));
    const picos = [];
    for (let b = 0; b < barras; b++) {
      const ini = b * passo;
      const fim = Math.min(frames, ini + passo);
      let mx = 0;
      const salto = Math.max(1, Math.floor((fim - ini) / 64));
      for (let i = ini; i < fim; i += salto) {
        const idx = dataOff + i * 2 * ch;
        if (idx + 2 > buf.length) break;
        const v = Math.abs(buf.readInt16LE(idx));
        if (v > mx) mx = v;
      }
      picos.push(Math.round((mx / 32768) * 100));
    }
    return picos;
  } catch {
    return [];
  }
}

function normalizarAudioEditor(cfg, stems, dur) {
  const d = Math.max(1, Number(dur) || 1);
  const ae = cfg.audioEditor && typeof cfg.audioEditor === 'object' ? cfg.audioEditor : {};
  const musVol = Number.isFinite(Number(ae.musica?.volume)) ? Number(ae.musica.volume) : Number(cfg.musicaVolume?.normal ?? (stems.narracao ? 0.30 : 0.40));
  const narrVol = Number.isFinite(Number(ae.narracao?.volume)) ? Number(ae.narracao.volume) : 1.0;
  const sfxVol = Number.isFinite(Number(ae.efeitos?.volume)) ? Number(ae.efeitos.volume) : (stems.narracao ? 0.55 : 1.0);
  const clipPadrao = (id, durClip, fadeOut = 0.05) => [{ id, inicio: 0, origemDe: 0, origemAte: +durClip.toFixed(2), volume: 1, fadeIn: 0.05, fadeOut }];
  return {
    musica: {
      volume: musVol,
      mudo: Boolean(ae.musica?.mudo),
      ducking: ae.musica?.ducking !== undefined ? Boolean(ae.musica.ducking) : Boolean(stems.narracao),
      clips: Array.isArray(ae.musica?.clips) ? ae.musica.clips : (stems.musica ? clipPadrao('m1', Math.min(d, stems.durMusica || d), 1.5) : []),
    },
    narracao: {
      volume: narrVol,
      mudo: Boolean(ae.narracao?.mudo),
      clips: Array.isArray(ae.narracao?.clips) ? ae.narracao.clips : (stems.narracao ? clipPadrao('n1', Math.min(d, stems.durNarracao || d), 0.05) : []),
    },
    efeitos: {
      volume: sfxVol,
      mudo: Boolean(ae.efeitos?.mudo),
    },
  };
}

export function criarEditorCenas({ RAIZ, pastaDoProjeto, ffmpeg, enviarArquivo, editorClaude, log = () => {} }) {
  const jobs = new Map();
  const MOTOR = path.join(RAIZ, 'motor', 'animado.mjs');

  function abrir(id) {
    const P = pastaDoProjeto(id);
    const cfg = lerJson(path.join(P, 'edicao.json'));
    if (!cfg) throw Object.assign(new Error('Esse vídeo ainda não foi montado.'), { status: 404 });
    const ehExplainer = cfg.tipo === 'explainer';
    if (!ehExplainer && (cfg.tipo !== 'animado' || !Array.isArray(cfg.cenas))) {
      throw Object.assign(new Error('O Editor de cenas serve para vídeos animados ou Explainer.'), { status: 400 });
    }
    return { P, cfg, ehExplainer };
  }
  const ocupadoPeloClaude = (id) => ['editando', 'na-fila'].includes(editorClaude.status(id));

  // roda o animado.mjs e devolve { codigo, saida }; aoLer recebe cada linha (andamento)
  function rodar(P, args, aoLer = () => {}, guardar = null) {
    return new Promise((ok) => {
      const p = spawn(process.execPath, [MOTOR, '--pasta', P, ...args], { cwd: RAIZ, windowsHide: true });
      if (guardar) guardar(p);
      let saida = '', resto = '';
      const ler = (b) => { saida = (saida + b).slice(-20000); resto += b; const ls = resto.split(/\r?\n/); resto = ls.pop(); ls.forEach(aoLer); };
      p.stdout.on('data', ler); p.stderr.on('data', ler);
      p.on('close', (codigo) => ok({ codigo, saida }));
      p.on('error', (e) => ok({ codigo: -1, saida: e.message }));
    });
  }
  const erroDe = (saida) => saida.trim().split('\n').filter((l) => l.trim() && !/Warning|^\s*at /.test(l)).slice(-3).join(' ').slice(0, 400) || 'falhou';

  /** cfg com as mudanças da tela (cenas, carimbos, sons e audioEditor) */
  function comMudancas(cfg, d) {
    const novo = { ...cfg };
    if (Array.isArray(d?.cenas)) {
      if (!d.cenas.length) throw new Error('O vídeo precisa de pelo menos uma cena.');
      novo.cenas = d.cenas.map((c) => {
        if (!c || typeof c !== 'object' || !c.tipo) throw new Error('Tem uma cena sem "tipo".');
        const { _id, ...resto } = c; // _id = só da tela
        return resto;
      });
    }
    if (Array.isArray(d?.carimbos)) novo.carimbos = d.carimbos;
    if (Array.isArray(d?.sons)) novo.sons = d.sons;
    if (d?.audioEditor && typeof d.audioEditor === 'object') novo.audioEditor = d.audioEditor;
    return novo;
  }
  function resolverCaminhosStems(P, cfg) {
    const trab = path.join(P, 'trabalho');
    const mus = path.join(trab, 'musica.wav');
    const sfx = path.join(trab, 'efeitos.wav');
    const narrCand = [
      path.join(trab, 'narracao.wav'),
      cfg.narracao ? path.join(P, cfg.narracao) : null,
      path.join(P, 'narracao.wav'),
    ].find((f) => f && fs.existsSync(f)) || null;
    return {
      musica: fs.existsSync(mus) ? mus : null,
      efeitos: fs.existsSync(sfx) ? sfx : null,
      narracao: narrCand,
    };
  }
  function soAudioMudou(antigo, novo) {
    const limparCenas = (arr) => (arr || []).map(({ _id, ...r }) => r);
    const visualIgual = JSON.stringify(limparCenas(antigo.cenas)) === JSON.stringify(limparCenas(novo.cenas))
      && JSON.stringify(antigo.carimbos || []) === JSON.stringify(novo.carimbos || []);
    const audioMudou = JSON.stringify(antigo.sons || []) !== JSON.stringify(novo.sons || [])
      || JSON.stringify(antigo.audioEditor || null) !== JSON.stringify(novo.audioEditor || null);
    return visualIgual && audioMudou;
  }
  function gravarRascunho(P, cfg, d) {
    const novo = comMudancas(cfg, d);
    fs.mkdirSync(path.join(P, 'trabalho'), { recursive: true });
    fs.writeFileSync(path.join(P, ARQ_RASCUNHO), JSON.stringify(novo, null, 1));
    return novo;
  }
  async function estimativa(P, args = []) {
    const r = await rodar(P, [...args, '--estimar']);
    const linha = r.saida.split(/\r?\n/).find((l) => l.startsWith('ESTIMATIVA '));
    if (r.codigo !== 0 || !linha) throw new Error(erroDe(r.saida));
    return JSON.parse(linha.slice(11));
  }

  async function estado(id) {
    const { P, cfg, ehExplainer } = abrir(id);
    const saida = path.join(P, 'video_editado.mp4');
    let est = null, erroEst = null;
    if (!ehExplainer) {
      try { est = await estimativa(P); } catch (e) { erroEst = e.message; }
    }
    const narrIni = cfg.narracao ? (cfg.narracaoInicio ?? 0.25) : 0;
    const palavras = cfg.narracao ? (lerJson(path.join(P, cfg.palavras || 'palavras.json'))?.palavras || []).map((w, i) => {
      let c = (cfg.correcoes || {})[i]; if (typeof c === 'string') c = { w: c };
      return { w: c?.w ?? w.w, t0: +((c?.t0 ?? w.t0) + narrIni).toFixed(3), t1: +((c?.t1 ?? w.t1 ?? w.t0 + 0.3) + narrIni).toFixed(3) };
    }).filter((w) => w.w) : [];
    const materiais = (() => { try { return fs.readdirSync(path.join(P, 'materiais')).filter((f) => /\.(png|jpe?g|webp|gif|svg|mp4|mov|webm|m4v)$/i.test(f)).map((f) => 'materiais/' + f); } catch { return []; } })();
    const camStems = resolverCaminhosStems(P, cfg);
    const ff = ffmpeg();
    const durVideo = fs.existsSync(saida) ? duracaoMidia(ff, saida) : (est?.duracao || 0);
    const stemsInfo = {
      musica: Boolean(camStems.musica),
      efeitos: Boolean(camStems.efeitos) || Array.isArray(cfg.sons),
      narracao: Boolean(camStems.narracao),
      durMusica: camStems.musica ? duracaoMidia(ff, camStems.musica) : 0,
      durNarracao: camStems.narracao ? duracaoMidia(ff, camStems.narracao) : 0,
      duracao: durVideo || est?.duracao || 0,
    };
    const audioEditor = normalizarAudioEditor(cfg, stemsInfo, stemsInfo.duracao);
    const efeitosDisponiveis = [
      ...Object.keys(EFEITOS),
      ...lerBiblioteca().filter((s) => s.tipo === 'efeito').map((s) => s.id),
    ];
    return {
      cenas: Array.isArray(cfg.cenas) ? cfg.cenas : [], carimbos: cfg.carimbos || [], sons: cfg.sons || [], estilo: cfg.estiloExplainer || cfg.estilo || 'padrao', transicaoGeral: cfg.transicao || null,
      tipo: cfg.tipo || 'animado',
      horizontal: cfg.orientacao === 'horizontal', narracao: !!cfg.narracao || stemsInfo.narracao, progresso: !!cfg.progresso,
      estimativa: est, erroEstimativa: erroEst, palavras, materiais,
      stems: stemsInfo, audioEditor, efeitosDisponiveis,
      video: fs.existsSync(saida) ? `/projetos/${id}/video_editado.mp4?v=${Math.round(fs.statSync(saida).mtimeMs)}` : null,
      job: estadoJob(id),
    };
  }

  function travar(id) {
    if (jobs.get(id)?.rodando) throw new Error('Já estou gerando esse vídeo (ou uma prévia dele). Espere terminar.');
    if (ocupadoPeloClaude(id)) throw new Error('O Claude está editando esse vídeo agora. Espere terminar.');
  }
  function novoJob(id, tipo) {
    const j = { tipo, rodando: true, etapa: 'Começando…', erro: null, pronto: false, arquivo: null, proc: null, inicio: Date.now() };
    jobs.set(id, j);
    return j;
  }
  // linhas do animado.mjs → frase curta para a tela
  function andamento(j, l) {
    let m;
    if ((m = l.match(/Desenhando (\d+) de (\d+) pedaços/))) j.etapa = `Desenhando ${m[1]} de ${m[2]} pedaços de 5 s (o resto não mudou)`;
    else if ((m = l.match(/pedaço \d+\/\d+ pronto \((\d+)\/(\d+), .*faltam ~(\d+) s/))) j.etapa = `Desenhando: ${m[1]} de ${m[2]} pedaços · falta ~${m[3]} s`;
    else if (/conferência achou diferença/.test(l)) j.etapa = 'A conferência achou diferença: desenhando o vídeo todo';
    else if (/2\/3 Montando/.test(l)) j.etapa = 'Montando o vídeo';
    else if (/3\/3/.test(l)) j.etapa = 'Música, efeitos, narração e legenda';
    else if ((m = l.match(/Trecho .*: (\d+) quadros(?: \((\d+) aproveitados)?/))) j.etapa = m[2] ? `Desenhando a prévia (${m[2]} de ${m[1]} quadros já estavam prontos)` : `Desenhando a prévia (${m[1]} quadros)`;
    else if (/Tirando os quadros/.test(l)) j.etapa = 'Lendo o vídeo de uma cena';
  }

  async function quadro(id, d) {
    travar(id);
    const { P, cfg } = abrir(id);
    gravarRascunho(P, cfg, d);
    const t = Math.max(0, +(+d.t || 0).toFixed(2));
    const j = novoJob(id, 'quadro'); j.etapa = 'Desenhando o quadro';
    const r = await rodar(P, ['--config', ARQ_RASCUNHO, '--t', String(t)], () => {}, (p) => (j.proc = p));
    j.rodando = false; j.proc = null;
    const arq = `quadro-${t}.jpg`;
    if (r.codigo !== 0 || !fs.existsSync(path.join(P, 'trabalho', arq))) { j.erro = erroDe(r.saida); throw new Error(j.erro); }
    j.pronto = true; j.arquivo = arq;
    return { arquivo: `/api/projetos/${id}/cenas/arquivo?n=${encodeURIComponent(arq)}&v=${Date.now()}` };
  }

  function previa(id, d) {
    travar(id);
    const { P, cfg } = abrir(id);
    const novo = gravarRascunho(P, cfg, d);
    const de = Math.max(0, +(+d.de || 0).toFixed(2)), ate = +(de + 10).toFixed(2);
    const j = novoJob(id, 'previa'); j.etapa = 'Preparando a prévia';
    const mudo = path.join(P, 'trabalho', 'previa-10s-mudo.mp4'), final = path.join(P, 'trabalho', 'previa-10s.mp4');
    (async () => {
      const r = await rodar(P, ['--config', ARQ_RASCUNHO, '--trecho', `${de}-${ate}`, '--saida', 'trabalho/previa-10s-mudo.mp4'], (l) => andamento(j, l), (p) => (j.proc = p));
      j.proc = null;
      if (r.codigo !== 0 || !fs.existsSync(mudo)) { j.rodando = false; j.erro = erroDe(r.saida); return; }
      // a narração junto (a música e os efeitos só entram no vídeo de verdade)
      const narr = novo.narracao && path.join(P, novo.narracao), ini = novo.narracao ? (novo.narracaoInicio ?? 0.25) : 0;
      try { fs.rmSync(final, { force: true }); } catch { }
      if (narr && fs.existsSync(narr)) {
        const desloc = de - ini; // narração começa em "ini" no vídeo
        const entrada = desloc >= 0 ? ['-ss', String(desloc), '-i', narr] : ['-i', narr];
        const filtro = desloc < 0 ? ['-af', `adelay=${Math.round(-desloc * 1000)}:all=1`] : [];
        await new Promise((ok) => { const p = spawn(ffmpeg(), ['-hide_banner', '-loglevel', 'error', '-y', '-i', mudo, ...entrada, '-map', '0:v', '-map', '1:a', ...filtro, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-t', '10', final], { windowsHide: true }); p.on('close', ok); p.on('error', ok); });
      }
      if (!fs.existsSync(final)) fs.copyFileSync(mudo, final);
      j.rodando = false; j.pronto = true; j.etapa = 'Prévia pronta'; j.arquivo = 'previa-10s.mp4';
    })();
    return estadoJob(id);
  }

  function aplicar(id, d) {
    travar(id);
    const { P, cfg } = abrir(id);
    const novo = comMudancas(cfg, d);
    const saida = path.join(P, 'video_editado.mp4');
    const apenasAudio = soAudioMudou(cfg, novo) && fs.existsSync(saida);
    // guarda a versão de antes (dá para voltar à mão) e grava
    try { fs.mkdirSync(path.join(P, 'trabalho'), { recursive: true }); fs.writeFileSync(path.join(P, 'trabalho', 'edicao-antes-do-editor.json'), JSON.stringify(cfg, null, 1)); } catch { }
    fs.writeFileSync(path.join(P, 'edicao.json'), JSON.stringify(novo, null, 1));
    const j = novoJob(id, 'aplicar');
    if (apenasAudio) {
      j.etapa = 'Remixando 3 pistas de áudio (-14 LUFS)…';
      (async () => {
        try {
          const trab = path.join(P, 'trabalho');
          const ff = ffmpeg();
          const backup = path.join(trab, 'video_sem_narracao.mp4');
          const videoFonte = fs.existsSync(backup) ? backup : saida;
          const dur = duracaoMidia(ff, videoFonte);
          const cam = resolverCaminhosStems(P, novo);
          const sfxWav = path.join(trab, 'efeitos.wav');
          reconstruirEfeitosWav({ sons: novo.sons || [], duracao: dur, volumeEfeitos: novo.volumeEfeitos ?? 0.45, saidaWav: sfxWav });
          const r = mixarTresPistas({
            duracao: dur,
            narracaoWav: cam.narracao,
            musicaWav: cam.musica,
            efeitosWav: sfxWav,
            videoEntrada: videoFonte,
            videoSaida: saida,
            trabalhoDir: trab,
            audioEditor: novo.audioEditor || null,
            ffmpegBin: ff,
          });
          j.rodando = false; j.pronto = true;
          j.etapa = `Pronto em ${Math.max(1, Math.round((Date.now() - j.inicio) / 1000))} s (áudio ${r.lufs.toFixed(1)} LUFS)`;
          log(`Editor de cenas ${id}: remixagem rápida concluída (${r.lufs.toFixed(2)} LUFS)`);
        } catch (e) {
          j.rodando = false; j.erro = e.message || 'Falha na remixagem de áudio';
          log(`Editor de cenas ${id}: remixagem falhou (${j.erro})`);
        }
      })();
      return estadoJob(id);
    }
    (async () => {
      const r = await rodar(P, [], (l) => andamento(j, l), (p) => (j.proc = p));
      j.proc = null; j.rodando = false;
      if (r.codigo !== 0) { j.erro = erroDe(r.saida); log(`Editor de cenas ${id}: falhou`); return; }
      j.pronto = true; j.etapa = `Pronto em ${Math.round((Date.now() - j.inicio) / 1000)} s`; log(`Editor de cenas ${id}: vídeo gerado`);
    })();
    return estadoJob(id);
  }
  function cancelar(id) {
    const j = jobs.get(id);
    if (!j?.rodando || !j.proc) return { ok: false };
    try { spawn('taskkill', ['/pid', String(j.proc.pid), '/T', '/F'], { windowsHide: true }); } catch { try { j.proc.kill(); } catch { } }
    j.rodando = false; j.erro = 'Cancelado'; return { ok: true };
  }
  function estadoJob(id) {
    const j = jobs.get(id);
    return j ? { tipo: j.tipo, rodando: j.rodando, etapa: j.etapa, erro: j.erro, pronto: j.pronto, segundos: Math.round((Date.now() - j.inicio) / 1000),
      arquivo: j.arquivo ? `/api/projetos/${id}/cenas/arquivo?n=${encodeURIComponent(j.arquivo)}&v=${j.inicio}` : null } : null;
  }

  async function rotas(req, res, rota, url, { json, lerCorpo, slug }) {
    const mStem = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/cenas\/stems\/(musica|efeitos|narracao)$/);
    if (mStem && req.method === 'GET') {
      try {
        const { P, cfg } = abrir(slug(mStem[1]));
        const cam = resolverCaminhosStems(P, cfg);
        const arq = cam[mStem[2]];
        if (!arq || !fs.existsSync(arq)) { json(res, 404, { erro: `Faixa ${mStem[2]} não encontrada.` }); return true; }
        await enviarArquivo(req, res, arq); return true;
      } catch (e) { json(res, e.status || 400, { erro: e.message }); return true; }
    }
    const m = rota.match(/^\/api\/projetos\/([a-z0-9-]+)\/cenas(?:\/(estimar|quadro|previa|aplicar|job|cancelar|arquivo|audio-picos))?$/);
    if (!m) return false;
    const id = slug(m[1]);
    const corpo = async () => JSON.parse((await lerCorpo(req, 20_000_000)) || '{}');
    try {
      if (!m[2] && req.method === 'GET') { json(res, 200, await estado(id)); return true; }
      if (m[2] === 'audio-picos' && req.method === 'GET') {
        const { P, cfg } = abrir(id);
        const cam = resolverCaminhosStems(P, cfg);
        json(res, 200, {
          musica: lerPicosWav(cam.musica, 280),
          narracao: lerPicosWav(cam.narracao, 280),
        });
        return true;
      }
      if (m[2] === 'estimar' && req.method === 'POST') {
        const { P, cfg } = abrir(id); gravarRascunho(P, cfg, await corpo());
        json(res, 200, await estimativa(P, ['--config', ARQ_RASCUNHO])); return true;
      }
      if (m[2] === 'quadro' && req.method === 'POST') { json(res, 200, await quadro(id, await corpo())); return true; }
      if (m[2] === 'previa' && req.method === 'POST') { json(res, 200, previa(id, await corpo())); return true; }
      if (m[2] === 'aplicar' && req.method === 'POST') { json(res, 200, aplicar(id, await corpo())); return true; }
      if (m[2] === 'cancelar' && req.method === 'POST') { json(res, 200, cancelar(id)); return true; }
      if (m[2] === 'job' && req.method === 'GET') { json(res, 200, estadoJob(id) || { rodando: false }); return true; }
      if (m[2] === 'arquivo' && req.method === 'GET') {
        const n = path.basename(String(url.searchParams.get('n') || ''));
        if (!/^(quadro-[\d.]+\.jpg|previa-10s\.mp4)$/.test(n)) { json(res, 404, { erro: 'não achei' }); return true; }
        const f = path.join(pastaDoProjeto(id), 'trabalho', n);
        if (!fs.existsSync(f)) { json(res, 404, { erro: 'não achei' }); return true; }
        await enviarArquivo(req, res, f); return true;
      }
    } catch (e) { json(res, e.status || 400, { erro: e.message }); return true; }
    return false;
  }
  return { rotas, ocupado: () => [...jobs.values()].some((j) => j.rodando && j.tipo === 'aplicar'), rodandoEm: (id) => !!jobs.get(id)?.rodando };
}
