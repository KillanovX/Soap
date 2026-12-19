// VolktraEditor — telas: Cortes para Shorts, Carrossel/post, Thumbnail, Gravar narração (teleprompter)
// e a janela de cortes/slides prontos. Carregado DEPOIS do script principal do index.html: usa as funções dele
// ($, $$, esc, slug, irPara, enviarPedido, criarLegenda, criarListaVideos, ligarSoltar, ligarOpcoes, previaPasta,
//  prepararBotao, valorUnico, escolherUnico, FONTES, familiaCss, aoMudarFontes, PROJETOS, V...).

/* ================= CORTES PARA SHORTS (pedido tipo "cortes" → motor\cortes.mjs) ================= */
const CT = (() => {
  const form = $('#tela-cortes .formulario');
  const SES = document.querySelector('meta[name="volktra-sessao"]')?.content || '';
  let enxugar = 'sim', leg = null, origem = 'arquivo', tipoLayout = 'normal';
  let link = { info: null, projeto: null, baixado: false, timer: null, aovivo: false, previa: null };
  // áreas marcadas (frações do quadro original)
  const ret = { cam: { x: 0.02, y: 0.64, w: 0.27, h: 0.33 }, jogo: { x: 0, y: 0, w: 1, h: 1 } };
  const validar = () => { botao(); leg?.desenhar(); };
  const videos = criarListaVideos($('#c-soltar'), $('#c-lista'), { aoMudar: () => { validar(); carregarQuadro(); }, semAvisos: true, orientacao: () => 'vertical' });
  leg = criarLegenda($('#c-legenda'), { orientacao: () => 'vertical', video: () => videos.itens[0] });
  previaPasta($('#c-titulo'), $('#c-pasta'), validar);
  ligarOpcoes($('#c-enxugar'), (v) => { enxugar = v; });

  /* ---------- origem: arquivo ou link ---------- */
  function escolherOrigem(o) {
    origem = o;
    $$('#c-origem .th-origem').forEach((b) => b.classList.toggle('sel', b.dataset.v === o));
    $('#c-src-arquivo').classList.toggle('escondido', o !== 'arquivo');
    $('#c-src-link').classList.toggle('escondido', o !== 'link');
    $('#c-src-baixados').classList.toggle('escondido', o !== 'baixados');
    $('#c-chat-op').classList.toggle('escondido', o === 'arquivo'); // vídeo do computador não tem chat
    if (o === 'baixados') listarBaixados();
    carregarQuadro(); validar();
  }
  // trocar de origem: só não pode no meio/depois de um download novo (o projeto já foi criado para ele)
  $('#c-origem').addEventListener('click', (e) => {
    const b = e.target.closest('.th-origem'); if (!b || b.dataset.v === origem) return;
    if (link.baixado && origem === 'link') return;
    if (origem === 'baixados') soltarBaixado();
    escolherOrigem(b.dataset.v);
  });

  /* ---------- vídeos já baixados (reaproveita a pasta do projeto) ---------- */
  let baixados = [];
  const tamanhoTxt = (b) => (b >= 1e9 ? (b / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' GB' : Math.round(b / 1e6) + ' MB');
  async function listarBaixados() {
    const alvo = $('#c-baixados');
    alvo.innerHTML = '<small style="color:var(--texto-3)">Procurando…</small>';
    try { baixados = await (await fetch('/api/baixados')).json(); } catch { baixados = []; }
    if (!baixados.length) { alvo.innerHTML = '<div class="vazio">Nenhum vídeo baixado ainda. Use a opção Link.</div>'; return; }
    alvo.innerHTML = baixados.map((v) => `<button class="c-baixado${link.projeto === v.id ? ' sel' : ''}" data-id="${esc(v.id)}">
        <b>${esc(v.titulo)}</b>
        <small>${esc([v.origem?.canal, v.origem?.plataforma].filter(Boolean).join(' · '))}${v.origem ? ' · ' : ''}${hms(v.duracao)} · ${tamanhoTxt(v.tamanho)} · baixado em ${new Date(v.em).toLocaleDateString('pt-BR')}</small>
        <span>${v.transcrito ? '<i class="ok">fala já reconhecida</i>' : ''}${v.temCortes ? '<i>já tem cortes</i>' : ''}${v.trecho ? '<i>só um trecho</i>' : ''}</span>
      </button>`).join('');
  }
  function soltarBaixado() {
    if (origem !== 'baixados' || !link.projeto) return;
    link = { info: null, projeto: null, baixado: false, timer: null };
    $('#c-titulo').disabled = false; $('#c-titulo').value = ''; $('#c-titulo').dispatchEvent(new Event('input'));
  }
  $('#c-baixados').addEventListener('click', (e) => {
    const b = e.target.closest('.c-baixado'); if (!b) return;
    const v = baixados.find((x) => x.id === b.dataset.id); if (!v) return;
    link = { info: null, projeto: v.id, baixado: true, timer: null };
    // o pedido vai para a MESMA pasta: o nome tem que ser o do projeto
    $('#c-titulo').value = v.titulo; $('#c-titulo').dispatchEvent(new Event('input')); $('#c-titulo').disabled = true;
    $$('#c-baixados .c-baixado').forEach((x) => x.classList.toggle('sel', x === b));
    $('.erro-msg', form).textContent = v.temCortes ? 'Atenção: esse vídeo já tem cortes; enviar de novo refaz os cortes dessa pasta.' : '';
    carregarQuadro(); validar();
    aplicarLayout(v.layout);
  });
  const hms = (s) => (s ? `${Math.floor(s / 3600)}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '?');
  async function verLink() {
    const b = $('#c-link-ver'), caixa = $('#c-link-info');
    const url = $('#c-link').value.trim(); if (!url) return $('#c-link').focus();
    b.disabled = true; b.textContent = 'Procurando…'; caixa.classList.remove('escondido'); caixa.innerHTML = '<small>Lendo o link (na primeira vez o app baixa o yt-dlp, ~18 MB)…</small>';
    try {
      const r = await fetch('/api/link/info', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ link: url }) });
      const d = await r.json(); if (!r.ok) throw new Error(d.erro);
      link.info = d;
      caixa.innerHTML = `${d.thumb ? `<img src="${esc(d.thumb)}" alt="" referrerpolicy="no-referrer">` : ''}<div><b>${esc(d.titulo)}</b><small>${esc(d.canal)} · ${esc(d.plataforma)} · ${hms(d.duracao)}${d.foiLive ? ' · era uma live' : ''}${d.altura ? ' · ' + d.altura + 'p' : ''}</small></div>`;
      if (!slug($('#c-titulo').value)) { $('#c-titulo').value = d.titulo.replace(/\s+\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/, '').slice(0, 60); $('#c-titulo').dispatchEvent(new Event('input')); }
      mostrarAoVivo(!!d.aoVivo);
    } catch (e) { link.info = null; caixa.innerHTML = `<span style="color:var(--vermelho)">${esc(e.message)}</span>`; }
    finally { b.disabled = false; b.textContent = 'Ver vídeo'; validar(); }
  }
  $('#c-link-ver').onclick = verLink;
  $('#c-link').onkeydown = (e) => { if (e.key === 'Enter') verLink(); };
  $('#c-link').addEventListener('input', () => { if (link.aovivo) return; link.info = null; $('#c-link-info').classList.add('escondido'); mostrarAoVivo(false); validar(); });

  /* ---------- live AO VIVO: grava a partir de agora e faz cortes durante (interface\aovivo.mjs) ---------- */
  function mostrarAoVivo(sim) {
    $('#c-src-link').classList.toggle('ao-vivo', sim);
    $('#c-aovivo').classList.toggle('escondido', !sim);
  }
  async function comecarAoVivo() {
    const erro = $('.erro-msg', form);
    if (!slug($('#c-titulo').value)) { erro.textContent = 'Dê um nome antes de começar.'; return $('#c-titulo').focus(); }
    erro.textContent = '';
    const b = $('#c-aovivo-comecar'); b.disabled = true;
    try {
      if (!link.projeto) {
        const r = await fetch('/api/projetos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dadosPedido()) });
        const d = await r.json(); if (!r.ok) throw new Error(d.erro);
        link.projeto = d.id; $('#c-titulo').disabled = true;
      }
      const r = await fetch(`/api/projetos/${link.projeto}/aovivo`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ link: link.info?.link || $('#c-link').value.trim(), cortesACada: valorUnico($('#c-aovivo-freq')), modelo: typeof MODELO !== 'undefined' ? MODELO : '' }) });
      const d = await r.json(); if (!r.ok) throw new Error(d.erro);
      link.aovivo = true; $('#c-link').disabled = true;
      b.classList.add('escondido'); $('#c-aovivo-parar').classList.remove('escondido'); $('#c-aovivo-prog').classList.remove('escondido');
      acompanharAoVivo();
    } catch (e) { erro.textContent = e.message; b.disabled = false; }
  }
  async function acompanharAoVivo() {
    clearTimeout(link.timer);
    if (!link.aovivo || !link.projeto) return;
    let e; try { e = await (await fetch(`/api/projetos/${link.projeto}/aovivo`)).json(); } catch { link.timer = setTimeout(acompanharAoVivo, 3000); return; }
    $('#c-aovivo-txt').innerHTML = AV.resumo(e) + (link.baixado ? '' : ' · <b>espere o 1º minuto para marcar a webcam</b>');
    const fonte = e.previa || (e.status === 'encerrada' ? 'ao-vivo.mp4' : null);
    if (fonte && !link.baixado) { link.baixado = true; link.previa = fonte; carregarQuadro(); validar(); }
    // continua perguntando até a gravação terminar (no começo o estado ainda nem existe)
    if (!['encerrada', 'erro', 'parado'].includes(e.status)) link.timer = setTimeout(acompanharAoVivo, 3000);
    else $('#c-aovivo-parar').classList.add('escondido');
  }
  $('#c-aovivo-comecar').onclick = comecarAoVivo;
  $('#c-aovivo-parar').onclick = async () => {
    if (!confirm('Parar de gravar a live?\n\nO que já foi gravado continua: o app termina de reconhecer a fala e junta tudo.')) return;
    await fetch(`/api/projetos/${link.projeto}/aovivo`, { method: 'DELETE' });
  };
  async function baixar() {
    const erro = $('.erro-msg', form);
    if (!slug($('#c-titulo').value)) { erro.textContent = 'Dê um nome antes de baixar.'; return $('#c-titulo').focus(); }
    erro.textContent = '';
    const b = $('#c-baixar'); b.disabled = true;
    try {
      if (!link.projeto) { // cria a pasta do projeto para receber o vídeo
        const r = await fetch('/api/projetos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dadosPedido()) });
        const d = await r.json(); if (!r.ok) throw new Error(d.erro);
        link.projeto = d.id;
        $('#c-titulo').disabled = true;
      }
      const r = await fetch(`/api/projetos/${link.projeto}/baixar`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ link: link.info?.link || $('#c-link').value.trim(), de: $('#c-de').value, ate: $('#c-ate').value, origem: link.info && { titulo: link.info.titulo, canal: link.info.canal, plataforma: link.info.plataforma } }) });
      const d = await r.json(); if (!r.ok) throw new Error(d.erro);
      $('#c-progresso').classList.remove('escondido'); $('#c-baixar-cancelar').classList.remove('escondido');
      ['#c-link', '#c-de', '#c-ate'].forEach((s) => ($(s).disabled = true));
      acompanhar();
    } catch (e) { erro.textContent = e.message; b.disabled = false; }
  }
  const FASES = { iniciando: 'Começando…', video: 'Baixando o vídeo', audio: 'Baixando o áudio', juntando: 'Juntando vídeo e áudio', trecho: 'Baixando o trecho', pronto: 'Pronto' };
  async function acompanhar() {
    clearTimeout(link.timer);
    let d; try { d = await (await fetch(`/api/projetos/${link.projeto}/baixar`)).json(); } catch { link.timer = setTimeout(acompanhar, 1500); return; }
    $('#c-progresso-barra').style.width = (d.pct || 0) + '%';
    $('#c-progresso-txt').textContent = d.status === 'erro' ? d.erro : `${FASES[d.fase] || 'Baixando'} · ${Math.round(d.pct || 0)}%${d.velocidade && d.velocidade !== 'N/A' ? ' · ' + d.velocidade : ''}${d.eta && d.eta !== 'N/A' && d.eta !== 'NA' ? ' · falta ' + d.eta : ''}`;
    $('#c-progresso').classList.toggle('erro', d.status === 'erro');
    if (d.status === 'baixando') { link.timer = setTimeout(acompanhar, 1000); return; }
    $('#c-baixar-cancelar').classList.add('escondido');
    if (d.status === 'pronto') {
      link.baixado = true;
      $('#c-baixar').innerHTML = ic('check') + ' Vídeo baixado';
      $('#c-progresso-txt').innerHTML = ic('check') + ' Baixado. Agora marque a webcam (passo 3, se for live) e envie.';
      carregarQuadro(); validar();
    } else { ['#c-link', '#c-de', '#c-ate'].forEach((s) => ($(s).disabled = false)); $('#c-baixar').disabled = false; }
  }
  $('#c-baixar').onclick = baixar;
  $('#c-baixar-cancelar').onclick = () => fetch(`/api/projetos/${link.projeto}/baixar`, { method: 'DELETE' });

  /* ---------- layout: marcar webcam/jogo e prévia 9:16 ---------- */
  const quadro = $('#c-quadro'), marcar = $('#c-marcar'), previa = $('#c-previa'), pctx = previa.getContext('2d');
  function fonteDoQuadro() {
    if (origem === 'arquivo') return videos.itens[0]?.url || null;
    return link.baixado && origem !== 'arquivo' ? `/projetos/${link.projeto}/arq/${link.aovivo ? link.previa : 'original.mp4'}` : null;
  }
  function carregarQuadro() {
    const src = fonteDoQuadro();
    $('#c-sem-video').classList.toggle('escondido', !!src);
    if (!src) { quadro.removeAttribute('src'); desenharPrevia(); return; }
    if (quadro.dataset.src === src) return;
    quadro.dataset.src = src; quadro.src = src;
  }
  quadro.addEventListener('loadedmetadata', () => {
    marcar.style.aspectRatio = `${quadro.videoWidth} / ${quadro.videoHeight}`;
    $('#c-quadro-t').max = quadro.duration || 1;
    quadro.currentTime = Math.min((quadro.duration || 1) * 0.2, 600);
    posicionarRets();
  });
  quadro.addEventListener('seeked', desenharPrevia);
  $('#c-quadro-t').addEventListener('input', () => { quadro.currentTime = +$('#c-quadro-t').value; });
  function posicionarRets() {
    for (const n of ['cam', 'jogo']) {
      const el = $('#c-ret-' + n), r = ret[n];
      Object.assign(el.style, { left: r.x * 100 + '%', top: r.y * 100 + '%', width: r.w * 100 + '%', height: r.h * 100 + '%' });
    }
    desenharPrevia();
  }
  // arrastar (mover) e o canto (redimensionar)
  for (const n of ['cam', 'jogo']) {
    const el = $('#c-ret-' + n);
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); el.setPointerCapture(e.pointerId);
      const caixa = marcar.getBoundingClientRect(), ini = { ...ret[n] }, x0 = e.clientX, y0 = e.clientY;
      const canto = e.target.tagName === 'I';
      const mover = (ev) => {
        const dx = (ev.clientX - x0) / caixa.width, dy = (ev.clientY - y0) / caixa.height, r = ret[n];
        if (canto) { r.w = Math.min(1 - r.x, Math.max(0.05, ini.w + dx)); r.h = Math.min(1 - r.y, Math.max(0.05, ini.h + dy)); }
        else { r.x = Math.min(1 - r.w, Math.max(0, ini.x + dx)); r.y = Math.min(1 - r.h, Math.max(0, ini.y + dy)); }
        posicionarRets();
      };
      const soltar = () => { el.removeEventListener('pointermove', mover); el.removeEventListener('pointerup', soltar); };
      el.addEventListener('pointermove', mover); el.addEventListener('pointerup', soltar);
    });
  }
  // a mesma conta do motor\layout.mjs (em escala 1/4)
  function desenharPrevia() {
    const W = 270, H = 480, k = W / 1080;
    pctx.fillStyle = '#050605'; pctx.fillRect(0, 0, W, H);
    if (!quadro.videoWidth || tipoLayout === 'normal') {
      pctx.fillStyle = '#5c675d'; pctx.font = '600 13px Segoe UI'; pctx.textAlign = 'center';
      pctx.fillText(tipoLayout === 'normal' ? 'Normal: o corte segue' : 'Anexe o vídeo', W / 2, H / 2 - 8);
      pctx.fillText(tipoLayout === 'normal' ? 'o rosto de quem fala' : 'para ver a prévia', W / 2, H / 2 + 12);
      return;
    }
    const VW = quadro.videoWidth, VH = quadro.videoHeight;
    const pinta = (r, x, y, w, h) => { // corta a região r (frações) para preencher x,y,w,h (cover)
      const sx = r.x * VW, sy = r.y * VH, sw = r.w * VW, sh = r.h * VH, esc = Math.max(w / sw, h / sh);
      const cw = w / esc, ch = h / esc;
      pctx.drawImage(quadro, sx + (sw - cw) / 2, sy + (sh - ch) / 2, cw, ch, x, y, w, h);
    };
    const pc = +$('#c-altura').value / 100, legPos = valorUnico($('#c-leg-pos')) || 'meio';
    let legY = 1440, emenda = null;
    if (tipoLayout === 'cam-jogo' || tipoLayout === 'jogo-cam') {
      const Hc = Math.round(1920 * pc), Hg = 1920 - Hc, camCima = tipoLayout === 'cam-jogo';
      pinta(ret.cam, 0, (camCima ? 0 : Hg) * k, W, Hc * k);
      pinta(ret.jogo, 0, (camCima ? Hc : 0) * k, W, Hg * k);
      emenda = camCima ? Hc : Hg;
      legY = legPos === 'meio' ? emenda : legPos === 'cima' ? 330 : 1440;
    } else if (tipoLayout === 'jogo-cam-canto') {
      pinta(ret.jogo, 0, 0, W, H);
      const Wc = 1080 * 0.42, hc = Wc * (ret.cam.h * VH) / (ret.cam.w * VW), x = valorUnico($('#c-canto')) === 'esq' ? 40 : 1080 - Wc - 40;
      pctx.fillStyle = '#22F23C'; pctx.fillRect(x * k, 270 * k, Wc * k, hc * k);
      pinta(ret.cam, (x + 6) * k, (270 + 6) * k, (Wc - 12) * k, (hc - 12) * k);
      legY = legPos === 'meio' ? 980 : legPos === 'cima' ? Math.min(1300, 270 + hc + 120) : 1440;
    } else {
      pinta(tipoLayout === 'cam' ? ret.cam : ret.jogo, 0, 0, W, H);
      legY = legPos === 'meio' ? 960 : legPos === 'cima' ? 330 : 1440;
    }
    if (emenda !== null) { pctx.fillStyle = '#22F23C'; pctx.fillRect(0, emenda * k - 1.5, W, 3); }
    // áreas cobertas pelo app + a legenda
    pctx.fillStyle = 'rgba(255,60,60,.18)'; pctx.fillRect(0, 0, W, 250 * k); pctx.fillRect(0, H - 350 * k, W, 350 * k);
    pctx.font = '900 19px "Arial Black", sans-serif'; pctx.textAlign = 'center'; pctx.textBaseline = 'middle'; pctx.lineJoin = 'round';
    pctx.lineWidth = 5; pctx.strokeStyle = '#000'; pctx.strokeText('LEGENDA AQUI', W / 2, legY * k);
    pctx.fillStyle = '#fff'; pctx.fillText('LEGENDA ', W / 2 - 28, legY * k); pctx.fillStyle = '#FFE500'; pctx.fillText('AQUI', W / 2 + 52, legY * k);
  }
  $('#c-layouts').addEventListener('click', (e) => {
    const b = e.target.closest('.c-layout'); if (!b) return;
    tipoLayout = b.dataset.v;
    $$('#c-layouts .c-layout').forEach((x) => x.classList.toggle('sel', x === b));
    $('#c-editor').classList.toggle('escondido', tipoLayout === 'normal');
    $('#c-rosto-op').classList.toggle('escondido', tipoLayout !== 'normal');
    $('#c-ret-cam').classList.toggle('escondido', tipoLayout === 'jogo');
    $('#c-ret-jogo').classList.toggle('escondido', tipoLayout === 'cam');
    $('#c-canto-bloco').classList.toggle('escondido', tipoLayout !== 'jogo-cam-canto');
    $('#c-altura-bloco').classList.toggle('escondido', !['cam-jogo', 'jogo-cam'].includes(tipoLayout));
    escolherUnico($('#c-leg-pos'), ['cam-jogo', 'jogo-cam'].includes(tipoLayout) ? 'meio' : 'baixo');
    carregarQuadro(); posicionarRets();
  });
  $('#c-altura').addEventListener('input', () => { $('#c-altura-txt').textContent = $('#c-altura').value + '%'; desenharPrevia(); });
  $$('#c-leg-pos .chip, #c-canto .chip').forEach((c) => c.addEventListener('click', () => setTimeout(desenharPrevia)));
  const r3 = (r) => ({ x: +r.x.toFixed(4), y: +r.y.toFixed(4), w: +r.w.toFixed(4), h: +r.h.toFixed(4) });
  const layoutEscolhido = () => (tipoLayout === 'normal' ? null : {
    tipo: tipoLayout, cam: r3(ret.cam), jogo: r3(ret.jogo), legenda: valorUnico($('#c-leg-pos')) || 'meio',
    canto: valorUnico($('#c-canto')) || 'dir', proporcaoCam: +$('#c-altura').value / 100,
  });

  // layout salvo no pedido (vídeo já baixado): webcam/jogo marcados, canto, legenda e altura da cam
  function aplicarLayout(l) {
    if (!l?.tipo) return;
    if (l.cam) Object.assign(ret.cam, l.cam);
    if (l.jogo) Object.assign(ret.jogo, l.jogo);
    $(`#c-layouts .c-layout[data-v="${l.tipo}"]`)?.click();
    if (l.legenda) escolherUnico($('#c-leg-pos'), l.legenda);
    if (l.canto) escolherUnico($('#c-canto'), l.canto);
    if (l.proporcaoCam) { $('#c-altura').value = Math.round(l.proporcaoCam * 100); $('#c-altura').dispatchEvent(new Event('input')); }
    posicionarRets(); desenharPrevia();
  }

  // cortes separados (um Short por momento) ou MELHORES MOMENTOS (vários trechos juntos num Short só)
  const modoCortes = () => valorUnico($('#c-modo'));
  const mostrarModoCortes = () => { const mm = modoCortes() === 'melhores'; $('#c-melhores').classList.toggle('escondido', !mm); $('#c-separados').classList.toggle('escondido', mm); };
  $('#c-modo').addEventListener('click', () => setTimeout(mostrarModoCortes));

  /* ---------- enviar ---------- */
  function dadosPedido() {
    return {
      titulo: $('#c-titulo').value.trim(), formato: 'cortes', orientacao: 'vertical',
      roteiro: $('#c-roteiro').value.trim() || 'Escolha os melhores momentos do vídeo.',
      musica: valorUnico($('#c-musica')) || null, plataformas: ['youtube', 'instagram', 'tiktok'],
      legenda: leg.valor(), modo: modoCortes(),
      quantidade: modoCortes() === 'melhores' ? valorUnico($('#c-mm-quantidade')) : valorUnico($('#c-quantidade')),
      duracaoCorte: modoCortes() === 'melhores' ? valorUnico($('#c-mm-duracao')) : valorUnico($('#c-duracao')),
      enxugar, chamadaFinal: $('#c-chamada').value.trim(), layout: layoutEscolhido(), chat: $('#c-chat').checked, revisar: $('#c-revisar').checked, seguirRosto: tipoLayout !== 'normal' || $('#c-rosto').checked,
    };
  }
  function faltando() {
    if (!slug($('#c-titulo').value)) return 'Dê um nome.';
    if (origem === 'arquivo' && !videos.itens.length) return 'Anexe o vídeo longo.';
    if (origem === 'link' && link.aovivo && !link.baixado) return 'Espere o 1º minuto da gravação (para marcar a webcam).';
    if (origem === 'link' && !link.baixado) return link.info?.aoVivo ? 'Clique em "Começar a gravar" (passo 2).' : 'Baixe o vídeo pelo link (passo 2).';
    if (origem === 'baixados' && !link.baixado) return 'Escolha um dos vídeos já baixados (passo 2).';
    return null;
  }
  const botao = () => {
    prepararBotao(form, faltando)();
    $('#c-baixar').disabled = link.baixado || !(link.info || /^https?:\/\//i.test($('#c-link').value.trim()));
  };
  $('.enviar', form).onclick = () => {
    const f = faltando(); if (f) return void ($('.erro-msg', form).textContent = f);
    if (origem === 'link' || origem === 'baixados') return enviarPedido(form, { ...dadosPedido(), continuar: true }, [], null);
    enviarPedido(form, dadosPedido(), videos.itens, null);
  };
  return {
    limpar() {
      clearTimeout(link.timer);
      videos.limpar(); leg.limpar();
      link = { info: null, projeto: null, baixado: false, timer: null, aovivo: false, previa: null };
      mostrarAoVivo(false); $('#c-aovivo-comecar').classList.remove('escondido'); $('#c-aovivo-comecar').disabled = false;
      $('#c-aovivo-parar').classList.add('escondido'); $('#c-aovivo-prog').classList.add('escondido');
      ['#c-titulo', '#c-roteiro', '#c-chamada', '#c-link', '#c-de', '#c-ate'].forEach((s) => { $(s).value = ''; $(s).disabled = false; });
      $('#c-titulo').dispatchEvent(new Event('input'));
      $('#c-link-info').classList.add('escondido'); $('#c-progresso').classList.add('escondido');
      $('#c-baixar').textContent = 'Baixar vídeo';
      escolherUnico($('#c-quantidade'), 'auto'); escolherUnico($('#c-duracao'), 'auto'); escolherUnico($('#c-musica'), '');
      escolherUnico($('#c-modo'), 'separados'); escolherUnico($('#c-mm-duracao'), '60'); escolherUnico($('#c-mm-quantidade'), '1'); mostrarModoCortes();
      enxugar = 'sim'; $$('#c-enxugar .opcao').forEach((o) => o.classList.toggle('sel', o.dataset.v === 'sim'));
      $('#c-rosto').checked = true;
      $('#c-layouts .c-layout[data-v="normal"]').click();
      quadro.removeAttribute('src'); delete quadro.dataset.src;
      escolherOrigem('arquivo');
    },
  };
})();

/* ================= CARROSSEL / POST (pedido tipo "carrossel" → motor\carrossel.mjs) ================= */
const KR = (() => {
  const form = $('#tela-carrossel .formulario');
  let formato = 'feed', visual = 'volktra', PAL = {}, fonte = 'montserrat-900.ttf';
  const FONTES_TITULO = ['montserrat-900.ttf', 'anton-400.ttf', 'bebas-neue-400.ttf', 'ariblk.ttf', 'archivo-black-400.ttf', 'bricolage-grotesque-800.ttf', 'russo-one-400.ttf', 'permanent-marker-400.ttf', 'dela-gothic-one-400.ttf', 'lilita-one-400.ttf'];
  const mats = [];
  const validar = () => botao();
  ligarOpcoes($('#k-formato'), (v) => { formato = v; });
  previaPasta($('#k-titulo'), $('#k-pasta'), validar);
  $('#k-roteiro').addEventListener('input', validar);
  ligarSoltar($('#k-soltar'), ehImagem, true, (arqs) => {
    for (const f of arqs) if (!mats.some((m) => m.arquivo.name === f.name)) mats.push({ arquivo: f, url: URL.createObjectURL(f) });
    desenharMats();
  });
  function desenharMats() {
    $('#k-lista').innerHTML = '';
    mats.forEach((m, i) => {
      const el = document.createElement('div');
      el.className = 'arquivo imagem';
      el.innerHTML = `<div class="miniatura"><img src="${m.url}" alt=""></div><div class="arq-info"><div class="arq-nome">${esc(m.arquivo.name)}</div><div class="arq-meta">materiais/${esc(m.arquivo.name)}</div><div class="barra escondido"><i></i></div></div><button class="remover" title="Remover">${ic('x')}</button>`;
      $('.remover', el).onclick = () => { URL.revokeObjectURL(m.url); mats.splice(i, 1); desenharMats(); };
      m.barra = $('.barra', el);
      $('#k-lista').append(el);
    });
  }
  async function carregarPaletas() {
    try { const d = await (await fetch('/api/visuais')).json(); PAL = d.paletas || {}; } catch { PAL = {}; }
    desenharPaletas();
  }
  function desenharPaletas() {
    $('#k-visual').innerHTML = Object.entries(PAL).map(([id, p]) => `
      <button class="paleta ${id === visual ? 'sel' : ''}" data-p="${esc(id)}">
        <div class="amostra" style="background:linear-gradient(${p.fundo[0]}, ${p.fundo[1]}); --a2:${p.acento}">
          <b style="color:${p.texto}">TEXTO <span style="color:${p.acento}">DESTAQUE</span></b><i style="background:${p.card}"></i>
        </div><small>${esc(p.nome)}</small>
      </button>`).join('');
    $$('#k-visual .paleta').forEach((b) => { b.onclick = () => { visual = b.dataset.p; desenharPaletas(); }; });
  }
  function desenharFontes() {
    const tem = FONTES_TITULO.filter((f) => FONTES.some((x) => x.arquivo === f));
    if (!tem.includes(fonte)) fonte = tem[0] || '';
    $('#k-fonte').innerHTML = tem.map((f) => {
      const x = FONTES.find((y) => y.arquivo === f);
      return `<button class="chip ${f === fonte ? 'sel' : ''}" data-v="${esc(f)}" style="font-family:'${familiaCss(f)}';font-size:17px;text-transform:uppercase">${esc(nomeBonito(x))}</button>`;
    }).join('');
    $$('#k-fonte .chip').forEach((c) => { c.onclick = () => { fonte = c.dataset.v; escolherUnico($('#k-fonte'), fonte); }; });
  }
  aoMudarFontes.push(desenharFontes);
  function faltando() {
    if (!slug($('#k-titulo').value)) return 'Dê um nome.';
    if (!$('#k-roteiro').value.trim()) return 'Escreva o assunto ou o conteúdo dos slides.';
    return null;
  }
  // modelos prontos do Kit Premium (premium\carrossel\carrossel-*.json): cores e fonte do título já escolhidas
  const kitModelos = async () => {
    let modelos = [];
    try { modelos = (await (await fetch('/api/modelos?tipo=carrossel')).json()).modelos || []; } catch {}
    if (!modelos.length) return;
    $('#k-bloco-modelo').classList.remove('escondido');
    const g = $('#k-modelo');
    for (const m of modelos) {
      const c = document.createElement('button'); c.type = 'button'; c.className = 'chip'; c.dataset.v = m.id;
      c.textContent = `${m.icone || '⭐'} ${m.nome}`; c.title = m.desc || '';
      c.onclick = () => {
        const ja = c.classList.contains('sel'); escolherUnico(g, ja ? '' : m.id);
        if (ja) return;
        if (m.visual && PAL[m.visual]) { visual = m.visual; desenharPaletas(); }
        if (m.fonteTitulo && FONTES.some((x) => x.arquivo === m.fonteTitulo)) { fonte = m.fonteTitulo; desenharFontes(); }
      };
      g.append(c);
    }
  };
  if (window.KIT_PRONTO) kitModelos(); else window.addEventListener('kit-premium', kitModelos);
  const botao = prepararBotao(form, faltando);
  $('.enviar', form).onclick = () => {
    const f = faltando(); if (f) return void ($('.erro-msg', form).textContent = f);
    const perfil = $('#k-perfil').value.trim();
    enviarPedido(form, {
      titulo: $('#k-titulo').value.trim(), formato: 'carrossel', orientacao: 'vertical', roteiro: $('#k-roteiro').value,
      musica: null, plataformas: ['instagram'], formatoPost: formato, visual, slides: valorUnico($('#k-slides')),
      fonteTitulo: fonte, perfil: perfil && !perfil.startsWith('@') ? '@' + perfil : perfil, chamadaFinal: $('#k-chamada').value.trim(), modelo: valorUnico($('#k-modelo')) || undefined,
    }, [], null, mats);
  };
  return {
    abrir() { if (!Object.keys(PAL).length) carregarPaletas(); desenharFontes(); },
    limpar() {
      ['#k-titulo', '#k-roteiro', '#k-perfil', '#k-chamada'].forEach((s) => { $(s).value = ''; });
      $('#k-titulo').dispatchEvent(new Event('input'));
      mats.forEach((m) => URL.revokeObjectURL(m.url)); mats.length = 0; desenharMats();
      formato = 'feed'; $$('#k-formato .opcao').forEach((o) => o.classList.toggle('sel', o.dataset.v === 'feed'));
      escolherUnico($('#k-slides'), 'auto'); escolherUnico($('#k-modelo'), ''); validar();
    },
  };
})();

/* ================= CORTES / SLIDES PRONTOS (janela) ================= */
const AJUSTES_RAPIDOS = ['Começar uns segundos antes', 'Terminar um pouco depois', 'Deixar mais curto', 'Trocar o título', 'Corrigir uma palavra da legenda', 'Mais textos que pulam', 'Outra chamada no final'];
async function abrirPecas(id) {
  let p = PROJETOS.find((x) => x.id === id);
  if (!p) { try { PROJETOS = await (await fetch('/api/projetos')).json(); p = PROJETOS.find((x) => x.id === id); } catch {} }
  if (!p) return;
  const url = (a, baixar) => `/projetos/${id}/arq/${a.split('/').map(encodeURIComponent).join('/')}${baixar ? '?baixar' : `?v=${p.versao}`}`;
  const cortes = p.tipo === 'cortes';
  $('#pc-titulo').textContent = p.titulo;
  $('#pc-meta').textContent = cortes ? `${p.pecas.length} corte(s) · vertical 9:16 · cada um com legenda .srt e texto para o post` : `${p.pecas.length} slide(s) · ${p.pecas[0]?.largura || 1080}×${p.pecas[0]?.altura || 1350}`;
  $('#pc-grade').className = 'pc-grade ' + (cortes ? 'cortes' : 'slides');
  $('#pc-grade').innerHTML = p.pecas.map((x, i) => cortes ? `
    <div class="pc-item">
      <video src="${url(x.arquivo)}" controls preload="metadata" playsinline></video>
      <b>${i + 1}. ${esc(x.titulo)}</b><small>${x.duracao ? Math.round(x.duracao) + ' s' : ''}</small>
      <div class="pc-botoes">
        <a class="botao" href="${url(x.arquivo, true)}">Baixar</a>
        <a class="botao fantasma" href="${url(x.srt, true)}" title="Legenda para subir na plataforma">.srt</a>
        <button class="botao fantasma" data-copiar="${esc(x.txt)}" title="Título, legenda do post e hashtags">Copiar texto</button>
        <button class="botao fantasma" data-ajustar="${i}" title="Pedir uma mudança só neste corte">${ic('pencil')} Ajustar</button>
      </div>
      <div class="pc-ajuste escondido" data-ajuste="${i}">
        <div class="pc-rapidos">${AJUSTES_RAPIDOS.map((r) => `<button class="chip" type="button">${esc(r)}</button>`).join('')}</div>
        <textarea class="campo" rows="3" placeholder="O que mudar neste corte? Ex.: começar uns 5 s antes, para mostrar o que ele viu."></textarea>
        <button class="botao" data-refazer="${i}">Refazer este corte</button>
      </div>
    </div>` : `
    <div class="pc-item">
      <img src="${url(x.arquivo)}" alt="Slide ${i + 1}" loading="lazy">
      <div class="pc-botoes"><b>${i + 1}</b><a class="botao fantasma" href="${url(x.arquivo, true)}">Baixar</a></div>
    </div>`).join('') || '<div class="vazio">Nada gerado ainda.</div>';
  const acoes = [`<button class="botao fantasma" onclick="fetch('/api/projetos/${id}/abrir',{method:'POST'})">Abrir pasta</button>`];
  if (cortes) acoes.unshift(`<button class="botao fantasma" onclick="fecharPecas(); RV.abrir('${id}')" title="Ajustar começo e fim e gerar de novo sem o Claude">${ic('scissors')} Revisar tempos</button>`);
  if (cortes) acoes.unshift(`<span class="pc-mais"><select class="campo" id="pc-mais-n"><option value="5">5</option><option value="10" selected>10</option><option value="15">15</option></select><button class="botao" id="pc-mais" title="O Claude procura mais momentos na live, sem repetir os cortes que já existem">+ Gerar mais cortes</button></span>`);
  if (!cortes) acoes.unshift('<button class="botao fantasma" data-copiar="carrossel/legenda-post.txt">Copiar legenda do post</button>', '<button class="botao" id="pc-todos">Baixar todos</button>');
  $('#pc-acoes').innerHTML = acoes.join('');
  $$('#m-pecas [data-copiar]').forEach((b) => {
    b.onclick = async () => {
      try {
        const txt = await (await fetch(url(b.dataset.copiar))).text();
        await navigator.clipboard.writeText(txt);
        const antes = b.textContent; b.innerHTML = 'Copiado ' + ic('check'); setTimeout(() => { b.textContent = antes; }, 1500);
      } catch { b.textContent = 'Não deu para copiar'; }
    };
  });
  // ajuste de UM corte: vira um pedido de ajuste para o Claude dizendo qual corte (número, título e tempos da live)
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  $$('#pc-grade [data-ajustar]').forEach((b) => (b.onclick = () => {
    const caixa = $(`#pc-grade [data-ajuste="${b.dataset.ajustar}"]`);
    caixa.classList.toggle('escondido'); if (!caixa.classList.contains('escondido')) $('textarea', caixa).focus();
  }));
  $$('#pc-grade .pc-rapidos .chip').forEach((c) => (c.onclick = () => {
    const t = c.closest('.pc-ajuste').querySelector('textarea');
    t.value = (t.value.trim() ? t.value.trim() + '\n' : '') + c.textContent; t.focus();
  }));
  $$('#pc-grade [data-refazer]').forEach((b) => (b.onclick = () => {
    const x = p.pecas[+b.dataset.refazer], t = b.closest('.pc-ajuste').querySelector('textarea');
    const txt = t.value.trim(); if (!txt) { t.focus(); return; }
    const n = x.n ?? +b.dataset.refazer + 1;
    const onde = x.inicio !== undefined ? ` (${mmss(x.inicio)}–${mmss(x.fim)} do vídeo longo)` : '';
    fecharPecas();
    editarAgora(id, null, `[Só o corte ${n} — "${x.titulo}"${onde}] ${txt}\n(Mude só esse corte no edicao.json e refaça só ele com  node motor\\cortes.mjs --pasta video-${id} --so ${n}. Não mexa nos outros cortes.)`);
  }));
  $('#pc-mais') && ($('#pc-mais').onclick = () => {
    const n = $('#pc-mais-n').value;
    fecharPecas();
    editarAgora(id, null, `Gere mais ${n} cortes NOVOS deste vídeo. Mantenha os ${p.pecas.length} cortes que já existem como estão (não refaça nenhum) e acrescente os novos no fim da lista "cortes" do edicao.json (numeração a partir do ${p.pecas.length + 1}). Não repita assunto nem trecho dos cortes atuais; procure no vídeo inteiro, principalmente nas partes que ainda não têm corte. Gere só os novos de uma vez com  node motor\\cortes.mjs --pasta video-${id} --so N1,N2,N3 (só os números novos).`);
  });
  $('#pc-todos') && ($('#pc-todos').onclick = () => p.pecas.forEach((x, i) => setTimeout(() => { const a = document.createElement('a'); a.href = url(x.arquivo, true); a.download = ''; document.body.append(a); a.click(); a.remove(); }, i * 350)));
  $('#m-pecas').classList.remove('escondido');
}
function fecharPecas() { $$('#m-pecas video').forEach((v) => v.pause()); $('#m-pecas').classList.add('escondido'); $('#pc-grade').innerHTML = ''; }
$('#pc-fechar').onclick = fecharPecas;
$('#m-pecas').addEventListener('click', (e) => { if (e.target.id === 'm-pecas') fecharPecas(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#m-pecas').classList.contains('escondido')) fecharPecas(); });

/* ================= THUMBNAIL (desenhada num canvas; salva em projetos\video-X\thumb.jpg) ================= */
const TH = (() => {
  const cv = $('#th-canvas'), ctx = cv.getContext('2d');
  const video = $('#th-video');
  const v = (s) => $(s).value;
  const MODELOS = { impacto: 'Impacto', faixa: 'Faixas', centro: 'Centro', dividido: 'Dividido', limpo: 'Limpo' };
  // camadas = imagens por cima ({ img, x, y, tam, giro, contorno, sombra, brilho, espelhar }); camSel = a escolhida (-1 = nenhuma)
  // textos = textos extras ({ texto, x, y, props }); alvoTexto = texto que os controles do bloco 4 editam (-1 = o principal)
  const st = { fmt: '16x9', projeto: '', foto: null, fx: 0.5, fy: 0.5, modelo: 'impacto', pos: {}, pronto: false,
    camadas: [], camSel: -1, textos: [], alvoTexto: -1, propsPrincipal: null, fundo: { tipo: 'degrade', semente: 1 },
    borroes: [], borSel: -1 }; // borroes = áreas borradas ({ x, y, w, h, tipo, forma, forca }; w/h em fração do lado menor da imagem)
  const W = () => (st.fmt === '16x9' ? 1280 : 1080), H = () => (st.fmt === '16x9' ? 720 : 1920);
  const extras = () => valoresMulti($('#th-extras'));
  let caixas = {}, arrasto = null;
  let origem = 'projeto', urlVideoAnexado = null; // de onde vem a imagem: projeto | video | imagem | fundo

  // mini (como aparece na lista do YouTube)
  const mini = document.createElement('div');
  mini.className = 'th-mini';
  mini.innerHTML = '<canvas width="246" height="138"></canvas><small>Assim ela aparece pequena na lista do YouTube: o texto ainda dá para ler?</small>';
  $('#tela-thumb .th-palco').append(mini);
  const miniCtx = $('canvas', mini).getContext('2d');

  // ---------- posições padrão de cada elemento (0–1 da tela) ----------
  function padrao(nome) {
    const h = st.fmt === '16x9', m = st.modelo;
    if (nome === 'texto') {
      if (h) return { impacto: { x: 0.05, y: 0.52 }, faixa: { x: 0.05, y: 0.6 }, centro: { x: 0.5, y: 0.76 }, dividido: { x: 0.045, y: 0.5 }, limpo: { x: 0.5, y: 0.8 } }[m];
      return { impacto: { x: 0.5, y: 0.6 }, faixa: { x: 0.5, y: 0.58 }, centro: { x: 0.5, y: 0.55 }, dividido: { x: 0.5, y: 0.22 }, limpo: { x: 0.5, y: 0.6 } }[m];
    }
    if (nome === 'camada') return h ? { x: 0.78, y: 0.58 } : { x: 0.5, y: 0.42 };
    return { foco: h ? { x: 0.72, y: 0.45 } : { x: 0.5, y: 0.4 }, curva: h ? { x: 0.7, y: 0.22 } : { x: 0.68, y: 0.3 }, seta: h ? { x: 0.62, y: 0.58 } : { x: 0.7, y: 0.4 }, circulo: h ? { x: 0.75, y: 0.45 } : { x: 0.5, y: 0.36 }, emoji: h ? { x: 0.9, y: 0.2 } : { x: 0.82, y: 0.2 }, selo: h ? { x: 0.08, y: 0.12 } : { x: 0.2, y: 0.17 } }[nome];
  }
  const pos = (nome) => st.pos[nome + st.fmt + (nome === 'texto' ? st.modelo : '')] || padrao(nome);
  const alinhar = () => (st.fmt === '16x9' && ['impacto', 'faixa', 'dividido'].includes(st.modelo) ? 'left' : 'center');

  // ---------- cores ----------
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16); const c = [n >> 16, (n >> 8) & 255, n & 255].map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const parecidas = (a, b) => Math.abs(lum(a) - lum(b)) < 0.12;

  // ---------- desenho ----------
  function areaFoto() {
    if (st.modelo !== 'dividido') return [0, 0, W(), H()];
    return st.fmt === '16x9' ? [W() * 0.4, 0, W() * 0.6, H()] : [0, H() * 0.36, W(), H() * 0.64];
  }
  // ---------- efeitos da imagem ----------
  const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const misturar = (a, b, k) => { const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16); const c = (s) => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k); return '#' + ((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, '0'); };
  const LOOKS = { vivido: 'saturate(1.3) contrast(1.12)', cinema: 'contrast(1.12) saturate(0.92)', dramatico: 'contrast(1.38) brightness(0.88) saturate(0.85)', quente: 'sepia(0.2) saturate(1.2)', frio: 'saturate(1.05) hue-rotate(-6deg)', neon: 'saturate(1.6) contrast(1.15)', pb: 'grayscale(1) contrast(1.25)' };
  // a foto com brilho/contraste/cor + look + nitidez é feita UMA vez (cache): arrastar texto e foto não refaz
  let proc = null;
  function fotoProcessada() {
    const f = st.foto; if (!f) return null;
    const look = valorUnico($('#th-look')), nit = +v('#th-nitidez');
    const chave = [look, nit, v('#th-brilho'), v('#th-contraste'), v('#th-saturacao')].join('|');
    if (proc && proc.foto === f && proc.chave === chave) return proc.c;
    const k = Math.min(1, 1920 / Math.max(f.width, f.height * 16 / 9)), w = Math.round(f.width * k), h = Math.round(f.height * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.filter = `brightness(${v('#th-brilho')}%) contrast(${v('#th-contraste')}%) saturate(${v('#th-saturacao')}%) ${LOOKS[look] || ''}`;
    x.drawImage(f, 0, 0, w, h); x.filter = 'none';
    const tingir = (estilo, modo, a) => { x.globalCompositeOperation = modo; x.globalAlpha = a; x.fillStyle = estilo; x.fillRect(0, 0, w, h); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; };
    if (look === 'cinema') { tingir('#0d5e6e', 'soft-light', 0.5); tingir('#ff9a4d', 'overlay', 0.14); }
    if (look === 'quente') tingir('#ff8a2a', 'soft-light', 0.32);
    if (look === 'frio') tingir('#2a7bff', 'soft-light', 0.35);
    if (look === 'neon') { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#ff2bd6'); g.addColorStop(1, '#00e5ff'); tingir(g, 'soft-light', 0.5); }
    if (look === 'dramatico') tingir('#000000', 'soft-light', 0.25);
    if (nit > 0) { // nitidez (unsharp mask): realça as bordas = foto "estourando" na lista do YouTube
      try {
        const b = document.createElement('canvas'); b.width = w; b.height = h;
        const bx = b.getContext('2d', { willReadFrequently: true });
        bx.filter = `blur(${Math.max(1, w / 1000).toFixed(1)}px)`; bx.drawImage(c, 0, 0);
        const im = x.getImageData(0, 0, w, h), d = im.data, bl = bx.getImageData(0, 0, w, h).data, amt = (nit / 100) * 1.8;
        for (let i = 0; i < d.length; i += 4) { d[i] += (d[i] - bl[i]) * amt; d[i + 1] += (d[i + 1] - bl[i + 1]) * amt; d[i + 2] += (d[i + 2] - bl[i + 2]) * amt; }
        x.putImageData(im, 0, 0);
      } catch {}
    }
    proc = { foto: f, chave, c };
    return c;
  }
  // ---------- fundos prontos (gerados por código) ----------
  // o programa tem o Degradê; os outros (Volktra, Circuito, Grade 3D, Aurora...) vêm do Kit Premium: premium\publico\thumb-fundos.js
  const FUNDOS = { degrade: { nome: 'Degradê', desenhar({ x, w, h, c1, c2, R, luz, vinheta }) {
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, c1); g.addColorStop(1, c2); x.fillStyle = g; x.fillRect(0, 0, w, h);
    luz(w * 0.2, h * 0.15, R * 0.45, '#ffffff', 0.18); vinheta(0.45);
  } } };
  let escolheuFundo = false; // o usuário já clicou num fundo (o kit carregando depois não troca a escolha)
  const sorteio = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  function girarCor(hex, graus) { // gira o matiz (HSL) para tirar uma 2ª cor que combina
    const n = parseInt(hex.slice(1), 16); let r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0, s = 0;
    if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
    h = (((h + graus) % 360) + 360) % 360;
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return '#' + [r, g, b].map((q) => Math.round((q + m) * 255).toString(16).padStart(2, '0')).join('');
  }
  function gerarFundo(tipo, c1, c2, w, h, semente) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'), r = sorteio(semente * 7919 + 13), s = Math.min(w, h) / 720, R = Math.hypot(w, h);
    const base = (cor = c2) => { x.fillStyle = cor; x.fillRect(0, 0, w, h); };
    const luz = (cx, cy, raio, cor, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, raio); g.addColorStop(0, hexA(cor, a)); g.addColorStop(1, hexA(cor, 0)); x.fillStyle = g; x.fillRect(0, 0, w, h); };
    const vinheta = (a) => { const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, R * 0.6); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`); x.fillStyle = g; x.fillRect(0, 0, w, h); };
    const fundo = FUNDOS[tipo] || FUNDOS.degrade;
    try { x.save(); fundo.desenhar({ x, w, h, c1, c2, r, semente, s, R, vert: h > w, base, luz, vinheta, hexA, misturar, girarCor }); }
    catch (e) { console.error('fundo', tipo, e); x.restore(); x.save(); FUNDOS.degrade.desenhar({ x, w, h, c1, c2, R, luz, vinheta }); }
    x.restore();
    return c;
  }
  // fundos do Kit Premium: só existem com o kit instalado (sem ele a rota responde 404 e fica só o Degradê)
  const scriptFundos = document.createElement('script');
  scriptFundos.src = '/thumb-fundos.js';
  scriptFundos.onload = () => {
    const kit = window.FUNDOS_KIT; if (!kit || typeof kit !== 'object') return;
    const todos = Object.fromEntries([...Object.entries(kit).filter(([, f]) => typeof f?.desenhar === 'function'), ['degrade', FUNDOS.degrade]]);
    for (const k of Object.keys(FUNDOS)) delete FUNDOS[k]; Object.assign(FUNDOS, todos); // os do kit primeiro, o Degradê no fim
    if (!escolheuFundo && st.fundo.tipo === 'degrade' && FUNDOS.volktra) st.fundo.tipo = 'volktra';
    $('#th-fundos').innerHTML = ''; fundoCache = null;
    if (origem === 'fundo') { desenharFundosProntos(); desenhar(); }
  };
  scriptFundos.onerror = () => scriptFundos.remove();
  document.head.append(scriptFundos);
  let fundoCache = null;
  function fundoAtual() {
    const c1 = v('#th-fundo-c1'), c2 = v('#th-fundo-c2'), chave = [st.fundo.tipo, c1, c2, st.fundo.semente, W(), H()].join('|');
    if (!fundoCache || fundoCache.chave !== chave) fundoCache = { chave, c: gerarFundo(st.fundo.tipo, c1, c2, W(), H(), st.fundo.semente) };
    return fundoCache.c;
  }
  function desenharFundosProntos() { // botões com a prévia de cada fundo, nas cores escolhidas
    const c1 = v('#th-fundo-c1'), c2 = v('#th-fundo-c2'), caixa = $('#th-fundos');
    if (!caixa.children.length) caixa.innerHTML = Object.entries(FUNDOS).map(([id, f]) => `<button type="button" class="th-fundo" data-v="${esc(id)}"><canvas width="160" height="90"></canvas><span>${esc(f.nome || id)}</span></button>`).join('');
    $$('.th-fundo', caixa).forEach((b) => {
      b.classList.toggle('sel', b.dataset.v === st.fundo.tipo);
      const cv2 = $('canvas', b); cv2.getContext('2d').drawImage(gerarFundo(b.dataset.v, c1, c2, 320, 180, st.fundo.semente), 0, 0, 160, 90);
    });
  }

  const tmp = document.createElement('canvas'), tmpCtx = tmp.getContext('2d');
  const focoAtivo = () => +v('#th-foco') > 0 || (!st.camadas.length && valoresMulti($('#th-fx')).some((f) => f === 'raios' || f === 'brilhoTras'));
  function desenharFoto() {
    const [ax, ay, aw, ah] = areaFoto();
    if (origem === 'fundo') st.foto = fundoAtual();
    if (!st.foto) {
      const g = ctx.createLinearGradient(0, 0, W(), H());
      g.addColorStop(0, '#1b2a1d'); g.addColorStop(1, '#050605');
      ctx.fillStyle = g; ctx.fillRect(ax, ay, aw, ah);
      ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.font = `600 ${Math.round(H() * 0.035)}px Segoe UI`; ctx.textAlign = 'center';
      ctx.fillText('escolha um vídeo, uma foto ou um fundo pronto', ax + aw / 2, ay + ah * 0.3);
      caixas.foto = null; return;
    }
    const img = fotoProcessada();
    const fw = img.width, fh = img.height, zoom = +v('#th-zoom');
    const esc_ = Math.max(aw / fw, ah / fh) * zoom, dw = fw * esc_, dh = fh * esc_;
    let dx = ax + aw / 2 - st.fx * dw, dy = ay + ah / 2 - st.fy * dh;
    dx = Math.min(ax, Math.max(ax + aw - dw, dx)); dy = Math.min(ay, Math.max(ay + ah - dh, dy));
    st.fx = (ax + aw / 2 - dx) / dw; st.fy = (ay + ah / 2 - dy) / dh;
    ctx.save(); ctx.beginPath(); ctx.rect(ax, ay, aw, ah); ctx.clip();
    const foco = +v('#th-foco');
    if (foco > 0) {
      // desfoque fora do foco: a foto borrada embaixo + a nítida por cima, recortada num círculo suave em volta da mira ⊕
      ctx.filter = `blur(${(2 + (foco / 100) * 16).toFixed(1)}px)`; ctx.drawImage(img, dx, dy, dw, dh); ctx.filter = 'none';
      if (tmp.width !== W() || tmp.height !== H()) { tmp.width = W(); tmp.height = H(); }
      tmpCtx.clearRect(0, 0, W(), H()); tmpCtx.globalCompositeOperation = 'source-over'; tmpCtx.drawImage(img, dx, dy, dw, dh);
      const p = pos('foco'), cx = p.x * W(), cy = p.y * H(), R = Math.max(W(), H()) * (0.6 - (foco / 100) * 0.32);
      const g = tmpCtx.createRadialGradient(cx, cy, R * 0.35, cx, cy, R);
      g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
      tmpCtx.globalCompositeOperation = 'destination-in'; tmpCtx.fillStyle = g; tmpCtx.fillRect(0, 0, W(), H()); tmpCtx.globalCompositeOperation = 'source-over';
      ctx.drawImage(tmp, 0, 0);
    } else ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
    caixas.foto = { dw, dh };
  }
  // raios de luz / brilho atrás (saem de trás da imagem por cima ou da mira ⊕), luz colorida de lado, vinheta
  function desenharLuzes() {
    const fx = valoresMulti($('#th-fx')), cor = v('#th-cor-fx'), w = W(), h = H();
    const c = st.camadas.length ? st.camadas[0] : pos('foco'), cx = c.x * w, cy = c.y * h;
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    if (fx.includes('raios')) {
      const R = Math.hypot(w, h), N = 18;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.7);
      g.addColorStop(0, hexA(cor, 0.9)); g.addColorStop(0.35, hexA(cor, 0.45)); g.addColorStop(1, hexA(cor, 0));
      ctx.fillStyle = g;
      for (let i = 0; i < N; i++) { const a0 = (i / N) * Math.PI * 2 + 0.12; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a0, a0 + (Math.PI / N) * 0.62); ctx.closePath(); ctx.fill(); }
    }
    if (fx.includes('brilhoTras')) {
      const r = Math.min(w, h) * 0.55, g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, hexA(cor, 0.95)); g.addColorStop(0.4, hexA(cor, 0.45)); g.addColorStop(1, hexA(cor, 0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    if (fx.includes('luz')) {
      const g = st.fmt === '16x9' ? ctx.createLinearGradient(w, 0, w * 0.45, 0) : ctx.createLinearGradient(0, 0, 0, h * 0.45);
      g.addColorStop(0, hexA(cor, 0.75)); g.addColorStop(1, hexA(cor, 0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
    const vin = +v('#th-vinheta');
    if (vin > 0) {
      const r = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.hypot(w, h) * 0.55);
      r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, `rgba(0,0,0,${((vin / 100) * 0.88).toFixed(2)})`);
      ctx.fillStyle = r; ctx.fillRect(0, 0, w, h);
    }
  }
  // granulado (ruído gerado uma vez por formato) e borda colorida: por cima de tudo
  let ruido = null;
  function desenharAcabamento() {
    const grao = +v('#th-grao'), w = W(), h = H();
    if (grao > 0) {
      if (!ruido || ruido.width !== w || ruido.height !== h) {
        ruido = document.createElement('canvas'); ruido.width = w; ruido.height = h;
        const rx = ruido.getContext('2d'), im = rx.createImageData(w, h), d = im.data;
        for (let i = 0; i < d.length; i += 4) { const g = 128 + (Math.random() - 0.5) * 255; d[i] = d[i + 1] = d[i + 2] = g; d[i + 3] = 255; }
        rx.putImageData(im, 0, 0);
      }
      ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = (grao / 100) * 0.45; ctx.drawImage(ruido, 0, 0); ctx.restore();
    }
    if (valoresMulti($('#th-fx')).includes('borda')) {
      const lw = Math.round(Math.min(w, h) * 0.022);
      ctx.save(); ctx.lineWidth = lw; ctx.strokeStyle = v('#th-cor-fx'); ctx.strokeRect(lw / 2, lw / 2, w - lw, h - lw);
      ctx.lineWidth = Math.max(2, lw * 0.18); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.strokeRect(lw * 1.1, lw * 1.1, w - lw * 2.2, h - lw * 2.2);
      ctx.restore();
    }
  }
  function sobreposicao() {
    const w = W(), h = H(), m = st.modelo, painel = v('#th-cor-painel');
    if (m === 'impacto') {
      const g = st.fmt === '16x9' ? ctx.createLinearGradient(0, 0, w * 0.75, 0) : ctx.createLinearGradient(0, h * 0.35, 0, h);
      g.addColorStop(0, st.fmt === '16x9' ? 'rgba(0,0,0,.85)' : 'rgba(0,0,0,0)'); g.addColorStop(st.fmt === '16x9' ? 0.5 : 0.45, 'rgba(0,0,0,.45)'); g.addColorStop(1, st.fmt === '16x9' ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,.85)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    if (m === 'centro' || m === 'impacto') {
      const r = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
      r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(0,0,0,.6)'); ctx.fillStyle = r; ctx.fillRect(0, 0, w, h);
    }
    if (m === 'centro') { const g = ctx.createLinearGradient(0, h * 0.45, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.75)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); }
    if (m === 'faixa') { ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(0, 0, w, h); }
    if (m === 'dividido') {
      ctx.fillStyle = painel; ctx.beginPath();
      if (st.fmt === '16x9') { ctx.moveTo(0, 0); ctx.lineTo(w * 0.47, 0); ctx.lineTo(w * 0.4, h); ctx.lineTo(0, h); }
      else { ctx.moveTo(0, 0); ctx.lineTo(w, 0); ctx.lineTo(w, h * 0.36); ctx.lineTo(0, h * 0.42); }
      ctx.closePath(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 40; ctx.fill(); ctx.shadowBlur = 0;
    }
  }
  const partes = (t) => { const out = []; String(t).toUpperCase().split(/(\*[^*]+\*)/).forEach((p) => { if (!p) return; const d = /^\*.*\*$/.test(p); out.push({ t: d ? p.slice(1, -1) : p, d }); }); return out; };
  /* imagem por cima (PNG do usuário): contorno branco tipo adesivo + sombra */
  const silhuetas = new WeakMap(); // img → { raio, canvas } (o contorno branco é feito uma vez por imagem)
  function silhueta(img, raio) {
    const c0 = silhuetas.get(img);
    if (c0 && c0.raio === raio) return c0.canvas;
    const c = document.createElement('canvas'); c.width = img.width + raio * 2; c.height = img.height + raio * 2;
    const x = c.getContext('2d');
    x.filter = 'brightness(0) invert(1)';
    for (let a = 0; a < 24; a++) { const ang = (a / 24) * Math.PI * 2; x.drawImage(img, raio + Math.cos(ang) * raio, raio + Math.sin(ang) * raio); }
    silhuetas.set(img, { raio, canvas: c });
    return c;
  }
  function desenharCamadas() {
    Object.keys(caixas).forEach((k) => { if (/^C\d+$/.test(k)) delete caixas[k]; });
    st.camadas.forEach((cam, i) => {
      const img = cam.img;
      const alt = H() * (st.fmt === '16x9' ? 0.95 : 0.55) * cam.tam / 100;
      const larg = alt * img.width / img.height;
      ctx.save(); ctx.translate(cam.x * W(), cam.y * H()); ctx.rotate((cam.giro * Math.PI) / 180);
      if (cam.espelhar) ctx.scale(-1, 1);
      const raio = Math.max(4, Math.round(img.width * 0.022)), k = larg / img.width;
      if (cam.brilho) { // brilho colorido em volta (separa o rosto/produto do fundo)
        ctx.save(); ctx.shadowColor = v('#th-cor-fx'); ctx.shadowBlur = alt * 0.09;
        const s = silhueta(img, raio);
        for (let j = 0; j < 2; j++) ctx.drawImage(s, -larg / 2 - raio * k, -alt / 2 - raio * k, s.width * k, s.height * k);
        ctx.restore();
      }
      if (cam.sombra) { ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10; }
      if (cam.contorno) {
        const s = silhueta(img, raio);
        ctx.drawImage(s, -larg / 2 - raio * k, -alt / 2 - raio * k, s.width * k, s.height * k);
        ctx.shadowColor = 'transparent';
      }
      ctx.drawImage(img, -larg / 2, -alt / 2, larg, alt);
      ctx.restore();
      // caixa de clique = o retângulo que contém a imagem girada
      const a = (cam.giro * Math.PI) / 180, bw = Math.abs(larg * Math.cos(a)) + Math.abs(alt * Math.sin(a)), bh = Math.abs(larg * Math.sin(a)) + Math.abs(alt * Math.cos(a));
      caixas['C' + i] = [cam.x * W() - bw / 2, cam.y * H() - bh / 2, bw, bh];
    });
  }
  // propriedades de um texto (fonte, estilo, tamanho, giro, cores): o texto escolhido lê os controles ao vivo; os outros, o que ficou guardado
  const lerTexto = () => ({ fonte: v('#th-fonte'), est: valorUnico($('#th-estilo-texto')) || 'classico', tam: +v('#th-tamanho'), giro: +v('#th-giro'), cor: v('#th-cor-texto'), dest: v('#th-cor-destaque'), contorno: v('#th-cor-contorno') });
  const propsDoTexto = (i) => (i === st.alvoTexto ? lerTexto() : i < 0 ? st.propsPrincipal : st.textos[i].props) || lerTexto();
  function desenharTextos() {
    desenharTexto(-1);
    Object.keys(caixas).forEach((k) => { if (/^L\d+$/.test(k)) delete caixas[k]; });
    st.textos.forEach((_, i) => desenharTexto(i));
  }
  function desenharTexto(idx) {
    const livre = idx >= 0, item = livre ? st.textos[idx] : null, chave = livre ? 'L' + idx : 'texto', pr = propsDoTexto(idx);
    const linhas = (livre ? item.texto.split('\n') : [v('#th-linha1'), v('#th-linha2')]).map((x) => x.trim()).filter(Boolean).slice(0, livre ? 4 : 2);
    if (!linhas.length) { caixas[chave] = null; return; }
    const h16 = st.fmt === '16x9', m = livre ? 'livre' : st.modelo, al = livre ? 'center' : alinhar();
    const fam = pr.fonte ? `"${pr.fonte}"` : '"Arial Black"';
    const base = (h16 ? 128 : 150) * pr.tam / 100;
    const maxW = livre ? W() * 0.94 : h16 ? (m === 'dividido' ? W() * 0.36 : al === 'left' ? W() * 0.6 : W() * 0.9) : W() * 0.86;
    const painel = v('#th-cor-painel');
    let cor = pr.cor, dest = pr.dest, contorno = pr.contorno, traco = true;
    if (m === 'dividido') { cor = lum(painel) > 0.45 ? '#111111' : '#FFFFFF'; traco = false; if (parecidas(dest, painel)) dest = lum(painel) > 0.45 ? '#E3121B' : '#FFE500'; }
    const est = m === 'faixa' ? 'faixa' : pr.est || 'classico';
    const brilho = extras().includes('brilho');
    const semSombra = () => { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; };
    const sombra = (tam) => { ctx.shadowColor = brilho ? painel : 'rgba(0,0,0,.6)'; ctx.shadowBlur = brilho ? tam * 0.5 : tam * 0.12; ctx.shadowOffsetY = brilho ? 0 : tam * 0.06; };
    // um pedaço de texto no estilo escolhido (o contorno/sombra vêm antes do preenchimento)
    function pintar(t, x, yc, fill, tam) {
      if (!traco || est === 'faixa' || est === 'etiqueta') { ctx.fillStyle = fill; ctx.fillText(t, x, yc); return; }
      ctx.strokeStyle = contorno;
      if (est === 'duplo') {
        ctx.lineWidth = tam * 0.36; ctx.strokeStyle = painel; sombra(tam); ctx.strokeText(t, x, yc); semSombra();
        ctx.lineWidth = tam * 0.17; ctx.strokeStyle = contorno; ctx.strokeText(t, x, yc);
      } else if (est === '3d') {
        const n = Math.max(4, Math.round(tam * 0.1)), lado = misturar(contorno, fill, 0.18);
        ctx.lineWidth = tam * 0.14; ctx.fillStyle = lado; ctx.strokeStyle = lado;
        ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = tam * 0.18; ctx.shadowOffsetY = tam * 0.06;
        ctx.strokeText(t, x + n, yc + n); semSombra();
        for (let i = n; i > 0; i--) { ctx.strokeText(t, x + i, yc + i); ctx.fillText(t, x + i, yc + i); }
        ctx.lineWidth = tam * 0.1; ctx.strokeStyle = contorno; ctx.strokeText(t, x, yc);
      } else if (est === 'neon') {
        // tubo de neon: contorno escuro (legível) + brilho na cor (texto branco brilha na cor das luzes) + miolo claro
        const n = parseInt(fill.slice(1), 16), quaseBranco = Math.min(n >> 16, (n >> 8) & 255, n & 255) > 210;
        const luz = quaseBranco ? v('#th-cor-fx') : fill;
        ctx.lineWidth = tam * 0.14; ctx.strokeStyle = contorno; ctx.strokeText(t, x, yc);
        ctx.shadowColor = luz; ctx.lineWidth = tam * 0.05; ctx.strokeStyle = luz;
        for (const b of [0.45, 0.2]) { ctx.shadowBlur = tam * b; ctx.strokeText(t, x, yc); }
        semSombra(); fill = misturar(luz, '#ffffff', 0.7);
      } else if (est === 'metal') {
        ctx.lineWidth = tam * 0.17; sombra(tam); ctx.strokeText(t, x, yc); semSombra();
        const g = ctx.createLinearGradient(0, yc - tam * 0.42, 0, yc + tam * 0.42);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, misturar(fill, '#ffffff', 0.4)); g.addColorStop(0.52, misturar(fill, '#000000', 0.28)); g.addColorStop(1, fill);
        fill = g;
      } else if (est === 'longa') {
        const L = Math.round(tam * 0.32); // sombra longa chapada (estilo flat)
        ctx.fillStyle = contorno; ctx.strokeStyle = contorno; ctx.lineWidth = tam * 0.1;
        for (let i = L; i > 0; i -= 1.5) { ctx.strokeText(t, x + i, yc + i); ctx.fillText(t, x + i, yc + i); }
        ctx.strokeText(t, x, yc);
      } else { // clássico
        ctx.lineWidth = tam * 0.17; sombra(tam); ctx.strokeText(t, x, yc); semSombra();
      }
      ctx.fillStyle = fill; ctx.fillText(t, x, yc);
    }
    const medidas = linhas.map((l, i) => {
      const ps = partes(l);
      ctx.font = `${base}px ${fam}`;
      const larg = ps.reduce((s, p) => s + ctx.measureText(p.t).width, 0);
      const tam = Math.min(base * (!livre && i === 1 && linhas.length > 1 ? 1.08 : 1), base * maxW / Math.max(1, larg));
      return { ps, tam };
    });
    const alturas = medidas.map((x) => x.tam * (m === 'faixa' ? 1.16 : est === 'etiqueta' ? 1.2 : 0.98));
    const total = alturas.reduce((s, x) => s + x, 0);
    const p = livre ? item : pos('texto'), x0 = p.x * W(), y0 = p.y * H();
    ctx.save(); ctx.translate(x0, y0); ctx.rotate((pr.giro * Math.PI) / 180);
    let y = -total / 2, maxL = 0;
    medidas.forEach((ln, i) => {
      ctx.font = `${ln.tam}px ${fam}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
      const larg = ln.ps.reduce((s, q) => s + ctx.measureText(q.t).width, 0);
      maxL = Math.max(maxL, larg);
      let x = al === 'left' ? 0 : -larg / 2;
      const yc = y + alturas[i] / 2;
      if (m === 'faixa') {
        const pad = ln.tam * 0.16, fundo = i % 2 ? painel : '#111111';
        ctx.fillStyle = fundo; ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
        ctx.fillRect(x - pad, yc - ln.tam * 0.52, larg + pad * 2, ln.tam * 1.04); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      }
      const fundoEtq = i % 2 ? '#111111' : painel;
      if (est === 'etiqueta') { // cada linha numa etiqueta arredondada (linhas alternam: cor do modelo / preto)
        const pad = ln.tam * 0.22;
        ctx.fillStyle = fundoEtq; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 8;
        ctx.beginPath(); ctx.roundRect(x - pad, yc - ln.tam * 0.56, larg + pad * 2, ln.tam * 1.1, ln.tam * 0.2); ctx.fill(); semSombra();
      }
      for (const q of ln.ps) {
        let fill = q.d ? dest : cor;
        if (m === 'faixa') fill = i % 2 ? (lum(painel) > 0.45 ? '#111111' : '#FFFFFF') : q.d ? dest : '#FFFFFF';
        if (est === 'etiqueta') { const claro = lum(fundoEtq) > 0.45; fill = q.d && !parecidas(dest, fundoEtq) ? dest : q.d ? (claro ? '#E3121B' : '#FFE500') : claro ? '#111111' : '#FFFFFF'; }
        pintar(q.t, x, yc, fill, ln.tam);
        x += ctx.measureText(q.t).width;
      }
      y += alturas[i];
    });
    ctx.restore();
    const bx = al === 'left' ? x0 : x0 - maxL / 2;
    caixas[chave] = [bx - 20, y0 - total / 2 - 20, maxL + 40, total + 40];
  }
  function desenharExtras() {
    const k = v('#th-extra-tam') / 100, cor = v('#th-cor-extra'), ex = extras();
    ['seta', 'curva', 'circulo', 'selo'].forEach((n) => { caixas[n] = null; }); caixas.emoji = null;
    if (ex.includes('curva')) { // seta "desenhada à mão": curva com ponta
      const p = pos('curva'), L = 230 * k * (st.fmt === '16x9' ? 1 : 1.3);
      ctx.save(); ctx.translate(p.x * W(), p.y * H()); ctx.rotate((+v('#th-seta-giro') * Math.PI) / 180 - 0.6);
      const ini = [-L / 2, L * 0.18], ctl = [-L * 0.02, -L * 0.5], fim = [L / 2, 0], ang = Math.atan2(fim[1] - ctl[1], fim[0] - ctl[0]);
      const traco = () => { ctx.beginPath(); ctx.moveTo(...ini); ctx.quadraticCurveTo(...ctl, ...fim); };
      const ponta = () => { const s = 58 * k; ctx.save(); ctx.translate(...fim); ctx.rotate(ang); ctx.beginPath(); ctx.moveTo(s * 0.35, 0); ctx.lineTo(-s * 0.75, -s * 0.62); ctx.lineTo(-s * 0.5, 0); ctx.lineTo(-s * 0.75, s * 0.62); ctx.closePath(); ctx.restore(); };
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 16;
      traco(); ctx.lineWidth = 30 * k; ctx.strokeStyle = '#fff'; ctx.stroke(); ponta(); ctx.lineWidth = 14 * k; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.shadowBlur = 0;
      traco(); ctx.lineWidth = 16 * k; ctx.strokeStyle = cor; ctx.stroke(); ponta(); ctx.fillStyle = cor; ctx.fill();
      ctx.restore(); caixas.curva = [p.x * W() - L / 2, p.y * H() - L / 2, L, L];
    }
    if (ex.includes('circulo')) {
      const p = pos('circulo'), r = 105 * k * (st.fmt === '16x9' ? 1 : 1.3);
      ctx.save(); ctx.translate(p.x * W(), p.y * H());
      ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 16;
      ctx.lineWidth = 24 * k; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.82, -0.1, 0, Math.PI * 2); ctx.stroke();
      ctx.shadowBlur = 0; ctx.lineWidth = 14 * k; ctx.strokeStyle = cor; ctx.stroke();
      ctx.restore(); caixas.circulo = [p.x * W() - r, p.y * H() - r, r * 2, r * 2];
    }
    if (ex.includes('seta')) {
      const p = pos('seta'), L = 190 * k, b = 26 * k, cab = 70 * k;
      ctx.save(); ctx.translate(p.x * W(), p.y * H()); ctx.rotate((+v('#th-seta-giro') * Math.PI) / 180);
      ctx.beginPath(); ctx.moveTo(-L / 2, -b); ctx.lineTo(L / 2 - cab, -b); ctx.lineTo(L / 2 - cab, -b - cab * 0.55); ctx.lineTo(L / 2, 0); ctx.lineTo(L / 2 - cab, b + cab * 0.55); ctx.lineTo(L / 2 - cab, b); ctx.lineTo(-L / 2, b); ctx.closePath();
      ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 18; ctx.lineJoin = 'round'; ctx.lineWidth = 12 * k; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.shadowBlur = 0; ctx.fillStyle = cor; ctx.fill();
      ctx.restore(); caixas.seta = [p.x * W() - L / 2, p.y * H() - L / 2, L, L];
    }
    if (ex.includes('selo') && v('#th-selo').trim()) {
      const p = pos('selo'), t = v('#th-selo').trim().toUpperCase(), tam = 46 * k * (st.fmt === '16x9' ? 1 : 1.25);
      ctx.save(); ctx.translate(p.x * W(), p.y * H()); ctx.rotate(-0.1);
      ctx.font = `${tam}px "Arial Black"`; const l = ctx.measureText(t).width + tam * 0.9, a = tam * 1.5;
      ctx.fillStyle = cor; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 16; ctx.beginPath(); ctx.roundRect(-l / 2, -a / 2, l, a, a * 0.22); ctx.fill(); ctx.shadowBlur = 0;
      ctx.lineWidth = 5; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.fillStyle = lum(cor) > 0.45 ? '#111' : '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, 0, a * 0.04);
      ctx.restore(); caixas.selo = [p.x * W() - l / 2, p.y * H() - a / 2, l, a];
    }
    const em = v('#th-emoji').trim();
    if (em) {
      const p = pos('emoji'), tam = 150 * k * (st.fmt === '16x9' ? 1 : 1.3);
      ctx.save(); ctx.font = `${tam}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 20; ctx.fillText(em, p.x * W(), p.y * H()); ctx.restore();
      caixas.emoji = [p.x * W() - tam / 2, p.y * H() - tam / 2, tam, tam];
    }
  }
  // ---------- borrões (esconder rosto, placa, dado pessoal) ----------
  // borra o que já foi desenhado (foto, luzes, imagens por cima) dentro de cada área; os textos e extras vêm depois, nítidos.
  // O borrão é feito reduzindo o trecho e ampliando de novo: não fica borda transparente que deixe ver o rosto por baixo.
  const copiaB = document.createElement('canvas'), copiaBCtx = copiaB.getContext('2d');
  const miudoB = document.createElement('canvas'), miudoBCtx = miudoB.getContext('2d');
  const camadaB = document.createElement('canvas'), camadaBCtx = camadaB.getContext('2d');
  const tamBorrao = (b) => { const base = Math.min(W(), H()); return [b.w * base, b.h * base]; };
  function caminhoBorrao(c, b, x0, y0, bw, bh, folga = 0) {
    c.beginPath();
    if (b.forma === 'ret') c.roundRect(x0 + folga, y0 + folga, bw - folga * 2, bh - folga * 2, Math.min(bw, bh) * 0.08);
    else c.ellipse(x0 + bw / 2, y0 + bh / 2, Math.max(1, bw / 2 - folga), Math.max(1, bh / 2 - folga), 0, 0, Math.PI * 2);
  }
  function desenharBorroes() {
    Object.keys(caixas).forEach((k) => { if (/^B\d+$/.test(k)) caixas[k] = null; });
    if (!st.borroes.length) return;
    if (copiaB.width !== W() || copiaB.height !== H()) { copiaB.width = W(); copiaB.height = H(); }
    copiaBCtx.clearRect(0, 0, W(), H()); copiaBCtx.drawImage(cv, 0, 0);
    st.borroes.forEach((b, i) => {
      const [bw, bh] = tamBorrao(b), x0 = b.x * W() - bw / 2, y0 = b.y * H() - bh / 2;
      caixas['B' + i] = [x0, y0, bw, bh];
      if (b.tipo === 'tarja') {
        ctx.save(); caminhoBorrao(ctx, b, x0, y0, bw, bh); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore();
        return;
      }
      // trecho (com uma folga em volta) → miniatura → ampliado de volta
      const pad = Math.max(bw, bh) * 0.15;
      const sx = Math.max(0, Math.floor(x0 - pad)), sy = Math.max(0, Math.floor(y0 - pad));
      const sw = Math.min(W(), Math.ceil(x0 + bw + pad)) - sx, sh = Math.min(H(), Math.ceil(y0 + bh + pad)) - sy;
      if (sw < 2 || sh < 2) return;
      const passo = Math.max(2, Math.min(bw, bh) * (0.025 + (b.forca / 100) * 0.11));
      miudoB.width = Math.max(1, Math.round(sw / passo)); miudoB.height = Math.max(1, Math.round(sh / passo));
      miudoBCtx.imageSmoothingEnabled = true; miudoBCtx.imageSmoothingQuality = 'high';
      miudoBCtx.drawImage(copiaB, sx, sy, sw, sh, 0, 0, miudoB.width, miudoB.height);
      camadaB.width = sw; camadaB.height = sh;
      if (b.tipo === 'pixel') {
        camadaBCtx.imageSmoothingEnabled = false; camadaBCtx.drawImage(miudoB, 0, 0, sw, sh);
        camadaBCtx.globalCompositeOperation = 'destination-in'; caminhoBorrao(camadaBCtx, b, x0 - sx, y0 - sy, bw, bh); camadaBCtx.fill();
      } else { // desfoque: ampliado suave + um blur por cima (a base ampliada já não tem detalhe); borda esfumada
        camadaBCtx.imageSmoothingEnabled = true; camadaBCtx.imageSmoothingQuality = 'high';
        camadaBCtx.drawImage(miudoB, 0, 0, sw, sh);
        camadaBCtx.filter = `blur(${(passo * 0.7).toFixed(1)}px)`; camadaBCtx.drawImage(miudoB, 0, 0, sw, sh); camadaBCtx.filter = 'none';
        const pena = Math.min(bw, bh) * 0.07;
        camadaBCtx.globalCompositeOperation = 'destination-in'; camadaBCtx.filter = `blur(${pena.toFixed(1)}px)`;
        caminhoBorrao(camadaBCtx, b, x0 - sx, y0 - sy, bw, bh, pena * 0.6); camadaBCtx.fill(); camadaBCtx.filter = 'none';
      }
      camadaBCtx.globalCompositeOperation = 'source-over';
      ctx.drawImage(camadaB, sx, sy);
    });
  }
  // a alça de mudar o tamanho fica no canto de baixo à direita do borrão escolhido
  const alcaBorrao = () => { const c = st.borSel >= 0 && caixas['B' + st.borSel]; if (!c) return null; const r = Math.min(W(), H()) * 0.022; return [c[0] + c[2] - r, c[1] + c[3] - r, r * 2, r * 2]; };
  function listarBorroes() {
    $('#th-borroes').innerHTML = st.borroes.map((b, i) => `<button type="button" class="chip${i === st.borSel ? ' sel' : ''}" data-i="${i}">${{ desfoque: ic('droplet'), pixel: ic('grid'), tarja: ic('square') }[b.tipo] || ''} Borrão ${i + 1}</button>`).join('')
      + '<button type="button" class="chip th-mais" data-i="novo">＋ Borrar uma área</button>';
  }
  function escolherBorrao(i) {
    st.borSel = i;
    const b = st.borroes[i];
    $('#th-borrao-ajustes').classList.toggle('escondido', !b);
    if (b) {
      escolherUnico($('#th-borrao-tipo'), b.tipo); escolherUnico($('#th-borrao-forma'), b.forma);
      $('#th-borrao-forca').value = b.forca; $('#th-borrao-w').value = Math.round(b.w * 100); $('#th-borrao-h').value = Math.round(b.h * 100);
    }
    listarBorroes(); redesenhar();
  }
  function novoBorrao(base = null) {
    // o primeiro nasce em cima do ponto de foco (ou da 1ª imagem por cima); os outros, um pouco ao lado
    const n = st.borroes.length, p = st.camadas[0] || pos('foco');
    const b = base ? { ...base, x: Math.min(0.95, base.x + 0.05), y: Math.min(0.95, base.y + 0.05) }
      : { x: Math.min(0.92, Math.max(0.08, p.x + (n % 4) * 0.07)), y: Math.min(0.9, Math.max(0.1, p.y + (n % 3) * 0.05)), w: 0.32, h: 0.42, tipo: 'desfoque', forma: 'oval', forca: 60 };
    st.borroes.push(b); escolherBorrao(st.borroes.length - 1);
  }
  function tirarBorrao() {
    if (st.borSel < 0) return;
    st.borroes.splice(st.borSel, 1);
    escolherBorrao(st.borroes.length ? Math.min(st.borSel, st.borroes.length - 1) : -1);
  }
  $('#th-borroes').addEventListener('click', (e) => {
    const c = e.target.closest('.chip'); if (!c) return;
    if (c.dataset.i === 'novo') novoBorrao(); else escolherBorrao(+c.dataset.i === st.borSel ? -1 : +c.dataset.i);
  });
  $$('#th-borrao-tipo .chip, #th-borrao-forma .chip').forEach((c) => { c.onclick = () => {
    const g = c.parentElement, b = st.borroes[st.borSel]; escolherUnico(g, c.dataset.v);
    if (b) { b[g.id === 'th-borrao-tipo' ? 'tipo' : 'forma'] = c.dataset.v; listarBorroes(); redesenhar(); }
  }; });
  [['#th-borrao-forca', 'forca', (x) => x], ['#th-borrao-w', 'w', (x) => x / 100], ['#th-borrao-h', 'h', (x) => x / 100]]
    .forEach(([sel, k, conv]) => $(sel).addEventListener('input', () => { const b = st.borroes[st.borSel]; if (b) { b[k] = conv(+$(sel).value); redesenhar(); } }));
  $('#th-borrao-tirar').onclick = tirarBorrao;
  $('#th-borrao-duplicar').onclick = () => { const b = st.borroes[st.borSel]; if (b) novoBorrao(b); };
  listarBorroes();

  function guias() {
    const w = W(), h = H();
    ctx.save();
    caixas.foco = null;
    if (focoAtivo()) { // mira do ponto de foco (arrastável); não sai na imagem salva
      const p = pos('foco'), x = p.x * w, y = p.y * h, r = Math.min(w, h) * 0.035;
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#22F23C'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.moveTo(x - r * 1.6, y); ctx.lineTo(x + r * 1.6, y); ctx.moveTo(x, y - r * 1.6); ctx.lineTo(x, y + r * 1.6); ctx.stroke();
      caixas.foco = [x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2];
    }
    // contorno tracejado do que está escolhido (imagem por cima ou, quando há mais de um texto, o texto)
    const sel = [st.camSel >= 0 ? caixas['C' + st.camSel] : null, st.textos.length ? caixas[st.alvoTexto < 0 ? 'texto' : 'L' + st.alvoTexto] : null, st.borSel >= 0 ? caixas['B' + st.borSel] : null];
    for (const c of sel) {
      if (!c) continue;
      ctx.setLineDash([14, 10]); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeRect(c[0], c[1], c[2], c[3]);
      ctx.lineDashOffset = 12; ctx.strokeStyle = '#22F23C'; ctx.strokeRect(c[0], c[1], c[2], c[3]); ctx.setLineDash([]); ctx.lineDashOffset = 0;
    }
    const a = alcaBorrao();
    if (a) { ctx.fillStyle = '#22F23C'; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.rect(...a); ctx.fill(); ctx.stroke(); }
    if (st.fmt === '16x9') {
      ctx.fillStyle = 'rgba(0,0,0,.8)'; ctx.beginPath(); ctx.roundRect(w - 118, h - 56, 104, 42, 8); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '600 26px Segoe UI'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('12:34', w - 66, h - 35);
    } else {
      for (const [y0, a, txt] of [[0, 250, 'barra do app'], [h - 350, 350, 'legenda e botões do app']]) {
        ctx.fillStyle = 'rgba(255,60,60,.22)'; ctx.fillRect(0, y0, w, a);
        ctx.fillStyle = 'rgba(255,170,170,.9)'; ctx.font = '700 34px Segoe UI'; ctx.textAlign = 'center'; ctx.fillText(txt, w / 2, y0 + a / 2);
      }
      ctx.fillStyle = 'rgba(255,60,60,.16)'; ctx.fillRect(w - 140, h * 0.45, 140, h * 0.55 - 350);
    }
    ctx.restore();
  }
  function desenhar(comGuias = $('#th-guias').checked) {
    if (cv.width !== W() || cv.height !== H()) { cv.width = W(); cv.height = H(); $('#th-moldura').classList.toggle('vertical', st.fmt === '9x16'); }
    ctx.clearRect(0, 0, W(), H());
    desenharFoto(); desenharLuzes(); sobreposicao(); desenharCamadas(); desenharBorroes(); desenharTextos(); desenharExtras(); desenharAcabamento();
    if (comGuias) guias(); else caixas.foco = null;
    mini.style.display = st.fmt === '16x9' ? '' : 'none';
    if (st.fmt === '16x9') { miniCtx.clearRect(0, 0, 246, 138); miniCtx.drawImage(cv, 0, 0, 246, 138); }
  }
  let agendado = false;
  const redesenhar = () => { if (agendado) return; agendado = true; requestAnimationFrame(() => { agendado = false; desenhar(); }); };

  // ---------- arrastar (texto, extras, foto) ----------
  const ponto = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W() / r.width, (e.clientY - r.top) * H() / r.height]; };
  const dentro = ([x, y], c) => c && x >= c[0] && x <= c[0] + c[2] && y >= c[1] && y <= c[1] + c[3];
  // ordem de clique = de cima para baixo (o que está por cima pega primeiro); Ln = texto extra, Cn = imagem por cima
  const alvo = (p) => [
    'foco', 'emoji', 'selo', 'seta', 'curva', 'circulo',
    ...st.textos.map((_, i) => 'L' + i).reverse(), 'texto', ...st.borroes.map((_, i) => 'B' + i).reverse(), ...st.camadas.map((_, i) => 'C' + i).reverse(),
  ].find((n) => dentro(p, caixas[n])) || (st.foto && origem !== 'fundo' ? 'foto' : null);
  const objeto = (n) => (/^C\d+$/.test(n) ? st.camadas[+n.slice(1)] : /^L\d+$/.test(n) ? st.textos[+n.slice(1)] : /^B\d+$/.test(n) ? st.borroes[+n.slice(1)] : null);
  function escolherAlvo(n) { // clicar num elemento escolhe ele para os controles
    if (/^C\d+$/.test(n)) escolherCamada(+n.slice(1));
    else if (/^B\d+$/.test(n)) escolherBorrao(+n.slice(1));
    else if (/^L\d+$/.test(n)) escolherTexto(+n.slice(1));
    else if (n === 'texto') escolherTexto(-1);
  }
  cv.addEventListener('pointerdown', (e) => {
    const p = ponto(e);
    if (dentro(p, alcaBorrao())) { // puxar o canto do borrão escolhido = mudar o tamanho
      const b = st.borroes[st.borSel]; cv.setPointerCapture(e.pointerId);
      arrasto = { n: 'B' + st.borSel, p, tamanho: true, ini: { w: b.w, h: b.h } }; return;
    }
    const n = alvo(p);
    if (!n) { if (st.camSel >= 0) escolherCamada(-1); if (st.borSel >= 0) escolherBorrao(-1); return; }
    if (!/^C\d+$/.test(n) && st.camSel >= 0 && n !== 'foco') escolherCamada(-1);
    if (!/^B\d+$/.test(n) && st.borSel >= 0 && n !== 'foco') escolherBorrao(-1);
    escolherAlvo(n);
    cv.setPointerCapture(e.pointerId);
    const o = objeto(n);
    arrasto = { n, p, ini: n === 'foto' ? { fx: st.fx, fy: st.fy } : o ? { x: o.x, y: o.y } : { ...pos(n) } };
  });
  cv.addEventListener('pointermove', (e) => {
    const p = ponto(e);
    if (!arrasto) { const a = dentro(p, alcaBorrao()) ? 'alca' : alvo(p); cv.style.cursor = a === 'alca' ? 'nwse-resize' : a && a !== 'foto' ? 'move' : a === 'foto' ? 'grab' : 'default'; return; }
    const dx = p[0] - arrasto.p[0], dy = p[1] - arrasto.p[1];
    if (arrasto.tamanho) { // o borrão cresce para os dois lados (o centro fica parado)
      const b = objeto(arrasto.n), base = Math.min(W(), H());
      b.w = Math.min(1.2, Math.max(0.03, arrasto.ini.w + (dx * 2) / base)); b.h = Math.min(1.2, Math.max(0.03, arrasto.ini.h + (dy * 2) / base));
      $('#th-borrao-w').value = Math.round(b.w * 100); $('#th-borrao-h').value = Math.round(b.h * 100);
      redesenhar(); return;
    }
    const novo = { x: Math.min(1, Math.max(0, arrasto.ini.x + dx / W())), y: Math.min(1, Math.max(0, arrasto.ini.y + dy / H())) };
    const o = objeto(arrasto.n);
    if (arrasto.n === 'foto') { st.fx = arrasto.ini.fx - dx / caixas.foto.dw; st.fy = arrasto.ini.fy - dy / caixas.foto.dh; }
    else if (o) Object.assign(o, novo);
    else st.pos[arrasto.n + st.fmt + (arrasto.n === 'texto' ? st.modelo : '')] = novo;
    redesenhar();
  });
  cv.addEventListener('pointerup', () => { arrasto = null; });
  // roda do mouse em cima de uma imagem ou texto = muda o tamanho dele
  cv.addEventListener('wheel', (e) => {
    const n = alvo(ponto(e));
    if (!n || n === 'foto' || n === 'foco') return;
    e.preventDefault();
    const passo = e.deltaY < 0 ? 1 : -1;
    if (/^C\d+$/.test(n)) {
      escolherCamada(+n.slice(1)); const c = st.camadas[st.camSel];
      c.tam = Math.min(200, Math.max(10, c.tam + passo * 4)); $('#th-camada-tam').value = c.tam;
    } else if (/^B\d+$/.test(n)) {
      escolherBorrao(+n.slice(1)); const b = st.borroes[st.borSel], k = passo > 0 ? 1.06 : 1 / 1.06;
      b.w = Math.min(1.2, Math.max(0.03, b.w * k)); b.h = Math.min(1.2, Math.max(0.03, b.h * k));
      $('#th-borrao-w').value = Math.round(b.w * 100); $('#th-borrao-h').value = Math.round(b.h * 100);
    } else if (n === 'texto' || /^L\d+$/.test(n)) {
      escolherAlvo(n); $('#th-tamanho').value = Math.min(170, Math.max(50, +v('#th-tamanho') + passo * 4));
    } else $('#th-extra-tam').value = Math.min(200, Math.max(50, +v('#th-extra-tam') + passo * 5));
    redesenhar();
  }, { passive: false });

  // ---------- imagens por cima (várias) ----------
  function carregarImagem(f) { // imagem grande é reduzida (até 1600 px): o contorno e a sombra ficam leves
    return new Promise((ok, erro) => {
      const img = new Image(), url = URL.createObjectURL(f);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const k = Math.min(1, 1600 / Math.max(img.width, img.height));
        if (k >= 1) return ok(img);
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); ok(c);
      };
      img.onerror = () => { URL.revokeObjectURL(url); erro(new Error('imagem inválida')); };
      img.src = url;
    });
  }
  function novaCamada(img, onde = null, extra = {}) {
    const n = st.camadas.length, p0 = padrao('camada');
    const p = onde || { x: Math.min(0.92, Math.max(0.08, p0.x - (n % 5) * 0.12)), y: Math.min(0.9, Math.max(0.1, p0.y + (n % 3) * 0.04 - 0.04)) };
    st.camadas.push({ img, x: p.x, y: p.y, tam: n ? 45 : 70, giro: 0, contorno: true, sombra: true, brilho: false, espelhar: false, ...extra });
    escolherCamada(st.camadas.length - 1);
  }
  async function adicionarImagens(arqs, onde = null) {
    for (const [i, f] of arqs.entries()) {
      try { novaCamada(await carregarImagem(f), onde ? { x: Math.min(0.95, onde.x + i * 0.04), y: Math.min(0.95, onde.y + i * 0.04) } : null); }
      catch { msg(`Não consegui abrir ${esc(f.name)}.`, true); }
    }
  }
  function listarCamadas() {
    const caixa = $('#th-camadas'); caixa.innerHTML = '';
    st.camadas.forEach((cam, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'th-camada-item' + (i === st.camSel ? ' sel' : ''); b.title = 'Imagem ' + (i + 1) + ' (clique para escolher)';
      const c = document.createElement('canvas'), k = 52 / Math.max(cam.img.width, cam.img.height);
      c.width = Math.max(1, Math.round(cam.img.width * k)); c.height = Math.max(1, Math.round(cam.img.height * k));
      c.getContext('2d').drawImage(cam.img, 0, 0, c.width, c.height);
      b.append(c); b.insertAdjacentHTML('beforeend', `<small>${i + 1}</small>`);
      b.onclick = () => escolherCamada(i === st.camSel ? -1 : i);
      caixa.append(b);
    });
  }
  function escolherCamada(i) {
    st.camSel = i;
    const c = st.camadas[i];
    $('#th-camada-ajustes').classList.toggle('escondido', !c);
    if (c) {
      $('#th-camada-tam').value = c.tam; $('#th-camada-giro').value = c.giro;
      $('#th-camada-contorno').checked = c.contorno; $('#th-camada-sombra').checked = c.sombra; $('#th-camada-brilho').checked = c.brilho; $('#th-camada-espelhar').checked = c.espelhar;
    }
    listarCamadas(); redesenhar();
  }
  // os controles do bloco 6 mexem na imagem escolhida
  [['#th-camada-tam', 'tam', (e) => +e.value], ['#th-camada-giro', 'giro', (e) => +e.value], ['#th-camada-contorno', 'contorno', (e) => e.checked],
    ['#th-camada-sombra', 'sombra', (e) => e.checked], ['#th-camada-brilho', 'brilho', (e) => e.checked], ['#th-camada-espelhar', 'espelhar', (e) => e.checked]]
    .forEach(([sel, k, ler]) => $(sel).addEventListener('input', () => { const c = st.camadas[st.camSel]; if (c) { c[k] = ler($(sel)); redesenhar(); } }));
  function tirarCamada() {
    if (st.camSel < 0) return;
    st.camadas.splice(st.camSel, 1);
    escolherCamada(st.camadas.length ? Math.min(st.camSel, st.camadas.length - 1) : -1);
  }
  const moverCamada = (d) => {
    const i = st.camSel, j = i + d; if (i < 0 || j < 0 || j >= st.camadas.length) return;
    [st.camadas[i], st.camadas[j]] = [st.camadas[j], st.camadas[i]]; escolherCamada(j);
  };
  $('#th-camada-tirar').onclick = tirarCamada;
  $('#th-camada-frente').onclick = () => moverCamada(1);
  $('#th-camada-tras').onclick = () => moverCamada(-1);
  $('#th-camada-duplicar').onclick = () => { const c = st.camadas[st.camSel]; if (c) { st.camadas.push({ ...c, x: Math.min(0.95, c.x + 0.05), y: Math.min(0.95, c.y + 0.05) }); escolherCamada(st.camadas.length - 1); } };
  ligarSoltar($('#th-soltar-camada'), ehImagem, true, (arqs) => adicionarImagens(arqs));
  // soltar imagens direto na thumbnail: entram por cima, onde foram soltas
  const moldura = $('#th-moldura');
  moldura.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); moldura.classList.add('por-cima'); } });
  moldura.addEventListener('dragleave', (e) => { if (!moldura.contains(e.relatedTarget)) moldura.classList.remove('por-cima'); });
  moldura.addEventListener('drop', (e) => {
    e.preventDefault(); moldura.classList.remove('por-cima');
    const arqs = [...e.dataTransfer.files].filter(ehImagem); if (!arqs.length) return;
    const r = cv.getBoundingClientRect();
    adicionarImagens(arqs, { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) });
  });
  const telaAberta = () => $('#tela-thumb').offsetParent !== null;
  const digitando = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
  // Ctrl+V com uma imagem copiada (print, recorte) = nova imagem por cima
  document.addEventListener('paste', (e) => {
    if (!telaAberta() || digitando(e)) return;
    const arqs = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (arqs.length) { e.preventDefault(); adicionarImagens(arqs); }
  });
  // Delete tira a imagem, o borrão ou o texto extra escolhido
  document.addEventListener('keydown', (e) => {
    if (!telaAberta() || digitando(e) || !['Delete', 'Backspace'].includes(e.key)) return;
    if (st.camSel >= 0) { e.preventDefault(); tirarCamada(); } else if (st.borSel >= 0) { e.preventDefault(); tirarBorrao(); } else if (st.alvoTexto >= 0) { e.preventDefault(); tirarTexto(); }
  });

  // ---------- vários textos ----------
  function porTexto(o) { // carrega as propriedades de um texto nos controles do bloco 4
    if ([...$('#th-fonte').options].some((x) => x.value === o.fonte)) $('#th-fonte').value = o.fonte;
    escolherUnico($('#th-estilo-texto'), o.est);
    $('#th-tamanho').value = o.tam; $('#th-giro').value = o.giro;
    $('#th-cor-texto').value = o.cor; $('#th-cor-destaque').value = o.dest; $('#th-cor-contorno').value = o.contorno;
    document.fonts.load(`100px "${o.fonte}"`).catch(() => {}).finally(redesenhar);
  }
  function escolherTexto(i, guardar = true) {
    if (i === st.alvoTexto) return;
    if (guardar) { const atual = lerTexto(); if (st.alvoTexto < 0) st.propsPrincipal = atual; else if (st.textos[st.alvoTexto]) st.textos[st.alvoTexto].props = atual; }
    const props = i < 0 ? st.propsPrincipal : st.textos[i].props;
    st.alvoTexto = i;
    if (props) porTexto(props);
    listarTextos();
  }
  function listarTextos() {
    const caixa = $('#th-textos'), rot = (t) => { const s = t.replace(/\*/g, '').replace(/\s+/g, ' ').trim(); return s.length > 14 ? s.slice(0, 13) + '…' : s || '(vazio)'; };
    caixa.innerHTML = `<button type="button" class="chip${st.alvoTexto < 0 ? ' sel' : ''}" data-i="-1">Texto principal</button>`
      + st.textos.map((t, i) => `<button type="button" class="chip${st.alvoTexto === i ? ' sel' : ''}" data-i="${i}">${esc(rot(t.texto))}</button>`).join('')
      + '<button type="button" class="chip th-mais" data-i="novo">＋ Outro texto</button>';
    $('#th-principal-campos').classList.toggle('escondido', st.alvoTexto >= 0);
    $('#th-livre-campos').classList.toggle('escondido', st.alvoTexto < 0);
    if (st.alvoTexto >= 0 && document.activeElement !== $('#th-livre')) $('#th-livre').value = st.textos[st.alvoTexto].texto;
  }
  function novoTexto(base = null) {
    const n = st.textos.length;
    const props = base ? { ...base.props } : { ...lerTexto(), tam: 60, giro: 0 };
    const item = base ? { ...base, x: Math.min(0.95, base.x + 0.04), y: Math.min(0.95, base.y + 0.06) } : { texto: 'NOVO *TEXTO*', x: 0.5, y: [0.22, 0.4, 0.62, 0.8][n % 4] };
    // o texto escolhido agora guarda o que está nos controles; o novo nasce com as props dele
    const atual = lerTexto(); if (st.alvoTexto < 0) st.propsPrincipal = atual; else st.textos[st.alvoTexto].props = atual;
    st.textos.push({ ...item, props });
    escolherTexto(st.textos.length - 1, false);
    $('#th-livre').focus(); $('#th-livre').select();
  }
  function tirarTexto() {
    if (st.alvoTexto < 0) return;
    st.textos.splice(st.alvoTexto, 1);
    st.alvoTexto = -1; if (st.propsPrincipal) porTexto(st.propsPrincipal);
    listarTextos(); redesenhar();
  }
  $('#th-textos').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    if (b.dataset.i === 'novo') novoTexto(); else escolherTexto(+b.dataset.i);
    redesenhar();
  });
  $('#th-livre').addEventListener('input', () => { const t = st.textos[st.alvoTexto]; if (t) { t.texto = v('#th-livre'); listarTextos(); redesenhar(); } });
  $('#th-livre-tirar').onclick = tirarTexto;
  $('#th-livre-duplicar').onclick = () => { const t = st.textos[st.alvoTexto]; if (t) { t.props = lerTexto(); novoTexto(t); redesenhar(); } };
  listarTextos();

  // ---------- imagem: quadro de um vídeo ou foto ----------
  function pegarQuadro() {
    if (!video.videoWidth || origem === 'fundo') return;
    const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight;
    c.getContext('2d').drawImage(video, 0, 0); st.foto = c;
    $('#th-tempo-txt').textContent = `${video.currentTime.toFixed(2)} s`;
    desenhar();
  }
  video.addEventListener('loadedmetadata', () => {
    $('#th-tempo').max = video.duration;
    $('#th-quadro').classList.remove('escondido');
    video.currentTime = Math.min(video.duration * 0.3, Math.max(0, video.duration - 0.1));
    montarTira();
  });
  // tira com 10 quadros do vídeo inteiro (num vídeo escondido separado, para não atrapalhar o quadro escolhido)
  let tiraVez = 0;
  async function montarTira() {
    const vez = ++tiraVez, tira = $('#th-tira'), dur = video.duration;
    tira.innerHTML = '';
    if (!dur || !isFinite(dur)) return;
    const v2 = document.createElement('video'); v2.muted = true; v2.preload = 'auto'; v2.src = video.src;
    await new Promise((ok) => { v2.onloadeddata = ok; v2.onerror = ok; });
    const N = 10;
    for (let i = 0; i < N; i++) {
      if (vez !== tiraVez) return;
      const t = Math.min(dur - 0.05, (dur * (i + 0.5)) / N);
      await new Promise((ok) => { v2.onseeked = ok; v2.onerror = ok; v2.currentTime = t; });
      const c = document.createElement('canvas'); c.height = 72; c.width = Math.round(72 * (v2.videoWidth / v2.videoHeight || 16 / 9));
      try { c.getContext('2d').drawImage(v2, 0, 0, c.width, c.height); } catch {}
      const b = document.createElement('button'); b.className = 'th-tira-q'; b.dataset.t = t; b.title = t.toFixed(1) + ' s'; b.append(c);
      tira.append(b);
    }
    v2.removeAttribute('src'); v2.load();
  }
  $('#th-tira').addEventListener('click', (e) => { const b = e.target.closest('.th-tira-q'); if (!b) return; video.currentTime = +b.dataset.t; $('#th-tempo').value = b.dataset.t; });
  video.addEventListener('seeked', () => { $$('#th-tira .th-tira-q').forEach((b) => b.classList.toggle('sel', Math.abs(+b.dataset.t - video.currentTime) < video.duration / 20)); });
  const pular = (s) => { video.currentTime = Math.max(0, Math.min((video.duration || 0) - 0.04, video.currentTime + s)); $('#th-tempo').value = video.currentTime; };
  $('#th-volta1s').onclick = () => pular(-1);
  $('#th-avanca1s').onclick = () => pular(1);
  // origem da imagem: projeto | vídeo anexado | imagem anexada
  function escolherOrigem(o) {
    origem = o;
    $$('#th-origem .th-origem').forEach((b) => b.classList.toggle('sel', b.dataset.v === o));
    ['projeto', 'video', 'imagem', 'fundo'].forEach((x) => $('#th-src-' + x).classList.toggle('escondido', x !== o));
    if (o === 'imagem' || o === 'fundo') $('#th-quadro').classList.add('escondido');
    if (o === 'fundo') { // fundo gerado: o vídeo sai (senão um quadro novo apagaria o fundo)
      video.removeAttribute('src'); video.load(); tiraVez++; st.fx = 0.5; st.fy = 0.5; $('#th-zoom').value = 1;
      desenharFundosProntos(); desenhar();
    } else if (st.foto && fundoCache && st.foto === fundoCache.c) { st.foto = null; desenhar(); }
    if (o === 'projeto' && $('#th-projeto').value && !video.src.includes('/projetos/')) escolherProjeto($('#th-projeto').value);
  }
  $('#th-origem').addEventListener('click', (e) => { const b = e.target.closest('.th-origem'); if (b) escolherOrigem(b.dataset.v); });
  $('#th-fundos').addEventListener('click', (e) => { const b = e.target.closest('.th-fundo'); if (!b) return; st.fundo.tipo = b.dataset.v; escolheuFundo = true; desenharFundosProntos(); desenhar(); });
  $('#th-fundo-variar').onclick = () => { st.fundo.semente++; desenharFundosProntos(); desenhar(); };
  let prevFundo = 0; // prévias dos fundos acompanham as cores (sem refazer a cada pixel do seletor de cor)
  ['#th-fundo-c1', '#th-fundo-c2'].forEach((s) => $(s).addEventListener('input', () => { clearTimeout(prevFundo); prevFundo = setTimeout(desenharFundosProntos, 120); }));
  ligarSoltar($('#th-soltar-video'), ehVideo, false, ([f]) => {
    if (!f) return;
    if (urlVideoAnexado) URL.revokeObjectURL(urlVideoAnexado);
    urlVideoAnexado = URL.createObjectURL(f);
    st.projeto = ''; $('#th-projeto').value = '';
    $('#th-video-nome').textContent = '· ' + f.name;
    video.src = urlVideoAnexado;
  });
  video.addEventListener('seeked', pegarQuadro);
  video.addEventListener('error', () => video.getAttribute('src') && msg('Não consegui abrir esse vídeo no navegador (o formato pode não ser suportado). Arraste uma foto.', true));
  $('#th-tempo').addEventListener('input', () => { video.currentTime = +v('#th-tempo'); });
  $('#th-volta').onclick = () => { video.currentTime = Math.max(0, video.currentTime - 1 / 30); $('#th-tempo').value = video.currentTime; };
  $('#th-avanca').onclick = () => { video.currentTime = Math.min(video.duration || 0, video.currentTime + 1 / 30); $('#th-tempo').value = video.currentTime; };
  ligarSoltar($('#th-soltar'), ehImagem, false, ([f]) => {
    if (!f) return;
    const img = new Image();
    img.onload = () => { st.foto = img; st.fx = 0.5; st.fy = 0.5; video.removeAttribute('src'); $('#th-arquivo').value = ''; $('#th-quadro').classList.add('escondido'); tiraVez++; desenhar(); };
    img.src = URL.createObjectURL(f);
  });
  function arquivosDo(p) {
    if (!p) return [];
    const l = [];
    if (p.temVideoEditado) l.push(['video_editado.mp4', 'Vídeo pronto (editado)']);
    (p.pecas || []).forEach((x) => { if (/\.mp4$/.test(x.arquivo)) l.push([x.arquivo, 'Corte: ' + x.titulo]); });
    (p.videos || []).forEach((n) => l.push([n, 'Original: ' + n]));
    return l;
  }
  function escolherProjeto(id) {
    st.projeto = id;
    const p = PROJETOS.find((x) => x.id === id);
    const arqs = arquivosDo(p);
    $('#th-arquivo').innerHTML = arqs.length ? arqs.map(([a, r]) => `<option value="${esc(a)}">${esc(r)}</option>`).join('') : '<option value="">(sem vídeo)</option>';
    if (arqs.length) escolherArquivo(arqs[0][0]);
  }
  // 📸 foto do motor (vídeo animado pronto): o quadro desenhado de novo, sem legenda/textos (interface\animado-rotas.mjs)
  const ehAnimado = (id) => { const p = PROJETOS.find((x) => x.id === id); return !!p && (p.formato === 'animado' || p.tipo === 'animado') && !!p.temVideoEditado; };
  function mostrarMotor() { $('#th-motor').classList.toggle('escondido', !(st.projeto && ehAnimado(st.projeto) && v('#th-arquivo') === 'video_editado.mp4')); }
  $('#th-motor-zoom').addEventListener('input', () => { $('#th-motor-zoom-txt').textContent = (+v('#th-motor-zoom')).toFixed(1).replace('.', ',') + '×'; });
  $('#th-motor-ir').onclick = async () => {
    const b = $('#th-motor-ir'), m = $('#th-motor-msg'); b.disabled = true; m.textContent = 'Desenhando (uns 10 s)…';
    try {
      const q = new URLSearchParams({ t: video.currentTime.toFixed(2), expr: v('#th-motor-expr'), aproximar: v('#th-motor-zoom'), olhar: $('#th-motor-olhar').checked ? '1' : '', textos: $('#th-motor-textos').checked ? '1' : '' });
      const r = await fetch(`/api/animados/${st.projeto}/foto?${q}`);
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erro || 'Não consegui desenhar.');
      const img = new Image(); img.src = URL.createObjectURL(await r.blob()); await img.decode();
      st.foto = img; st.fx = 0.5; st.fy = 0.5; desenhar();
      m.textContent = 'Pronto: a foto do motor está na thumbnail (mexer no quadro do vídeo troca de volta).';
    } catch (e) { m.textContent = e.message; } finally { b.disabled = false; }
  };
  function escolherArquivo(a) {
    if (!a || !st.projeto) return;
    $('#th-arquivo').value = a;
    $('#th-video-nome').textContent = '';
    video.src = `/projetos/${st.projeto}/arq/${a.split('/').map(encodeURIComponent).join('/')}`;
    mostrarMotor();
  }
  $('#th-projeto').onchange = () => escolherProjeto(v('#th-projeto'));
  $('#th-arquivo').onchange = () => escolherArquivo(v('#th-arquivo'));

  // ---------- controles ----------
  $('#th-modelos').innerHTML = Object.entries(MODELOS).map(([id, nome]) => `<button class="chip ${id === st.modelo ? 'sel' : ''}" data-v="${id}">${nome}</button>`).join('');
  $$('#th-modelos .chip').forEach((c) => { c.onclick = () => { st.modelo = c.dataset.v; escolherUnico($('#th-modelos'), st.modelo); desenhar(); }; });
  $$('#th-formato .chip').forEach((c) => c.addEventListener('click', () => { st.fmt = c.dataset.v; desenhar(); }));
  $$('#th-extras .chip, #th-look .chip, #th-estilo-texto .chip, #th-fx .chip').forEach((c) => c.addEventListener('click', () => { $$('#th-presets .chip').forEach((x) => x.classList.remove('sel')); setTimeout(desenhar); }));
  // estilos prontos: um clique ajusta look, nitidez, vinheta, foco, granulado, luzes, cor e estilo do texto
  const PRESETS = {
    explosivo: { look: 'vivido', nitidez: 55, vinheta: 45, foco: 0, grao: 0, fx: ['raios', 'brilhoTras'], cor: '#FFE500', texto: '3d' },
    misterio: { look: 'dramatico', nitidez: 40, vinheta: 85, foco: 45, grao: 22, fx: ['brilhoTras'], cor: '#FF2D55', texto: 'neon' },
    tech: { look: 'frio', nitidez: 45, vinheta: 40, foco: 0, grao: 0, fx: ['luz', 'borda'], cor: '#00E5FF', texto: 'neon' },
    cinema: { look: 'cinema', nitidez: 30, vinheta: 55, foco: 25, grao: 30, fx: [], cor: '#FFB347', texto: 'metal' },
    choque: { look: 'vivido', nitidez: 60, vinheta: 30, foco: 0, grao: 0, fx: ['raios', 'borda'], cor: '#FF2D2D', texto: 'duplo', extras: ['curva'] },
    limpo: { look: '', nitidez: 0, vinheta: 0, foco: 0, grao: 0, fx: [], texto: 'classico' },
  };
  function aplicarPreset(id) {
    const p = PRESETS[id]; if (!p) return;
    escolherUnico($('#th-look'), p.look);
    for (const k of ['nitidez', 'vinheta', 'foco', 'grao']) $('#th-' + k).value = p[k];
    $$('#th-fx .chip').forEach((c) => c.classList.toggle('sel', p.fx.includes(c.dataset.v)));
    if (p.cor) $('#th-cor-fx').value = p.cor;
    escolherUnico($('#th-estilo-texto'), p.texto);
    (p.extras || []).forEach((e) => $(`#th-extras .chip[data-v="${e}"]`)?.classList.add('sel'));
    $$('#th-presets .chip').forEach((c) => c.classList.toggle('sel', c.dataset.v === id));
    desenhar();
  }
  $$('#th-presets .chip[data-v]').forEach((c) => { c.onclick = () => aplicarPreset(c.dataset.v); });
  // modelos prontos do Kit Premium (premium\carrossel\thumb-*.json): layout + estilo + cores + fonte + texto de exemplo
  const kitThumbs = async () => {
    let modelos = [];
    try { modelos = (await (await fetch('/api/modelos?tipo=thumbnail')).json()).modelos || []; } catch {}
    for (const m of modelos) {
      const c = document.createElement('button'); c.type = 'button'; c.className = 'chip'; c.dataset.kit = m.id;
      c.textContent = `${m.icone || '⭐'} ${m.nome}`; c.title = (m.desc || '') + ' (Kit Premium)';
      c.onclick = () => {
        if (m.modelo && MODELOS[m.modelo]) { st.modelo = m.modelo; escolherUnico($('#th-modelos'), st.modelo); }
        if (m.preset) aplicarPreset(m.preset);
        if (m.corPainel) $('#th-cor-painel').value = m.corPainel;
        if (m.corFx) $('#th-cor-fx').value = m.corFx;
        if (m.estiloTexto) escolherUnico($('#th-estilo-texto'), m.estiloTexto);
        if (m.fonte && FONTES.some((x) => x.arquivo === m.fonte)) $('#th-fonte').value = familiaCss(m.fonte);
        if (m.linha1 && !$('#th-linha1').value.trim()) $('#th-linha1').value = m.linha1;
        if (m.linha2 && !$('#th-linha2').value.trim()) $('#th-linha2').value = m.linha2;
        $$('#th-presets .chip').forEach((x) => x.classList.toggle('sel', x === c));
        document.fonts.load(`100px "${$('#th-fonte').value}"`).catch(() => {}).finally(desenhar);
      };
      $('#th-presets').append(c);
    }
  };
  if (window.KIT_PRONTO) kitThumbs(); else window.addEventListener('kit-premium', kitThumbs);
  $('#th-sorte').onclick = () => {
    const sortear = (l) => l[Math.floor(Math.random() * l.length)];
    st.modelo = sortear(Object.keys(MODELOS)); escolherUnico($('#th-modelos'), st.modelo);
    aplicarPreset(sortear(Object.keys(PRESETS).filter((k) => k !== 'limpo')));
    escolherUnico($('#th-estilo-texto'), sortear(['classico', 'duplo', '3d', 'neon', 'metal', 'longa', 'etiqueta']));
    $('#th-cor-fx').value = sortear(['#FFE500', '#FF2D2D', '#00E5FF', '#22F23C', '#FF2BD6', '#FF8A00']);
    $('#th-cor-painel').value = sortear(['#FFE500', '#FF2D2D', '#22F23C', '#00E5FF', '#FFFFFF']);
    $('#th-giro').value = Math.round(Math.random() * 8 - 6);
    $$('#th-presets .chip').forEach((c) => c.classList.remove('sel'));
    desenhar();
  };
  $$('#tela-thumb input, #tela-thumb select').forEach((el) => { if (!['th-projeto', 'th-arquivo', 'th-tempo'].includes(el.id)) el.addEventListener('input', redesenhar); });
  $('#th-fonte').addEventListener('change', async () => { await document.fonts.load(`100px "${v('#th-fonte')}"`).catch(() => {}); desenhar(); });
  function msg(t, erro = false) { const m = $('#th-msg'); m.innerHTML = t; m.style.color = erro ? 'var(--vermelho)' : ''; }
  function desenharFontes() {
    const atual = v('#th-fonte');
    $('#th-fonte').innerHTML = FONTES.map((f) => `<option value="${esc(familiaCss(f.arquivo))}">${esc(nomeBonito(f))}</option>`).join('');
    const pref = FONTES.find((f) => f.arquivo === 'anton-400.ttf') || FONTES.find((f) => f.padrao) || FONTES[0];
    $('#th-fonte').value = atual || (pref ? familiaCss(pref.arquivo) : '');
    document.fonts.load(`100px "${v('#th-fonte')}"`).then(() => desenhar()).catch(() => {});
  }
  aoMudarFontes.push(desenharFontes);

  // ---------- salvar / baixar ----------
  const png = () => new Promise((ok) => { desenhar(false); cv.toBlob((b) => { desenhar(); ok(b); }, 'image/png'); });
  $('#th-baixar').onclick = async () => {
    const b = await png(); const a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = (slug(v('#th-linha1')) || 'thumbnail') + (st.fmt === '9x16' ? '-capa' : '') + '.png'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $('#th-salvar').onclick = async () => {
    const b = $('#th-salvar'); b.disabled = true; msg('Salvando…');
    try {
      const r = await fetch(`/api/thumbs?projeto=${encodeURIComponent(st.projeto)}&nome=${encodeURIComponent(v('#th-linha1') || 'thumbnail')}&formato=${st.fmt}`, { method: 'PUT', body: await png() });
      const d = await r.json(); if (!r.ok) throw new Error(d.erro);
      msg(`${ic('check')} Salva em <b>projetos\\${esc(d.arquivo)}</b> · <a href="#" id="th-abrir">mostrar na pasta</a>${st.projeto && st.fmt === '16x9' ? ' · entra sozinha no Upload do YouTube' : ''}`);
      $('#th-abrir').onclick = (e) => { e.preventDefault(); fetch('/api/thumbs/abrir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ arquivo: d.arquivo }) }); };
      if (st.projeto) { const p = PROJETOS.find((x) => x.id === st.projeto); if (p && st.fmt === '16x9') p.thumb = 'thumb.jpg'; }
    } catch (e) { msg(esc(e.message), true); }
    finally { b.disabled = false; }
  };

  // marca (Brand Kit): fonte dos títulos, cores e a logo como "imagem por cima"
  async function aplicarMarca(m) {
    if (m.fontes?.titulo) { const fam = familiaCss(m.fontes.titulo); if ([...$('#th-fonte').options].some((o) => o.value === fam)) { $('#th-fonte').value = fam; await document.fonts.load(`100px "${fam}"`).catch(() => {}); } }
    $('#th-cor-texto').value = m.cores.texto; $('#th-cor-destaque').value = m.cores.primaria; $('#th-cor-painel').value = m.cores.primaria;
    if (m.logo) {
      const img = new Image();
      img.onload = () => { // a logo entra como mais uma imagem por cima, pequena, no canto (sem contorno de adesivo)
        const h16 = st.fmt === '16x9';
        novaCamada(img, h16 ? { x: 0.88, y: 0.16 } : { x: 0.5, y: 0.17 }, { tam: h16 ? 22 : 12, contorno: false });
      };
      img.src = `/api/marcas/${m.id}/arquivo/logo?v=${Date.now()}`;
    } else desenhar();
  }
  $('#th-marca-aplicar').onclick = async () => { const m = (await MK.lista()).find((x) => x.id === $('#th-marca').value); if (m) aplicarMarca(m); };
  return {
    async abrir(id) {
      try { PROJETOS = await (await fetch('/api/projetos')).json(); } catch {}
      MK.lista().then((ms) => { $('#th-marca-linha').classList.toggle('escondido', !ms.length); $('#th-marca').innerHTML = ms.map((m) => `<option value="${esc(m.id)}">${esc(m.nome)}${m.padrao ? ' (padrão)' : ''}</option>`).join(''); });
      const comVideo = PROJETOS.filter((p) => arquivosDo(p).length);
      $('#th-projeto').innerHTML = '<option value="">— Sem vídeo (só foto) —</option>' + comVideo.map((p) => `<option value="${esc(p.id)}">${esc(p.titulo)}</option>`).join('');
      if (!$('#th-fonte').options.length) desenharFontes();
      const alvoId = id && comVideo.some((p) => p.id === id) ? id : st.projeto && comVideo.some((p) => p.id === st.projeto) ? st.projeto : '';
      $('#th-projeto').value = alvoId;
      if (id) escolherOrigem('projeto');
      if (alvoId && (id || !st.foto)) escolherProjeto(alvoId);
      msg(''); desenhar();
    },
  };
})();

/* ================= GRAVAR NARRAÇÃO (teleprompter + microfone → Aprimorar voz) ================= */
const GR = (() => {
  const rolo = $('#g-rolo'), prom = $('#g-prompter');
  let durGravada = 0, pos = 0, rodando = false, ultimo = performance.now(), gravando = false, rec = null, stream = null, pedacos = [], inicio = 0, relogio = null, audioCtx = null, arquivo = null;
  function textoLimpo(t) {
    if (!$('#g-limpar').checked) return t.trim();
    return t.split('\n')
      .filter((l) => !/^\s*(na tela|tela|cena|visual|b-?roll|legenda( do post)?|hashtags?|t[ií]tulo|dura[çc][ãa]o|tipo|tom|formato|cta)\s*[:：]/i.test(l) && !/^\s*#/.test(l) && !/^\s*[-=_*]{3,}\s*$/.test(l))
      .map((l) => l.replace(/\[[^\]]*\]/g, '').replace(/\(?\b\d{1,2}:\d{2}(\s*[–-]\s*\d{1,2}:\d{2})?\)?\s*[-–:]?/g, '').replace(/^\s*(fala|narra[çc][ãa]o|locu[çc][ãa]o|voz|voc[êe])\s*[:：]\s*/i, '').replace(/^\s*[-•*>]\s*/, '').replace(/\*\*/g, '').trim())
      .filter(Boolean).join('\n\n');
  }
  function montar() {
    const t = textoLimpo($('#g-texto').value);
    rolo.innerHTML = t ? esc(t).replace(/\n/g, '<br>') : '<span style="opacity:.4">Cole o texto em "1 Texto" (ou puxe o roteiro de um projeto)…</span>';
    aplicar();
  }
  function aplicar() { rolo.style.fontSize = $('#g-tam').value + 'px'; prom.classList.toggle('espelho', $('#g-espelho').checked); posicionar(); }
  function posicionar() { pos = Math.max(0, Math.min(pos, rolo.scrollHeight - prom.clientHeight * 0.35)); rolo.style.transform = `translateY(${-pos}px)`; }
  function passo(t) {
    const dt = Math.min(0.1, (t - ultimo) / 1000); ultimo = t;
    if (rodando) { pos += dt * $('#g-vel').value * ($('#g-tam').value / 56); posicionar(); }
    requestAnimationFrame(passo);
  }
  requestAnimationFrame(passo);
  $('#g-texto').addEventListener('input', montar);
  ['#g-limpar'].forEach((s) => $(s).addEventListener('change', montar));
  ['#g-tam', '#g-espelho'].forEach((s) => $(s).addEventListener('input', aplicar));
  prom.addEventListener('wheel', (e) => { e.preventDefault(); pos += e.deltaY * 0.6; posicionar(); }, { passive: false });
  prom.addEventListener('click', (e) => { if (e.target.id !== 'g-cheia') rodando = !rodando; status(); });
  $('#g-cheia').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : prom.requestFullscreen().catch(() => {}));
  const ativa = () => $('#tela-gravar').classList.contains('ativa');
  document.addEventListener('keydown', (e) => {
    if (!ativa() || ['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); rodando = !rodando; status(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); $('#g-vel').value = +$('#g-vel').value + 5; }
    if (e.key === 'ArrowDown') { e.preventDefault(); $('#g-vel').value = +$('#g-vel').value - 5; }
    if (e.key === 'r' || e.key === 'R') alternar();
  });
  function status(t) {
    $('#g-status').textContent = t || (gravando ? (rodando ? '● Gravando' : '● Gravando (texto pausado: espaço continua)') : 'Pronto para gravar');
    $('#g-rec').classList.toggle('ligado', gravando);
  }
  async function listarMics() {
    try {
      const devs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
      const atual = $('#g-mic').value;
      $('#g-mic').innerHTML = '<option value="">Padrão do Windows</option>' + devs.filter((d) => d.deviceId && d.deviceId !== 'default').map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || 'Microfone ' + (i + 1))}</option>`).join('');
      $('#g-mic').value = atual;
    } catch {}
  }
  async function contagem() {
    if (!$('#g-contagem').checked) return;
    const c = $('#g-contagem-txt'); c.classList.remove('escondido');
    for (const n of [3, 2, 1]) { c.textContent = n; await new Promise((ok) => setTimeout(ok, 900)); }
    c.classList.add('escondido');
  }
  function medir() {
    audioCtx = new AudioContext();
    const an = audioCtx.createAnalyser(); an.fftSize = 1024;
    audioCtx.createMediaStreamSource(stream).connect(an);
    const buf = new Float32Array(an.fftSize);
    const loop = () => {
      if (!stream) { $('#g-nivel').style.width = '0'; return; }
      an.getFloatTimeDomainData(buf);
      let pico = 0; for (const x of buf) pico = Math.max(pico, Math.abs(x));
      const el = $('#g-nivel'); el.style.width = Math.min(100, pico * 140) + '%'; el.classList.toggle('alto', pico > 0.9);
      requestAnimationFrame(loop);
    };
    loop();
  }
  async function gravar() {
    try {
      const id = $('#g-mic').value;
      stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: id ? { exact: id } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    } catch (e) { status(e.name === 'NotAllowedError' ? 'O microfone está bloqueado. Libere nos três pontinhos (…) no topo da janela → Permissões do site → Microfone, e confira em Configurações do Windows → Privacidade → Microfone.' : 'Não achei microfone.'); return; }
    listarMics(); medir();
    $('#g-resultado').classList.add('escondido');
    pos = 0; posicionar();
    gravando = true; status('Prepare-se…');
    await contagem();
    const tipo = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : '';
    rec = new MediaRecorder(stream, { mimeType: tipo || undefined, audioBitsPerSecond: 192000 });
    pedacos = [];
    rec.ondataavailable = (e) => { if (e.data.size) pedacos.push(e.data); };
    rec.onstop = terminar;
    rec.start(1000);
    inicio = Date.now(); rodando = true; status();
    clearInterval(relogio); relogio = setInterval(() => { $('#g-tempo').textContent = tempo((Date.now() - inicio) / 1000); }, 250);
  }
  function parar() {
    rodando = false; gravando = false;
    try { rec?.state !== 'inactive' && rec?.stop(); } catch {}
    stream?.getTracks().forEach((t) => t.stop()); stream = null;
    audioCtx?.close().catch(() => {}); audioCtx = null;
    clearInterval(relogio); status('Gravação terminada');
  }
  function alternar() { if (gravando) parar(); else gravar(); }
  function terminar() {
    durGravada = (Date.now() - inicio) / 1000;
    const blob = new Blob(pedacos, { type: rec?.mimeType || 'audio/webm' });
    if (!blob.size) return status('Não gravou nada (o microfone está mudo?).');
    const d = new Date(), p2 = (n) => String(n).padStart(2, '0');
    arquivo = new File([blob], `narracao-${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}.webm`, { type: blob.type });
    const u = URL.createObjectURL(blob);
    $('#g-audio').src = u; $('#g-baixar').href = u; $('#g-baixar').download = arquivo.name;
    $('#g-resultado').classList.remove('escondido');
    $('#g-resultado').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  $('#g-rec').onclick = alternar;
  $('#g-regravar').onclick = () => { $('#g-resultado').classList.add('escondido'); pos = 0; posicionar(); status(); };
  $('#g-aprimorar').onclick = () => { if (!arquivo) return; V.receber(arquivo, durGravada); irPara('voz'); };
  $('#g-projeto').onchange = async () => {
    const id = $('#g-projeto').value; if (!id) return;
    try { const d = await (await fetch(`/api/projetos/${id}/roteiro`)).json(); $('#g-texto').value = d.roteiro || ''; montar(); } catch {}
  };
  return {
    async abrir() {
      try { PROJETOS = await (await fetch('/api/projetos')).json(); } catch {}
      const atual = $('#g-projeto').value;
      $('#g-projeto').innerHTML = '<option value="">— escolher —</option>' + PROJETOS.map((p) => `<option value="${esc(p.id)}">${esc(p.titulo)}</option>`).join('');
      $('#g-projeto').value = atual;
      listarMics(); montar();
    },
  };
})();

/* ================= LIVE AO VIVO (painel em Meus vídeos) ================= */
const AV = (() => {
  let id = null, timer = null;
  const min = (s) => { s = Math.round(s || 0); return s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.floor(s % 3600 / 60)).padStart(2, '0')} min` : `${Math.floor(s / 60)} min`; };
  const ST = { gravando: 'Gravando', encerrando: 'Terminando (reconhecendo o resto da fala e juntando)', encerrada: 'Live gravada', parado: 'Gravação parou (programa fechado)', erro: 'Erro' };
  const FREQ = { 30: 'cortes a cada 30 min', 60: 'cortes a cada 1 hora', 0: 'cortes quando você pedir', fim: 'cortes quando a live acabar' };
  function resumo(e) {
    if (!e?.status) return 'Começando…';
    return `${ST[e.status] || e.status} · ${min(e.gravadoSeg)} gravados · fala até ${min(e.transcritoSeg)}${e.cortes ? ` · ${e.cortes} corte(s)` : ''}${e.cortesACada !== undefined ? ' · ' + FREQ[e.cortesACada] : ''}`;
  }
  async function atualizar() {
    clearTimeout(timer);
    if (!id) return;
    let e; try { e = await (await fetch(`/api/projetos/${id}/aovivo`)).json(); } catch { timer = setTimeout(atualizar, 3000); return; }
    const p = (typeof PROJETOS !== 'undefined' ? PROJETOS : []).find((x) => x.id === id);
    $('#av-titulo').textContent = p?.titulo || id;
    $('#av-meta').textContent = (ST[e.status] || e.status || '') + (e.erro ? ' · ' + e.erro : '') + (e.quedas ? ` · reconectou ${e.quedas}x` : '');
    $('#av-nums').innerHTML = [['Gravado', min(e.gravadoSeg)], ['Fala reconhecida', min(e.transcritoSeg)], ['Já virou corte', min(e.cortadoAte)], ['Cortes', e.cortes || 0]]
      .map(([r, v]) => `<div class="av-num"><small>${r}</small><b>${v}</b></div>`).join('');
    $$('#av-freq .chip').forEach((c) => c.classList.toggle('sel', String(c.dataset.v) === String(e.cortesACada)));
    const novo = Math.max(0, (e.transcritoSeg || 0) - (e.cortadoAte || 0));
    $('#av-dica').textContent = e.status === 'parado' ? 'O programa foi fechado durante a live. Se ela ainda estiver no ar, clique em "Continuar gravando" (o que já foi gravado fica).'
      : `Trecho novo, ainda sem corte: ${min(novo)}. ${e.juntando ? 'Preparando a gravação para os cortes…' : ''}`;
    const ac = [];
    ac.push(`<button class="botao" id="av-cortar" ${novo < 60 || e.juntando ? 'disabled' : ''} title="O Claude faz cortes só do trecho novo">${ic('sparkles')} Gerar cortes agora</button>`);
    if (e.cortes) ac.push(`<button class="botao fantasma" onclick="AV.fechar(); abrirPecas('${id}')">▶ Ver cortes (${e.cortes})</button>`);
    if (['gravando'].includes(e.status)) ac.push('<button class="botao fantasma" id="av-parar">Parar de gravar</button>');
    if (e.status === 'parado' || e.status === 'erro') ac.push('<button class="botao fantasma" id="av-continuar">Continuar gravando</button>');
    ac.push(`<button class="botao fantasma" onclick="abrirEdicao('${id}')">Ver andamento do Claude</button>`);
    $('#av-acoes').innerHTML = ac.join('');
    $('#av-cortar') && ($('#av-cortar').onclick = async () => {
      const r = await fetch(`/api/projetos/${id}/aovivo/cortes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ modelo: typeof MODELO !== 'undefined' ? MODELO : '' }) });
      const d = await r.json(); if (!r.ok) return alert(d.erro);
      fechar(); abrirEdicao(id);
    });
    $('#av-parar') && ($('#av-parar').onclick = async () => {
      if (!confirm('Parar de gravar a live?\n\nO que já foi gravado continua: o app termina de reconhecer a fala, junta tudo e (se os cortes forem automáticos) faz a última rodada.')) return;
      await fetch(`/api/projetos/${id}/aovivo`, { method: 'DELETE' }); atualizar();
    });
    $('#av-continuar') && ($('#av-continuar').onclick = async () => {
      const r = await fetch(`/api/projetos/${id}/aovivo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ link: e.link, cortesACada: e.cortesACada }) });
      const d = await r.json(); if (!r.ok) alert(d.erro); atualizar();
    });
    if (['gravando', 'encerrando'].includes(e.status) || e.juntando) timer = setTimeout(atualizar, 3000);
  }
  function fechar() { clearTimeout(timer); id = null; $('#m-aovivo').classList.add('escondido'); if (typeof naLista === 'function' && naLista()) carregarLista(); }
  $('#av-fechar').onclick = fechar;
  $('#m-aovivo').addEventListener('click', (e) => { if (e.target.id === 'm-aovivo') fechar(); });
  $('#av-freq').addEventListener('click', async (e) => {
    const c = e.target.closest('.chip'); if (!c || !id) return;
    await fetch(`/api/projetos/${id}/aovivo`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cortesACada: c.dataset.v }) });
    atualizar();
  });
  return { abrir(x) { id = x; $('#m-aovivo').classList.remove('escondido'); atualizar(); }, fechar, resumo };
})();

