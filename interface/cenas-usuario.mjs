// =====================================================================================
// VolktraEditor — menu "Cenas" (biblioteca de CENAS DO USUÁRIO: tipos de cena novos que o Claude criou a pedido; motor\cenas.mjs)
//   GET  /api/cenas-usuario                    lista (nome, descrição, campos, 3D, se tem miniatura/teste) + qual está sendo testada
//   GET  /api/cenas-usuario/<id>/previa        miniatura (cenas\<id>\previa.jpg)
//   GET  /api/cenas-usuario/<id>/teste         vídeo de teste (cenas\<id>\teste\video_editado.mp4)
//   POST /api/cenas-usuario/<id>/testar        desenha o vídeo de teste de novo (node motor\cenas.mjs --testar <id>)
//   POST /api/cenas-usuario/<id>/apagar        { confirmado: true } apaga a cena (rota própria)
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { listarCenas, lerCena } from '../motor/cenas.mjs';

export function criarCenasUsuario({ RAIZ, enviarArquivo, log = () => {} }) {
  let testando = null; // { id, erro? }

  const publico = (c) => ({ id: c.id, nome: c.nome, descricao: c.descricao, campos: c.campos, usa3d: c.usa3d, exemplo: c.exemplo,
    criadaEm: c.criadaEm, atualizadaEm: c.atualizadaEm, temPrevia: c.temPrevia, temTeste: c.temTeste });

  async function rotas(req, res, rota, { json, lerCorpo }) {
    if (!rota.startsWith('/api/cenas-usuario')) return false;
    try {
      if (rota === '/api/cenas-usuario' && req.method === 'GET') {
        json(res, 200, { cenas: listarCenas().map(publico), testando }); return true;
      }
      const m = rota.match(/^\/api\/cenas-usuario\/([a-z][a-z0-9-]{1,39})\/(previa|teste|testar|apagar)$/);
      if (!m) { json(res, 404, { erro: 'Rota não encontrada.' }); return true; }
      const [, id, acao] = m, c = lerCena(id);
      if (!c) { json(res, 404, { erro: 'Essa cena não existe mais.' }); return true; }
      if (acao === 'previa' && req.method === 'GET') { await enviarArquivo(req, res, path.join(c.dir, 'previa.jpg')); return true; }
      if (acao === 'teste' && req.method === 'GET') { await enviarArquivo(req, res, path.join(c.dir, 'teste', 'video_editado.mp4')); return true; }
      if (acao === 'testar' && req.method === 'POST') {
        if (testando && !testando.erro && !testando.fim) { json(res, 409, { erro: `Já estou testando a cena "${testando.id}". Espere terminar.` }); return true; }
        testando = { id };
        const p = spawn(process.execPath, [path.join(RAIZ, 'motor', 'cenas.mjs'), '--testar', id], { cwd: RAIZ, windowsHide: true });
        let saida = '';
        p.stdout.on('data', (b) => { saida = (saida + b).slice(-4000); });
        p.stderr.on('data', (b) => { saida = (saida + b).slice(-4000); });
        p.on('close', (cod) => {
          if (cod === 0) testando = null;
          else { testando = { id, erro: (saida.trim().split('\n').filter(Boolean).slice(-3).join(' ') || 'o teste falhou').slice(0, 400) }; log(`[cenas] teste de ${id} falhou`); }
        });
        json(res, 200, { ok: true, testando }); return true;
      }
      if (acao === 'apagar' && req.method === 'POST') {
        const d = JSON.parse((await lerCorpo(req, 10_000)) || '{}');
        if (d.confirmado !== true) { json(res, 400, { erro: 'Confirme para apagar.' }); return true; }
        if (testando?.id === id && !testando.erro) { json(res, 409, { erro: 'Essa cena está sendo testada agora. Espere terminar.' }); return true; }
        fs.rmSync(c.dir, { recursive: true, force: true });
        log(`[cenas] cena "${id}" apagada`);
        json(res, 200, { ok: true }); return true;
      }
      json(res, 405, { erro: 'Método não permitido.' }); return true;
    } catch (e) { json(res, 500, { erro: e.message }); return true; }
  }

  return { rotas, ocupado: () => !!(testando && !testando.erro) };
}
