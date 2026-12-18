// =====================================================================================
// VolktraEditor — CENAS DO USUÁRIO (biblioteca de cenas novas do vídeo animado)
//
// Quando o usuário pede algo que nenhuma cena do motor faz (ex.: "um sistema solar em 3D"), o Claude CRIA uma cena nova aqui,
// usa no vídeo e ela fica guardada para os próximos vídeos (a lista aparece no menu Cenas e em `node motor\cenas.mjs`).
// A pasta cenas\ é do usuário, como sons\ e fontes\: a atualização do programa nunca mexe nela.
//
//   cenas\<id>\cena.json   { nome, descricao, campos: { campo: "o que é" }, usa3d, durMin, exemplo: { ...cena de exemplo } }
//   cenas\<id>\cena.js     o desenho (módulo ES): export function desenhar(api, c, t) {} · export async function preparar(api) {} (opcional)
//   cenas\<id>\*           arquivos da própria cena (texturas, modelos .glb...): api.base + 'arquivo.png'
//   cenas\<id>\teste\      vídeo de teste (gerado pelo --testar) · cenas\<id>\previa.jpg  miniatura do menu Cenas
//
//   node motor\cenas.mjs                                   lista as cenas do usuário (id, nome, campos)
//   node motor\cenas.mjs --info <id>                       mostra o cena.json
//   node motor\cenas.mjs --nova <id> --nome "Nome" [--3d] [--descricao "..."]   cria a cena a partir do modelo (2D ou 3D)
//   node motor\cenas.mjs --testar <id> [--horizontal] [--previa]   desenha o vídeo de teste (cenas\<id>\teste) e a miniatura
//
// A API que a cena recebe (api) está descrita no modelo que o --nova escreve e na skill video-animado (referencia.md).
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ffmpeg as caminhoFfmpeg } from './dependencias.mjs';

const MOTOR = path.dirname(fileURLToPath(import.meta.url));
export const RAIZ = path.resolve(MOTOR, '..');
export const PASTA_CENAS = process.env.VOLKTRA_PASTA_CENAS ? path.resolve(process.env.VOLKTRA_PASTA_CENAS) : path.join(RAIZ, 'cenas');
export const ID_OK = /^[a-z][a-z0-9-]{1,39}$/;
const lerJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; } };

/** tipos de cena do próprio motor (lidos do animado.mjs): uma cena do usuário não pode ter o mesmo nome */
export function tiposDoMotor() {
  try {
    const txt = fs.readFileSync(path.join(MOTOR, 'animado.mjs'), 'utf8');
    const ini = txt.indexOf('const TIPOS = ['), fim = txt.indexOf('];', ini);
    return [...txt.slice(ini, fim).replace(/\/\/[^\n]*/g, '').matchAll(/'([a-z0-9]+)'/gi)].map((m) => m[1]);
  } catch { return []; }
}

/** uma cena do usuário (null se não existe ou está incompleta) */
export function lerCena(id) {
  if (!ID_OK.test(String(id))) return null;
  const dir = path.join(PASTA_CENAS, id), info = lerJson(path.join(dir, 'cena.json')), js = path.join(dir, 'cena.js');
  if (!info || !fs.existsSync(js)) return null;
  const st = fs.statSync(js);
  return {
    id, nome: info.nome || id, descricao: info.descricao || '', campos: info.campos || {}, usa3d: !!info.usa3d,
    durMin: Number(info.durMin) || null, exemplo: info.exemplo || null, criadaEm: info.criadaEm || null, atualizadaEm: new Date(st.mtimeMs).toISOString(),
    dir, arquivoJs: js, temPrevia: fs.existsSync(path.join(dir, 'previa.jpg')), temTeste: fs.existsSync(path.join(dir, 'teste', 'video_editado.mp4')),
  };
}

/** todas as cenas do usuário, em ordem alfabética do nome */
export function listarCenas() {
  if (!fs.existsSync(PASTA_CENAS)) return [];
  const reservados = new Set(tiposDoMotor());
  return fs.readdirSync(PASTA_CENAS, { withFileTypes: true })
    .filter((d) => d.isDirectory() && ID_OK.test(d.name) && !reservados.has(d.name))
    .map((d) => lerCena(d.name)).filter(Boolean)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** impressão digital de uma cena (código + cena.json + arquivos dela): mudou → os pedaços do vídeo com ela são desenhados de novo */
export function marcaDaCena(id) {
  const c = lerCena(id); if (!c) return null;
  const arqs = [];
  const andar = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) { if (!['teste', 'trabalho'].includes(e.name)) andar(f); continue; }
    if (e.name === 'previa.jpg') continue;
    const st = fs.statSync(f); arqs.push([path.relative(c.dir, f), st.size, Math.round(st.mtimeMs)]);
  } };
  andar(c.dir);
  return { codigo: fs.readFileSync(c.arquivoJs, 'utf8'), info: lerJson(path.join(c.dir, 'cena.json')), arqs: arqs.sort() };
}

