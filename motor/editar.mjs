// =====================================================================================
// VolktraEditor — editor de vídeo (serve para TODOS os vídeos)
// Coloca legenda palavra a palavra, textos que pulam, zoom de impacto e efeitos sonoros
// gerados por código. Sai em 1080x1920 (vertical, padrão) ou 1920x1080 ("orientacao": "horizontal",
// YouTube longo), 30 fps, H.264 (placa de vídeo) + AAC, -14 LUFS.
//
// Uso (na pasta principal do VolktraEditor):
//   node motor\transcrever.mjs --pasta video-NOME          (1x: gera video-NOME\palavras.json)
//   node motor\editar.mjs --pasta video-NOME               (gera video-NOME\video_editado.mp4)
//
// O que é de cada vídeo fica em video-NOME\edicao.json:
//   video      arquivo original (na pasta do vídeo)
//   orientacao (opcional) "vertical" (padrão, 1080x1920) | "horizontal" (1920x1080, YouTube longo)
//   encaixe    (opcional) "cortar" (preenche a tela) | "fundo-borrado" (vídeo inteiro + fundo borrado);
//              padrão: automático (fundo borrado quando a proporção do original não bate com a saída)
//   saida      nome do vídeo pronto (padrão video_editado.mp4)
//   correcoes  { "índice da palavra": "texto" | "" (apaga) | { w, t0, t1 } }
//   carimbos   [ { t, ate, txt ("LINHA 1|LINHA 2"), cor (verde|vermelho|branco|ouro),
//                  som (ding|ding3|whoosh|boom|erro), zoom, final } ]
//   legenda    (opcional) { fonte, y, tamanho, desviar: { y, ate }, ativa }
//              fonte: arquivo da biblioteca fontes\ (padrão ariblk.ttf; ver node motor\fontes.mjs)
//              tamanho: % do tamanho aprovado (padrão 100); toda fonte já sai do mesmo tamanho visual
//              y: altura do centro da legenda em px da saída; desviar: foge de texto do vídeo original
//              trechos: [[ini, fim], ...] (s do vídeo pronto) = só mostra a legenda nesses trechos (ex.: animado com
//              vídeos de apoio, onde as outras cenas já escrevem a fala na tela)
//              ativa: false (ou "legenda": false) = sem legenda na tela (o legenda.srt continua saindo)
//              tema, estilo (cor|caixa|revelar|simples), cor, destaque, contorno, caixaTexto, maiusculas:
//              cores e jeito de destacar a palavra falada — lista de temas e explicação em motor\temas.mjs
//   carimboY   (opcional) altura dos textos que pulam (padrão 720); cada carimbo também aceita "y"
//   sons       (opcional) [ { t, som } ] sons avulsos. Efeitos em motorefeitos.mjs (node motorefeitos.mjs lista) + os que o
//              usuário importou na biblioteca sons (pelo id; node motorsons.mjs lista):
//              ding ding3 whoosh whoosh-curto whoosh-longo boom impacto pop tecla tique clique erro bipe subida glitch
//              moeda dinheiro notificacao brilho pagina rabisco suspense coracao arranhao
//              (subida TERMINA no tempo t: é o "sobe" que leva até a revelação)
//   variarSons (opcional) false = cada som sai sempre igual (padrão: cada vez sai um pouco diferente — tom, volume, lado)
//   zoomInicio (opcional) false = sem o zoom do começo
//   zooms      (opcional) [ { t, zoom } ] punch-in sem texto (ex.: cada emenda de um corte de melhores momentos)
//   recorte    (opcional) { x, y, w, h } (0–1 do quadro original) = usa só essa área do vídeo (a webcam, um pedaço da tela,
//              um jogador): ela é cortada antes de tudo e o "encaixe" (cortar | fundo-borrado) vale para a área recortada.
//   focoX      (opcional, 0–1) onde fica o centro do corte na horizontal quando o vídeo é cortado para caber
//              (ex.: vídeo 16:9 num Short: 0.5 = meio, 0.3 = pessoa mais à esquerda). Também "focoY".
//   enxugar    (opcional) { pausa, vicios, repeticoes, zoom } corta pausas, "éé" e palavras repetidas (vídeo falado).
//              Rode ANTES: node motorenxugar.mjs --pasta video-NOME → trabalhoenxuto.mp4 + palavras_enxuto.json;
//              aí este script usa esses dois sozinho (os tempos dos carimbos são os do vídeo enxuto).
//   palavras   (opcional) outro arquivo de palavras no lugar do palavras.json (usado pelos cortes)
//   remover    (opcional) [[a, b]] trechos cortados à mão no editor da tela (tempo do vídeo original; rode o enxugar.mjs antes)
//   webcam     (opcional) { arquivo, modo: acompanhar|loop, posicao, formato, tamanho, borda, som, ajuste, ... } webcam por cima
//              (picture-in-picture; sem o campo, vale a do pedido.json) — detalhes em "webcam por cima", mais abaixo
//   --config ARQUIVO  usa outro arquivo de ajustes no lugar do edicao.json
//
// Formato "vídeo + narração" (o vídeo só tem som de fundo):
//   narracao        arquivo da narração (a legenda sai dela: transcrever.mjs já usa esse arquivo)
//   narracaoInicio  segundos até a narração começar (padrão 0.25)
//   fundo           { normal: 1.0, narrando: 0.18 }  volume do som original fora/durante a fala
//   musica          suave | alegre | tensao | lofi | epica | eletronica | misterio | corporativa | trap | acustica | batidao | retro | emocional | bossa | divertida | relax | chill | false  (motormusica.mjs)
//                   ou o id de uma música da biblioteca do usuário (sonsmusicas; repete se for mais curta que o vídeo)
//   musicaInicio    (opcional, só música do usuário) de que segundo da música começar
//   musicaSemente   (opcional) número: outra versão da mesma música (padrão: sai da pasta do vídeo)
//   musicaVolume    { normal: 0.32, narrando: 0.11 }
//   musicaHumor     (opcional) [{ de, ate, humor: perigo|calmo|acao|vitoria }] a música gerada acompanha o momento (troca no compasso)
//   musicaSilencio  (opcional) [t, ...] a música some ~1 s antes de t e volta no susto (silêncio antes do susto)
//   ambiente        (opcional) [{ de, ate, tipo, vol }] som contínuo do lugar (vento, mar, lava, caverna, chuva, noite, fogo, maquinas,
//                   agua, interior — motor\efeitos.mjs AMBIENTES), numa faixa própria que abaixa um pouco na fala
//   eco             (opcional) [{ de, ate, forca }] reverberação nos EFEITOS desses trechos (caverna, subsolo, túnel; forca 0–1, padrão 0,35)
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { exigirFfmpeg, resolverPasta } from './dependencias.mjs';
import { descartar } from './fala.mjs';
import { fonteParaLegenda, metricas, FONTE_PADRAO } from './fontes.mjs';
import { resolverTema, corAss } from './temas.mjs';
import { lerMarca, filtroLogo } from './marca.mjs';
import { gerarMusica as gerarMusicaMotor, sementeDe, gravarWav, MUSICAS, MUSICA_RESERVA } from './musica.mjs';
import { criarMesa, gerarAmbiente, aplicarEco, AMBIENTES } from './efeitos.mjs';
import { somDoUsuario, caminhoSom } from './sons.mjs';
import { carregarPremium, PASTA_PREMIUM } from './premium.mjs';
import { mixarTresPistas } from './mixar.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FFMPEG = exigirFfmpeg();
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const PASTA = resolverPasta(arg('pasta', '.'));
// --config: outro arquivo de ajustes (o tutorial.mjs usa trabalho\edicao-final.json)
const CFG = JSON.parse(fs.readFileSync(path.resolve(PASTA, arg('config', 'edicao.json')), 'utf8').replace(/^﻿/, ''));
const TRAB = path.join(PASTA, 'trabalho'); // arquivos intermediários do vídeo
fs.mkdirSync(TRAB, { recursive: true });

