// =====================================================================================
// Soap — Frontend: Chaves API (Configurações), Roteiros Salvos e Gerar Narração
// =====================================================================================
(() => {
  const $ = (s, p = document) => p.querySelector(s);
  const $$ = (s, p = document) => [...p.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const apiJson = async (url, opt = {}) => {
    const r = await fetch(url, opt);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.erro || `Erro HTTP ${r.status}`);
    return d;
  };

  /* ==================== 1. CHAVES API EM CONFIGURAÇÕES ==================== */
  const CHAVES = {
    dados: null,
    async carregar() {
      const wrap = $('#cfg-chaves-wrap');
      if (!wrap) return;
      try {
        this.dados = await apiJson('/api/config/chaves');
        this.desenhar();
      } catch (e) {
        const m = $('#cfg-ai-msg');
        if (m) { m.textContent = e.message; m.className = 'api-msg erro'; }
      }
    },
    desenhar() {
      const d = this.dados;
      if (!d) return;
      const bAi = $('#cfg-ai-badge');
      const mAi = $('#cfg-ai-mascara');
      if (bAi) {
        bAi.textContent = d.aiStudio.configurada
          ? (d.aiStudio.origem === 'ambiente' ? 'Ativa (variável do sistema)' : 'Configurada')
          : 'Não configurada';
        bAi.className = 'api-badge' + (d.aiStudio.configurada ? ' ok' : '');
      }
      if (mAi) mAi.textContent = d.aiStudio.mascarada ? `Chave ativa: ${d.aiStudio.mascarada}` : 'Nenhuma chave salva no cofre.';
      const btnDelAi = $('#cfg-ai-apagar');
      if (btnDelAi) btnDelAi.disabled = d.aiStudio.origem !== 'cofre';

      const bCl = $('#cfg-cloud-badge');
      const mCl = $('#cfg-cloud-mascara');
      const tipo = d.cloudTts.tipo || 'api_key';
      if (bCl) {
        bCl.textContent = d.cloudTts.configurada ? 'Configurada' : 'Não configurada';
        bCl.className = 'api-badge' + (d.cloudTts.configurada ? ' ok' : '');
      }
      if (mCl) {
        mCl.textContent = d.cloudTts.mascarada
          ? (tipo === 'service_account'
            ? `Conta de serviço: ${d.cloudTts.mascarada}${d.cloudTts.projeto ? ` (${d.cloudTts.projeto})` : ''}`
            : `Chave ativa: ${d.cloudTts.mascarada}`)
          : 'Nenhuma credencial salva no cofre.';
      }
      $$('#cfg-cloud-tipo .chip').forEach((c) => c.classList.toggle('sel', c.dataset.v === tipo));
      $('#cfg-cloud-bloco-key')?.classList.toggle('escondido', tipo !== 'api_key');
      $('#cfg-cloud-bloco-sa')?.classList.toggle('escondido', tipo !== 'service_account');
      const btnDelCl = $('#cfg-cloud-apagar');
      if (btnDelCl) btnDelCl.disabled = !d.cloudTts.temApiKey && !d.cloudTts.temServiceAccount;
    },
    ligar() {
      if (!$('#cfg-chaves-wrap')) return;
      const setMsg = (id, txt, tipo = '') => {
        const el = $(id);
        if (!el) return;
        el.textContent = txt;
        el.className = 'api-msg' + (tipo ? ' ' + tipo : '');
      };

      $('#cfg-ai-salvar')?.addEventListener('click', async () => {
        const val = $('#cfg-ai-key').value.trim();
        if (!val) return setMsg('#cfg-ai-msg', 'Cole a chave do Google AI Studio antes de salvar.', 'erro');
        setMsg('#cfg-ai-msg', 'Salvando no cofre protegido…');
        try {
          this.dados = await apiJson('/api/config/chaves', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ aiStudioKey: val }),
          });
          $('#cfg-ai-key').value = '';
          this.desenhar();
          setMsg('#cfg-ai-msg', 'Chave salva no cofre criptografado do Windows.', 'ok');
          if (typeof window.GN !== 'undefined') window.GN.atualizarStatusChaves?.();
        } catch (e) { setMsg('#cfg-ai-msg', e.message, 'erro'); }
      });

      $('#cfg-ai-testar')?.addEventListener('click', async () => {
        setMsg('#cfg-ai-msg', 'Testando conexão com o Google AI Studio…');
        try {
          const r = await apiJson('/api/config/chaves/testar', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ provedor: 'ai-studio' }),
          });
          setMsg('#cfg-ai-msg', r.mensagem, 'ok');
        } catch (e) { setMsg('#cfg-ai-msg', e.message, 'erro'); }
      });

      $('#cfg-ai-apagar')?.addEventListener('click', async () => {
        try {
          this.dados = await apiJson('/api/config/chaves/ai-studio/apagar', { method: 'DELETE' });
          this.desenhar();
          setMsg('#cfg-ai-msg', 'Chave removida do cofre.', 'ok');
          if (typeof window.GN !== 'undefined') window.GN.atualizarStatusChaves?.();
        } catch (e) { setMsg('#cfg-ai-msg', e.message, 'erro'); }
      });

      $$('#cfg-cloud-tipo .chip').forEach((c) => c.addEventListener('click', async () => {
        const tipo = c.dataset.v;
        $$('#cfg-cloud-tipo .chip').forEach((x) => x.classList.toggle('sel', x === c));
        $('#cfg-cloud-bloco-key')?.classList.toggle('escondido', tipo !== 'api_key');
        $('#cfg-cloud-bloco-sa')?.classList.toggle('escondido', tipo !== 'service_account');
        try {
          this.dados = await apiJson('/api/config/chaves', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cloudTtsTipo: tipo }),
          });
          this.desenhar();
        } catch {}
      }));

      $('#cfg-cloud-sa-arq')?.addEventListener('change', async (ev) => {
        const f = ev.target.files?.[0];
        if (!f) return;
        $('#cfg-cloud-sa').value = await f.text();
        ev.target.value = '';
      });

      $('#cfg-cloud-salvar')?.addEventListener('click', async () => {
        const tipo = $('#cfg-cloud-tipo .chip.sel')?.dataset.v || 'api_key';
        const payload = { cloudTtsTipo: tipo };
        if (tipo === 'api_key') {
          const k = $('#cfg-cloud-key').value.trim();
          if (!k) return setMsg('#cfg-cloud-msg', 'Cole a API Key do Google Cloud TTS.', 'erro');
          payload.cloudTtsKey = k;
        } else {
          const j = $('#cfg-cloud-sa').value.trim();
          if (!j) return setMsg('#cfg-cloud-msg', 'Cole ou anexe o JSON da conta de serviço.', 'erro');
          payload.cloudTtsSaJson = j;
        }
        setMsg('#cfg-cloud-msg', 'Salvando no cofre protegido…');
        try {
          this.dados = await apiJson('/api/config/chaves', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          $('#cfg-cloud-key').value = '';
          $('#cfg-cloud-sa').value = '';
          this.desenhar();
          setMsg('#cfg-cloud-msg', 'Credencial do Google Cloud TTS salva no cofre.', 'ok');
          if (typeof window.GN !== 'undefined') window.GN.atualizarStatusChaves?.();
        } catch (e) { setMsg('#cfg-cloud-msg', e.message, 'erro'); }
      });

      $('#cfg-cloud-testar')?.addEventListener('click', async () => {
        setMsg('#cfg-cloud-msg', 'Testando conexão com o Google Cloud TTS…');
        try {
          const r = await apiJson('/api/config/chaves/testar', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ provedor: 'cloud-tts' }),
          });
          setMsg('#cfg-cloud-msg', r.mensagem, 'ok');
        } catch (e) { setMsg('#cfg-cloud-msg', e.message, 'erro'); }
      });

      $('#cfg-cloud-apagar')?.addEventListener('click', async () => {
        try {
          this.dados = await apiJson('/api/config/chaves/cloud-tts/apagar', { method: 'DELETE' });
          this.desenhar();
          setMsg('#cfg-cloud-msg', 'Credencial removida do cofre.', 'ok');
          if (typeof window.GN !== 'undefined') window.GN.atualizarStatusChaves?.();
        } catch (e) { setMsg('#cfg-cloud-msg', e.message, 'erro'); }
      });
    },
  };

  /* ==================== 2. BIBLIOTECA DE ROTEIROS SALVOS ==================== */
  const ROTEIROS = {
    lista: [],
    atualId: null,
    async carregar() {
      try {
        this.lista = await apiJson('/api/roteiros');
        this.desenharLista();
        this.preencherSelects();
      } catch {}
    },
    desenharLista() {
      const box = $('#rs-lista');
      if (!box) return;
      const q = ($('#rs-busca')?.value || '').trim().toLowerCase();
      const filtrados = q
        ? this.lista.filter((r) => (r.titulo + ' ' + r.previa).toLowerCase().includes(q))
        : this.lista;
      if (!filtrados.length) {
        box.innerHTML = `<div class="rs-vazio">${q ? 'Nenhum roteiro encontrado para essa busca.' : 'Nenhum roteiro salvo ainda. Gere um roteiro acima e clique em "Salvar roteiro".'}</div>`;
        return;
      }
      box.innerHTML = filtrados.map((r) => {
        const dt = r.alterado ? new Date(r.alterado).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
        const meta = [
          r.tipo || '',
          r.temTimestamps ? `${r.blocos} blocos · ${r.duracaoTimestamps}s` : `${r.blocos} trechos`,
          dt,
        ].filter(Boolean).map((m) => `<span>${esc(m)}</span>`).join('<span>·</span>');
        return `<div class="rs-item" data-id="${esc(r.id)}">
          <div class="rs-item-info">
            <div class="rs-item-titulo">${esc(r.titulo)}</div>
            <div class="rs-item-meta">${meta}</div>
            <div class="rs-item-previa">${esc(r.previa)}</div>
          </div>
          <div class="rs-item-acoes">
            <button type="button" class="botao fantasma" data-acao="abrir">Abrir</button>
            <button type="button" class="botao" data-acao="narrar">Gerar narração</button>
            <button type="button" class="botao fantasma" data-acao="apagar" title="Excluir roteiro">Excluir</button>
          </div>
        </div>`;
      }).join('');

      $$('.rs-item', box).forEach((el) => {
        const id = el.dataset.id;
        el.querySelector('[data-acao="abrir"]').onclick = async () => {
          try {
            const r = await apiJson(`/api/roteiros/${encodeURIComponent(id)}`);
            this.atualId = r.id;
            $('#r-saida').value = r.texto;
            $('#rs-titulo').value = r.titulo;
            $('#r-bloco-saida').classList.remove('escondido');
            $('#r-bloco-saida').scrollIntoView({ behavior: 'smooth', block: 'start' });
          } catch (e) { alert(e.message); }
        };
        el.querySelector('[data-acao="narrar"]').onclick = async () => {
          if (typeof window.GN !== 'undefined' && window.GN.abrirComRoteiro) {
            window.GN.abrirComRoteiro(id);
          } else {
            alert('Menu Gerar narração será ativado na Fase 2.');
          }
        };
        el.querySelector('[data-acao="apagar"]').onclick = async () => {
          if (!confirm('Apagar este roteiro salvo?')) return;
          try {
            await apiJson(`/api/roteiros/${encodeURIComponent(id)}/apagar`, { method: 'DELETE' });
            if (this.atualId === id) this.atualId = null;
            await this.carregar();
          } catch (e) { alert(e.message); }
        };
      });
    },
    preencherSelects() {
      const sels = $$('select.sel-roteiro-salvo');
      for (const s of sels) {
        const atual = s.value;
        s.innerHTML = '<option value="">Carregar roteiro salvo…</option>' + this.lista.map((r) =>
          `<option value="${esc(r.id)}">${esc(r.titulo)}${r.temTimestamps ? ` (${r.duracaoTimestamps}s)` : ''}</option>`
        ).join('');
        if (atual && this.lista.some((r) => r.id === atual)) s.value = atual;
      }
    },
    async salvarDoEditor({ forcarNovo = false } = {}) {
      const texto = ($('#r-saida')?.value || '').trim();
      const msg = $('#rs-msg');
      if (!texto) {
        if (msg) { msg.textContent = 'Gere ou cole um roteiro antes de salvar.'; msg.className = 'api-msg erro'; }
        return null;
      }
      const titulo = ($('#rs-titulo')?.value || '').trim() || ($('#r-ideia')?.value || '').trim().slice(0, 80);
      const tipo = $('#r-tipo .chip.sel')?.dataset.v || '';
      const duracao = $('#r-duracao .chip.sel')?.dataset.v || '';
      const tom = $('#r-tom .chip.sel')?.dataset.v || '';
      const perfilId = $('#r-perfil')?.value || null;
      try {
        const salvo = await apiJson('/api/roteiros', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: forcarNovo ? undefined : this.atualId, titulo, texto, tipo, duracao, tom, perfilId }),
        });
        this.atualId = salvo.id;
        if ($('#rs-titulo')) $('#rs-titulo').value = salvo.titulo;
        if (msg) { msg.textContent = `Roteiro "${salvo.titulo}" salvo!`; msg.className = 'api-msg ok'; }
        await this.carregar();
        return salvo;
      } catch (e) {
        if (msg) { msg.textContent = e.message; msg.className = 'api-msg erro'; }
        return null;
      }
    },
    ligar() {
      $('#rs-salvar')?.addEventListener('click', () => this.salvarDoEditor());
      $('#rs-enviar-narrar')?.addEventListener('click', async () => {
        const salvo = await this.salvarDoEditor();
        if (salvo && typeof window.GN !== 'undefined' && window.GN.abrirComRoteiro) {
          window.GN.abrirComRoteiro(salvo.id);
        }
      });
      $('#rs-busca')?.addEventListener('input', () => this.desenharLista());

      // Quando o usuário gera um roteiro novo, limpa o atualId para não sobrescrever outro roteiro
      $('#r-gerar')?.addEventListener('click', () => {
        this.atualId = null;
        if ($('#rs-titulo')) $('#rs-titulo').value = ($('#r-ideia')?.value || '').trim().slice(0, 80);
        if ($('#rs-msg')) $('#rs-msg').textContent = '';
      });

      // Liga todos os <select class="sel-roteiro-salvo"> (Vídeo animado, Novo vídeo, Tutorial)
      $$('select.sel-roteiro-salvo').forEach((sel) => {
        sel.addEventListener('change', async () => {
          const id = sel.value;
          if (!id) return;
          try {
            const r = await apiJson(`/api/roteiros/${encodeURIComponent(id)}`);
            const alvoTxt = $(sel.dataset.alvoTexto);
            const alvoTit = sel.dataset.alvoTitulo ? $(sel.dataset.alvoTitulo) : null;
            if (alvoTxt) {
              alvoTxt.value = r.texto;
              alvoTxt.dispatchEvent(new Event('input', { bubbles: true }));
            }
            if (alvoTit && !alvoTit.value.trim()) {
              alvoTit.value = r.titulo;
              alvoTit.dispatchEvent(new Event('input', { bubbles: true }));
            }
          } catch (e) {
            alert(e.message);
          }
        });
      });
    },
  };

  /* ==================== 3. GERAR NARRAÇÃO (AI Studio + Cloud TTS) ==================== */
  const GN = {
    provedor: 'ai-studio',
    modelo: 'gemini-3.8-flash-tts',
    modoTempo: 'natural',
    vozSel: 'Puck',
    vozes: [],
    presets: [],
    lista: [],
    roteiroId: null,
    pollTimer: null,

    async abrir() {
      await Promise.all([this.atualizarStatusChaves(), this.carregarVozes(), this.carregarLista(), ROTEIROS.carregar()]);
    },
    async abrirComRoteiro(roteiroId) {
      if (typeof window.irPara === 'function') window.irPara('narrar');
      await this.abrir();
      try {
        const r = await apiJson(`/api/roteiros/${encodeURIComponent(roteiroId)}`);
        this.roteiroId = r.id;
        if ($('#gn-roteiro-salvo')) $('#gn-roteiro-salvo').value = r.id;
        if ($('#gn-titulo')) $('#gn-titulo').value = r.titulo;
        if ($('#gn-texto')) $('#gn-texto').value = r.texto;
        this.atualizarPreviaBlocos();
      } catch (e) {
        this.setStatus(e.message, 'erro');
      }
    },
    setStatus(txt, tipo = '') {
      const el = $('#gn-status');
      if (!el) return;
      el.textContent = txt;
      el.className = 'api-msg' + (tipo ? ' ' + tipo : '');
    },
    async atualizarStatusChaves() {
      try {
        CHAVES.dados = await apiJson('/api/config/chaves');
        const ok = this.provedor === 'cloud-tts' ? CHAVES.dados.cloudTts.configurada : CHAVES.dados.aiStudio.configurada;
        const aviso = $('#gn-aviso-chave');
        const txt = $('#gn-aviso-txt');
        if (aviso) aviso.classList.toggle('escondido', ok);
        if (txt && !ok) {
          txt.textContent = this.provedor === 'cloud-tts'
            ? 'Credencial do Google Cloud TTS não configurada. Cadastre em Configurações para usar Chirp 3: HD.'
            : 'Chave do Google AI Studio não configurada. Cadastre sua GEMINI_API_KEY em Configurações.';
        }
      } catch {}
    },
    async carregarVozes() {
      try {
        const d = await apiJson(`/api/narracoes/vozes?provedor=${encodeURIComponent(this.provedor)}`);
        this.vozes = d.vozes || [];
        this.presets = d.presetsEstilo || [];
        if (!this.vozes.some((v) => v.id === this.vozSel)) {
          this.vozSel = this.vozes[0]?.id || (this.provedor === 'cloud-tts' ? 'pt-BR-Chirp3-HD-Puck' : 'Puck');
        }
        this.desenharPresets();
        this.desenharVozes();
      } catch (e) {
        this.setStatus(e.message, 'erro');
      }
    },
    desenharPresets() {
      const box = $('#gn-presets');
      if (!box) return;
      box.innerHTML = this.presets.map((p, i) =>
        `<button type="button" class="chip ${i === 0 && !$('#gn-estilo')?.value ? 'sel' : ''}" data-style="${esc(p.style)}">${esc(p.rotulo)}</button>`
      ).join('');
      if (!$('#gn-estilo')?.value && this.presets[0]) $('#gn-estilo').value = this.presets[0].style;
      $$('.chip', box).forEach((c) => c.addEventListener('click', () => {
        $$('.chip', box).forEach((x) => x.classList.toggle('sel', x === c));
        if ($('#gn-estilo')) $('#gn-estilo').value = c.dataset.style || '';
      }));
    },
    desenharVozes() {
      const grade = $('#gn-vozes-grade');
      if (!grade) return;
      const gen = $('#gn-filtro-genero .chip.sel')?.dataset.v || '';
      const q = ($('#gn-busca-voz')?.value || '').trim().toLowerCase();
      const filtradas = this.vozes.filter((v) => {
        if (gen && v.genero !== gen) return false;
        if (q && !(v.nome + ' ' + v.perfil + ' ' + v.categoria).toLowerCase().includes(q)) return false;
        return true;
      });
      if (!filtradas.length) {
        grade.innerHTML = '<div class="rs-vazio" style="grid-column:1/-1">Nenhuma voz encontrada com esse filtro.</div>';
        return;
      }
      grade.innerHTML = filtradas.map((v) => `
        <div class="gn-voz-card ${v.id === this.vozSel ? 'sel' : ''}" data-voz="${esc(v.id)}" role="button" tabindex="0">
          <div class="gn-voz-topo">
            <b>${esc(v.nome)}</b>
            <span class="api-badge">${esc(v.genero === 'feminino' ? 'Feminina' : 'Masculina')}</span>
          </div>
          <div class="gn-voz-perfil">${esc(v.perfil)}</div>
          <button type="button" class="botao fantasma gn-voz-amostra" data-amostra="${esc(v.id)}">${v.temAmostra ? 'Ouvir amostra' : 'Gerar amostra'}</button>
        </div>`).join('');

      $$('.gn-voz-card', grade).forEach((card) => {
        const vid = card.dataset.voz;
        card.addEventListener('click', (ev) => {
          if (ev.target.closest('[data-amostra]')) return;
          this.vozSel = vid;
          $$('.gn-voz-card', grade).forEach((c) => c.classList.toggle('sel', c.dataset.voz === vid));
        });
        card.querySelector('[data-amostra]').addEventListener('click', async (ev) => {
          ev.stopPropagation();
          const btn = ev.currentTarget;
          const antigo = btn.textContent;
          btn.disabled = true; btn.textContent = 'Carregando…';
          try {
            const r = await apiJson('/api/narracoes/amostra', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ provedor: this.provedor, voz: vid, modelo: this.modelo }),
            });
            const p = $('#gn-amostra-player');
            p.src = r.url + '?v=' + Date.now();
            await p.play();
            btn.textContent = 'Ouvir amostra';
          } catch (e) {
            this.setStatus(e.message, 'erro');
            btn.textContent = antigo;
          } finally {
            btn.disabled = false;
          }
        });
      });
    },
    atualizarPreviaBlocos() {
      const el = $('#gn-blocos-previa');
      const txt = ($('#gn-texto')?.value || '').trim();
      if (!el) return;
      if (!txt) { el.textContent = ''; return; }
      const ts = txt.match(/[\[(]?\s*\d{1,2}:\d{2}\s*[–—\-]\s*\d{1,2}:\d{2}\s*[\])]?/g) || [];
      el.textContent = ts.length
        ? `${ts.length} bloco(s) com timestamp detectados — você pode escolher "Cravar nos tempos" ou "Ritmo natural".`
        : `${txt.length} caracteres de texto corrido (modo recomendado: Ritmo natural).`;
    },
    async carregarLista() {
      try {
        this.lista = await apiJson('/api/narracoes');
        this.desenharLista();
        this.preencherSelects();
      } catch {}
    },
    desenharLista() {
      const box = $('#gn-lista-narr');
      if (!box) return;
      if (!this.lista.length) {
        box.innerHTML = '<div class="rs-vazio">Nenhuma narração gerada ainda. Configure o texto e clique em "Gerar narração".</div>';
        return;
      }
      box.innerHTML = this.lista.map((n) => {
        const provRot = n.provedor === 'cloud-tts' ? 'Cloud TTS (Chirp 3: HD)' : `AI Studio (${n.modelo})`;
        const vozCurta = String(n.voz || '').replace(/^pt-BR-Chirp3-HD-/i, '');
        const dt = n.criado ? new Date(n.criado).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
        return `<div class="gn-narr-item" data-id="${esc(n.id)}">
          <div class="gn-narr-topo">
            <div>
              <div class="rs-item-titulo">${esc(n.titulo)}</div>
              <div class="rs-item-meta">
                <span>${esc(provRot)}</span><span>·</span>
                <span>Voz ${esc(vozCurta)}</span><span>·</span>
                <span>${esc(n.duracao)}s</span><span>·</span>
                <span>${esc(n.lufs)} LUFS</span><span>·</span>
                <span>${esc(n.modoTempo === 'timestamps' ? 'Sincronizada' : 'Ritmo natural')}</span>
                ${dt ? `<span>·</span><span>${esc(dt)}</span>` : ''}
              </div>
            </div>
            <div class="rs-item-acoes">
              <button type="button" class="botao" data-acao="usar-video">Usar em novo vídeo</button>
              <a class="botao fantasma" href="/api/narracoes/${encodeURIComponent(n.id)}/audio?formato=wav&baixar=1">WAV</a>
              <a class="botao fantasma" href="/api/narracoes/${encodeURIComponent(n.id)}/audio?formato=mp3&baixar=1">MP3</a>
              <button type="button" class="botao fantasma" data-acao="apagar">Excluir</button>
            </div>
          </div>
          <audio class="gn-narr-audio" controls preload="none" src="/api/narracoes/${encodeURIComponent(n.id)}/audio?formato=mp3"></audio>
        </div>`;
      }).join('');

      $$('.gn-narr-item', box).forEach((el) => {
        const id = el.dataset.id;
        const item = this.lista.find((x) => x.id === id);
        el.querySelector('[data-acao="usar-video"]').onclick = async () => {
          if (typeof window.irPara === 'function') window.irPara('animado');
          await Promise.all([ROTEIROS.carregar(), this.carregarLista()]);
          if (item?.roteiroId && $('#a-roteiro-salvo')) {
            $('#a-roteiro-salvo').value = item.roteiroId;
            $('#a-roteiro-salvo').dispatchEvent(new Event('change'));
          } else if (item?.titulo && $('#a-titulo') && !$('#a-titulo').value.trim()) {
            $('#a-titulo').value = item.titulo;
            $('#a-titulo').dispatchEvent(new Event('input'));
          }
          // Seleciona "Narrações geradas" em Vídeo animado
          const btnGerada = $('#a-fala .opcao[data-v="narracao-gerada"]');
          if (btnGerada) btnGerada.click();
          if ($('#a-narr-gerada')) {
            $('#a-narr-gerada').value = id;
            $('#a-narr-gerada').dispatchEvent(new Event('change'));
          }
        };
        el.querySelector('[data-acao="apagar"]').onclick = async () => {
          if (!confirm('Excluir esta narração gerada?')) return;
          try {
            await apiJson(`/api/narracoes/${encodeURIComponent(id)}/apagar`, { method: 'DELETE' });
            await this.carregarLista();
          } catch (e) { alert(e.message); }
        };
      });
    },
    preencherSelects() {
      $$('select.sel-narracao-gerada').forEach((sel) => {
        const atual = sel.value;
        const placeholder = sel.id === 'n-narr-gerada' ? 'Ou escolher de Narrações geradas…' : 'Escolha uma narração gerada…';
        sel.innerHTML = `<option value="">${placeholder}</option>` + this.lista.map((n) => {
          const voz = String(n.voz || '').replace(/^pt-BR-Chirp3-HD-/i, '');
          return `<option value="${esc(n.id)}">${esc(n.titulo)} · ${esc(voz)} (${esc(n.duracao)}s)</option>`;
        }).join('');
        if (atual && this.lista.some((n) => n.id === atual)) sel.value = atual;
      });
    },
    async gerar() {
      const texto = ($('#gn-texto')?.value || '').trim();
      if (!texto) return this.setStatus('Selecione um roteiro salvo ou cole o texto da fala.', 'erro');
      const btn = $('#gn-gerar');
      btn.disabled = true;
      this.setStatus('Iniciando geração da narração…');
      try {
        const { jobId } = await apiJson('/api/narracoes/gerar', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            titulo: ($('#gn-titulo')?.value || '').trim(),
            texto,
            provedor: this.provedor,
            modelo: this.modelo,
            voz: this.vozSel,
            estilo: ($('#gn-estilo')?.value || '').trim(),
            velocidade: Number($('#gn-velocidade')?.value) || 1.0,
            modoTempo: this.modoTempo,
            roteiroId: this.roteiroId,
          }),
        });
        const acompanhar = async () => {
          try {
            const j = await apiJson(`/api/narracoes/job/${encodeURIComponent(jobId)}`);
            if (j.status === 'rodando') {
              this.setStatus(j.etapa || 'Gerando áudio…');
              this.pollTimer = setTimeout(acompanhar, 900);
            } else if (j.status === 'pronto') {
              btn.disabled = false;
              this.setStatus(`Narração pronta (${j.resultado.duracao}s · ${j.resultado.lufs} LUFS)!`, 'ok');
              await this.carregarLista();
            } else {
              btn.disabled = false;
              this.setStatus(j.erro || 'Falha ao gerar narração.', 'erro');
            }
          } catch (e) {
            btn.disabled = false;
            this.setStatus(e.message, 'erro');
          }
        };
        acompanhar();
      } catch (e) {
        btn.disabled = false;
        this.setStatus(e.message, 'erro');
      }
    },
    ligar() {
      if (!$('#tela-narrar')) return;
      $$('#gn-provedor .chip').forEach((c) => c.addEventListener('click', async () => {
        this.provedor = c.dataset.v;
        $$('#gn-provedor .chip').forEach((x) => x.classList.toggle('sel', x === c));
        const ehCloud = this.provedor === 'cloud-tts';
        $('#gn-bloco-modelo')?.classList.toggle('escondido', ehCloud);
        $('#gn-bloco-estilo')?.classList.toggle('escondido', ehCloud);
        $('#gn-cloud-estilo-dica')?.classList.toggle('escondido', !ehCloud);
        await Promise.all([this.atualizarStatusChaves(), this.carregarVozes()]);
      }));
      $$('#gn-modelo .chip').forEach((c) => c.addEventListener('click', () => {
        this.modelo = c.dataset.v;
        $$('#gn-modelo .chip').forEach((x) => x.classList.toggle('sel', x === c));
      }));
      $$('#gn-modo-tempo .chip').forEach((c) => c.addEventListener('click', () => {
        this.modoTempo = c.dataset.v;
        $$('#gn-modo-tempo .chip').forEach((x) => x.classList.toggle('sel', x === c));
      }));
      $('#gn-velocidade')?.addEventListener('input', () => {
        if ($('#gn-vel-lbl')) $('#gn-vel-lbl').textContent = `${Number($('#gn-velocidade').value).toFixed(2)}x`;
      });
      $$('#gn-filtro-genero .chip').forEach((c) => c.addEventListener('click', () => {
        $$('#gn-filtro-genero .chip').forEach((x) => x.classList.toggle('sel', x === c));
        this.desenharVozes();
      }));
      $('#gn-busca-voz')?.addEventListener('input', () => this.desenharVozes());
      $('#gn-texto')?.addEventListener('input', () => this.atualizarPreviaBlocos());
      $('#gn-roteiro-salvo')?.addEventListener('change', async (ev) => {
        const id = ev.target.value;
        this.roteiroId = id || null;
        if (!id) return;
        try {
          const r = await apiJson(`/api/roteiros/${encodeURIComponent(id)}`);
          if ($('#gn-titulo')) $('#gn-titulo').value = r.titulo;
          if ($('#gn-texto')) $('#gn-texto').value = r.texto;
          this.atualizarPreviaBlocos();
        } catch (e) { this.setStatus(e.message, 'erro'); }
      });
      $('#gn-gerar')?.addEventListener('click', () => this.gerar());

      // Preview de áudio nos selects .sel-narracao-gerada das telas de criação de vídeo
      $$('select.sel-narracao-gerada').forEach((sel) => {
        sel.addEventListener('change', () => {
          const aud = sel.dataset.audio ? $(sel.dataset.audio) : null;
          if (!aud) return;
          if (!sel.value) { aud.pause(); aud.removeAttribute('src'); aud.classList.add('escondido'); return; }
          aud.src = `/api/narracoes/${encodeURIComponent(sel.value)}/audio?formato=mp3`;
          aud.classList.remove('escondido');
        });
      });
    },
  };

  /* ==================== 4. CATÁLOGO EXPLAINER (132 estilos em Vídeo animado) ==================== */
  const EXPLAINER_UI = {
    motorEstilo: 'soap',
    estiloSel: null,
    dados: null,
    catSel: '',
    previaItem: null,
    previaAspecto: '9:16',

    valor() {
      return { motorEstilo: this.motorEstilo, estiloExplainer: this.estiloSel };
    },
    async carregar() {
      if (this.dados) return;
      try {
        this.dados = await apiJson('/api/explainer/estilos');
        const btnTab = $('#a-motor-estilo .chip[data-v="explainer"]');
        if (btnTab) btnTab.textContent = `Catálogo Explainer (${this.dados.total} estilos)`;
        this.desenharCategorias();
        this.desenharGrade();
      } catch {}
    },
    desenharCategorias() {
      const box = $('#a-exp-cats');
      if (!box || !this.dados) return;
      box.innerHTML = `<button type="button" class="chip ${!this.catSel ? 'sel' : ''}" data-c="">Todas (${this.dados.total})</button>`
        + this.dados.categorias.map((c) =>
          `<button type="button" class="chip ${this.catSel === c.id ? 'sel' : ''}" data-c="${esc(c.id)}">${esc(c.nome)} (${c.qtd})</button>`
        ).join('');
      $$('.chip', box).forEach((ch) => ch.addEventListener('click', () => {
        this.catSel = ch.dataset.c || '';
        $$('.chip', box).forEach((x) => x.classList.toggle('sel', x === ch));
        this.desenharGrade();
      }));
    },
    atualizarResumoSel() {
      const box = $('#a-exp-sel-resumo');
      if (!box || !this.dados) return;
      const item = this.dados.estilos.find((e) => e.id === this.estiloSel);
      box.classList.toggle('escondido', !item);
      if (!item) return;
      $('#a-exp-sel-nome').textContent = `${item.titulo}${item.canal ? ` · ref. ${item.canal}` : ''}`;
      $('#a-exp-sel-desc').textContent = item.tagline || item.categoria;
      $('#a-exp-sel-previa').onclick = () => this.abrirPrevia(item);
    },
    desenharGrade() {
      const grade = $('#a-exp-grade');
      if (!grade || !this.dados) return;
      const q = ($('#a-exp-busca')?.value || '').trim().toLowerCase();
      const lista = this.dados.estilos.filter((e) => {
        if (this.catSel && e.estacao !== this.catSel) return false;
        if (q && !(e.id + ' ' + e.titulo + ' ' + e.tagline + ' ' + e.canal + ' ' + e.categoria + ' ' + e.tech.join(' ')).toLowerCase().includes(q)) return false;
        return true;
      });
      const cont = $('#a-exp-contagem');
      if (cont) cont.textContent = `${lista.length} estilo${lista.length === 1 ? '' : 's'}`;
      if (!lista.length) {
        grade.innerHTML = '<div class="rs-vazio" style="grid-column:1/-1">Nenhum estilo encontrado para esse filtro.</div>';
        return;
      }
      grade.innerHTML = lista.map((e) => {
        const pal = (e.paleta.length ? e.paleta : ['#111', '#333', '#01d7e4']).map((c) => `<i style="background:${esc(c)}"></i>`).join('');
        return `<div class="exp-card ${e.id === this.estiloSel ? 'sel' : ''}" data-exp-id="${esc(e.id)}" role="button" tabindex="0">
          <div class="exp-paleta">${pal}</div>
          <div class="exp-card-topo">
            <b>${esc(e.titulo)}</b>
            <span class="api-badge">${e.eh3d ? '3D' : '2D'}</span>
          </div>
          <div class="exp-card-desc">${esc(e.tagline || e.categoria)}</div>
          <div class="exp-card-rodape">
            <span class="exp-canal">${esc(e.canal ? `ref. ${e.canal}` : e.categoria)}</span>
            <button type="button" class="botao fantasma gn-voz-amostra" data-exp-prev="${esc(e.id)}">Prévia</button>
          </div>
        </div>`;
      }).join('');

      $$('.exp-card', grade).forEach((card) => {
        const eid = card.dataset.expId;
        const item = this.dados.estilos.find((x) => x.id === eid);
        card.addEventListener('click', (ev) => {
          if (ev.target.closest('[data-exp-prev]')) return;
          this.estiloSel = eid;
          $$('.exp-card', grade).forEach((c) => c.classList.toggle('sel', c.dataset.expId === eid));
          this.atualizarResumoSel();
        });
        card.querySelector('[data-exp-prev]')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (item) this.abrirPrevia(item);
        });
      });
    },
    abrirPrevia(item) {
      this.previaItem = item;
      const modal = $('#m-exp-previa');
      if (!modal) return;
      $('#ep-titulo').textContent = item.titulo;
      $('#ep-meta').textContent = [item.categoria, item.canal ? `Inspiração: ${item.canal}` : '', item.tech.join(' · ')].filter(Boolean).join(' · ');
      const orientAtual = $('#a-orientacao .opcao.sel')?.dataset.v === 'horizontal' ? '16:9' : '9:16';
      this.definirAspectoPrevia(orientAtual);
      modal.classList.remove('escondido');
    },
    definirAspectoPrevia(asp) {
      this.previaAspecto = asp === '16:9' ? '16:9' : '9:16';
      $$('#ep-aspecto .chip').forEach((c) => c.classList.toggle('sel', c.dataset.v === this.previaAspecto));
      const ifr = $('#ep-iframe');
      if (!ifr || !this.previaItem) return;
      ifr.classList.toggle('vertical', this.previaAspecto === '9:16');
      ifr.src = `${this.previaItem.urlDemo}?aspect=${encodeURIComponent(this.previaAspecto)}`;
    },
    fecharPrevia() {
      const modal = $('#m-exp-previa');
      const ifr = $('#ep-iframe');
      if (ifr) ifr.src = 'about:blank';
      modal?.classList.add('escondido');
    },
    ligar() {
      const tabs = $('#a-motor-estilo');
      if (!tabs) return;
      $$('.chip', tabs).forEach((c) => c.addEventListener('click', async () => {
        this.motorEstilo = c.dataset.v === 'explainer' ? 'explainer' : 'soap';
        $$('.chip', tabs).forEach((x) => x.classList.toggle('sel', x === c));
        $('#a-bloco-estilos-soap')?.classList.toggle('escondido', this.motorEstilo === 'explainer');
        $('#a-bloco-estilos-explainer')?.classList.toggle('escondido', this.motorEstilo !== 'explainer');
        if (this.motorEstilo === 'explainer') await this.carregar();
      }));
      $('#a-exp-busca')?.addEventListener('input', () => this.desenharGrade());
      $$('#ep-aspecto .chip').forEach((c) => c.addEventListener('click', () => this.definirAspectoPrevia(c.dataset.v)));
      $('#ep-fechar')?.addEventListener('click', () => this.fecharPrevia());
      $('#ep-usar')?.addEventListener('click', () => {
        if (this.previaItem) {
          this.estiloSel = this.previaItem.id;
          this.desenharGrade();
          this.atualizarResumoSel();
          $('#a-exp-grade')?.dispatchEvent(new Event('click', { bubbles: true }));
        }
        this.fecharPrevia();
      });
    },
  };

  window.CHAVES_API = CHAVES;
  window.ROTEIROS_SALVOS = ROTEIROS;
  window.GN = GN;
  window.EXPLAINER_UI = EXPLAINER_UI;

  document.addEventListener('DOMContentLoaded', () => {
    CHAVES.ligar();
    ROTEIROS.ligar();
    GN.ligar();
    EXPLAINER_UI.ligar();
    CHAVES.carregar();
    ROTEIROS.carregar();
    GN.carregarLista();
  });
})();