// ------------------------------------------------------------------ modelos do --nova
const MODELO_2D = (id, nome) => `// Cena do usuário "${nome}" (tipo "${id}") — VolktraEditor, criada para o vídeo animado.
// Uso no edicao.json: { "tipo": "${id}", "titulo": "...", "txt": "...", "dur": 4 }
//
// A página chama desenhar(api, c, t) a cada quadro enquanto a cena está na tela (c.ini ≤ t < c.fim; c.dur = duração).
// Desenhe no canvas 2D api.g (tamanho api.W × api.H: 1080×1920 em pé, 1920×1080 deitado). A câmera e as transições do
// vídeo já estão aplicadas: desenhe em coordenadas normais da tela. Textos e o que importa dentro da área segura api.A
// ({ x0, y0, x1, y1, w, h, cx, cy }: longe da legenda e dos botões do app). api.S = escala (1 em pé).
// Cores: api.P (paleta do vídeo: fundo, texto, acento, acento2...) e api.cor('acento' | 'acento2' | '#hex' | nome).
// Texto com o mesmo visual do vídeo: const m = api.montar(txt, { tam: 90 * api.S, larg: api.A.w, linhas: 3 });
//   api.escrever(m, x, yTopo, { cor, corA, alinha: 'center', anim: (k, i) => api.pop(t, c.ini + k * 0.08) })
//   ("|" quebra linha · *palavra* = cor de destaque · {palavra} = caixa colorida atrás)
// Animação: api.pop(t, t0) → { a, s } · api.sobe(t, t0) → { a, dy } · api.entra(t, t0) → { a, dx } · api.easeOut/easeIn/easeInOut/easeBack
// Utilidades: api.clamp, api.lerp, api.aleat(semente) (sorteio FIXO: o mesmo quadro sempre sai igual), api.retArred(x, y, w, h, r), api.icone(nome, cx, cy, tam)
// Imagens da pasta do vídeo: api.img("materiais/foto.png") (só as que estiverem em algum campo da cena) · arquivos desta cena: api.base + "x.png"
// Regras: nada de Math.random() nem Date.now() (cada quadro tem que sair igual sempre); tudo depende de t.

export async function preparar(api) {
  // opcional: roda uma vez antes do primeiro quadro (carregar imagem, montar algo pesado)
}

export function desenhar(api, c, t) {
  const { g, A, S } = api;
  const u = api.clamp((t - c.ini) / c.dur); // 0 → 1 durante a cena
  // exemplo: círculos girando em volta do centro + título que entra pulando
  g.save();
  for (let i = 0; i < 8; i++) {
    const ang = i / 8 * Math.PI * 2 + u * Math.PI, r = 260 * S;
    const p = api.pop(t, c.ini + 0.1 + i * 0.06);
    g.globalAlpha = p.a * 0.85;
    g.fillStyle = i % 2 ? api.cor('acento') : api.cor('acento2');
    g.beginPath(); g.arc(A.cx + Math.cos(ang) * r, A.cy + Math.sin(ang) * r, Math.max(0, 34 * S * p.s), 0, Math.PI * 2); g.fill(); // raio nunca negativo (o easeBack passa um pouco de 0)
  }
  g.restore();
  if (c.titulo) {
    const m = api.montar(c.titulo, { tam: 96 * S, larg: A.w * 0.8, linhas: 3 });
    api.escrever(m, A.cx, A.cy - m.h / 2, { anim: (k) => { const p = api.pop(t, c.ini + 0.3 + k * 0.08); return { a: p.a, s: p.s }; } });
  }
}
`;
const MODELO_3D = (id, nome) => `// Cena do usuário "${nome}" (tipo "${id}", 3D com three.js r170) — VolktraEditor, criada para o vídeo animado.
// Uso no edicao.json: { "tipo": "${id}", "titulo": "...", "dur": 5 }
//
// 3D: o cena.json tem "usa3d": true. api.THREE = three.js (o mesmo de "import * as THREE from 'three'"; addons em 'three/addons/...').
// Monte o mundo uma vez no preparar(); a cada quadro mexa nas coisas pelo tempo t e chame api.desenhar3d(cena3d, camera), que
// desenha o 3D no quadro do vídeo (o renderizador é um só para todas as cenas 3D do usuário: api.webgl().renderer).
// Por cima do 3D dá para escrever com o canvas 2D (api.g, api.montar, api.escrever...), igual à cena 2D (ver o modelo 2D:
// node motor\\cenas.mjs --nova x --nome x mostra a lista completa da api no topo do cena.js).
// Regras: nada de Math.random() nem Date.now() (use api.aleat(semente)); tudo depende de t, para cada quadro sair sempre igual.
// Modelos .glb: da pasta do vídeo → api.m("materiais/x.glb"); desta cena → api.base + "x.glb" (GLTFLoader de 'three/addons/loaders/GLTFLoader.js').

let mundo = null;

export async function preparar(api) {
  const THREE = api.THREE;
  const cena3d = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, api.W / api.H, 0.1, 500);
  cena3d.add(new THREE.HemisphereLight(0xffffff, 0x1a2a1a, 1.4));
  const sol = new THREE.DirectionalLight(0xffffff, 2.2); sol.position.set(6, 12, 8); cena3d.add(sol);
  // exemplo: um "sol" no meio e planetas em órbita (troque pelo que a cena precisa)
  const grupo = new THREE.Group(); cena3d.add(grupo);
  const sol3d = new THREE.Mesh(new THREE.SphereGeometry(1.6, 48, 32),
    new THREE.MeshStandardMaterial({ color: api.cor('acento2'), emissive: api.cor('acento2'), emissiveIntensity: 0.6, roughness: 0.4 }));
  grupo.add(sol3d);
  const cores = [api.cor('acento'), '#ffffff', api.cor('acento2')];
  const planetas = [];
  [3.2, 4.8, 6.4].forEach((raio, i) => {
    const orbita = new THREE.Mesh(new THREE.TorusGeometry(raio, 0.025, 8, 128), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25 }));
    orbita.rotation.x = Math.PI / 2; grupo.add(orbita);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.35 + i * 0.12, 32, 24), new THREE.MeshStandardMaterial({ color: cores[i], roughness: 0.5 }));
    grupo.add(p); planetas.push({ p, raio, vel: 1.1 / (i + 1), fase: i * 2.1 });
  });
  mundo = { cena3d, camera, grupo, planetas };
}

export function desenhar(api, c, t) {
  const u = api.clamp((t - c.ini) / c.dur);
  const { cena3d, camera, grupo, planetas } = mundo;
  for (const { p, raio, vel, fase } of planetas) {         // cada planeta anda na sua órbita pelo tempo t
    const a = fase + (t - c.ini) * vel;
    p.position.set(Math.cos(a) * raio, 0, Math.sin(a) * raio);
  }
  grupo.rotation.y = -0.3 + u * 0.6;                     // o sistema todo gira devagar durante a cena
  const dist = api.W > api.H ? 15 : 36;                  // em pé a tela é estreita: câmera mais longe
  camera.position.set(0, 6, dist); camera.lookAt(0, 0, 0);
  api.desenhar3d(cena3d, camera);
  if (c.titulo) {
    const m = api.montar(c.titulo, { tam: 92 * api.S, larg: api.A.w * 0.85, linhas: 3 });
    api.escrever(m, api.A.cx, api.A.y0 + 40 * api.S, { anim: (k) => { const p = api.pop(t, c.ini + 0.3 + k * 0.08); return { a: p.a, s: p.s }; } });
  }
}
`;

