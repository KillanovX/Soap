// VolktraEditor — EDITOR DE CENAS do vídeo animado (interface\editor-cenas.mjs no servidor)
// Linha do tempo das CENAS: mudar textos, duração, transição e ordem; apagar, dividir, duplicar, cena nova.
// "Ver a cena" desenha um quadro com as mudanças; "Prévia de 10 s" desenha um trecho curto. "Aplicar e gerar" grava no edicao.json
// e o motor só desenha de novo os pedaços de 5 s que mudaram (faixa "Refazer" mostra quais, e o rodapé o tempo previsto).
const CE = (() => {
  const $c = (s) => document.querySelector('#m-cenas ' + s);
  const TEXTOS = ['txt', 'titulo', 'sub', 'selo', 'antes', 'pergunta', 'rotulo', 'nota', 'acima', 'nome', 'barra', 'prompt', 'depois', 'vs', 'ou', 'etiqueta', 'preco', 'botao', 'botaoFeito', 'loja', 'placa', 'rotuloFeito', 'rotuloImagem', 'prefixo', 'sufixo'];
  const LISTAS = ['itens', 'opcoes', 'falas', 'paradas', 'resposta', 'colunas'];
  const NUMEROS = ['valor', 'de', 'certa', 'destaque', 'casas', 'tamanho'];
  const NOMES = { txt: 'Texto', titulo: 'Título', sub: 'Linha de baixo', selo: 'Selo', antes: 'Texto antes', pergunta: 'Pergunta', rotulo: 'Rótulo', nota: 'Nota', acima: 'Linha de cima', nome: 'Nome',
    barra: 'Barra', prompt: 'Prompt', depois: 'Depois', vs: 'Entre os dois', ou: 'Selo do meio', etiqueta: 'Etiqueta', preco: 'Preço', botao: 'Botão', botaoFeito: 'Botão (depois)', loja: 'Loja', placa: 'Placa',
    rotuloFeito: 'Rótulo (depois)', rotuloImagem: 'Rótulo da imagem', prefixo: 'Antes do número', sufixo: 'Depois do número', itens: 'Itens', opcoes: 'Opções', falas: 'Falas', paradas: 'Paradas',
    resposta: 'Resposta', colunas: 'Colunas', valor: 'Valor', de: 'Começa em', certa: 'Opção certa (0 = a 1ª)', destaque: 'Destaque (nº)', casas: 'Casas decimais', tamanho: 'Tamanho' };
  // cenas novas (modelos simples, valem em qualquer estilo)
  const MODELOS = {
    texto: { tipo: 'texto', txt: 'NOVO *TEXTO*' }, titulo: { tipo: 'titulo', txt: 'NOVO|*TÍTULO*' },
    lista: { tipo: 'lista', titulo: 'TÍTULO DA LISTA', itens: ['Primeiro item', 'Segundo item', 'Terceiro item'] },
    numero: { tipo: 'numero', valor: 100, sufixo: '%', txt: 'o que esse *número* quer dizer' },
    alerta: { tipo: 'alerta', titulo: 'ATENÇÃO', txt: 'Algo *importante* aqui' }, pergunta: { tipo: 'pergunta', txt: 'QUAL VOCÊ ESCOLHE?', opcoes: ['Opção 1', 'Opção 2'] },
    final: { tipo: 'final', txt: 'SEGUE PRA|MAIS DICAS!', sub: 'e manda pra quem precisa ver' },
  };
  const CORES_TIPO = ['#22F23C', '#00D1FF', '#FFC400', '#FF5C8A', '#A78BFA', '#FF8A3D', '#3AD6C5'];
  let id = null, E = null, S = null, hist = [], ligado = false, raf = null, pps = 20, arrasto = null, timerJob = null, timerEst = null, est = null, tempoPorId = {}, seq = 0, estPedida = 0;
  let picosAudio = { musica: [], narracao: [] }, snapVisualInicial = '', audioCtx = null, audioBufs = {}, audioFontes = [];
  const v = () => $c('#ce-video');
  const fmt = (t) => { t = Math.max(0, t || 0); return `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`; };
  const copia = (x) => JSON.parse(JSON.stringify(x));
  const novoId = () => 'c' + (++seq);
  const narrado = () => !!E?.narracao;
  const snapVisual = () => JSON.stringify({ cenas: (S?.cenas || []).map(({ _id, ...r }) => r), carimbos: S?.carimbos || [] });
  const soAudioMudou = () => sujo() && snapVisual() === snapVisualInicial;
  // servidor aberto antes de uma atualização não conhece as rotas novas e responde texto ('não encontrado'): avisa em vez de 'Unexpected token'
  async function lerJson(r) { const t = await r.text(); try { return JSON.parse(t); } catch { throw new Error(r.status === 404 ? 'O programa aberto é de antes desta atualização. Feche o VolktraEditor (todas as janelas), espere uns segundos e abra de novo.' : (t.trim().slice(0, 200) || 'resposta inválida do programa')); } }

  // ---------- tempos: os do motor (estimativa) por cena; enquanto não chegam, uma conta aproximada ----------
  function tempos() {
    let cursor = 0;
    return S.cenas.map((c, i) => {
      const velho = tempoPorId[c._id];
      const ini = c.t ?? cursor;
      const prox = S.cenas[i + 1]?.t;
      const dur = c.dur ?? (prox != null ? prox - ini : velho ? velho[1] - velho[0] : 3);
      cursor = ini + dur;
      return { ini, fim: ini + Math.max(0.3, dur) };
    });
  }
  const duracaoTotal = () => Math.max(est?.duracao || 0, ...tempos().map((x) => x.fim), v()?.duration || 0, 1);
  function textoDaCena(c) {
    for (const k of ['txt', 'titulo', 'pergunta', 'antes', 'rotulo']) if (typeof c[k] === 'string' && c[k].trim()) return c[k];
    if (Array.isArray(c.itens) && c.itens.length) { const x = c.itens[0]; return typeof x === 'string' ? x : x?.titulo || x?.txt || ''; }
    if (c.arquivo) return c.arquivo.split('/').pop();
    return '';
  }
  const limpo = (s) => String(s || '').replace(/[|*{}~]/g, ' ').replace(/\s+/g, ' ').trim();

  // ---------- desfazer ----------
  function guardar() { hist.push(JSON.stringify({ cenas: S.cenas, carimbos: S.carimbos, sons: S.sons, audioEditor: S.audioEditor })); if (hist.length > 100) hist.shift(); }
  function desfazer() { const h = hist.pop(); if (!h) return; Object.assign(S, JSON.parse(h)); if (S.sel != null && S.sel >= S.cenas.length) S.sel = null; S.selAudio = null; mudou(true); }
  const sujo = () => hist.length > 0;

  // ---------- prévia multitrack (Web Audio API) ----------
  function pararMixVivo() {
    audioFontes.forEach((n) => { try { n.stop(); } catch {} });
    audioFontes = [];
  }
  function fecharMixVivo() {
    pararMixVivo();
    if (audioCtx) { try { audioCtx.close(); } catch {} audioCtx = null; }
    audioBufs = {};
    if (v()) v().muted = false;
  }
  async function garantirBuffersAudio() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') await audioCtx.resume();
    for (const faixa of ['narracao', 'musica', 'efeitos']) {
      if (audioBufs[faixa] !== undefined || !E?.stems?.[faixa]) continue;
      try {
        const r = await fetch(`/api/projetos/${id}/cenas/stems/${faixa}`);
        if (!r.ok) { audioBufs[faixa] = null; continue; }
        audioBufs[faixa] = await audioCtx.decodeAudioData(await r.arrayBuffer());
      } catch { audioBufs[faixa] = null; }
    }
  }
  async function tocarMixVivo(tAtual) {
    pararMixVivo();
    if (!$c('#ce-mix-vivo')?.checked || !S?.audioEditor) { v().muted = false; return; }
    v().muted = true;
    await garantirBuffersAudio();
    if (v().paused) return;
    const now = audioCtx.currentTime;
    const agendarClips = (faixa) => {
      const cfg = S.audioEditor[faixa], buf = audioBufs[faixa];
      if (!cfg || cfg.mudo || !buf || (cfg.volume ?? 1) <= 0) return;
      for (const cl of cfg.clips || []) {
        const durClip = Math.max(0, (cl.origemAte ?? buf.duration) - (cl.origemDe ?? 0));
        const fimClip = (cl.inicio || 0) + durClip;
        if (fimClip <= tAtual || durClip < 0.03) continue;
        const atraso = Math.max(0, (cl.inicio || 0) - tAtual);
        const offset = (cl.origemDe || 0) + Math.max(0, tAtual - (cl.inicio || 0));
        const tocarDur = Math.max(0.02, fimClip - Math.max(tAtual, cl.inicio || 0));
        const src = audioCtx.createBufferSource();
        const g = audioCtx.createGain();
        src.buffer = buf;
        g.gain.value = Math.max(0, Math.min(2, (cl.volume ?? 1) * (cfg.volume ?? 1)));
        src.connect(g).connect(audioCtx.destination);
        src.start(now + atraso, Math.min(buf.duration - 0.01, offset), tocarDur);
        audioFontes.push(src);
      }
    };
    agendarClips('narracao');
    agendarClips('musica');
    if (audioBufs.efeitos && !S.audioEditor.efeitos?.mudo && (S.audioEditor.efeitos?.volume ?? 0.55) > 0) {
      const src = audioCtx.createBufferSource();
      const g = audioCtx.createGain();
      src.buffer = audioBufs.efeitos;
      g.gain.value = Math.max(0, Math.min(2, S.audioEditor.efeitos?.volume ?? 0.55));
      src.connect(g).connect(audioCtx.destination);
      if (tAtual < audioBufs.efeitos.duration) {
        src.start(now, tAtual);
        audioFontes.push(src);
      }
    }
  }

  // ---------- ações de edição de áudio (dividir, apagar, adicionar efeito) ----------
  function dividirClipNoPlayhead() {
    if (!S?.selAudio || S.selAudio.tipo !== 'clip') return alert('Selecione um clip de Narração ou Música na timeline para dividir.');
    const { faixa, idx } = S.selAudio;
    const clips = S.audioEditor?.[faixa]?.clips || [];
    const cl = clips[idx]; if (!cl) return;
    const t = +(v().currentTime || 0).toFixed(2);
    const dur = cl.origemAte - cl.origemDe;
    if (t <= cl.inicio + 0.15 || t >= cl.inicio + dur - 0.15) {
      return alert('Posicione a agulha (playhead) no meio do clip selecionado para dividir.');
    }
    guardar();
    const corteRel = +(t - cl.inicio).toFixed(3);
    const ptOrigem = +(cl.origemDe + corteRel).toFixed(3);
    const novoClip = {
      id: `${faixa[0]}${Date.now().toString(36).slice(-4)}`,
      inicio: +t.toFixed(3),
      origemDe: ptOrigem,
      origemAte: cl.origemAte,
      volume: cl.volume ?? 1,
      fadeIn: 0.02,
      fadeOut: cl.fadeOut ?? 0.05,
    };
    cl.origemAte = ptOrigem;
    cl.fadeOut = 0.02;
    clips.splice(idx + 1, 0, novoClip);
    S.selAudio = { tipo: 'clip', faixa, idx: idx + 1 };
    mudou(true);
  }
  function adicionarEfeitoNoPlayhead() {
    const t = +(v().currentTime || 0).toFixed(2);
    const somPadrao = (E.efeitosDisponiveis || []).includes('pop') ? 'pop' : (E.efeitosDisponiveis?.[0] || 'ding');
    guardar();
    S.sons.push({ t, som: somPadrao, vol: 0.45 });
    S.sel = null;
    S.selAudio = { tipo: 'sfx', idx: S.sons.length - 1 };
    mudou(true);
  }
  function apagarAudioSelecionado() {
    if (!S?.selAudio) return false;
    if (S.selAudio.tipo === 'clip') {
      const { faixa, idx } = S.selAudio;
      const clips = S.audioEditor?.[faixa]?.clips || [];
      if (!clips[idx]) return false;
      guardar();
      clips.splice(idx, 1);
      S.selAudio = null;
      mudou(true);
      return true;
    }
    if (S.selAudio.tipo === 'sfx') {
      const idx = S.selAudio.idx;
      if (!S.sons[idx]) return false;
      guardar();
      S.sons.splice(idx, 1);
      S.selAudio = null;
      mudou(true);
      return true;
    }
    return false;
  }

  // ---------- edição (as contas de tempo valem para o vídeo com ou sem narração) ----------
  function desloca(aPartir, delta, apagarDe = null) { // textos que pulam e sons avulsos depois de um ponto andam junto
    const anda = (t) => (t >= aPartir - 0.001 ? +(t + delta).toFixed(3) : t);
    const fora = (t) => apagarDe && t >= apagarDe[0] && t < apagarDe[1];
    S.carimbos = S.carimbos.filter((k) => !fora(k.t)).map((k) => ({ ...k, t: anda(k.t), ...(k.ate != null ? { ate: anda(k.ate) } : {}) }));
    S.sons = S.sons.filter((s) => !fora(s.t)).map((s) => ({ ...s, t: anda(s.t) }));
  }
  function empurrar(depoisDe, delta) { for (let j = depoisDe + 1; j < S.cenas.length; j++) if (S.cenas[j].t != null) S.cenas[j].t = +(S.cenas[j].t + delta).toFixed(3); }
  /** muda a duração da cena i. Com narração as cenas seguem a fala: muda só a borda entre ela e a próxima (o total não muda). */
  function mudarDuracao(i, nova) {
    const T = tempos(), c = S.cenas[i], a = T[i];
    nova = Math.max(0.6, +(+nova).toFixed(2));
    if (narrado() && S.cenas[i + 1]) {
      const b = T[i + 1], fim = Math.max(a.ini + 0.6, Math.min(b.fim - 0.6, a.ini + nova));
      c.dur = +(fim - a.ini).toFixed(3); S.cenas[i + 1].t = +fim.toFixed(3); S.cenas[i + 1].dur = +(b.fim - fim).toFixed(3);
      return;
    }
    const delta = nova - (a.fim - a.ini);
    c.dur = nova; empurrar(i, delta); desloca(a.fim, delta);
  }
  function apagar(i) {
    if (S.cenas.length <= 1) return alert('O vídeo precisa de pelo menos uma cena.');
    guardar();
    const T = tempos(), a = T[i];
    if (narrado()) { // a vizinha ocupa o tempo dela (a fala continua no lugar)
      if (i > 0) { const p = S.cenas[i - 1]; p.dur = +(a.fim - T[i - 1].ini).toFixed(3); }
      else { const n = S.cenas[1]; n.t = +a.ini.toFixed(3); n.dur = +(T[1].fim - a.ini).toFixed(3); }
      S.cenas.splice(i, 1);
    } else {
      const d = a.fim - a.ini;
      S.cenas.splice(i, 1); empurrar(i - 1, -d); desloca(a.fim, -d, [a.ini, a.fim]);
    }
    S.sel = Math.min(i, S.cenas.length - 1); mudou(true);
  }
  /** duplica a cena (sem narração) ou DIVIDE em duas metades (com narração, para a fala continuar no lugar); modelo = cena nova */
  function inserirDepois(i, modelo = null) {
    const T = tempos(), a = T[i], c = S.cenas[i];
    if (narrado() && a.fim - a.ini < 1.2) return alert('Esta cena é curta demais para dividir (cada parte precisa de pelo menos 0,6 s). Aumente a duração dela antes.');
    guardar();
    const nova = { ...(modelo ? copia(modelo) : copia(c)), _id: novoId() };
    if (narrado()) {
      const meio = +(a.ini + (a.fim - a.ini) / 2).toFixed(3);
      c.dur = +(meio - a.ini).toFixed(3); nova.t = meio; nova.dur = +(a.fim - meio).toFixed(3);
      delete nova.ts;
    } else {
      delete nova.t; const d = modelo ? 3 : a.fim - a.ini; nova.dur = +d.toFixed(2);
      empurrar(i, d); desloca(a.fim, d);
    }
    S.cenas.splice(i + 1, 0, nova); S.sel = i + 1; mudou(true);
  }
  const podeMover = () => !narrado() && !S.cenas.some((c) => c.t != null);
  function mover(i, dir) {
    const j = i + dir; if (j < 0 || j >= S.cenas.length || !podeMover()) return;
    guardar(); [S.cenas[i], S.cenas[j]] = [S.cenas[j], S.cenas[i]]; S.sel = j; mudou(true);
  }

  // ---------- desenho ----------
  function linhaDoTempo() {
    const dur = duracaoTotal(), T = tempos();
    const larg = Math.max(dur * pps, $c('#ce-rolagem').clientWidth - 2);
    $c('#ce-faixas').style.width = larg + 'px';
    const passo = pps >= 80 ? 1 : pps >= 30 ? 2 : pps >= 12 ? 5 : pps >= 6 ? 10 : 30;
    let r = ''; for (let s = 0; s <= dur; s += passo) r += `<span style="left:${s * pps}px">${fmt(s).replace(/\.\d$/, '')}</span>`;
    $c('#ce-regua').innerHTML = r;
    const tipos = [...new Set(S.cenas.map((c) => c.tipo))];
    const mudadas = new Set(est?.cenasNosPedacos || []);
    $c('#ce-f-cenas').innerHTML = S.cenas.map((c, i) => {
      const { ini, fim } = T[i], w = Math.max(6, (fim - ini) * pps - 2), cor = CORES_TIPO[tipos.indexOf(c.tipo) % CORES_TIPO.length];
      return `<div class="ce-cena ${S.sel === i ? 'sel' : ''} ${mudadas.has(i) && sujo() ? 'mudou' : ''}" data-i="${i}" style="left:${ini * pps}px;width:${w}px;--c:${cor}" title="${esc(`${i + 1}. ${c.tipo} · ${fmt(ini)}–${fmt(fim)}\n${limpo(textoDaCena(c))}`)}">
        <span><b>${i + 1}</b> ${w > 70 ? esc(c.tipo) + ' · ' : ''}${w > 40 ? esc(limpo(textoDaCena(c))) : ''}</span><i class="ce-borda" data-borda="${i}"></i></div>`;
    }).join('');
    $c('#ce-f-fala').innerHTML = (E.palavras || []).map((p) => `<div class="ed-pal" style="left:${p.t0 * pps}px;width:${Math.max(3, (p.t1 - p.t0) * pps - 1)}px" title="${esc(p.w)}">${pps >= 35 ? esc(p.w) : ''}</div>`).join('');
    $c('#ce-f-fala').style.display = E.palavras?.length ? '' : 'none';
    const seg = est?.segPedaco || 5;
    $c('#ce-f-pedacos').innerHTML = sujo() && !soAudioMudou() && est ? (est.quais || []).map((k) => `<div class="ce-pedaco" style="left:${k * seg * pps}px;width:${Math.max(3, seg * pps - 1)}px"></div>`).join('') : '';

    // ---------- 3 faixas de áudio separadas: Narração, Efeitos (individuais) e Música ----------
    const renderOnda = (faixa, origemDe, origemAte) => {
      const picos = picosAudio[faixa] || [];
      const durStem = faixa === 'musica' ? (E.stems?.durMusica || dur) : (E.stems?.durNarracao || dur);
      if (!picos.length || durStem <= 0) return '';
      const i0 = Math.max(0, Math.floor((origemDe / durStem) * picos.length));
      const i1 = Math.min(picos.length, Math.max(i0 + 1, Math.ceil((origemAte / durStem) * picos.length)));
      const slice = picos.slice(i0, i1);
      const step = Math.max(1, Math.floor(slice.length / 80));
      let bars = '';
      for (let k = 0; k < slice.length; k += step) {
        const h = Math.max(8, Math.min(100, slice[k]));
        bars += `<i style="height:${h}%"></i>`;
      }
      return `<div class="ce-clip-onda">${bars}</div>`;
    };
    const renderFaixaClips = (faixa, elId, rotulo) => {
      const el = $c(elId);
      if (!el || !S.audioEditor?.[faixa]) return;
      const cfg = S.audioEditor[faixa];
      el.classList.toggle('muda', !!cfg.mudo);
      el.style.display = E.stems?.[faixa] || cfg.clips?.length ? '' : 'none';
      el.innerHTML = (cfg.clips || []).map((cl, idx) => {
        const durC = Math.max(0.05, (cl.origemAte ?? dur) - (cl.origemDe ?? 0));
        const w = Math.max(14, durC * pps);
        const sel = S.selAudio?.tipo === 'clip' && S.selAudio.faixa === faixa && S.selAudio.idx === idx;
        return `<div class="ce-clip ${sel ? 'sel' : ''}" data-clip-faixa="${faixa}" data-clip-idx="${idx}" style="left:${(cl.inicio || 0) * pps}px;width:${w}px" title="${esc(`${rotulo} · ${fmt(cl.inicio)}–${fmt((cl.inicio || 0) + durC)}`)}">
          <i class="ce-borda-esq" data-clip-esq="${faixa}:${idx}"></i>
          ${renderOnda(faixa, cl.origemDe || 0, cl.origemAte || dur)}
          <span class="ce-clip-rot">${esc(rotulo)} ${durC.toFixed(1)}s</span>
          <i class="ce-borda-dir" data-clip-dir="${faixa}:${idx}"></i>
        </div>`;
      }).join('');
    };
    renderFaixaClips('narracao', '#ce-f-narr', 'Narração');
    renderFaixaClips('musica', '#ce-f-mus', 'Música');

    const elSfx = $c('#ce-f-sfx');
    if (elSfx) {
      elSfx.classList.toggle('muda', !!S.audioEditor?.efeitos?.mudo);
      elSfx.innerHTML = (S.sons || []).map((s, idx) => {
        const sel = S.selAudio?.tipo === 'sfx' && S.selAudio.idx === idx;
        return `<div class="ce-sfx ${sel ? 'sel' : ''}" data-sfx="${idx}" style="left:${Math.max(0, Number(s.t) || 0) * pps}px" title="${esc(`${s.som} em ${fmt(s.t)} (vol ${s.vol ?? 0.45})`)}">${esc(s.som)}</div>`;
      }).join('');
    }
  }
  function desenharCabeca() {
    const t = v().currentTime || 0;
    $c('#ce-tempo').textContent = `${fmt(t)} / ${fmt(v().duration || duracaoTotal())}`;
    $c('#ce-cabeca').style.left = t * pps + 'px';
    raf = requestAnimationFrame(desenharCabeca);
  }
  function campoTexto(chave, valor, rot) {
    const longo = String(valor).length > 40 || String(valor).includes('|');
    return `<label class="rotulo">${esc(rot || NOMES[chave] || chave)}</label>${longo
      ? `<textarea class="campo" rows="2" data-k="${chave}">${esc(valor)}</textarea>`
      : `<input class="campo" data-k="${chave}" value="${esc(valor)}">`}`;
  }
  function painelMixerGeral() {
    const ae = S.audioEditor || {};
    const m = ae.musica || { volume: 0.3, mudo: false, ducking: true };
    const n = ae.narracao || { volume: 1.0, mudo: false };
    const e = ae.efeitos || { volume: 0.55, mudo: false };
    return `<div class="ce-mixer-mini">
      <b>Mixer das 3 faixas de áudio</b>
      <div class="ce-mixer-linha"><span>Narração</span><input type="range" min="0" max="1.6" step="0.05" value="${n.volume}" data-mix-vol="narracao"><label><input type="checkbox" data-mix-mudo="narracao" ${n.mudo ? 'checked' : ''}> Mudo</label></div>
      <div class="ce-mixer-linha"><span>Efeitos (${S.sons.length})</span><input type="range" min="0" max="1.6" step="0.05" value="${e.volume}" data-mix-vol="efeitos"><label><input type="checkbox" data-mix-mudo="efeitos" ${e.mudo ? 'checked' : ''}> Mudo</label></div>
      <div class="ce-mixer-linha"><span>Música</span><input type="range" min="0" max="1.2" step="0.05" value="${m.volume}" data-mix-vol="musica"><label><input type="checkbox" data-mix-mudo="musica" ${m.mudo ? 'checked' : ''}> Mudo</label></div>
      <label class="ce-mixer-linha" style="justify-content:flex-start"><input type="checkbox" id="ce-mix-ducking" ${m.ducking ? 'checked' : ''}><span>Ducking automático na música (sidechain)</span></label>
    </div>`;
  }
  function ligarMixerGeral(p) {
    p.querySelectorAll('[data-mix-vol]').forEach((el) => (el.onchange = () => { guardar(); S.audioEditor[el.dataset.mixVol].volume = +el.value; mudou(false); }));
    p.querySelectorAll('[data-mix-mudo]').forEach((el) => (el.onchange = () => { guardar(); S.audioEditor[el.dataset.mixMudo].mudo = el.checked; mudou(false); }));
    const dk = p.querySelector('#ce-mix-ducking');
    if (dk) dk.onchange = () => { guardar(); S.audioEditor.musica.ducking = dk.checked; mudou(false); };
  }
  function painel() {
    const p = $c('#ce-painel'), i = S.sel;
    if (S.selAudio?.tipo === 'clip') {
      const { faixa, idx } = S.selAudio;
      const cl = S.audioEditor?.[faixa]?.clips?.[idx];
      if (cl) {
        const nome = faixa === 'musica' ? 'Música' : 'Narração';
        const durC = +(cl.origemAte - cl.origemDe).toFixed(2);
        p.innerHTML = `<h3>Clip de ${nome} #${idx + 1}</h3>
          <p class="dica" style="margin:0 0 8px">Arraste o clip para mover · puxe as pontas para cortar · tecla <kbd>S</kbd> divide na agulha</p>
          <div class="linha-2">
            <div><label class="rotulo">Início na timeline (s)</label><input class="campo" type="number" step="0.1" min="0" id="ca-ini" value="${(+cl.inicio || 0).toFixed(2)}"></div>
            <div><label class="rotulo">Duração (s)</label><input class="campo" type="number" step="0.1" min="0.1" id="ca-dur" value="${durC}"></div>
          </div>
          <div class="linha-2">
            <div><label class="rotulo">Corte início (s)</label><input class="campo" type="number" step="0.1" min="0" id="ca-de" value="${(+cl.origemDe || 0).toFixed(2)}"></div>
            <div><label class="rotulo">Volume do clip</label><input class="campo" type="number" step="0.05" min="0" max="2" id="ca-vol" value="${(+cl.volume ?? 1).toFixed(2)}"></div>
          </div>
          <div class="linha-2">
            <div><label class="rotulo">Fade-in (s)</label><input class="campo" type="number" step="0.05" min="0" max="5" id="ca-fi" value="${(+cl.fadeIn || 0).toFixed(2)}"></div>
            <div><label class="rotulo">Fade-out (s)</label><input class="campo" type="number" step="0.05" min="0" max="5" id="ca-fo" value="${(+cl.fadeOut || 0).toFixed(2)}"></div>
          </div>
          <div class="ed-botoes">
            <button class="botao fantasma" id="ca-dividir">Dividir na agulha (S)</button>
            <button class="botao fantasma ed-apagar" id="ca-apagar" style="margin-top:0">${ic('trash-2')} Apagar clip</button>
          </div>
          ${painelMixerGeral()}`;
        $c('#ca-ini').onchange = (e) => { guardar(); cl.inicio = Math.max(0, +e.target.value || 0); mudou(true); };
        $c('#ca-dur').onchange = (e) => { guardar(); cl.origemAte = +(cl.origemDe + Math.max(0.1, +e.target.value || 0.1)).toFixed(3); mudou(true); };
        $c('#ca-de').onchange = (e) => { guardar(); const v0 = Math.max(0, +e.target.value || 0); cl.origemDe = Math.min(cl.origemAte - 0.1, v0); mudou(true); };
        $c('#ca-vol').onchange = (e) => { guardar(); cl.volume = Math.max(0, Math.min(2, +e.target.value || 0)); mudou(false); };
        $c('#ca-fi').onchange = (e) => { guardar(); cl.fadeIn = Math.max(0, +e.target.value || 0); mudou(false); };
        $c('#ca-fo').onchange = (e) => { guardar(); cl.fadeOut = Math.max(0, +e.target.value || 0); mudou(false); };
        $c('#ca-dividir').onclick = dividirClipNoPlayhead;
        $c('#ca-apagar').onclick = apagarAudioSelecionado;
        ligarMixerGeral(p);
        p.querySelectorAll('input').forEach((el) => el.addEventListener('keydown', (ev) => ev.stopPropagation()));
        return;
      }
    }
    if (S.selAudio?.tipo === 'sfx') {
      const idx = S.selAudio.idx, s = S.sons[idx];
      if (s) {
        const opcs = [...new Set([s.som, ...(E.efeitosDisponiveis || [])])];
        p.innerHTML = `<h3>Efeito sonoro · ${esc(s.som)}</h3>
          <p class="dica" style="margin:0 0 8px">Arraste o marcador na faixa Efeitos para mover no tempo.</p>
          <label class="rotulo">Som</label>
          <select class="campo" id="cs-som">${opcs.map((n) => `<option value="${esc(n)}" ${n === s.som ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
          <div class="linha-2">
            <div><label class="rotulo">Tempo (s)</label><input class="campo" type="number" step="0.05" min="0" id="cs-t" value="${(+s.t || 0).toFixed(2)}"></div>
            <div><label class="rotulo">Volume</label><input class="campo" type="number" step="0.05" min="0.05" max="1.5" id="cs-vol" value="${(+s.vol ?? 0.45).toFixed(2)}"></div>
          </div>
          <div class="ed-botoes">
            <button class="botao fantasma" id="cs-dup">Duplicar (+1s)</button>
            <button class="botao fantasma ed-apagar" id="cs-apagar" style="margin-top:0">${ic('trash-2')} Apagar efeito</button>
          </div>
          ${painelMixerGeral()}`;
        $c('#cs-som').onchange = (e) => { guardar(); s.som = e.target.value; mudou(true); };
        $c('#cs-t').onchange = (e) => { guardar(); s.t = Math.max(0, +e.target.value || 0); mudou(true); };
        $c('#cs-vol').onchange = (e) => { guardar(); s.vol = Math.max(0.05, Math.min(1.5, +e.target.value || 0.45)); mudou(false); };
        $c('#cs-dup').onclick = () => { guardar(); S.sons.push({ ...s, t: +((+s.t || 0) + 1).toFixed(2) }); S.selAudio = { tipo: 'sfx', idx: S.sons.length - 1 }; mudou(true); };
        $c('#cs-apagar').onclick = apagarAudioSelecionado;
        ligarMixerGeral(p);
        p.querySelectorAll('input, select').forEach((el) => el.addEventListener('keydown', (ev) => ev.stopPropagation()));
        return;
      }
    }
    if (i == null || !S.cenas[i]) {
      p.innerHTML = `<h3>Cenas e Áudio</h3><p class="dica" style="margin:0">${S.cenas.length} cenas · ${S.sons.length} efeitos · ${fmt(duracaoTotal())}${narrado() ? ' · com narração' : ''}</p>
        ${painelMixerGeral()}
        <div class="ed-ajuda"><b>Como usar</b>
          <span>Clique numa cena ou em qualquer clip das faixas <b>Narração</b>, <b>Efeitos</b> e <b>Música</b> para editar</span>
          <span>Arraste clips para mover · puxe as pontas para cortar · <kbd>S</kbd> divide o áudio na agulha</span>
          <span>Se alterar apenas o áudio, o <b>Aplicar</b> faz remixagem rápida (~4 s) sem redesenhar o vídeo</span>
          <span><kbd>espaço</kbd> toca/pausa · <kbd>Delete</kbd> apaga item · <kbd>Ctrl+Z</kbd> desfaz</span></div>`;
      ligarMixerGeral(p);
      return;
    }
    const c = S.cenas[i], T = tempos()[i];
    const campos = [];
    for (const k of TEXTOS) if (typeof c[k] === 'string') campos.push(campoTexto(k, c[k]));
    for (const k of NUMEROS) if (typeof c[k] === 'number') campos.push(`<label class="rotulo">${esc(NOMES[k] || k)}</label><input class="campo" type="number" step="any" data-n="${k}" value="${c[k]}">`);
    for (const k of LISTAS) {
      const l = c[k]; if (!Array.isArray(l) || !l.length) continue;
      if (l.every((x) => typeof x === 'string')) campos.push(`<label class="rotulo">${esc(NOMES[k] || k)} <small>(um por linha)</small></label><textarea class="campo" rows="${Math.min(8, l.length + 1)}" data-l="${k}">${esc(l.join('\n'))}</textarea>`);
      else if (l.every((x) => x && typeof x === 'object')) l.forEach((it, j) => {
        const sub = ['titulo', 'txt', 'sub', 'rotulo'].filter((s) => typeof it[s] === 'string');
        const num = typeof it.valor === 'number' ? `<input class="campo ce-mini" type="number" step="any" data-it="${k}.${j}.valor" value="${it.valor}" title="valor">` : '';
        if (sub.length || num) campos.push(`<div class="ce-item"><small>${esc(NOMES[k] || k)} ${j + 1}</small>${sub.map((s) => `<input class="campo" data-it="${k}.${j}.${s}" value="${esc(it[s])}" placeholder="${s}">`).join('')}${num}</div>`);
      });
    }
    for (const lado of ['a', 'b']) if (c[lado] && typeof c[lado] === 'object' && !Array.isArray(c[lado])) {
      const o = c[lado];
      campos.push(`<div class="ce-item"><small>Lado ${lado.toUpperCase()}</small>${typeof o.titulo === 'string' ? `<input class="campo" data-ab="${lado}.titulo" value="${esc(o.titulo)}">` : ''}${Array.isArray(o.itens) && o.itens.every((x) => typeof x === 'string') ? `<textarea class="campo" rows="3" data-ab="${lado}.itens">${esc(o.itens.join('\n'))}</textarea>` : ''}</div>`);
    }
    if (c.tipo === 'imagem' || c.tipo === 'video') {
      const ext = c.tipo === 'video' ? /\.(mp4|mov|webm|m4v)$/i : /\.(png|jpe?g|webp|gif|svg)$/i;
      const opc = [...new Set([c.arquivo, ...E.materiais.filter((f) => ext.test(f))].filter(Boolean))];
      campos.unshift(`<label class="rotulo">${c.tipo === 'video' ? 'Vídeo' : 'Imagem'}</label><select class="campo" data-arq="1">${opc.map((f) => `<option ${f === c.arquivo ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select>
        ${typeof BM !== 'undefined' ? `<button class="botao fantasma ce-mini-bt" id="ce-buscar-midia">${ic('search')} Buscar no banco de mídia</button>` : ''}`);
    }
    const trs = Object.keys(E.transicoes || {});
    p.innerHTML = `<h3>Cena ${i + 1} · ${esc(c.tipo)}</h3><p class="dica" style="margin:0 0 4px">${fmt(T.ini)} → ${fmt(T.fim)}${narrado() ? ' · segue a narração' : ''}</p>
      ${campos.join('') || '<p class="dica">Esta cena não tem textos simples: use o JSON (Avançado) embaixo.</p>'}
      <p class="dica" style="margin:2px 0 0"><code>*palavra*</code> = cor de destaque · <code>|</code> = quebra de linha</p>
      <div class="linha-2"><div><label class="rotulo">Duração (s)</label><input class="campo" type="number" step="0.1" min="0.6" id="ce-dur" value="${(T.fim - T.ini).toFixed(2)}"></div>
      <div><label class="rotulo">Transição de entrada</label><select class="campo" id="ce-tr"><option value="">(a do vídeo)</option>${trs.map((t) => `<option value="${t}" ${c.transicao === t ? 'selected' : ''}>${esc(E.transicoes[t]?.nome || t)}</option>`).join('')}</select></div></div>
      <div class="ed-botoes">
        <button class="botao fantasma" id="ce-ver">${ic('image')} Ver a cena</button>
        <button class="botao fantasma" id="ce-dup" title="${narrado() ? 'Divide o tempo desta cena em duas (a fala continua no lugar)' : 'Põe uma cópia logo depois'}">${narrado() ? `${ic('scissors')} Dividir em duas` : `${ic('copy')} Duplicar`}</button>
        <button class="botao fantasma" id="ce-cima" ${podeMover() && i > 0 ? '' : 'disabled'} title="${podeMover() ? 'Mover para antes' : 'Com narração (ou tempos fixos) a ordem segue a fala'}">↑</button>
        <button class="botao fantasma" id="ce-baixo" ${podeMover() && i < S.cenas.length - 1 ? '' : 'disabled'} title="${podeMover() ? 'Mover para depois' : 'Com narração (ou tempos fixos) a ordem segue a fala'}">↓</button>
        <button class="botao fantasma ed-apagar" id="ce-apagar" style="margin-top:0">${ic('trash-2')} Apagar</button>
      </div>
      <label class="rotulo">Cena nova depois desta</label>
      <div class="ce-novas">${Object.keys(MODELOS).map((k) => `<button class="botao fantasma" data-novo="${k}">+ ${k}</button>`).join('')}</div>
      <details class="ce-json"><summary>Avançado (JSON da cena)</summary><textarea class="campo" id="ce-json" rows="10" spellcheck="false"></textarea><button class="botao fantasma" id="ce-json-ok">Usar este JSON</button></details>`;
    const { _id, ...semId } = c; $c('#ce-json').value = JSON.stringify(semId, null, 1);
    const muda = (f) => { guardar(); f(); mudou(false); };
    p.querySelectorAll('[data-k]').forEach((el) => (el.onchange = () => muda(() => { c[el.dataset.k] = el.value; })));
    p.querySelectorAll('[data-n]').forEach((el) => (el.onchange = () => muda(() => { if (el.value !== '' && Number.isFinite(+el.value)) c[el.dataset.n] = +el.value; })));
    p.querySelectorAll('[data-l]').forEach((el) => (el.onchange = () => muda(() => { c[el.dataset.l] = el.value.split('\n').map((x) => x.trim()).filter(Boolean); })));
    p.querySelectorAll('[data-it]').forEach((el) => (el.onchange = () => muda(() => { const [k, j, s] = el.dataset.it.split('.'); c[k][+j][s] = s === 'valor' ? +el.value : el.value; })));
    p.querySelectorAll('[data-ab]').forEach((el) => (el.onchange = () => muda(() => { const [l, s] = el.dataset.ab.split('.'); c[l][s] = s === 'itens' ? el.value.split('\n').map((x) => x.trim()).filter(Boolean) : el.value; })));
    p.querySelector('[data-arq]') && (p.querySelector('[data-arq]').onchange = (e) => muda(() => { c.arquivo = e.target.value; }));
    $c('#ce-buscar-midia') && ($c('#ce-buscar-midia').onclick = () => BM.escolher({ projeto: id, tipo: c.tipo === 'video' ? 'video' : 'foto', busca: limpo(textoDaCena(c)).slice(0, 60), aoEscolher: (arq) => { E.materiais.push(arq); muda(() => { c.arquivo = arq; }); painel(); } }));
    $c('#ce-dur').onchange = (e) => { guardar(); mudarDuracao(i, +e.target.value); mudou(false); painel(); };
    $c('#ce-tr').onchange = (e) => muda(() => { if (e.target.value) c.transicao = e.target.value; else delete c.transicao; });
    $c('#ce-ver').onclick = verCena;
    $c('#ce-dup').onclick = () => inserirDepois(i);
    $c('#ce-cima').onclick = () => mover(i, -1); $c('#ce-baixo').onclick = () => mover(i, 1);
    $c('#ce-apagar').onclick = () => apagar(i);
    p.querySelectorAll('[data-novo]').forEach((b) => (b.onclick = () => inserirDepois(i, MODELOS[b.dataset.novo])));
    $c('#ce-json-ok').onclick = () => {
      let o; try { o = JSON.parse($c('#ce-json').value); } catch (e) { return alert('O JSON tem um erro: ' + e.message); }
      if (!o || typeof o !== 'object' || !o.tipo) return alert('A cena precisa ter "tipo".');
      guardar(); S.cenas[i] = { ...o, _id: c._id }; mudou(true);
    };
    p.querySelectorAll('input, textarea').forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Escape' || (e.key === 'Enter' && el.tagName === 'INPUT')) { e.preventDefault(); el.blur(); } e.stopPropagation(); }));
  }
  function rodape() {
    const n = hist.length, j = E.job;
    $c('#ce-aplicar').disabled = !n || !!j?.rodando; $c('#ce-descartar').disabled = !n;
    if (j?.rodando) return;
    $c('#ce-status').textContent = n ? `${n} alteração(ões) não aplicada(s)` : 'Sem alterações';
    const e = $c('#ce-estimativa');
    if (!n) { e.textContent = ''; return; }
    if (soAudioMudou()) {
      e.innerHTML = 'Só áudio alterado · <b>remixagem rápida (~4 s, sem redesenhar o vídeo)</b>';
      return;
    }
    if (!est) { e.textContent = 'calculando…'; return; }
    const min = est.segundos >= 90 ? `~${Math.round(est.segundos / 60)} min` : `~${Math.max(5, Math.round(est.segundos / 5) * 5)} s`;
    e.innerHTML = est.faltam === 0 ? `Nenhum pedaço a desenhar · ${min} para gerar`
      : `Vai desenhar <b>${est.faltam} de ${est.pedacos}</b> pedaços de 5 s · ${min}${est.medido ? '' : ' (estimativa: este PC ainda não foi medido)'}`;
  }
  function mudou(painelTodo = true) { linhaDoTempo(); if (painelTodo) painel(); rodape(); agendarEstimativa(); }

  // ---------- servidor ----------
  const corpo = (extra = {}) => JSON.stringify({ cenas: S.cenas, carimbos: S.carimbos, sons: S.sons, audioEditor: S.audioEditor, ...extra });
  async function postar(rota, extra) {
    const r = await fetch(`/api/projetos/${id}/cenas/${rota}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: corpo(extra) });
    const d = await lerJson(r); if (!r.ok) throw new Error(d.erro || 'falhou'); return d;
  }
  function agendarEstimativa() {
    clearTimeout(timerEst);
    if (soAudioMudou()) { rodape(); return; }
    est = sujo() ? null : est; rodape();
    const meu = ++estPedida; // resposta de um pedido velho (a tela mudou depois) é jogada fora
    timerEst = setTimeout(async () => {
      try {
        const d = await postar('estimar');
        if (meu !== estPedida || !S) return;
        est = d; (d.tempos || []).forEach((t, i) => { if (S.cenas[i]) tempoPorId[S.cenas[i]._id] = t; });
        linhaDoTempo(); rodape(); if (S.sel != null) { const el = $c('#ce-painel .dica'); if (el && d.tempos[S.sel]) el.textContent = `${fmt(d.tempos[S.sel][0])} → ${fmt(d.tempos[S.sel][1])}${narrado() ? ' · segue a narração' : ''}`; }
      } catch (e) { if (meu === estPedida) $c('#ce-estimativa').innerHTML = `<span style="color:var(--vermelho)">${esc(e.message)}</span>`; }
    }, 500);
  }
  function momentoDaCena(i) { const T = tempos()[i]; return +Math.max(T.ini + 0.4, T.fim - 0.55).toFixed(2); }
  async function verCena() {
    const t = S.sel != null ? momentoDaCena(S.sel) : +(v().currentTime || 0).toFixed(2);
    status(`<span class="girando"></span> Desenhando o quadro em ${fmt(t)} com as mudanças…`);
    try {
      const d = await postar('quadro', { t });
      v().pause(); const img = $c('#ce-quadro'); img.src = d.arquivo; img.classList.remove('escondido');
      $c('#ce-aviso-palco').innerHTML = `Quadro com as mudanças · ${fmt(t)} <button class="botao fantasma" id="ce-volta">Voltar ao vídeo</button>`; $c('#ce-aviso-palco').classList.remove('escondido');
      $c('#ce-volta').onclick = voltarAoVideo;
      status(''); rodape();
    } catch (e) { status(`<span style="color:var(--vermelho)">Não deu: ${esc(e.message)}</span>`); }
  }
  function voltarAoVideo() {
    $c('#ce-quadro').classList.add('escondido'); $c('#ce-aviso-palco').classList.add('escondido');
    if (v().dataset.previa) { const t = v().currentTime; delete v().dataset.previa; v().src = E.video || ''; v().currentTime = t; }
  }
  async function previa() {
    const de = S.sel != null ? +tempos()[S.sel].ini.toFixed(2) : +(v().currentTime || 0).toFixed(2);
    try { E.job = await postar('previa', { de }); acompanhar(); } catch (e) { alert(e.message); }
  }
  async function aplicar() {
    const rapido = soAudioMudou();
    const tempo = est ? (est.segundos >= 90 ? `~${Math.round(est.segundos / 60)} min` : `~${est.segundos} s`) : '';
    const msg = rapido
      ? 'Aplicar as mudanças de áudio?\n\nComo só o áudio mudou, a remixagem em 3 pistas (-14 LUFS + ducking) leva poucos segundos sem redesenhar o vídeo.'
      : `Aplicar as mudanças e gerar o vídeo de novo?\n\nRoda no seu computador, sem o Claude.${est ? `\nVai desenhar ${est.faltam} de ${est.pedacos} pedaços de 5 s (o resto é aproveitado) · ${tempo}.` : ''}\nO vídeo pronto atual só é trocado no fim.`;
    if (!confirm(msg)) return;
    fecharMixVivo();
    voltarAoVideo(); v().pause(); v().removeAttribute('src'); delete v().dataset.src; v().load(); // o Windows não deixa trocar um arquivo aberto
    try { E.job = await postar('aplicar'); hist = []; acompanhar(); } catch (e) { alert(e.message); if (E.video) v().src = E.video; }
  }
  function status(html) { $c('#ce-status').innerHTML = html; }
  async function acompanhar() {
    clearTimeout(timerJob);
    let j; try { j = await lerJson(await fetch(`/api/projetos/${id}/cenas/job`)); } catch { timerJob = setTimeout(acompanhar, 2000); return; }
    E.job = j; $c('#ce-cancelar').classList.toggle('escondido', !j.rodando);
    if (j.rodando) { status(`<span class="girando"></span> ${esc(j.etapa)}… <small>(${j.segundos} s)</small>`); $c('#ce-aplicar').disabled = true; $c('#ce-descartar').disabled = true; if (j.tipo === 'aplicar') $c('#ce-estimativa').textContent = ''; timerJob = setTimeout(acompanhar, 1200); return; }
    rodape();
    if (j.erro) { status(`<span style="color:var(--vermelho)">Não deu: ${esc(j.erro)}</span>`); if (j.tipo === 'aplicar') await carregar(); return; }
    if (j.pronto && j.tipo === 'previa') {
      v().dataset.previa = '1'; v().src = j.arquivo; v().play().catch(() => {});
      $c('#ce-quadro').classList.add('escondido');
      $c('#ce-aviso-palco').innerHTML = `Prévia de 10 s (sem legenda, música e efeitos) <button class="botao fantasma" id="ce-volta">Voltar ao vídeo</button>`; $c('#ce-aviso-palco').classList.remove('escondido');
      $c('#ce-volta').onclick = voltarAoVideo; status(`${ic('check')} Prévia pronta`);
    }
    if (j.pronto && j.tipo === 'aplicar') { await carregar(); status(`${ic('check')} Vídeo gerado (${esc(j.etapa.replace('Pronto em ', ''))}). <a href="#" id="ce-ver-pronto">${ic('play')} Ver o vídeo pronto</a>`); $c('#ce-ver-pronto').onclick = (e) => { e.preventDefault(); fechar(true); assistir(id, E.horizontal ? 'horizontal' : 'vertical'); }; }
  }
  async function carregar() {
    status('<span class="girando"></span> Carregando as cenas…');
    const r = await fetch(`/api/projetos/${id}/cenas`), d = await lerJson(r);
    if (!r.ok) throw new Error(d.erro);
    if (!E?.transicoes) { try { d.transicoes = (await (await fetch('/api/visuais')).json()).transicoes || {}; } catch { d.transicoes = {}; } } else d.transicoes = E.transicoes;
    E = d; est = d.estimativa; tempoPorId = {};
    S = { cenas: copia(E.cenas).map((c) => ({ ...c, _id: novoId() })), carimbos: copia(E.carimbos), sons: copia(E.sons), audioEditor: copia(E.audioEditor), sel: null, selAudio: null };
    snapVisualInicial = snapVisual();
    audioBufs = {};
    fetch(`/api/projetos/${id}/cenas/audio-picos`).then((x) => x.json()).then((pk) => { picosAudio = pk || { musica: [], narracao: [] }; linhaDoTempo(); }).catch(() => {});
    (est?.tempos || []).forEach((t, i) => { if (S.cenas[i]) tempoPorId[S.cenas[i]._id] = t; });
    hist = [];
    $c('#ce-palco').style.aspectRatio = E.horizontal ? '16 / 9' : '9 / 16';
    voltarAoVideo();
    if (E.video && v().dataset.src !== E.video) { v().dataset.src = E.video; v().src = E.video; }
    pps = Math.max(4, Math.min(120, ($c('#ce-rolagem').clientWidth - 20) / Math.max(1, duracaoTotal())));
    $c('#ce-zoom-linha').value = pps;
    linhaDoTempo(); painel(); rodape(); status(E.erroEstimativa ? `<span style="color:var(--vermelho)">${esc(E.erroEstimativa)}</span>` : '');
  }
  function fechar(forcar = false) {
    if (!forcar && sujo() && !confirm('Fechar sem aplicar as mudanças?')) return;
    fecharMixVivo();
    cancelAnimationFrame(raf); clearTimeout(timerJob); clearTimeout(timerEst); v().pause();
    document.querySelector('#m-cenas').classList.add('escondido'); id = null;
    if (typeof naLista === 'function' && naLista()) carregarLista();
  }
  const tempoDoClique = (e) => { const r = $c('#ce-faixas').getBoundingClientRect(); return Math.max(0, (e.clientX - r.left) / pps); };
  function ir(t) { voltarAoVideo(); if (Number.isFinite(v().duration)) v().currentTime = Math.min(t, v().duration - 0.05); }
  function ligar() {
    $c('#ce-fechar').onclick = () => fechar();
    $c('#ce-play').onclick = () => { voltarAoVideo(); v().paused ? v().play() : v().pause(); };
    v().addEventListener('play', () => { $c('#ce-play').textContent = '⏸'; tocarMixVivo(v().currentTime || 0); });
    v().addEventListener('pause', () => { $c('#ce-play').textContent = '▶'; pararMixVivo(); });
    v().addEventListener('seeked', () => { if (!v().paused) tocarMixVivo(v().currentTime || 0); });
    $c('#ce-mix-vivo')?.addEventListener('change', () => { if (!v().paused) tocarMixVivo(v().currentTime || 0); else if (!$c('#ce-mix-vivo').checked) v().muted = false; });
    $c('#ce-dividir-audio')?.addEventListener('click', dividirClipNoPlayhead);
    $c('#ce-add-sfx')?.addEventListener('click', adicionarEfeitoNoPlayhead);
    $c('#ce-ver-quadro').onclick = verCena; $c('#ce-previa').onclick = previa;
    $c('#ce-desfazer').onclick = desfazer; $c('#ce-aplicar').onclick = aplicar;
    $c('#ce-cancelar').onclick = async () => { await fetch(`/api/projetos/${id}/cenas/cancelar`, { method: 'POST' }); acompanhar(); };
    $c('#ce-descartar').onclick = () => { if (confirm('Descartar todas as mudanças?')) carregar(); };
    $c('#ce-zoom-linha').oninput = (e) => { const t = v().currentTime; pps = +e.target.value; linhaDoTempo(); $c('#ce-rolagem').scrollLeft = t * pps - $c('#ce-rolagem').clientWidth / 2; };
    $c('#ce-faixas').addEventListener('pointerdown', (e) => {
      const bEsq = e.target.closest('[data-clip-esq]');
      const bDir = e.target.closest('[data-clip-dir]');
      const clipEl = e.target.closest('[data-clip-faixa]');
      const sfxEl = e.target.closest('[data-sfx]');
      if (bEsq || bDir) {
        const [faixa, idxStr] = (bEsq ? bEsq.dataset.clipEsq : bDir.dataset.clipDir).split(':');
        const idx = +idxStr, cl = S.audioEditor?.[faixa]?.clips?.[idx];
        if (!cl) return;
        S.sel = null; S.selAudio = { tipo: 'clip', faixa, idx };
        arrasto = { tipo: bEsq ? 'clip-esq' : 'clip-dir', faixa, idx, x0: e.clientX, ini0: cl.inicio, de0: cl.origemDe, ate0: cl.origemAte, guardou: false };
        linhaDoTempo(); painel(); e.preventDefault(); return;
      }
      if (clipEl) {
        const faixa = clipEl.dataset.clipFaixa, idx = +clipEl.dataset.clipIdx, cl = S.audioEditor?.[faixa]?.clips?.[idx];
        if (!cl) return;
        S.sel = null; S.selAudio = { tipo: 'clip', faixa, idx };
        arrasto = { tipo: 'clip-mover', faixa, idx, x0: e.clientX, ini0: cl.inicio, guardou: false };
        linhaDoTempo(); painel(); e.preventDefault(); return;
      }
      if (sfxEl) {
        const idx = +sfxEl.dataset.sfx, s = S.sons[idx];
        if (!s) return;
        S.sel = null; S.selAudio = { tipo: 'sfx', idx };
        arrasto = { tipo: 'sfx-mover', idx, x0: e.clientX, t0: +s.t || 0, guardou: false };
        linhaDoTempo(); painel(); e.preventDefault(); return;
      }
      const borda = e.target.closest('[data-borda]'), cena = e.target.closest('.ce-cena');
      if (borda) { const i = +borda.dataset.borda, T = tempos()[i]; S.selAudio = null; arrasto = { tipo: 'cena-dur', i, x0: e.clientX, dur0: T.fim - T.ini, guardou: false }; S.sel = i; painel(); e.preventDefault(); return; }
      if (cena) { S.selAudio = null; S.sel = +cena.dataset.i; ir(tempos()[S.sel].ini + 0.05); linhaDoTempo(); painel(); return; }
      S.sel = null; S.selAudio = null; ir(tempoDoClique(e)); linhaDoTempo(); painel();
    });
    window.addEventListener('pointermove', (e) => {
      if (!arrasto || !S) return;
      const dt = (e.clientX - arrasto.x0) / pps; if (Math.abs(dt) < 0.03) return;
      if (!arrasto.guardou) { guardar(); arrasto.guardou = true; arrasto.base = JSON.stringify({ cenas: S.cenas, carimbos: S.carimbos, sons: S.sons, audioEditor: S.audioEditor }); }
      Object.assign(S, JSON.parse(arrasto.base));
      if (arrasto.tipo === 'cena-dur') {
        mudarDuracao(arrasto.i, arrasto.dur0 + dt);
      } else if (arrasto.tipo === 'clip-mover') {
        const cl = S.audioEditor[arrasto.faixa].clips[arrasto.idx];
        cl.inicio = Math.max(0, +(arrasto.ini0 + dt).toFixed(3));
      } else if (arrasto.tipo === 'clip-dir') {
        const cl = S.audioEditor[arrasto.faixa].clips[arrasto.idx];
        cl.origemAte = Math.max(cl.origemDe + 0.1, +(arrasto.ate0 + dt).toFixed(3));
      } else if (arrasto.tipo === 'clip-esq') {
        const cl = S.audioEditor[arrasto.faixa].clips[arrasto.idx];
        const delta = Math.max(-arrasto.de0, Math.min(arrasto.ate0 - arrasto.de0 - 0.1, dt));
        cl.origemDe = +(arrasto.de0 + delta).toFixed(3);
        cl.inicio = Math.max(0, +(arrasto.ini0 + delta).toFixed(3));
      } else if (arrasto.tipo === 'sfx-mover') {
        S.sons[arrasto.idx].t = Math.max(0, +(arrasto.t0 + dt).toFixed(2));
      }
      linhaDoTempo();
    });
    window.addEventListener('pointerup', () => { if (arrasto) { const g = arrasto.guardou; arrasto = null; if (g) mudou(true); } });
    document.addEventListener('keydown', (e) => {
      if (!id || document.querySelector('#m-cenas').classList.contains('escondido')) return;
      if (e.target.matches('input, textarea, select')) return;
      const k = e.key.toLowerCase();
      if (e.key === ' ') { e.preventDefault(); voltarAoVideo(); v().paused ? v().play() : v().pause(); }
      else if (k === 's' && S.selAudio?.tipo === 'clip') { e.preventDefault(); dividirClipNoPlayhead(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { if (!apagarAudioSelecionado() && S.sel != null) apagar(S.sel); }
      else if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); desfazer(); }
      else if (e.key === 'ArrowLeft') v().currentTime = Math.max(0, v().currentTime - (e.shiftKey ? 1 : 1 / 30));
      else if (e.key === 'ArrowRight') v().currentTime = v().currentTime + (e.shiftKey ? 1 : 1 / 30);
      else if (e.key === 'Escape') fechar();
    });
  }
  return {
    async abrir(x) {
      if (!ligado) { ligar(); ligado = true; }
      id = x; E = null;
      document.querySelector('#m-cenas').classList.remove('escondido');
      const p = (typeof PROJETOS !== 'undefined' ? PROJETOS : []).find((y) => y.id === id);
      $c('#ce-titulo').textContent = 'Editor de cenas · ' + (p?.titulo || id);
      try { await carregar(); } catch (e) { status(`<span style="color:var(--vermelho)">${esc(e.message)}</span>`); return; }
      cancelAnimationFrame(raf); desenharCabeca();
      if (E.job?.rodando) acompanhar();
    },
  };
})();
