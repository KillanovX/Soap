// VolktraEditor — EDITOR DE LINHA DO TEMPO NA TELA (interface\editor-tela.mjs no servidor)
// Ajuste pequeno sem o Claude: cortar trechos, mover/editar textos que pulam, trocar/apagar palavra da legenda, mudar o zoom.
// PRÉVIA NA HORA: o navegador toca o vídeo-fonte e desenha por cima a legenda, os textos e o zoom (aproximação do editar.mjs).
// "Aplicar e gerar" grava no edicao.json e o servidor roda enxugar.mjs/editar.mjs (sem IA).
const ED = (() => {
  const $e = (s) => document.querySelector('#m-editor ' + s);
  const CORES = { verde: '#3AD645', vermelho: '#FF3B3B', branco: '#FFFFFF', ouro: '#FFC400' };
  const SONS = ['']; // '' = sem som
  // os efeitos do programa (Kit Premium / motor\efeitos.mjs) e os que o usuário importou (biblioteca Sons e músicas); lido uma vez ao carregar a tela
  fetch('/api/sons').then((r) => r.json()).then((d) => { for (const e of d.efeitos || []) if (!SONS.includes(e.id)) SONS.push(e.id); }).catch(() => {});
  let id = null, E = null, S = null, hist = [], ligado = false, raf = null, pps = 40, arrasto = null, timerJob = null;
  const v = () => $e('#ed-video');
  const fmt = (t) => { t = Math.max(0, t || 0); return `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`; };
  const copia = (x) => JSON.parse(JSON.stringify(x));
  // ---------- estado editável + desfazer ----------
  function guardar() { hist.push(JSON.stringify({ carimbos: S.carimbos, sons: S.sons, correcoes: S.correcoes, cortes: S.cortes, zoomInicio: S.zoomInicio, legY: S.legY, legTam: S.legTam })); if (hist.length > 80) hist.shift(); }
  function desfazer() { const h = hist.pop(); if (!h) return; Object.assign(S, JSON.parse(h)); S.sel = null; tudo(); }
  const sujo = () => hist.length > 0;
  // palavras com as trocas feitas aqui
  const palavras = () => E.palavras.map((p) => (S.correcoes[p.i] !== undefined ? { ...p, w: S.correcoes[p.i], mudou: true } : p));

  // ---------- prévia (canvas por cima do vídeo) ----------
  const fimCarimbo = (c) => Math.min(c.ate ?? E.duracao, E.duracao);
  function zoom(t) {
    let z = 1 + (S.zoomInicio ? 0.10 * Math.exp(-t * 3) : 0);
    for (const c of S.carimbos) {
      if (!c.zoom || t < c.t) continue;
      z += c.final ? c.zoom * Math.exp(-(t - c.t) * 5) + 0.035 * (t - c.t) : c.zoom * Math.exp(-(t - c.t) * 4.5);
    }
    return z;
  }
  function blocos() {
    const H = E.horizontal, MAXP = H ? 4 : 3, MAXL = H ? 26 : 18, out = []; let at = [];
    const fecha = () => { if (at.length) out.push(at); at = []; };
    for (const p of palavras()) {
      if (!String(p.w).trim()) continue;
      const w = String(p.w).replace(/[.,]+$/, '');
      const letras = at.reduce((s, x) => s + x.w.length + 1, 0) + w.length;
      if (at.length && (at.length >= MAXP || letras > MAXL || p.t0 - at.at(-1).t1 > 0.35)) fecha();
      at.push({ ...p, w: E.legenda.maiusculas !== false ? w.toLocaleUpperCase('pt-BR') : w });
      if (/[.,!?]$/.test(p.w)) fecha();
    }
    fecha();
    return out;
  }
  let cacheBlocos = null;
  function desenhar() {
    const cv = $e('#ed-sobre'), g = cv.getContext('2d'), W = E.W, H = E.H, t = v().currentTime;
    g.clearRect(0, 0, W, H);
    v().style.transform = `scale(${zoom(t).toFixed(4)})`;
    // legenda
    const L = E.legenda;
    if (L.ativa) {
      const b = (cacheBlocos ||= blocos()).find((x) => t >= x[0].t0 - 0.02 && t <= x.at(-1).t1 + 0.15);
      if (b) {
        const tam = Math.round((E.horizontal ? 76 : 92) * S.legTam / 100), fam = `"${typeof familiaCss === 'function' ? familiaCss(L.fonte) : 'Arial Black'}", "Arial Black"`;
        const pop = Math.min(1, (t - b[0].t0) / 0.12), esc = 0.85 + 0.15 * pop;
        g.save(); g.translate(W / 2, S.legY); g.scale(esc, esc);
        g.font = `900 ${tam}px ${fam}`; g.textBaseline = 'middle'; g.lineJoin = 'round';
        const esp = g.measureText(' ').width, larg = b.map((p) => g.measureText(p.w).width), total = larg.reduce((s, x) => s + x, 0) + esp * (b.length - 1);
        let x = -total / 2;
        b.forEach((p, k) => {
          const falando = t >= p.t0 && t < p.t1 + 0.05, visivel = L.estilo !== 'revelar' || t >= p.t0;
          if (visivel) {
            if (L.estilo === 'caixa' && falando) { g.fillStyle = L.destaque; g.beginPath(); g.roundRect(x - tam * 0.12, -tam * 0.62, larg[k] + tam * 0.24, tam * 1.2, tam * 0.18); g.fill(); }
            g.lineWidth = tam * 0.17; g.strokeStyle = L.contorno; if (!(L.estilo === 'caixa' && falando)) g.strokeText(p.w, x, 0);
            g.fillStyle = L.estilo === 'caixa' && falando ? L.caixaTexto : falando && L.estilo !== 'simples' ? L.destaque : L.cor;
            if (p.mudou) { g.save(); g.shadowColor = '#00D1FF'; g.shadowBlur = 18; }
            g.fillText(p.w, x, 0);
            if (p.mudou) g.restore();
          }
          x += larg[k] + esp;
        });
        g.restore();
      }
    }
    // textos que pulam
    for (const [k, c] of S.carimbos.entries()) {
      const fim = fimCarimbo(c);
      if (t < c.t || t > fim) continue;
      const linhas = String(c.txt).split('|'), maior = Math.max(...linhas.map((s) => s.length));
      const tam = Math.min(c.final ? (E.horizontal ? 170 : 190) : (E.horizontal ? 110 : 118), Math.floor((E.horizontal ? 1700 : 920) / (0.8 * maior)));
      const y = c.y ?? (c.final ? E.carimboY - 20 : E.carimboY);
      const ms = (t - c.t) * 1000, esc = ms < 110 ? 1.7 - (0.78 * ms) / 110 : ms < 190 ? 0.92 + (0.08 * (ms - 110)) / 80 : 1;
      const alfa = c.final ? 1 : Math.min(1, Math.max(0, (fim - t) / 0.18));
      const giro = c.final ? -3 : (c.t * 7) % 2 > 1 ? 4 : -4;
      g.save(); g.globalAlpha = alfa; g.translate(W / 2, y); g.rotate((giro * Math.PI) / 180); g.scale(esc, esc);
      g.font = `900 ${tam}px "Arial Black"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      linhas.forEach((l, i) => {
        const yy = (i - (linhas.length - 1) / 2) * tam * 1.05;
        g.lineWidth = 22; g.strokeStyle = '#000'; g.strokeText(l, 0, yy); g.fillStyle = CORES[c.cor || 'branco']; g.fillText(l, 0, yy);
      });
      if (S.sel?.tipo === 'carimbo' && S.sel.i === k) { g.strokeStyle = '#00D1FF'; g.lineWidth = 6; g.setLineDash([16, 10]); const w = maior * tam * 0.7; g.strokeRect(-w / 2, -tam * linhas.length * 0.6, w, tam * linhas.length * 1.2); }
      g.restore();
      if (c.final && t - c.t < 0.35) { g.fillStyle = `rgba(255,255,255,${0.8 * (1 - (t - c.t) / 0.35)})`; g.fillRect(0, 0, W, H); }
    }
    // logo da marca (marca d'água)
    if (E.logoImg?.complete) {
      const lw = W * E.logoTam / 100, lh = lw * E.logoImg.height / E.logoImg.width, mx = W * 0.045, vert = H > W;
      const x = E.logoPos.endsWith('dir') ? W - lw - mx : mx, y = E.logoPos.startsWith('sup') ? H * (vert ? 0.09 : 0.05) : H - lh - H * (vert ? 0.21 : 0.06);
      g.globalAlpha = E.logoOpac; g.drawImage(E.logoImg, x, y, lw, lh); g.globalAlpha = 1;
    }
    // trecho que vai ser cortado: pula (a prévia já mostra como fica)
    if (!v().paused) { const c = S.cortes.find(([a, b]) => t >= a && t < b - 0.05); if (c) v().currentTime = c[1]; }
    $e('#ed-tempo').textContent = `${fmt(t)} / ${fmt(E.duracao)}`;
    $e('#ed-cabeca').style.left = t * pps + 'px';
  }
  function laco() { desenhar(); raf = requestAnimationFrame(laco); }

  // ---------- linha do tempo ----------
  function linhaDoTempo() {
    const larg = Math.max(E.duracao * pps, $e('#ed-rolagem').clientWidth - 2);
    $e('#ed-faixas').style.width = larg + 'px';
    // régua
    const passo = pps >= 80 ? 1 : pps >= 30 ? 2 : pps >= 12 ? 5 : 10;
    let r = '';
    for (let s = 0; s <= E.duracao; s += passo) r += `<span style="left:${s * pps}px">${fmt(s).replace(/\.\d$/, '')}</span>`;
    $e('#ed-regua').innerHTML = r;
    // fala
    $e('#ed-f-fala').innerHTML = palavras().map((p, k) => `<div class="ed-pal ${p.mudou ? 'mudou' : ''} ${p.w === '' ? 'apagada' : ''} ${S.sel?.tipo === 'palavra' && S.sel.i === k ? 'sel' : ''}" data-k="${k}" style="left:${p.t0 * pps}px;width:${Math.max(4, (p.t1 - p.t0) * pps - 1)}px" title="${esc(p.w)}">${pps >= 35 ? esc(p.w || '∅') : ''}</div>`).join('');
    // textos
    $e('#ed-f-textos').innerHTML = S.carimbos.map((c, k) => `<div class="ed-car ${S.sel?.tipo === 'carimbo' && S.sel.i === k ? 'sel' : ''}" data-k="${k}" style="left:${c.t * pps}px;width:${Math.max(10, (fimCarimbo(c) - c.t) * pps)}px;--c:${CORES[c.cor || 'branco']}">
      <span>${c.zoom ? ic('search') + ' ' : ''}${c.som ? ic('volume-2') + ' ' : ''}${esc(String(c.txt).replace(/\|/g, ' '))}</span><i class="ed-alca" data-alca="${k}"></i></div>`).join('');
    // cortes
    const sel = S.marca && S.marca[1] > S.marca[0] ? `<div class="ed-marca" style="left:${S.marca[0] * pps}px;width:${(S.marca[1] - S.marca[0]) * pps}px"></div>` : S.marca ? `<div class="ed-marca-in" style="left:${S.marca[0] * pps}px"></div>` : '';
    $e('#ed-f-cortes').innerHTML = S.cortes.map(([a, b], k) => `<div class="ed-corte ${S.sel?.tipo === 'corte' && S.sel.i === k ? 'sel' : ''}" data-k="${k}" style="left:${a * pps}px;width:${Math.max(4, (b - a) * pps)}px">${ic('scissors')} ${(b - a).toFixed(1)} s</div>`).join('') + sel;
  }
  // ---------- painel do item escolhido ----------
  function painel() {
    const p = $e('#ed-painel'), sel = S.sel;
    if (sel?.tipo === 'carimbo') {
      const c = S.carimbos[sel.i];
      p.innerHTML = `<h3>Texto que pula</h3>
        <label class="rotulo">Texto <small>(| = quebra de linha)</small></label><input class="campo" id="ed-c-txt" value="${esc(c.txt)}" maxlength="80">
        <label class="rotulo">Cor</label><div class="ed-cores">${Object.entries(CORES).map(([k, h]) => `<button class="${(c.cor || 'branco') === k ? 'sel' : ''}" data-cor="${k}" style="background:${h}" title="${k}"></button>`).join('')}</div>
        <div class="linha-2"><div><label class="rotulo">Começa</label><input class="campo" type="number" step="0.1" id="ed-c-t" value="${c.t}"></div><div><label class="rotulo">Termina</label><input class="campo" type="number" step="0.1" id="ed-c-ate" value="${fimCarimbo(c).toFixed(2)}"></div></div>
        <label class="rotulo">Zoom de impacto <b id="ed-c-zv">${Math.round((c.zoom || 0) * 100)}%</b></label><input type="range" id="ed-c-zoom" min="0" max="20" value="${Math.round((c.zoom || 0) * 100)}">
        <label class="rotulo">Som</label><select class="campo" id="ed-c-som">${SONS.map((s) => `<option value="${s}" ${(c.som || '') === s ? 'selected' : ''}>${s || 'nenhum'}</option>`).join('')}</select>
        <label class="ig-check"><input type="checkbox" id="ed-c-final" ${c.final ? 'checked' : ''}> Final (dourado, maior, com flash)</label>
        <button class="botao fantasma ed-apagar" id="ed-c-apagar">Apagar texto (Delete)</button>`;
      const muda = (f) => { guardar(); f(); tudo(false); };
      $e('#ed-c-txt').onchange = (e) => muda(() => { c.txt = e.target.value; });
      // Enter / Esc: sai do campo (aí os atalhos I, O, X, T, espaço voltam a valer)
      p.querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.target.blur(); e.stopPropagation(); } }));
      $e('#ed-c-txt').oninput = (e) => { c.txt = e.target.value; linhaDoTempo(); };
      $e('#ed-c-t').onchange = (e) => muda(() => { const d = fimCarimbo(c) - c.t; c.t = Math.max(0, +e.target.value); if (c.ate !== undefined) c.ate = +(c.t + d).toFixed(2); });
      $e('#ed-c-ate').onchange = (e) => muda(() => { c.ate = Math.max(c.t + 0.3, +e.target.value); });
      $e('#ed-c-zoom').oninput = (e) => { $e('#ed-c-zv').textContent = e.target.value + '%'; };
      $e('#ed-c-zoom').onchange = (e) => muda(() => { const z = +e.target.value / 100; if (z) c.zoom = z; else delete c.zoom; });
      $e('#ed-c-som').onchange = (e) => muda(() => { if (e.target.value) c.som = e.target.value; else delete c.som; });
      $e('#ed-c-final').onchange = (e) => muda(() => { if (e.target.checked) { c.final = true; c.cor = 'ouro'; } else delete c.final; });
      p.querySelectorAll('[data-cor]').forEach((b) => (b.onclick = () => muda(() => { c.cor = b.dataset.cor; })));
      $e('#ed-c-apagar').onclick = apagarSel;
      return;
    }
    if (sel?.tipo === 'palavra') {
      const w = palavras()[sel.i];
      p.innerHTML = `<h3>Palavra da legenda</h3><p class="dica" style="margin:0 0 8px">${fmt(w.t0)} · o vídeo toca a partir dela</p>
        <input class="campo" id="ed-p-w" value="${esc(w.w)}" ${E.editavel ? '' : 'disabled'}>
        ${E.editavel ? '' : '<p class="dica">Este vídeo foi feito antes do editor: aplique uma vez (qualquer mudança) para poder trocar palavras.</p>'}
        <div class="ed-botoes"><button class="botao" id="ed-p-ok" ${E.editavel ? '' : 'disabled'}>Trocar</button><button class="botao fantasma" id="ed-p-apagar" ${E.editavel ? '' : 'disabled'}>Tirar da legenda</button>
        ${S.correcoes[w.i] !== undefined ? '<button class="botao fantasma" id="ed-p-volta">Voltar ao original</button>' : ''}</div>
        <p class="dica">Só muda o texto da legenda (o som continua). Para tirar a fala, use ${ic('scissors')} Cortar.</p>`;
      const troca = (txt) => { guardar(); S.correcoes[w.i] = txt; cacheBlocos = null; tudo(false); };
      $e('#ed-p-ok') && ($e('#ed-p-ok').onclick = () => troca($e('#ed-p-w').value.trim()));
      $e('#ed-p-w').onkeydown = (e) => { if (e.key === 'Enter') troca(e.target.value.trim()); e.stopPropagation(); };
      $e('#ed-p-apagar') && ($e('#ed-p-apagar').onclick = () => troca(''));
      $e('#ed-p-volta') && ($e('#ed-p-volta').onclick = () => { guardar(); delete S.correcoes[w.i]; cacheBlocos = null; tudo(false); });
      return;
    }
    if (sel?.tipo === 'corte') {
      const [a, b] = S.cortes[sel.i];
      p.innerHTML = `<h3>Trecho cortado</h3><p>${fmt(a)} até ${fmt(b)} · ${(b - a).toFixed(1)} s</p><p class="dica">Na prévia o vídeo pula esse trecho. Ele sai de verdade quando você aplicar.</p>
        <button class="botao fantasma" id="ed-x-desfaz">Desfazer este corte</button>`;
      $e('#ed-x-desfaz').onclick = apagarSel;
      return;
    }
    p.innerHTML = `<h3>Ajustes gerais</h3>
      <label class="ig-check"><input type="checkbox" id="ed-g-zoom" ${S.zoomInicio ? 'checked' : ''}> Zoom no começo do vídeo</label>
      <label class="rotulo" style="margin-top:12px">Altura da legenda <b>${S.legY} px</b></label><input type="range" id="ed-g-y" min="${E.horizontal ? 500 : 900}" max="${E.horizontal ? 1000 : 1650}" value="${S.legY}">
      <label class="rotulo">Tamanho da legenda <b>${S.legTam}%</b></label><input type="range" id="ed-g-tam" min="60" max="150" value="${S.legTam}">
      <div class="ed-ajuda"><b>Como usar</b>
        <span>Clique na linha do tempo para ir até o ponto · <kbd>espaço</kbd> toca/pausa</span>
        <span>Arraste um texto para mudar quando ele aparece; puxe a ponta para mudar a duração</span>
        <span>Clique numa palavra para trocar ou tirar da legenda</span>
        <span><kbd>I</kbd> marca o começo, <kbd>O</kbd> o fim, <kbd>X</kbd> corta o trecho marcado</span>
        <span><kbd>T</kbd> novo texto aqui · <kbd>Delete</kbd> apaga o escolhido · <kbd>Ctrl+Z</kbd> desfaz</span></div>`;
    $e('#ed-g-zoom').onchange = (e) => { guardar(); S.zoomInicio = e.target.checked; tudo(false); };
    $e('#ed-g-y').oninput = (e) => { S.legY = +e.target.value; e.target.previousElementSibling.querySelector('b').textContent = S.legY + ' px'; };
    $e('#ed-g-y').onchange = () => { guardar(); rodape(); };
    $e('#ed-g-tam').oninput = (e) => { S.legTam = +e.target.value; e.target.previousElementSibling.querySelector('b').textContent = S.legTam + '%'; };
    $e('#ed-g-tam').onchange = () => { guardar(); rodape(); };
  }
  function rodape() {
    const n = hist.length;
    $e('#ed-status').textContent = n ? `${n} alteração(ões) não aplicada(s)${S.cortes.length ? ` · ${S.cortes.length} corte(s)` : ''}` : 'Sem alterações';
    $e('#ed-aplicar').disabled = !n || E.job?.rodando; $e('#ed-descartar').disabled = !n;
  }
  function tudo(comPainel = true) { cacheBlocos = null; linhaDoTempo(); if (comPainel) painel(); else if (S.sel?.tipo !== 'carimbo') painel(); rodape(); }

  // ---------- ações ----------
  function novoTexto() { guardar(); const t = +v().currentTime.toFixed(2); S.carimbos.push({ t, ate: +Math.min(E.duracao, t + 2).toFixed(2), txt: 'NOVO TEXTO', cor: 'branco', zoom: 0.08, som: 'whoosh' }); S.carimbos.sort((a, b) => a.t - b.t); S.sel = { tipo: 'carimbo', i: S.carimbos.findIndex((c) => c.t === t) }; tudo(); setTimeout(() => $e('#ed-c-txt')?.select(), 30); }
  function marcar(lado) {
    const t = +v().currentTime.toFixed(2);
    if (lado === 'in' || !S.marca) S.marca = [t, null]; else S.marca = [Math.min(S.marca[0], t), Math.max(S.marca[0], t)];
    linhaDoTempo();
  }
  function cortar() {
    if (!S.marca || !(S.marca[1] > S.marca[0] + 0.1)) { alert('Marque o começo (I) e o fim (O) do trecho que quer cortar.'); return; }
    guardar(); S.cortes.push([S.marca[0], S.marca[1]]); S.cortes.sort((a, b) => a[0] - b[0]); S.marca = null; S.sel = null; tudo();
  }
  function apagarSel() {
    const s = S.sel; if (!s) return;
    guardar();
    if (s.tipo === 'carimbo') S.carimbos.splice(s.i, 1);
    if (s.tipo === 'corte') S.cortes.splice(s.i, 1);
    if (s.tipo === 'palavra') S.correcoes[palavras()[s.i].i] = '';
    S.sel = null; tudo();
  }
  async function aplicar() {
    const tempo = S.cortes.reduce((s, [a, b]) => s + b - a, 0);
    if (!confirm(`Aplicar as alterações e gerar o vídeo de novo?\n\nRoda no seu computador, sem o Claude${S.cortes.length ? ` · ${S.cortes.length} trecho(s) cortado(s) (${tempo.toFixed(1)} s)` : ''}.\nO vídeo pronto atual só é trocado no fim.`)) return;
    const correcoes = {}; for (const [i, w] of Object.entries(S.correcoes)) correcoes[i] = w;
    const corpo = { carimbos: S.carimbos, sons: S.sons, correcoes, zoomInicio: S.zoomInicio, legenda: { y: S.legY, tamanho: S.legTam }, cortar: S.cortes };
    // solta o vídeo da prévia: o Windows não deixa trocar um arquivo aberto (o vídeo-fonte pode ser refeito)
    v().pause(); v().removeAttribute('src'); v().dataset.src = ''; v().load();
    await new Promise((ok) => setTimeout(ok, 400));
    const r = await fetch(`/api/projetos/${id}/editor/aplicar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    const d = await r.json(); if (!r.ok) return alert(d.erro);
    E.job = d; hist = []; acompanhar();
  }
  async function acompanhar() {
    clearTimeout(timerJob);
    let j; try { j = await (await fetch(`/api/projetos/${id}/editor/aplicar`)).json(); } catch { timerJob = setTimeout(acompanhar, 2000); return; }
    E.job = j; rodape();
    if (j.rodando) { $e('#ed-status').innerHTML = `<span class="girando"></span> ${esc(j.etapa)}…`; $e('#ed-aplicar').disabled = true; timerJob = setTimeout(acompanhar, 1500); return; }
    if (j.erro) { try { await carregar(); } catch {} $e('#ed-status').innerHTML = `<span style="color:var(--vermelho)">Não deu: ${esc(j.erro)}</span>`; return; }
    if (j.pronto) { await carregar(); $e('#ed-status').innerHTML = `${ic('check')} Vídeo gerado. <a href="#" id="ed-ver">${ic('play')} Ver o vídeo pronto</a>`; $e('#ed-ver').onclick = (e) => { e.preventDefault(); fechar(true); assistir(id, E.horizontal ? 'horizontal' : 'vertical'); }; }
  }
  async function carregar() {
    const r = await fetch(`/api/projetos/${id}/editor`); const d = await r.json();
    if (!r.ok) throw new Error(d.erro);
    E = d;
    if (E.logo) { E.logoImg = new Image(); E.logoImg.src = E.logo; }
    S = { carimbos: copia(E.carimbos), sons: copia(E.sons), correcoes: {}, cortes: [], zoomInicio: E.zoomInicio, legY: E.legenda.y, legTam: E.legenda.tamanho, sel: null, marca: null };
    hist = [];
    const cv = $e('#ed-sobre'); cv.width = E.W; cv.height = E.H;
    $e('#ed-palco').style.aspectRatio = `${E.W} / ${E.H}`;
    // encaixe: "cortar" preenche (foco), "fundo-borrado" mostra inteiro (o fundo borrado não aparece na prévia)
    const auto = Math.abs(E.fonteW / E.fonteH - E.W / E.H) > 0.05 ? 'fundo-borrado' : 'cortar';
    const enc = E.encaixe === 'auto' ? auto : E.encaixe;
    v().style.objectFit = enc === 'fundo-borrado' ? 'contain' : 'cover';
    v().style.objectPosition = `${E.focoX * 100}% ${E.focoY * 100}%`;
    for (const p of ['left', 'top', 'width', 'height', 'transformOrigin', 'clipPath']) v().style[p] = '';
    if (E.recorte) { // só a área recortada aparece: o <video> fica maior que o palco, deslocado para a área cair no lugar
      const R = E.recorte, cw = R.w * E.fonteW, ch = R.h * E.fonteH;
      const encR = E.encaixe === 'auto' ? (Math.abs(cw / ch - E.W / E.H) > 0.05 ? 'fundo-borrado' : 'cortar') : E.encaixe;
      const k = encR === 'fundo-borrado' ? Math.min(E.W / cw, E.H / ch) : Math.max(E.W / cw, E.H / ch);
      const fx = encR === 'fundo-borrado' ? 0.5 : E.focoX, fy = encR === 'fundo-borrado' ? 0.5 : E.focoY;
      const left = (E.W - cw * k) * fx - R.x * E.fonteW * k, top = (E.H - ch * k) * fy - R.y * E.fonteH * k;
      const largura = E.fonteW * k, altura = E.fonteH * k;
      Object.assign(v().style, { objectFit: 'fill', left: (left / E.W) * 100 + '%', top: (top / E.H) * 100 + '%', width: (largura / E.W) * 100 + '%', height: (altura / E.H) * 100 + '%',
        transformOrigin: `${((E.W / 2 - left) / largura) * 100}% ${((E.H / 2 - top) / altura) * 100}%`,
        clipPath: `inset(${R.y * 100}% ${(1 - R.x - R.w) * 100}% ${(1 - R.y - R.h) * 100}% ${R.x * 100}%)` }); // fora da área não aparece
    }
    if (v().dataset.src !== E.fonte) { v().dataset.src = E.fonte; v().src = E.fonte; }
    pps = Math.max(8, Math.min(120, ($e('#ed-rolagem').clientWidth - 20) / Math.max(1, E.duracao)));
    $e('#ed-zoom-linha').value = pps;
    tudo();
  }
  function fechar(forcar = false) {
    if (!forcar && sujo() && !confirm('Fechar sem aplicar as alterações?')) return;
    cancelAnimationFrame(raf); clearTimeout(timerJob); v().pause();
    document.querySelector('#m-editor').classList.add('escondido'); id = null;
    if (typeof naLista === 'function' && naLista()) carregarLista();
  }
  function tempoDoClique(e) { const r = $e('#ed-faixas').getBoundingClientRect(); return Math.max(0, Math.min(E.duracao, (e.clientX - r.left) / pps)); }
  function ligar() {
    $e('#ed-fechar').onclick = () => fechar();
    $e('#ed-play').onclick = () => (v().paused ? v().play() : v().pause());
    v().addEventListener('play', () => { $e('#ed-play').textContent = '⏸'; });
    v().addEventListener('pause', () => { $e('#ed-play').textContent = '▶'; });
    $e('#ed-novo-texto').onclick = novoTexto;
    $e('#ed-in').onclick = () => marcar('in'); $e('#ed-out').onclick = () => marcar('out'); $e('#ed-cortar').onclick = cortar;
    $e('#ed-desfazer').onclick = desfazer;
    $e('#ed-aplicar').onclick = aplicar;
    $e('#ed-descartar').onclick = () => { if (confirm('Descartar todas as alterações?')) carregar(); };
    $e('#ed-zoom-linha').oninput = (e) => { const t = v().currentTime; pps = +e.target.value; linhaDoTempo(); $e('#ed-rolagem').scrollLeft = t * pps - $e('#ed-rolagem').clientWidth / 2; };
    // linha do tempo: clicar = ir; arrastar texto = mover; arrastar a ponta = duração
    $e('#ed-faixas').addEventListener('pointerdown', (e) => {
      const alca = e.target.closest('[data-alca]'), car = e.target.closest('.ed-car'), pal = e.target.closest('.ed-pal'), cor = e.target.closest('.ed-corte');
      if (car) {
        const k = +car.dataset.k, c = S.carimbos[k];
        S.sel = { tipo: 'carimbo', i: k }; painel(); linhaDoTempo();
        arrasto = { k, modo: alca ? 'fim' : 'mover', x0: e.clientX, t0: c.t, fim0: fimCarimbo(c), guardou: false };
        e.preventDefault(); return;
      }
      if (pal) { S.sel = { tipo: 'palavra', i: +pal.dataset.k }; v().currentTime = palavras()[S.sel.i].t0; tudo(); return; }
      if (cor) { S.sel = { tipo: 'corte', i: +cor.dataset.k }; v().currentTime = S.cortes[S.sel.i][0]; tudo(); return; }
      S.sel = null; v().currentTime = tempoDoClique(e); tudo();
    });
    window.addEventListener('pointermove', (e) => {
      if (!arrasto) return;
      const dt = (e.clientX - arrasto.x0) / pps; if (Math.abs(dt) < 0.02) return;
      if (!arrasto.guardou) { guardar(); arrasto.guardou = true; }
      const c = S.carimbos[arrasto.k];
      if (arrasto.modo === 'mover') { const d = arrasto.fim0 - arrasto.t0; c.t = +Math.max(0, Math.min(E.duracao - 0.2, arrasto.t0 + dt)).toFixed(2); c.ate = +Math.min(E.duracao, c.t + d).toFixed(2); v().currentTime = c.t; }
      else c.ate = +Math.max(c.t + 0.3, Math.min(E.duracao, arrasto.fim0 + dt)).toFixed(2);
      linhaDoTempo();
    });
    // soltar: o texto continua selecionado (depois de reordenar pelo tempo, acha ele de novo)
    window.addEventListener('pointerup', () => { if (arrasto) { const obj = S.carimbos[arrasto.k]; arrasto = null; S.carimbos.sort((a, b) => a.t - b.t); S.sel = { tipo: 'carimbo', i: S.carimbos.indexOf(obj) }; tudo(); } });
    document.addEventListener('keydown', (e) => {
      if (!id || document.querySelector('#m-editor').classList.contains('escondido')) return;
      if (e.target.matches('input, textarea, select')) return;
      const k = e.key.toLowerCase();
      if (e.key === ' ') { e.preventDefault(); v().paused ? v().play() : v().pause(); }
      else if (k === 'i') marcar('in'); else if (k === 'o') marcar('out'); else if (k === 'x') cortar(); else if (k === 't') novoTexto();
      else if (e.key === 'Delete' || e.key === 'Backspace') apagarSel();
      else if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); desfazer(); }
      else if (e.key === 'ArrowLeft') v().currentTime = Math.max(0, v().currentTime - (e.shiftKey ? 1 : 1 / 30));
      else if (e.key === 'ArrowRight') v().currentTime = Math.min(E.duracao, v().currentTime + (e.shiftKey ? 1 : 1 / 30));
      else if (e.key === 'Escape') fechar();
    });
  }
  return {
    async abrir(x) {
      if (!ligado) { ligar(); ligado = true; }
      id = x;
      document.querySelector('#m-editor').classList.remove('escondido');
      $e('#ed-status').textContent = 'Carregando…';
      try { await carregar(); } catch (e) { $e('#ed-status').textContent = e.message; return; }
      const p = (typeof PROJETOS !== 'undefined' ? PROJETOS : []).find((y) => y.id === id);
      $e('#ed-titulo').textContent = 'Editor · ' + (p?.titulo || id);
      cancelAnimationFrame(raf); laco();
      if (E.job?.rodando) acompanhar();
    },
  };
})();
