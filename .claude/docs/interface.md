# Interface gráfica (servidor, tela, "Editar agora")

> Parte do CLAUDE.md do VolktraEditor (as regras gerais continuam lá). Ler antes de mexer nesta área.

## Interface gráfica
- Abrir com dois cliques em **`Abrir VolktraEditor.bat`** ou no atalho **VolktraEditor** da Área de Trabalho (criado pelo
  instalador, com o ícone `interface\icone.ico`). Servidor Node puro, sem dependências; só escuta em 127.0.0.1.
- **Abre como programa** (`interface\janela.mjs`): o `.bat` roda `node interface\servidor.mjs --janela` → o servidor sobe
  **escondido** (registro em `%APPDATA%\VolktraEditor\servidor.log`), o console fecha e a interface abre no **modo aplicativo do
  Edge/Chrome** (janela própria, sem abas, perfil separado em `%APPDATA%\VolktraEditor\janela`, tamanho lembrado).
  A página (`?janela=1`) manda um sinal a cada 4 s (`/api/janela/sinal`); sem sinal por ~90 s o programa **fecha sozinho** (fechar a janela de verdade manda `/api/janela/saiu` → fecha em ~8 s). A janela abre com `--disable-background-timer-throttling` e afins: minimizada/atrás de outra, o Edge segurava o sinal (1 por minuto) e o programa fechava com a janela aberta (vídeos e telas vazios). Se o sinal falha 2x, a página mostra um aviso para abrir de novo pelo atalho —
  mas nunca no meio de edição do Claude, upload do YouTube ou voz (termina em segundo plano). Abrir de novo com ele rodando
  só abre outra janela. Links externos clicados na janela abrem no navegador do usuário (`/api/abrir-link`).
  **Todo programa que o servidor chama (ffmpeg, yt-dlp, powershell, explorer, node do motor) leva `windowsHide: true`**: o servidor
  roda sem console, e sem essa opção o Windows abre uma janela de terminal que pisca e fecha a cada chamada.
  Opções: `--console` (com --janela, mostra o registro no console), `--navegador` (aba, como era antes), `--sem-navegador` (testes).
- **Trava de segurança (início do servidor)**: Host que não seja `localhost`/`127.0.0.1` na porta = 403 em tudo (bloqueia site que
  aponta um endereço para o PC); POST/PUT/DELETE com `Origin` de outro endereço (ou `Sec-Fetch-Site: cross-site`) = 403 (bloqueia
  site aberto no navegador mandando "Editar agora" com pedido dele). Pedido sem Origin (programa local, testes) passa.
  Rota nova não precisa fazer nada: já fica protegida. Não tirar essa trava.
- **🧹 Limpar arquivos temporários** (botão em Meus vídeos; `interface\limpeza.mjs`): `GET /api/limpeza` mede, `POST /api/limpeza/limpar`
  apaga de vez o que está em `trabalho\` de `projetos\*` e `exemplos\*` e que o motor refaz (pastas render-animado/render/quadros/
  previa/cortes; vídeos, áudios, imagens, .ass/.log/.f32) + envios `.parcial` com mais de 6 h. Fica sempre: .json/.txt/.srt,
  fundo*, enxuto*, o que o edicao.json/pedido.json citar ("trabalho/x"), pastas fora da lista e o projeto ocupado ou mexido há
  menos de 20 min. Arquivo novo de trabalho que NÃO se refaz → pôr nas exceções do `limpeza.mjs`.
- `interface\servidor.mjs` (servidor/API) e `interface\publico\index.html` (tela).
- Visual: **`DESIGN.md`** na raiz + **`interface\publico\design-tokens.css`** (tokens Prisma `css-vars`) + **`interface\publico\tema.css`** (carregado por último: tema padrão **Prisma Claro** com cartões brancos, CTAs pretos em pílula `9999px`, `Sora` 500 + `Inter` 380/500/600 e acento Prism contido; alternável para **Escuro Clássico** em **Configurações**, salvo em `localStorage['volktra-tema']`) + **`tema.js`** (toggle de tema, menu recolhível em ícones, dica dos ícones, item ativo visível, paleta **Ctrl+K** "Ir para…") + **`lucide-icons.js`** (ícones SVG Lucide no lugar de emojis). Palcos de mídia/vídeo, timeline e prévias de legenda/estilo permanecem escuros em ambos os temas para preservar contraste.
  Menu lateral: wordmark VolktraEditor (`Sora` + Prism) e "Ir para…" fixos em cima, `#lateral-nav` com rolagem própria, "Conta de IA / Modelo / Esforço" sempre visíveis embaixo.
  **Nunca pôr etiqueta "NOVO"/"novo"** em itens do menu, cartões ou botões. Item novo do menu vai dentro do `#lateral-nav` (e um apelido de busca em `APELIDOS` no tema.js). A lateral usa `overflow: clip`
  (com `hidden`, `scrollIntoView` rolava a lateral inteira e escondia a logo).
