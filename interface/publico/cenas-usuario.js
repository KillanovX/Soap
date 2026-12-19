// VolktraEditor — tela "Cenas" (biblioteca de cenas criadas pelo Claude a pedido do usuário; servidor: interface\cenas-usuario.mjs)
// Carregado depois do script principal do index.html: usa $, $$, esc.
const CU = (() => {
  let timer = null;
  async function lerJson(r) { const t = await r.text(); try { return JSON.parse(t); } catch { throw new Error(r.status === 404 ? 'O programa aberto é de antes desta atualização. Feche o VolktraEditor (todas as janelas), espere uns segundos e abra de novo.' : (t.trim().slice(0, 200) || 'resposta inválida do programa')); } }
  const quando = (iso) => { try { return new Date(iso).toLocaleDateString('pt-BR'); } catch { return ''; } };

  function cartao(c, testando) {
    const campos = Object.entries(c.campos || {});
    const ocupada = testando?.id === c.id && !testando.erro;
    const exemplo = c.exemplo ? JSON.stringify(c.exemplo) : `{ "tipo": "${c.id}" }`;
    return `<div class="cu-cartao" data-id="${esc(c.id)}">
      <div class="cu-mini">${c.temPrevia ? `<img src="/api/cenas-usuario/${encodeURIComponent(c.id)}/previa?v=${encodeURIComponent(c.atualizadaEm || '')}" alt="">` : '<span>sem miniatura<br>(clique em Testar)</span>'}</div>
      <div class="cu-corpo">
        <div class="cu-nome">${esc(c.nome)} ${c.usa3d ? '<span class="cu-selo">3D</span>' : ''}</div>
        <div class="cu-id">tipo <code>${esc(c.id)}</code> · ${c.atualizadaEm ? 'mudada em ' + quando(c.atualizadaEm) : ''}</div>
        ${c.descricao ? `<p class="cu-desc">${esc(c.descricao)}</p>` : ''}
        ${campos.length ? `<details class="cu-campos"><summary>Campos (${campos.length})</summary><ul>${campos.map(([k, v]) => `<li><code>${esc(k)}</code> ${esc(v)}</li>`).join('')}</ul><div class="cu-exemplo"><b>Exemplo:</b> <code>${esc(exemplo)}</code></div></details>` : ''}
        ${testando?.id === c.id && testando.erro ? `<div class="aviso">${ic('alert-triangle')} O teste falhou: ${esc(testando.erro)}</div>` : ''}
        <div class="cu-acoes">
          ${c.temTeste ? `<button class="botao fantasma" data-acao="ver">${ic('play')} Ver teste</button>` : ''}
          <button class="botao fantasma" data-acao="testar" ${ocupada ? 'disabled' : ''}>${ocupada ? 'Testando…' : `${ic('refresh-cw')} Testar`}</button>
          <button class="botao fantasma perigo" data-acao="apagar">Apagar</button>
        </div>
      </div>
    </div>`;
  }

  async function carregar() {
    clearTimeout(timer);
    const grade = $('#cu-grade');
    let d;
    try { d = await lerJson(await fetch('/api/cenas-usuario', { cache: 'no-store' })); }
    catch (e) { grade.innerHTML = `<div class="aviso">${esc(e.message)}</div>`; return; }
    const n = d.cenas.length;
    $('#contador-cenas') && ($('#contador-cenas').textContent = n);
    grade.innerHTML = n ? d.cenas.map((c) => cartao(c, d.testando)).join('')
      : '<div class="vazio" style="padding:30px">Nenhuma cena criada ainda. Quando você pedir num vídeo animado algo que o programa ainda não tem (ex.: <i>um sistema solar em 3D com a câmera girando</i>), o Claude cria a cena e ela aparece aqui.</div>';
    if (d.testando && !d.testando.erro) timer = setTimeout(carregar, 2500); // acompanha o teste
  }

  $('#cu-grade').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-acao]'); if (!b) return;
    const id = b.closest('.cu-cartao').dataset.id, acao = b.dataset.acao;
    if (acao === 'ver') {
      const mini = b.closest('.cu-cartao').querySelector('.cu-mini');
      mini.innerHTML = `<video src="/api/cenas-usuario/${encodeURIComponent(id)}/teste?v=${Date.now()}" controls autoplay loop playsinline></video>`;
      return;
    }
    if (acao === 'testar') {
      b.disabled = true; b.textContent = 'Testando…';
      try { const r = await fetch(`/api/cenas-usuario/${encodeURIComponent(id)}/testar`, { method: 'POST' }); const d = await lerJson(r); if (!r.ok) throw new Error(d.erro); }
      catch (err) { alert(err.message); }
      return carregar();
    }
    if (acao === 'apagar') {
      const nome = b.closest('.cu-cartao').querySelector('.cu-nome').textContent.trim();
      if (!confirm(`Apagar a cena "${nome}"?\n\nOs vídeos que já estão prontos continuam como estão, mas um vídeo que usa essa cena não vai mais poder ser gerado de novo. Não dá para desfazer.`)) return;
      try { const r = await fetch(`/api/cenas-usuario/${encodeURIComponent(id)}/apagar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmado: true }) }); const d = await lerJson(r); if (!r.ok) throw new Error(d.erro); }
      catch (err) { alert(err.message); }
      return carregar();
    }
  });

  // contador do menu, sem abrir a tela
  setTimeout(() => fetch('/api/cenas-usuario').then((r) => r.json()).then((d) => { const el = $('#contador-cenas'); if (el) el.textContent = d.cenas?.length || 0; }).catch(() => {}), 1500);

  return { abrir: carregar, parar: () => clearTimeout(timer) };
})();
