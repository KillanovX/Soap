# Editor de linha do tempo (🎬 Editor)

> Parte do CLAUDE.md do VolktraEditor (as regras gerais continuam lá). Ler antes de mexer nesta área.

## EDITOR DE LINHA DO TEMPO (na tela, sem o Claude)
Botão **🎬 Editor** em Meus vídeos (vídeos `somente-video` e `video-narracao` já editados). Código: `interface\editor-tela.mjs` (rotas
`/api/projetos/<id>/editor[/fonte|/aplicar]`) + `interface\publico\editor.js`/`editor.css`.
- **Prévia na hora**: o navegador toca o vídeo-FONTE (original, ou `trabalho\enxuto.mp4` se tem pausas/trechos cortados) e desenha por cima
  legenda (blocos, tema, palavra falada), textos que pulam (tamanho, giro, pulo), zoom e logo da marca, imitando o editar.mjs.
  Trecho marcado para cortar é pulado na prévia. Nada muda no vídeo pronto até **Aplicar e gerar vídeo**.
- Linha do tempo: faixas Fala (palavras), Textos (arrastar = mover; puxar a ponta = duração) e Cortes. Painel do item: texto, cor, zoom,
  som, final; palavra (trocar / tirar da legenda); geral (zoom do começo, altura e tamanho da legenda). Atalhos: espaço, I/O/X (cortar
  trecho), T (texto novo), Delete, Ctrl+Z, setas (1 quadro; Shift = 1 s). Enter/Esc saem do campo.
- Aplicar (`POST .../editor/aplicar`): grava no edicao.json — `carimbos`, `sons`, `correcoes` (pelo índice do palavras.json),
  `zoomInicio`, `legenda.y`/`tamanho` e **`remover`** (cortes: a tela manda no tempo da fonte e o servidor converte para o tempo do
  original pelos trechos do `trabalho\enxugar.json`; textos e sons depois do corte andam para trás) — e roda `enxugar.mjs` (se tem pausas
  ou `remover`) + `editar.mjs`, sem IA. O `enxugar.mjs` aceita `remover` mesmo sem `enxugar` (aí só tira esses trechos) e guarda o
  índice `i` de cada palavra no `palavras_enxuto.json`.
- A tela solta o vídeo da prévia antes de aplicar e o servidor fecha o arquivo quando o player desiste (`enviarStream`): no Windows um
  arquivo aberto não pode ser trocado.

## EDITOR DE CENAS (vídeo animado, na tela, sem o Claude)
Botão **🎬 Editor de cenas** em Meus vídeos (vídeos animados já gerados). Código: `interface\editor-cenas.mjs` (rotas
`/api/projetos/<id>/cenas[/estimar|quadro|previa|aplicar|job|cancelar|arquivo]`) + `interface\publico\cenas.js` (janela `#m-cenas`, CSS no `editor.css`).
- Linha do tempo com as faixas **Cenas** (cada bloco = uma cena; puxar a borda direita = duração), **Fala** (palavras da narração, só
  para guiar) e **Refazer** (os pedaços de 5 s que vão ser desenhados de novo). O vídeo que toca é o já gerado; as mudanças aparecem por
  **🖼 Ver com as mudanças** (um quadro da cena escolhida, `animado.mjs --config trabalho\edicao-editor.json --t`) e **▶ Prévia de 10 s**
  (`--trecho`, sem legenda/música/efeitos, com a narração por cima; aproveita os quadros já desenhados).
- Painel da cena: textos simples (txt, titulo, sub, selo...), listas (um item por linha), itens com título/texto/valor, lados A/B da
  comparação, imagem/vídeo (materiais da pasta ou **🔎 Buscar no banco de mídia**), duração, transição de entrada e **Avançado (JSON)**.
  Ações: apagar, duplicar, mover ↑↓, cena nova (texto, título, lista, número, alerta, pergunta, final).
- **Com narração as cenas seguem a fala**: a borda muda só a troca entre a cena e a próxima (o total não muda), apagar faz a vizinha
  ocupar o tempo, "duplicar" vira **✂ Dividir em duas** e mover ↑↓ fica desligado (também quando alguma cena tem `t` fixo).
  Sem narração, mudar a duração/apagar/duplicar empurra as cenas seguintes e os `carimbos`/`sons` avulsos andam junto.
- Cada mudança pede `--estimar` (500 ms depois): o motor devolve os tempos de verdade de cada cena e quantos pedaços mudam; o rodapé
  mostra "Vai desenhar N de M pedaços · ~X". **Aplicar e gerar** guarda o edicao.json anterior em `trabalho\edicao-antes-do-editor.json`,
  grava o novo e roda o `animado.mjs` (render incremental). Recusa se o Claude está editando o vídeo.
- **3 Faixas de Áudio Editáveis (Narração, Efeitos e Música):**
  - **Narração** e **Música** exibem clips com waveform (`/cenas/audio-picos`), arrastáveis para mover, bordas esquerda/direita para cortar/trimar, divisão na agulha (`S` / botão **Dividir áudio**), volume, fade-in/out, mudo e **Ducking automático (sidechain)** na música (`edicao.json → audioEditor`).
  - **Efeitos** exibe cada som de `edicao.json → sons` (`{ t, som, vol }`) como bloco individual arrastável/editável + botão **+ Efeito**.
  - **Mix ao vivo:** prévia multitrack em tempo real via Web Audio API sincronizada com o `<video>` usando `/cenas/stems/<musica|efeitos|narracao>`.
  - **Remixagem rápida:** quando apenas o áudio muda (`sons` / `audioEditor`), **Aplicar** recompõe `efeitos.wav` e roda `motor\mixar.mjs` com `-c:v copy` (~3–5 s, `-14 LUFS / -1,5 dBTP`) sem redesenhar frames de vídeo.
