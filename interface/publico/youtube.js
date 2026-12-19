// Área YouTube da interface — fala só com o servidor local (/api/youtube/*), nunca direto com o Google.
// O token de sessão vem embutido na página pelo servidor (<meta name="volktra-sessao">).
const YT = (() => {
  const SESSAO = document.querySelector('meta[name="volktra-sessao"]')?.content || '';
  const q = (s) => document.querySelector('#tela-youtube ' + s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (n) => Number(n || 0).toLocaleString('pt-BR');
  const NOMES_PERM = { leitura: 'Ver canal', upload: 'Upload', edicao: 'Editar/comentar', analytics: 'Métricas', receita: 'Receita' };
  let estado = null, espera = null, aba = 'conexoes', abaEscolhida = false;

  async function api(caminho, { metodo = 'GET', corpo } = {}) {
    const r = await fetch('/api/youtube/' + caminho, {
      method: metodo,
      headers: { 'X-Volktra-Sessao': SESSAO, ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.erro || 'Erro ' + r.status), d);
    return d;
  }

  /* ---------- widget de cota ---------- */
  function desenharCota(c) {
    const w = q('#yt-cota');
    if (!c) { w.innerHTML = '<small>Cota: indisponível</small>'; return; }
    const pct = Math.min(100, (c.usado / c.limite) * 100);
    const hora = new Date(c.renovaEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    w.className = 'yt-cota' + (c.esgotada || pct >= 100 ? ' esgotada' : pct >= 80 ? ' alerta' : '');
    const detalhe = (c.porMetodo || []).map((m) => `${m.metodo}: ${m.chamadas}× = ${num(m.custo)}`).join('\n');
    w.title = detalhe ? 'Gasto de hoje:\n' + detalhe : 'Nenhum crédito gasto hoje';
    w.innerHTML = `<b>${num(c.usado)}</b> / ${num(c.limite)} créditos${c.esgotada ? ' · <span style="color:var(--vermelho)">esgotada</span>' : ''}
      <div class="barra"><i style="width:${pct}%"></i></div>
      <small>renova às ${hora} (meia-noite do Pacífico)</small>`;
  }
  async function atualizarCota() { try { desenharCota(await api('cota')); } catch {} }

  /* ---------- abas ---------- */
  function irAba(nova) {
    aba = nova;
    document.querySelectorAll('#tela-youtube .yt-aba').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === nova));
    document.querySelectorAll('#tela-youtube .yt-pag').forEach((p) => p.classList.toggle('ativa', p.id === 'yt-' + nova));
    if (nova === 'painel') PN.abrir();
    if (nova === 'upload') U.abrir();
    if (nova === 'seo') S.abrir();
    if (nova === 'lives') LV.abrir();
    if (nova === 'engajamento') E.abrir();
  }

  /* ---------- conexões ---------- */
  function desenharCredenciais(c) {
    q('#yt-estado-cred').innerHTML =
      `<span class="yt-selo ${c.apiKey ? 'ok' : 'ruim'}">${c.apiKey ? ic('check') + ' API key ' + esc(c.apiKeyMascara) : ic('x') + ' Sem API key'}</span>` +
      `<span class="yt-selo ${c.oauth ? 'ok' : 'ruim'}">${c.oauth ? ic('check') + ' OAuth ' + esc(c.clientIdMascara) : ic('x') + ' Sem Client ID/Secret'}</span>`;
    q('#yt-redirect').textContent = c.redirectUri;
    q('#yt-conectar').disabled = !c.oauth;
    q('#yt-conectar-dica').textContent = c.oauth ? '' : 'Cadastre o Client ID e o Client Secret (lá embaixo) para conectar um canal.';
  }
  function desenharCanais(lista) {
    const alvo = q('#yt-canais');
    if (!lista.length) {
      alvo.innerHTML = '<div class="yt-vazio"><b>Nenhum canal conectado</b>A aba Ideias funciona só com a API key. Para painel, upload, SEO e comentários, conecte um canal.</div>';
      return;
    }
    alvo.innerHTML = lista.map((c) => `
      <div class="yt-canal" data-id="${esc(c.id)}">
        ${c.avatar ? `<img src="${esc(c.avatar)}" alt="" referrerpolicy="no-referrer">` : '<div class="sem-foto"></div>'}
        <div class="info">
          <b>${esc(c.titulo || 'Canal')}</b>
          <small>${esc(c.canalId)}</small><br>
          ${c.status === 'reconectar' ? '<span class="yt-selo ruim">Precisa reconectar</span>' : '<span class="yt-selo ok">Conectado</span>'}
          ${c.permissoes.map((p) => `<span class="yt-selo">${esc(NOMES_PERM[p] || p)}</span>`).join('')}
        </div>
        ${c.status === 'reconectar' ? '<button class="botao" data-acao="reconectar">Reconectar</button>' : ''}
        <button class="botao fantasma" data-acao="remover">Remover</button>
      </div>`).join('');
  }
  async function carregar() {
    try {
      estado = await api('estado');
      if (!abaEscolhida) { abaEscolhida = true; irAba(estado.credenciais.apiKey ? 'ideias' : 'conexoes'); }
      desenharCredenciais(estado.credenciais);
      desenharCanais(estado.conexoes);
      desenharCota(estado.cota);
      q('#yt-desligado').classList.add('escondido');
    } catch (e) {
      q('#yt-desligado').classList.remove('escondido');
      q('#yt-desligado').textContent = e.message;
    }
  }
  function msg(alvo, tipo, html) { const m = q(alvo); m.className = 'yt-msg ' + tipo; m.innerHTML = html; }

  // alvo = onde mostrar o aviso; aoConcluir = chamado quando a conexão muda (canal novo ou permissão nova)
  async function conectar(conexaoId = null, permissoes = ['leitura'], { alvo = '#yt-msg-canal', aoConcluir = null } = {}) {
    try {
      const antes = JSON.stringify(estado?.conexoes || []);
      const r = await api('conectar', { metodo: 'POST', corpo: { conexaoId, permissoes } });
      msg(alvo, '', `Abri o login do Google no seu navegador. Escolha a conta/canal, libere as permissões e volte aqui.<br>
        <small>Não abriu? <a href="${esc(r.url)}" target="_blank" rel="noopener" style="color:var(--verde)">Clique aqui</a>.
        Se aparecer "o Google não verificou este app", clique em <b>Avançado → Acessar</b> (o app é o seu próprio projeto).<br>
        Se aparecer <b>"Erro 403: access_denied"</b> / "não concluiu o processo de verificação": o app ainda está em modo Teste.
        Abra o <a href="https://console.cloud.google.com/auth/audience" target="_blank" rel="noopener" style="color:var(--verde)">Google Auth Platform → Público</a>,
        clique em <b>"Publicar app"</b> e conecte de novo.</small>`);
      // espera o login terminar (até 5 min)
      clearInterval(espera);
      const inicio = Date.now();
      espera = setInterval(async () => {
        if (Date.now() - inicio > 5 * 60_000) { clearInterval(espera); return; }
        await carregar();
        if (JSON.stringify(estado?.conexoes || []) !== antes) { clearInterval(espera); msg(alvo, 'ok', conexaoId ? ic('check') + ' Permissão atualizada.' : ic('check') + ' Canal conectado.'); aoConcluir?.(); }
      }, 2000);
    } catch (e) { msg(alvo, 'erro', esc(e.message)); }
  }

  function ligar() {
    document.querySelectorAll('#tela-youtube .yt-aba').forEach((b) => (b.onclick = () => { abaEscolhida = true; irAba(b.dataset.aba); }));
    q('#yt-conectar').onclick = () => conectar();
    q('#yt-canais').onclick = async (ev) => {
      const b = ev.target.closest('button[data-acao]'); if (!b) return;
      const id = b.closest('.yt-canal').dataset.id;
      const canal = estado.conexoes.find((c) => c.id === id);
      if (b.dataset.acao === 'reconectar') return conectar(id, canal.permissoes);
      if (b.dataset.acao === 'remover') {
        if (!confirm(`Remover o canal "${canal.titulo}" do VolktraEditor?\n\nO acesso também é revogado no Google. Os vídeos do canal não são afetados.`)) return;
        try { await api('conexoes/' + id, { metodo: 'DELETE' }); await carregar(); msg('#yt-msg-canal', 'ok', 'Canal removido.'); }
        catch (e) { msg('#yt-msg-canal', 'erro', esc(e.message)); }
      }
    };
    q('#yt-salvar').onclick = async () => {
      const corpo = { apiKey: q('#yt-apikey').value, clientId: q('#yt-clientid').value, clientSecret: q('#yt-secret').value };
      if (!corpo.apiKey.trim() && !corpo.clientId.trim() && !corpo.clientSecret.trim()) return msg('#yt-msg-cred', 'erro', 'Preencha pelo menos um campo.');
      try {
        desenharCredenciais(await api('credenciais', { metodo: 'POST', corpo }));
        ['#yt-apikey', '#yt-clientid', '#yt-secret'].forEach((s) => (q(s).value = ''));
        msg('#yt-msg-cred', 'ok', ic('check') + ' Guardado no cofre do Windows (cifrado, só abre na sua conta).');
        await carregar();
      } catch (e) { msg('#yt-msg-cred', 'erro', esc(e.message)); }
    };
    q('#yt-testar').onclick = async () => {
      msg('#yt-msg-cred', '', 'Testando…');
      try {
        const r = await api('testar', { metodo: 'POST' });
        const linhas = [`${r.apiKey.ok ? ic('check') : ic('x')} API key: ${esc(r.apiKey.ok ? r.apiKey.detalhe : r.apiKey.erro)}`,
          ...r.conexoes.map((c) => `${c.ok ? ic('check') : ic('x')} ${esc(c.titulo)}: ${c.ok ? (c.inscritos === null ? 'ok' : num(c.inscritos) + ' inscritos') : esc(c.erro)}`)];
        if (!r.conexoes.length) linhas.push('– Nenhum canal conectado para testar o login.');
        const tudo = r.apiKey.ok && r.conexoes.every((c) => c.ok);
        msg('#yt-msg-cred', tudo ? 'ok' : 'erro', '<ul>' + linhas.map((l) => `<li>${l}</li>`).join('') + '</ul>');
        await carregar();
      } catch (e) { msg('#yt-msg-cred', 'erro', esc(e.message)); }
    };
    q('#yt-apagar').onclick = async () => {
      if (!confirm('Apagar a API key, o Client ID e o Client Secret deste computador?\n(Os canais conectados vão precisar reconectar quando você cadastrar de novo.)')) return;
      try { desenharCredenciais(await api('credenciais', { metodo: 'DELETE' })); msg('#yt-msg-cred', 'ok', 'Credenciais apagadas.'); }
      catch (e) { msg('#yt-msg-cred', 'erro', esc(e.message)); }
    };
    setInterval(() => { if (document.querySelector('#tela-youtube.ativa')) atualizarCota(); }, 60_000);
  }

  /* =================== IDEIAS (caça de outliers) =================== */
  const I = (() => {
    let sub = 'buscar', ultimo = null, salvosCache = [];
    const fmtOutlier = (o) => (o === null || o === undefined ? '?x' : o.toLocaleString('pt-BR', { maximumFractionDigits: o >= 100 ? 0 : o >= 1 ? 1 : 2 }) + 'x');
    const nivel = (o) => (o === null ? '' : o >= 10 ? 'n3' : o >= 3 ? 'n2' : o >= 1 ? 'n1' : '');
    const curto = (n) => (n === null || n === undefined ? '–' : n >= 1e9 ? (n / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' bi' : n >= 1e6 ? (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi' : n >= 1e3 ? (n / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : String(Math.round(n)));
    const dur = (s) => (s === null || s === undefined ? '' : (s >= 3600 ? Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0'));
    function idade(iso) {
      const d = (Date.now() - new Date(iso).getTime()) / 864e5;
      if (d < 1) return 'hoje';
      if (d < 31) return `há ${Math.floor(d)} dia${d >= 2 ? 's' : ''}`;
      if (d < 365) return `há ${Math.floor(d / 30.4)} ${d >= 60.8 ? 'meses' : 'mês'}`;
      return `há ${Math.floor(d / 365)} ano${d >= 730 ? 's' : ''}`;
    }
    const desde = (iso) => { const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : `há ${Math.floor(m / 60)} h ${m % 60} min`; };
    const linkVideo = (v) => (v.shorts ? 'https://www.youtube.com/shorts/' : 'https://www.youtube.com/watch?v=') + encodeURIComponent(v.id);

    function card(v, emSalvos = false) {
      if (v.expirado) return `<div class="yi-card" data-id="${esc(v.id)}"><div class="yi-corpo"><div class="yi-titulo">Dados expirados</div>
        <div class="yi-nums">Não deu para atualizar este vídeo (sem API key ou sem cota). ${v.nota ? `<div class="yi-nota">${esc(v.nota)}</div>` : ''}</div>
        <div class="yi-acoes"><a href="https://www.youtube.com/watch?v=${esc(v.id)}" target="_blank" rel="noopener">Abrir</a><button data-acao="tirar">Remover</button></div></div></div>`;
      return `<div class="yi-card" data-id="${esc(v.id)}">
        <a class="yi-thumb" href="${esc(linkVideo(v))}" target="_blank" rel="noopener">
          ${v.thumb ? `<img src="${esc(v.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
          <span class="yi-badge ${nivel(v.outlier)}" title="${v.outlier === null ? 'O canal esconde os inscritos' : 'views ÷ inscritos do canal'}">${fmtOutlier(v.outlier)}</span>
          ${v.shorts ? '<span class="yi-short">SHORTS</span>' : ''}${v.duracaoS !== null ? `<span class="yi-dur">${dur(v.duracaoS)}</span>` : ''}
        </a>
        <div class="yi-corpo">
          <div class="yi-titulo" title="${esc(v.titulo)}">${esc(v.titulo)}</div>
          <div class="yi-canal">${v.avatarCanal ? `<img src="${esc(v.avatarCanal)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}${esc(v.canal)} · ${v.inscritos === null ? 'inscritos ocultos' : curto(v.inscritos) + ' inscritos'}</div>
          <div class="yi-nums"><b>${curto(v.views)}</b> views · ${idade(v.publicadoEm)} · <b>${curto(v.viewsPorDia)}</b>/dia</div>
          ${emSalvos && v.nota ? `<div class="yi-nota">${esc(v.nota)}</div>` : ''}
          <div class="yi-acoes">
            ${emSalvos ? '<button data-acao="nota">Nota</button><button data-acao="tirar">Remover</button>'
              : `<button data-acao="salvar" class="${v.salvo ? 'salvo' : ''}">${v.salvo ? ic('star-fill') + ' Salvo' : ic('star') + ' Salvar'}</button>`}
            <button data-acao="parecidas" title="O Claude sugere vídeos parecidos">${ic('sparkles')} Parecidas</button>
            <button data-acao="clonar-ideia" title="Levar o tema deste vídeo para o Roteiro ou o Vídeo animado (a SUA versão)">${ic('lightbulb')} Clonar ideia</button>
            <button data-acao="clonar-estilo" title="Baixar este vídeo para o Importar biblioteca: o Claude aprende o jeito de editar e cria um estilo novo">${ic('dna')} Clonar estilo</button>
          </div>
        </div>
      </div>`;
    }
    function filtros() {
      return { q: q('#yi-q').value, formato: q('#yi-formato').value, periodo: q('#yi-periodo').value, idioma: q('#yi-idioma').value, regiao: q('#yi-regiao').value, ordem: q('#yi-ordem').value };
    }
    function status(html, erro = false) { const s = q('#yi-status'); s.className = 'yi-status' + (erro ? ' erro' : ''); s.innerHTML = html; }
    function desenharResultado(r) {
      ultimo = r;
      const extra = r.filtros.formato !== 'todos' && r.encontrados !== r.itens.length ? ` (de ${r.encontrados}; o resto não era ${r.filtros.formato === 'shorts' ? 'Shorts' : 'vídeo longo'})` : '';
      status(`${r.itens.length} vídeos${extra} · ${r.doCache ? `<b>do cache, 0 créditos</b> · buscado ${desde(r.buscadoEm)}` : `<b>${r.creditos} créditos</b>`}
        ${r.doCache ? ' · <a href="#" id="yi-forcar" style="color:var(--texto-3)">buscar de novo (~102 créditos)</a>' : ''}`);
      const f = q('#yi-forcar'); if (f) f.onclick = (e) => { e.preventDefault(); buscar(true); };
      if (r.itens.length) { q('#yi-grade').innerHTML = r.itens.map((v) => card(v)).join(''); return; }
      // vazio: mostra quais filtros cortaram a busca e oferece buscar sem eles (o mais comum é o vídeo ser mais velho que o período)
      const fl = r.filtros, ligados = [];
      if (fl.periodo !== 'todos') ligados.push(fl.periodo === '365' ? 'publicado no último ano' : `publicado nos últimos ${NOMES_F.periodo[fl.periodo]}`);
      if (fl.formato !== 'todos') ligados.push(`só ${NOMES_F.formato[fl.formato]}`);
      if (fl.idioma) ligados.push('idioma ' + (q(`#yi-idioma option[value="${fl.idioma}"]`)?.textContent || fl.idioma));
      if (fl.regiao) ligados.push('região ' + (q(`#yi-regiao option[value="${fl.regiao}"]`)?.textContent || fl.regiao));
      q('#yi-grade').innerHTML = `<div class="yt-vazio" style="grid-column:1/-1"><b>Nada encontrado</b>${ligados.length
        ? `A busca só olhou vídeos com: ${esc(ligados.join(' · '))}.<br>Um vídeo mais antigo que o período escolhido não aparece.<br><br><button class="botao" id="yi-sem-filtros">Buscar em qualquer data, sem filtros (~102 créditos)</button>`
        : 'Tente outras palavras.'}</div>`;
      const sf = q('#yi-sem-filtros');
      if (sf) sf.onclick = () => { q('#yi-periodo').value = 'todos'; q('#yi-formato').value = 'todos'; q('#yi-idioma').value = ''; q('#yi-regiao').value = ''; buscar(); };
    }
    async function buscar(forcar = false) {
      const f = filtros();
      if (!f.q.trim()) { q('#yi-q').focus(); return; }
      q('#yi-buscar-bt').disabled = true;
      status('Buscando no YouTube…');
      try { desenharResultado(await api('ideias/buscar', { metodo: 'POST', corpo: { ...f, forcar } })); recentes(); }
      catch (e) { status(esc(e.message) + (e.codigo === 'semChave' ? ' <a href="#" onclick="YT.irAba(\'conexoes\');return false" style="color:var(--verde)">Ir para Conexões</a>' : ''), true); }
      finally { q('#yi-buscar-bt').disabled = false; atualizarCota(); }
    }
    const NOMES_F = { formato: { shorts: 'Shorts', longo: 'Longos' }, periodo: { 7: '7 dias', 30: '30 dias', 90: '90 dias', 365: '1 ano' } };
    async function recentes() {
      try {
        const lista = await api('ideias/recentes');
        q('#yi-recentes').innerHTML = lista.length ? '<span class="rotulo" style="margin:4px 4px 0 0">Recentes:</span>' + lista.map((r, i) => {
          const det = [NOMES_F.formato[r.filtros.formato], NOMES_F.periodo[r.filtros.periodo], r.filtros.regiao].filter(Boolean).join(' · ');
          return `<button class="chip" data-i="${i}" title="${r.gratis ? 'Grátis até ' + new Date(r.valeAte).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'Já passou de 6 h: busca de novo (~102 créditos)'}">${esc(r.filtros.q)}${det ? ' <span style="color:var(--texto-3)">· ' + esc(det) + '</span>' : ''}${r.gratis ? '<small>grátis</small>' : ''}</button>`;
        }).join('') : '';
        q('#yi-recentes').onclick = (e) => {
          const b = e.target.closest('button[data-i]'); if (!b) return;
          const f = lista[+b.dataset.i].filtros;
          q('#yi-q').value = f.q; q('#yi-formato').value = f.formato; q('#yi-periodo').value = f.periodo;
          q('#yi-idioma').value = f.idioma; q('#yi-regiao').value = f.regiao; q('#yi-ordem').value = f.ordem;
          buscar();
        };
      } catch {}
    }
    async function salvos() {
      try {
        salvosCache = await api('ideias/salvos');
        q('#yi-n-salvos').textContent = salvosCache.length ? `(${salvosCache.length})` : '';
        q('#yi-grade-salvos').innerHTML = salvosCache.length ? salvosCache.map((v) => card(v, true)).join('')
          : '<div class="yt-vazio" style="grid-column:1/-1"><b>Nenhuma ideia salva</b>Na busca, clique em Salvar nos vídeos que quer guardar.</div>';
      } catch (e) { q('#yi-grade-salvos').innerHTML = `<div class="yi-status erro">${esc(e.message)}</div>`; }
    }
    async function canais() {
      try {
        const lista = await api('ideias/canais');
        q('#yi-lista-canais').innerHTML = lista.length ? lista.map((c, i) => `
          <div class="yi-canal-alta">
            <div class="pos">${i + 1}</div>
            ${c.avatar ? `<img class="av" src="${esc(c.avatar)}" alt="" referrerpolicy="no-referrer">` : '<div class="sem-foto"></div>'}
            <div><a href="https://www.youtube.com/channel/${esc(c.canalId)}" target="_blank" rel="noopener">${esc(c.canal)}</a>
              <small>${c.inscritos === null ? 'inscritos ocultos' : curto(c.inscritos) + ' inscritos'} · ${c.outliers} vídeo${c.outliers > 1 ? 's' : ''} outlier · média ${fmtOutlier(c.media)} · melhor ${fmtOutlier(c.melhor.outlier)}${c.salvos ? ` · ${c.salvos} salvo${c.salvos > 1 ? 's' : ''}` : ''}</small>
              <small title="${esc(c.melhor.titulo)}">Melhor: ${esc(c.melhor.titulo)}</small></div>
            ${c.melhor.thumb ? `<a href="https://www.youtube.com/watch?v=${esc(c.melhor.id)}" target="_blank" rel="noopener"><img class="melhor" src="${esc(c.melhor.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer"></a>` : ''}
          </div>`).join('')
          : '<div class="yt-vazio"><b>Ainda sem canais</b>Faça algumas buscas: os canais com vídeos 2x ou mais acima dos inscritos aparecem aqui.</div>';
      } catch (e) { q('#yi-lista-canais').innerHTML = `<div class="yi-status erro">${esc(e.message)}</div>`; }
    }
    function irSub(s) {
      sub = s;
      document.querySelectorAll('#yt-ideias .yt-subabas .chip').forEach((b) => b.classList.toggle('sel', b.dataset.sub === s));
      document.querySelectorAll('#tela-youtube .yi-sub').forEach((p) => p.classList.toggle('escondido', p.id !== 'yi-' + s));
      if (s === 'salvos') salvos();
      if (s === 'canais') canais();
    }
    const acharVideo = (id) => ultimo?.itens.find((v) => v.id === id) || salvosCache.find((v) => v.id === id);
    async function aoClicarCard(ev) {
      const b = ev.target.closest('button[data-acao]'); if (!b) return;
      const id = b.closest('.yi-card').dataset.id;
      const v = acharVideo(id);
      try {
        if (b.dataset.acao === 'salvar') {
          if (v.salvo) await api('ideias/salvos/' + id, { metodo: 'DELETE' }); else await api('ideias/salvos', { metodo: 'POST', corpo: { videoId: id } });
          v.salvo = !v.salvo;
          b.classList.toggle('salvo', v.salvo); b.innerHTML = v.salvo ? ic('star-fill') + ' Salvo' : ic('star') + ' Salvar';
          salvos();
        }
        if (b.dataset.acao === 'tirar') { await api('ideias/salvos/' + id, { metodo: 'DELETE' }); if (ultimo) { const u = ultimo.itens.find((x) => x.id === id); if (u) u.salvo = false; } salvos(); }
        if (b.dataset.acao === 'nota') {
          const nota = prompt('Nota para esta ideia:', v?.nota || '');
          if (nota !== null) { await api('ideias/salvos/' + id, { metodo: 'PUT', corpo: { nota } }); salvos(); }
        }
        if (b.dataset.acao === 'parecidas') P.abrir(v);
        if (b.dataset.acao === 'clonar-ideia') CL.ideia(v);
        if (b.dataset.acao === 'clonar-estilo') await CL.estilo(v, b);
      } catch (e) { alert(e.message); }
    }
    function ligar() {
      document.querySelectorAll('#yt-ideias .yt-subabas .chip').forEach((b) => (b.onclick = () => irSub(b.dataset.sub)));
      q('#yi-buscar-bt').onclick = () => buscar();
      q('#yi-q').onkeydown = (e) => { if (e.key === 'Enter') buscar(); };
      q('#yi-grade').onclick = aoClicarCard;
      q('#yi-grade-salvos').onclick = aoClicarCard;
    }
    return { ligar, abrir() { recentes(); salvos(); irSub(sub); } };
  })();

  /* =================== PAINEL (YouTube Analytics) =================== */
  const PN = (() => {
    let filtro = { dias: 28 }, dados = null, carregando = false, espera = null;
    const series = new Map(); // id do gráfico → série (para o hover e a tabela)
    const nf = (n, casas = 0) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: casas });
    const compacto = (n) => (n === null || n === undefined ? '—' : Math.abs(n) >= 1e6 ? nf(n / 1e6, 1) + ' mi' : Math.abs(n) >= 1e4 ? nf(n / 1e3, 1) + ' mil' : nf(n));
    const reais = (n) => (n === null || n === undefined ? '—' : Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
    const dataBR = (d) => (d ? d.split('-').reverse().join('/') : '—');
    const dataCurta = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
    const desde = (iso) => { const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.floor(m / 60)} h` : `há ${Math.floor(m / 1440)} dia(s)`; };

    function variacaoHtml(v) {
      if (v === null || v === undefined) return '<span class="var">sem comparação</span>';
      const p = nf(Math.abs(v) * 100, 1) + '%';
      if (Math.abs(v) < 0.0005) return `<span class="var">= ${p}</span>`;
      return v > 0 ? `<span class="var sobe">▲ ${p}</span>` : `<span class="var desce">▼ ${p}</span>`;
    }
    function kpi(rotulo, k, fmt, extra = '', motivo = '') {
      const vazio = k.atual === null;
      return `<div class="ypn-kpi"><span class="rot">${rotulo}</span><b>${vazio ? '—' : fmt(k.atual)}</b>
        ${vazio ? `<small>${motivo || 'sem dados'}</small>` : `${variacaoHtml(k.variacao)}<small>antes: ${k.anterior === null ? '—' : fmt(k.anterior)}${extra}</small>`}</div>`;
    }
    function kpis(k, { receitaMotivo = '' } = {}) {
      const insc = (n) => (n > 0 ? '+' : '') + nf(n);
      return `<div class="ypn-kpis">
        ${kpi('Views', k.views, compacto)}
        ${kpi('Tempo de exibição', k.minutos, (m) => compacto(m / 60) + ' h')}
        ${kpi('Inscritos (saldo)', k.inscritos, insc, k.ganhos.atual !== null ? `<br>+${nf(k.ganhos.atual)} ganhos · −${nf(k.perdidos.atual)} perdidos` : '')}
        ${kpi('Receita estimada', k.receita, reais, '', receitaMotivo)}
      </div>`;
    }

    /* gráfico de linha: 1 série (views por dia), linha de 2 px, grade discreta, hover com régua + dica */
    // topo do eixo = 3 degraus "redondos" logo acima do maior valor (pouco espaço sobrando)
    function teto(max) {
      if (max <= 0) return 3;
      const passo = max / 3, p = 10 ** Math.floor(Math.log10(passo));
      const r = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => x * p >= passo);
      return r * p * 3;
    }
    function grafico(id, serie, rotulo) {
      series.set(id, serie);
      const n = serie.length, H = 200;
      const max = teto(Math.max(0, ...serie.map((d) => d.views || 0)));
      const x = (i) => (n === 1 ? 500 : (i / (n - 1)) * 1000), y = (v) => H - (v / max) * (H - 6);
      let d = '', caneta = false;
      serie.forEach((p, i) => { if (p.views === null) { caneta = false; return; } d += (caneta ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.views).toFixed(1); caneta = true; });
      const grades = [0, 1 / 3, 2 / 3, 1].map((f) => `<line x1="0" x2="1000" y1="${(H - f * (H - 6)).toFixed(1)}" y2="${(H - f * (H - 6)).toFixed(1)}" class="${f === 0 ? 'base' : ''}"/>`).join('');
      const rotY = [1 / 3, 2 / 3, 1].map((f) => `<span style="bottom:${(f * (H - 6) / H) * 100}%">${compacto(max * f)}</span>`).join('');
      const meio = Math.floor((n - 1) / 2);
      return `<div class="ypn-graf-caixa">
        <div class="ypn-graf-tit">${esc(rotulo)}</div>
        <div class="ypn-graf" data-graf="${id}" data-max="${max}" role="img" aria-label="${esc(rotulo)}: ${n} dias, de ${dataBR(serie[0]?.dia)} a ${dataBR(serie.at(-1)?.dia)}">
          <div class="eixo-y">${rotY}</div>
          <svg viewBox="0 0 1000 ${H}" preserveAspectRatio="none">${grades}<path d="${d}" vector-effect="non-scaling-stroke"/></svg>
          <div class="regua escondido"></div><div class="marca escondido"></div><div class="dica escondido"></div>
        </div>
        <div class="eixo-x"><span>${n ? dataCurta(serie[0].dia) : ''}</span><span>${n > 2 ? dataCurta(serie[meio].dia) : ''}</span><span>${n > 1 ? dataCurta(serie.at(-1).dia) : ''}</span></div>
        <details class="ypn-tabela" data-graf="${id}"><summary>Ver em tabela</summary><div></div></details>
      </div>`;
    }
    function hover(ev) {
      const g = ev.target.closest('.ypn-graf'); if (!g) return;
      const serie = series.get(g.dataset.graf); if (!serie?.length) return;
      const r = g.getBoundingClientRect();
      const i = Math.max(0, Math.min(serie.length - 1, Math.round(((ev.clientX - r.left) / r.width) * (serie.length - 1))));
      const p = serie[i], fx = serie.length === 1 ? 0.5 : i / (serie.length - 1);
      const regua = g.querySelector('.regua'), marca = g.querySelector('.marca'), dica = g.querySelector('.dica');
      regua.style.left = fx * 100 + '%'; regua.classList.remove('escondido');
      dica.innerHTML = `<b>${p.views === null ? 'sem dados' : nf(p.views) + ' views'}</b><br>${dataBR(p.dia)}`;
      dica.style.left = Math.min(Math.max(fx * 100, 12), 88) + '%'; dica.classList.remove('escondido');
      if (p.views === null) { marca.classList.add('escondido'); return; }
      marca.style.left = fx * 100 + '%'; marca.style.bottom = (p.views / +g.dataset.max) * ((200 - 6) / 200) * 100 + '%'; marca.classList.remove('escondido');
    }
    function sair(ev) { const g = ev.target.closest('.ypn-graf'); if (g) g.querySelectorAll('.regua,.marca,.dica').forEach((e) => e.classList.add('escondido')); }
    function tabela(ev) {
      const det = ev.target.closest('details.ypn-tabela'); if (!det || !det.open) return;
      const serie = series.get(det.dataset.graf) || [];
      det.querySelector('div').innerHTML = `<table><thead><tr><th>Dia</th><th>Views</th></tr></thead><tbody>${serie.map((p) => `<tr><td>${dataBR(p.dia)}</td><td>${p.views === null ? '—' : nf(p.views)}</td></tr>`).join('')}</tbody></table>`;
    }

    function cartaoCanal(c) {
      const cab = `<div class="ypn-cab">${c.avatar ? `<img src="${esc(c.avatar)}" alt="" referrerpolicy="no-referrer">` : '<div class="sem-foto"></div>'}
        <div><b>${esc(c.titulo)}</b><small>${c.inscritosTotal === null ? (c.sincronizadoEm ? 'inscritos ocultos' : 'ainda não baixado') : nf(c.inscritosTotal) + ' inscritos'}${c.videos ? ' · ' + nf(c.videos) + ' vídeos' : ''}${c.dadosAte ? ' · dados até ' + dataBR(c.dadosAte) : ''}</small></div></div>`;
      if (c.status === 'reconectar') return `<div class="bloco ypn-canal">${cab}<div class="yt-msg erro">O acesso a este canal expirou. Vá em Conexões e clique em "Reconectar".</div></div>`;
      if (c.semPermissao) return `<div class="bloco ypn-canal" data-id="${esc(c.id)}">${cab}
        <p class="ypn-aviso">Para ver as métricas, o Google precisa da sua permissão de <b>leitura do YouTube Analytics</b>.</p>
        <label class="ypn-check"><input type="checkbox" class="ypn-com-receita" checked> Incluir a receita estimada (só para canais monetizados)</label>
        <button class="botao" data-acao="permissao">Dar permissão de métricas</button><div class="yt-msg" id="ypn-msg-${esc(c.id)}"></div></div>`;
      const motivo = !c.temEscopoReceita ? '<a href="#" data-acao="receita" style="color:var(--verde)">dar permissão de receita</a>' : c.receitaIndisponivel ? 'canal não monetizado' : '';
      return `<div class="bloco ypn-canal" data-id="${esc(c.id)}">${cab}
        ${c.erro ? `<div class="yt-msg erro">Última atualização falhou: ${esc(c.erro)}</div>` : ''}
        ${c.semDados ? '<div class="yt-vazio"><b>Sem dados neste período</b>O YouTube ainda não tem números para estes dias (ou o canal é mais novo).</div>'
          : kpis(c.kpis, { receitaMotivo: motivo }) + grafico('g-' + c.id, c.serie, 'Views por dia')}
        <div class="yt-msg" id="ypn-msg-${esc(c.id)}"></div>
      </div>`;
    }
    function desenhar() {
      const d = dados, alvo = q('#ypn-conteudo');
      series.clear();
      if (!estado?.conexoes?.length) {
        q('#ypn-info').innerHTML = '';
        alvo.innerHTML = `<div class="bloco yt-vazio"><b>Nenhum canal conectado</b>O painel mostra views, tempo de exibição, inscritos e receita dos seus canais.<br><br>
          <button class="botao" onclick="YT.irAba('conexoes')">Conectar um canal</button></div>`;
        return;
      }
      const p = d.periodo;
      q('#ypn-info').innerHTML = `<b>${dataBR(p.de)} a ${dataBR(p.ate)}</b> (${p.dias} dias) comparado com ${dataBR(p.anterior.de)} a ${dataBR(p.anterior.ate)}
        · <span title="O YouTube Analytics leva 2 a 3 dias para fechar os números de cada dia">${ic('alert-triangle')} o YouTube atrasa 2–3 dias</span>
        ${d.sincronizando ? ' · <b>atualizando…</b>' : d.sincronizadoEm ? ` · atualizado ${desde(d.sincronizadoEm)}` : ''}`;
      const ativos = d.canais.filter((c) => !c.semDados);
      let html = '';
      if (ativos.length >= 2 || d.receitasExternas.length) {
        html += `<div class="bloco ypn-total"><div class="ypn-cab"><div><b>Todos os canais</b><small>${d.totais.canais} canais · ${nf(d.totais.inscritosTotal)} inscritos no total</small></div></div>
          ${kpis(d.totais.kpis)}
          ${d.receitasExternas.length ? `<div class="ypn-kpis">${d.receitasExternas.map((r) => kpi(esc(r.nome), { atual: r.atual ?? null, anterior: r.anterior ?? null, variacao: r.variacao ?? null }, reais, '', r.erro ? esc(r.erro) : '')).join('')}</div>` : ''}
          ${d.totais.serie.length ? grafico('g-total', d.totais.serie, 'Views por dia, todos os canais somados') : ''}</div>`;
      }
      html += d.canais.map(cartaoCanal).join('');
      alvo.innerHTML = html;
    }
    async function carregar({ atualizar = false } = {}) {
      if (carregando) return;
      carregando = true;
      const alvo = q('#ypn-conteudo');
      try {
        if (!estado) estado = await api('estado');
        if (atualizar) { q('#ypn-info').innerHTML = '<b>Baixando as métricas do YouTube…</b> (a 1ª vez traz 2 anos de histórico)'; await api('painel/atualizar', { metodo: 'POST' }); }
        const qs = filtro.de ? `de=${filtro.de}&ate=${filtro.ate}` : `dias=${filtro.dias}`;
        if (filtro.de) q('#ypn-info').innerHTML = 'Carregando o intervalo…';
        dados = await api('painel?' + qs);
        // canal com permissão que nunca foi baixado: baixa agora (1ª abertura do painel)
        const nuncaBaixou = dados.canais.some((c) => !c.semPermissao && c.status === 'ok' && !c.sincronizadoEm && !c.erro);
        desenhar();
        if (nuncaBaixou && !atualizar) { carregando = false; return carregar({ atualizar: true }); }
        if (dados.sincronizando) { clearTimeout(espera); espera = setTimeout(() => carregar(), 4000); }
      } catch (e) { alvo.innerHTML = `<div class="yt-msg erro">${esc(e.message)}</div>`; }
      finally { carregando = false; atualizarCota(); }
    }
    function ligar() {
      q('#ypn-periodos').onclick = (e) => {
        const b = e.target.closest('button[data-dias]'); if (!b) return;
        document.querySelectorAll('#ypn-periodos .chip').forEach((x) => x.classList.toggle('sel', x === b));
        const custom = b.dataset.dias === 'custom';
        q('#ypn-custom').classList.toggle('escondido', !custom);
        if (custom) {
          if (!q('#ypn-ate').value && dados) { q('#ypn-de').value = dados.periodo.de; q('#ypn-ate').value = dados.periodo.ate; }
          return;
        }
        filtro = { dias: +b.dataset.dias }; carregar();
      };
      q('#ypn-aplicar').onclick = () => {
        const de = q('#ypn-de').value, ate = q('#ypn-ate').value;
        if (!de || !ate) return;
        filtro = { de, ate }; carregar();
      };
      q('#ypn-atualizar').onclick = () => carregar({ atualizar: true });
      const c = q('#ypn-conteudo');
      c.addEventListener('mousemove', hover);
      c.addEventListener('mouseleave', sair, true);
      c.addEventListener('toggle', tabela, true);
      c.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-acao]'); if (!b) return;
        ev.preventDefault();
        const card = b.closest('.ypn-canal'), id = card.dataset.id;
        const canal = estado.conexoes.find((x) => x.id === id);
        const extra = b.dataset.acao === 'receita' ? ['analytics', 'receita'] : card.querySelector('.ypn-com-receita')?.checked ? ['analytics', 'receita'] : ['analytics'];
        conectar(id, [...new Set([...(canal?.permissoes || []), ...extra])], { alvo: '#ypn-msg-' + id, aoConcluir: () => carregar({ atualizar: true }) });
      });
    }
    return { ligar, abrir: () => carregar() };
  })();

  /* =================== peças comuns de Upload e SEO =================== */
  const CATEGORIAS_PADRAO = [['1', 'Filmes e animação'], ['2', 'Automóveis e veículos'], ['10', 'Música'], ['15', 'Animais de estimação'], ['17', 'Esportes'], ['19', 'Viagens e eventos'], ['20', 'Jogos'], ['22', 'Pessoas e blogs'], ['23', 'Comédia'], ['24', 'Entretenimento'], ['25', 'Notícias e política'], ['26', 'Guias e estilo'], ['27', 'Educação'], ['28', 'Ciência e tecnologia'], ['29', 'ONGs e ativismo']].map(([id, nome]) => ({ id, nome }));
  let categorias = null;
  async function carregarCategorias() {
    if (categorias) return categorias;
    if (!estado?.credenciais?.apiKey) return CATEGORIAS_PADRAO; // sem API key: lista fixa (não guarda: tenta de novo depois)
    try { categorias = await api('categorias'); } catch { categorias = CATEGORIAS_PADRAO; }
    if (!categorias.length) categorias = CATEGORIAS_PADRAO;
    return categorias;
  }
  const opcoesCategoria = (sel) => (categorias || CATEGORIAS_PADRAO).map((c) => `<option value="${esc(c.id)}"${String(sel) === String(c.id) ? ' selected' : ''}>${esc(c.nome)}</option>`).join('');
  const tagsDe = (txt) => String(txt || '').split(',').map((t) => t.trim()).filter(Boolean);
  const tamTags = (tags) => tags.reduce((s, x) => s + x.length + (/\s/.test(x) ? 2 : 0), 0) + Math.max(0, tags.length - 1);
  const bytesUtf8 = (s) => new TextEncoder().encode(s).length;
  /** contadores "12/100" ao lado dos campos (data-de = id do campo; data-bytes / data-tags = jeito de contar) */
  function atualizarContadores(raiz = document) {
    raiz.querySelectorAll('.yt-contador').forEach((c) => {
      const campo = document.getElementById(c.dataset.de); if (!campo) return;
      const v = campo.value, max = +c.dataset.max;
      const n = c.dataset.tags ? tamTags(tagsDe(v)) : c.dataset.bytes ? bytesUtf8(v) : [...v].length;
      c.textContent = `${n.toLocaleString('pt-BR')}/${max.toLocaleString('pt-BR')}`;
      c.classList.toggle('estourou', n > max);
    });
  }
  document.addEventListener('input', (e) => { if (e.target.closest('#tela-youtube, #m-yt-seo')) atualizarContadores(); });
  const isoParaLocal = (iso) => { if (!iso) return ''; const d = new Date(iso); if (isNaN(d)) return ''; const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  const localParaIso = (v) => (v ? new Date(v).toISOString() : null);
  const fmtData = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
  const tamanhoArq = (b) => (b >= 1e9 ? (b / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' GB' : (b / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB');
  /** lê uma resposta NDJSON ao vivo (etapa/texto/fim/erro) */
  async function aoVivo(caminho, corpo, aoEvento, sinal) {
    const r = await fetch('/api/youtube/' + caminho, { method: 'POST', signal: sinal, headers: { 'X-Volktra-Sessao': SESSAO, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    if (!r.ok) { const d = await r.json().catch(() => ({})); throw Object.assign(new Error(d.erro || 'Erro ' + r.status), d); }
    const leitor = r.body.getReader(), dec = new TextDecoder();
    let resto = '';
    for (;;) {
      const { value, done } = await leitor.read();
      if (done) break;
      resto += dec.decode(value, { stream: true });
      const linhas = resto.split('\n'); resto = linhas.pop();
      for (const l of linhas) if (l.trim()) { const ev = JSON.parse(l); if (ev.tipo === 'erro') throw new Error(ev.erro); aoEvento(ev); }
    }
  }
  const modeloAtual = () => (typeof MODELO !== 'undefined' ? MODELO : '');

  /* ---------- janela de sugestões do Claude (3 opções de título/descrição/tags) ---------- */
  const SG = (() => {
    const m = (s) => document.querySelector('#m-yt-sugestoes ' + s);
    const janela = () => document.querySelector('#m-yt-sugestoes');
    let pedido = null, aoUsar = null, rota = null, corpoBase = null, opcoes = [];
    function estado(st, rot) { const s = m('#ysg-status'); s.className = 'status ' + st; s.textContent = rot; }
    /** abrir({ rota: 'uploads/<id>/sugerir' | 'seo/sugerir', corpo, aoUsar(opcao) }) */
    function abrir(o) {
      if (pedido) { janela().classList.remove('escondido'); return; }
      rota = o.rota; corpoBase = o.corpo || {}; aoUsar = o.aoUsar; opcoes = [];
      estado('aguardando', 'Pronto');
      m('#ysg-etapa').textContent = o.dica || 'O Claude lê o contexto do vídeo e sugere 3 opções. Você escolhe e ainda pode editar antes de salvar.';
      m('#ysg-pedido').classList.remove('escondido');
      ['#ysg-texto', '#ysg-erro'].forEach((s) => m(s).classList.add('escondido'));
      m('#ysg-opcoes').innerHTML = '';
      janela().classList.remove('escondido');
      m('#ysg-extra').focus();
    }
    async function gerar() {
      m('#ysg-pedido').classList.add('escondido'); m('#ysg-erro').classList.add('escondido'); m('#ysg-opcoes').innerHTML = '';
      const t = m('#ysg-texto'); t.textContent = ''; t.classList.remove('escondido'); t.classList.add('escrevendo');
      estado('editando', 'Escrevendo');
      pedido = new AbortController();
      let bruto = '';
      try {
        await aoVivo(rota, { ...corpoBase, pedido: m('#ysg-extra').value, modelo: modeloAtual() }, (ev) => {
          if (ev.tipo === 'etapa') m('#ysg-etapa').textContent = ev.txt;
          if (ev.tipo === 'texto') { bruto += ev.delta; t.textContent = bruto.slice(-600); t.scrollTop = t.scrollHeight; }
          if (ev.tipo === 'fim') opcoes = ev.opcoes || [];
        }, pedido.signal);
        t.classList.add('escondido');
        estado('pronto', 'Pronto');
        m('#ysg-etapa').textContent = 'Escolha uma opção (dá para editar depois). São sugestões: confira antes de publicar.';
        m('#ysg-opcoes').innerHTML = opcoes.map((o, i) => `<div class="ysg-opcao"><b>${esc(o.titulo)}</b><small>${[...o.titulo].length}/100</small>
          <p>${esc(o.descricao)}</p><div class="ysg-tags">${o.tags.map((x) => `<span>${esc(x)}</span>`).join('')}</div>
          <button class="botao" data-i="${i}">Usar esta</button></div>`).join('') || '<div class="yt-msg erro">O Claude não devolveu opções. Tente de novo.</div>';
      } catch (e) {
        t.classList.add('escondido');
        if (e.name === 'AbortError') { estado('aguardando', 'Cancelado'); } else { estado('erro', 'Erro'); m('#ysg-erro').textContent = e.message; m('#ysg-erro').classList.remove('escondido'); }
        m('#ysg-pedido').classList.remove('escondido');
      } finally { t.classList.remove('escrevendo'); pedido = null; }
    }
    function fechar() { if (pedido) pedido.abort(); janela().classList.add('escondido'); }
    function ligar() {
      m('#ysg-gerar').onclick = gerar;
      m('#ysg-extra').onkeydown = (e) => { if (e.key === 'Enter') gerar(); };
      m('#ysg-fechar').onclick = fechar;
      m('#ysg-opcoes').onclick = (e) => { const b = e.target.closest('button[data-i]'); if (!b) return; aoUsar?.(opcoes[+b.dataset.i]); fechar(); };
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !janela().classList.contains('escondido')) fechar(); });
    }
    return { abrir, ligar };
  })();

  /** botão "Dar permissão de X" quando o Google/servidor responde insufficientPermissions */
  function pedirPermissao(e, alvo, aoConcluir) {
    const canal = estado?.conexoes?.find((c) => c.id === e.conexaoId);
    if (!canal) return false;
    const nomes = { upload: 'upload', edicao: 'edição', analytics: 'métricas', receita: 'receita' };
    msg(alvo, 'erro', `${esc(e.message)} <button class="botao" style="padding:6px 12px;font-size:13px;margin-left:8px" id="perm-${esc(e.permissao)}">Dar permissão de ${nomes[e.permissao] || e.permissao}</button>`);
    q('#perm-' + e.permissao).onclick = () => conectar(canal.id, [...new Set([...canal.permissoes, e.permissao])], { alvo, aoConcluir });
    return true;
  }
  function opcoesCanais(sel, perm) {
    const ok = (estado?.conexoes || []).filter((c) => c.status === 'ok');
    if (!ok.length) return '<option value="">Nenhum canal conectado</option>';
    return ok.map((c) => `<option value="${esc(c.id)}"${c.id === sel ? ' selected' : ''}>${esc(c.titulo)}${perm && !c.permissoes.includes(perm) ? ' (falta permissão)' : ''}</option>`).join('');
  }

  /* =================== UPLOAD (fila local → YouTube) =================== */
  const U = (() => {
    let itens = [], assinatura = '', timer = null, canalPadrao = '';
    const thumbs = new Map(); // id → { nome, url }
    try { canalPadrao = localStorage.getItem('volktra-yt-canal-upload') || ''; } catch {}
    const ROT = { rascunho: 'Rascunho', 'na-fila': 'Na fila', enviando: 'Enviando', pausado: 'Pausado', thumb: 'Aplicando thumb', pronto: 'Enviado', erro: 'Erro' };
    const COR = { rascunho: 'aguardando', 'na-fila': 'na-fila', enviando: 'editando', pausado: 'aguardando', thumb: 'editando', pronto: 'pronto', erro: 'erro' };
    const pct = (it) => (it.tamanho ? Math.floor((it.enviado / it.tamanho) * 100) : 0);

    async function thumbUrl(it) {
      if (!it.thumb) return null;
      const c = thumbs.get(it.id);
      if (c?.nome === it.thumb) return c.url;
      try {
        const r = await fetch(`/api/youtube/uploads/${it.id}/thumb`, { headers: { 'X-Volktra-Sessao': SESSAO } });
        if (!r.ok) return null;
        const url = URL.createObjectURL(await r.blob());
        if (c) URL.revokeObjectURL(c.url);
        thumbs.set(it.id, { nome: it.thumb, url });
        return url;
      } catch { return null; }
    }
    function resumoPublicacao(m) {
      return m.publicacao === 'agendar' ? `Agendado para ${fmtData(m.publicarEm)}` : m.publicacao === 'publico' ? 'Público assim que subir' : m.publicacao === 'naoListado' ? 'Não listado' : 'Privado';
    }
    function cartao(it) {
      const m = it.meta, ed = it.editavel, id = it.id;
      const fid = (c) => `yu-${c}-${id}`;
      const acoes = [];
      if (['rascunho', 'erro'].includes(it.status) && !it.videoId) acoes.push(`<button class="botao" data-acao="enviar">${it.sessao ? '↻ Retomar envio' : it.erro && /expirou/.test(it.erro) ? 'Enviar de novo' : 'Enviar'}</button>`);
      if (it.status === 'erro' && it.videoId) acoes.push('<button class="botao" data-acao="enviar">↻ Tentar de novo</button>');
      if (it.status === 'pausado') acoes.push('<button class="botao" data-acao="enviar">▶ Retomar</button>');
      if (['na-fila', 'enviando'].includes(it.status)) acoes.push('<button class="botao fantasma" data-acao="pausar">⏸ Pausar</button>');
      if (it.status === 'pronto') acoes.push(`<a class="botao" href="https://studio.youtube.com/video/${esc(it.videoId)}/edit" target="_blank" rel="noopener">Abrir no Studio</a>`, '<button class="botao fantasma" data-acao="seo">Editar SEO</button>');
      acoes.push('<button class="botao fantasma" data-acao="thumb">Trocar thumb</button>', '<button class="botao fantasma" data-acao="abrir">Abrir na pasta</button>',
        `<button class="botao fantasma" data-acao="tirar">${it.status === 'pronto' ? 'Tirar da lista' : 'Tirar da fila'}</button>`);
      const progresso = it.sessao || ['enviando', 'pausado', 'thumb'].includes(it.status) || (it.status === 'erro' && it.enviado > 0)
        ? `<div class="yu-progresso"><div class="barra"><i style="width:${pct(it)}%"></i></div><span>${pct(it)}% · ${tamanhoArq(it.enviado)} de ${tamanhoArq(it.tamanho || 0)}</span></div>` : '';
      const corpo = ed ? `
        <div class="yu-form">
          <label class="cheio"><span class="rotulo">Título <span class="yt-contador" data-de="${fid('titulo')}" data-max="100"></span></span><input class="campo" id="${fid('titulo')}" data-campo="titulo" maxlength="100" value="${esc(m.titulo)}"></label>
          <label class="cheio"><span class="rotulo">Descrição <span class="yt-contador" data-de="${fid('descricao')}" data-max="5000" data-bytes="1"></span></span><textarea class="campo" id="${fid('descricao')}" data-campo="descricao" rows="4">${esc(m.descricao)}</textarea></label>
          <label class="cheio"><span class="rotulo">Tags (separadas por vírgula) <span class="yt-contador" data-de="${fid('tags')}" data-max="500" data-tags="1"></span></span><input class="campo" id="${fid('tags')}" data-campo="tags" value="${esc((m.tags || []).join(', '))}"></label>
          <label><span class="rotulo">Canal</span><select class="campo" data-campo="conexaoId">${opcoesCanais(it.conexaoId, 'upload')}</select></label>
          <label><span class="rotulo">Categoria</span><select class="campo" data-campo="categoriaId">${opcoesCategoria(m.categoriaId)}</select></label>
          <label><span class="rotulo">Idioma do vídeo</span><select class="campo" data-campo="idioma">${[['pt', 'Português'], ['en', 'Inglês'], ['es', 'Espanhol'], ['', 'Não informar']].map(([v, n]) => `<option value="${v}"${(m.idioma || '') === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
          <label><span class="rotulo">É feito para crianças?</span><select class="campo" data-campo="paraCriancas"><option value="false"${m.paraCriancas === false ? ' selected' : ''}>Não, não é para crianças</option><option value="true"${m.paraCriancas === true ? ' selected' : ''}>Sim, é feito para crianças</option></select></label>
          <label><span class="rotulo">Publicação</span><select class="campo" data-campo="publicacao">${[['privado', 'Privado'], ['naoListado', 'Não listado'], ['publico', 'Público assim que subir'], ['agendar', 'Agendar']].map(([v, n]) => `<option value="${v}"${m.publicacao === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
          <label class="${m.publicacao === 'agendar' ? '' : 'escondido'}" data-quando><span class="rotulo">Publicar em (seu horário)</span><input type="datetime-local" class="campo" data-campo="publicarEm" value="${isoParaLocal(m.publicarEm)}"></label>
        </div>` : `<div class="yu-resumo"><b>${esc(m.titulo)}</b><span>${esc(resumoPublicacao(m))} · ${esc((estado?.conexoes || []).find((c) => c.id === it.conexaoId)?.titulo || '')}</span>
          ${it.status !== 'pronto' && it.sessao ? '<small>O envio já começou: título, descrição e tags só mudam depois, na aba SEO.</small>' : ''}</div>`;
      return `<div class="bloco yu-item" data-id="${esc(id)}">
        <div class="yu-cab">
          <div class="yu-thumb" data-acao="thumb" title="Trocar a thumbnail (JPG/PNG, até 2 MB, 1280×720; maior é convertida)"><span>+ Thumb</span></div>
          <div class="yu-nome"><b title="${esc(it.arquivo)}">${esc(it.nome)}</b><small>${tamanhoArq(it.tamanho || 0)}${it.existe ? '' : ' · <span style="color:var(--vermelho)">arquivo não encontrado</span>'}</small>
            <span class="status ${COR[it.status]}">${ROT[it.status] || it.status}</span>${it.status === 'pronto' && it.meta.publicacao === 'agendar' ? ` <span class="status pronto">Programado ${esc(fmtData(it.meta.publicarEm))}</span>` : ''}</div>
          ${ed ? `<button class="botao fantasma yu-sugerir" data-acao="sugerir">${ic('sparkles')} Sugerir com Claude</button>` : ''}
        </div>
        ${progresso}
        ${it.erro ? `<div class="yt-msg erro" data-erro>${esc(it.erro)}</div>` : ''}
        ${it.aviso ? `<div class="yt-msg" style="color:var(--amarelo)">${esc(it.aviso)}</div>` : ''}
        ${corpo}
        <div class="yt-msg" id="yu-msg-${esc(id)}"></div>
        <div class="yu-acoes">${acoes.join('')}</div>
      </div>`;
    }
    async function desenhar(forcar = false) {
      const nova = itens.map((i) => [i.id, i.status, i.editavel, i.thumb, i.aviso, i.erro, i.videoId, i.sessao].join('|')).join(';');
      if (!forcar && nova === assinatura) {
        // só o andamento mudou: atualiza as barras sem redesenhar (não tira o foco de quem está digitando)
        for (const it of itens) {
          const el = q(`.yu-item[data-id="${it.id}"] .yu-progresso`); if (!el) continue;
          el.querySelector('i').style.width = pct(it) + '%';
          el.querySelector('span').textContent = `${pct(it)}% · ${tamanhoArq(it.enviado)} de ${tamanhoArq(it.tamanho || 0)}`;
        }
        return;
      }
      assinatura = nova;
      q('#yu-lista').innerHTML = itens.length ? itens.map(cartao).join('') : '<div class="bloco yt-vazio"><b>Fila vazia</b>Adicione vídeos pelos botões ou arraste para a área acima.</div>';
      atualizarContadores(q('#yu-lista'));
      for (const it of itens) thumbUrl(it).then((u) => { const el = q(`.yu-item[data-id="${it.id}"] .yu-thumb`); if (el && u) el.innerHTML = `<img src="${u}" alt="">`; });
    }
    async function carregar(forcar = false) {
      try {
        itens = (await api('uploads')).itens;
        await desenhar(forcar);
        clearTimeout(timer);
        if (itens.some((i) => ['na-fila', 'enviando', 'thumb'].includes(i.status))) timer = setTimeout(() => { if (document.querySelector('#yt-upload.ativa')) carregar(); }, 1500);
        else atualizarCota();
      } catch (e) { msg('#yu-msg', 'erro', esc(e.message)); }
    }
    function topo() {
      const sel = q('#yu-canal');
      const ok = (estado?.conexoes || []).filter((c) => c.status === 'ok');
      if (!ok.find((c) => c.id === canalPadrao)) canalPadrao = ok.find((c) => c.permissoes.includes('upload'))?.id || ok[0]?.id || '';
      sel.innerHTML = opcoesCanais(canalPadrao, 'upload');
      const c = ok.find((x) => x.id === canalPadrao);
      if (!ok.length) msg('#yu-msg', 'erro', 'Conecte um canal em Conexões para enviar vídeos. <a href="#" onclick="YT.irAba(\'conexoes\');return false" style="color:var(--verde)">Ir para Conexões</a>');
      else if (c && !c.permissoes.includes('upload')) pedirPermissao({ message: `O canal "${c.titulo}" ainda não deu permissão de upload.`, conexaoId: c.id, permissao: 'upload' }, '#yu-msg', () => { topo(); carregar(true); });
      else msg('#yu-msg', '', '');
    }
    async function salvarCampo(id, campo, valor) {
      const corpo = { [campo]: campo === 'tags' ? tagsDe(valor) : campo === 'paraCriancas' ? valor === 'true' : campo === 'publicarEm' ? localParaIso(valor) : valor };
      try { const it = await api('uploads/' + id, { metodo: 'PUT', corpo }); const i = itens.findIndex((x) => x.id === id); if (i >= 0) itens[i] = it; msg('#yu-msg-' + id, '', ''); }
      catch (e) { msg('#yu-msg-' + id, 'erro', esc(e.message)); }
    }
    async function salvarTudo(id) {
      const card = q(`.yu-item[data-id="${id}"]`); if (!card) return;
      const corpo = {};
      card.querySelectorAll('[data-campo]').forEach((el) => {
        const c = el.dataset.campo, v = el.value;
        corpo[c] = c === 'tags' ? tagsDe(v) : c === 'paraCriancas' ? v === 'true' : c === 'publicarEm' ? localParaIso(v) : v;
      });
      if (Object.keys(corpo).length) await api('uploads/' + id, { metodo: 'PUT', corpo });
    }
    async function adicionarPor(caminho, corpo, rotulo) {
      msg('#yu-msg', '', rotulo);
      try {
        const r = await api(caminho, { metodo: 'POST', corpo: { ...corpo, conexaoId: canalPadrao } });
        msg('#yu-msg', r.ids.length ? 'ok' : '', r.ids.length ? `${ic('check')} ${r.ids.length} vídeo(s) na fila como rascunho. Confira título e publicação e clique em Enviar.` : 'Nenhum vídeo escolhido.');
        await carregar(true);
      } catch (e) { msg('#yu-msg', 'erro', esc(e.message)); }
    }
    async function enviarArrastados(arqs) {
      for (const f of arqs) {
        msg('#yu-msg', '', `Copiando ${esc(f.name)}…`);
        const r = await fetch(`/api/youtube/uploads/arquivo?nome=${encodeURIComponent(f.name)}&conexaoId=${encodeURIComponent(canalPadrao)}`, { method: 'PUT', headers: { 'X-Volktra-Sessao': SESSAO }, body: f });
        if (!r.ok) { msg('#yu-msg', 'erro', esc((await r.json().catch(() => ({}))).erro || 'Falhou ao copiar ' + f.name)); return; }
      }
      msg('#yu-msg', 'ok', `${ic('check')} ${arqs.length} vídeo(s) na fila como rascunho.`);
      carregar(true);
    }
    /* janela "Dos meus vídeos" */
    async function abrirProjetos() {
      const j = document.querySelector('#m-yt-projetos'), lista = j.querySelector('#yup-lista');
      lista.innerHTML = 'Carregando…'; j.classList.remove('escondido');
      try {
        const ps = await api('uploads/projetos');
        lista.innerHTML = ps.length ? ps.map((p) => `<label class="yu-proj"><input type="checkbox" value="${esc(p.id)}"><span><b>${esc(p.titulo)}</b><small>${p.orientacao === 'horizontal' ? 'Horizontal 16:9' : 'Vertical 9:16 (Shorts)'} · ${tamanhoArq(p.tamanho)} · ${fmtData(p.em)}</small></span></label>`).join('')
          : '<div class="yt-vazio"><b>Nenhum vídeo pronto</b>Os vídeos editados (video_editado.mp4) aparecem aqui.</div>';
      } catch (e) { lista.innerHTML = `<div class="yt-msg erro">${esc(e.message)}</div>`; }
    }
    async function aoClicar(ev) {
      const b = ev.target.closest('[data-acao]'); if (!b) return;
      const card = b.closest('.yu-item'), id = card.dataset.id, it = itens.find((x) => x.id === id);
      const alvo = '#yu-msg-' + id;
      try {
        if (b.dataset.acao === 'enviar') {
          if (it.editavel) await salvarTudo(id);
          const custo = it.sessao || it.videoId ? '' : `\n\nVai gastar ${it.thumb ? '1.650' : '1.600'} créditos da sua cota.`;
          if (!it.sessao && !it.videoId && !confirm(`Enviar "${it.meta.titulo}" para o YouTube?${custo}`)) return;
          await api(`uploads/${id}/enfileirar`, { metodo: 'POST' });
          await carregar(true);
        }
        if (b.dataset.acao === 'pausar') { await api(`uploads/${id}/pausar`, { metodo: 'POST' }); setTimeout(() => carregar(true), 400); }
        if (b.dataset.acao === 'abrir') await api(`uploads/${id}/abrir`, { metodo: 'POST' });
        if (b.dataset.acao === 'thumb') { msg(alvo, '', 'Escolha a imagem na janela do Windows (pode estar atrás desta janela)…'); await api(`uploads/${id}/thumb-escolher`, { metodo: 'POST' }); msg(alvo, '', ''); await carregar(true); }
        if (b.dataset.acao === 'tirar') {
          if (it.status !== 'pronto' && !confirm(`Tirar "${it.meta.titulo}" da fila?${it.sessao ? '\n\nO envio que já começou é perdido (os créditos gastos não voltam).' : ''}\nO arquivo do vídeo não é apagado.`)) return;
          await api('uploads/' + id, { metodo: 'DELETE' }); await carregar(true);
        }
        if (b.dataset.acao === 'seo') { abaEscolhida = true; irAba('seo'); S.editarPorId(it.conexaoId, it.videoId); }
        if (b.dataset.acao === 'sugerir') {
          await salvarTudo(id);
          SG.abrir({ rota: `uploads/${id}/sugerir`, corpo: {}, dica: it.meta.projeto ? 'O Claude lê o roteiro e a fala do vídeo (do projeto) e sugere 3 opções.' : 'O Claude usa o nome do arquivo e o que você já escreveu. Dica: escreva no campo abaixo do que o vídeo fala.',
            aoUsar: (o) => {
              const c = q(`.yu-item[data-id="${id}"]`);
              c.querySelector('[data-campo="titulo"]').value = o.titulo;
              c.querySelector('[data-campo="descricao"]').value = o.descricao;
              c.querySelector('[data-campo="tags"]').value = o.tags.join(', ');
              atualizarContadores(c);
              salvarTudo(id).catch((e) => msg(alvo, 'erro', esc(e.message)));
            } });
        }
      } catch (e) {
        if (e.codigo === 'insufficientPermissions' && pedirPermissao(e, alvo, () => carregar(true))) return;
        msg(alvo, 'erro', esc(e.message));
      }
    }
    function ligar() {
      q('#yu-canal').onchange = (e) => { canalPadrao = e.target.value; try { localStorage.setItem('volktra-yt-canal-upload', canalPadrao); } catch {} topo(); };
      q('#yu-arquivos').onclick = () => adicionarPor('uploads/escolher', { modo: 'arquivos' }, 'Escolha os vídeos na janela do Windows (pode estar atrás desta janela)…');
      q('#yu-pasta').onclick = () => adicionarPor('uploads/escolher', { modo: 'pasta' }, 'Escolha a pasta na janela do Windows (pode estar atrás desta janela)…');
      q('#yu-projetos').onclick = abrirProjetos;
      const z = q('#yu-soltar');
      z.ondragover = (e) => { e.preventDefault(); z.classList.add('por-cima'); };
      z.ondragleave = () => z.classList.remove('por-cima');
      z.ondrop = (e) => { e.preventDefault(); z.classList.remove('por-cima'); const a = [...e.dataTransfer.files].filter((f) => /\.(mp4|mov|mkv|webm|avi|m4v)$/i.test(f.name)); if (a.length) enviarArrastados(a); };
      z.onclick = () => q('#yu-arquivos').click();
      const l = q('#yu-lista');
      l.addEventListener('click', aoClicar);
      l.addEventListener('change', (e) => {
        const el = e.target.closest('[data-campo]'); if (!el) return;
        const id = el.closest('.yu-item').dataset.id;
        if (el.dataset.campo === 'publicacao') el.closest('.yu-form').querySelector('[data-quando]').classList.toggle('escondido', el.value !== 'agendar');
        salvarCampo(id, el.dataset.campo, el.value);
      });
      const j = document.querySelector('#m-yt-projetos');
      j.querySelector('#yup-cancelar').onclick = () => j.classList.add('escondido');
      j.querySelector('#yup-adicionar').onclick = async () => {
        const ids = [...j.querySelectorAll('input:checked')].map((i) => i.value);
        j.classList.add('escondido');
        if (ids.length) adicionarPor('uploads/projetos', { ids }, 'Adicionando…');
      };
    }
    return { ligar, async abrir() { await carregarCategorias(); topo(); carregar(true); } };
  })();

  /* =================== SEO (vídeos já publicados) =================== */
  const S = (() => {
    let canal = '', videos = [], proxima = null, editando = null, pendente = null;
    const m = (s) => document.querySelector('#m-yt-seo ' + s);
    const janela = () => document.querySelector('#m-yt-seo');
    function selo(v) {
      if (v.agendadoPara && v.privacidade === 'private') return `<span class="status na-fila">Programado ${esc(fmtData(v.agendadoPara))}</span>`;
      return { public: '<span class="status pronto">Público</span>', unlisted: '<span class="status aguardando">Não listado</span>', private: '<span class="status enviando">Privado</span>' }[v.privacidade] || '';
    }
    function linhaVideo(v) {
      return `<div class="ys-video" data-id="${esc(v.id)}">
        ${v.thumb ? `<img src="${esc(v.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<div class="sem-foto"></div>'}
        <div class="info"><b>${esc(v.titulo)}</b><small>${selo(v)} ${v.views !== null ? v.views.toLocaleString('pt-BR') + ' views · ' : ''}${fmtData(v.publicadoEm)} · ${v.tags.length} tags</small></div>
        <button class="botao fantasma" data-acao="editar">Editar SEO</button>
      </div>`;
    }
    async function carregar(mais = false) {
      if (!canal) { q('#ys-lista').innerHTML = '<div class="bloco yt-vazio"><b>Nenhum canal conectado</b>Conecte um canal em Conexões.</div>'; return; }
      msg('#ys-msg', '', mais ? '' : 'Carregando os vídeos do canal…');
      try {
        const r = await api(`seo/videos?conexao=${encodeURIComponent(canal)}${mais && proxima ? '&pagina=' + encodeURIComponent(proxima) : ''}`);
        videos = mais ? [...videos, ...r.videos] : r.videos; proxima = r.proxima;
        q('#ys-lista').innerHTML = videos.length ? videos.map(linhaVideo).join('') : '<div class="bloco yt-vazio"><b>Nenhum vídeo neste canal</b></div>';
        q('#ys-mais').classList.toggle('escondido', !proxima);
        msg('#ys-msg', '', r.total !== null ? `${videos.length} de ${r.total} vídeos` : '');
        atualizarCota();
        if (pendente) { const p = pendente; pendente = null; editarPorId(p.conexao, p.videoId); }
      } catch (e) { if (!(e.codigo === 'insufficientPermissions' && pedirPermissao(e, '#ys-msg', () => carregar()))) msg('#ys-msg', 'erro', esc(e.message)); }
    }
    function abrirEditor(v) {
      editando = v;
      m('#yse-video').textContent = v.titulo;
      m('#yse-titulo').value = v.titulo; m('#yse-descricao').value = v.descricao; m('#yse-tags').value = v.tags.join(', ');
      m('#yse-categoria').innerHTML = opcoesCategoria(v.categoriaId);
      m('#yse-erro').classList.add('escondido');
      atualizarContadores(janela());
      janela().classList.remove('escondido');
    }
    function editarPorId(conexao, videoId) {
      if (conexao && conexao !== canal) { canal = conexao; q('#ys-canal').value = canal; pendente = { conexao, videoId }; return carregar(); }
      const v = videos.find((x) => x.id === videoId);
      if (v) abrirEditor(v); else { pendente = { conexao, videoId }; carregar(); }
    }
    async function salvar() {
      const corpo = { conexaoId: canal, titulo: m('#yse-titulo').value, descricao: m('#yse-descricao').value, tags: tagsDe(m('#yse-tags').value), categoriaId: m('#yse-categoria').value };
      if (!confirm('Salvar no YouTube? Gasta 51 créditos da cota (1 para reler o vídeo + 50 para salvar).')) return;
      const b = m('#yse-salvar'); b.disabled = true;
      try {
        const novo = await api('seo/videos/' + editando.id, { metodo: 'PUT', corpo });
        const i = videos.findIndex((x) => x.id === editando.id);
        videos[i] = { ...videos[i], ...novo, thumb: videos[i].thumb, views: videos[i].views, privacidade: videos[i].privacidade, agendadoPara: videos[i].agendadoPara, publicadoEm: videos[i].publicadoEm };
        q(`.ys-video[data-id="${editando.id}"]`).outerHTML = linhaVideo(videos[i]);
        janela().classList.add('escondido');
        msg('#ys-msg', 'ok', ic('check') + ' Salvo no YouTube.');
        atualizarCota();
      } catch (e) {
        if (e.codigo === 'insufficientPermissions') { janela().classList.add('escondido'); pedirPermissao(e, '#ys-msg', () => {}); }
        else { m('#yse-erro').textContent = e.message; m('#yse-erro').classList.remove('escondido'); }
      } finally { b.disabled = false; }
    }
    function ligar() {
      q('#ys-canal').onchange = (e) => { canal = e.target.value; carregar(); };
      q('#ys-recarregar').onclick = () => carregar();
      q('#ys-mais').onclick = () => carregar(true);
      q('#ys-lista').onclick = (e) => { const b = e.target.closest('[data-acao="editar"]'); if (b) abrirEditor(videos.find((v) => v.id === b.closest('.ys-video').dataset.id)); };
      m('#yse-cancelar').onclick = () => janela().classList.add('escondido');
      m('#yse-salvar').onclick = salvar;
      m('#yse-sugerir').onclick = () => SG.abrir({ rota: 'seo/sugerir', corpo: { contexto: { titulo: m('#yse-titulo').value, descricao: m('#yse-descricao').value, tags: tagsDe(m('#yse-tags').value), views: editando?.views } },
        aoUsar: (o) => { m('#yse-titulo').value = o.titulo; m('#yse-descricao').value = o.descricao; m('#yse-tags').value = o.tags.join(', '); atualizarContadores(janela()); } });
    }
    return {
      ligar, editarPorId,
      async abrir() {
        await carregarCategorias();
        const ok = (estado?.conexoes || []).filter((c) => c.status === 'ok');
        if (!ok.find((c) => c.id === canal)) canal = ok[0]?.id || '';
        q('#ys-canal').innerHTML = opcoesCanais(canal);
        if (!videos.length || pendente) carregar();
      },
    };
  })();

  /* =================== ENGAJAMENTO (comentários e respostas) =================== */
  // Responder custa 50 créditos e SEMPRE passa por confirm(). O Claude só escreve o rascunho no campo; quem envia é o usuário.
  const E = (() => {
    let canal = '', filtro = 'sem-resposta', itens = [], proxima = null, vistos = 0, sugerindo = null;
    const LIMITE = 10000;
    const tempo = (iso) => {
      if (!iso) return '';
      const s = (Date.now() - new Date(iso)) / 1000;
      if (s < 3600) return `há ${Math.max(1, Math.round(s / 60))} min`;
      if (s < 86400) return `há ${Math.round(s / 3600)} h`;
      if (s < 86400 * 30) { const d = Math.round(s / 86400); return `há ${d} dia${d > 1 ? 's' : ''}`; }
      return new Date(iso).toLocaleDateString('pt-BR');
    };
    const canalAtual = () => (estado?.conexoes || []).find((c) => c.id === canal);
    function comentario(c, eu, extra = '') {
      return `<div class="ye-com">
        ${c.foto ? `<img src="${esc(c.foto)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<div class="sem-foto"></div>'}
        <div class="corpo"><div class="ye-cab"><b class="${eu ? 'ye-eu' : ''}">${esc(c.autor)}${eu ? ' (você)' : ''}</b><span>${esc(tempo(c.em))}${c.editadoEm ? ' (editado)' : ''}</span>${c.curtidas ? `<span style="display:inline-flex;align-items:center;gap:3px">${ic('heart')} ${num(c.curtidas)}</span>` : ''}${extra}</div>
        <p class="ye-texto">${esc(c.texto)}</p></div></div>`;
    }
    function cartao(t) {
      const meuCanal = canalAtual()?.canalId;
      const resp = t.respostas.map((r) => comentario(r, r.autorCanal === meuCanal)).join('');
      const link = t.videoId ? `https://www.youtube.com/watch?v=${encodeURIComponent(t.videoId)}&lc=${encodeURIComponent(t.id)}` : '';
      const noVideo = t.videoId ? `<a href="${esc(link)}" target="_blank" rel="noopener" title="Abrir no YouTube">no vídeo: ${esc(t.video?.titulo || t.videoId)}</a>` : '';
      return `<div class="ye-item${t.respondiEu ? ' respondido' : ''}" data-id="${esc(t.id)}">
        ${comentario(t.comentario, t.meuComentario, noVideo)}
        ${resp ? `<div class="ye-respostas">${resp}</div>` : ''}
        <div class="ye-acoes">
          ${t.podeResponder ? '<button class="botao" data-acao="responder">Responder</button>' : '<small class="dica" style="margin:0">Este comentário não aceita respostas.</small>'}
          ${t.respostasOcultas ? `<button class="botao fantasma" data-acao="ver">Ver todas as ${num(t.totalRespostas)} respostas (1 crédito)</button>
            ${filtro === 'sem-resposta' ? '<small class="dica" style="margin:0">Pode já ter resposta sua entre as escondidas.</small>' : ''}` : ''}
          ${t.respondiEu ? `<span class="yt-selo ok">${ic('check')} Você já respondeu</span>` : ''}
        </div>
        <div class="ye-editor escondido">
          <label><span class="rotulo">Sua resposta <span class="yt-contador" data-de="ye-txt-${esc(t.id)}" data-max="${LIMITE}"></span></span>
            <textarea class="campo" id="ye-txt-${esc(t.id)}" rows="3" placeholder="Escreva sua resposta…"></textarea></label>
          <div class="linha">
            <input class="campo" data-campo="pedido" maxlength="400" placeholder="Opcional p/ o Claude: direcionamento (ex.: agradecer e dizer que a parte 2 sai sexta)">
            <button class="botao fantasma" data-acao="sugerir">${ic('sparkles')} Sugerir resposta</button>
          </div>
          <div class="linha" style="justify-content:flex-end">
            <small class="dica" data-campo="etapa" style="margin:0 auto 0 0"></small>
            <button class="botao fantasma" data-acao="cancelar">Cancelar</button>
            <button class="botao" data-acao="enviar">Enviar resposta (50 créditos)</button>
          </div>
          <div class="yt-msg" id="ye-msg-${esc(t.id)}"></div>
        </div>
      </div>`;
    }
    function desenhar() {
      q('#ye-lista').innerHTML = itens.length ? itens.map(cartao).join('')
        : `<div class="bloco yt-vazio"><b>${filtro === 'sem-resposta' ? 'Tudo respondido por aqui' : 'Nenhum comentário'}</b>${vistos ? `Olhei os ${num(vistos)} comentários mais recentes.` : ''}${proxima ? ' Clique em "Carregar mais" para ver os mais antigos.' : ''}</div>`;
      q('#ye-mais').classList.toggle('escondido', !proxima);
    }
    async function carregar(mais = false) {
      if (!canal) { q('#ye-lista').innerHTML = '<div class="bloco yt-vazio"><b>Nenhum canal conectado</b>Conecte um canal em Conexões.</div>'; q('#ye-mais').classList.add('escondido'); return; }
      msg('#ye-msg', '', mais ? 'Carregando mais…' : 'Carregando os comentários do canal…');
      try {
        const r = await api(`comentarios?conexao=${encodeURIComponent(canal)}&filtro=${filtro}${mais && proxima ? '&pagina=' + encodeURIComponent(proxima) : ''}`);
        itens = mais ? [...itens, ...r.itens] : r.itens; vistos = (mais ? vistos : 0) + r.vistos; proxima = r.proxima;
        desenhar();
        msg('#ye-msg', '', `${num(itens.length)} ${filtro === 'sem-resposta' ? 'sem resposta sua' : 'comentários'} (de ${num(vistos)} olhados)`);
        atualizarCota();
      } catch (e) { if (!(e.codigo === 'insufficientPermissions' && pedirPermissao(e, '#ye-msg', () => carregar()))) msg('#ye-msg', 'erro', esc(e.message)); }
    }
    const itemDe = (el) => itens.find((t) => t.id === el.closest('.ye-item').dataset.id);
    function trocarCartao(t) { const el = q(`.ye-item[data-id="${CSS.escape(t.id)}"]`); if (el) el.outerHTML = cartao(t); }

    async function verTodas(t) {
      try {
        const r = await api(`comentarios/${encodeURIComponent(t.id)}/respostas?conexao=${encodeURIComponent(canal)}`);
        t.respostas = r.respostas; t.respostasOcultas = 0; t.respondiEu = r.respondiEu;
        trocarCartao(t); atualizarCota();
      } catch (e) { msg('#ye-msg', 'erro', esc(e.message)); }
    }
    async function sugerir(el, t) {
      if (sugerindo) { sugerindo.abort(); return; }
      const ed = el.closest('.ye-editor'), txt = ed.querySelector('textarea'), etapa = ed.querySelector('[data-campo="etapa"]'), b = ed.querySelector('[data-acao="sugerir"]');
      sugerindo = new AbortController();
      const antes = txt.value; let bruto = '';
      b.textContent = '■ Parar'; txt.classList.add('escrevendo'); txt.readOnly = true;
      msg('#ye-msg-' + t.id, '', '');
      try {
        await aoVivo(`comentarios/${encodeURIComponent(t.id)}/sugerir`, { conexaoId: canal, pedido: ed.querySelector('[data-campo="pedido"]').value, modelo: modeloAtual() }, (ev) => {
          if (ev.tipo === 'etapa') etapa.textContent = ev.txt;
          if (ev.tipo === 'texto') { bruto += ev.delta; txt.value = bruto; }
          if (ev.tipo === 'fim') txt.value = ev.texto;
        }, sugerindo.signal);
        etapa.textContent = 'Rascunho do Claude: revise e edite antes de enviar.';
      } catch (e) {
        txt.value = antes;
        etapa.textContent = '';
        if (e.name !== 'AbortError') msg('#ye-msg-' + t.id, 'erro', esc(e.message));
      } finally { sugerindo = null; b.innerHTML = ic('sparkles') + ' Sugerir resposta'; txt.classList.remove('escrevendo'); txt.readOnly = false; atualizarContadores(ed); txt.focus(); }
    }
    async function enviar(el, t) {
      const ed = el.closest('.ye-editor'), txt = ed.querySelector('textarea'), alvo = '#ye-msg-' + t.id;
      if (sugerindo) return msg(alvo, 'erro', 'Espere o Claude terminar o rascunho (ou clique em Parar).');
      const texto = txt.value.trim();
      if (!texto) return msg(alvo, 'erro', 'Escreva a resposta antes de enviar.');
      if ([...texto].length > LIMITE) return msg(alvo, 'erro', `A resposta passou de ${num(LIMITE)} caracteres.`);
      const c = canalAtual();
      if (c && !c.permissoes.includes('edicao'))
        return pedirPermissao({ message: `O canal "${c.titulo}" ainda não deu permissão para comentar.`, conexaoId: c.id, permissao: 'edicao' }, alvo, () => {});
      let restam = '';
      try { const k = await api('cota'); restam = ` (restam ${num(k.restam)})`; } catch {}
      if (!confirm(`Enviar esta resposta para ${t.comentario.autor} no YouTube, como "${c?.titulo || 'seu canal'}"?\n\n"${texto.slice(0, 600)}${texto.length > 600 ? '…' : ''}"\n\nGasta 50 créditos da cota${restam}. Depois de enviada, ela fica pública.`)) return;
      const b = ed.querySelector('[data-acao="enviar"]'); b.disabled = true; b.textContent = 'Enviando…';
      try {
        const r = await api(`comentarios/${encodeURIComponent(t.id)}/responder`, { metodo: 'POST', corpo: { conexaoId: canal, texto, confirmado: true } });
        t.respostas.push(r.resposta); t.totalRespostas++; t.respondiEu = true;
        trocarCartao(t);
        msg('#ye-msg', 'ok', `${ic('check')} Resposta enviada para ${esc(t.comentario.autor)}.`);
        atualizarCota();
      } catch (e) {
        b.disabled = false; b.textContent = 'Enviar resposta (50 créditos)';
        if (!(e.codigo === 'insufficientPermissions' && pedirPermissao(e, alvo, () => {}))) msg(alvo, 'erro', esc(e.message));
      }
    }
    function ligar() {
      q('#ye-canal').onchange = (e) => { canal = e.target.value; try { localStorage.setItem('volktra-yt-canal-coment', canal); } catch {} carregar(); };
      q('#ye-filtro').onchange = (e) => { filtro = e.target.value; carregar(); };
      q('#ye-recarregar').onclick = () => carregar();
      q('#ye-mais').onclick = () => carregar(true);
      q('#ye-lista').onclick = (e) => {
        const b = e.target.closest('button[data-acao]'); if (!b) return;
        const t = itemDe(b); if (!t) return;
        const ed = b.closest('.ye-item').querySelector('.ye-editor');
        if (b.dataset.acao === 'responder') { ed.classList.remove('escondido'); atualizarContadores(ed); ed.querySelector('textarea').focus(); }
        if (b.dataset.acao === 'cancelar') { if (sugerindo) sugerindo.abort(); ed.classList.add('escondido'); }
        if (b.dataset.acao === 'ver') verTodas(t);
        if (b.dataset.acao === 'sugerir') sugerir(b, t);
        if (b.dataset.acao === 'enviar') enviar(b, t);
      };
    }
    return {
      ligar,
      abrir() {
        const ok = (estado?.conexoes || []).filter((c) => c.status === 'ok');
        if (!canal) { try { canal = localStorage.getItem('volktra-yt-canal-coment') || ''; } catch {} }
        if (!ok.find((c) => c.id === canal)) canal = ok[0]?.id || '';
        q('#ye-canal').innerHTML = opcoesCanais(canal, 'edicao');
        if (!itens.length) carregar();
      },
    };
  })();

  /* =================== LIVES (só transmissões ao vivo, das mais assistidas) =================== */
  const LV = (() => {
    let tipo = 'agora', ultimo = null;
    const mil = (n) => (n === null || n === undefined ? '—' : n >= 1e6 ? (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi' : n >= 1e3 ? (n / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : num(n));
    const ha = (iso) => { if (!iso) return ''; const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `há ${Math.floor(m / 1440)} dia(s)`; };
    const quando = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
    const dur = (s) => (s ? (s >= 3600 ? `${Math.floor(s / 3600)}h${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}` : `${Math.floor(s / 60)} min`) : '');
    function card(v, i) {
      const link = `https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`;
      const destaque = v.estado === 'ao-vivo'
        ? `<div class="yl-audiencia"><b>${mil(v.assistindo)}</b> assistindo agora</div><div class="yi-nums">começou ${ha(v.iniciouEm)} · ${mil(v.views)} views</div>`
        : v.estado === 'encerrada'
          ? `<div class="yl-audiencia fria"><b>${mil(v.views)}</b> views</div><div class="yi-nums">${dur(v.duracaoS)} de live · terminou ${ha(v.terminouEm)}</div>`
          : `<div class="yl-audiencia fria"><b>${quando(v.programadaPara)}</b></div><div class="yi-nums">começa ${v.programadaPara ? 'em ' + quando(v.programadaPara) : 'em breve'}</div>`;
      return `<div class="yi-card yl-card" data-id="${esc(v.id)}">
        <a class="yi-thumb" href="${esc(link)}" target="_blank" rel="noopener" title="Abrir no YouTube">
          ${v.thumb ? `<img src="${esc(v.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
          <span class="yl-pos">#${i + 1}</span>
          ${v.estado === 'ao-vivo' ? '<span class="yl-aovivo"><i></i>AO VIVO</span>' : v.estado === 'programada' ? '<span class="yl-prog">PROGRAMADA</span>' : ''}
        </a>
        <div class="yi-corpo">
          <div class="yi-titulo" title="${esc(v.titulo)}">${esc(v.titulo)}</div>
          <div class="yi-canal">${v.avatarCanal ? `<img src="${esc(v.avatarCanal)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}${esc(v.canal)} · ${v.inscritos === null ? 'inscritos ocultos' : mil(v.inscritos) + ' inscritos'}</div>
          ${destaque}
          <div class="yi-acoes"><a href="${esc(link)}" target="_blank" rel="noopener">Abrir no YouTube</a><button data-acao="copiar" data-link="${esc(link)}">Copiar link</button><button data-acao="clonar-ideia" title="Levar o tema desta live para o Roteiro ou o Vídeo animado (a SUA versão)">${ic('lightbulb')} Clonar ideia</button></div>
        </div>
      </div>`;
    }
    function status(html, erro = false) { const s = q('#yl-status'); s.className = 'yi-status' + (erro ? ' erro' : ''); s.innerHTML = html; }
    async function buscar(forcar = false) {
      const corpo = { q: q('#yl-q').value, tipo, idioma: q('#yl-idioma').value, regiao: q('#yl-regiao').value, forcar };
      if (!corpo.q.trim()) { q('#yl-q').focus(); return status('Escreva o jogo ou assunto (ex.: gta 6).', true); }
      const b = q('#yl-buscar'); b.disabled = true; status('Procurando as lives…');
      try {
        const r = ultimo = await api('lives/buscar', { metodo: 'POST', corpo });
        q('#yl-grade').innerHTML = r.itens.length ? r.itens.map(card).join('')
          : `<div class="bloco yt-vazio"><b>${tipo === 'agora' ? 'Ninguém ao vivo com esse assunto agora' : 'Nenhuma live encontrada'}</b>${tipo === 'agora' ? 'Tente "Encerradas" para ver as que mais bombaram, ou outro termo.' : 'Tente outro termo ou tire o filtro de idioma/região.'}</div>`;
        const quandoTxt = new Date(r.buscadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        status(`<b>${r.itens.length}</b> live(s)${r.totalAoVivo ? ` · <b>${mil(r.totalAoVivo)}</b> pessoas assistindo somando todas` : ''} · ${r.doCache ? `do cache das ${quandoTxt} (grátis) · <a href="#" id="yl-forcar">atualizar agora (~102 créditos)</a>` : `buscado às ${quandoTxt} · ${num(r.creditos)} créditos`}`);
        q('#yl-forcar')?.addEventListener('click', (e) => { e.preventDefault(); buscar(true); });
        atualizarCota();
      } catch (e) { status(esc(e.message), true); }
      finally { b.disabled = false; }
    }
    function ligar() {
      q('#yl-buscar').onclick = () => buscar();
      q('#yl-q').onkeydown = (e) => { if (e.key === 'Enter') buscar(); };
      q('#yl-tipo').onclick = (e) => {
        const c = e.target.closest('.chip[data-tipo]'); if (!c) return;
        tipo = c.dataset.tipo; q('#yl-tipo').querySelectorAll('.chip').forEach((x) => x.classList.toggle('sel', x === c));
        if (q('#yl-q').value.trim()) buscar();
      };
      q('#yl-grade').onclick = async (e) => {
        const ci = e.target.closest('[data-acao="clonar-ideia"]');
        if (ci) { const v = ultimo?.itens.find((x) => x.id === ci.closest('.yi-card').dataset.id); if (v) CL.ideia({ ...v, live: true }); return; }
        const b = e.target.closest('[data-acao="copiar"]'); if (!b) return;
        try { await navigator.clipboard.writeText(b.dataset.link); b.innerHTML = 'Copiado ' + ic('check'); setTimeout(() => (b.textContent = 'Copiar link'), 1500); } catch {}
      };
    }
    return { ligar, abrir() { if (!estado?.credenciais?.apiKey) status('Cadastre a API key em Conexões para buscar lives.', true); setTimeout(() => q('#yl-q').focus(), 50); } };
  })();

  /* ---------- janela "O que está funcionando?" (análise do canal com o Claude, aba Painel) ---------- */
  const AC = (() => {
    const m = (s) => document.querySelector('#m-yt-analise ' + s);
    const janela = () => document.querySelector('#m-yt-analise');
    let pedindo = null, texto = '';
    function estadoTag(st, rot) { const s = m('#ya-status'); s.className = 'status ' + st; s.textContent = rot; }
    // markdown simples: ## título, - tópico, 1. item, **negrito**
    function md(t) {
      const linha = (x) => esc(x).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
      let html = '', lista = null;
      const fecha = () => { if (lista) { html += `</${lista}>`; lista = null; } };
      for (const bruta of String(t).split('\n')) {
        const l = bruta.trimEnd();
        let mm;
        if ((mm = /^#{1,4}\s+(.*)$/.exec(l))) { fecha(); html += `<h3>${linha(mm[1])}</h3>`; }
        else if ((mm = /^\s*[-*•]\s+(.*)$/.exec(l))) { if (lista !== 'ul') { fecha(); html += '<ul>'; lista = 'ul'; } html += `<li>${linha(mm[1])}</li>`; }
        else if ((mm = /^\s*\d+[.)]\s+(.*)$/.exec(l))) { if (lista !== 'ol') { fecha(); html += '<ol>'; lista = 'ol'; } html += `<li>${linha(mm[1])}</li>`; }
        else if (!l.trim()) fecha();
        else { fecha(); html += `<p>${linha(l)}</p>`; }
      }
      fecha();
      return html;
    }
    function periodo() {
      const sel = document.querySelector('#ypn-periodos .chip.sel')?.dataset.dias || '28';
      if (sel === 'custom' && q('#ypn-de').value && q('#ypn-ate').value) return { de: q('#ypn-de').value, ate: q('#ypn-ate').value, rot: `${q('#ypn-de').value.split('-').reverse().join('/')} a ${q('#ypn-ate').value.split('-').reverse().join('/')}` };
      const dias = sel === 'custom' ? 28 : +sel;
      return { dias, rot: `últimos ${dias} dias` };
    }
    function abrir() {
      if (pedindo) { janela().classList.remove('escondido'); return; }
      const canais = (estado?.conexoes || []).filter((c) => c.status === 'ok');
      if (!canais.length) { msg('#ypn-msg', 'erro', 'Conecte um canal (aba Conexões) para analisar.'); return; }
      m('#ya-canal').innerHTML = canais.map((c) => `<option value="${esc(c.id)}">${esc(c.titulo)}${c.permissoes.includes('analytics') ? '' : ' (falta permissão de métricas)'}</option>`).join('');
      m('#ya-canal').classList.toggle('escondido', canais.length < 2);
      estadoTag('aguardando', 'Pronto');
      m('#ya-etapa').textContent = `O Claude lê as métricas de ${periodo().rot} (vídeos que mais renderam, últimos uploads, fontes de tráfego) e mostra padrões, o que melhorar e ideias de próximos vídeos. Nada muda no canal.`;
      m('#ya-pedido').classList.remove('escondido');
      ['#ya-texto', '#ya-erro', '#ya-copiar', '#ya-de-novo'].forEach((s) => m(s).classList.add('escondido'));
      if (!texto) m('#ya-resultado').classList.add('escondido');
      else { m('#ya-copiar').classList.remove('escondido'); m('#ya-pedido').classList.add('escondido'); m('#ya-de-novo').classList.remove('escondido'); }
      janela().classList.remove('escondido');
    }
    async function gerar() {
      const conexaoId = m('#ya-canal').value;
      m('#ya-pedido').classList.add('escondido'); m('#ya-erro').classList.add('escondido'); m('#ya-resultado').classList.add('escondido');
      ['#ya-copiar', '#ya-de-novo'].forEach((s) => m(s).classList.add('escondido'));
      const t = m('#ya-texto'); t.textContent = ''; t.classList.remove('escondido'); t.classList.add('escrevendo');
      estadoTag('editando', 'Analisando'); m('#ya-etapa').textContent = 'Juntando as métricas do canal (vídeos, uploads, tráfego)…';
      pedindo = new AbortController(); texto = '';
      const p = periodo();
      try {
        await aoVivo('painel/analise', { conexaoId, ...(p.de ? { de: p.de, ate: p.ate } : { dias: p.dias }), pedido: m('#ya-extra').value, modelo: modeloAtual() }, (ev) => {
          if (ev.tipo === 'etapa') m('#ya-etapa').textContent = ev.txt;
          if (ev.tipo === 'texto') { texto += ev.delta; t.textContent = texto; t.scrollTop = t.scrollHeight; }
          if (ev.tipo === 'fim') {
            texto = ev.texto;
            const b = ev.base || {};
            m('#ya-etapa').textContent = `${b.canal || ''} · ${(b.de || '').split('-').reverse().join('/')} a ${(b.ate || '').split('-').reverse().join('/')} · ${b.videos ?? 0} vídeos do período + ${b.ultimos ?? 0} últimos uploads. São sugestões: confira antes de seguir.`;
          }
        }, pedindo.signal);
        t.classList.add('escondido');
        m('#ya-resultado').innerHTML = md(texto); m('#ya-resultado').classList.remove('escondido'); m('#ya-resultado').scrollTop = 0;
        estadoTag('pronto', 'Pronto');
        ['#ya-copiar', '#ya-de-novo'].forEach((s) => m(s).classList.remove('escondido'));
        atualizarCota();
      } catch (e) {
        t.classList.add('escondido');
        if (e.name === 'AbortError') { estadoTag('aguardando', 'Cancelado'); m('#ya-etapa').textContent = 'Cancelado.'; }
        else if (e.codigo === 'insufficientPermissions') { fechar(); irAba('painel'); pedirPermissao(e, '#ypn-msg', () => PN.abrir()); return; }
        else { estadoTag('erro', 'Erro'); m('#ya-erro').textContent = e.message; m('#ya-erro').classList.remove('escondido'); }
        m('#ya-pedido').classList.remove('escondido');
      } finally { t.classList.remove('escrevendo'); pedindo = null; }
    }
    function fechar() { if (pedindo) pedindo.abort(); janela().classList.add('escondido'); }
    function ligar() {
      m('#ya-gerar').onclick = gerar;
      m('#ya-extra').onkeydown = (e) => { if (e.key === 'Enter') gerar(); };
      m('#ya-fechar').onclick = fechar;
      m('#ya-de-novo').onclick = () => { texto = ''; m('#ya-resultado').classList.add('escondido'); abrir(); };
      m('#ya-copiar').onclick = async () => { try { await navigator.clipboard.writeText(texto); m('#ya-copiar').innerHTML = 'Copiado ' + ic('check'); setTimeout(() => (m('#ya-copiar').textContent = 'Copiar'), 1500); } catch {} };
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !janela().classList.contains('escondido')) fechar(); });
      q('#ypn-analise').onclick = abrir;
    }
    return { ligar, abrir };
  })();

  /* ---------- CLONAR (Ideias e Lives) ----------
     💡 ideia: tema + números do vídeo → Roteiro ou Vídeo animado (a versão do usuário; nada é baixado)
     🧬 estilo: baixa o vídeo (Shorts inteiro; longo = só o começo) para o Importar biblioteca e o Claude cria um estilo de edição */
  const CL = (() => {
    const jan = () => document.querySelector('#m-yt-clonar');
    const m = (s) => document.querySelector('#m-yt-clonar ' + s);
    const curto = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + ' mi' : n >= 1e3 ? Math.round(n / 1e3) + ' mil' : String(n ?? 0));
    let atual = null;
    function textoDa(v) {
      const formato = v.live ? `live${v.duracaoS ? ` de ${Math.round(v.duracaoS / 60)} min` : ''}` : v.shorts ? 'Shorts' : v.duracaoS ? `vídeo de ${Math.max(1, Math.round(v.duracaoS / 60))} min` : 'vídeo';
      const nums = [v.views != null ? `${curto(v.views)} views` : '', v.viewsPorDia ? `${curto(Math.round(v.viewsPorDia))}/dia` : '', v.assistindo ? `${curto(v.assistindo)} assistindo ao vivo` : '',
        typeof v.outlier === 'number' ? `${v.outlier.toFixed(1).replace('.', ',')}x os inscritos do canal (outlier)` : ''].filter(Boolean).join(' · ');
      return [
        'Quero fazer a MINHA versão de uma ideia que está dando certo no YouTube — sem copiar o roteiro nem o título.',
        '',
        `Vídeo de referência: "${v.titulo}"`,
        `Canal: ${v.canal}${v.inscritos ? ` (${curto(v.inscritos)} inscritos)` : ''} · ${formato}${nums ? ' · ' + nums : ''}`,
        v.descricao ? `Descrição (trecho): ${String(v.descricao).replace(/\s+/g, ' ').slice(0, 280)}` : null,
        '',
        'Use o TEMA e o porquê de ter funcionado (curiosidade, promessa, conflito), mas com outro gancho nos primeiros segundos,',
        'outro título e o meu jeito de falar. Se tiver números ou fatos, eu confiro antes de postar.',
      ].filter((l) => l !== null).join('\n');
    }
    function ideia(v) {
      if (!v) return;
      atual = v;
      m('#ycl-sub').textContent = `${v.titulo} · ${v.canal}`;
      m('#ycl-texto').value = textoDa(v);
      jan().classList.remove('escondido');
    }
    const fechar = () => jan().classList.add('escondido');
    function ligar() {
      m('#ycl-cancelar').onclick = fechar;
      jan().onclick = (e) => { if (e.target === jan()) fechar(); };
      m('#ycl-roteiro').onclick = () => {
        const t = m('#ycl-texto').value.trim(); fechar();
        irPara('roteiro');
        const campo = document.querySelector('#r-ideia'); campo.value = t; campo.dispatchEvent(new Event('input'));
        const tipo = document.querySelector('#r-tipo'), dur = document.querySelector('#r-duracao');
        if (tipo) escolherUnico(tipo, 'fala');
        if (dur) escolherUnico(dur, atual?.shorts || (atual?.duracaoS && atual.duracaoS <= 180) ? '60' : '600');
        campo.focus(); campo.scrollIntoView({ behavior: 'smooth', block: 'center' });
      };
      m('#ycl-animado').onclick = () => {
        const t = m('#ycl-texto').value.trim(); fechar();
        irPara('animado');
        const tit = document.querySelector('#a-titulo'), rot = document.querySelector('#a-roteiro');
        if (tit && !tit.value.trim()) { tit.value = ('Minha versão: ' + (atual?.titulo || '')).slice(0, 80); tit.dispatchEvent(new Event('input')); }
        if (rot) { rot.value = t; rot.dispatchEvent(new Event('input')); rot.focus(); rot.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      };
    }
    async function estilo(v, botao) {
      if (!v) return;
      const longo = !v.shorts && v.duracaoS > 180;
      if (!confirm(`Clonar o ESTILO DE EDIÇÃO de "${v.titulo}"?\n\n`
        + `O app baixa ${longo ? 'os 2 primeiros minutos do vídeo' : 'o vídeo'} para o Importar biblioteca e o Claude estuda o jeito de editar `
        + '(ritmo, legenda, textos, zoom, transições) e cria um estilo novo para o Vídeo animado.\n\n'
        + 'É conteúdo de outra pessoa: só a forma de editar é aprendida (nada de logo, rosto, voz, música ou texto). Use o estilo nos SEUS vídeos.')) return;
      if (botao) { botao.disabled = true; botao.textContent = 'Começando…'; }
      const link = (v.shorts ? 'https://www.youtube.com/shorts/' : 'https://www.youtube.com/watch?v=') + encodeURIComponent(v.id);
      try {
        const r = await fetch('/api/estilos/de-link', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ link, titulo: v.titulo, canal: v.canal, ate: longo ? 120 : null, modelo: typeof MODELO === 'string' ? MODELO : '' }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.erro || (r.status === 404 ? 'O programa aberto é de uma versão anterior. Feche a janela, espere uns 30 segundos e abra de novo.' : 'Não consegui começar o download.'));
      } finally { if (botao) { botao.disabled = false; botao.innerHTML = ic('dna') + ' Clonar estilo'; } }
      irPara('biblioteca');
    }
    return { ideia, estilo, ligar };
  })();

  /* ---------- janela "Ideias parecidas" (Claude do usuário, resposta ao vivo) ---------- */
  const P = (() => {
    const m = (s) => document.querySelector('#m-yt-parecidas ' + s);
    const janela = () => document.querySelector('#m-yt-parecidas');
    let video = null, pedindo = null, texto = '';
    function estado(st, rot) { const s = m('#yp-status'); s.className = 'status ' + st; s.textContent = rot; }
    function abrir(v) {
      if (pedindo) { janela().classList.remove('escondido'); return; }
      video = v; texto = '';
      m('#yp-video').textContent = `${v.titulo} · ${v.canal}`;
      estado('aguardando', 'Pronto');
      m('#yp-pedido').classList.remove('escondido');
      ['#yp-texto', '#yp-erro', '#yp-copiar'].forEach((s) => m(s).classList.add('escondido'));
      m('#yp-etapa').textContent = 'O título, a descrição e os números deste vídeo vão para o seu Claude, que sugere 8 vídeos originais com o mesmo motivo de sucesso.';
      janela().classList.remove('escondido');
      m('#yp-extra').focus();
    }
    async function gerar() {
      m('#yp-pedido').classList.add('escondido');
      m('#yp-erro').classList.add('escondido');
      const t = m('#yp-texto'); t.textContent = ''; t.classList.remove('escondido'); t.classList.add('escrevendo');
      estado('editando', 'Escrevendo'); texto = '';
      pedindo = new AbortController();
      try {
        const r = await fetch('/api/youtube/ideias/parecidas', { method: 'POST', signal: pedindo.signal,
          headers: { 'X-Volktra-Sessao': SESSAO, 'Content-Type': 'application/json' },
          body: JSON.stringify({ videoId: video.id, extra: m('#yp-extra').value, modelo: typeof MODELO !== 'undefined' ? MODELO : '' }) });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erro || 'Erro ' + r.status);
        const leitor = r.body.getReader(), dec = new TextDecoder();
        let resto = '';
        for (;;) {
          const { value, done } = await leitor.read();
          if (done) break;
          resto += dec.decode(value, { stream: true });
          const linhas = resto.split('\n'); resto = linhas.pop();
          for (const l of linhas) {
            if (!l.trim()) continue;
            const ev = JSON.parse(l);
            if (ev.tipo === 'etapa') m('#yp-etapa').textContent = ev.txt;
            if (ev.tipo === 'texto') { texto += ev.delta; t.textContent = texto; t.scrollTop = t.scrollHeight; }
            if (ev.tipo === 'fim') { texto = ev.texto; t.textContent = texto; estado('pronto', 'Pronto'); m('#yp-etapa').textContent = 'Pronto. São sugestões: confira antes de usar.'; m('#yp-copiar').classList.remove('escondido'); }
            if (ev.tipo === 'erro') throw new Error(ev.erro);
          }
        }
      } catch (e) {
        if (e.name === 'AbortError') { estado('aguardando', 'Cancelado'); m('#yp-etapa').textContent = 'Cancelado.'; }
        else { estado('erro', 'Erro'); m('#yp-erro').textContent = e.message; m('#yp-erro').classList.remove('escondido'); }
        m('#yp-pedido').classList.remove('escondido');
      } finally { t.classList.remove('escrevendo'); pedindo = null; }
    }
    function fechar() { if (pedindo) pedindo.abort(); janela().classList.add('escondido'); }
    function ligar() {
      m('#yp-gerar').onclick = gerar;
      m('#yp-extra').onkeydown = (e) => { if (e.key === 'Enter') gerar(); };
      m('#yp-fechar').onclick = fechar;
      m('#yp-copiar').onclick = async () => { try { await navigator.clipboard.writeText(texto); m('#yp-copiar').innerHTML = 'Copiado ' + ic('check'); setTimeout(() => (m('#yp-copiar').textContent = 'Copiar'), 1500); } catch {} };
      janela().addEventListener('click', (e) => { if (e.target === janela() && !pedindo) fechar(); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !janela().classList.contains('escondido')) fechar(); });
    }
    return { abrir, ligar };
  })();

  let ligado = false;
  return {
    abrir() { if (!ligado) { ligar(); I.ligar(); P.ligar(); PN.ligar(); SG.ligar(); U.ligar(); S.ligar(); E.ligar(); AC.ligar(); LV.ligar(); CL.ligar(); ligado = true; } irAba(aba); carregar(); I.abrir(); },
    api, atualizarCota, irAba,
  };
})();