- Layout: as telas ocupam a largura toda da área principal (sem largura máxima nem centralização). Os blocos dos formulários
  ficam dentro de `<div class="form-grade">`: a partir de 1440 px os passos andam em LINHAS na ordem (1 | 2, 3 | 4…), e os
  dois cards de cada linha ficam com a mesma altura; abaixo disso, 1 por linha. Bloco grande (legenda, estilo, roteiro
  longo) ou que ficaria sozinho na linha ganha `class="bloco largo"` (linha inteira). Grades de opções usam
  `repeat(auto-fill, minmax(...))` para render bem em qualquer largura.
- Menu lateral: **Editar novo vídeo** (nome, formato, vídeos, narração, roteiro, música, plataformas, cortar pausas),
  **Cortes para Shorts**, **Gerar cortes de vídeos horizontais animados** (animado deitado pronto → Shorts desenhados de novo em pé;
  `interface\animado-rotas.mjs` + tela `CA` no ferramentas.js; detalhes na skill cortes, "Cortes de vídeo animado"), **Vídeo tutorial**, **Gravar narração** (teleprompter), **Carrossel / post**, **Thumbnail**,
  **Vídeo animado** (roteiro, voz opcional, visual, materiais opcionais, duração, música, chamada final), **Roteiro** (gerador),
  **Estilos de vídeo** (biblioteca de estilos: prévia em pé e deitada lado a lado, exemplo, usar, pedir ajuste, variação), **Importar biblioteca** (estilo novo a partir de vídeo de exemplo), Aprimorar voz, **Sons e músicas** (biblioteca de áudio: ouvir e importar), Fontes, Transições
  , **Atualizações** (seção "Programa"; ver `.claude\docs\atualizacao.md`) e **Meus vídeos** (lista as pastas `projetos\video-*`, assiste o `video_editado.mp4`; cartão = botão principal verde na linha toda +
  grade de 2 colunas + rodapé "📁 Abrir pasta" / "🗑 Excluir"). **Excluir** abre a janela `#m-excluir` → `DELETE /api/projetos/<id>`: a pasta
  inteira vai para a Lixeira do Windows. Projeto de cortes oferece **"Só os cortes"** (`DELETE /api/projetos/<id>/cortes`, rota própria: servidor antigo responde 404 em vez de apagar tudo): manda `cortes\` e `edicao.json` para a
  Lixeira, apaga `trabalho\cortes` e `trabalho\claude.json` e mantém o vídeo longo, `palavras.json` e as medições (energia, imagem, chat) →
  o cartão volta a "✨ Editar agora" (cortes novos sem baixar/transcrever de novo); live que acabou volta com `cortadoAte: 0` e
  `cortesACada: 0` (sem rodada automática). Recusa se o Claude está editando, a live está gravando, o vídeo está baixando, cortes/Editor
  estão gerando ou há upload do YouTube na fila desse vídeo, e avisa se algum arquivo está aberto.
- As telas novas (Cortes, Carrossel, Thumbnail, Gravar narração, janela de cortes/slides) ficam em `interface\publico\ferramentas.js`
  + `ferramentas.css` (carregados depois do script principal do index.html e usando as funções dele).
- Ao enviar, cria `projetos\video-<nome>\` com os vídeos, a narração, `roteiro.txt` e **`pedido.json`**
  (`titulo, formato, roteiro, musica, plataformas, videos, narracao, status`).
- "Chamada no final" (tutorial e animado) vem vazia: o usuário escreve a dele (vazio no `pedido.json` → o Claude escolhe
  uma que combine com o assunto).
- **Botão "Editar agora"** (na tela "Pedido salvo" e em "Meus vídeos"): o servidor roda o Claude Code do usuário sozinho
  (`claude -p`, stream-json, `--permission-mode acceptEdits`, só libera Read/Write/Edit/Glob/Grep + comandos `node`,
  `Get-ChildItem`, `Get-Content`). Código: **`interface\edicao-claude.mjs`**.
  **Antes do Claude, o próprio app** (sem IA) junta os vídeos e reconhece a fala nos formatos cortes / somente vídeo / vídeo +
  narração (`prepararFala`): andamento de 10 em 10% com o tempo que falta, cancelar continua de onde parou, e se o `palavras.json`
  já é do mesmo arquivo pula. O prompt avisa o Claude para não transcrever de novo, não deixar comando esperando em segundo plano
  e usar `folha.mjs --quadros 8` em vídeo longo.
  Um vídeo por vez (fila), botão cancelar (mata o processo e o que ele abriu), andamento ao vivo num painel,
  resumo final com dúvidas/avisos e campo **"Quer mudar alguma coisa?"** (pede um ajuste = nova rodada com o pedido do usuário).
  Estado em `projetos\video-<nome>\trabalho\claude.json`. Status: `na-fila`, `editando`, `pronto`, `erro`.
  "Pronto" depende do tipo (`saidaDoPedido` no servidor): `video_editado.mp4`; cortes = `cortes\cortes.json`; carrossel = `carrossel\carrossel.json`.
  **Modelo e esforço do Claude** (`interface\claude-escolha.mjs`): seletores no menu lateral e ao lado de todo seletor de modelo
  (o `.sel-esforco` é criado sozinho do lado de cada `.sel-modelo`; mesma escolha em todos, lembrada no navegador). A tela manda a
  escolha para `POST /api/claude/escolha` (ao abrir e ao trocar) → `projetos\claude-escolha.json`. **Todo `claude -p` do app** sai de
  `argsModelo()` (edição, ajustes, cortes e rodadas automáticas da live, estilos, mesclar atualização, roteiro, YouTube):
  modelo do pedido (vazio = o guardado) + `--effort` guardado. `MODELOS`: '' (padrão da conta), fable, opus, sonnet, haiku (apelidos =
  sempre a versão mais nova); `ESFORCOS`: '' (padrão do modelo), low, medium, high, xhigh, max. O `--effort` só vai se o
  `claude --help` do cliente mostrar a opção (Claude Code antigo daria erro); sem ela o seletor fica desligado com a dica de atualizar.
  A edição grava `modelo`/`esforco` no claude.json (vale o escolhido na hora do pedido, mesmo esperando na fila).
  **Multi-conta e Antigravity (ACP)** (`interface\ia-contas.mjs`, `interface\antigravity-acp.mjs`, `interface\ia-executor.mjs`):
  além do Claude Code, o app suporta o CLI oficial do Antigravity (`agy acp --include-default-customizations=false`, JSON-RPC 2.0
  em Node puro). Cada conta extra fica isolada fora do repositório em `%APPDATA%\VolktraEditor\contas\<provedor>\<id>\`
  (`USERPROFILE`/`HOME`/`GEMINI_HOME` para Antigravity; `CLAUDE_CONFIG_DIR` para Claude), preservando `APPDATA`/`LOCALAPPDATA`/`TEMP`/`PLAYWRIGHT_BROWSERS_PATH`.
  A fila ordenável de fallback fica em `projetos\ia-contas.json` (sem tokens) e é gerenciada na tela **Contas de IA** (`#tela-ia`,
  `interface\publico\ia-contas.js`, rotas `/api/ia/contas*`). Em erro de cota/limite/auth, o `ia-executor.mjs` marca cooldown
  na conta e retoma na próxima ativa (texto puro reenvia limpo; modo agente continua do disco com resumo das etapas já feitas).
  O servidor recusa estilo/transição que não conhece (servidor aberto antes de o estilo existir) em vez de trocar pelo padrão.
  **Quando rodar por esse botão não há ninguém para responder:** nunca perguntar; decidir, anotar e listar as dúvidas
  na última mensagem (é ela que aparece para o usuário). Escrever em português, inclusive as descrições dos comandos.
