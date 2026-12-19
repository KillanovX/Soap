// =====================================================================================
// Soap — GERENCIADOR DE NARRAÇÕES GERADAS (menu "Áudio > Gerar narração")
// Pasta: projetos\narracoes\<id>\ (narracao.wav, narracao.mp3, meta.json, trabalho\)
// Amostras em cache: projetos\narracoes\_amostras\<provedor>-<voz>.mp3 (evita gastar cota)
// Rotas:
//   GET    /api/narracoes/vozes?provedor=ai-studio|cloud-tts
//   POST   /api/narracoes/amostra              { provedor, voz, modelo? } -> URL da amostra
//   GET    /api/narracoes                      lista narrações geradas
//   POST   /api/narracoes/gerar                inicia job de geração -> { jobId }
//   GET    /api/narracoes/job/<jobId>          status do job
//   GET    /api/narracoes/<id>/audio?formato=mp3|wav
//   DELETE /api/narracoes/<id>/apagar          exclui narração
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { RAIZ, exigirFfmpeg } from '../motor/dependencias.mjs';
import {
  PRESETS_ESTILO,
  listarVozesCatalogo,
  listarVozesCloudAoVivo,
  sintetizarAiStudio,
  sintetizarCloudTts,
  gerarNarracaoCompleta,
} from '../motor/narrar.mjs';
import { normalizarVozWav } from '../motor/mixar.mjs';

export const PASTA_NARRACOES_PADRAO = path.join(RAIZ, 'projetos', 'narracoes');
const FRASE_AMOSTRA = 'Olá! Esta é uma prévia da minha voz pronta para narrar seus vídeos no Soap.';

const slug = (t) => String(t || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 44);

