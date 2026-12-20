// =====================================================================================
// Soap — CATÁLOGO EXPLAINER (132 estilos de doorlessai/explainer-video, MIT)
// Lê e cacheia os style.json em explainer\styles\ e serve os arquivos do runtime + Three.js
// localmente para prévia interativa ao vivo em <iframe> (9:16 e 16:9).
// Rotas:
//   GET /api/explainer/estilos       catálogo completo + categorias
//   GET /explainer/styles/...        demos dos 132 estilos
//   GET /core/runtime/...            runtime ExplainerStage (para iframes)
//   GET /node_modules/three/...      Three.js r170 local (100% offline)
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from '../motor/dependencias.mjs';

const TRAD_ESTACAO = {
  '01-documentary': 'Documentário & Editorial',
  '02-science-3d': 'Ciência & 3D',
  '03-math-code': 'Matemática & Código',
  '04-history-lore': 'História & Narrativa',
  '05-finance-maps': 'Negócios, Finanças & Mapas',
  '06-tech-launch': 'Lançamento Tech & Dev 3D',
  '07-motion-kinetic': 'Motion & Tipografia',
  '08-sketch-whiteboard': 'Ilustração & Quadro Branco',
};

export function criarCatalogoExplainer({ raiz = RAIZ, enviarArquivo } = {}) {
  const pastaExp = path.join(raiz, 'explainer');
  const pastaStyles = path.join(pastaExp, 'styles');
  const pastaRuntime = path.join(pastaExp, 'core', 'runtime');
  const pastaThree = path.join(raiz, 'node_modules', 'three');

  let cache = null;

  function carregar() {
    if (cache) return cache;
    if (!fs.existsSync(pastaStyles)) {
      cache = { total: 0, categorias: [], estilos: [], porId: new Map() };
      return cache;
    }
    const estilos = [];
    const catCont = new Map();

    for (const d of fs.readdirSync(pastaStyles, { withFileTypes: true })) {
      if (!d.isDirectory()) continue;
      const arqJson = path.join(pastaStyles, d.name, 'style.json');
      const arqDemo = path.join(pastaStyles, d.name, 'demo', 'index.html');
      if (!fs.existsSync(arqJson) || !fs.existsSync(arqDemo)) continue;
      try {
        const j = JSON.parse(fs.readFileSync(arqJson, 'utf8'));
        const estId = String(j.station || 'outros');
        const estNome = TRAD_ESTACAO[estId] || String(j.stationTitleEn || estId);
        const item = {
          id: d.name,
          titulo: String(j.titleEn || d.name),
          tagline: String(j.taglineEn || ''),
          estacao: estId,
          categoria: estNome,
          ordem: Number(j.order) || 999,
          paleta: Array.isArray(j.palette) ? j.palette.slice(0, 6) : [],
          canal: j.benchmarkChannel?.name || '',
          tech: Array.isArray(j.tech) ? j.tech.slice(0, 4) : [],
          eh3d: Array.isArray(j.tech) && j.tech.some((t) => /three\.?js|webgl|3d|glsl/i.test(String(t))),
          suporta: Array.isArray(j.supports) ? j.supports : ['16:9', '9:16'],
          duracao: Number(j.duration) || 15,
          bgm: String(j.bgm || ''),
          urlDemo: `/explainer/styles/${encodeURIComponent(d.name)}/demo/index.html`,
        };
        estilos.push(item);
        const c = catCont.get(estId) || { id: estId, nome: estNome, qtd: 0 };
        c.qtd++;
        catCont.set(estId, c);
      } catch {}
    }

    estilos.sort((a, b) => a.ordem - b.ordem || a.titulo.localeCompare(b.titulo));
    const categorias = [...catCont.values()].sort((a, b) => a.id.localeCompare(b.id));
    const porId = new Map(estilos.map((e) => [e.id, e]));
    cache = { total: estilos.length, categorias, estilos, porId };
    return cache;
  }

  function listar() {
    const { total, categorias, estilos } = carregar();
    return { total, categorias, estilos };
  }

  function existe(id) {
    return carregar().porId.has(String(id || ''));
  }

  function servirSeguro(req, res, baseDir, relPath) {
    const limpo = decodeURIComponent(relPath).replace(/^\/+/, '');
    const alvo = path.resolve(baseDir, limpo);
    const baseRes = path.resolve(baseDir);
    if (!alvo.startsWith(baseRes + path.sep) && alvo !== baseRes) {
      res.writeHead(403); res.end('Proibido'); return true;
    }
    if (!fs.existsSync(alvo) || !fs.statSync(alvo).isFile()) {
      res.writeHead(404); res.end('Não encontrado'); return true;
    }
    enviarArquivo(req, res, alvo);
    return true;
  }

  async function rotas(req, res, rota, { json }) {
    if (req.method !== 'GET') return false;
    if (rota === '/api/explainer/estilos') {
      return json(res, 200, listar()), true;
    }
    if (rota.startsWith('/core/runtime/')) {
      return servirSeguro(req, res, pastaRuntime, rota.slice('/core/runtime/'.length));
    }
    if (rota.startsWith('/node_modules/three/')) {
      return servirSeguro(req, res, pastaThree, rota.slice('/node_modules/three/'.length));
    }
    if (rota.startsWith('/explainer/styles/')) {
      return servirSeguro(req, res, pastaStyles, rota.slice('/explainer/styles/'.length));
    }
    if (rota.startsWith('/explainer/core/runtime/')) {
      return servirSeguro(req, res, pastaRuntime, rota.slice('/explainer/core/runtime/'.length));
    }
    return false;
  }

  return { listar, existe, rotas };
}