function nova(id, { nome, descricao = '', usa3d = false } = {}) {
  if (!ID_OK.test(id)) throw new Error(`id "${id}" inválido: use letras minúsculas, números e hífen (ex.: sistema-solar), começando com letra.`);
  if (tiposDoMotor().includes(id)) throw new Error(`"${id}" já é um tipo de cena do motor. Escolha outro id.`);
  const dir = path.join(PASTA_CENAS, id);
  if (fs.existsSync(path.join(dir, 'cena.json'))) throw new Error(`A cena "${id}" já existe (${dir}). Para mudar, edite o cena.js dela.`);
  fs.mkdirSync(dir, { recursive: true });
  const info = {
    nome: nome || id, descricao, usa3d: !!usa3d, durMin: usa3d ? 4 : 3,
    campos: { titulo: 'texto grande da cena (opcional; "|" quebra a linha, *palavra* em destaque)' },
    exemplo: { tipo: id, titulo: nome || id, dur: usa3d ? 5 : 4 },
    criadaEm: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(dir, 'cena.json'), JSON.stringify(info, null, 1) + '\n');
  fs.writeFileSync(path.join(dir, 'cena.js'), (usa3d ? MODELO_3D : MODELO_2D)(id, info.nome));
  return dir;
}

/** desenha o vídeo de teste da cena (cenas\<id>\teste: a cena de exemplo do cena.json, sem narração) e a miniatura */
export function testar(id, { horizontal = false, previa = false, log = console.log } = {}) {
  const c = lerCena(id); if (!c) throw new Error(`Não achei a cena "${id}" (precisa de cenas\\${id}\\cena.json e cena.js).`);
  const dir = path.join(c.dir, 'teste');
  fs.mkdirSync(dir, { recursive: true });
  const exemplo = c.exemplo && typeof c.exemplo === 'object' ? c.exemplo : { tipo: id, titulo: c.nome };
  const exemplos = [].concat(exemplo).map((x) => ({ ...x, tipo: id }));
  const ed = { tipo: 'animado', estilo: 'padrao', orientacao: horizontal ? 'horizontal' : 'vertical', musica: false, legenda: { ativa: false },
    cenas: [...exemplos, { tipo: 'final', txt: c.nome, dur: 1.5 }] };
  fs.writeFileSync(path.join(dir, 'edicao.json'), JSON.stringify(ed, null, 1) + '\n');
  const args = [path.join(MOTOR, 'animado.mjs'), '--pasta', dir, ...(previa ? ['--previa'] : [])];
  log(`Desenhando o teste da cena "${id}"${previa ? ' (prévia)' : ''}...`);
  const r = spawnSync(process.execPath, args, { cwd: RAIZ, stdio: 'inherit', windowsHide: true, env: process.env });
  if (r.status !== 0) throw new Error(`O teste da cena "${id}" falhou (veja o erro acima).`);
  const video = path.join(dir, 'video_editado.mp4');
  if (!previa && fs.existsSync(video)) { // miniatura do menu Cenas: um quadro do meio da cena
    let ff = null; try { ff = caminhoFfmpeg(); } catch { }
    if (ff) {
      const tMeio = Math.max(0.5, Math.min(exemplos.reduce((s, x) => s + (Number(x.dur) || 4), 0) * 0.6, 6));
      spawnSync(ff, ['-v', 'error', '-y', '-ss', String(tMeio), '-i', video, '-frames:v', '1', '-vf', 'scale=360:-1', path.join(c.dir, 'previa.jpg')], { windowsHide: true });
    }
    log(`Pronto: ${video}`);
  }
  return { video, dir };
}