// ------------------------------------------------------------------ PADRÃO GLOBAL (aprovado em 08/11/2026)
// orientacao: "vertical" (padrão, 9:16 1080x1920 — Shorts/Reels/TikTok/Kwai)
//             "horizontal" (16:9 1920x1080 — YouTube longo)
const HORIZONTAL = CFG.orientacao === 'horizontal';
const W = HORIZONTAL ? 1920 : 1080, H = HORIZONTAL ? 1080 : 1920, FPS = 30;
// marca (Brand Kit, motor\marca.mjs): logo como marca d'água e vinhetas de abertura/encerramento
// (vinhetas não entram nos cortes curtos, a não ser que a marca peça: "vinhetasNosCortes")
const MARCA = lerMarca(CFG.marca);
const LOGO = MARCA?.marcaDagua && MARCA.logo ? MARCA.logo : null;
const VINHETAS = MARCA && (!CFG.corte || MARCA.vinhetasNosCortes) ? [MARCA.intro, MARCA.outro] : [null, null];
const LEG_ATIVA = CFG.legenda !== false && CFG.legenda?.ativa !== false; // false = vídeo sem legenda na tela (o .srt sai igual)
const LEG_Y = CFG.legenda?.y ?? (HORIZONTAL ? 870 : 1440); // vertical: metade da metade de baixo; horizontal: terço de baixo
const DESVIO = CFG.legenda?.desviar;              // { y, ate }
const { nome: LEG_FONTE, ajuste: LEG_AJUSTE } = fonteParaLegenda(CFG.legenda?.fonte || FONTE_PADRAO); // biblioteca fontes\
// 92 px (76 no horizontal) = tamanho aprovado da Arial Black; outras fontes são igualadas a ele; "tamanho" em % (padrão 100)
const LEG_TAM = Math.round((HORIZONTAL ? 76 : 92) * LEG_AJUSTE * (CFG.legenda?.tamanho ?? 100) / 100);
const LEG_CONTORNO = Math.max(0, Math.round(CFG.legenda?.contornoPx ?? (HORIZONTAL ? 7 : 8)));
const TEMA = resolverTema(CFG.legenda || {});     // cores e estilo do destaque (motor\temas.mjs)
// Kit Premium: jeitos extras de destacar a palavra (gigante, emoji, colorida, tremer), elementos por cima e filtros de cor
const KIT_LEG = await carregarPremium('legenda.mjs'), KIT_EL = await carregarPremium('elementos.mjs'), KIT_FIL = await carregarPremium('filtros.mjs');
const LEG_KIT = KIT_LEG?.ESTILOS_LEGENDA?.[TEMA.estilo] || null;
const IMAGENS = []; // imagens por cima (emoji da legenda, figurinhas): { emoji, x, y, tam, ini, fim }
const LEG_MET = metricas(CFG.legenda?.fonte || FONTE_PADRAO); // larguras das letras (para a caixa do destaque)
// porVez: máximo de palavras na tela (1 = uma palavra por vez) · realce: palavras-chave pintadas com corRealce (padrão vermelho)
const MAX_PALAVRAS = Math.max(1, Math.min(4, Math.round(CFG.legenda?.porVez ?? (HORIZONTAL ? 4 : 3)))), MAX_LETRAS = HORIZONTAL ? 26 : 18;
const semAc = (w) => String(w).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const REALCE = new Set([].concat(CFG.legenda?.realce || []).map(semAc).filter(Boolean));
const CARIMBO_TAM = HORIZONTAL ? 110 : 118, CARIMBO_FINAL_TAM = HORIZONTAL ? 170 : 190;
const CARIMBO_LARG = HORIZONTAL ? 1700 : 920;     // largura máxima dos textos que pulam
const VOL_EFEITOS = Number.isFinite(+CFG.volumeEfeitos) && CFG.volumeEfeitos !== null ? +CFG.volumeEfeitos : 0.55; // "volumeEfeitos" no edicao.json muda o volume geral dos efeitos
const CARIMBOS = CFG.carimbos || [];
// "enxugar": o vídeo e as palavras vêm do enxugar.mjs (pausas e vícios já cortados)
// vídeo enxuto: pausas cortadas ("enxugar") e/ou trechos cortados à mão no editor da tela ("remover")
const ENXUTO = (CFG.enxugar && CFG.enxugar.ativo !== false) || (Array.isArray(CFG.remover) && CFG.remover.length > 0);
if (ENXUTO && !fs.existsSync(path.join(PASTA, 'trabalho', 'enxuto.mp4'))) { console.log('Falta o vídeo enxuto: rode antes  node motor\enxugar.mjs --pasta ' + path.basename(PASTA)); process.exit(1); }
const VIDEO = ENXUTO ? 'trabalho/enxuto.mp4' : CFG.video, SAIDA = CFG.saida || 'video_editado.mp4';
const FOCO_X = Math.min(1, Math.max(0, CFG.focoX ?? 0.5)), FOCO_Y = Math.min(1, Math.max(0, CFG.focoY ?? 0.5));
const NARR = CFG.narracao || null;
const NARR_INI = NARR ? (CFG.narracaoInicio ?? 0.25) : 0;
const CARIMBO_Y = CFG.carimboY ?? (HORIZONTAL ? 330 : 720);

// ------------------------------------------------------------------ informações do vídeo original
const info = String(spawnSync(FFMPEG, ['-hide_banner', '-i', path.join(PASTA, VIDEO)]).stderr);
const md = info.match(/Duration: (\d+):(\d+):([\d.]+)/);
const DUR = +md[1] * 3600 + +md[2] * 60 + +md[3];
const TEM_AUDIO = /Stream #.*Audio:/.test(info);
const res = info.match(/Video:.*?, (\d{2,5})x(\d{2,5})/);
let VW = res ? +res[1] : W, VH = res ? +res[2] : H;
if (/rotate\s*:\s*(90|270|-90)/.test(info) || /rotation of -?90/.test(info)) [VW, VH] = [VH, VW]; // celular gravado "deitado"
// "recorte": só uma área do quadro (marcada na tela "Editar novo vídeo"); daqui em diante o vídeo "é" a área recortada
const RECORTE = (() => {
  let r = CFG.recorte;
  // o edicao.json não falou: vale a área marcada no pedido (Editar novo vídeo) — menos se o vídeo já é um preparado em trabalho\
  // (ex.: trabalho/fundo.mp4 do fundo.mjs, que já vem recortado)
  if (r === undefined && !arg('config', '') && !/^trabalho[\\/]/.test(String(CFG.video || ''))) {
    try {
      const p = JSON.parse(fs.readFileSync(path.join(PASTA, 'pedido.json'), 'utf8'));
      if (p.recorte && ['somente-video', 'video-narracao'].includes(p.formato)) { r = p.recorte; if (CFG.encaixe === undefined && p.recorte.encaixe) CFG.encaixe = p.recorte.encaixe; }
    } catch {}
  }
  if (!r || typeof r !== 'object') return null;
  const c = (v) => Math.min(1, Math.max(0, Number(v) || 0)), x = c(r.x), y = c(r.y), w = Math.min(1 - x, c(r.w)), h = Math.min(1 - y, c(r.h));
  if (w < 0.03 || h < 0.03 || (w > 0.995 && h > 0.995)) return null;
  const par = (n) => Math.max(16, Math.floor(n / 2) * 2);
  const cw = par(VW * w), ch = par(VH * h);
  return { cw, ch, cx: Math.max(0, Math.min(VW - cw, Math.round(VW * x))), cy: Math.max(0, Math.min(VH - ch, Math.round(VH * y))) };
})();
if (RECORTE) { console.log(`Recorte: área de ${RECORTE.cw}x${RECORTE.ch} em (${RECORTE.cx}, ${RECORTE.cy}) do vídeo ${VW}x${VH}.`); VW = RECORTE.cw; VH = RECORTE.ch; }
const CROP_RECORTE = RECORTE ? `crop=${RECORTE.cw}:${RECORTE.ch}:${RECORTE.cx}:${RECORTE.cy},` : '';
const PEQUENO = !res || Math.min(VW, VH) < Math.min(W, H) * 0.75; // vídeo de baixa resolução: aumenta e dá nitidez
// vídeo com proporção diferente da saída (ex.: horizontal num Short): fica inteiro no meio, com fundo borrado
const ENCAIXE = CFG.encaixe ?? (Math.abs(Math.log((VW / VH) / (W / H))) > 0.1 ? 'fundo-borrado' : 'cortar');
if (ENCAIXE === 'fundo-borrado') console.log(`Vídeo ${VW}x${VH} em saída ${W}x${H}: vai com fundo borrado (use "encaixe": "cortar" para preencher a tela).`);

