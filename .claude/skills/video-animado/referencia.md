# Vídeo animado — detalhes técnicos (cenas, estilos, transições, motion design, 3D)

> Parte do CLAUDE.md do VolktraEditor (as regras gerais continuam lá). Ler antes de mexer nesta área.

## VÍDEO ANIMADO — feito do zero
Vídeo explicativo/motion graphics **sem vídeo gravado**: o usuário manda o roteiro (ou só o assunto) e o Claude monta as
cenas. Narração e materiais de apoio (cards, quadros, ícones, prints, logo) são **opcionais**. Voz por IA continua proibida.
Pedido vem da interface (menu **Vídeo animado**) com `pedido.json` (`formato`/`tipo: "animado"`, `fala`: nenhuma|narracao,
`visual`, `duracao`: auto|30|60|90|180, `chamadaFinal`, `materiais` = imagens em `projetos\video-X\materiais\`).
- Código: `motor\animado.mjs` (campos explicados no topo) + `motor\animado.html` (desenha em canvas no Playwright, igual ao
  tutorial: pedaços de 5 s, 3 em paralelo, retoma) + `motor\visuais.mjs` (paletas volktra|azul|dinheiro|roxo|fogo|claro|jornal|papel|neon
  e ~60 ícones em linha; `node motor\visuais.mjs` lista). O acabamento (música, sons, narração, legenda, -14 LUFS) é o `editar.mjs`.
- Cenas: titulo, texto, lista, numero, cards, comparacao, passos, grafico, tabela, imagem, alerta, pergunta, final,
  cinetico, terminal e **3d** (elementos 3D — ver "ELEMENTOS 3D").
  **Vídeo do usuário** (`"tipo": "video"`): o `animado.mjs` tira os quadros do clipe com o ffmpeg (30 fps, cortados para preencher a
  tela) em `trabalho\video-quadros\<hash>\` e a página carrega o quadro de cada instante (`quadroVideo` no `window.desenhar`) →
  transições, carimbo, HUD, logo e título valem por cima. Sem `t`/`dur` dura o clipe. A legenda do `editar.mjs` aceita
  `"trechos": [[ini, fim]]` (s do vídeo pronto) para aparecer só sobre os vídeos de apoio, quando as outras cenas já escrevem a fala.
  **Speed ramp** (cena `video`): `"rampa"` = curva de velocidade no tempo da cena (`[[t, vel], ...]`, suave entre os pontos) ou atalho
  `"entrada"` (entra a 4x e assenta em 1x: o jeito "profissional" de pôr b-roll), `"saida"`, `"ambos"`; `"acelerar": [{ de, ate, vel }]` =
  trechos do CLIPE (s do arquivo) que passam rápido (instalação, carregamento, espera), com selo "▶▶ 6x" e whoosh (`seloRampa`/`somRampa: false`).
  Os quadros saem na velocidade normal e um mapa diz qual mostrar; no trecho rápido a página mistura os quadros que passam (borrão de
  movimento). A rampa gasta mais clipe: conferir que `de` + o trecho cabem no arquivo (senão o último quadro fica parado).
  **Motion blur** (`"motionBlur": true` ou `{ amostras: 6, obturador: 0.5, tudo: false }` no edicao.json): nas trocas que não são `corte`,
  na câmera dos prints (`modo: "tela"`) e na entrada dos cartões, cada quadro é a média de várias amostras no tempo (`amostrasDoQuadro`
  na `animado.html`). Custa ~6x só nesses trechos (~+60% num vídeo com troca a cada 4–5 s). Legenda, carimbos e webcam entram depois, nítidos.
  **Produto/venda** (no `motor\cenas-motion.js`): `caixa` (unboxing: caixa de papelão cai, treme, abre e a foto do produto
  sobe com raios de luz; `rotulo` na fita, `corCaixa`) e `anuncio` (cartão de anúncio de marketplace: foto, nome, estrelas
  acendendo, preço contando, cursor clica em "Comprar agora" → "Vendido!"). Ambas usam `imagem` dos materiais +
  `corte` [cima, dir, baixo, esq] para tirar sobras/marcas da foto.
  **Gancho de atenção** (no `motor\cenas-motion.js`): `balao` (balão vermelho + agulha gigante chegando + contador em %
  caindo com tiques; mapa de calor a partir de `calor` (5 s), estouro em câmera lenta em `estouro` (dur − 2,2) e volta à cena
  original). Os tiques usam a mesma conta (`balaoProg`) no animado.mjs — mudou de um lado, mudar do outro.
  Opções: `"em3d": true` (balão, agulha, pedaços do estouro e contador em 3D — `balao3d` no `tres.js`, mapa de calor pintado
  por cima no 2D), `"volta": false` (não volta para outro balão depois do estouro), `"tempoEstouro"` (duração da explosão, 1,2 s).
  Som `tique` (seno, sem ruído) para contagens rápidas: o `tecla` (ruído) em sequência estoura o pico no AAC.
  `"fundo": "preto"` no edicao.json (estilo cinetico) = preto puro em todas as cenas.
  Textos: `|` quebra · `*palavra*` destaque · `{palavra}` caixa · `~palavra~` itálico serifado. Ícone = nome, emoji ou `materiais/arquivo.png`.
- Sem narração: tempo de cada cena = tempo de leitura (`ritmo` ajusta); com narração: `t`/`ts` das cenas pelos tempos do `palavras.json`.
- Sons automáticos: som de troca em cada cena conforme a transição (whoosh; chicote/flash = whoosh-curto; glitch/pixels = glitch;
  escurecer/desfoque = whoosh-longo; estilo caderno = pagina), pop em cada item, ding em número/vencedor, subida + ding na resposta de
  pergunta/enquete, boom no final; título do estilo noticia = suspense; moeda 3D = moeda; diamante 3D/estrela/caixa = brilho;
  anúncio vendido = dinheiro; notificação do terminal = notificacao; coração da história = coracao; carimbo no caderno = rabisco.
- Música padrão **"suave"** (92 BPM). Sem narração o `editar.mjs` usa `compressor: true` + limitador final (pico ≤ -1 dBTP),
  porque só música + efeitos não chega a -14 LUFS. Som "impacto" repetido estoura o pico no AAC: nas palavras gigantes do
  cinético vai "whoosh".
- Como fazer (detalhes e critério editorial na skill **video-animado**):
  1. `edicao.json` (modelo: `exemplos\animado\edicao.json`, usa todos os tipos de cena; ou o modelo do estilo escolhido).
  2. `node motor\animado.mjs --pasta video-X --previa` → `trabalho\previa-*.jpg` (1 quadro por cena) — olhar e ajustar.
     `--tempos` mostra a duração de cada cena; `--t 12.5` um quadro grande.
  3. `node motor\animado.mjs --pasta video-X` → `video_editado.mp4`; conferir com `conferir.mjs` e `folha.mjs --de final`.
  4. Atalho `projetos\video-X\Editar video do X.bat` (começa com `cd /d "%~dp0..\.."`).
- Números/leis/prazos que o Claude completar sozinho: avisar o usuário para conferir antes de postar.
- `trabalho\render-animado` ocupa ~150 MB por minuto; pode apagar (botão 🧹 Limpar arquivos temporários em Meus vídeos), mas é dele
  que vem o **render incremental**: cada pedaço de 5 s tem uma impressão digital (o que vale para o vídeo todo + só as cenas que
  aparecem nele, com 2 s de folga para as transições); só os pedaços que mudaram são desenhados de novo. Antes de aproveitar
  pedaços velhos o motor desenha 1 quadro de até 2 deles e compara (PSNR ≥ 38 dB); se não bater, desenha tudo.
  `--estimar` → linha `ESTIMATIVA {json}` (pedaços, quais faltam, segundos previstos pelas medições em `trabalho\medidas-render.json`
  e `projetos\medidas-render.json`, tempos de cada cena); `--config trabalho\x.json` usa outro edicao.json (prévias do Editor de cenas);
  `--trecho a-b` aproveita os quadros dos pedaços que não mudaram.
- **Editor de cenas** (🎬 em Meus vídeos, sem o Claude): ver `.claude\docs\editor-tela.md`.

## ESTILOS DE EDIÇÃO
Campo `"estilo"` no `edicao.json`, escolhido na tela ("Estilo de edição", com miniatura em `interface\publico\estilos\<id>.jpg`);
lista em `motor\visuais.mjs` (`ESTILOS`). Regras de cada um na skill **video-animado**. Cada estilo segue só uma gramática de
edição: nunca copiar logo, personagem, foto ou música de vídeos de referência.
- **Estilo x roteiro** (regra principal; detalhes na skill video-animado, "Estilo x roteiro"):
  - com estilo escolhido → ele é a base do vídeo inteiro, mas **tudo o que o roteiro pedir a mais também entra** (cena 3D,
    giro, cards, tempos, textos…) e o pedido do roteiro vence a regra do estilo;
  - **`"estilo": "livre"`** no `pedido.json` (cartão "Livre" na tela, ou clicar de novo no estilo marcado) → sem estilo fixo:
    o vídeo segue o roteiro momento a momento; base técnica `padrao` com a paleta do pedido (ou o estilo que o roteiro descrever);
    o que não foi dito, o Claude decide. O `animado.mjs` aceita `"livre"` como `padrao`.
  - antes de entregar, conferir item por item se cada pedido do roteiro está no vídeo; o que não deu → avisar.
- **Estilo = MOLDE do vídeo**: todo vídeo animado pedido com ele sai daquele jeito. Menu **Estilos de vídeo** (Biblioteca;
  `GET /api/estilos/biblioteca`, módulo `EB` no index.html): todos os estilos do `ESTILOS` (os do programa e os criados), com miniatura,
  vídeo de exemplo (`/estilos-exemplo/<id>.mp4` = o mais novo entre `projetos\estilo-<pasta>\exemplo.mp4` e o `video_editado.mp4` do
  modelo em `exemplos\`), "🎬 Fazer vídeo" (abre o Vídeo animado com o estilo marcado) e **✎ Pedir ajuste**
  (`POST /api/estilos/biblioteca/<id>/ajustar { ajuste, modo, nome, modelo }`):
  - `mudar` = o Claude muda o PRÓPRIO estilo (visuais.mjs/código do estilo para a aparência; regras do estilo na skill video-animado para o
    jeito de montar os vídeos), sem mexer nos outros estilos, e gera o exemplo de novo. Estilo do programa ganha a pasta
    `projetos\estilo-<id>\` na 1ª vez (`pedido.embutido`; não aparece no Importar biblioteca). Os ajustes ficam em `pedido.ajustes`.
  - `copia` = **variação**: estilo novo a partir dele (`pedido.baseDe`); o original não muda.
  - **✨ Criar estilo novo** (`POST /api/estilos/biblioteca/novo { nome, descricao, modelo }`): estilo do zero só pela descrição, sem vídeo
    de exemplo (`pedido.doPrompt`, descrição em `observacoes`). O Claude planeja no `analise.md`, reaproveita o que o motor já tem, cria
    o estilo + modelo + exemplo + miniatura. Marca/filme/personagem citado = só o jeito, nada protegido.
  - Prompt em `interface\biblioteca.mjs` (`promptEstilo`); modelo de cada estilo = `modeloDoEstilo` (`padrao` = `exemplos\animado`).
- `padrao` — Explicativo.
- `cinetico` — tipografia em movimento: cena `cinetico` por frase, palavras entram no tempo da fala (alinha com o
  `palavras.json`), `*palavra-chave*` gigante (Anton) com glitch, texto pequeno em Poppins Medium, fundo de cinema
  (escuro/laranja/vermelho/espaço, bokeh, grão), transição de mosaico de quadradinhos, CTA em caixa de chat. Sem legenda.
  Modelo: `exemplos\animado-cinetico`.
- `pixel` — Pixel Pop: título fixo 2 linhas (Press Start 2P), cartões "brutalistas" (contorno grosso, sombra dura),
  fundo lavanda/azul alternando, legenda Pixelify Sans, carimbos/etiquetas, `terminal` digitando e **apresentador**
  (poses PNG do usuário em `materiais\apresentador\`, `"pose"` por cena). Modelo: `exemplos\animado-pixel`.
- `noticia` — telejornal: AO VIVO, título em faixa vermelha, letreiro correndo (campo `letreiro`); Oswald. Modelo: `exemplos\animado-noticia`.
- `caderno` — papel pautado, Permanent Marker + Patrick Hand, marca-texto, contornos rabiscados. Modelo: `exemplos\animado-caderno`.
- `neon` — synthwave: sol retrô, chão quadriculado, brilho ciano/rosa; Russo One. Modelo: `exemplos\animado-neon`.
- Os estilos de motion design (`tipografia3d`, `showreel`, `app`) estão na seção "ESTILOS DE MOTION DESIGN".
- Cenas que valem em todos os estilos: `cinetico`, `terminal` (janela digitando / `modo: "chat"` + `notificacao`) e,
  em qualquer cena, `carimbo` (carimbo/etiqueta) e `fundo`.

## TRANSIÇÕES
- `corte`, `deslizar`, `subir`, `zoom`, `giro`, `desfoque` (a cena se mexe), `pixels`, `glitch`, `cortina`, `listras`,
  `circulo`, `flash`, `escurecer` (algo cobre a tela), `cubo` (a tela gira como face de cubo), `chicote` (whip pan com borrão e riscos) + `misturar` (variada).
- Mais 7 que cobrem a tela, desenhadas em `transicoes()` do animado.html: `tinta` (manchas + respingos nas cores de destaque), `papel`
  (folha rasgada com pauta subindo), `luz` (vazamento de luz em `screen` + clarão creme no corte), `fatias` (faixas alternando lado),
  `diagonal` (painel inclinado com filetes), `tremor` (a tela inteira treme + flash; a cena nova entra com soco de zoom) e a de movimento
  `virar` (a cena fecha como carta e a nova abre). Sons: tinta=splash, papel=pagina, luz=whoosh-longo, fatias/virar=whoosh-curto,
  diagonal=whoosh, tremor=impacto. O `misturar` NÃO sorteia as novas (`TRANSICOES_MISTURA` fixo: vídeo refeito sai igual).
  Lista em `motor\visuais.mjs` (`TRANSICOES`).
- `"transicao"` no edicao.json (global) ou na cena (a troca que entra nela); padrão = a do estilo. O motor resolve a de cada
  troca (`c.transicao` = entrada, `c.saida` = a da próxima).
- Menu **Transições** no painel: galeria com prévia em vídeo de cada uma (`interface\publico\transicoes\*.mp4`, geradas por
  `node motor\amostras-transicoes.mjs` — refazer se mudar alguma transição) e botão "Usar" → vai para o formulário do
  Vídeo animado (`pedido.transicao`).

## PRÉVIAS DOS ESTILOS (tela Estilos de vídeo)
- Cada estilo tem 2 vídeos curtos (10–20 s) para comparar: `interface\publico\estilos\previas\<id>-vertical.mp4` (540×960) e
  `<id>-horizontal.mp4` (960×540), feitos do modelo `exemplos\animado-<id>` (as primeiras cenas até ~16 s + a cena final) por
  `node motor\previas-estilos.mjs [--estilo a,b] [--refazer] [--listar]` (trabalho em `exemplos\<modelo>\trabalho\previa-*`). A tela mostra
  os dois lado a lado (janela `#m-previa`; o som vem de um por vez) e toca a prévia deitada no cartão ao passar o mouse.
  **Estilo novo ou visual mudado → gerar as prévias** (o "Importar estilo" e o "Pedir ajuste" já mandam o Claude fazer). Vão no pacote (~1 MB cada).

## ESTILOS DE MOTION DESIGN
- 3 estilos (`motor\visuais.mjs`): `tipografia3d` (rosa monocromático alternando claro/escuro, HUD de planta técnica, sem
  legenda), `showreel` (cor chapada diferente por cena + moldura técnica com timecode), `app` (azul escuro com brilho; usa
  prints e logo dos materiais). Modelos: `exemplos\animado-tipografia3d`, `exemplos\animado-showreel`, `exemplos\animado-app`.
  Transição padrão dos 3: `chicote`.
- 11 cenas: 3D de tela inteira no `motor\tres.js` (`texto3d`, `aneis`, `formas`, `particulas`, `bolhas`) e 2D no
  **`motor\cenas-motion.js`** (`roleta`, `recorte`, `campo`, `painel`, `busca`, `mural` + fundos planta/showreel/app + HUD
  + cursor). O `animado.mjs` serve esse arquivo em `/cenas-motion.js`. Celular 3D tem `posts` e `mergulho`.
- Texto 3D: letras extrudadas com as fontes da biblioteca (TTFLoader + opentype do three.js, acentos ok).
- Fontes extras (`FONTES_EXTRAS` no visuais.mjs; família na página): Serifa = `instrument-serif-400i.ttf`,
  Mono = `space-mono-400.ttf`, Script = `pacifico-400.ttf` (Google Fonts, OFL).
  `node motor\fontes.mjs --baixar "Nome" --peso 400 --italico` baixa itálico.
- Sons automáticos das cenas usam os MESMOS tempos das animações (ex.: a queda das formas: `QUEDA` no tres.js ×
  conta no animado.mjs; busca: clique 0,9 s, digita a partir de 1,2 s) — se mudar o tempo de um lado, mudar do outro.
- Estilo novo criado pelo menu **Importar biblioteca** entra aqui (o que tem, o modelo e as fontes novas, se baixou).
- **`historia`** (Historinha; veio do "Clonar estilo" de um Short de história narrada, de terceiros — só a gramática): cenário vetorial
  chapado por cena (fundo `historia` no `cenas-motion.js`, campo `cenario`: mar|fundo-mar|praia|por-do-sol|noite|campo|cidade|deserto|
  sala|escuro; sem `cenario` repete o da cena anterior), **bonequinho de palito** desenhado por código (10 poses) + objetos simples,
  título amarelo com contorno grosso no topo, `rotulo` branco ("10 ANOS ATRÁS"), frases curtas embaixo (`falas`, só sem narração; com
  narração a legenda do estilo = Anton, tema simples, y 1420), cenas longas (5–12 s) e enquete "1 ou 2" no final. Cenas novas
  `historia` e `enquete` (campos no topo do `animado.mjs`). Transição nova **`escurecer`** (tela escurece e clareia; padrão do estilo).
  Paleta `historia`, fontes Anton + Oswald (já estavam na biblioteca), música `misterio`. Modelo: `exemplos\animado-historia`.
- **`quiz`, `prefere`, `jornada`** (formatos em alta; o Claude buscou Shorts populares no YouTube e aprendeu só a gramática, de terceiros):
  cenas novas no `cenas-motion.js` — `adivinha` (pergunta + imagem + anel de contagem laranja + resposta em faixa amarela; fundo `quiz`
  com cor viva por cena), `escolha` (metades azul/rosa com raios girando, palavra "bolha", cartões, selo OU, relógio com barra; a cena
  desenha o próprio fundo para a transição `cubo` girar a tela inteira) e `percurso` (folha plástica sobre papel colorido, tubo
  desenhado, bolinha brilhante parando em cada etapa; mapas corpo/trilha/espiral/reto). Transição nova **`cubo`** (animado.html,
  `desenharCena`). Os tempos das animações e dos sons estão nos dois lados (`tempoQuiz`/`tempoPF`/`paradasJ` ↔ sons do `animado.mjs`).
  Paletas `quiz`, `prefere`, `jornada`; fontes Lilita One, Titan One + Fredoka, Baloo 2 + Nunito (já estavam na biblioteca).
  Modelos: `exemplos\animado-quiz`, `exemplos\animado-prefere`, `exemplos\animado-jornada`.
- Critério de quando usar cada cena/estilo: skill **video-animado** ("Estilos de MOTION DESIGN").

## ESTILOS DE PERSONAGEM E CENÁRIO (3D de brinquedo + explicador)
Campos completos: blocos VENDAS, MARKETING, CONVERSA 3D, AVATAR 3D e EXPLICADOR no topo do `motor\animado.mjs`. Como montar: skill
**video-animado** ("Estilos de PERSONAGEM e CENÁRIO"). As cenas 3D (`ilha`, `conversa`, `avatar`) estão no `motor\tres.js`; os textos
por cima no `motor\cenas-motion.js`.
- **`vendas`** (Anúncio 3D): cena `ilha` = ilha flutuando nas nuvens com objetos de brinquedo, `rotulos` com linha apontando para o
  objeto, título amarelo no canto. Paleta `ceu-azul`, Raleway 800 + Poppins 500, transição **`nuvem`**, música `alegre`, legenda
  karaokê (Raleway, sem maiúsculas, y 1400). Modelo: `exemplos\animado-vendas`.
- **`marketing`** (Marketing 3D): a mesma cena `ilha` com objetos e câmeras a mais (ralo, cano, estrada, mesa, monitor, boleto,
  etiqueta, banco, funil, grade; boneco com poses e andando; `fluxo` de moedas; `confete`). O estilo liga sozinho `zoom` 1.22,
  `desfoque` 7, `nuvensFofas` e `nuvensFrente` (`ESTILOS.marketing.ilha`); com narração a fala vai na caixa translúcida (`falaCaixa`).
  Transições **`voo`** (padrão) e **`rebobinar`**. Paleta `marketing`. Modelo: `exemplos\animado-marketing`.
- **`conversa3d`** (Conversa 3D): cena `conversa` = píer no lago ao pôr do sol, personagem A (gorro, vara de pesca, cor `acento2`) e
  B (bichinho redondo, cor `acento`), câmera trocando de plano, fade para preto no fim. Paleta `lago`, Inter, transição `corte`,
  música `suave`, legenda simples (y 1330). Modelo: `exemplos\animado-conversa3d`.
- **`avatar`** (História com avatares): cena `avatar` = bonecos de blocos 3D em 4 cenários (sala, quarto, pátio, corredor), 6 visuais
  prontos ou montados por partes, 14 poses e 9 expressões, figurantes e reações. Uma palavra por vez no meio (legenda `porVez: 1`,
  Nunito 900, y 960). Paleta `avatar`, transição `corte` (+ `flash` nas viradas), música `alegre`. Modelo: `exemplos\animado-avatar`.
- **`explicador`** (Explicador): cena `explica` = fundo azul de planta com grade, frase palavra por palavra no tempo da fala com 4
  pesos de letra, janela de site / celular / fichas / contador / cópias, cursor clicando, carimbo, capítulos no topo. Sem legenda
  (`legenda: false`). Paletas `explicador` e `explicador-claro` (`paletaAlt`), Inter 900 + Inter 300, transição `desfoque`, música
  `suave`. Modelo: `exemplos\animado-explicador`.

## ELEMENTOS 3D
three.js r170 dentro do VÍDEO ANIMADO. `motor\tres.js` desenha num canvas WebGL transparente e a `animado.html` cola
no quadro 2D → o 3D ganha as transições, textos, fundos e estilos de sempre. Só é carregado se o vídeo usar 3D.
O `animado.mjs` serve `node_modules\three` em `/three/` (importmap) e o `tres.js` em `/tres.js`. Modelo: `exemplos\animado-3d`.
- Cena **`"tipo": "3d"`** com `objeto`: `cubo`, `esfera`, `globo`, `moeda` (`simbolo`: "R$"), `diamante`, `anel`, `no`,
  `piramide`, `celular` (`imagem` = print na tela, ou `tela`: "texto"), `cartao` (`imagem` ou `rotulo`),
  `grafico` (`itens` [{rotulo, valor, cor}], `prefixo`, `sufixo`, `casas`, `destaque`) ou **`"materiais/modelo.glb"`**
  (modelo do usuário; centraliza, ajusta o tamanho, aceita meshopt e toca as animações dele).
  Campos: `titulo`, `txt`, `movimento` (girar|flutuar|balancar|orbita), `material` (brilhante|metal|fosco|vidro|arame|neon),
  `cor`, `cor2`, `tamanho`, `zoom`, `velocidade`, `altura` (px da área 3D), `base: false` (sem brilho/sombra embaixo).
- **`"fundo3d"`** (no edicao.json = todas as cenas; na cena = só nela; `false` desliga): `particulas`, `cubos`, `esferas`,
  `diamantes`, `moedas`, `aneis` ou `{ tipo, quantidade, cor, opacidade (0,6), velocidade, material }`.
- Tudo é função do tempo (quadro a quadro): o render em pedaços paralelos continua igual. Funciona vertical e horizontal.
- Cores vêm da paleta (`acento`/`acento2`); reflexo de estúdio gerado por código (RoomEnvironment), sem baixar nada.
- Moeda: as faces são discos planos (a tampa do cilindro espelhava o símbolo).
- `.glb` gerado por código: three.js + `GLTFExporter` no Node funciona com um FileReader simples (o Node não tem).
- Na tela (Vídeo animado → Detalhes) o usuário escolhe **Elementos 3D**: vai no `pedido.json` como `"tresD"`:
  `nenhum` | `auto` (padrão: o Claude decide pelo assunto) | `destaques` (1–3 cenas 3d + fundo de partículas) | `muito`.
  Critério de qual objeto usar para cada assunto: skill **video-animado**.

## Foto para thumbnail e quadro em pé (animado.mjs)
- `--foto SEG [--saida trabalho/foto.jpg] [--expr feliz|assustado|bravo|decidido|preocupado|cansado] [--olhar] [--aproximar 1.5] [--com-textos]`:
  um quadro limpo no tamanho do vídeo (sem legenda; sem selo, transição e moldura; no mundo de blocos também sem título, placa e HUD).
  Expressão, olhar para a câmera e aproximar valem para o personagem de blocos. A tela usa no menu Thumbnail ("📸 Foto do motor").
- `--orientacao vertical` (com `--trecho`, `--t`, `--previa`): as mesmas cenas desenhadas em pé (1080x1920). As cenas 2D se ajeitam
  sozinhas; no mundo de blocos a câmera fica onde estava e a lente fecha (`--zoom-vertical 2.2`). Usado pelos cortes em pé
  (skill cortes, "Cortes de vídeo animado").

## CENAS DO USUÁRIO (biblioteca `cenas\`, `motor\cenas.mjs`, menu Cenas)
Tipos de cena novos que o Claude cria quando o roteiro pede algo que nenhuma cena faz (regra na SKILL.md). Ficam na pasta `cenas\` da
pasta principal (do usuário, como `sons\`: fora do git, do pacote e da atualização) e valem para todos os vídeos.
- Arquivos: `cenas\<id>\cena.json` `{ nome, descricao, campos: { campo: "o que é" }, usa3d, durMin, exemplo: { cena de exemplo } }` +
  `cena.js` (módulo ES) + arquivos da cena (texturas, .glb) + `teste\` e `previa.jpg` (do `--testar`).
- `cena.js`: `export function desenhar(api, c, t)` (obrigatória, a cada quadro com c.ini ≤ t < c.fim) e
  `export async function preparar(api)` (opcional, uma vez por página: monte o que é pesado). `c` = a cena do edicao.json com
  `ini`, `fim`, `dur`, `indice` já calculados. O id não pode ser um tipo do motor (o `--nova` confere).
- `api`: `g` (canvas 2D, já com a câmera/transição do vídeo aplicadas), `W`, `H`, `S` (escala; 1 em pé), `A` (área segura
  `{ x0, y0, x1, y1, w, h, cx, cy }`), `P` (paleta atual: `fundo`, `texto`, `acento`, `acento2`, `claro`...), `cor(nome|'#hex')`, `ES` (estilo),
  `CFG` (config do vídeo), `id`, `base` (URL da pasta da cena: `api.base + 'x.png'`), `m(arq)` (URL de um arquivo da pasta do VÍDEO),
  `img(arq)` (imagem da pasta do vídeo já carregada: só as citadas em algum campo da cena), texto `montar(txt, { tam, larg, linhas, min, alt })`
  → bloco `{ h, w, ... }` e `escrever(bloco, x, yTopo, { cor, corA, alinha, anim: (k, i) => ({ a, s, dy }) })` ("|" quebra, `*x*` destaque,
  `{x}` caixa), `pilha(partes, gap)`, `icone(nome, cx, cy, tam)`, animação `pop/sobe/entra(t, t0)`, `easeOut/easeIn/easeInOut/easeBack`,
  `clamp`, `lerp`, `aleat(semente)` (sorteio fixo), `retArred(x, y, w, h, r)`.
- 3D (`"usa3d": true`): `api.THREE` (three.js r170 do programa; addons por `import ... from 'three/addons/...'`), `api.webgl()` →
  `{ renderer, canvas }` (UM renderizador para todas as cenas do usuário, W×H, fundo transparente) e `api.desenhar3d(cena3d, camera)`
  (renderiza e cola no quadro). Por cima, texto 2D normal. Câmera em pé precisa ficar mais longe (tela estreita).
- O código da cena entra na impressão digital do render incremental: mudou o `cena.js`/`cena.json`/arquivos → os pedaços com ela são
  desenhados de novo. `node motor\cenas.mjs` lista · `--info <id>` · `--nova <id> --nome "..." [--3d]` · `--testar <id> [--horizontal] [--previa]`.
- Tela: menu **Cenas** (`interface\cenas-usuario.mjs` + `publico\cenas-usuario.js`): miniatura, campos, ▶ Ver teste, ↻ Testar, Apagar
  (rota própria, pede confirmação).


<!-- oficina-8bit v1 -->
## Oficina 8-bit (`oficina-8bit`)

Cena do usuário em `cenas/oficina-8bit/`, com Three.js local e fonte Press Start 2P. Use o modelo em `exemplos/animado-oficina-8bit/`. Campos em `cena.json`, regras e métricas em `GUIA.md`. O modelo usa uma cena de 30 s, 3 ou 4 cilindros, `legenda: false`, `musica: false`, `narracao: "materiais/oficina.wav"`, `narracaoInicio: 0`, duração total fixa e `palavras.json` vazio de palavras. Gere o som do modelo com `node cenas/oficina-8bit/som.mjs CAMINHO_DO_PROJETO` e renderize com `node motor/animado.mjs --pasta CAMINHO_DO_PROJETO`. Use caminho absoluto. A faixa contém síntese mecânica, sem fala. Em projetos com voz, preserve a gravação e os tempos reais do usuário.