// ------------------------------------------------------------------ linha de comando
const ARGS = process.argv.slice(2);
const tem = (n) => ARGS.includes('--' + n);
const valor = (n) => { const i = ARGS.indexOf('--' + n); return i >= 0 ? ARGS[i + 1] : null; };
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (valor('nova')) {
      const dir = nova(valor('nova'), { nome: valor('nome'), descricao: valor('descricao') || '', usa3d: tem('3d') });
      console.log(`Cena criada: ${dir}\n  Edite cena.js (o desenho) e cena.json (nome, descrição, campos e a cena de exemplo); depois: node motor\\cenas.mjs --testar ${valor('nova')}`);
    } else if (valor('testar')) {
      testar(valor('testar'), { horizontal: tem('horizontal'), previa: tem('previa') });
    } else if (valor('info')) {
      const c = lerCena(valor('info')); if (!c) throw new Error(`Não achei a cena "${valor('info')}".`);
      console.log(JSON.stringify(lerJson(path.join(c.dir, 'cena.json')), null, 1));
    } else {
      const l = listarCenas();
      if (!l.length) console.log('Nenhuma cena criada pelo usuário ainda (pasta cenas\\). Crie com: node motor\\cenas.mjs --nova <id> --nome "Nome" [--3d]');
      for (const c of l) console.log(`${c.id}${c.usa3d ? ' (3D)' : ''} — ${c.nome}${c.descricao ? ': ' + c.descricao : ''}\n    campos: ${Object.entries(c.campos).map(([k, v]) => `${k} (${v})`).join(' · ') || '—'}`);
    }
  } catch (e) { console.error('\n' + e.message + '\n'); process.exitCode = 1; }
}