// ------------------------------------------------------------------ webcam por cima (picture-in-picture)
// "webcam": { arquivo, modo: "acompanhar" (vídeo inteiro, no mesmo tempo) | "loop" (clipe curto repetindo o vídeo todo),
//   posicao: sup-dir|sup-esq|inf-dir|inf-esq (ou x, y = centro em px), tamanho (% da largura), formato: retangulo|quadrado|circulo|original
//   (original = a proporção da própria gravação, ex.: 16:9 inteira, sem cortar as bordas),
//   borda: "#RRGGBB" | false, ajuste (s: a webcam começou a gravar X s DEPOIS do vídeo; negativo = antes), som (true = mistura o som dela),
//   volume, recorte { x, y, w, h } (só uma área da webcam), trechos [{ de, ate, vel }] (tempo do vídeo original; o tutorial passa) }
// Sem "webcam" no edicao.json, vale a do pedido.json (anexada no formulário). Fica por baixo da legenda e dos textos que pulam.
const WEBCAM = (() => {
  let c = CFG.webcam;
  if (c === undefined) { try { c = JSON.parse(fs.readFileSync(path.join(PASTA, 'pedido.json'), 'utf8')).webcam; } catch {} }
  if (!c || typeof c !== 'object' || !c.arquivo || c.ativa === false) return null;
  const arq = path.join(PASTA, c.arquivo);
  if (!fs.existsSync(arq)) { console.log(`Aviso: não achei a webcam ${c.arquivo}; o vídeo sai sem ela.`); return null; }
  const inf = String(spawnSync(FFMPEG, ['-hide_banner', '-i', arq], { windowsHide: true }).stderr);
  const m = inf.match(/Duration: (\d+):(\d+):([\d.]+)/), rr = inf.match(/Video:.*?, (\d{2,5})x(\d{2,5})/);
  if (!m || !rr) { console.log(`Aviso: não consegui ler a webcam ${c.arquivo}; o vídeo sai sem ela.`); return null; }
  let cw = +rr[1], ch = +rr[2];
  if (/rotate\s*:\s*(90|270|-90)/.test(inf) || /rotation of -?90/.test(inf)) [cw, ch] = [ch, cw];
  const dur = +m[1] * 3600 + +m[2] * 60 + +m[3];
  const modo = c.modo === 'loop' ? 'loop' : 'acompanhar';
  // área da webcam (opcional)
  let crop = '';
  if (c.recorte && typeof c.recorte === 'object') {
    const k = (v) => Math.min(1, Math.max(0, Number(v) || 0)), x = k(c.recorte.x), y = k(c.recorte.y);
    const w = Math.min(1 - x, k(c.recorte.w)), h = Math.min(1 - y, k(c.recorte.h));
    if (w >= 0.05 && h >= 0.05 && !(w > 0.995 && h > 0.995)) {
      const rw = Math.max(16, Math.floor(cw * w / 2) * 2), rh = Math.max(16, Math.floor(ch * h / 2) * 2);
      crop = `crop=${rw}:${rh}:${Math.round(cw * x)}:${Math.round(ch * y)},`; cw = rw; ch = rh;
    }
  }
  const formato = ['quadrado', 'circulo', 'original'].includes(c.formato) ? c.formato : 'retangulo';
  const par = (n) => Math.max(32, Math.round(n / 2) * 2);
  const tam = Math.min(70, Math.max(12, Number(c.tamanho) || (HORIZONTAL ? 24 : 36)));
  const bw = par(W * tam / 100);
  const ar = formato === 'original' ? cw / ch : formato === 'retangulo' ? (cw >= ch ? 4 / 3 : 3 / 4) : 1;
  const bh = par(bw / ar);
  const borda = c.borda === false || c.borda === 'nenhuma' ? 0 : Math.max(4, Math.round(bw * 0.016));
  const corBorda = /^#?[0-9a-f]{6}$/i.test(String(c.borda || '')) ? String(c.borda).replace('#', '') : 'FFFFFF';
  // posição: cantos respeitando as safe zones; embaixo fica acima da legenda (vertical)
  const mx = HORIZONTAL ? 40 : 48;
  const topo = HORIZONTAL ? 40 : 250;
  const baseInf = HORIZONTAL ? H - 40 : Math.min(H - 350, LEG_Y - Math.round(LEG_TAM * 0.9) - 30);
  const pos = String(c.posicao || 'sup-dir');
  let x = pos.endsWith('esq') ? mx : W - mx - bw;
  let y = pos.startsWith('inf') ? baseInf - bh : topo;
  if (Number.isFinite(+c.x) && c.x !== null && c.x !== '') x = Math.round(+c.x - bw / 2);
  if (Number.isFinite(+c.y) && c.y !== null && c.y !== '') y = Math.round(+c.y - bh / 2);
  x = Math.max(0, Math.min(W - bw, x)); y = Math.max(0, Math.min(H - bh, y));
  // trechos do vídeo original que ficaram (pausas cortadas / editor da tela / tutorial): a webcam é cortada igual
  let trechos = null;
  if (modo === 'acompanhar') {
    if (Array.isArray(c.trechos) && c.trechos.length) trechos = c.trechos.map((t) => ({ de: +t.de || 0, ate: t.ate == null ? null : +t.ate, vel: +t.vel || 1 }));
    else if (ENXUTO) {
      try { trechos = JSON.parse(fs.readFileSync(path.join(TRAB, 'enxugar.json'), 'utf8')).trechos.map((t) => ({ de: t.de, ate: t.ate, vel: 1 })); }
      catch { console.log('Aviso: não achei os trechos do vídeo enxuto (trabalho\\enxugar.json): a webcam pode sair fora de sincronia.'); }
    }
  }
  const temSom = /Stream #.*Audio:/.test(inf) && c.som === true;
  console.log(`Webcam (${modo === 'loop' ? 'repetindo em loop' : 'acompanhando o vídeo'}): ${formato} ${bw}x${bh} em (${x}, ${y})${temSom ? ', com o som dela' : ''}.`);
  return { arq, dur, modo, crop, formato, bw, bh, borda, corBorda, x, y, trechos, ajuste: Number(c.ajuste) || 0, som: temSom, volume: Number(c.volume) || 1 };
})();

// ------------------------------------------------------------------ palavras corrigidas
const ARQ_PAL = path.join(PASTA, CFG.palavras || (ENXUTO ? 'palavras_enxuto.json' : 'palavras.json'));
if (!fs.existsSync(ARQ_PAL)) console.log('Aviso: sem palavras.json — o vídeo sai sem legenda.');
const { palavras: brutas, corrigido } = fs.existsSync(ARQ_PAL) ? JSON.parse(fs.readFileSync(ARQ_PAL, 'utf8')) : { palavras: [] };
// palavras que já saíram corrigidas (enxugar.mjs / cortes.mjs aplicam as "correcoes" antes): não aplica de novo
const CORRECOES = corrigido ? {} : CFG.correcoes || {};
// marcações de som ([Música], (risos)) e laços do Whisper não viram legenda (motor\fala.mjs; mantém os índices das correções)
const LIXO = descartar(brutas);
let pal = brutas.map((p, i) => {
  let c = CORRECOES[i]; if (c === undefined) c = {}; if (typeof c === 'string') c = { w: c };
  return { w: c.w ?? p.w, t0: (c.t0 ?? p.t0) + NARR_INI, t1: (c.t1 ?? p.t1) + NARR_INI, lixo: LIXO.has(i) && CORRECOES[i] === undefined };
}).filter((p) => p.w && !p.lixo);
// palavra "esticada" pelo reconhecimento: encosta no fim (a fala real costuma estar no fim)
for (const p of pal) { if (p.t1 - p.t0 > 0.75) p.t0 = p.t1 - 0.45; if (p.t1 - p.t0 < 0.08) p.t1 = p.t0 + 0.08; }
for (let i = 1; i < pal.length; i++) if (pal[i].t0 < pal[i - 1].t1) pal[i - 1].t1 = Math.max(pal[i - 1].t0 + 0.05, pal[i].t0);