- **Conferir em vez de refazer**: "Editar agora" num vídeo que JÁ tem `video_editado.mp4` (botão "✔ Conferir se está ok"
  no painel; em Meus vídeos o botão é "Editar / ajustar") = o Claude só valida (skill conferir-video) e só refaz se achar problema real.
  Num ajuste, primeiro vê se ele já está feito. O `edicao-claude.mjs` dá "pronto" se o Claude terminou bem e a saída existe
  (`refeito` no claude.json diz se gerou de novo).
- **Menu Roteiro** (`interface\roteiro-claude.mjs`, POST `/api/roteiro`): ideia + tipo/duração/tom → `claude -p --tools ""
  --no-session-persistence` numa pasta temporária → texto (título, roteiro com tempos e "Na tela:", legenda do post, hashtags) só
  para copiar. **O roteiro não é salvo** (nem pasta, nem sessão). Um roteiro por vez; fechar a tela mata o processo.
  **Perfis de roteiro** (`interface\roteiro-perfis.mjs`, `projetos\perfis-roteiro\<id>.json`, a atualização não mexe): nome, sobre o
  canal, regras e até 12 roteiros-modelo (anexar .txt/.md/.srt/.vtt ou colar; Word/PDF = copiar e colar) + as escolhas padrão
  (tipo/duração/tom/público/chamada). Com perfil, o `/api/roteiro` recebe `perfil: <id>` e o servidor lê o perfil e põe os modelos
  no pedido (os mais novos primeiro, até 60 mil letras, entre `<modelo>`; copiar o estilo, nunca o conteúdo). "⭐ Guardar no perfil"
  acrescenta o roteiro da tela (com as mudanças do usuário) como mais um modelo. Rotas: GET/POST `/api/roteiro/perfis`,
  GET `/api/roteiro/perfis/<id>`, POST `.../<id>/modelo`, DELETE `.../<id>/apagar`. O último perfil usado volta sozinho (localStorage).
  Andamento ao vivo: `stream-json --include-partial-messages` → o servidor responde em NDJSON (`etapa`/`texto`/`fim`/`erro`)
  → janela `#m-roteiro` com etapas, cronômetro e o texto aparecendo enquanto o Claude escreve (Cancelar / Esc para).