export function criarGerenciadorNarracoes({
  pasta = PASTA_NARRACOES_PADRAO,
  chavesApi,
  enviarArquivo,
  fetchImpl = fetch,
  ffmpegBin = null,
} = {}) {
  const jobs = new Map();
  const pastaAmostras = path.join(pasta, '_amostras');
  const getFfmpeg = () => ffmpegBin || exigirFfmpeg();

  const arqAmostra = (provedor, voz) => path.join(pastaAmostras, `${slug(provedor)}-${slug(voz)}.mp3`);
  const pastaDe = (id) => path.join(pasta, slug(id));

  function lerMeta(id) {
    const s = slug(id);
    if (!s || s.startsWith('_')) return null;
    try {
      const m = JSON.parse(fs.readFileSync(path.join(pastaDe(s), 'meta.json'), 'utf8'));
      return { ...m, id: s };
    } catch {
      return null;
    }
  }

  function listar() {
    if (!fs.existsSync(pasta)) return [];
    return fs.readdirSync(pasta, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith('_'))
      .map((d) => lerMeta(d.name))
      .filter(Boolean)
      .sort((a, b) => String(b.criado || '').localeCompare(String(a.criado || '')));
  }

  function copiarParaProjeto(id, pastaDestino) {
    const meta = lerMeta(id);
    if (!meta) throw new Error('Narração gerada não encontrada.');
    const origem = path.join(pastaDe(meta.id), 'narracao.wav');
    if (!fs.existsSync(origem)) throw new Error('Arquivo WAV da narração gerada não encontrado.');
    const destino = path.join(pastaDestino, 'narracao.wav');
    fs.copyFileSync(origem, destino);
    // Também já guarda uma cópia do stem puro em trabalho\narracao.wav
    const trab = path.join(pastaDestino, 'trabalho');
    fs.mkdirSync(trab, { recursive: true });
    fs.copyFileSync(origem, path.join(trab, 'narracao.wav'));
    return { arquivo: 'narracao.wav', meta };
  }

  function apagar(id) {
    const s = slug(id);
    if (!s || s.startsWith('_')) return false;
    const dir = pastaDe(s);
    if (!fs.existsSync(dir)) return false;
    fs.rmSync(dir, { recursive: true, force: true });
    return true;
  }

  async function listarVozes(provedor = 'ai-studio') {
    let vozes;
    if (provedor === 'cloud-tts') {
      try {
        const cred = await chavesApi.obterCredencial('cloud-tts');
        vozes = await listarVozesCloudAoVivo(cred, fetchImpl);
      } catch {
        vozes = listarVozesCatalogo('cloud-tts');
      }
    } else {
      vozes = listarVozesCatalogo('ai-studio');
    }
    return {
      provedor,
      presetsEstilo: PRESETS_ESTILO,
      vozes: vozes.map((v) => ({
        ...v,
        temAmostra: fs.existsSync(arqAmostra(provedor, v.id)),
        urlAmostra: fs.existsSync(arqAmostra(provedor, v.id))
          ? `/api/narracoes/amostra/${encodeURIComponent(provedor)}/${encodeURIComponent(v.id)}`
          : null,
      })),
    };
  }

  async function gerarOuObterAmostra({ provedor = 'ai-studio', voz = 'Puck', modelo = 'gemini-3.8-flash-tts' }) {
    const mp3 = arqAmostra(provedor, voz);
    const url = `/api/narracoes/amostra/${encodeURIComponent(provedor)}/${encodeURIComponent(voz)}`;
    if (fs.existsSync(mp3)) return { ok: true, cache: true, url };

    const cred = await chavesApi.obterCredencial(provedor);
    fs.mkdirSync(pastaAmostras, { recursive: true });
    const tmpWav = mp3 + '.raw.wav';
    const normWav = mp3 + '.norm.wav';
    try {
      const buf = provedor === 'cloud-tts'
        ? await sintetizarCloudTts({ texto: FRASE_AMOSTRA, voz, velocidade: 1.0, credencial: cred, fetchImpl, ffmpegBin: getFfmpeg(), tmpDir: pastaAmostras })
        : await sintetizarAiStudio({ texto: FRASE_AMOSTRA, voz, modelo, estilo: PRESETS_ESTILO[0].style, credencial: cred, fetchImpl });
      fs.writeFileSync(tmpWav, buf);
      normalizarVozWav({ entradaWav: tmpWav, saidaWav: normWav, saidaMp3: mp3, ffmpegBin: getFfmpeg() });
      return { ok: true, cache: false, url };
    } finally {
      fs.rmSync(tmpWav, { force: true });
      fs.rmSync(normWav, { force: true });
    }
  }

  function iniciarGeracao(d = {}) {
    const texto = String(d.texto || '').trim();
    if (!texto) throw new Error('Informe o texto ou selecione um roteiro para gerar a narração.');
    const provedor = d.provedor === 'cloud-tts' ? 'cloud-tts' : 'ai-studio';
    const voz = String(d.voz || (provedor === 'cloud-tts' ? 'pt-BR-Chirp3-HD-Puck' : 'Puck')).trim();
    const modelo = String(d.modelo || 'gemini-3.8-flash-tts').trim();
    const estilo = String(d.estilo || '').trim();
    const velocidade = Number(d.velocidade) || 1.0;
    const modoTempo = d.modoTempo === 'timestamps' ? 'timestamps' : 'natural';
    const titulo = String(d.titulo || '').trim().slice(0, 100) || `Narração ${voz.replace(/^pt-BR-Chirp3-HD-/i, '')}`;
    const roteiroId = d.roteiroId ? String(d.roteiroId) : null;

    let id = slug(titulo) || 'narracao';
    const base = id;
    for (let i = 2; fs.existsSync(pastaDe(id)); i++) id = `${base}-${i}`.slice(0, 44);

    const jobId = crypto.randomBytes(6).toString('hex');
    const job = { jobId, id, status: 'rodando', etapa: 'Preparando credenciais…', erro: null, resultado: null };
    jobs.set(jobId, job);

    (async () => {
      const dir = pastaDe(id);
      try {
        const cred = await chavesApi.obterCredencial(provedor);
        fs.mkdirSync(dir, { recursive: true });
        const res = await gerarNarracaoCompleta({
          texto,
          provedor,
          modelo,
          voz,
          estilo,
          velocidade,
          modoTempo,
          credencial: cred,
          pastaSaida: dir,
          fetchImpl,
          ffmpegBin: getFfmpeg(),
          aoEtapa: (etapa) => { job.etapa = etapa; },
        });
        const meta = {
          id,
          titulo,
          provedor,
          modelo: provedor === 'cloud-tts' ? 'chirp3-hd' : modelo,
          voz,
          estilo,
          velocidade,
          modoTempo: res.modoTempo,
          roteiroId,
          duracao: res.duracao,
          lufs: +res.lufs.toFixed(2),
          truePeak: +res.truePeak.toFixed(2),
          blocos: res.blocos,
          criado: new Date().toISOString(),
        };
        fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 1), 'utf8');
        job.status = 'pronto';
        job.etapa = 'Narração pronta!';
        job.resultado = meta;
      } catch (e) {
        fs.rmSync(dir, { recursive: true, force: true });
        job.status = 'erro';
        job.erro = e.message || String(e);
      }
    })();

    return { jobId, id };
  }

  async function rotas(req, res, rota, { json, lerCorpo, url }) {
    if (!rota.startsWith('/api/narracoes')) return false;
    try {
      if (rota === '/api/narracoes' && req.method === 'GET') {
        return json(res, 200, listar()), true;
      }
      if (rota === '/api/narracoes/vozes' && req.method === 'GET') {
        const prov = url.searchParams.get('provedor') === 'cloud-tts' ? 'cloud-tts' : 'ai-studio';
        return json(res, 200, await listarVozes(prov)), true;
      }
      if (rota === '/api/narracoes/amostra' && req.method === 'POST') {
        const d = JSON.parse((await lerCorpo(req, 20_000)) || '{}');
        return json(res, 200, await gerarOuObterAmostra(d)), true;
      }
      const mAm = rota.match(/^\/api\/narracoes\/amostra\/([^/]+)\/([^/]+)$/);
      if (mAm && req.method === 'GET') {
        const arq = arqAmostra(decodeURIComponent(mAm[1]), decodeURIComponent(mAm[2]));
        if (!fs.existsSync(arq)) return json(res, 404, { erro: 'Amostra não encontrada.' }), true;
        return enviarArquivo(req, res, arq), true;
      }
      if (rota === '/api/narracoes/gerar' && req.method === 'POST') {
        const d = JSON.parse((await lerCorpo(req, 500_000)) || '{}');
        return json(res, 200, iniciarGeracao(d)), true;
      }
      const mJob = rota.match(/^\/api\/narracoes\/job\/([^/]+)$/);
      if (mJob && req.method === 'GET') {
        const j = jobs.get(mJob[1]);
        return json(res, j ? 200 : 404, j || { erro: 'Job não encontrado.' }), true;
      }
      const mAud = rota.match(/^\/api\/narracoes\/([^/]+)\/audio$/);
      if (mAud && req.method === 'GET') {
        const id = decodeURIComponent(mAud[1]);
        const meta = lerMeta(id);
        if (!meta) return json(res, 404, { erro: 'Narração não encontrada.' }), true;
        const fmt = url.searchParams.get('formato') === 'wav' ? 'wav' : 'mp3';
        const arq = path.join(pastaDe(meta.id), `narracao.${fmt}`);
        const baixar = url.searchParams.has('baixar') ? `${meta.id}.${fmt}` : null;
        return enviarArquivo(req, res, arq, baixar), true;
      }
      const mDel = rota.match(/^\/api\/narracoes\/([^/]+)\/apagar$/);
      if (mDel && req.method === 'DELETE') {
        const ok = apagar(decodeURIComponent(mDel[1]));
        return json(res, ok ? 200 : 404, ok ? { ok: true } : { erro: 'Narração não encontrada.' }), true;
      }
      return false;
    } catch (e) {
      return json(res, 400, { erro: e.message }), true;
    }
  }

  return { listar, lerMeta, copiarParaProjeto, apagar, listarVozes, gerarOuObterAmostra, iniciarGeracao, rotas };
}