// ------------------------------------------------------------------ blocos de legenda
const blocos = []; let atual = [];
const fecha = () => { if (atual.length) blocos.push(atual); atual = []; };
for (const p of pal) {
  const letras = atual.reduce((s, x) => s + x.w.length + 1, 0) + p.w.length;
  if (atual.length && (atual.length >= MAX_PALAVRAS || letras > MAX_LETRAS || p.t0 - atual.at(-1).t1 > 0.35)) fecha();
  atual.push(p);
  if (/[.,!?]$/.test(p.w)) fecha();
}
fecha();

// ------------------------------------------------------------------ legenda .ass
const tempo = (x) => { x = Math.max(0, x); const h = Math.floor(x / 3600), m = Math.floor(x % 3600 / 60), s = (x % 60).toFixed(2).padStart(5, '0'); return `${h}:${String(m).padStart(2, '0')}:${s}`; };
const limpa = (w) => { w = w.replace(/[.,]+$/, ''); return TEMA.maiusculas ? w.toLocaleUpperCase('pt-BR') : w; };
const COR_TXT = corAss(TEMA.cor), COR_DEST = corAss(TEMA.destaque), COR_CAIXA_TXT = corAss(TEMA.caixaTexto);
const COR_REALCE = corAss(/^#[0-9a-f]{6}$/i.test(CFG.legenda?.corRealce || '') ? CFG.legenda.corRealce : '#FF3B3B');
const CORES = { verde: '&H0045D63A&', vermelho: '&H003B3BFF&', branco: '&H00FFFFFF&', ouro: '&H0000C4FF&' };
const ev = [];
// px de uma medida da fonte (o libass escala a fonte para winAscent+winDescent = tamanho)
const pxF = (u) => u * LEG_TAM / LEG_MET.altura;
// caixa arredondada (desenho .ass) de l x a px com cantos de raio r
// estilo "caixa": folga da caixa em volta da palavra e espaço entre palavras mais largo (a caixa não encosta na vizinha)
const CX_PAD_X = pxF(LEG_MET.capH) * 0.3, CX_PAD_Y = pxF(LEG_MET.capH) * 0.24;
const espacoNormal = pxF(LEG_MET.largura(' ')) || LEG_TAM * 0.3;
const ESP_FATOR = TEMA.estilo === 'caixa' || LEG_KIT?.caixa ? +((espacoNormal + CX_PAD_X * 1.7) / espacoNormal).toFixed(2) : 1;
const retangulo = (l, a, r) => { const k = r * 0.45; return `m ${r} 0 l ${l - r} 0 b ${l - k} 0 ${l} ${k} ${l} ${r} l ${l} ${a - r} b ${l} ${a - k} ${l - k} ${a} ${l - r} ${a} l ${r} ${a} b ${k} ${a} 0 ${a - k} 0 ${a - r} l 0 ${r} b 0 ${k} ${k} 0 ${r} 0`; };
const LEG_TRECHOS = Array.isArray(CFG.legenda?.trechos) ? CFG.legenda.trechos.filter((x) => Array.isArray(x) && x.length === 2) : null;
if (LEG_ATIVA) blocos.forEach((b, k) => {
  if (LEG_TRECHOS && !LEG_TRECHOS.some(([a, z]) => b[0].t0 >= a - 0.05 && b[0].t0 < z)) return;
  const fim = Math.min(k + 1 < blocos.length ? blocos[k + 1][0].t0 : DUR, b.at(-1).t1 + 0.35);
  const y = DESVIO && b[0].t0 < DESVIO.ate ? DESVIO.y : LEG_Y;
  const palavras = b.map((q) => limpa(q.w));
  // posição de cada palavra na linha (para a caixa): a linha é centralizada em W/2
  const larg = palavras.map((w) => pxF(LEG_MET.largura(w))), espaco = pxF(LEG_MET.largura(' ')) * ESP_FATOR;
  const total = larg.reduce((s, x) => s + x, 0) + espaco * (palavras.length - 1);
  const inicioX = palavras.map((_, j) => W / 2 - total / 2 + larg.slice(0, j).reduce((s, x) => s + x + espaco, 0));
  const geoCaixa = (j) => {
    const capH = pxF(LEG_MET.capH), padY = CX_PAD_Y, padX = CX_PAD_X;
    const linhaBase = y - LEG_TAM / 2 + pxF(LEG_MET.winA);
    const baixo = linhaBase + (TEMA.maiusculas ? padY : pxF(LEG_MET.upm) * 0.22);
    const cima = linhaBase - capH - padY - (TEMA.maiusculas ? 0 : capH * 0.08);
    return { cx: inicioX[j] + larg[j] / 2, cy: (cima + baixo) / 2, l: larg[j] + padX * 2, a: baixo - cima };
  };
  b.forEach((p, i) => {
    const z = i + 1 < b.length ? b[i + 1].t0 : fim;
    const pop = i === 0 && TEMA.estilo !== 'caixa' ? '\\fscx70\\fscy70\\t(0,90,\\fscx108\\fscy108)\\t(90,160,\\fscx100\\fscy100)' : '';
    if (LEG_KIT) { // jeito de destacar do Kit Premium (premium\legenda.mjs)
      const r = LEG_KIT.bloco({ palavras, originais: b.map((q) => q.w), i, t0: p.t0, t1: z, fimBloco: fim, y, W, H, tam: LEG_TAM, contorno: LEG_CONTORNO, tempo,
        cor: { txt: COR_TXT, dest: COR_DEST, caixaTxt: COR_CAIXA_TXT, realce: COR_REALCE }, forte: (j) => KIT_LEG.ehForte(b[j].w, REALCE),
        geo: geoCaixa, retangulo, espaco: Math.round(ESP_FATOR * 100), nBloco: k, pop });
      ev.push(...(r.eventos || [])); IMAGENS.push(...(r.imagens || []));
      return;
    }
    const texto = palavras.map((w, j) => {
      if (REALCE.size && REALCE.has(semAc(b[j].w)) && TEMA.estilo !== 'caixa') return `{\\c${COR_REALCE}\\alpha${TEMA.estilo === 'revelar' && j > i ? '&HFF&' : '&H00&'}}${w}`;
      if (TEMA.estilo === 'caixa' && j === i) return `{\\fscx100\\c${COR_CAIXA_TXT}\\bord0\\shad0}${w}`;
      if (TEMA.estilo === 'caixa') return `{\\fscx100\\c${COR_TXT}\\bord${LEG_CONTORNO}\\shad5}${w}`;
      if (TEMA.estilo === 'revelar') return `{\\c${j === i ? COR_DEST : COR_TXT}\\alpha${j > i ? '&HFF&' : '&H00&'}}${w}`;
      if (TEMA.estilo === 'simples') return `{\\c${COR_TXT}}${w}`;
      return `{\\c${j === i ? COR_DEST : COR_TXT}}${w}`; // "cor" (padrão aprovado)
    }).join(TEMA.estilo === 'caixa' ? `{\\fscx${Math.round(ESP_FATOR * 100)}} ` : ' ');
    // estilo "caixa": quem dá o "pop" é a caixa; nos outros, o bloco inteiro cresce e assenta na 1ª palavra (pop, acima)
    ev.push(`Dialogue: 1,${tempo(p.t0)},${tempo(z)},Leg,,0,0,0,,{\\an5\\pos(${W / 2},${y})${pop}}${texto}`);
    if (TEMA.estilo === 'caixa') {
      const { cx, cy, l, a } = geoCaixa(i);
      ev.push(`Dialogue: 0,${tempo(p.t0)},${tempo(z)},Caixa,,0,0,0,,{\\an5\\pos(${cx.toFixed(1)},${cy.toFixed(1)})\\c${COR_DEST}\\fscx82\\fscy82\\t(0,70,\\fscx106\\fscy106)\\t(70,130,\\fscx100\\fscy100)\\p1}${retangulo(+l.toFixed(1), +a.toFixed(1), +(a * 0.22).toFixed(1))}{\\p0}`);
    }
  });
});
for (const c of CARIMBOS) {
  const ate = Math.min(c.ate ?? DUR, DUR);
  // diminui sozinho se a linha for comprida (cabe em ~920 px no vertical, ~1700 no horizontal, contando o zoom e o pulo)
  const maiorLinha = Math.max(...c.txt.split('|').map((s) => s.length));
  const tam = Math.min(c.final ? CARIMBO_FINAL_TAM : CARIMBO_TAM, Math.floor(CARIMBO_LARG / (0.8 * maiorLinha)));
  const y = c.y ?? (c.final ? CARIMBO_Y - 20 : CARIMBO_Y);
  const fade = c.final ? '' : '\\fad(0,180)';
  const anim = `\\fscx170\\fscy170\\t(0,110,\\fscx92\\fscy92)\\t(110,190,\\fscx100\\fscy100)`;
  const pulso = c.final ? '\\t(400,900,\\fscx106\\fscy106)\\t(900,1400,\\fscx100\\fscy100)\\t(1400,1900,\\fscx106\\fscy106)\\t(1900,2400,\\fscx100\\fscy100)\\t(2400,2900,\\fscx106\\fscy106)\\t(2900,3400,\\fscx100\\fscy100)' : '';
  const giro = c.final ? -3 : (c.t * 7) % 2 > 1 ? 4 : -4;
  ev.push(`Dialogue: 3,${tempo(c.t)},${tempo(ate)},Carimbo,,0,0,0,,{\\an5\\pos(${W / 2},${y})\\fs${tam}\\frz${giro}\\c${CORES[c.cor || 'branco']}${fade}${anim}${pulso}}${c.txt.split('|').join('\\N')}`);
  if (c.final) ev.push(`Dialogue: 5,${tempo(c.t)},${tempo(c.t + 0.35)},Flash,,0,0,0,,{\\an7\\pos(0,0)\\p1\\c&HFFFFFF&\\alpha&H30&\\t(0,350,\\alpha&HFF&)}m 0 0 l ${W} 0 ${W} ${H} 0 ${H}{\\p0}`);
}
// elementos por cima do vídeo (Kit Premium: premium\elementos.mjs) — "elementos": [{ tipo, t, ... }]
let EL = null;
if (Array.isArray(CFG.elementos) && CFG.elementos.length) {
  if (!KIT_EL) console.log('Aviso: "elementos" (inscreva-se, barra de progresso, nome na tela...) fazem parte do Kit Premium — o vídeo sai sem eles.');
  else {
    EL = KIT_EL.gerarElementos(CFG.elementos, { W, H, DUR, horizontal: HORIZONTAL, tempo, legY: LEG_Y, legTam: LEG_TAM });
    ev.push(...EL.eventos); IMAGENS.push(...EL.imagens);
    for (const a of EL.avisos) console.log('Aviso: ' + a);
  }
}
const ass = `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Leg,${LEG_FONTE},${LEG_TAM},${COR_TXT.slice(0, -1)},&H00FFFFFF,${corAss(TEMA.contorno).slice(0, -1)},&H90000000,0,0,0,0,100,100,0,0,1,${LEG_CONTORNO},5,5,60,60,0,1
Style: Caixa,Arial,10,${COR_DEST.slice(0, -1)},&H00FFFFFF,&H00000000,&H90000000,0,0,0,0,100,100,0,0,1,0,6,5,0,0,0,1
Style: Carimbo,Arial Black,${CARIMBO_TAM},&H00FFFFFF,&H00FFFFFF,&H00000000,&HA0000000,0,0,0,0,100,100,0,0,1,11,7,5,40,40,0,1
Style: Flash,Arial,10,&H00FFFFFF,&H00FFFFFF,&H00FFFFFF,&H00FFFFFF,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
${EL ? EL.estilos.join('\n') + '\n' : ''}
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${ev.join('\n')}
`;
fs.writeFileSync(path.join(TRAB, 'legenda.ass'), '\ufeff' + ass, 'utf8');
// .srt para subir junto na plataforma (fica na pasta do vídeo)
const ts = (x) => { const h = Math.floor(x / 3600), m = Math.floor(x % 3600 / 60), s = Math.floor(x % 60), ms = Math.min(999, Math.round((x % 1) * 1000)); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`; };
fs.writeFileSync(path.join(PASTA, 'legenda.srt'), blocos.map((b, i) => `${i + 1}\n${ts(b[0].t0)} --> ${ts(b.at(-1).t1 + 0.2)}\n${b.map((p) => p.w).join(' ')}\n`).join('\n'), 'utf8');

// ------------------------------------------------------------------ efeitos sonoros (motorefeitos.mjs: gerados por código + os da biblioteca sons)
// cada som sai um pouco diferente a cada vez (tom, volume, lado); "variarSons": false desliga
const SR = 48000;
const MESA = criarMesa({ dur: DUR, sr: SR, volume: VOL_EFEITOS, variar: CFG.variarSons !== false });
const { L, R } = MESA;
// som que não existe (sem o Kit Premium os efeitos prontos não vêm): avisa uma vez só, no fim
const SONS_FALTANDO = new Set();
const tocarSom = (som, t, vol) => { if (!MESA.tocar(som, t, vol)) SONS_FALTANDO.add(som); };
if (CFG.whooshInicio !== false) tocarSom('whoosh', 0.05);
for (const c of CARIMBOS) if (c.som) tocarSom(c.som, c.t);
for (const s of CFG.sons || []) if (s?.som) tocarSom(s.som, s.t, s.vol); // sons avulsos: [{ t, som, vol }] (tutorial: cliques, setas, passos)
if (SONS_FALTANDO.size) console.log(`Aviso: sem os sons ${[...SONS_FALTANDO].join(', ')} — ${MESA.nomes.length ? `existem: ${MESA.nomes.join(', ')}` : 'nenhum efeito instalado'} (os efeitos prontos vêm do Kit Premium; importe os seus em Sons e músicas).`);
if (Array.isArray(CFG.eco) && CFG.eco.length) { aplicarEco(L, R, SR, CFG.eco); console.log(`   eco em ${CFG.eco.length} trecho(s)`); }
gravarWav(path.join(TRAB, 'efeitos.wav'), L, R, SR);
// som do lugar (vento, lava, caverna...): faixa própria, abaixa um pouco na fala
const ambFalta = [...new Set((Array.isArray(CFG.ambiente) ? CFG.ambiente : []).map((a) => a?.tipo).filter((t) => !AMBIENTES[t]))];
if (ambFalta.length) console.log(`Aviso: sem o som de ambiente ${ambFalta.join(', ')}${Object.keys(AMBIENTES).length ? ` (existem: ${Object.keys(AMBIENTES).join(', ')})` : ' (os sons de ambiente vêm do Kit Premium)'}.`);
const AMBIENTE = Array.isArray(CFG.ambiente) && CFG.ambiente.some((a) => AMBIENTES[a?.tipo]) ? CFG.ambiente.filter((a) => AMBIENTES[a?.tipo]) : null;
if (AMBIENTE) { const a = gerarAmbiente(AMBIENTE, { dur: DUR, sr: SR }); gravarWav(path.join(TRAB, 'ambiente.wav'), a.L, a.R, SR); console.log(`   ambiente: ${[...new Set(AMBIENTE.map((x) => x.tipo))].join(', ')}`); }

// ------------------------------------------------------------------ música de fundo (gerada por código: motormusica.mjs)
// 16 músicas (ver MUSICAS no motor\musica.mjs), com intro/partes/melodia; cada vídeo
// sai num tom, andamento e sequência diferentes (semente = pasta do vídeo; "musicaSemente" no edicao.json troca).
function gerarMusica(estilo) {
  // música da biblioteca do usuário (sonsmusicas): repete se for mais curta que o vídeo; "musicaInicio" = de que segundo dela começar
  const minha = !MUSICAS[estilo] ? somDoUsuario(estilo) : null;
  if (minha?.tipo === 'musica') {
    const ini = Math.max(0, +CFG.musicaInicio || 0), vol = (minha.volume ?? 100) / 100;
    const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-stream_loop', '-1', '-ss', String(ini), '-i', caminhoSom(minha), '-t', DUR.toFixed(3),
      '-af', `volume=${vol},afade=t=in:d=0.3,afade=t=out:st=${Math.max(0, DUR - 1.5).toFixed(3)}:d=1.5`, '-ac', '2', '-ar', String(SR), '-c:a', 'pcm_s16le', path.join(TRAB, 'musica.wav')], { windowsHide: true });
    if (r.status !== 0) { const res = MUSICA_RESERVA(); console.log(`Aviso: não consegui ler a música "${estilo}" (${String(r.stderr).trim()})${res ? `; vai a "${res}"` : '; o vídeo sai sem música'}.`); return res ? gerarMusica(res) : false; }
    console.log(`   música: ${minha.nome} (sua, sons/${minha.arquivo})${ini ? ` a partir de ${ini} s` : ''}`);
    return true;
  }
  if (!MUSICAS[estilo]) {
    const res = MUSICA_RESERVA();
    console.log(`Aviso: música "${estilo}" não existe (nem do programa, nem na biblioteca de sons)${res ? `; vai a "${res}"` : '; o vídeo sai sem música (as músicas prontas vêm do Kit Premium; importe as suas em Sons e músicas)'}.`);
    if (!res) return false;
    estilo = res;
  }
  const semente = CFG.musicaSemente ?? sementeDe(path.relative(RAIZ, PASTA).split(path.sep).join('/'));
  const { L: ML, R: MR, info } = gerarMusicaMotor({ estilo, dur: DUR, sr: SR, semente, humores: CFG.musicaHumor || [] });
  console.log(`   música: ${info.estilo} · ${info.bpm} BPM · ${info.progA} → ${info.progB}`);
  gravarWav(path.join(TRAB, 'musica.wav'), ML, MR);
  return true;
}
// sem "musica" no edicao.json: com narração entra a música padrão (se existir alguma: Kit Premium ou receita do usuário)
const MUSICA = (CFG.musica ?? (NARR ? MUSICA_RESERVA() : false)) && gerarMusica(CFG.musica ?? MUSICA_RESERVA());

// volume que abaixa durante a fala (ducking): trechos de fala com folga, juntando pausas curtas
const falas = [];
for (const p of pal) { const u = falas.at(-1); if (u && p.t0 - u[1] < 0.8) u[1] = p.t1; else falas.push([p.t0, p.t1]); }
const duck = falas.map(([a, b]) => `clip(min((t-${(a - 0.35).toFixed(2)})/0.3,(${(b + 0.5).toFixed(2)}-t)/0.5),0,1)`).reduce((s, e) => `max(${s},${e})`, '0');
const volExpr = (normal, narrando) => `'${normal}-${(normal - narrando).toFixed(3)}*${duck}'`;

// ------------------------------------------------------------------ zoom de impacto (expressão por quadro)
// exp(-max(t-T,0)*k): antes do momento T o expoente fica 0 (sem isso, um zoom aos ~2,5 min dá exp(700+) = infinito
// no começo do vídeo, 0*infinito = NaN e o ffmpeg recusa a expressão)
const termos = [CFG.zoomInicio === false ? '0' : '0.10*exp(-t*3)'];
for (const c of CARIMBOS) {
  if (!c.zoom) continue;
  if (c.final) termos.push(`gte(t,${c.t})*(${c.zoom}*exp(-max(t-${c.t},0)*5)+0.035*(t-${c.t}))`);
  else termos.push(`gte(t,${c.t})*${c.zoom}*exp(-max(t-${c.t},0)*4.5)`);
}
for (const z of CFG.zooms || []) if (z?.zoom && Number.isFinite(+z.t)) termos.push(`gte(t,${+z.t})*${+z.zoom}*exp(-max(t-${+z.t},0)*4.5)`);
const Z = `(1+${termos.join('+')})`;
// imagens por cima: cada emoji vira um PNG colorido (premium\emoji.mjs) e entra com um pulinho
if (IMAGENS.length) {
  try {
    const { pngsDeEmoji } = await import((await import('node:url')).pathToFileURL(path.join(PASTA_PREMIUM, 'emoji.mjs')).href);
    const mapa = await pngsDeEmoji(IMAGENS.map((im) => im.emoji), path.join(TRAB, 'emojis'));
    for (const im of IMAGENS) im.png = mapa[im.emoji];
    console.log(`   ${IMAGENS.length} emoji(s)/figurinha(s) por cima`);
  } catch (e) { console.log(`Aviso: não consegui desenhar os emojis (${e.message}); o vídeo sai sem eles.`); IMAGENS.length = 0; }
}
const FILTRO_COR = CFG.filtro ? KIT_FIL?.filtroDeCor(CFG.filtro) || '' : '';
if (CFG.filtro && !FILTRO_COR) console.log(`Aviso: filtro de cor "${typeof CFG.filtro === 'string' ? CFG.filtro : CFG.filtro?.nome}" não existe${KIT_FIL ? ` (opções: ${Object.keys(KIT_FIL.FILTROS).join(', ')})` : ' (os filtros de cor vêm do Kit Premium)'}.`);
const FONTES = `'${path.join(RAIZ, 'fontes').replace(/\\/g, '/').replace(/:/g, '\\:')}'`; // ex.: 'E\:/pasta/fontes'
const nitidez = PEQUENO ? 'unsharp=5:5:0.9:5:5:0.0,' : '';
const zoomEtc = (FILTRO_COR ? FILTRO_COR + ',' : '') + `scale=w='trunc(${W}*${Z}/2)*2':h='trunc(${H}*${Z}/2)*2':eval=frame:flags=bicubic,`
  + `crop=${W}:${H},setsar=1,`
  // webcam por cima: depois do zoom (não treme no punch-in) e antes da legenda (os textos ficam por cima dela)
  + (WEBCAM ? `format=yuv420p[vz];[${WEBCAM.borda > 0 ? 'vz2' : 'vz'}][cami]overlay=${WEBCAM.x + WEBCAM.borda}:${WEBCAM.y + WEBCAM.borda}:eof_action=pass:enable=@APARECE@,` : '')
  + `ass=legenda.ass:fontsdir=${FONTES}${IMAGENS.length ? '[vimg0]' : LOGO ? '[vb]' : '[v]'}`;
const filtro = ENCAIXE === 'fundo-borrado'
  ? [
    `[0:v]fps=${FPS},${CROP_RECORTE}setsar=1,split[vb][vf]`,
    `[vb]scale=${W / 12}:${H / 12}:force_original_aspect_ratio=increase,crop=${W / 12}:${H / 12},boxblur=6:2,eq=brightness=-0.12:saturation=1.2,scale=${W}:${H}:flags=bicubic[vfundo]`,
    `[vf]scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=lanczos,${nitidez}setsar=1[vfrente]`,
    `[vfundo][vfrente]overlay=(W-w)/2:(H-h)/2,${zoomEtc}`,
  ]
  : [`[0:v]fps=${FPS},${CROP_RECORTE}scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H}:(iw-${W})*${FOCO_X}:(ih-${H})*${FOCO_Y},${nitidez}${zoomEtc}`];
// áudio: preserva stem trabalho\narracao.wav sempre que houver narração;
// usa mixagem estúdio em 3 pistas (sidechain real + loudnorm 2-pass -14 LUFS / -1.5 dBTP)
const entradasAudio = []; const mix = [];
let idx = 2;
let mixEstudioPronto = null;
if (NARR) {
  const narrOrigem = path.join(PASTA, NARR);
  const narrStem = path.join(TRAB, 'narracao.wav');
  const ms = Math.round(NARR_INI * 1000);
  const afNarr = ms > 0
    ? `aresample=48000,aformat=channel_layouts=stereo,adelay=${ms}|${ms},apad,atrim=0:${DUR.toFixed(3)}`
    : `aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:${DUR.toFixed(3)}`;
  spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-i', narrOrigem, '-af', afNarr, '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', narrStem], { windowsHide: true });
}
const usarMixEstudio = !TEM_AUDIO && !AMBIENTE && (NARR || CFG.audioEditor) && (!CFG.musicaSilencio || !CFG.musicaSilencio.length);
if (usarMixEstudio) {
  const masterWav = path.join(TRAB, 'mix-estudio.wav');
  const mv = CFG.musicaVolume || { normal: 0.30, narrando: 0.10 };
  mixarTresPistas({
    duracao: DUR,
    narracaoWav: NARR ? path.join(TRAB, 'narracao.wav') : null,
    musicaWav: MUSICA ? path.join(TRAB, 'musica.wav') : null,
    efeitosWav: path.join(TRAB, 'efeitos.wav'),
    saidaAudioWav: masterWav,
    trabalhoDir: TRAB,
    audioEditor: CFG.audioEditor || null,
    musicaVolume: Number(mv.normal) || 0.30,
    efeitosVolume: NARR ? 0.55 : 1.0,
    ducking: Boolean(NARR),
    ffmpegBin: FFMPEG,
  });
  entradasAudio.push('-i', 'mix-estudio.wav');
  filtro.push(`[${idx}:a]atrim=0:${DUR.toFixed(3)}[a]`);
  mixEstudioPronto = masterWav;
  idx++;
} else {
  const fundo = CFG.fundo || { normal: 1.0, narrando: NARR ? 0.18 : 1.0 };
  if (TEM_AUDIO) { filtro.push(`[0:a]aresample=48000,aformat=channel_layouts=stereo,volume=${volExpr(fundo.normal, fundo.narrando)}:eval=frame[fundo]`); mix.push('[fundo]'); }
  if (NARR) {
    entradasAudio.push('-i', path.join(PASTA, NARR));
    const ms = Math.round(NARR_INI * 1000);
    if (MUSICA) {
      filtro.push(`[${idx}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${ms}|${ms},apad,asplit=2[narr][narr_sc]`);
    } else {
      filtro.push(`[${idx}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${ms}|${ms},apad[narr]`);
    }
    mix.push('[narr]'); idx++;
  }
  if (MUSICA) {
    entradasAudio.push('-i', 'musica.wav');
    const mv = CFG.musicaVolume || { normal: 0.32, narrando: 0.11 };
    const sil = (CFG.musicaSilencio || []).filter((t) => Number.isFinite(+t) && t > 1).map((t) => `clip(min((t-${(t - 1.1).toFixed(2)})/0.6,(${(+t + 0.35).toFixed(2)}-t)/0.25),0,1)`);
    const corte = sil.length ? `,volume='1-0.92*${sil.reduce((a, e) => `max(${a},${e})`, '0')}':eval=frame` : '';
    if (NARR) {
      filtro.push(`[${idx}:a]volume=${(Number(mv.normal) || 0.30).toFixed(3)}${corte}[mus0]`);
      filtro.push('[mus0][narr_sc]sidechaincompress=threshold=0.012:ratio=8:attack=35:release=340:level_sc=1.6:makeup=1[mus]');
    } else {
      filtro.push(`[${idx}:a]volume=${volExpr(mv.normal, mv.narrando)}:eval=frame${corte}[mus]`);
    }
    mix.push('[mus]'); idx++;
  }
  if (AMBIENTE) { entradasAudio.push('-i', 'ambiente.wav'); filtro.push(`[${idx}:a]volume=${volExpr(0.45, 0.28)}:eval=frame[amb]`); mix.push('[amb]'); idx++; }
  mix.push('[1:a]');
}
if (LOGO) { entradasAudio.push('-i', LOGO); filtro.push(filtroLogo(MARCA, W, H, idx)); idx++; }
if (WEBCAM) { filtro.push(...filtroWebcam(idx)); idx++; for (let i = 0; i < filtro.length; i++) filtro[i] = filtro[i].replace('@APARECE@', WEBCAM.aparece); }
// imagens por cima (emojis/figurinhas): depois da legenda, antes da logo; caem de leve ao entrar
IMAGENS.forEach((im, k) => {
  entradasAudio.push('-loop', '1', '-framerate', String(FPS), '-t', DUR.toFixed(3), '-i', im.png);
  const lado = Math.max(16, Math.round(im.tam / 2) * 2), a = (+im.ini).toFixed(3), b = (+im.fim).toFixed(3);
  filtro.push(`[${idx}:v]scale=${lado}:${lado},format=rgba[img${k}]`);
  const saida = k === IMAGENS.length - 1 ? (LOGO ? '[vb]' : '[v]') : `[vimg${k + 1}]`;
  filtro.push(`[vimg${k}][img${k}]overlay=x=${Math.round(im.x - lado / 2)}:y='${Math.round(im.y - lado / 2)}-50*exp(-max(t-${a},0)*9)':enable='between(t,${a},${b})':eval=frame${saida}`);
  idx++;
});
// compressor (opcional, "compressor": true): segura os picos do bumbo quando o áudio é só música + efeitos,
// senão o loudnorm não consegue chegar a -14 LUFS sem estourar o pico (usado pelo animado.mjs sem narração)
const COMP = CFG.compressor ? 'acompressor=threshold=0.08:ratio=4:attack=3:release=120:makeup=2,alimiter=limit=0.7:level=false,' : '';
if (!mixEstudioPronto) {
  filtro.push(`${mix.join('')}amix=inputs=${mix.length}:normalize=0:duration=longest,atrim=0:${DUR.toFixed(3)},${COMP}loudnorm=I=-14:TP=-1.5:LRA=11${COMP ? ',aresample=48000,alimiter=limit=0.7:attack=1:release=60:level=false' : ''}[a]`);
}
const filtroTxt = filtro.join(';');
fs.writeFileSync(path.join(TRAB, 'filtro.txt'), filtroTxt);

// ------------------------------------------------------------------ gravar (placa de vídeo -> x264)
const codecs = [['h264_nvenc', '-preset', 'p6', '-rc', 'vbr', '-cq', '19', '-b:v', '0'], ['h264_qsv', '-global_quality', '20'], ['h264_amf', '-quality', 'quality'], ['libx264', '-preset', 'medium', '-crf', '18']];
// grava num arquivo temporário e só troca pelo definitivo no fim: se parar no meio (cancelar, queda de energia),
// o vídeo pronto anterior continua inteiro
const PARCIAL = path.join(TRAB, 'saida-parcial.mp4');
for (const [cod, ...op] of codecs) {
  console.log('Gravando com', cod, '...');
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-i', path.join(PASTA, VIDEO), '-i', 'efeitos.wav', ...entradasAudio, '-filter_complex_script', 'filtro.txt',
    '-map', '[v]', '-map', '[a]', '-c:v', cod, ...op, '-pix_fmt', 'yuv420p', '-r', String(FPS), '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', PARCIAL], { cwd: TRAB, stdio: ['ignore', 'inherit', 'inherit'] });
  if (r.status === 0) {
    if (VINHETAS[0] || VINHETAS[1]) colocarVinhetas(PARCIAL, cod, op);
    try { fs.renameSync(PARCIAL, path.join(PASTA, SAIDA)); }
    catch { // o vídeo antigo está aberto em algum programa
      try { fs.copyFileSync(PARCIAL, path.join(PASTA, SAIDA)); fs.rmSync(PARCIAL, { force: true }); }
      catch { console.log(`O ${SAIDA} está aberto em outro programa. Feche o vídeo e rode de novo (o novo ficou em ${PARCIAL}).`); process.exit(1); }
    }
    console.log('Pronto:', path.join(PASTA, SAIDA), `(${blocos.length} blocos de legenda)`); process.exit(0);
  }
}
fs.rmSync(PARCIAL, { force: true });
console.log('Não consegui gravar.'); process.exit(1);

/** webcam por cima: tempo (loop / acompanhando, cortada igual ao vídeo), formato (cantos arredondados ou círculo) e borda.
 *  A máscara e a borda são desenhadas 1 vez (1 quadro repetido): o geq por quadro deixaria a gravação lenta. */
function filtroWebcam(k) {
  const c = WEBCAM, f = [], b = c.borda, iw = c.bw - 2 * b, ih = c.bh - 2 * b;
  const N = Math.ceil(DUR * FPS) + FPS, A = c.ajuste, fx = (n) => (+n).toFixed(3);
  if (c.modo === 'loop') entradasAudio.push('-stream_loop', '-1');
  entradasAudio.push('-i', c.arq);
  const somA = (s) => `aresample=48000,aformat=channel_layouts=stereo${s ? ',' + s : ''}`;
  let fim = DUR;
  if (c.modo === 'loop') {
    f.push(`[${k}:v]${c.crop}fps=${FPS},trim=duration=${fx(DUR)},setpts=PTS-STARTPTS[camv]`);
    if (c.som) f.push(`[${k}:a]${somA(`atrim=duration=${fx(DUR)},asetpts=PTS-STARTPTS`)}[wca0]`);
  } else if (c.trechos) {
    // cada trecho do vídeo original (de, ate) vira o mesmo trecho da webcam (de - ajuste), na mesma velocidade
    const pedacos = []; let t = 0;
    for (const tr of c.trechos) {
      const s = Math.max(0, tr.de - A), e = Math.min(c.dur, (tr.ate ?? A + c.dur) - A);
      if (e - s > 0.02) { pedacos.push({ s, e, vel: tr.vel }); t += (e - s) / tr.vel; }
    }
    fim = t;
    const n = pedacos.length;
    if (!n) { f.push(`color=c=black:s=16x16:r=${FPS}:d=0.1[camv]`); fim = 0; }
    else {
      f.push(`[${k}:v]${c.crop}fps=${FPS},split=${n}${pedacos.map((_, i) => `[cs${i}]`).join('')}`);
      pedacos.forEach((p, i) => f.push(`[cs${i}]trim=start=${fx(p.s)}:end=${fx(p.e)},setpts=(PTS-STARTPTS)/${p.vel}[cp${i}]`));
      f.push(`${pedacos.map((_, i) => `[cp${i}]`).join('')}concat=n=${n}:v=1:a=0[camv]`);
      if (c.som) {
        f.push(`[${k}:a]${somA()},asplit=${n}${pedacos.map((_, i) => `[as${i}]`).join('')}`);
        pedacos.forEach((p, i) => f.push(`[as${i}]atrim=start=${fx(p.s)}:end=${fx(p.e)},asetpts=PTS-STARTPTS${p.vel !== 1 ? `,atempo=${p.vel}` : ''}[ap${i}]`));
        f.push(`${pedacos.map((_, i) => `[ap${i}]`).join('')}concat=n=${n}:v=0:a=1[wca0]`);
      }
    }
  } else if (A >= 0) { // a webcam começou depois: entra no segundo A
    f.push(`[${k}:v]${c.crop}fps=${FPS},setpts=PTS-STARTPTS+${fx(A)}/TB[camv]`);
    if (c.som) { const ms = Math.round(A * 1000); f.push(`[${k}:a]${somA(`adelay=${ms}|${ms}`)}[wca0]`); }
    fim = A + c.dur;
  } else { // a webcam começou antes: pula o começo dela
    f.push(`[${k}:v]${c.crop}fps=${FPS},trim=start=${fx(-A)},setpts=PTS-STARTPTS[camv]`);
    if (c.som) f.push(`[${k}:a]${somA(`atrim=start=${fx(-A)},asetpts=PTS-STARTPTS`)}[wca0]`);
    fim = c.dur + A;
  }
  if (c.som) { f.push(`[wca0]volume=${c.volume},apad,atrim=0:${fx(DUR)}[wca]`); mix.splice(mix.length - 1, 0, '[wca]'); }
  // forma: retângulo/quadrado com cantos arredondados ou círculo (distância até a borda, com 1 px de suavização)
  const forma = (w, h, raio) => {
    const d = `hypot(max(abs(X-${w / 2})-${w / 2 - raio}\\,0)\\,max(abs(Y-${h / 2})-${h / 2 - raio}\\,0))`;
    return `clip(${raio}-${d}+0.5\\,0\\,1)*255`;
  };
  const raio = (w, h) => (c.formato === 'circulo' ? Math.min(w, h) / 2 : Math.round(Math.min(w, h) * 0.09));
  const quadroFixo = `trim=end_frame=1,loop=loop=-1:size=1,trim=end_frame=${N},setpts=N/${FPS}/TB`;
  f.push(`[camv]scale=${iw}:${ih}:force_original_aspect_ratio=increase:flags=lanczos,crop=${iw}:${ih},setsar=1,format=yuva420p[camr]`);
  f.push(`color=c=black:s=${iw}x${ih}:r=${FPS},format=gray,trim=end_frame=1,geq=lum=${forma(iw, ih, raio(iw, ih))},loop=loop=-1:size=1,trim=end_frame=${N},setpts=N/${FPS}/TB[cammask]`);
  f.push(`[camr][cammask]alphamerge[cami]`);
  const aparece = `between(t\\,${fx(Math.max(0, c.modo === 'acompanhar' && !c.trechos && A > 0 ? A : 0))}\\,${fx(fim)})`;
  if (b > 0) {
    f.push(`color=c=0x${c.corBorda}:s=${c.bw}x${c.bh}:r=${FPS},format=yuva420p,${quadroFixo.split(',')[0]},geq=lum=p(X\\,Y):cb=p(X\\,Y):cr=p(X\\,Y):a=${forma(c.bw, c.bh, raio(c.bw, c.bh))},${quadroFixo.split(',').slice(1).join(',')}[camborda]`);
    f.push(`[vz][camborda]overlay=${c.x}:${c.y}:enable=${aparece}[vz2]`);
  }
  c.aparece = aparece; // o overlay da webcam (na linha do zoom) usa o mesmo intervalo
  return f;
}

/** abertura e encerramento da marca: junta [intro] + vídeo + [outro] (mesmo tamanho, 30 fps, áudio 48 kHz) e atrasa o .srt */
function colocarVinhetas(arq, cod, op) {
  const partes = [VINHETAS[0], arq, VINHETAS[1]].filter(Boolean);
  const temAudio = (f) => /Audio:/.test(String(spawnSync(FFMPEG, ['-hide_banner', '-i', f], { windowsHide: true }).stderr));
  const durDe = (f) => { const m = String(spawnSync(FFMPEG, ['-hide_banner', '-i', f], { windowsHide: true }).stderr).match(/Duration: (\d+):(\d+):([\d.]+)/); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0; };
  const ent = [], fil = [], cat = [];
  partes.forEach((f, i) => {
    ent.push('-i', f);
    fil.push(`[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=${FPS},format=yuv420p[v${i}]`);
    if (temAudio(f)) fil.push(`[${i}:a]aresample=48000,aformat=channel_layouts=stereo[a${i}]`);
    else fil.push(`anullsrc=r=48000:cl=stereo,atrim=0:${durDe(f).toFixed(3)}[a${i}]`);
    cat.push(`[v${i}][a${i}]`);
  });
  fil.push(`${cat.join('')}concat=n=${partes.length}:v=1:a=1[v][a]`);
  const saida = arq.replace(/\.mp4$/, '-vinhetas.mp4');
  console.log('Colocando a abertura/encerramento da marca...');
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...ent, '-filter_complex', fil.join(';'), '-map', '[v]', '-map', '[a]',
    '-c:v', cod, ...op, '-pix_fmt', 'yuv420p', '-r', String(FPS), '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', saida], { stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true });
  if (r.status !== 0) { console.log('Aviso: não consegui colocar as vinhetas da marca; o vídeo sai sem elas.'); return; }
  fs.renameSync(saida, arq);
  // legenda .srt: tudo atrasa o tempo da abertura
  const atraso = VINHETAS[0] ? durDe(VINHETAS[0]) : 0;
  const srt = path.join(PASTA, 'legenda.srt');
  if (atraso > 0 && fs.existsSync(srt)) {
    const ms = (t) => { const [h, m, x] = t.split(':'); const [s2, mi] = x.split(','); return ((+h * 60 + +m) * 60 + +s2) * 1000 + +mi; };
    const fmt = (v) => { const p = (n, k = 2) => String(n).padStart(k, '0'); return `${p(Math.floor(v / 3600000))}:${p(Math.floor(v / 60000) % 60)}:${p(Math.floor(v / 1000) % 60)},${p(Math.round(v % 1000), 3)}`; };
    fs.writeFileSync(srt, fs.readFileSync(srt, 'utf8').replace(/(\d\d:\d\d:\d\d,\d{3})/g, (t) => fmt(ms(t) + atraso * 1000)));
  }
}
