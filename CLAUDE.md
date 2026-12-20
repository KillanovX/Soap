# VolktraEditor

## Visão geral
VolktraEditor é uma máquina de geração de conteúdo digital para marketing em redes sociais
(Instagram, TikTok, YouTube Shorts, Kwai etc.). O objetivo é produzir, de forma automatizada
e em escala, conteúdo pronto para publicação nessas plataformas.
O código usa caminhos relativos: funciona em qualquer pasta e em qualquer PC.

## Padrão de formato (obrigatório)
Todo conteúdo gerado é **mobile-first, vertical, proporção 9:16**.

| Item            | Padrão                         |
|-----------------|--------------------------------|
| Proporção       | 9:16 (vertical)                |
| Resolução base  | 1080 x 1920 px                 |
| Vídeo           | MP4 (H.264 + AAC), 30 fps      |
| Imagem          | PNG ou JPG                     |

- Nunca gerar conteúdo horizontal ou quadrado, a menos que seja pedido explicitamente.
- **Carrossel do feed** (menu Carrossel / post, "Feed 4:5") sai em **1080×1350** (4:5, o tamanho do carrossel do Instagram);
  "Stories" sai em 1080×1920. Thumbnail do YouTube = 1280×720 (16:9); a "capa" de Reels/TikTok = 1080×1920.
- **Horizontal 16:9 (1920×1080) para YouTube longo**: na interface o usuário escolhe "Proporção do vídeo"
  (vertical ou horizontal) e isso vai em `pedido.json` → `"orientacao"`. Ao montar o `edicao.json`, copiar
  `"orientacao": "horizontal"` (o padrão é vertical). O `editar.mjs` e o `tutorial.mjs` ajustam tudo:
  - horizontal: legenda 76 px em y≈870 (até 4 palavras / ~26 letras), textos que pulam em y≈330 (tutorial: 560),
    legenda do tutorial em y≈1000, layout do tutorial com cabeçalho em cima e janela larga.
  - vídeo com proporção diferente da saída (ex.: vídeo em pé num vídeo horizontal) entra inteiro no meio com
    **fundo borrado**; `"encaixe": "cortar"` no `edicao.json` preenche a tela cortando as bordas.
- Respeitar as **safe zones** das plataformas: manter texto e elementos importantes longe
  do topo (~250 px) e da base (~350 px), onde ficam a interface, a legenda e os botões do app.
- Textos devem ser legíveis em tela de celular (fontes grandes, alto contraste).

## Tipos de conteúdo
- Vídeos curtos (Reels, TikTok, Shorts) — editados, tutoriais, animados do zero, **cortes de vídeos longos** e **cortes em pé de
  vídeos animados deitados** (o motor desenha cada trecho de novo em 9:16; skill cortes); nos dois, "⚡ Melhores momentos" junta
  vários trechos do vídeo inteiro num Short só (`"trechos"` no corte)
- Posts/carrosséis verticais e Stories em imagem (menu Carrossel / post)
- Thumbnails do YouTube e capas de Reels/TikTok (menu Thumbnail)
- Legendas, hashtags e roteiros (copy) que acompanham cada peça

## Stack

### Linguagem e base
- **Node.js (LTS)**, JavaScript em arquivos **`.mjs`** (ES modules).
- **Sem Python** — tudo é feito em Node. Nunca propor scripts ou ferramentas em Python.
- No Windows, rodar sempre **`npm.cmd`** (e `npx.cmd`), pois o PowerShell bloqueia `npm`/`npx`.
- Criar atalhos **`.bat`** para o usuário rodar as tarefas com dois cliques.

### 3D e animação
- **three.js r170** (`three` 0.170.0 no `package.json`). O 3D vive no VÍDEO ANIMADO: `tres.js` (Kit Premium: `premium\motor\tres.js`)
  (ver "ELEMENTOS 3D"), desenhado dentro da página `motor\animado.html`.
- Modelos 3D **gerados por código** (scripts Node + three.js + `GLTFExporter`), salvos em **`.glb`**.
  **Não usar Blender.**
- Comprimir modelos grandes com **meshopt**.

