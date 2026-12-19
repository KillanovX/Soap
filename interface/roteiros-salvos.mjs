// =====================================================================================
// Soap — BIBLIOTECA DE ROTEIROS SALVOS (menu "Roteiro" + <select> na criação de vídeos)
// Pasta: projetos\roteiros\<id>.json (fora do git; preservada em atualizações)
//   GET    /api/roteiros               lista resumida (mais recentes primeiro)
//   GET    /api/roteiros/<id>          roteiro completo + falas extraídas
//   POST   /api/roteiros               { id?, titulo, texto, tipo?, duracao?, tom?, perfilId? }
//   DELETE /api/roteiros/<id>/apagar   apaga roteiro (rota própria)
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from '../motor/dependencias.mjs';
import { extrairFalasDoRoteiro } from '../motor/roteiro-parser.mjs';

export const PASTA_ROTEIROS_PADRAO = path.join(RAIZ, 'projetos', 'roteiros');
const MAX_TEXTO = 60_000;

const slug = (t) => String(t || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);

export function criarArmazemRoteiros({ pasta = PASTA_ROTEIROS_PADRAO } = {}) {
  const arqDe = (id) => path.join(pasta, slug(id) + '.json');

  function ler(id) {
    const s = slug(id);
    if (!s) return null;
    try {
      const d = JSON.parse(fs.readFileSync(arqDe(s), 'utf8'));
      const parsed = extrairFalasDoRoteiro(d.texto || '');
      return {
        ...d,
        id: s,
        falasExtraidas: parsed.blocos,
        textoFalado: parsed.textoFalado,
        temTimestamps: parsed.temTimestamps,
        duracaoTimestamps: parsed.duracaoTotal,
      };
    } catch {
      return null;
    }
  }

  function listar() {
    if (!fs.existsSync(pasta)) return [];
    return fs.readdirSync(pasta)
      .filter((n) => n.endsWith('.json'))
      .map((n) => ler(n.slice(0, -5)))
      .filter(Boolean)
      .map((r) => ({
        id: r.id,
        titulo: r.titulo,
        tipo: r.tipo || '',
        duracao: r.duracao || '',
        tom: r.tom || '',
        perfilId: r.perfilId || null,
        blocos: r.falasExtraidas.length,
        temTimestamps: r.temTimestamps,
        duracaoTimestamps: r.duracaoTimestamps,
        letras: (r.texto || '').length,
        previa: (r.textoFalado || r.texto || '').replace(/\s+/g, ' ').slice(0, 140),
        criado: r.criado,
        alterado: r.alterado,
      }))
      .sort((a, b) => String(b.alterado || '').localeCompare(String(a.alterado || '')));
  }

  function salvar(d = {}) {
    const texto = String(d.texto || '').replace(/\r\n/g, '\n').slice(0, MAX_TEXTO).trim();
    if (!texto) throw new Error('O texto do roteiro está vazio.');
    const parsed = extrairFalasDoRoteiro(texto);
    const titulo = String(d.titulo || '').trim().slice(0, 120) || parsed.tituloSugerido || 'Roteiro sem título';
    let id = slug(d.id) && ler(d.id) ? slug(d.id) : (slug(titulo) || 'roteiro');
    if (!d.id || slug(d.id) !== id) {
      const base = id;
      for (let i = 2; fs.existsSync(arqDe(id)); i++) id = `${base}-${i}`.slice(0, 48);
    }
    const antigo = ler(id);
    const registro = {
      titulo,
      texto,
      tipo: String(d.tipo || antigo?.tipo || '').slice(0, 30),
      duracao: String(d.duracao || antigo?.duracao || '').slice(0, 20),
      tom: String(d.tom || antigo?.tom || '').slice(0, 30),
      perfilId: d.perfilId ?? antigo?.perfilId ?? null,
      criado: antigo?.criado || new Date().toISOString(),
      alterado: new Date().toISOString(),
    };
    fs.mkdirSync(pasta, { recursive: true });
    const f = arqDe(id), temp = f + '.parcial';
    fs.writeFileSync(temp, JSON.stringify(registro, null, 1), 'utf8');
    fs.renameSync(temp, f);
    return ler(id);
  }

  function apagar(id) {
    const f = arqDe(id);
    if (!fs.existsSync(f)) return false;
    fs.rmSync(f);
    return true;
  }

  async function rotas(req, res, rota, { json, lerCorpo }) {
    if (!rota.startsWith('/api/roteiros')) return false;
    try {
      if (rota === '/api/roteiros' && req.method === 'GET') {
        return json(res, 200, listar()), true;
      }
      if (rota === '/api/roteiros' && req.method === 'POST') {
        const d = JSON.parse((await lerCorpo(req, 500_000)) || '{}');
        return json(res, 200, salvar(d)), true;
      }
      const mDel = rota.match(/^\/api\/roteiros\/([^/]+)\/apagar$/);
      if (mDel && req.method === 'DELETE') {
        const ok = apagar(decodeURIComponent(mDel[1]));
        return json(res, ok ? 200 : 404, ok ? { ok: true } : { erro: 'Roteiro não encontrado.' }), true;
      }
      const mGet = rota.match(/^\/api\/roteiros\/([^/]+)$/);
      if (mGet && req.method === 'GET') {
        const r = ler(decodeURIComponent(mGet[1]));
        return json(res, r ? 200 : 404, r || { erro: 'Roteiro não encontrado.' }), true;
      }
      return false;
    } catch (e) {
      return json(res, 400, { erro: e.message }), true;
    }
  }

  return { ler, listar, salvar, apagar, rotas };
}