/* ================= REVISÃO VISUAL DOS CORTES (interface\revisao.mjs) ================= */
const RV = (() => {
  let fila = []; // tocar todos: os trechos que ainda faltam
  let id = null, d = null, sel = 0, selT = 0, mudancas = new Map(), novos = [], timerJob = null, modoPalavra = 'inicio', fimTrecho = null, ligado = false;
  // MELHORES MOMENTOS: corte com "trechos" (vários pedaços juntos). selT = o trecho que está sendo ajustado
  const durDe = (c) => (c.trechos ? c.trechos.reduce((s, q) => s + q.fim - q.inicio, 0) : c.fim - c.inicio);
  const trechoAtual = (c) => (c.trechos ? c.trechos[Math.min(selT, c.trechos.length - 1)] : c);
  const comTrechos = (tr) => ({ trechos: tr, inicio: Math.min(...tr.map((q) => q.inicio)), fim: Math.max(...tr.map((q) => q.fim)) });
  const v = () => $('#rv-video');
  const mm = (s) => { s = Math.max(0, s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = (s % 60).toFixed(1).padStart(4, '0'); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + x; };
  // cortes com as mudanças ainda não salvas
  const lista = () => [...d.cortes.map((c) => ({ ...c, ...(mudancas.get(c.n) || {}) })), ...novos.map((x, i) => ({ ...x, n: 'novo' + i, novo: true, nota: null, motivo: 'criado agora', gerado: false }))];
  const atual = () => lista()[sel];
  const status = (c) => c.descartado ? ['desc', 'Descartado'] : c.novo ? ['novo', 'Novo'] : !c.gerado ? ['pend', 'A gerar'] : (c.mudou || mudancas.has(c.n) && ['inicio', 'fim', 'titulo', 'trechos'].some((k) => k in mudancas.get(c.n))) ? ['mudou', 'Mudou: gerar de novo'] : ['ok', 'Gerado'];
  function mudar(campos) {
    const c = atual(); if (!c) return;
    if (c.novo) Object.assign(novos[+String(c.n).slice(4)], campos);
    else mudancas.set(c.n, { ...(mudancas.get(c.n) || {}), ...campos });
    desenhar();
  }
  function desenharLista() {
    $('#rv-lista').innerHTML = lista().map((c, i) => {
      const [cls, rot] = status(c);
      return `<div class="rv-item ${i === sel ? 'sel' : ''} ${c.descartado ? 'descartado' : ''}" data-i="${i}">
        <label class="rv-aprova" title="Aprovar ou descartar"><input type="checkbox" ${c.descartado ? '' : 'checked'} data-aprova="${i}"></label>
        <div class="rv-item-info"><b>${typeof c.n === 'number' ? c.n + '. ' : ''}${esc(c.titulo)}</b>
          <small>${c.trechos ? `${ic('zap')} ${c.trechos.length} trechos juntos` : mm(c.inicio)} · ${durDe(c).toFixed(0)} s${c.nota ? ` · nota ${c.nota}` : ''}</small>
          ${c.motivo ? `<small class="rv-motivo">${esc(c.motivo)}</small>` : ''}
          <span class="rv-st ${cls}">${rot}</span></div>
      </div>`;
    }).join('');
  }
  function textoTrecho(c) {
    const a = c.inicio - 12, b = c.fim + 12;
    return d.palavras.filter((w) => w[1] >= a && w[1] <= b).map((w) => {
      const dentro = w[1] >= c.inicio - 0.05 && w[1] < c.fim;
      return `<span class="rv-w ${dentro ? 'dentro' : ''}" data-t0="${w[1]}" data-t1="${w[2]}">${esc(w[0])}</span>`;
    }).join(' ') || '<small>(sem fala reconhecida neste trecho)</small>';
  }
  function desenharEditor() {
    const c0 = atual();
    if (!c0) { $('#rv-editor').innerHTML = '<div class="vazio">Nenhum corte.</div>'; return; }
    // compilação: os botões de começo/fim e o texto valem para o trecho escolhido nas abas
    if (c0.trechos && selT >= c0.trechos.length) selT = c0.trechos.length - 1;
    const c = trechoAtual(c0);
    const mudarT = (campos) => { if (!c0.trechos) return mudar(campos); const tr = c0.trechos.map((q, i) => (i === selT ? { ...q, ...campos } : q)); mudar(comTrechos(tr)); };
    const ajuste = (campo) => `<div class="rv-tempo"><span>${campo === 'inicio' ? 'Começo' : 'Fim'}</span>
      <button data-aj="${campo}" data-d="-1">−1 s</button><button data-aj="${campo}" data-d="-0.2">−0,2</button>
      <b>${mm(c[campo])}</b>
      <button data-aj="${campo}" data-d="0.2">+0,2</button><button data-aj="${campo}" data-d="1">+1 s</button>
      <button data-agora="${campo}" title="Usar o ponto atual do vídeo">⌖ ponto do vídeo</button></div>`;
    const dur = durDe(c0);
    const abas = c0.trechos ? `<div class="rv-trechos">${c0.trechos.map((q, i) => `<button class="chip ${i === selT ? 'sel' : ''}" data-tr="${i}" title="${mm(q.inicio)}–${mm(q.fim)}">Trecho ${i + 1} · ${(q.fim - q.inicio).toFixed(1)} s</button>`).join('')}
        <button class="chip" id="rv-tr-mais" title="Novo trecho no ponto atual do vídeo (8 s)">＋ Trecho aqui</button>
        ${c0.trechos.length > 2 ? `<button class="chip" id="rv-tr-tirar" title="Tirar este trecho do vídeo de melhores momentos">${ic('x')} Tirar este trecho</button>` : ''}
        ${selT > 0 ? '<button class="chip" id="rv-tr-antes" title="Passar este trecho para antes do anterior">◀ Mover</button>' : ''}${selT < c0.trechos.length - 1 ? '<button class="chip" id="rv-tr-depois" title="Passar este trecho para depois do seguinte">Mover ▶</button>' : ''}</div>` : '';
    $('#rv-editor').innerHTML = `
      <input class="campo rv-titulo-campo" id="rv-tit" maxlength="90" value="${esc(c0.titulo)}" placeholder="Título do corte">${abas}
      <div class="rv-tempos">${ajuste('inicio')}${ajuste('fim')}
        <div class="rv-dur ${dur > 90 ? 'longo' : dur < 20 ? 'curto' : ''}">${c0.trechos ? 'total ' : ''}${dur.toFixed(1)} s${dur > 90 ? ' · longo para Reels' : dur < 20 ? ' · curto' : ''}</div>
        <button class="botao" id="rv-tocar">▶ Tocar o trecho</button>${c0.trechos ? '<button class="botao fantasma" id="rv-tocar-tudo" title="Toca todos os trechos em sequência">▶ Tocar todos</button>' : ''}</div>
      <div class="rv-palavra-modo">Clique numa palavra para <label><input type="radio" name="rv-pm" value="inicio" ${modoPalavra === 'inicio' ? 'checked' : ''}> começar nela</label>
        <label><input type="radio" name="rv-pm" value="fim" ${modoPalavra === 'fim' ? 'checked' : ''}> terminar nela</label> <small>(o texto em verde é o que entra no corte)</small></div>
      <div class="rv-texto" id="rv-texto">${textoTrecho(c)}</div>`;
    $('#rv-editor [data-tr]').forEach((b) => (b.onclick = () => { selT = +b.dataset.tr; desenharEditor(); desenharLinha(); v().currentTime = trechoAtual(atual()).inicio; }));
    if (c0.trechos) {
      $('#rv-tr-mais').onclick = () => { const t = +v().currentTime.toFixed(2), tr = [...c0.trechos, { inicio: t, fim: +Math.min(d.duracao, t + 8).toFixed(2) }]; selT = tr.length - 1; mudar(comTrechos(tr)); };
      $('#rv-tr-tirar') && ($('#rv-tr-tirar').onclick = () => { const tr = c0.trechos.filter((_, i) => i !== selT); selT = Math.max(0, selT - 1); mudar(comTrechos(tr)); });
      const mover = (para) => { const tr = [...c0.trechos]; [tr[selT], tr[para]] = [tr[para], tr[selT]]; selT = para; mudar(comTrechos(tr)); };
      $('#rv-tr-antes') && ($('#rv-tr-antes').onclick = () => mover(selT - 1));
      $('#rv-tr-depois') && ($('#rv-tr-depois').onclick = () => mover(selT + 1));
      $('#rv-tocar-tudo').onclick = () => { fila = c0.trechos.slice(1); fimTrecho = c0.trechos[0].fim; v().currentTime = c0.trechos[0].inicio; v().play(); };
    }
    $('#rv-tit').oninput = (e) => { const x = atual(); if (x.novo) novos[+String(x.n).slice(4)].titulo = e.target.value; else mudancas.set(x.n, { ...(mudancas.get(x.n) || {}), titulo: e.target.value }); desenharLista(); };
    $$('#rv-editor [data-aj]').forEach((b) => (b.onclick = () => { const k = b.dataset.aj, nv = +(c[k] + +b.dataset.d).toFixed(2); if (k === 'inicio' ? nv < c.fim - (c0.trechos ? 0.5 : 1) && nv >= 0 : nv > c.inicio + (c0.trechos ? 0.5 : 1) && nv <= d.duracao) { mudarT({ [k]: nv }); v().currentTime = k === 'inicio' ? nv : Math.max(0, nv - 3); } }));
    $$('#rv-editor [data-agora]').forEach((b) => (b.onclick = () => { const k = b.dataset.agora, t = +v().currentTime.toFixed(2); if (k === 'inicio' ? t < c.fim - 0.5 : t > c.inicio + 0.5) mudarT({ [k]: t }); }));
    $$('#rv-editor input[name="rv-pm"]').forEach((r) => (r.onchange = () => { modoPalavra = r.value; }));
    $('#rv-tocar').onclick = () => { fila = []; fimTrecho = c.fim; v().currentTime = c.inicio; v().play(); };
    $('#rv-texto').onclick = (e) => {
      const w = e.target.closest('.rv-w'); if (!w) return;
      const t0 = +w.dataset.t0, t1 = +w.dataset.t1;
      if (modoPalavra === 'inicio' && t0 < c.fim - 0.5) mudarT({ inicio: +Math.max(0, t0 - 0.15).toFixed(2) });
      else if (modoPalavra === 'fim' && t1 > c.inicio + 0.5) mudarT({ fim: +(t1 + 0.3).toFixed(2) });
      v().currentTime = Math.max(0, t0 - 0.5);
    };
  }
  // linha do tempo da live inteira: volume (cinza), chat (roxo), cortes (verde/cinza), selecionado (amarelo), posição (branco)
  function desenharLinha() {
    const cv = $('#rv-linha'), W = cv.width = cv.clientWidth * devicePixelRatio, H = cv.height = 74 * devicePixelRatio, k = devicePixelRatio;
    const g = cv.getContext('2d'); g.clearRect(0, 0, W, H);
    const D = d.duracao || 1, x = (t) => t / D * W;
    if (d.energia.length) {
      g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 1 * k; g.beginPath();
      const passo = Math.max(1, Math.floor(d.energia.length / W));
      for (let i = 0; i < d.energia.length; i += passo) { const y = H - 6 * k - Math.max(0, (d.energia[i] + 60) / 60) * (H * 0.55); i ? g.lineTo(x(i), y) : g.moveTo(x(i), y); }
      g.stroke();
    }
    if (d.chat.length) {
      const bl = Math.max(1, Math.ceil(D / (W / (3 * k)))), max = [];
      for (let i = 0; i < d.chat.length; i += bl) max.push(d.chat.slice(i, i + bl).reduce((s, v) => s + v, 0));
      const m = Math.max(...max, 1);
      g.fillStyle = 'rgba(167,110,255,.55)';
      max.forEach((v, j) => { const h = v / m * H * 0.45; g.fillRect(x(j * bl), H - h, Math.max(1, x(bl) - k), h); });
    }
    lista().forEach((c, i) => {
      g.fillStyle = i === sel ? 'rgba(255,214,10,.85)' : c.descartado ? 'rgba(140,140,140,.45)' : 'rgba(34,242,60,.6)';
      for (const [j, q] of (c.trechos || [c]).entries()) {
        g.fillRect(x(q.inicio), 4 * k, Math.max(2 * k, x(q.fim) - x(q.inicio)), 16 * k);
        if (i === sel && c.trechos && j === selT) { g.strokeStyle = '#fff'; g.lineWidth = 2 * k; g.strokeRect(x(q.inicio), 4 * k, Math.max(2 * k, x(q.fim) - x(q.inicio)), 16 * k); }
      }
    });
    g.fillStyle = '#fff'; g.fillRect(x(v().currentTime || 0), 0, 2 * k, H);
  }
  function desenhar() { desenharLista(); desenharEditor(); desenharLinha(); botoes(); }
  const paraGerar = () => lista().filter((c) => typeof c.n === 'number' && !c.descartado && (!c.gerado || status(c)[0] === 'mudou'));
  function botoes() {
    const n = paraGerar().length + novos.length, sujo = mudancas.size || novos.length;
    $('#rv-gerar').textContent = n ? `Gerar ${n} corte(s)` : 'Nada para gerar';
    $('#rv-gerar').disabled = !n || !!d.job?.rodando;
    $('#rv-salvar').disabled = !sujo || !!d.job?.rodando;
    const vivos = lista().filter((c) => !c.descartado);
    $('#rv-meta').textContent = `${vivos.length} corte(s) aprovado(s) · ${lista().filter((c) => c.descartado).length} descartado(s) · vídeo de ${mm(d.duracao)}${d.temChat ? ' · com chat da live' : ''}${sujo ? ' · alterações não salvas' : ''}`;
  }
  async function salvar() {
    const corpo = { cortes: [...mudancas].map(([n, m]) => ({ n, ...m })), novos };
    const r = await fetch(`/api/projetos/${id}/revisao`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    const x = await r.json(); if (!r.ok) { alert(x.erro); return false; }
    d = x; mudancas = new Map(); novos = []; desenhar(); return true;
  }
  async function gerar() {
    const quantos = paraGerar().length + novos.length;
    if (!confirm(`Gerar ${quantos} corte(s) agora?\n\nRoda no seu computador, sem o Claude (legenda, textos que pulam, zoom, sons). Os descartados somem da pasta cortes.`)) return;
    if ((mudancas.size || novos.length) && !(await salvar())) return;
    const so = lista().filter((c) => typeof c.n === 'number' && (c.descartado ? c.gerado : !c.gerado || status(c)[0] === 'mudou')).map((c) => c.n);
    const r = await fetch(`/api/projetos/${id}/revisao/gerar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ so }) });
    const x = await r.json(); if (!r.ok) return alert(x.erro);
    d.job = x; acompanhar();
  }
  async function acompanhar() {
    clearTimeout(timerJob);
    let j; try { j = await (await fetch(`/api/projetos/${id}/revisao/gerar`)).json(); } catch { timerJob = setTimeout(acompanhar, 2000); return; }
    d.job = j; botoes();
    if (j.rodando) { $('#rv-status').innerHTML = `<span class="girando"></span> Gerando ${j.feitos + 1} de ${j.total}${j.atual ? ' · ' + esc(j.atual) : ''}…`; timerJob = setTimeout(acompanhar, 2000); return; }
    { const r = await fetch(`/api/projetos/${id}/revisao`); if (r.ok) { d = await r.json(); desenhar(); } } // lista atualizada antes do aviso
    $('#rv-status').innerHTML = j.erro ? `<span style="color:var(--vermelho)">${esc(j.erro)}</span>` : j.total ? `${ic('check')} ${j.feitos} corte(s) gerado(s). <a href="#" id="rv-ver">Ver cortes</a>` : '';
    $('#rv-ver') && ($('#rv-ver').onclick = (e) => { e.preventDefault(); fechar(); abrirPecas(id); });
  }
  function fechar() {
    if ((mudancas.size || novos.length) && !confirm('Fechar sem salvar as alterações?')) return;
    clearTimeout(timerJob); v().pause(); $('#m-revisar').classList.add('escondido'); id = null;
    if (typeof naLista === 'function' && naLista()) carregarLista();
  }
  function ligar() {
    $('#rv-fechar').onclick = fechar;
    $('#rv-salvar').onclick = salvar;
    $('#rv-gerar').onclick = gerar;
    $('#rv-lista').addEventListener('click', (e) => {
      const ap = e.target.closest('[data-aprova]');
      const it = e.target.closest('.rv-item'); if (!it) return;
      if (+it.dataset.i !== sel) selT = 0;
      sel = +it.dataset.i;
      if (ap) { const c = atual(); if (c.novo) { if (!ap.checked) novos.splice(+String(c.n).slice(4), 1), sel = Math.max(0, sel - 1); } else mudar({ descartado: !ap.checked }); }
      desenhar();
      const c = atual(); if (c && !ap) { v().currentTime = trechoAtual(c).inicio; }
    });
    $('#rv-novo').onclick = () => { const t = +v().currentTime.toFixed(1); novos.push({ titulo: 'Novo corte', inicio: t, fim: Math.min(d.duracao, t + 30), descartado: false }); sel = lista().length - 1; desenhar(); $('#rv-tit')?.select(); };
    $('#rv-linha').onclick = (e) => { const r = e.target.getBoundingClientRect(), t = (e.clientX - r.left) / r.width * d.duracao; v().currentTime = t; const dentro = (q) => t >= q.inicio && t <= q.fim, i = lista().findIndex((c) => (c.trechos || [c]).some(dentro)); if (i >= 0) { if (i !== sel) selT = 0; sel = i; const c = atual(); if (c.trechos) selT = Math.max(0, c.trechos.findIndex(dentro)); desenhar(); } else desenharLinha(); };
    v().addEventListener('timeupdate', () => { if (fimTrecho !== null && v().currentTime >= fimTrecho) { const q = fila.shift(); if (q) { fimTrecho = q.fim; v().currentTime = q.inicio; } else { v().pause(); fimTrecho = null; } } if (id) desenharLinha(); });
    v().addEventListener('pause', () => { fila = []; fimTrecho = null; });
    window.addEventListener('resize', () => { if (id) desenharLinha(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && id && !$('#m-revisar').classList.contains('escondido')) fechar(); });
  }
  return {
    async abrir(x) {
      if (!ligado) { ligar(); ligado = true; }
      id = x; sel = 0; selT = 0; fila = []; mudancas = new Map(); novos = [];
      $('#m-revisar').classList.remove('escondido');
      $('#rv-lista').innerHTML = '<div class="vazio">Carregando…</div>'; $('#rv-editor').innerHTML = ''; $('#rv-status').textContent = '';
      const r = await fetch(`/api/projetos/${id}/revisao`); d = await r.json();
      if (!r.ok) { $('#rv-lista').innerHTML = `<div class="vazio">${esc(d.erro)}</div>`; return; }
      const p = (PROJETOS || []).find((y) => y.id === id);
      $('#rv-titulo').textContent = 'Revisar cortes · ' + (p?.titulo || id);
      v().src = `/projetos/${id}/arq/${d.video.split('/').map(encodeURIComponent).join('/')}`;
      v().addEventListener('loadedmetadata', () => { const c = atual(); if (c) v().currentTime = trechoAtual(c).inicio; }, { once: true });
      desenhar();
      if (d.job?.rodando) acompanhar();
    },
  };
})();

/* ================= MINHA MARCA (Brand Kit: motor\marca.mjs + interface\marcas.mjs) ================= */
const MK = (() => {
  let marcas = [], atual = null, ligado = false, temas = null, logoImg = null;
  const vv = (s) => $(s).value;
  async function lista() { try { marcas = await (await fetch('/api/marcas')).json(); } catch { marcas = []; } return marcas; }
  function opcoesFontes(sel, valor, vazio) {
    $(sel).innerHTML = (vazio ? `<option value="">${vazio}</option>` : '') + FONTES.map((x) => `<option value="${esc(x.arquivo)}">${esc(x.completo || x.familia || x.arquivo)}</option>`).join('');
    $(sel).value = valor || '';
  }
  function desenharLista() {
    $('#mk-lista').innerHTML = marcas.map((m) => `<button class="chip ${atual?.id === m.id ? 'sel' : ''}" data-id="${esc(m.id)}"><i style="background:${m.cores.primaria}"></i>${esc(m.nome)}${m.padrao ? ' ' + ic('star-fill') : ''}</button>`).join('') || '<span class="dica" style="margin:0">Nenhuma marca ainda: crie a primeira abaixo.</span>';
  }
  function preencher(m) {
    atual = m;
    const d = m || { nome: '', padrao: !marcas.length, cores: { primaria: '#22F23C', secundaria: '#FFE500', texto: '#FFFFFF', fundo: '#050605' }, fontes: {}, legenda: null, logoPos: 'sup-dir', logoTam: 14, logoOpac: 0.9, marcaDagua: true, vinhetasNosCortes: false, chamadaFinal: '', perfil: '', hashtags: [] };
    $('#mk-nome').value = d.nome; $('#mk-nome').disabled = !!m; $('#mk-padrao').checked = d.padrao;
    for (const k of ['primaria', 'secundaria', 'texto', 'fundo']) $('#mk-cor-' + k).value = d.cores[k];
    opcoesFontes('#mk-fonte-titulo', d.fontes.titulo, '(do estilo do vídeo)'); opcoesFontes('#mk-fonte-texto', d.fontes.texto, '(do estilo do vídeo)');
    opcoesFontes('#mk-leg-fonte', d.legenda?.fonte, '(padrão: Arial Black)');
    $('#mk-leg-tema').innerHTML = '<option value="">(padrão: clássico)</option>' + Object.entries(temas || {}).map(([k, t]) => `<option value="${esc(k)}">${esc(t.nome || k)}</option>`).join('');
    $('#mk-leg-tema').value = d.legenda?.tema || '';
    $('#mk-dagua').checked = d.marcaDagua !== false; $('#mk-tam').value = d.logoTam; $('#mk-opac').value = Math.round(d.logoOpac * 100);
    $$('#mk-pos .chip').forEach((c) => c.classList.toggle('sel', c.dataset.v === d.logoPos));
    $('#mk-vin-cortes').checked = !!d.vinhetasNosCortes;
    $('#mk-chamada').value = d.chamadaFinal; $('#mk-perfil').value = d.perfil; $('#mk-hashtags').value = d.hashtags.map((h) => '#' + h).join(' ');
    for (const p of ['logo', 'intro', 'outro']) {
      const tem = !!m?.[p];
      $('#mk-' + p + '-tirar').classList.toggle('escondido', !tem);
      if (p !== 'logo') $('#mk-' + p + '-txt').textContent = tem ? 'Enviada' : (p === 'intro' ? 'nenhuma' : 'nenhum');
    }
    $('#mk-apagar').classList.toggle('escondido', !m);
    // ainda não salva: arquivos só depois de salvar (a pasta da marca precisa existir)
    $$('#mk-logo-arq, #mk-intro-arq, #mk-outro-arq').forEach((i) => (i.disabled = !m));
    $('#mk-msg').textContent = m ? '' : 'Salve a marca para enviar a logo e as vinhetas.';
    logoImg = null;
    if (m?.logo) { logoImg = new Image(); logoImg.onload = previa; logoImg.src = `/api/marcas/${m.id}/arquivo/logo?v=${Date.now()}`; }
    $('#mk-logo-prev').innerHTML = m?.logo ? `<img src="/api/marcas/${m.id}/arquivo/logo?v=${Date.now()}" alt="">` : '<span>sem logo</span>';
    desenharLista(); previa();
  }
  function dados() {
    return {
      id: atual?.id, nome: vv('#mk-nome'), padrao: $('#mk-padrao').checked,
      cores: { primaria: vv('#mk-cor-primaria'), secundaria: vv('#mk-cor-secundaria'), texto: vv('#mk-cor-texto'), fundo: vv('#mk-cor-fundo') },
      fontes: { titulo: vv('#mk-fonte-titulo') || null, texto: vv('#mk-fonte-texto') || null },
      legenda: vv('#mk-leg-fonte') || vv('#mk-leg-tema') ? { fonte: vv('#mk-leg-fonte') || undefined, tema: vv('#mk-leg-tema') || undefined } : null,
      logoPos: $('#mk-pos .chip.sel')?.dataset.v || 'sup-dir', logoTam: +vv('#mk-tam'), logoOpac: +vv('#mk-opac') / 100, marcaDagua: $('#mk-dagua').checked,
      vinhetasNosCortes: $('#mk-vin-cortes').checked, chamadaFinal: vv('#mk-chamada'), perfil: vv('#mk-perfil'), hashtags: vv('#mk-hashtags'),
    };
  }
  // prévia 9:16: fundo, logo na posição/tamanho/transparência, legenda na fonte da marca, chamada final
  function previa() {
    const cv = $('#mk-previa'), g = cv.getContext('2d'), W = cv.width, H = cv.height, d = dados();
    const grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, d.cores.fundo); grad.addColorStop(1, '#222'); g.fillStyle = grad; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(0, 0, W, H * 0.13); g.fillRect(0, H * 0.82, W, H * 0.18); // áreas cobertas pelo app
    if (logoImg && d.marcaDagua) {
      const lw = W * d.logoTam / 100, lh = lw * logoImg.height / logoImg.width, mx = W * 0.045;
      const x = d.logoPos.endsWith('dir') ? W - lw - mx : mx, y = d.logoPos.startsWith('sup') ? H * 0.09 : H - lh - H * 0.21;
      g.globalAlpha = d.logoOpac; g.drawImage(logoImg, x, y, lw, lh); g.globalAlpha = 1;
    }
    const fam = (a) => (a ? `"${familiaCss(a)}"` : '"Arial Black"');
    g.textAlign = 'center'; g.lineJoin = 'round';
    g.font = `900 ${W * 0.085}px ${fam(d.fontes.titulo)}`; g.fillStyle = d.cores.texto; g.fillText('SEU TÍTULO', W / 2, H * 0.36);
    g.fillStyle = d.cores.primaria; g.fillText('DESTAQUE', W / 2, H * 0.36 + W * 0.1);
    g.font = `900 ${W * 0.07}px ${fam(d.legenda?.fonte)}`; g.lineWidth = W * 0.014; g.strokeStyle = '#000';
    g.strokeText('LEGENDA AQUI', W / 2, H * 0.75); g.fillStyle = '#fff'; g.fillText('LEGENDA AQUI', W / 2, H * 0.75);
    if (d.chamadaFinal) { g.font = `900 ${W * 0.06}px "Arial Black"`; g.strokeText(d.chamadaFinal.toUpperCase(), W / 2, H * 0.5); g.fillStyle = '#FFD23F'; g.fillText(d.chamadaFinal.toUpperCase(), W / 2, H * 0.5); }
    if (d.perfil) { g.font = `600 ${W * 0.04}px "Poppins Medium", sans-serif`; g.fillStyle = 'rgba(255,255,255,.8)'; g.fillText(d.perfil, W / 2, H * 0.56); }
  }
  async function salvar() {
    const r = await fetch('/api/marcas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados()) });
    const x = await r.json(); if (!r.ok) { $('#mk-msg').textContent = x.erro; return; }
    await lista(); preencher(marcas.find((m) => m.id === x.id)); $('#mk-msg').textContent = 'Salva.'; atualizarSelects();
  }
  async function enviarArquivo(papel, arquivo) {
    if (!atual) return;
    $('#mk-msg').textContent = 'Enviando…';
    const r = await fetch(`/api/marcas/${atual.id}/arquivo?papel=${papel}&nome=${encodeURIComponent(arquivo.name)}`, { method: 'PUT', body: arquivo });
    const x = await r.json(); if (!r.ok) { $('#mk-msg').textContent = x.erro; return; }
    await lista(); preencher(marcas.find((m) => m.id === x.id)); $('#mk-msg').textContent = 'Enviado.';
  }
  async function tirarArquivo(papel) { const r = await fetch(`/api/marcas/${atual.id}/arquivo?papel=${papel}`, { method: 'DELETE' }); if (r.ok) { await lista(); preencher(marcas.find((m) => m.id === atual.id)); } }
  // em cada formulário com "Enviar": escolher a marca (a padrão vem marcada)
  function atualizarSelects() {
    $$('.formulario').forEach((form) => {
      const acoes = form.querySelector('.enviar')?.closest('.acoes'); if (!acoes) return;
      let linha = form.querySelector('.marca-linha');
      if (!linha) { linha = document.createElement('label'); linha.className = 'marca-linha'; linha.innerHTML = 'Marca <select class="campo sel-marca"></select>'; acoes.prepend(linha); }
      const sel = linha.querySelector('select'), antes = sel.dataset.mexeu ? sel.value : null;
      sel.innerHTML = '<option value="">Nenhuma</option>' + marcas.map((m) => `<option value="${esc(m.id)}">${esc(m.nome)}${m.padrao ? ' (padrão)' : ''}</option>`).join('');
      sel.value = antes ?? (marcas.find((m) => m.padrao)?.id || '');
      sel.onchange = () => { sel.dataset.mexeu = '1'; };
      linha.classList.toggle('escondido', !marcas.length);
    });
  }
  function ligar() {
    $('#mk-lista').onclick = (e) => { const b = e.target.closest('[data-id]'); if (b) preencher(marcas.find((m) => m.id === b.dataset.id)); };
    $('#mk-nova').onclick = () => preencher(null);
    $('#mk-salvar').onclick = salvar;
    $('#mk-apagar').onclick = async () => { if (!atual || !confirm(`Apagar a marca "${atual.nome}"? (os vídeos já feitos não mudam)`)) return; await fetch(`/api/marcas/${atual.id}`, { method: 'DELETE' }); await lista(); preencher(marcas[0] || null); atualizarSelects(); };
    $('#mk-pos').onclick = (e) => { const c = e.target.closest('.chip'); if (!c) return; $$('#mk-pos .chip').forEach((x) => x.classList.toggle('sel', x === c)); previa(); };
    for (const p of ['logo', 'intro', 'outro']) { $('#mk-' + p + '-arq').onchange = (e) => { const a = e.target.files[0]; e.target.value = ''; if (a) enviarArquivo(p, a); }; $('#mk-' + p + '-tirar').onclick = () => tirarArquivo(p); }
    $('#tela-marca').addEventListener('input', previa);
    $('#tela-marca').addEventListener('change', previa);
  }
  // os formulários ganham o seletor assim que a página abre
  setTimeout(() => lista().then(atualizarSelects), 500);
  return {
    async abrir() {
      if (!ligado) { ligar(); ligado = true; }
      if (!temas) { try { temas = (await (await fetch('/api/temas')).json()).temas || {}; } catch { temas = {}; } }
      await lista();
      preencher(marcas.find((m) => m.id === atual?.id) || marcas[0] || null);
    },
    lista,
  };
})();

/* ================= SONS E MÚSICAS (biblioteca de áudio: motor\sons.mjs + efeitos.mjs + musica.mjs) =================
   Lista os efeitos e músicas do programa (amostras em /efeitos e /musicas) e os do usuário (pasta sons\), toca, importa,
   muda nome/volume e apaga (Lixeira). Depois de importar/apagar, atualizarMusicas() refaz os seletores dos formulários. */
const SN = (() => {
  let dados = { musicas: [], efeitos: [] }, tocando = null; // { id, el }
  const player = new Audio();
  const tempo = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const sem = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const msg = (t, tipo = '') => { $('#sn-msg').textContent = t; $('#sn-msg').className = 'msg-fonte ' + tipo; };

  const parar = () => {
    player.pause();
    if (tocando) { tocando.el.classList.remove('tocando'); const b = $('.sn-play', tocando.el); if (b) b.textContent = '▶'; $('.sn-progresso i', tocando.el)?.style.setProperty('width', '0%'); }
    tocando = null;
  };
  player.onended = parar;
  player.ontimeupdate = () => {
    if (!tocando || !player.duration) return;
    const p = $('.sn-progresso i', tocando.el); if (p) p.style.width = (100 * player.currentTime / player.duration).toFixed(1) + '%';
    const t = $('.sn-tempo', tocando.el); if (t) t.textContent = `${tempo(player.currentTime)} / ${tempo(player.duration)}`;
  };
  function tocar(el) {
    const id = el.dataset.id, igual = tocando?.id === id;
    parar();
    if (igual) return;
    const item = [...dados.musicas, ...dados.efeitos].find((x) => x.id === id && x.tipoLista === el.dataset.lista);
    if (!item) return;
    player.src = item.url + (item.programa ? '' : `?v=${encodeURIComponent(item.enviadoEm || '')}`);
    // volume ajustado pelo usuário: a prévia já toca no volume que vai para o vídeo (até 100% aqui; acima disso só no vídeo)
    player.volume = item.programa ? 1 : Math.min(1, (item.volume ?? 100) / 100);
    player.currentTime = 0; player.play().catch(() => {});
    tocando = { id, el }; el.classList.add('tocando'); $('.sn-play', el).textContent = '■';
  }

  function cartao(x) {
    const musica = x.tipoLista === 'musicas';
    const uso = musica ? `"musica": "${x.id}"` : `"som": "${x.id}"`;
    const meta = [x.programa ? 'Do programa · feito por código' : (x.origem || 'Seu'), x.duracao ? `${x.duracao < 60 ? (+x.duracao).toFixed(1) + ' s' : tempo(x.duracao)}` : ''].filter(Boolean).join(' · ');
    return `<div class="sn-cartao ${x.programa ? '' : 'meu'}" data-id="${esc(x.id)}" data-lista="${x.tipoLista}">
      <button class="sn-play" title="Ouvir">▶</button>
      <div class="sn-info">
        <div class="sn-nome"><b>${esc(x.nome)}</b>${x.programa ? '' : '<span class="status pronto">Seu</span>'}</div>
        ${x.desc ? `<div class="sn-desc">${esc(x.desc)}</div>` : ''}
        <div class="sn-meta">${esc(meta)}</div>
        <code class="sn-uso" title="Clique para copiar (é assim que o Claude e o edicao.json chamam este som)">${esc(uso)}</code>
        <div class="sn-progresso"><i></i></div><div class="sn-tempo"></div>
        ${x.programa ? '' : `<div class="sn-acoes">
          <label title="Volume no vídeo (100% = igual aos outros)">Volume <input type="range" class="sn-vol" min="10" max="300" step="5" value="${x.volume ?? 100}"><span>${x.volume ?? 100}%</span></label>
          <button class="botao fantasma sn-renomear" title="Mudar o nome que aparece">${ic('pencil')} Nome</button>
          <button class="botao fantasma sn-apagar" title="Tirar da biblioteca (o arquivo vai para a Lixeira)">${ic('trash-2')}</button>
        </div>
        ${x.licenca ? `<div class="sn-meta" title="Licença / de onde veio">${ic('scale')} ${esc(x.licenca)}</div>` : ''}`}
      </div>
    </div>`;
  }

  function desenhar() {
    parar();
    const filtro = valorUnico($('#sn-filtro')), busca = sem($('#sn-busca').value).trim();
    const passa = (x) => (!filtro || (filtro === 'meus' ? !x.programa : x.programa)) && (!busca || sem(`${x.id} ${x.nome} ${x.desc || ''}`).includes(busca));
    for (const [lista, alvo, vazio] of [['musicas', '#sn-musicas', 'Nenhuma música aqui. Importe uma música sua lá em cima.'], ['efeitos', '#sn-efeitos', 'Nenhum efeito aqui. Importe um efeito seu lá em cima.']]) {
      const itens = dados[lista].filter(passa);
      $(alvo).innerHTML = itens.map(cartao).join('') || `<div class="vazio">${busca ? 'Nada com esse nome.' : vazio}</div>`;
      $(lista === 'musicas' ? '#sn-qtd-musicas' : '#sn-qtd-efeitos').textContent = `${itens.length}`;
    }
  }

  async function carregar() {
    try {
      const d = await (await fetch('/api/sons')).json();
      for (const l of ['musicas', 'efeitos']) d[l] = (d[l] || []).map((x) => ({ ...x, tipoLista: l }));
      dados = d;
    } catch { msg('Não consegui ler a biblioteca de sons. Feche o programa e abra de novo (o servidor precisa reiniciar para ter esta tela).', 'erro'); return; }
    desenhar();
    atualizarMusicas(dados);
  }

  // cliques nos cartões (um ouvinte só para as duas grades)
  for (const g of [$('#sn-musicas'), $('#sn-efeitos')]) {
    g.addEventListener('click', async (e) => {
      const el = e.target.closest('.sn-cartao'); if (!el) return;
      const id = el.dataset.id;
      if (e.target.closest('.sn-uso')) {
        navigator.clipboard?.writeText(e.target.textContent).then(() => { const c = e.target; const t = c.textContent; c.textContent = 'Copiado!'; setTimeout(() => { c.textContent = t; }, 900); });
        return;
      }
      if (e.target.closest('.sn-renomear')) {
        const atual = $('.sn-nome b', el).textContent;
        const nome = prompt('Nome que aparece na biblioteca (o código usado nos vídeos continua o mesmo):', atual);
        if (!nome || nome === atual) return;
        const r = await fetch(`/api/sons/${encodeURIComponent(id)}`, { method: 'POST', body: JSON.stringify({ nome }) });
        if (!r.ok) return msg((await r.json()).erro, 'erro');
        return carregar();
      }
      if (e.target.closest('.sn-apagar')) {
        if (!confirm(`Tirar "${$('.sn-nome b', el).textContent}" da biblioteca?\n\nO arquivo vai para a Lixeira do Windows. Vídeos que já foram feitos com ele não mudam; se refizer um vídeo que usa este som, ele sai sem.`)) return;
        if (tocando?.id === id) parar();
        const r = await fetch(`/api/sons/${encodeURIComponent(id)}`, { method: 'DELETE' });
        const d = await r.json();
        if (!r.ok) return msg(d.erro, 'erro');
        msg(d.lixeira ? 'Pronto: o arquivo foi para a Lixeira.' : 'Pronto: apagado.', 'ok');
        return carregar();
      }
      if (e.target.closest('.sn-acoes')) return; // volume: não toca
      tocar(el);
    });
    g.addEventListener('input', (e) => {
      if (!e.target.classList.contains('sn-vol')) return;
      e.target.nextElementSibling.textContent = e.target.value + '%';
      const el = e.target.closest('.sn-cartao');
      if (tocando?.el === el) player.volume = Math.min(1, e.target.value / 100);
    });
    g.addEventListener('change', async (e) => {
      if (!e.target.classList.contains('sn-vol')) return;
      const el = e.target.closest('.sn-cartao'), volume = +e.target.value;
      const r = await fetch(`/api/sons/${encodeURIComponent(el.dataset.id)}`, { method: 'POST', body: JSON.stringify({ volume }) });
      if (!r.ok) return msg((await r.json()).erro, 'erro');
      const item = dados[el.dataset.lista].find((x) => x.id === el.dataset.id); if (item) item.volume = volume;
      msg(`Volume de "${item?.nome || el.dataset.id}" no vídeo: ${volume}%.`, 'ok');
    });
  }
  $$('#sn-filtro .chip').forEach((c) => c.addEventListener('click', () => setTimeout(desenhar)));
  $('#sn-busca').addEventListener('input', desenhar);
  $('#sn-abrir').onclick = () => fetch('/api/sons/abrir', { method: 'POST' });

  // importar (vários de uma vez, um por vez no servidor)
  ligarSoltar($('#sn-soltar'), (f) => ehAudio(f) || /\.(webm|wma|aiff?|oga)$/i.test(f.name), true, async (arqs) => {
    if (!arqs.length) return msg('Só dá para importar arquivos de áudio (MP3, WAV, OGG, M4A, FLAC…).', 'erro');
    const tipo = valorUnico($('#sn-tipo')) || 'auto', rotulo = $('#sn-nome').value.trim();
    const feitos = [];
    for (const [i, f] of arqs.entries()) {
      msg(`Importando ${f.name}${arqs.length > 1 ? ` (${i + 1} de ${arqs.length})` : ''}… (música longa leva alguns segundos: o volume é ajustado)`);
      const q = new URLSearchParams({ nome: f.name, tipo });
      if (rotulo) q.set('rotulo', arqs.length > 1 ? `${rotulo} ${i + 1}` : rotulo);
      let r, d;
      try { r = await fetch(`/api/sons?${q}`, { method: 'PUT', body: f }); d = await r.json(); }
      catch { return msg('Não consegui enviar. Se o programa acabou de ser atualizado, feche a janela, espere uns 30 s e abra de novo.', 'erro'); }
      if (!r.ok) { await carregar(); return msg(`${f.name}: ${d.erro}`, 'erro'); }
      feitos.push(d.som);
    }
    $('#sn-nome').value = '';
    await carregar();
    const ef = feitos.filter((s) => s.tipo === 'efeito').length, mu = feitos.length - ef;
    msg(`Pronto! ${[mu && `${mu} música${mu > 1 ? 's' : ''}`, ef && `${ef} efeito${ef > 1 ? 's' : ''}`].filter(Boolean).join(' e ')} na biblioteca. Confira se você tem direito de usar em vídeo.`, 'ok');
    // mostra o primeiro importado
    const el = $(`.sn-cartao[data-id="${CSS.escape(feitos[0].id)}"]`); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); el?.classList.add('destaque');
  });

  return { abrir: carregar, parar, dados: () => dados };
})();

/* ================= ATUALIZAÇÕES (rotas /api/atualizacao/*; motor\atualizar.mjs) ================= */
const AT = (() => {
  const SES = document.querySelector('meta[name="volktra-sessao"]')?.content || '';
  let timer = null, d = null;
  const msg = (t, tipo = '') => { $('#at-msg').textContent = t || ''; $('#at-msg').className = 'msg-fonte ' + tipo; };
  const mostra = (sel, sim) => $(sel).classList.toggle('escondido', !sim);
  const dia = (iso) => iso ? new Date(iso).toLocaleDateString('pt-BR') : '';
  const mb = (b) => (b / 1048576).toFixed(1) + ' MB';
  async function chamar(url, opcoes = {}) {
    const r = await fetch(url, { ...opcoes, headers: { 'X-Volktra-Sessao': SES, ...(opcoes.headers || {}) } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erro || 'Não deu certo.');
    return j;
  }
  // ponto vermelho no menu quando tem versão nova
  const marcarMenu = (sim) => document.querySelector('.menu-item[data-tela="atualizacao"]')?.classList.toggle('com-alerta', !!sim);

  function desenhar() {
    if (!d) return;
    $('#at-instalada').textContent = 'VolktraEditor ' + d.instalada;
    const on = d.online, prep = d.preparada, bx = d.baixando;
    const nova = prep || (on?.disponivel ? on : null);
    marcarMenu(!!nova);
    $('#at-status').textContent = nova ? ` · versão ${prep?.rotulo || prep?.para || on.rotulo || on.versao} disponível`
      : on ? ` · é a mais nova (conferido em ${dia(on.conferidoEm)})` : '';
    mostra('#at-nova', !!nova);
    if (nova) {
      $('#at-nova-v').textContent = prep?.rotulo || prep?.para || on.rotulo || on.versao;
      const nov = prep?.novidades?.length ? prep.novidades : on?.novidades || [];
      $('#at-novidades').innerHTML = nov.length ? nov.map((n) => `<li>${esc(n)}</li>`).join('') : '<li>Correções e melhorias.</li>';
      const baixandoAgora = bx && !bx.erro;
      mostra('#at-barra', !!baixandoAgora);
      if (baixandoAgora) $('#at-barra i').style.width = (bx.total ? Math.round(100 * bx.baixado / bx.total) : 5) + '%';
      $('#at-resumo').textContent = prep
        ? `Pronta para instalar: ${prep.resumo.adicionar} arquivos novos, ${prep.resumo.trocar} atualizados, ${prep.resumo.apagar} removidos.${prep.dependencias ? ' As bibliotecas mudaram: precisa de internet na hora de atualizar.' : ''}`
        : baixandoAgora ? `Baixando… ${mb(bx.baixado)}${bx.total ? ' de ' + mb(bx.total) : ''}` : bx?.erro ? 'Erro: ' + bx.erro : on?.tamanho ? `Tamanho: ${mb(on.tamanho)}` : '';
      mostra('#at-conflitos', !!prep?.conflitos?.length);
      if (prep?.conflitos?.length) $('#at-conflitos').innerHTML = `${ic('alert-triangle')} ${prep.conflitos.length} arquivo(s) do programa foram mudados neste computador (em geral, estilos que você criou). A versão nova entra e a sua fica guardada; depois é só pedir ao Claude para trazer suas mudanças de volta.`;
      mostra('#at-baixar', !prep && !baixandoAgora);
      $('#at-baixar').textContent = bx?.erro ? 'Tentar de novo' : 'Baixar';
      mostra('#at-aplicar', !!prep);
      mostra('#at-descartar', !!prep);
    }
    // última atualização + mesclagem pelo Claude
    const u = d.ultima;
    mostra('#at-ultima', !!u);
    if (u) {
      $('#at-ultima-txt').innerHTML = `<p>${esc(u.de)} → <b>${esc(u.rotulo || u.para)}</b> em ${dia(u.em)}.</p>`
        + (u.dependencias === false ? `<div class="aviso">${ic('alert-triangle')} As bibliotecas não foram instaladas. Feche o programa e rode o "Instalar VolktraEditor.bat".</div>` : '');
      const m = d.mescla;
      mostra('#at-mescla', !!m);
      if (m) {
        const e = m.estado, rodando = ['editando', 'na-fila'].includes(e?.status);
        $('#at-mescla-aviso').textContent = e?.status === 'pronto'
          ? 'O Claude trouxe suas mudanças de volta. Confira seus estilos em "Estilos de vídeo".'
          : `${u.conflitos.length} arquivo(s) tinham mudanças suas (${u.conflitos.slice(0, 4).join(', ')}${u.conflitos.length > 4 ? '…' : ''}). A versão nova está instalada; a sua ficou guardada em ${u.pastaMescla}.`;
        mostra('#at-mesclar', !rodando && e?.status !== 'pronto');
        $('#at-mesclar').innerHTML = ic('git-merge') + (e?.status === 'erro' ? ' Tentar de novo' : ' Trazer minhas mudanças de volta');
        mostra('#at-mesclar-parar', rodando);
        const etapas = e?.etapas || [];
        mostra('#at-etapas', !!etapas.length && e?.status !== 'pronto');
        $('#at-etapas').innerHTML = etapas.slice(-30).map((x) => `<div class="at-etapa">${esc(x.texto)}</div>`).join('');
        mostra('#at-relatorio', !!m.relatorio);
        $('#at-relatorio').textContent = m.relatorio || '';
      }
    }
    // continua olhando enquanto baixa ou o Claude trabalha
    const ocupado = (bx && !bx.erro) || ['editando', 'na-fila'].includes(d.mescla?.estado?.status);
    clearTimeout(timer);
    if (ocupado && $('#tela-atualizacao').classList.contains('ativa')) timer = setTimeout(carregar, 1500);
  }
  async function carregar() {
    try { d = await chamar('/api/atualizacao'); desenhar(); } catch (e) { msg(e.message, 'erro'); }
  }

  $('#at-verificar').onclick = async () => {
    const b = $('#at-verificar'); b.disabled = true; msg('Procurando…');
    try { d = await chamar('/api/atualizacao/verificar', { method: 'POST' }); msg(d.erro || (d.online?.disponivel ? '' : 'Você já tem a versão mais nova.'), d.erro ? 'erro' : 'ok'); desenhar(); }
    catch (e) { msg(e.message, 'erro'); }
    b.disabled = false;
  };
  $('#at-escolher').onclick = () => $('#at-arquivo').click();
  $('#at-arquivo').onchange = async () => {
    const arq = $('#at-arquivo').files[0]; $('#at-arquivo').value = '';
    if (!arq) return;
    msg('Conferindo o pacote…');
    try { d = await chamar('/api/atualizacao/zip', { method: 'PUT', body: arq }); msg(''); desenhar(); }
    catch (e) { msg(e.message, 'erro'); }
  };
  $('#at-baixar').onclick = async () => { try { d = await chamar('/api/atualizacao/baixar', { method: 'POST' }); desenhar(); } catch (e) { msg(e.message, 'erro'); } };
  $('#at-descartar').onclick = async () => { try { d = await chamar('/api/atualizacao/descartar', { method: 'POST' }); desenhar(); } catch (e) { msg(e.message, 'erro'); } };
  $('#at-aplicar').onclick = async () => {
    if (!confirm('Atualizar agora?\n\nO VolktraEditor vai fechar, instalar a versão nova e abrir de novo sozinho. Seus vídeos e projetos não são mexidos.')) return;
    try { await chamar('/api/atualizacao/aplicar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmado: true }) }); }
    catch (e) { msg(e.message, 'erro'); return; }
    mostra('#at-cobertura', true);
    // o programa abre uma janela nova quando terminar: esta tenta fechar; se não fechar, recarrega quando o programa voltar
    setTimeout(() => { try { window.close(); } catch {} }, 2500);
    const antes = d?.instalada;
    const esperar = async () => {
      try { const n = await (await fetch('/api/atualizacao', { cache: 'no-store' })).json(); if (n.instalada !== antes || !n.preparada) return location.reload(); } catch {}
      setTimeout(esperar, 2000);
    };
    setTimeout(esperar, 4000);
  };
  $('#at-mesclar').onclick = async () => {
    try { d = await chamar('/api/atualizacao/mesclar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ modelo: typeof MODELO !== 'undefined' ? MODELO : '' }) }); desenhar(); }
    catch (e) { alert(e.message); }
  };
  $('#at-mesclar-parar').onclick = async () => { try { d = await chamar('/api/atualizacao/mesclar/cancelar', { method: 'POST' }); desenhar(); } catch {} };

  // ao abrir o programa: só o ponto no menu (sem perguntar nada à internet daqui; o servidor confere 1x por dia)
  setTimeout(() => fetch('/api/atualizacao').then((r) => r.json()).then((x) => { d = x; marcarMenu(x.preparada || x.online?.disponivel); }).catch(() => {}), 20_000);

  return { abrir: carregar, parar: () => clearTimeout(timer) };
})();

/* ================= CORTES EM PÉ DE VÍDEO ANIMADO (interface\animado-rotas.mjs, motor\cortes-animado.mjs) ================= */
// Escolhe um vídeo animado deitado já pronto → projeto de cortes (pedido tipo "cortes" + "animado") → tela "Pedido salvo" com
// "Editar agora": o Claude escolhe os trechos e o motor desenha cada um de novo em pé.
const CA = (() => {
  const form = $('#ca-form');
  let lista = [], escolhido = null, previaUrl = null;
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const faltando = () => (escolhido ? null : 'Escolha o vídeo animado (passo 1).');
  const botao = () => prepararBotao(form, faltando)();
  function desenhar() {
    const g = $('#ca-grade');
    if (!lista.length) { g.innerHTML = '<p class="dica">Nenhum vídeo animado deitado pronto ainda. Faça um em "Vídeo animado" com a proporção horizontal (YouTube) e volte aqui.</p>'; return; }
    g.innerHTML = lista.map((v) => `<button class="ca-video${escolhido === v.id ? ' sel' : ''}" data-id="${esc(v.id)}">
      ${v.capa ? `<img src="${esc(v.capa)}?v=${Math.round(v.mudado)}" alt="" loading="lazy">` : `<video src="${esc(v.video)}#t=${Math.min(20, Math.floor(v.duracao / 3))}" muted preload="metadata"></video>`}
      <b>${esc(v.titulo)}</b><small>${mmss(v.duracao)} · video-${esc(v.id)}</small></button>`).join('');
    $$('.ca-video', g).forEach((b) => b.onclick = () => escolher(b.dataset.id));
  }
  function escolher(id) {
    escolhido = id; desenhar(); botao();
    const v = lista.find((x) => x.id === id), t = $('#ca-t');
    t.max = Math.max(1, Math.floor(v.duracao - 1)); if (+t.value > +t.max) t.value = Math.min(10, t.max); t.dispatchEvent(new Event('input'));
  }
  // tipo: cortes separados (um Short por momento) ou MELHORES MOMENTOS (vários trechos juntos num Short só)
  const modo = () => valorUnico($('#ca-modo'));
  function mostrarModo() {
    const mm = modo() === 'melhores';
    $('#ca-melhores').classList.toggle('escondido', !mm); $('#ca-separados').classList.toggle('escondido', mm);
    $('#ca-modo-dica').textContent = mm ? 'O Claude pega os trechos mais fortes do vídeo inteiro e junta num Short só, com um whoosh em cada emenda.' : 'Cada momento bom do vídeo vira um Short.';
  }
  $('#ca-modo').addEventListener('click', () => setTimeout(mostrarModo));
  $('#ca-zoom').oninput = () => { $('#ca-zoom-txt').textContent = String(+$('#ca-zoom').value).replace('.', ',') + '×'; };
  $('#ca-t').oninput = () => { $('#ca-t-txt').textContent = mmss(+$('#ca-t').value); };
  $('#ca-ver').onclick = async () => {
    if (!escolhido) return void ($('#ca-previa-msg').textContent = 'Escolha o vídeo primeiro.');
    const b = $('#ca-ver'), msg = $('#ca-previa-msg'); b.disabled = true; msg.textContent = 'Desenhando o quadro em pé…';
    try {
      const r = await fetch(`/api/animados/${escolhido}/previa-vertical?t=${$('#ca-t').value}&zoom=${$('#ca-zoom').value}`);
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erro || 'Não consegui desenhar.');
      if (previaUrl) URL.revokeObjectURL(previaUrl);
      previaUrl = URL.createObjectURL(await r.blob());
      const img = $('#ca-previa-img'); img.src = previaUrl; img.classList.remove('escondido');
      msg.textContent = 'Os textos e a legenda do corte entram por cima depois.';
    } catch (e) { msg.textContent = e.message; } finally { b.disabled = false; }
  };
  $('.enviar', form).onclick = async () => {
    const f = faltando(); if (f) return void ($('.erro-msg', form).textContent = f);
    const btn = $('.enviar', form), rot = $('.enviar span', form), erro = $('.erro-msg', form);
    btn.disabled = true; rot.textContent = 'Criando…'; erro.textContent = '';
    try {
      const r = await fetch('/api/animados/cortes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        origem: escolhido, modo: modo(),
        quantidade: modo() === 'melhores' ? valorUnico($('#ca-mm-quantidade')) : valorUnico($('#ca-quantidade')),
        duracaoCorte: modo() === 'melhores' ? valorUnico($('#ca-mm-duracao')) : valorUnico($('#ca-duracao')), revisar: $('#ca-revisar').checked,
        zoomVertical: +$('#ca-zoom').value, roteiro: $('#ca-roteiro').value.trim(), chamadaFinal: $('#ca-chamada').value.trim() }) });
      const d = await r.json(); if (!r.ok) throw new Error(d.erro || 'Não consegui criar.');
      $('#ok-pasta').textContent = d.pasta;
      $('#ok-editar').onclick = () => editarAgora(d.id, d.titulo);
      avisoClaude($('#ok-sem-claude'));
      $('#ok-abrir').onclick = () => fetch(`/api/projetos/${d.id}/abrir`, { method: 'POST' });
      $('#ok-novo').onclick = () => { limpar(); irPara('cortesanim'); };
      irPara('sucesso'); atualizarContador();
    } catch (e) { erro.textContent = e.message; } finally { btn.disabled = false; rot.textContent = 'Enviar para cortar'; }
  };
  function limpar() {
    escolhido = null; $('#ca-roteiro').value = ''; $('#ca-chamada').value = ''; $('#ca-previa-img').classList.add('escondido');
    escolherUnico($('#ca-quantidade'), 'auto'); escolherUnico($('#ca-duracao'), 'auto'); $('#ca-revisar').checked = true;
    escolherUnico($('#ca-modo'), 'separados'); escolherUnico($('#ca-mm-duracao'), '60'); escolherUnico($('#ca-mm-quantidade'), '1'); mostrarModo();
    $('#ca-zoom').value = 2.2; $('#ca-zoom').oninput(); desenhar(); botao();
  }
  return {
    async abrir() {
      try { lista = await (await fetch('/api/animados/horizontais')).json(); } catch { lista = []; }
      if (escolhido && !lista.some((v) => v.id === escolhido)) escolhido = null;
      desenhar(); botao();
    },
    limpar,
  };
})();