- **Menu Importar biblioteca** (`interface\biblioteca.mjs`): o usuário anexa vídeo(s) de exemplo → `projetos\estilo-<nome>\`
  (vídeos + `pedido.json` com `tipo: "estilo"`, `observacoes`) → o mesmo motor do "Editar agora" (`criarEditor(..., { prefixo: 'estilo-',
  saida: 'exemplo.mp4', prompt: promptEstilo })`) manda o Claude estudar quadro a quadro (`folha.mjs --pasta estilo-X --de <vídeo>`),
  escrever `analise.md`, criar o estilo no `motor\visuais.mjs` (+ animado.html/cenas-motion.js/tres.js, skill video-animado, CLAUDE.md),
  o modelo `exemplos\animado-<id>`, a miniatura `interface\publico\estilos\<id>.jpg`, `estilo.json` e `exemplo.mp4` na pasta.
  Só a gramática de edição: nunca copiar logo/personagem/foto/música do exemplo. Rotas `/api/estilos/<id>/(arquivo|concluir|criar|edicao|cancelar|abrir)`
  e `POST /api/estilos/de-link` ("🧬 Clonar estilo" da área YouTube: baixa o vídeo e já começa).
  O servidor relê o `visuais.mjs` quando ele muda e a tela do Vídeo animado cria sozinha o cartão de todo estilo que não tem cartão fixo,
  toda vez que a tela é aberta (`AN.atualizarEstilos`; não precisa reabrir o servidor nem editar o index.html).
  **Excluir estilo** ("🗑 Excluir" no rodapé dos cartões de Estilos de vídeo e Importar biblioteca, janela `#m-excluir`):
  `DELETE /api/estilos/biblioteca/<estilo>` ou `DELETE /api/estilos/<pasta>/excluir` (rotas próprias) → as pastas `projetos\estilo-*` do
  estilo vão para a Lixeira e o id entra em `projetos\estilos-excluidos.json` (id → data). O código do estilo **fica** no `visuais.mjs`
  (vídeos já feitos com ele refazem igual); o `/api/visuais` tira os excluídos de `estilos` e manda `excluidos` (a tela do Vídeo animado
  esconde o cartão, até os fixos). O estilo padrão não pode ser excluído; recusa se o Claude está mexendo nele ou o vídeo ainda baixa.
  Trazer de volta: chips "↺" no fim de Estilos de vídeo (`POST /api/estilos/biblioteca/<estilo>/restaurar`). Estilo criado depois
  com o mesmo id (estilo.json mais novo que a exclusão) volta a aparecer sozinho.
  Listas que se atualizam sozinhas (Meus vídeos, Importar biblioteca) usam `trocarHtml`: só redesenham se mudou e a animação de entrada
  dos cartões roda só na 1ª vez (senão os cartões piscam a cada 3 s). As pastas `estilo-*` não aparecem em "Meus vídeos".
- O `editar.mjs` grava em `trabalho\saida-parcial.mp4` e só troca o `video_editado.mp4` no fim (cancelar no meio não estraga o anterior).
- Quando o usuário pedir "edite o vídeo video-<nome>": ler o `pedido.json`, montar o `edicao.json`
  a partir do roteiro (o formato já vem escolhido no pedido — não precisa perguntar) e seguir o "Como fazer".
  Se houver mais de um vídeo, juntar na ordem da lista `videos`.
- **Previsão da edição do Claude** (`interface\edicao-claude.mjs`): cada "Editar agora" que termina anota tipo (formato/cortes/carrossel/
  estilo), se foi ajuste, tempo, passos (`num_turns`) e custo equivalente na API (`total_cost_usd`) em `projetos\historico-claude.json`
  (até 300; na 1ª vez começa com as edições guardadas nos `claude.json`). `GET /api/projetos/<id>/previsto[?ajuste=1]` = mediana das
  últimas 8 que deram certo do mesmo tipo → aparece na tela "Pedido salvo" e no painel durante a edição ("costuma levar ~X").
  O custo é só referência: no plano Pro/Max ele sai da cota da conta, não é cobrado à parte.
- **Banco de mídia** (menu, seção Áudio) e **🎬 Editor de cenas** (Meus vídeos, vídeos animados): ver `.claude\docs\midia.md` e `editor-tela.md`.