### Gravação do vídeo
- **Playwright 1.48.2** abre a página de render no Edge/Chrome com aceleração de GPU (Direct3D)
  e captura **quadro a quadro**.
- **ffmpeg** via **`ffmpeg-static` 5.2.0** junta quadros + áudio no MP4.
  - Codificação por GPU, nesta ordem de tentativa: **NVENC → Quick Sync → AMF**; se nenhuma funcionar, **x264**.
- Gravação em **pedaços de 5 s**, vários em paralelo, com **retomada** de onde parou se for interrompida. No vídeo animado o render é
  **incremental**: refazer depois de um ajuste só desenha de novo os pedaços cujas cenas mudaram.

### VERSÃO GRÁTIS × KIT PREMIUM
- O programa (motor + todos os menus) é grátis e vem com as **bibliotecas vazias**: só o estilo `padrao` (Explicativo), a transição
  `corte`, a paleta `volktra`, o tema de legenda `classico` e as fontes do programa. O usuário cria o resto: estilos (Importar biblioteca),
  sons e músicas (Sons e músicas), fontes (Fontes).
- O **Kit Premium** é a pasta **`premium\`** na pasta principal (`premium\kit.json` = instalado). O motor soma o que tem lá sozinho
  (`motor\premium.mjs`): estilos, paletas e transições, as músicas e os efeitos gerados por código, temas e jeitos de legenda, filtros de cor,
  elementos por cima do vídeo, fontes (copiadas para `fontes\`), modelos por área, modelos de carrossel/thumbnail, banco de ganchos e as
  cenas de motion design e 3D. **Com o kit instalado, ler `premium\docs\kit.md`** antes de montar um vídeo.
- **Antes de usar um estilo, transição, música, efeito, tema ou cena, confira se existe** (`node motor\premium.mjs`, `node motor\visuais.mjs`,
  `node motor\efeitos.mjs`, `node motor\sons.mjs`). Sem o kit: sem música (ou a do usuário), efeitos só os que ele importou, cenas só as
  da página (titulo, texto, lista, numero, cards, comparacao, passos, grafico, tabela, imagem, alerta, pergunta, final, cinetico, terminal, video).
  O que faltar o motor pula com um aviso; avise o usuário na última mensagem. **Pedido de vídeo animado que nenhuma cena faz** (ex.: "um sistema
  solar em 3D") → o Claude **cria uma cena do usuário** em `cenas\<id>\` (2D ou 3D com three.js, também no grátis), testa e usa; ela fica
  no menu Cenas para os próximos vídeos (skill video-animado, "CENAS DO USUÁRIO"). Nunca copiar personagem/logo/textura de jogo ou marca.
- Coisa nova criada para um usuário (estilo, música, efeito) vai no motor (`visuais.mjs`, `musica.mjs`, `efeitos.mjs`), nunca dentro de `premium\`
  (a pasta do kit é trocada inteira quando sai versão nova dele).

### Inteligência artificial
- **Whisper local** via **`@huggingface/transformers` 3.8.1** (modelos `Xenova/whisper-base` e
  `Xenova/whisper-small`): legenda palavra a palavra.
- **Claude (Claude Code)** faz o resto: escreve cenas, modelos, scripts e confere as folhas de teste.
- **Narração por IA (opcional, menu Áudio > Gerar narração):** suporta **Google AI Studio (`gemini-3.8-flash-tts` / `flash-lite-tts`)** e **Google Cloud TTS (`Chirp 3: HD`)** usando chaves do próprio usuário salvas no cofre DPAPI em **Configurações** (ver `.claude\docs\narracao-ia.md`). Gravação própria continua 100% suportada.

### Áudio
- Efeitos sonoros e música **gerados por código em Node** (efeitos no **`motor\efeitos.mjs`**; música no **`motor\musica.mjs`**)
  + os que o usuário importa na **biblioteca de sons** (`sons\`, ver "BIBLIOTECA DE SONS E MÚSICAS").
- **Músicas** (`"musica"`: id de uma música do programa ou da biblioteca do usuário, ou `false`): o `musica.mjs` é o motor; as receitas
  prontas vêm do Kit Premium (`node motor\musica.mjs --tocar <id>` testa; a lista está na tela Sons e músicas). Cada uma tem estrutura (intro sem bateria → parte A → parte B com melodia e uma "subida" antes → quebra nos vídeos longos) e
  **cada vídeo sai numa versão diferente**: tom, andamento (±4%), sequência de acordes, arpejo e melodia sorteados pela pasta do vídeo
  (o mesmo vídeo refeito sai igual; `"musicaSemente": N` no edicao.json troca a versão). Os seletores de música da tela têm "▶ Ouvir"
  (amostras em `premium\publico\musicas\<id>.mp3`; **mudou uma música → rodar `node motor\musica.mjs --amostras`**).
  Teste: `node motor\musica.mjs --tocar lofi --semente 5 --dur 40`. Música padrão de cada estilo = `musica` no `ESTILOS`.
- Volume normalizado em **-14 LUFS**.
- **Som do lugar e momento** (opcionais no edicao.json): `ambiente` (vento, lava, caverna...), `eco` (efeitos com reverberação),
  `musicaHumor` (perigo/calmo/acao/vitoria) e `musicaSilencio` (música some antes do susto) — skill audio.
- **Ducking**: a música abaixa automaticamente quando a voz fala.

## PADRÃO DE EDIÇÃO DE VÍDEO
Quando o usuário mandar um vídeo para editar, seguir este padrão:

### Legenda
- Toda a fala vira legenda, reconhecida com o Whisper local (`Xenova/whisper-small`, em pedaços de 10 s,
  porque em pedaços longos com som de jogo ou música ele perde fala; vídeo de mais de 10 min usa 20 s). Corrigir na mão nomes e
  palavras que o Whisper erra e **avisar o usuário dos trechos com dúvida**.
- **`transcrever.mjs`**: 3 pedaços ao mesmo tempo em processos "ajudantes" (2 núcleos cada; medido: 3x2 = melhor, mais processos
  ficam MAIS lentos), pula pedaço em silêncio, **retoma de onde parou** (`trabalho\audio16k.f32` + `transcricao-parcial.json`) e
  grava `trabalho\transcricao.json` (de qual arquivo saiu). Saída para máquina: `PROGRESSO {json}` e `FIM {json}`; o fim de verdade é
  o código de saída — **nunca detectar fim/erro procurando "erro" no texto** (a fala pode ter "errou"). Placa de vídeo (DirectML)
  não serve: o decodificador do Whisper sai vazio nela e só o codificador na placa não acelera. Python (faster-whisper) e Whisper por
  API paga continuam proibidos.
- **Fonte padrão: Arial Black** (`fontes\ariblk.ttf`). O usuário pode escolher outra da **biblioteca de fontes**
  para cada vídeo (ver "BIBLIOTECA DE FONTES"); a posição e o tamanho da legenda também podem mudar por vídeo.
- Tamanho 92 px (em 1080×1920), letra branca, **contorno preto de 8 px** e sombra, tudo em MAIÚSCULAS,
  sem ponto nem vírgula no fim (mantém ? e !).
- **A palavra que está sendo falada fica em AMARELO** (#FFE500); as outras ficam brancas.
- De 1 a 3 palavras por vez (no máximo ~18 letras), trocando em vírgula, ponto ou pausa; o bloco entra com um "pop" (cresce e assenta).
- **Posição: centralizada na horizontal e na METADE DA METADE DE BAIXO da tela (y ≈ 1440 de 1920).**
  Não usar no centro da tela. Se o vídeo original tiver texto nessa altura, desviar só nesse trecho.

### Edição e efeitos
- Textos grandes que "pulam" nos momentos-chave (Arial Black ~118 px, contorno grosso, levemente
  inclinados, entram grandes e assentam): verde = sucesso, vermelho = erro/bug, branco = novo assunto,
  dourado = final/destaque. Ficam acima da legenda (y ≈ 720), longe das safe zones.
- Zoom rápido de impacto (punch-in) em cada texto que pula; zoom no começo; zoom lento + flash branco no final.
- Efeitos sonoros gerados por código (sem baixar nada): sininho em "sucesso", "whoosh" em assunto novo,
  buzina de erro em "bug/erro", "boom" + fanfarra no final. Volume dos efeitos ~0,55 do áudio original
  (`"volumeEfeitos"` no edicao.json muda o vídeo todo; cada som avulso aceita `"vol"`; história narrada = 0,15–0,25, bem baixinho).
  Os efeitos prontos vêm do Kit Premium (dezenas: ding, whoosh, boom, erro, fanfarra, subida, suspense, moeda, glitch... e pacotes de games,
  terror, notícia, ASMR e desenho); sem o kit, só os que o usuário importou. Lista do que existe: `node motor\efeitos.mjs`. Cada som sai um pouco diferente a cada vez (tom, volume, lado; sorteio
  fixo por nome + tempo, então refazer o vídeo não muda o áudio); `"variarSons": false` desliga.
- Áudio final normalizado em -14 LUFS; vídeo em 1080×1920, 30 fps, H.264 pela placa de vídeo + AAC.
- Gerar também `legenda.srt` para subir na plataforma.

### OS DOIS FORMATOS DE EDIÇÃO — NENHUM é o padrão
O usuário diz qual formato quer ANTES de pedir a edição. **Se ele não disser, perguntar** antes de editar
(não adivinhar pelo conteúdo da pasta).
| Formato | Quando | Modelo de `edicao.json` |
|---|---|---|
| **Somente vídeo** | a fala já está no próprio vídeo; a legenda sai do áudio do vídeo; sem música (a não ser que ele peça) | `exemplos\somente-video\edicao.json` |
| **Vídeo + narração** | vídeo só com som de fundo + áudio de narração do usuário; legenda sai da narração; som original abaixa na fala; música de fundo | `exemplos\video-narracao\edicao.json` |


### Ao montar o `edicao.json` a partir do `pedido.json` (vale para todos os tipos)
- `"orientacao"` (horizontal), `"marca": "<id>"`, `"recorte"` + `"encaixe"`, `"enxugar"` e a `"legenda"` (fonte, tamanho, `y` se não for
  null, `"ativa": false` se pediu sem legenda, tema e as cores/estilo que ele mudou). Hashtags do pedido nas legendas de post.
- Webcam por cima (`pedido.webcam`) e o recorte o `editar.mjs` já lê do pedido. Pessoa na câmera (`pedido.fundoNovo`): o app já gerou
  `trabalho\fundo.mp4` → `"video": "trabalho/fundo.mp4"` e `"recorte": false`. Detalhes: `.claude\skills\editar-video\referencia.md`.
- "Chamada no final" vazia no pedido → o Claude escolhe uma que combine com o assunto.
- Avisar o usuário: vídeo de baixa resolução, conteúdo de terceiros (direitos), e-mail/senha/dado pessoal na tela,
  números/leis/prazos que o Claude completou sozinho.
- **Rodando pelo botão "Editar agora" não há ninguém para responder:** nunca perguntar; decidir, anotar e listar as dúvidas na
  última mensagem (é ela que aparece para o usuário). Escrever em português, inclusive as descrições dos comandos.
- Quando o usuário pedir "edite o vídeo video-<nome>": ler o `pedido.json`, montar o `edicao.json` a partir do roteiro (o formato
  já vem no pedido) e seguir o "Como fazer". Mais de um vídeo = juntar na ordem da lista `videos` (`juntar.mjs`).

### Como fazer
1. Criar a pasta `projetos\video-<nome>\` e colocar o vídeo original nela.
2. Criar `projetos\video-<nome>\edicao.json` copiando o modelo do formato escolhido (`exemplos\somente-video` = somente vídeo;
   `exemplos\video-narracao` = vídeo + narração) e ajustando `video`, `narracao`, `correcoes` e `carimbos`.
3. `node motor\transcrever.mjs --pasta video-<nome>` → `palavras.json` (conferir o texto e corrigir no `edicao.json`).
4. `node motor\editar.mjs --pasta video-<nome>` → `video_editado.mp4` + `legenda.srt`.
5. Criar o atalho `projetos\video-<nome>\Editar video do <nome>.bat` (começa com `cd /d "%~dp0..\.."`, ver "Organização das pastas").
- O padrão global (fonte, tamanho, cores, posição da legenda, sons) fica no topo do `motor\editar.mjs`;
  só mudar lá se o usuário pedir mudança para TODOS os vídeos. Ajustes de um vídeo só vão no `edicao.json` dele.
- Bibliotecas: `package.json` na pasta principal, instaladas em `node_modules\`. Os scripts pegam tudo via
  **`motor\dependencias.mjs`** (ffmpeg, playwright, transformers). **Nunca usar caminhos fixos de disco** (`C:\...`, `E:\...`):
  o VolktraEditor tem que rodar em qualquer pasta/PC.


## SKILLS DO PROJETO E CONFERÊNCIA
- Pasta **`.claude\skills\`** (o Claude Code carrega sozinho; o botão "Editar agora" libera a ferramenta `Skill`):
  `editar-video` (roteiro geral + critério editorial: gancho em 1,5 s, ritmo de 3–6 s), `escutar-fala` (Whisper e correções),
  `audio` (voz, sons, música, ducking, LUFS), `motion-graphics` (carimbos, zoom, legenda animada, câmera/setas/cliques/borrar),
  `video-tutorial`, `video-animado` (vídeo feito do zero), `cortes` (vídeo longo → curtos), `carrossel` (post em imagens) e
  `conferir-video` (checklist antes de entregar). Regras novas para todos os vídeos vão no CLAUDE.md;
  o "como fazer bem" vai na skill.
- **`node motor\conferir.mjs --pasta video-X`**: mede o vídeo pronto (resolução, fps, codecs, LUFS, pico, silêncios,
  carimbos sobrepostos/sem final, falta do .srt, **ritmo**: trechos parados e planos longos — `motor\ritmo.mjs`) e lista AVISOS. `--de ARQUIVO` confere outro arquivo; `--palavras`
  lista o `palavras.json` com o número de cada palavra (o usado em `correcoes`); `--pasta voz-X` confere a voz aprimorada.
- **`node motor\juntar.mjs --pasta video-X`**: junta os vídeos da lista `videos` do pedido (ou `--videos a.mp4,b.mp4`)
  em `juntado.mp4` (tamanho do primeiro, 30 fps) → usar `"video": "juntado.mp4"`.

## Organização das pastas
O que é GLOBAL fica fora, na pasta principal; o que é de UM vídeo fica na pasta dele.
**Todos os vídeos e narrações ficam juntos em `projetos\`** (`projetos\video-*`, `projetos\voz-*`) — nunca soltos na
pasta principal. A pasta principal fica só com:
```
Abrir VolktraEditor.bat · Instalar VolktraEditor.bat · Atualizar VolktraEditor.bat · LEIA-ME.txt · README.md · CLAUDE.md · package.json · package-lock.json
.claude\  cenas\  exemplos\  fontes\  interface\  licencas\  modelos-voz\  motor\  node_modules\  premium\ (só com o Kit Premium)  projetos\  sons\
```
- **`exemplos\`** — os MODELOS de `edicao.json` (é daqui que se copia ao montar um vídeo novo):
  `somente-video`, `video-narracao`, `tutorial` (só o edicao.json, sem vídeo), `animado` (estilo Explicativo, com `Gerar exemplo animado.bat`),
  `cortes` e `carrossel` (só o edicao.json). Os modelos de cada estilo do Kit Premium ficam em `premium\exemplos\animado-<estilo>`; os de estilos
  criados pelo usuário, em `exemplos\animado-<estilo>` (rodar com `--pasta <pasta do modelo>`).
  Não apagar: sem esses modelos o Claude não tem de onde partir.
- Nos comandos, `--pasta video-X` funciona: o `resolverPasta()` do `motor\dependencias.mjs` procura
  primeiro em `projetos\` (também aceita `--pasta projetos\video-X`). Script novo do motor: usar `resolverPasta`, não `path.resolve(RAIZ, ...)`.
- O servidor e o "Editar agora" usam `projetos\` (constante `PROJETOS`); a pasta é criada sozinha se não existir.
- Atalho `.bat` de um vídeo começa com `cd /d "%~dp0..\.."` (sobe 2 níveis) e abre `projetos\video-X\video_editado.mp4`.
- A logo fica em `interface\logo.jpg`; o `instalacao.json` (resultado do instalador) fica em `motor\`.
- `motor\` — scripts que servem para todos os vídeos (`transcrever.mjs`, `editar.mjs`, `tutorial.mjs`,
  `tutorial.html`, `animado.mjs`, `animado.html`, `visuais.mjs` (paletas, ícones, estilos de edição e transições),
  `premium.mjs` (carrega o Kit Premium), `amostras-transicoes.mjs`, `previas-estilos.mjs` (prévias em pé/deitada de cada estilo), `folha.mjs`, `fontes.mjs`, `temas.mjs`,
  `voz.mjs`, `conferir.mjs`, `juntar.mjs`, `ritmo.mjs` (trechos parados), `cortes-animado.mjs` (cortes em pé de animado), `enxugar.mjs` (corta pausas/vícios), `fala.mjs` (tira [Música] e laços do Whisper), `aovivo.mjs` (grava live ao vivo), `chat.mjs` (chat da live), `marca.mjs` (Brand Kit), `cortes.mjs` (vídeo longo → curtos),
  `carrossel.mjs` (slides em imagem), `midia.mjs` (banco de mídia livre), `cenas.mjs` (cenas do usuário), `efeitos.mjs` (efeitos sonoros), `musica.mjs` (músicas), `sons.mjs` (biblioteca de sons do
  usuário), `dependencias.mjs`, `instalar.mjs`) + `motor\modelos\` (modelo local de ruído).
- `cenas\` — cenas de vídeo animado criadas pelo Claude para o usuário (`cenas\<id>\cena.js` + `cena.json`; menu Cenas). É do usuário:
  fora do git e do pacote, a atualização nunca mexe. Criada sozinha na 1ª cena.
- `modelos-voz\` — modelos do Whisper (baixados pelo instalador). `node_modules\` — bibliotecas (o instalador refaz).
- `projetos\voz-<nome>\` — uma pasta por narração aprimorada (ver "APRIMORADOR DE VOZ").
- Uma pasta `video-*` com um arquivo `oculto.txt` não aparece em "Meus vídeos". Apagar o `oculto.txt` faz voltar.
- `interface\` — a interface gráfica (servidor + tela).
- `fontes\` — biblioteca de fontes usada por todos os vídeos (+ `fontes.json`).
- `projetos\video-<nome>\` — uma pasta por vídeo:
  - o vídeo original, `edicao.json` (ajustes desse vídeo), `palavras.json` (fala reconhecida),
    `video_editado.mp4` (pronto), `legenda.srt` e o atalho `Editar video do <nome>.bat`;
  - `materiais\` — (vídeo animado) imagens de apoio enviadas pelo usuário;
  - `trabalho\` — arquivos intermediários (`legenda.ass`, `efeitos.wav`, `filtro.txt`, `enxuto.mp4`, `cortes\NN\`); pode apagar, o motor refaz
    (botão **🧹 Limpar arquivos temporários** em Meus vídeos; guarda o que não se refaz, ver `.claude\docs\interface.md`).
  - `cortes\` (pedido "cortes") e `carrossel\` (pedido "carrossel") — o resultado desses pedidos;
  - `thumb.jpg` / `capa.jpg` — feitas no menu Thumbnail.
- `projetos\thumbs\` — thumbnails feitas sem projeto.
- Nunca deixar arquivo de um vídeo solto na pasta principal, nem script global dentro da pasta de um vídeo.
- Avisar o usuário se o vídeo original for de baixa resolução (fica borrado em 1080×1920)
  e se for conteúdo de terceiros (direitos para postar).


## MAPA DAS ÁREAS — ler o arquivo ANTES de trabalhar ou mexer na área
Os detalhes de cada área ficam fora deste arquivo (para ele não pesar em todo pedido). Valem como se estivessem aqui.
| Área | Arquivo |
|---|---|
| Editar vídeo: somente vídeo (pausas, fundo/rosto, recorte), webcam por cima, vídeo + narração | `.claude\skills\editar-video\referencia.md` |
| Vídeo tutorial | `.claude\skills\video-tutorial\referencia.md` |
| Vídeo animado: cenas, estilos de edição, transições, motion design, elementos 3D, cenas do usuário (`cenas\`) | `.claude\skills\video-animado\referencia.md` |
| Cortes para Shorts (live ao vivo, chat, revisão, layout, rosto, link) | `.claude\skills\cortes\referencia.md` |
| Carrossel / post | `.claude\skills\carrossel\referencia.md` |
| Kit Premium (só quando a pasta `premium\` existe): legenda gigante/emoji/colorida/tremer, elementos por cima, filtros de cor, modelos por área, ganchos, músicas e sons novos | `premium\docs\kit.md` |
| Aprimorar voz | `.claude\docs\voz.md` |
| Narração por IA, Chaves API, Roteiros Salvos e Mixagem 3 pistas | `.claude\docs\narracao-ia.md` |
| Catálogo Explainer (132 estilos 2D/3D + `readcheck` + `motor\explainer.mjs`) | `.claude\docs\explainer.md` |
| Fontes, sons e músicas, temas da legenda | `.claude\docs\bibliotecas.md` |
| Minha marca (Brand Kit) | `.claude\docs\marca.md` |
| Editor de linha do tempo (🎬 Editor) e Editor de cenas do vídeo animado | `.claude\docs\editor-tela.md` |
| Banco de mídia livre (fotos e vídeos sem direitos: Pexels, Pixabay, Openverse, Wikimedia) | `.claude\docs\midia.md` |
| Thumbnail e Gravar narração | `.claude\docs\thumbnail-gravar.md` |
| Área YouTube | `.claude\docs\youtube.md` |
| Interface gráfica (servidor, janela, menu, "Editar agora", Importar biblioteca) | `.claude\docs\interface.md` |
| Instalação | `.claude\docs\instalacao.md` |
| Atualizações (para quem já comprou) | `.claude\docs\atualizacao.md` |

### Regras da interface e do programa (resumo; detalhes em `.claude\docs\interface.md`)
- Servidor Node puro, só em 127.0.0.1. **Todo programa que o servidor chama leva `windowsHide: true`.**
- Textos da tela não falam em "navegador"/"aba"/"janela do servidor": o usuário vê um programa. **Nunca pôr etiqueta "NOVO".**
- Rota que apaga coisa = rota própria (servidor antigo responde 404 em vez de fazer outra coisa).
- YouTube: **só APIs oficiais**, credenciais do próprio cliente, tokens só no cofre; nada é publicado sem o usuário confirmar.
- **Todo `.bat` precisa de quebra de linha CRLF.**

## Design system
- Seguir `DESIGN.md` na raiz do repositório (Prisma) para cores, tipografia (`Sora` 500 para títulos, `Inter` 380/500/600 para UI/corpo), espaçamentos, formas (`9999px` pill em botões, `18px` em cards) e componentes, usando os tokens exportados em `interface\publico\design-tokens.css` e `interface\publico\tema.css` (`var(--...)`) — evitar valores fixos de cor/fonte em telas novas.
- O tema padrão é **Prisma Claro**, com alternância para **Escuro Clássico** em **Configurações** (`data-tema="prisma" | "escuro"`, salvo em `localStorage`). Palcos de mídia/vídeo, timeline e prévias de legenda/estilo permanecem com fundo escuro em ambos os temas para preservar contraste.
- Usar ícones SVG no estilo Lucide (`lucide.js` / `lucideIcon(...)`) em vez de emojis na interface.

## Convenções
- Idioma de comunicação com o usuário: português (Brasil).
- Manter as versões fixadas acima (three.js r170, Playwright 1.48.2, ffmpeg-static 5.2.0,
  @huggingface/transformers 3.8.1); não atualizar sem o usuário pedir.
- Regra nova (sem datas nem histórico): se vale para todo pedido, acrescentar aqui, curta, na seção certa; se é detalhe de uma área,
  vai no arquivo dela (ver "MAPA DAS ÁREAS"). Área nova = arquivo novo em `.claude\docs\` + uma linha no mapa.
