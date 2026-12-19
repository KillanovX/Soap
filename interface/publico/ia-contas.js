// VolktraEditor (Soap) — Tela "Contas de IA" (Antigravity + Claude) e fila ordenável de fallback
// Carregado após o script principal do index.html (usa $, $$, esc, irPara, montarModelos).
window.IA = (() => {
  let dados = null;
  let arrastandoId = null;
  let loginTimer = null;
  let loginContaId = null;

  const fmtReset = (iso) => {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch { return ''; }
  };

  const opcoesHtml = (mapa, sel) => Object.entries(mapa || { '': 'Padrão da conta' })
    .map(([v, n]) => `<option value="${esc(v)}"${v === (sel || '') ? ' selected' : ''}>${esc(n)}</option>`)
    .join('');

  async function req(url, opts = {}) {
    const r = await fetch(url, {
      ...opts,
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (r.status === 404 && !j.erro) {
        throw new Error('O servidor em execução é anterior a esta tela. Feche completamente o VolktraEditor e abra de novo.');
      }
      throw new Error(j.erro || `Operação falhou (HTTP ${r.status}).`);
    }
    return j;
  }

  function msg(txt, tipo = '') {
    const el = $('#ia-msg');
    if (!el) return;
    el.textContent = txt || '';
    el.className = 'ia-msg' + (tipo ? ' ' + tipo : '');
  }

  async function carregar(atualizar = false) {
    try {
      dados = await req(`/api/ia/contas${atualizar ? '?atualizar=1' : ''}`);
      desenhar();
      if (typeof montarModelos === 'function') montarModelos(dados);
    } catch (e) {
      msg(e.message, 'erro');
    }
  }

  function renderCota(c) {
    if (c.provedor !== 'antigravity') return '';
    if (!c.conectado) return '';
    if (!c.cota) return '';
    if (c.cota.erro) return `<div class="ia-erro-txt">Cota indisponível: ${esc(c.cota.erro)}</div>`;
    const gemini = (c.cota.grupos || []).find((g) => /gemini/i.test(g.nome)) || c.cota.grupos?.[0];
    if (!gemini?.buckets?.length) return '';
    return `<div class="ia-cotas">${gemini.buckets.map((b) => {
      const pct = typeof b.restante === 'number' ? b.restante : 0;
      const cls = pct <= 15 ? 'critica' : pct <= 35 ? 'baixa' : '';
      const rot = b.janela === '5h' ? 'Limite 5 horas' : b.janela === 'weekly' ? 'Limite semanal' : b.nome;
      return `<div class="ia-cota-item">
        <div class="ia-cota-topo"><span>${esc(rot)}</span><b>${pct}%${b.resetEm ? ` · ${esc(fmtReset(b.resetEm))}` : ''}</b></div>
        <div class="ia-barra ${cls}"><div style="width:${Math.max(0, Math.min(100, pct))}%"></div></div>
      </div>`;
    }).join('')}</div>`;
  }

  function badgeStatus(c) {
    const agora = Date.now();
    if (c.esgotadaAte && c.esgotadaAte > agora) {
      const min = Math.max(1, Math.ceil((c.esgotadaAte - agora) / 60000));
      return `<span class="ia-badge warn">Em espera · ${min} min</span>`;
    }
    if (!c.conectado) return `<span class="ia-badge err">Desconectada</span>`;
    return `<span class="ia-badge ok">Conectada</span>`;
  }

  function desenhar() {
    if (!dados) return;
    const binAg = dados.binarios?.antigravity || {};
    const binCl = dados.binarios?.claude || {};
    $('#ia-stat-ag').innerHTML = binAg.instalado
      ? `<span class="ia-badge ok">v${esc(binAg.versao || 'ok')}</span>`
      : `<span class="ia-badge err">Não encontrado</span>`;
    $('#ia-stat-cl').innerHTML = binCl.instalado
      ? `<span class="ia-badge ok">v${esc((binCl.versao || 'ok').split(' ')[0])}</span>`
      : `<span class="ia-badge err">Não encontrado</span>`;
    const ativas = (dados.contas || []).filter((c) => c.ativa).length;
    $('#ia-stat-ativas').textContent = `${ativas} de ${(dados.contas || []).length}`;
    $('#ia-fallback').checked = dados.fallbackAutomatico !== false;

    const lista = $('#ia-lista');
    const contas = dados.contas || [];
    lista.innerHTML = contas.map((c, idx) => {
      const modelos = dados.modelos?.[c.provedor] || { '': 'Padrão da conta' };
      const esforcos = dados.esforcos?.[c.provedor] || { '': 'Padrão do modelo' };
      const provCls = c.provedor === 'antigravity' ? 'prov-ag' : 'prov-cl';
      const provNome = c.provedor === 'antigravity' ? 'Antigravity' : 'Claude Code';
      const emEspera = c.esgotadaAte && c.esgotadaAte > Date.now();
      return `<div class="ia-card ${c.ativa ? '' : 'inativa'}" draggable="true" data-id="${esc(c.id)}">
        <div class="ia-card-topo">
          <div class="ia-ordem-ctrl">
            <span class="ia-alca" title="Arraste para reordenar">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="2"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="18" r="2"/><circle cx="15" cy="18" r="2"/></svg>
            </span>
            <span class="ia-pos">${idx + 1}</span>
            <button type="button" class="ia-btn-ordem" data-acao="subir" ${idx === 0 ? 'disabled' : ''} title="Subir prioridade">↑</button>
            <button type="button" class="ia-btn-ordem" data-acao="descer" ${idx === contas.length - 1 ? 'disabled' : ''} title="Descer prioridade">↓</button>
          </div>
          <div class="ia-identidade">
            <div class="ia-nome-linha">
              <span class="ia-nome-txt">${esc(c.nome)}</span>
              <span class="ia-badge ${provCls}">${provNome}</span>
              ${c.padraoSistema ? '<span class="ia-badge">Sistema</span>' : ''}
              ${badgeStatus(c)}
            </div>
            <div class="ia-email-txt">${c.email ? esc(c.email) : (c.padraoSistema ? 'Sessão padrão deste computador' : 'Perfil isolado')}</div>
            ${c.ultimoErro && emEspera ? `<div class="ia-erro-txt">${esc(c.ultimoErro)}</div>` : ''}
          </div>
        </div>
        ${renderCota(c)}
        <div class="ia-card-grade">
          <div class="ia-campo-mini">
            <span>Modelo padrão no fallback</span>
            <select class="campo" data-campo="modelo">${opcoesHtml(modelos, c.modelo)}</select>
          </div>
          <div class="ia-campo-mini">
            <span>Esforço padrão</span>
            <select class="campo" data-campo="esforco">${opcoesHtml(esforcos, c.esforco)}</select>
          </div>
        </div>
        <div class="ia-card-acoes">
          ${emEspera ? `<button type="button" class="ia-btn-peq primario" data-acao="limpar-cooldown">Liberar agora</button>` : ''}
          <button type="button" class="ia-btn-peq" data-acao="toggle">${c.ativa ? 'Pausar na fila' : 'Ativar na fila'}</button>
          <button type="button" class="ia-btn-peq" data-acao="verificar">Verificar</button>
          ${c.provedor === 'antigravity' && c.conectado ? `<button type="button" class="ia-btn-peq" data-acao="cota">Atualizar cota</button>` : ''}
          <button type="button" class="ia-btn-peq primario" data-acao="login">${c.conectado ? 'Reconectar' : 'Conectar'}</button>
          ${contas.length > 1 ? `<button type="button" class="ia-btn-peq perigo" data-acao="excluir">Remover</button>` : ''}
        </div>
      </div>`;
    }).join('');

    vincularEventosCards();
  }

  async function salvarOrdem(ids) {
    try {
      await req('/api/ia/contas/ordem', { method: 'POST', body: JSON.stringify({ ordem: ids }) });
      msg('Ordem de fallback salva.', 'ok');
      await carregar(false);
    } catch (e) {
      msg(e.message, 'erro');
    }
  }

  function vincularEventosCards() {
    $$('.ia-card', $('#ia-lista')).forEach((card) => {
      const id = card.dataset.id;
      const conta = (dados.contas || []).find((x) => x.id === id);

      card.addEventListener('dragstart', (e) => {
        arrastandoId = id;
        card.classList.add('arrastando');
        e.dataTransfer.effectAllowed = 'move';
      });
      card.addEventListener('dragend', () => {
        arrastandoId = null;
        $$('.ia-card', $('#ia-lista')).forEach((c) => c.classList.remove('arrastando', 'alvo-soltar'));
      });
      card.addEventListener('dragover', (e) => {
        if (!arrastandoId || arrastandoId === id) return;
        e.preventDefault();
        card.classList.add('alvo-soltar');
      });
      card.addEventListener('dragleave', () => card.classList.remove('alvo-soltar'));
      card.addEventListener('drop', (e) => {
        e.preventDefault();
        card.classList.remove('alvo-soltar');
        if (!arrastandoId || arrastandoId === id) return;
        const ids = (dados.contas || []).map((x) => x.id);
        const de = ids.indexOf(arrastandoId);
        const para = ids.indexOf(id);
        if (de < 0 || para < 0) return;
        ids.splice(de, 1);
        ids.splice(para, 0, arrastandoId);
        salvarOrdem(ids);
      });

      card.querySelectorAll('select[data-campo]').forEach((sel) => {
        sel.onchange = async () => {
          try {
            await req(`/api/ia/contas/${encodeURIComponent(id)}`, {
              method: 'PUT',
              body: JSON.stringify({ [sel.dataset.campo]: sel.value }),
            });
            msg('Preferência da conta salva.', 'ok');
            await carregar(false);
          } catch (e) { msg(e.message, 'erro'); }
        };
      });

      card.querySelectorAll('[data-acao]').forEach((btn) => {
        btn.onclick = async () => {
          const acao = btn.dataset.acao;
          const ids = (dados.contas || []).map((x) => x.id);
          const idx = ids.indexOf(id);
          try {
            if (acao === 'subir' && idx > 0) {
              [ids[idx - 1], ids[idx]] = [ids[idx], ids[idx - 1]];
              return salvarOrdem(ids);
            }
            if (acao === 'descer' && idx >= 0 && idx < ids.length - 1) {
              [ids[idx], ids[idx + 1]] = [ids[idx + 1], ids[idx]];
              return salvarOrdem(ids);
            }
            if (acao === 'toggle') {
              await req(`/api/ia/contas/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ ativa: !conta.ativa }) });
              return carregar(false);
            }
            if (acao === 'limpar-cooldown') {
              await req(`/api/ia/contas/${encodeURIComponent(id)}/limpar-cooldown`, { method: 'POST' });
              msg('Conta liberada para uso.', 'ok');
              return carregar(false);
            }
            if (acao === 'verificar') {
              msg('Verificando conexão...');
              const st = await req(`/api/ia/contas/${encodeURIComponent(id)}/verificar`, { method: 'POST' });
              msg(st.conectado ? `Conta conectada${st.email ? ` (${st.email})` : ''}.` : (st.erro || 'Desconectada.'), st.conectado ? 'ok' : 'erro');
              return carregar(false);
            }
            if (acao === 'cota') {
              msg('Consultando cota...');
              const cota = await req(`/api/ia/contas/${encodeURIComponent(id)}/cota`);
              msg(cota?.erro ? cota.erro : 'Cota atualizada.', cota?.erro ? 'erro' : 'ok');
              return carregar(true);
            }
            if (acao === 'login') {
              return abrirModalLogin(conta);
            }
            if (acao === 'excluir') {
              if (!confirm(`Remover a conta "${conta.nome}"?${conta.padraoSistema ? '' : '\nOs dados de login isolados desta conta também serão apagados.'}`)) return;
              await req(`/api/ia/contas/${encodeURIComponent(id)}/excluir`, { method: 'DELETE' });
              msg('Conta removida.', 'ok');
              return carregar(false);
            }
          } catch (e) {
            msg(e.message, 'erro');
          }
        };
      });
    });
  }

  function abrirModalNova(provedor) {
    $('#ia-m-titulo').textContent = provedor === 'antigravity' ? 'Nova conta Antigravity' : 'Nova conta Claude Code';
    $('#ia-m-desc').textContent = provedor === 'antigravity'
      ? 'Cria um perfil isolado (OAuth e cota próprios). Sua conta pessoal do Antigravity não é afetada.'
      : 'Cria um perfil isolado com CLAUDE_CONFIG_DIR próprio para usar outra conta Claude Code.';
    $('#ia-m-nome').value = '';
    $('#ia-m-form').dataset.prov = provedor;
    $('#ia-m-form').classList.remove('escondido');
    $('#ia-m-login').classList.add('escondido');
    $('#ia-modal-bg').classList.remove('escondido');
    $('#ia-m-nome').focus();
  }

  async function abrirModalLogin(conta) {
    loginContaId = conta.id;
    $('#ia-m-titulo').textContent = `Conectar ${conta.nome}`;
    $('#ia-m-desc').textContent = conta.provedor === 'antigravity'
      ? 'Escolha abrir o login Google no navegador ou colar o código manualmente.'
      : 'Uma janela de terminal será aberta com o perfil isolado desta conta para concluir o login.';
    $('#ia-m-form').classList.add('escondido');
    $('#ia-m-login').classList.remove('escondido');
    $('#ia-m-modo-wrap').classList.toggle('escondido', conta.provedor !== 'antigravity');
    $('#ia-m-codigo-wrap').classList.add('escondido');
    $('#ia-m-estado').textContent = 'Pronto para iniciar o login.';
    $('#ia-m-url').classList.add('escondido');
    $('#ia-modal-bg').classList.remove('escondido');
  }

  function pararPollLogin() {
    if (loginTimer) { clearInterval(loginTimer); loginTimer = null; }
  }

  function fecharModal() {
    pararPollLogin();
    $('#ia-modal-bg').classList.add('escondido');
    loginContaId = null;
  }

  async function iniciarLogin(modo) {
    if (!loginContaId) return;
    try {
      $('#ia-m-estado').textContent = 'Iniciando login...';
      await req(`/api/ia/contas/${encodeURIComponent(loginContaId)}/login`, {
        method: 'POST',
        body: JSON.stringify({ modo }),
      });
      if (modo === 'codigo') $('#ia-m-codigo-wrap').classList.remove('escondido');
      pararPollLogin();
      loginTimer = setInterval(async () => {
        if (!loginContaId) return pararPollLogin();
        try {
          const st = await req(`/api/ia/contas/${encodeURIComponent(loginContaId)}/login`);
          if (st.url) {
            const a = $('#ia-m-url');
            a.href = st.url;
            a.textContent = 'Abrir link de login Google';
            a.classList.remove('escondido');
          }
          if (st.status === 'concluido') {
            pararPollLogin();
            $('#ia-m-estado').textContent = 'Conectada com sucesso.';
            msg('Conta conectada.', 'ok');
            await carregar(true);
            setTimeout(fecharModal, 700);
          } else if (st.status === 'erro') {
            pararPollLogin();
            $('#ia-m-estado').textContent = st.erro || 'Não foi possível conectar.';
          } else if (st.mensagem) {
            $('#ia-m-estado').textContent = st.modo === 'terminal'
              ? st.mensagem
              : 'Aguardando conclusão do login...';
          }
        } catch {}
      }, 1500);
    } catch (e) {
      $('#ia-m-estado').textContent = e.message;
    }
  }

  function vincularTela() {
    $('#ia-add-ag').onclick = () => abrirModalNova('antigravity');
    $('#ia-add-cl').onclick = () => abrirModalNova('claude');
    $('#ia-atualizar').onclick = () => { msg('Atualizando status e cotas...'); carregar(true).then(() => msg('Atualizado.', 'ok')); };
    $('#ia-fallback').onchange = async () => {
      try {
        await req('/api/ia/contas/ordem', { method: 'POST', body: JSON.stringify({ fallbackAutomatico: $('#ia-fallback').checked }) });
        msg($('#ia-fallback').checked ? 'Fallback automático ligado.' : 'Fallback automático desligado.', 'ok');
      } catch (e) { msg(e.message, 'erro'); }
    };
    $('#ia-m-fechar').onclick = fecharModal;
    $('#ia-modal-bg').onclick = (e) => { if (e.target.id === 'ia-modal-bg') fecharModal(); };
    $('#ia-m-criar').onclick = async () => {
      const provedor = $('#ia-m-form').dataset.prov || 'antigravity';
      const nome = $('#ia-m-nome').value.trim();
      const btn = $('#ia-m-criar');
      btn.disabled = true;
      try {
        const nova = await req('/api/ia/contas', { method: 'POST', body: JSON.stringify({ provedor, nome }) });
        await carregar(false);
        abrirModalLogin(nova);
      } catch (e) {
        msg(e.message, 'erro');
        alert(e.message);
      } finally {
        btn.disabled = false;
      }
    };
    $('#ia-m-btn-nav').onclick = () => iniciarLogin('navegador');
    $('#ia-m-btn-cod').onclick = () => iniciarLogin('codigo');
    $('#ia-m-enviar-cod').onclick = async () => {
      const codigo = $('#ia-m-codigo').value.trim();
      if (!codigo) return;
      try {
        await req(`/api/ia/contas/${encodeURIComponent(loginContaId)}/login-codigo`, { method: 'POST', body: JSON.stringify({ codigo }) });
        $('#ia-m-codigo').value = '';
        $('#ia-m-estado').textContent = 'Código enviado. Validando...';
      } catch (e) { $('#ia-m-estado').textContent = e.message; }
    };
  }

  vincularTela();

  return {
    abrir: () => carregar(false),
    atualizar: () => carregar(true),
  };
})();
