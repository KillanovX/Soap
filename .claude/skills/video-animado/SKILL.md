---
name: video-animado
description: Cria um vídeo animado do ZERO no VolktraEditor (tipo "animado") — e cria CENAS NOVAS na biblioteca do usuário (cenas\, 2D ou 3D) quando o roteiro pede algo que nenhuma cena faz (ex.: um sistema solar em 3D), reaproveitadas nos próximos vídeos — explicativo/motion graphics a partir só do roteiro, sem vídeo gravado, em 18 estilos de edição (Explicativo, Cinético, Pixel Pop, Notícia, Caderno, Neon, Tipografia 3D, Showreel, Promo de app, Historinha, Anúncio 3D, Marketing 3D, Conversa 3D, História com avatares, Quiz, Qual você prefere, Jornada, Explicador) e 26 transições (inclui chicote/whip pan, cubo, voo, rebobinar, tinta, papel rasgado, luz, fatias, virar, diagonal, tremor); cenas de motion design: texto 3D, túnel de anéis, letras recortadas, chuva de formas 3D, partículas formando texto/logo, bolhas iridescentes, campo de pontos, painel de números, roleta de palavras, barra de busca com cursor, mural de imagens; e as clássicas: cenas de título, frase, lista, número que conta, cards, comparação, passo a passo, gráfico, tabela, imagem do usuário, alerta, pergunta, texto cinético, terminal/chat, ELEMENTOS 3D (three.js: moeda, celular, gráfico 3D, diamante, globo, formas, modelo .glb, fundo 3D) e final. Narração e materiais (cards, ícones, imagens) são opcionais. Use quando o pedido.json tiver tipo/formato "animado" ou pedirem um vídeo "do zero", "explicativo", "animado", "sem material".
---

# Vídeo animado (feito do zero)

> **Kit Premium:** os estilos (menos o Explicativo/`padrao`), as transições (menos `corte`), as paletas extras, as músicas e as cenas de motion design e 3D
> citados aqui vêm do Kit Premium (pasta `premium\`). Sem ela, confira o que existe (`node motor\visuais.mjs`, `node motor\premium.mjs`) e use só isso;
> com ela, leia também `premium\docs\kit.md`.

> Detalhes técnicos completos (campos, cenas, estilos, sons automáticos): **`referencia.md`** nesta pasta — ler antes de começar.

Motor: `motor\animado.mjs` (campos completos no topo) + `motor\animado.html` (desenho) + `motor\visuais.mjs`
(paletas e ícones: `node motor\visuais.mjs`). Modelo completo: **`exemplos\animado\edicao.json`** (usa todos os tipos de cena).
O trabalho do Claude é **transformar o roteiro em cenas** no `edicao.json` — o motor desenha, anima, põe sons e música.

> **Marca** (`pedido.marca`): copie `"marca": "<id>"` para o edicao.json. Logo, vinhetas e (animado/carrossel) cores, fontes e @ saem sozinhos
> (motormarca.mjs). Use as `hashtags` do pedido na legenda do post. O que o pedido trouxer explícito (cores, fonte, chamada) vence a marca.

## Passo a passo
1. Leia `pedido.json` e `roteiro.txt`: `fala` (narracao | nenhuma), `visual`, `duracao` (auto | 30 | 60 | 90 | 180 s),
   `chamadaFinal`, `musica`, `orientacao`, `legenda`, `materiais` (imagens em `materiais\`). **Olhe cada material**
   (Read na imagem) para saber o que é e onde encaixa.
2. Escreva o roteiro das cenas (ver "Critério"). Se o roteiro for só um assunto, escreva você o conteúdo.
3. Monte o `edicao.json`: `tipo: "animado"`, **`estilo`** (do pedido — ver "Estilo x roteiro" logo abaixo e "Estilos de edição"), **`transicao`** (do pedido, se não for null),
   `orientacao`, `visual` (só se vier no pedido), `selo` (assunto curto em MAIÚSCULAS), `progresso: true` (só no padrao),
   `musica` (a do pedido; `null` = `false`), `apresentador` (se o pedido tiver poses em `apresentador`), `cenas`.
4. **Com narração**: `narracao` (prefira `voz_aprimorada.wav` se existir), `node motor\transcrever.mjs --pasta video-X`,
   `node motor\conferir.mjs --pasta video-X --palavras` (skill **escutar-fala**: corrigir em `correcoes`). Depois dê a
   cada cena um `t` = início da frase que fala dela (tempo do `palavras.json` + `narracaoInicio` 0,25, entrando ~0,15 s antes)
   e, nas listas, `ts` com o tempo em que cada item é falado. Copie o bloco `legenda` do pedido.
   **Sem narração**: não use `t`; o motor calcula pelo tempo de leitura. Para bater a `duracao` pedida, rode
   `node motor\animado.mjs --pasta video-X --tempos` e ajuste `ritmo` (0,8–1,3) ou `dur` de algumas cenas.
5. `node motor\animado.mjs --pasta video-X --previa` → `trabalho\previa-*.jpg` (1 quadro por cena, segundos).
   **Olhe as folhas**: texto cortado/pequeno demais, cena lotada, cor sem contraste, ícone faltando. `--t 12.5` = um quadro grande.
6. `node motor\animado.mjs --pasta video-X` → `video_editado.mp4` (~1 min de render por minuto de vídeo; retoma se parar).
   **Render incremental**: refazer depois de um ajuste só desenha de novo os pedaços de 5 s cujas cenas mudaram (não apague
   `trabalho\render-animado` entre um ajuste e outro). `--estimar` diz quantos pedaços mudam e o tempo previsto, sem desenhar.
   Mudar a DURAÇÃO de uma cena empurra as seguintes (refaz dali em diante); com `progresso`/HUD com % muda tudo.
   **Imagens e vídeos de apoio** sem material do usuário: `node motor\midia.mjs` (banco de mídia livre, ver `.claude\docs\midia.md`).
7. Skill **conferir-video** (`conferir.mjs` + `folha.mjs --de final --cada 0.75`).
8. Atalho `projetos\video-X\Editar video do X.bat` (começa com `cd /d "%~dp0..\.."`) (converter para CRLF).

## Estilo x roteiro (quem manda em quê) — REGRA PRINCIPAL
O usuário escolhe na tela um estilo de edição **ou** "Livre" (`pedido.estilo`). Em qualquer caso, **o que o roteiro pede
explicitamente é obrigatório**: o vídeo tem que ter cada cena, elemento e efeito que ele descreveu, no momento que ele disse.
1. **Com estilo escolhido** (`padrao`, `cinetico`, `pixel`, `noticia`, `caderno`, `neon`, `tipografia3d`, `showreel`, `app` ou
   um importado): o estilo é a **base** do vídeo inteiro (fundo, fontes, paleta, transição padrão, música, ritmo e as cenas típicas
   dele, ver a seção do estilo). Mas **tudo o que o roteiro pedir a mais também entra**, mesmo que não seja típico do estilo:
   "cena 3D com moeda" → cena `3d`; "um giro" → `"transicao": "giro"` na troca certa; "cards" → `cards`; "janela digitando" →
   `terminal`; "texto palavra por palavra" → `cinetico`; "partículas formando a logo" → `particulas` etc. (as cenas valem em
   qualquer estilo). Pedido do roteiro **vence** a regra do estilo (ex.: o estilo é sem 3D, mas ele pediu um 3D = faça o 3D);
   só o que ele não detalhou segue o estilo. Mantenha a cara do estilo nos pedidos extras (cores da paleta, mesmas fontes).
   Exceção: `pedido.tresD: "nenhum"` vale para o 3D que VOCÊ decidiria; 3D pedido no roteiro entra mesmo assim.
2. **`"estilo": "livre"`** (sem estilo fixo): o **roteiro é o projeto**. Siga-o momento a momento: tempos (`[0:03–0:08]`),
   tipo de cena, 3D, transição de cada troca, cores, textos, tudo como ele escreveu. Monte o `edicao.json` com
   `"estilo": "padrao"` como base técnica (paleta = `pedido.visual`) — ou, se o roteiro descrever claramente a cara de um
   estilo ("cara de telejornal", "neon gamer", "caderno"), use esse estilo como base. Onde o roteiro não disser nada, decida
   você pelo "Critério" abaixo, sem inventar coisa que contradiga o que ele pediu. `pedido.transicao` null = escolha por troca
   (o que ele pediu em cada troca; no resto, uma que combine).
3. **Tempos pedidos**: sem narração, use `dur` em cada cena para bater os tempos do roteiro (confira com `--tempos`);
   com narração, os tempos da fala mandam e o pedido "em tal segundo" vira "na frase que fala disso".
4. **Antes de entregar**, faça a lista dos pedidos do roteiro e confira um por um na prévia/folha (`folha.mjs --de final`).
   Pedido que **nenhuma cena faz** (nem do motor, nem do kit, nem as cenas do usuário) → **crie uma CENA DO USUÁRIO** (seção abaixo);
   só o que for pequeno demais para valer uma cena (um detalhe de cor, um efeito de meio segundo) vira "o mais parecido" + aviso.

## CENAS DO USUÁRIO — quando o pedido pede algo que ainda não existe (REGRA)
O programa cresce com o usuário: o que ele pede e não existe vira uma cena nova na **biblioteca dele** (`cenas\<id>\`, menu **Cenas**),
que vale para todos os próximos vídeos. Funciona na versão grátis (2D e 3D com three.js) e com o Kit Premium.
1. **Antes de criar, procure**: `node motor\cenas.mjs` lista as cenas que ele já tem (id, nome, campos). Se uma serve (ou serve com um
   campo novo), use/ajuste essa. "Igual ao vídeo anterior": abra o `edicao.json` daquele projeto e reaproveite as cenas dele.
2. **Criar**: `node motor\cenas.mjs --nova <id> --nome "Nome claro" [--3d] --descricao "o que ela mostra"` → escreve `cena.json` e
   um `cena.js` de modelo que já funciona, com a API inteira comentada no topo (ver também referencia.md, "CENAS DO USUÁRIO").
   id curto, sem acento, que diga o que é (`sistema-solar`, `grafico-pizza-3d`, `contador-dinheiro`).
3. **Escreva o desenho** no `cena.js` e os **campos** no `cena.json` (`campos`: cada campo que a cena lê, com o que é; `exemplo`: uma
   cena de exemplo que o teste usa). Faça a cena **reutilizável**: o que muda de vídeo para vídeo vem de campos (`titulo`, `txt`,
   cores, quantidade, `camera`, `hora: "noite"`...), com padrão bom quando o campo falta. Cores da paleta do vídeo (`api.cor`), textos
   com `api.montar`/`api.escrever` (mesmo visual das outras cenas), dentro da área segura `api.A`.
4. **Teste antes de usar**: `node motor\cenas.mjs --testar <id>` (vídeo de teste em `cenas\<id>\teste\` + miniatura do menu) e
   `--testar <id> --horizontal` se o vídeo for deitado. Olhe os quadros (`folha.mjs --pasta cenas\<id>\teste --de final --cada 0.5`).
   Erro na página aparece como "[erro na página]": corrija e teste de novo.
5. **Use no vídeo**: `{ "tipo": "<id>", ...campos }` no `edicao.json`, como qualquer cena (dur, transição, carimbos e legenda valem igual).
6. **Ajuste pedido depois** ("deixe os planetas maiores"): mude o `cena.js` dela **sem quebrar os vídeos antigos** — comportamento novo
   entra por campo novo (com o padrão = como era), ou crie uma variação `<id>-2`. Rode o `--testar` de novo.
7. **Última mensagem**: diga que criou (ou mudou) a cena "Nome", que ela fica no menu **Cenas** e vale para os próximos vídeos.
- Regras do código: só `t` decide o quadro (nada de `Math.random()`/`Date.now()`: use `api.aleat(semente)`); 3D com `"usa3d": true`
  e o renderizador da api (`api.desenhar3d`); nada de internet (nem fonte, nem imagem, nem biblioteca de fora: só three.js e os arquivos
  da pasta da cena/do vídeo); nada de IA gerando imagem. Coisa grande (um "mundo") = monte no `preparar()` uma vez e só mexa no `desenhar()`.
- **Nunca copie** personagem, logo, textura, nome ou cenário de jogo/filme/marca que existe (ex.: "Minecraft" → um mundo de blocos
  **original**, com outras cores, sem Steve/Creeper, sem o nome do jogo na tela). Diga isso ao usuário na última mensagem.
- Não crie cena para o que já existe no motor (texto, lista, cards, número, gráfico, 3D simples de objeto…): cena nova é para o que falta.

## Tipos de cena (resumo — detalhes no topo do animado.mjs)
| tipo | para quê |
|---|---|
| `titulo` | abertura/gancho: `txt`, `selo`, `sub`, `icone` |
| `texto` | uma frase de impacto; `revelar: true` = palavra por palavra |
| `lista` | 2–5 itens com `marcador` check / x / numero / ponto / icone |
| `numero` | valor que conta (`prefixo` "R$ ", `sufixo` "%"; % até 100 ganha anel); `formato: "relogio"` = cronômetro 00:14:59 (`de`/`valor` em segundos, `contar` = duração) |
| `cards` | 2–4 cartões ícone + título + texto |
| `comparacao` | A x B em colunas, `vencedor` opcional |
| `passos` | passo a passo / linha do tempo (até 5) |
| `grafico` | barras horizontais que crescem (`destaque` = índice) |
| `tabela` | até ~6 linhas × 3 colunas (`destaque` = linha) |
| `imagem` | material do usuário: `arquivo: "materiais/x.png"`; PNG transparente → `moldura: false`; foto → `modo: "cheia"`; **print de tela como tutorial → `modo: "tela"`** com `camera` (zoom num ponto), `mouse` (anda e clica, com som) e `destaque` (retângulo verde; `rabisco: true` na cena ou no destaque = círculo de caneta vermelha desenhado à mão), tudo em fração do PRINT (ver topo do animado.mjs); `inclinar` (rad, ~0,025) = entra torto e endireita chegando perto |
| `video` | **vídeo de apoio do usuário em tela cheia** (`arquivo`, `de`, `velocidade`, `congelar` = quadro parado, `zoom`, `escurecer`, `logo`, `titulo` + `tTitulo` + `y`; **speed ramp**: `rampa` "entrada"/"saida"/"ambos" ou `[[t, vel]]`, `acelerar: [{ de, ate, vel }]` para trecho chato com selo "▶▶ 6x" — ver referencia.md); olhe o clipe com `folha.mjs --de "x.mp4" --cada 0.5` para escolher o trecho; legenda só nesses trechos = `"legenda": { "trechos": [[ini, fim]] }`; **`modo: "cartao"`** = o clipe inteiro (sem cortar, serve em pé num vídeo deitado) num cartão arredondado no meio, entrando torto com pulo e chegando perto (`tamanho` 0,74 da tela, `inclinar`, `y`, `dx`) — para b-roll curto (1,5–3 s) sobre o fundo da cena |
| `alerta` | atenção/dica/prazo (`cor` ouro; vermelho = perigo) |
| `pergunta` | quiz/engajamento com `opcoes` e `certa` |
| `final` | chamada dourada + confete + boom (sempre a última) |
| `cinetico` | tipografia em movimento palavra por palavra (`*X*` gigante); `digitar`, `lado`, `imagem` |
| `terminal` | janela digitando (`txt`, `barra`, `resposta`) ou `modo: "chat"` com botão e `notificacao` |
| `3d` | **elemento 3D** (three.js) girando/flutuando: `objeto` cubo, esfera, globo, moeda, diamante, anel, no, piramide, celular, cartao, grafico ou `materiais/x.glb` + `titulo`, `txt` (ver "Elementos 3D") |
| `adivinha` | quiz com contagem: `numero`, `pergunta`, `imagem`, `resposta` (faixa amarela), `opcoes` + `certa` (até 3), `contagem` (s) |
| `escolha` | "qual você prefere?": `a` / `b` = { `txt`, `imagem`, `pct` }, `tempo` (s do relógio) |
| `percurso` | bolinha viajando por um caminho: `mapa` corpo/trilha/espiral/reto (ou `pontos`), `paradas` [{ `txt`, `ponto` ou `em`, `sub` }] |
| `historia` | cenário chapado (`cenario`) + bonequinho de palito (`personagens` com `pose`, `x`, `ate`, `expressao`), `objetos`, `titulo`/`rotulo`, `falas` |
| `enquete` | fim da historinha: `titulo`, `opcoes` (2–3), `certa`, `sub` |
| `ilha` | **ilha 3D de brinquedo nas nuvens** (estilos `vendas`/`marketing`): `objetos`, `camera`, `rotulos` apontando, `titulo`/`acima`, `falas`, `chuva`, `fluxo`, `calendario` |
| `conversa` | **dois personagens 3D conversando** num píer (estilo `conversa3d`): `falas` ["a: …", "b: …"], `plano` (geral/a/b/ombro/mesa/agua/longe) |
| `avatar` | **bonecos de blocos 3D** em sala/quarto/pátio/corredor (estilo `avatar`): `personagens` (visual, pose, expressão), `plano`, `falas`, `reacao` |
| `explica` | **frase montada palavra por palavra** + apoio (janela de site, celular, fichas, contador, cópias, imagem) (estilo `explicador`) |
| qualquer cena | `carimbo` / etiqueta, `fundo`, `pose`, `fundo3d` |

**Fundos de canal "dark"** (estilos de fundo padrão; `"fundo"` na cena): `estrelas` (preto puro com pontinhos piscando),
`espiral` (raios preto/cinza girando), `xadrez` (quadriculado escuro), `branco` (tela clara de impacto: letra preta, verde mais
fechado — 1 frase curta, "NÃO FAÇA ISSO."). Gramática de canal de explicação sem rosto: preto + Anton (`fonteTitulo`) +
Poppins Black (`fonteTexto`), corte seco na maioria das trocas, `cinetico` com a própria fala sempre que a tela ia ficar
parada > 3 s, prints tortos com `rabisco`, legenda pequena minúscula com `tema: "caixa-*"`.

Textos: `|` quebra a linha · `*palavra*` = cor de destaque · `{palavra}` = caixa colorida. Ícones: nomes do
`visuais.mjs`, emoji ("💰") ou `materiais/arquivo.png`. Cores com significado: verde = bom/isento/sucesso,
vermelho = erro/perigo/multa, ouro = destaque/final.

## Critério (o que faz um explicativo prender)
- **Gancho em 1,5 s**: a 1ª cena é `titulo` com a promessa ("COMO FUNCIONA O|*IMPOSTO DE RENDA*") ou uma pergunta/dado que
  choca. Nada de introdução lenta.
- **Uma ideia por cena**, 2,5–6 s cada (com narração: o tempo da fala). Troque de tipo de cena a cada 1–2 cenas
  para o vídeo não ficar repetitivo (não faça 3 listas seguidas).
- **Números viram `numero` ou `grafico`**, comparações viram `comparacao`, processos viram `passos`, avisos viram `alerta`.
- Textos curtos: títulos até ~6 palavras, itens de lista até ~6 palavras. Destaque com `*...*` só 1–2 palavras por cena.
- Vídeo de 30 s ≈ 6–8 cenas · 60 s ≈ 10–14 · 90 s ≈ 14–18.
- Termine com `pergunta` (engajamento) e/ou `final` com a `chamadaFinal` do pedido.
- Use os materiais do usuário onde o roteiro mandar; sem indicação, coloque cada um na cena do assunto dele.
- Carimbos (textos que pulam do editar.mjs) quase nunca são necessários aqui — as cenas já são o destaque.

## Elementos 3D (cena `3d` e `fundo3d`) — modelo: `exemplos\animado-3d\edicao.json`
**`pedido.tresD`** (escolhido na tela): `nenhum` = sem cena 3d e sem fundo3d · `auto` = use se o assunto pedir (tabela abaixo)
· `destaques` = 1–3 cenas 3d + `"fundo3d": "particulas"` · `muito` = 3D em ~metade das cenas + fundo3d (pedido antigo sem o campo = `auto`).
O 3D é o **"uau"** do vídeo: use em 1–3 cenas de destaque (gancho, número principal, produto, final), não em todas.
Prefira-o quando o assunto pede um objeto concreto:
| assunto | objeto |
|---|---|
| dinheiro, preço, lucro, economia | `moeda` (`"simbolo": "R$"`) + `"fundo3d": "moedas"` no momento do ganho |
| app, rede social, post, site | `celular` com `"imagem": "materiais/print.png"` (print do usuário) ou `"tela": "TEXTO"` |
| crescimento, resultado, vendas | `grafico` 3D (3–6 barras, `destaque` = a melhor, `prefixo`/`sufixo`) |
| premium, valor, exclusivo | `diamante` |
| mundo, alcance, internacional | `globo` |
| logo, produto, capa | `cartao` ou `cubo` com `"imagem": "materiais/logo.png"`; modelo próprio = `"objeto": "materiais/x.glb"` |
| ideia abstrata, conexão, tecnologia | `no`, `anel`, `esfera`, `piramide` (com `"movimento": "orbita"` fica cinematográfico) |
- `material`: `brilhante` (padrão), `metal`, `fosco`, `vidro`, `arame`, `neon` (combina com o estilo neon).
  `movimento`: girar (padrão), flutuar (celular/cartão), balancar (gráfico), orbita (a câmera roda).
- Sempre com `titulo` curto (2–5 palavras, `*destaque*`) e, se precisar, um `txt` de 1 linha. Sem título → objeto maior.
- `"fundo3d"` no edicao.json (`"particulas"` é discreto e combina com tudo) dá profundidade ao vídeo inteiro; numa cena
  específica, troque (`"moedas"`, `"cubos"`, `"diamantes"`...) ou desligue (`false`). Não use fundo3d no estilo `caderno`.
- Olhe a prévia: o objeto precisa estar inteiro na área, sem cobrir o título; ajuste `tamanho` (0,7–1,3) ou `altura`.
- Render ~1 s por segundo de vídeo na placa de vídeo (testado: 31 s de vídeo com 6 cenas 3D em ~25 s).

## Estilos de edição (`"estilo"` no edicao.json — vem do `pedido.json`)
Cada estilo segue só uma gramática de edição (ritmo, tipografia, fundo, transição);
nunca copiar logo, personagem, foto ou música de vídeos de referência. Modelos: `exemplos\animado-cinetico\` e `exemplos\animado-pixel\`.
O estilo já traz paleta, fontes, fundo, transição, música e legenda; não ponha `visual` (a não ser que o usuário peça).
A música do estilo pode ser trocada pelo clima do roteiro (8 músicas: tabela na skill **audio**), se o pedido não escolheu uma.

### `cinetico` — tipografia em movimento (fundo de cinema)
- **Cada cena = uma frase da fala** (1,5–3 s, 3–8 palavras) com `tipo: "cinetico"`. O texto se monta palavra por palavra
  no tempo da narração (o motor alinha sozinho pelo `palavras.json`; sem narração usa o ritmo de leitura).
- **Hierarquia**: palavras de ligação pequenas; **1 palavra-chave por frase GIGANTE e sozinha na linha**
  (`"txt": "todo mundo faz a|*MESMA*|pergunta"`). `*X*` = vermelho (erro, choque, ênfase), `{X}` = branco (afirmação forte).
  Bons alvos: negações e viradas ("NUNCA", "ERRADA", "NADA"), o "VOCÊ", nomes, números, a promessa.
- **Fundos** (campo `fundo`): `escuro` (padrão, bokeh) · `laranja` (energia/pergunta) · `vermelho` (erro/conflito) ·
  `espaco` (pausa dramática: "mas antes de eu te ensinar…", combine com `"digitar": true`). O motor alterna escuro/laranja sozinho.
- `"digitar": true` = máquina de escrever com cursor — para frases calmas/confidenciais ("Sabe o que você precisa?").
- Troca de cena com mosaico de quadradinhos (`pixels`, padrão); `"transicao": "glitch"` nas viradas.
- Intercale: `numero` (contador) para números, `cards` para "o que tem dentro", `imagem` do usuário ao lado do texto
  (`"imagem": "materiais/x.png"` numa cena cinetico), e feche com `terminal` `modo: "chat"` + `acima: "Comenta|*PALAVRA*"`
  + `notificacao` (o CTA "comenta X que eu te mando").
- Sem legenda (o texto da cena JÁ é a fala). Ritmo: corte a cada 1,5–3 s; nunca mais de ~10 palavras na tela.

### `pixel` — Pixel Pop (retrô/quadrinho)
- **Cada cena = 1 frase da fala (2–3 s)** com 3 camadas fixas: **título no topo** em 2 linhas curtas (2ª colorida):
  `"titulo": "VIROU|ESTÚDIO"`, `"LÁ NO|ALTO"`, `"OS|INGREDIENTES"` (2–4 palavras que resumem a frase, não repetem a legenda);
  **um objeto no meio** que ilustra a frase; **legenda pixel** da narração embaixo (automática com narração).
- Objetos que funcionam: `terminal` digitando ("você digita a ideia"), `numero` subindo (seguidores, estrelas, %),
  `lista` com `marcador: "check"` (ingredientes/checklist que vai marcando), `comparacao` com vencedor, `cards` 2x2,
  `passos`, `imagem` do usuário (`moldura: false` para PNG).
- **Carimbos** comemoram: `"carimbo": { "txt": "COMPLETO", "cor": "verde" }`; **etiquetas** chamam atenção:
  `{ "txt": "NOVO!", "tipo": "etiqueta", "cor": "ouro", "x": 0.8, "y": 0.15 }`. Use em 1 de cada 3 cenas, no máximo.
- Fundo alterna lavanda/azul sozinho (force com `"fundo": "azul"|"claro"`). `selo` global = etiqueta vermelha acima do título.
- **Apresentador** (se o usuário mandou poses em `materiais\apresentador\`):
  `"apresentador": { "poses": { "acenando": "materiais/apresentador/acenando.png", ... }, "padrao": "acenando" }` (nome
  da pose = nome do arquivo) e `"pose"` em cada cena combinando com a frase: acenando no começo/fim, apontando ao mostrar,
  comemorando nas vitórias, pensando nas perguntas. Sem poses = sem apresentador (não invente personagem).
- Final: `final` ("SEGUE PRA|MAIS DICAS!") ou `terminal` chat com "COMENTA X".

### `noticia` — Telejornal
- "AO VIVO" piscando, título de cada cena em **faixa vermelha** no topo (`titulo` curto, 1 linha, tipo manchete),
  `selo` vira a etiqueta branca acima da faixa, **letreiro** correndo embaixo (`"letreiro": "FRASE 1 • FRASE 2"`; padrão = selo).
- Bom para novidades, lançamentos, "o que mudou", alertas. Abra com `titulo` (`selo: "URGENTE"`), use `numero`, `lista`,
  `alerta` (com `"transicao": "flash"`), `comparacao` ANTES × AGORA. Transição padrão: cortina. Música tensao.
### `caderno` — Anotação à mão
- Papel pautado, letra de caneta (Permanent Marker + Patrick Hand), `{palavra}` vira **marca-texto amarelo**, cartões e
  ícones com contorno rabiscado. Bom para aula, resumo, passo a passo de estudo, matemática.
- Use `passos`, `tabela`, `numero` (resultado), `texto` com a pergunta. Títulos em letra normal (não precisa MAIÚSCULAS).
  Transição padrão: listras. Música suave. Legenda (com narração) em Permanent Marker preto.
### `neon` — Synthwave/gamer
- Céu roxo com estrelas, sol retrô listrado, chão quadriculado andando, textos e cartões brilhando (ciano + rosa).
  Bom para tecnologia, games, setup, apps, "top 3". Use `cards`, `grafico`, `pergunta` com `certa`. Transição padrão: círculo.

### Transições (`"transicao"` no edicao.json; em cada cena = a troca que ENTRA nela)
`corte` · `deslizar` · `subir` · `zoom` · `giro` · `desfoque` · `pixels` (mosaico) · `glitch` · `cortina` · `listras` ·
`circulo` · `flash` · `cubo` (gira como face de cubo) · `chicote` (whip pan) · `escurecer` (vira a página da história) ·
`nuvem` (atravessa nuvens) · `voo` (voa de lado por nuvens borradas) · `rebobinar` (volta como fita VHS: "agora, do jeito certo") ·
`tinta` (manchas com respingos) · `papel` (folha rasgada passando: caderno, história) · `luz` (vazamento de luz quente, de cinema) ·
`fatias` (faixas por lados alternados) · `virar` (vira como carta) · `diagonal` (painel inclinado) · `tremor` (tranco + flash: susto, impacto) ·
`misturar` (uma diferente a cada troca). Lista completa: `TRANSICOES` no `motor\visuais.mjs`. Sem `transicao` = a do estilo. O pedido traz a escolhida na
aba "Transições" (`pedido.transicao`; `null` = a do estilo) — copie para o `edicao.json`. Dica: use a do pedido em todas as
trocas e só quebre a regra em 1–2 momentos fortes (`flash` num alerta, `glitch` numa virada).

### Estilos de MOTION DESIGN
(gramática de clipe com tipografia 3D, promo de perfil com celular 3D, demo de app e showreel; nada de vídeo de referência
é copiado). Regras comuns aos três: **corte a cada 1,5–3 s**, transição `chicote` (whip pan com
borrão) na maioria das trocas, **uma ideia por cena**, pouca palavra na tela, sempre algo se mexendo (câmera, objeto ou fundo).
Marcação nova de texto (vale em todos os estilos): `~palavra~` = **itálico serifado** (Instrument Serif) — o contraste
"grotesca pesada + itálico fino" é a assinatura desses vídeos ("MOVE. ~criativo~", "~Forma.~").
Cenas novas (valem em qualquer estilo; campos completos no topo do `motor\animado.mjs`):
| tipo | o que é |
|---|---|
| `texto3d` | palavras **extrudadas em 3D** entrando no tempo da fala (igual ao `cinetico`, alinha com o palavras.json); `camera`: voo (padrão) · orbita · frente; `*X*` = cor de destaque e maior, linha só com destaques = gigante |
| `aneis` | **túnel de anéis**: cada frase (`txt` separado por `\|`) vira um anel com o texto em volta e a câmera desce de anel em anel (3–5 frases curtas) |
| `recorte` | **letras de revista recortadas** (cada letra numa caixa, fonte e cor diferentes, tortas): `txt` de 1–3 palavras curtas — para emoção/choque ("SOU\|VULNERÁVEL") |
| `formas` | **chuva de formas 3D** (esferas, rosquinhas listradas, cones, cubos, estrelas) quicando num chão quadriculado; `titulo` opcional — ótimo como penúltima cena/"explosão" |
| `particulas` | nuvem de pontos que **forma um texto ou a LOGO** (`txt` ou `imagem: "materiais/logo.png"`, JPG com fundo liso também serve); `explodir: true` = se desfaz no fim |
| `bolhas` | bolhas/pílulas **perolizadas iridescentes** passando na frente de uma palavra gigante (`txt` de 1 palavra: "PROFUNDO", "LEVEZA") |
| `campo` | **campo de pontos/quadrados coloridos** girando em onda + frase (`txt`, `sub` em mono, `forma`: quadrados · pontos · pilulas) |
| `painel` | **cards de dashboard** animando: `itens` com `tipo` contador · linha (número + gráfico que se desenha) · anel (%) · barras · chave (interruptor liga) · frase (itálico + keyframes); `rotulo`, `de`, `valor`, `prefixo`, `sufixo` |
| `roleta` | **palavras girando** como caça-níquel até parar numa **caixa de seleção** de editor: `itens` (5–7 verbos), `escolhida`, `antes`, `depois` ("~a ideia.~") |
| `busca` | **barra de busca de vidro**: o cursor clica, o `txt` é digitado, clica na lupa; `barra` (texto de exemplo), `icone`, `imagem` (fundo), `resultado` (pílula) |
| `mural` | **mural de imagens** (`imagens` de materiais, 4–8) rolando em colunas; uma cresce, aparece "Salvar" e o cursor clica → "Salvo" (`destaque`, `rotulo`, `rotuloFeito`) |
| `3d` celular | agora aceita `posts: [imagens]` (saem da tela e flutuam em volta) e `mergulho: true` (a câmera entra na tela no fim) |

#### `tipografia3d` — Tipografia 3D (estilo clipe / lyric video) — modelo: `exemplos\animado-tipografia3d`
- Uma cor só (rosa por padrão; troque com `cores`) **alternando claro/escuro a cada cena** (`fundo: claro|escuro` força),
  papel milimetrado + chão em perspectiva, HUD de planta técnica (mira, estacas, régua, "+6.2 M"). Sem legenda (o texto É a fala).
- Sequência que funciona: `texto3d` (gancho, 2–4 palavras, 1 gigante) → `aneis` (3–4 frases) → `recorte` (a palavra de
  emoção) → `texto3d` com `camera: "orbita"` → `formas` (explosão de formas) → `final`. Com narração, `texto3d` por frase.
#### `showreel` — Showreel / motion design de portfólio — modelo: `exemplos\animado-showreel`
- **Cor chapada diferente a cada cena** (o motor alterna preto → laranja → preto → lima → roxo → creme → listras → meio-tom;
  force com `fundo`: preto · laranja · lima · roxo · creme · listras · meio-tom · pontos). Moldura técnica (cantos, timecode,
  "1080 x 1920 · 30 FPS", progresso) em todas as cenas. Fonte grotesca pesada (Inter Black) + `~itálico~`.
- Use: `texto` curto e enorme (`tamanho` 130–170: "*2* COISAS|QUE ~movem~"), `campo`, `particulas` (nome/marca), `bolhas`,
  `painel` (resultados), `texto` sozinho em `listras`/`meio-tom` ("*RITMO*"), `roleta`, `final`. Bom para portfólio,
  lançamento, resultados de cliente, "o que eu faço".
#### `app` — Promo de app / perfil / site — modelo: `exemplos\animado-app`
- Azul escuro com brilho. **Precisa dos materiais do usuário**: prints da tela/perfil/posts e a logo (peça na falta deles e
  use a tela desenhada `tela: "TEXTO"` do celular). Olhe cada print para escolher qual vai na tela do celular.
- Sequência: `3d` celular com `imagem` (print principal) + `posts` + `mergulho` (gancho) → `busca` (o que a pessoa procura)
  → `mural` (os resultados/posts) → `roleta` ("Explore… Crie… *Salve* ~a sua ideia.~") → `particulas` com a logo → `final`
  (CTA: "BAIXE|*AGORA*", "SEGUE|*O PERFIL*"). Avise se o print tiver dado pessoal (e-mail, telefone).

### Formatos em alta (estilos de JOGO e CURIOSIDADE: o vídeo é a própria brincadeira, pouca narração)
#### `quiz` — Quiz relâmpago — modelo: `exemplos\animado-quiz`
- Gancho na 1ª cena (`titulo` curto: "ADIVINHE O|*PAÍS*", "SÓ 1% ACERTA") → 3 a 5 `adivinha` → `final` pedindo o placar nos
  comentários ("QUANTAS VOCÊ|*ACERTOU?*"). Cada pergunta troca de cor sozinha; `numero` "PERGUNTA 1/5" sempre.
- Imagem = emoji grande, ícone ou foto/PNG do usuário. Pergunta em até 2 linhas, *palavra-chave* amarela (o ponto de interrogação
  fica DENTRO do `*...*`, senão sai separado). `contagem` 3–5 s (padrão 5; vídeo curto = 4). `opcoes` + `certa`: no máximo 3.
  Confira cada resposta (fato).
- Sons já vêm sozinhos (tique, bipe nos 3 últimos, ding na resposta). Transição zoom; música alegre.
#### `prefere` — Qual você prefere? — modelo: `exemplos\animado-prefere`
- Só cenas `escolha` (3 a 6 rodadas) + `final` ("E VOCÊ?|*COMENTA AÍ!*"). Sem título: o gancho é a 1ª rodada (ponha a mais
  polêmica primeiro). `txt` curto (1 palavra, até ~10 letras), `imagem` = emoji/ícone/foto. `tempo` 3–4 s.
- `pct` (porcentagem) só se o usuário der números reais (enquete dele); não invente estatística. Transição `cubo` entre rodadas.
#### `jornada` — Jornada por dentro — modelo: `exemplos\animado-jornada`
- Para "o que acontece quando…", processos e percursos: `titulo` com a pergunta → 1 cena `percurso` com 3 a 6 `paradas` → `final`.
- `mapa: "corpo"` = tubo digestivo (`ponto` úteis: 0 boca, 2 esôfago, 5 estômago, 12 intestino delgado, 19 intestino grosso);
  outros assuntos: `trilha`, `espiral`, `reto` ou `pontos` próprios ([[x,y]...] de 0 a 1 na folha). Cada parada com `sub` curto
  (1 frase, até ~45 letras) = o fato daquela etapa. ~2,4 s por parada. Confira os fatos.

### Estilos de PERSONAGEM e CENÁRIO (o vídeo inteiro usa a cena própria do estilo)
Campos completos de cada cena no topo do `motor\animado.mjs` (blocos VENDAS, MARKETING, CONVERSA 3D, AVATAR 3D, EXPLICADOR, `historia`).
Abra o modelo do estilo e copie o jeito de montar; o roteiro manda no conteúdo. Uma cena = uma frase/ideia (3–5 s).
#### `historia` — Historinha (bonequinho de palito) — modelo: `exemplos\animado-historia`
- Para casos, mistérios e curiosidades contados como história. Só cenas `historia` + `enquete` no fim ("SORTE OU|SABEDORIA?").
- 1ª cena com `titulo` amarelo curto (2 linhas); depois `rotulo` de tempo/lugar ("À NOITE", "10 ANOS ATRÁS"). `cenario` muda quando
  a história muda de lugar (mar, fundo-mar, praia, por-do-sol, noite, campo, cidade, deserto, sala, escuro). Personagem anda com `x` → `ate`.
- `falas` = frases curtas em MAIÚSCULAS (2 por cena), só sem narração; com narração a legenda do estilo faz esse papel. Transição `escurecer`.
#### `vendas` — Anúncio 3D (ilha de brinquedo nas nuvens) — modelo: `exemplos\animado-vendas`
- Para propaganda de produto/serviço/negócio. Só cenas `ilha` (4–6). Cada cena: 2–5 `objetos` (boneco + o objeto do assunto),
  1–2 `rotulos` apontando para objetos ("+ vendas" verde, "− contas" vermelho), `falas` curtas com `*palavra*`.
- Varie a `camera` a cada cena (geral → aproximar → orbita → cima/lado) e use `foco` no objeto que importa. Dinheiro entrando =
  `chuva: true` (moedas) ou `abrir` (cofre abre). Última cena com `acima` + `titulo` = a chamada ("Comece hoje:" / "link na bio").
- Objetos: boneco, loja, cofre, cartao, calendario, casa, moedas, caixas, planta, celular, notebook, grafico, sacola (o motor avisa se não existir).
#### `marketing` — Marketing 3D — modelo: `exemplos\animado-marketing`
- O `vendas` com mais recursos, para contar "o problema → a solução" de um negócio: boneco com `pose`/`poses` (pensar, cocar,
  ombros, apontar, comemorar…) e andando (`ate`), dinheiro correndo por `cano`/`fluxo`, sumindo no `ralo`, contas caindo
  (`chuva: "papeis"`), `estrada` com carrinho, `mesa`, `boleto`, `etiqueta`, `grade` (calendário de casinhas), `confete` no fim.
- Estrutura: problema (2–3 cenas, rótulos vermelhos) → virada com `transicao: "rebobinar"` ("agora, do jeito certo") → solução
  (rótulos verdes) → final com `confete`. Câmeras `perto`/`subir`/`descer`/`frente`. Com narração a fala vai na caixa translúcida
  palavra por palavra; `"destaques": ["palavra"]` no edicao.json pinta as palavras-chave.
#### `conversa3d` — Conversa 3D (dois personagens no píer) — modelo: `exemplos\animado-conversa3d`
- Para dicas em forma de diálogo, pergunta e resposta, historinha de conselho. Só cenas `conversa`; A = quem ensina (boneco de
  gorro), B = quem pergunta (bichinho amarelo). `falas` = ["a: …", "b: …"], 1–2 falas por cena, frases de conversa de verdade.
- Troque o `plano` a cada cena: geral (abre) → a → b → mesa/ombro → … → `longe` com `movimento: "afastar"` (fecha). Fala longa = close
  em quem fala. Sem narração as falas aparecem palavra por palavra com a cor de quem fala; com narração use `quem` em cada cena.
  `"ritmo": 0.78` no edicao.json deixa a conversa mais natural. Transição `corte`.
#### `avatar` — História com avatares (bonecos de blocos 3D) — modelo: `exemplos\animado-avatar`
- Para "storytime" em 1ª pessoa ("eu era…", "até que um dia…"). Só cenas `avatar`, **um plano por frase** (1,5–3 s), a câmera
  sempre se aproximando. O herói (`visual: "heroi"`) aparece em quase todas; outros: amiga, amigo, rival, professor, aluno.
- A emoção conduz: `expressao`/`expressoes` (triste → susto → feliz…), `pose`, `reacao` ("!", "?", coração), `coracoes`, `figurantes`
  em sala/pátio. Use os pontos fixos de cada cenário (carteira, cadeira do computador, mesa do pátio) — estão no animado.mjs.
- Viradas da história com `transicao: "flash"`; `placa` para saltos no tempo ("1 ANO DEPOIS"). Sem narração: UMA palavra por vez
  no meio da tela, `*palavra*` em vermelho. Última cena = pergunta para comentar.
#### `explicador` — Explicador "de YouTuber" — modelo: `exemplos\animado-explicador`
- Para dicas, tutoriais falados, "o jeito certo de…". Só cenas `explica`; sem legenda (o texto da cena É a fala: com narração, escreva
  no `txt` as mesmas palavras ditas, que elas entram no tempo da voz).
- Misture os 4 pesos na mesma frase: normal = fina · `*x*` = negrito com sombra 3D · `{X}` = maior (linha só com `{X}` = GIGANTE) ·
  `~x~` = itálico coral. Cada cena com UM apoio: `celular` (com `numero` que conta), `janela` de site (com `marcar`), `itens` (até 4
  fichas), `contador`, `copias`, `imagem`. `nota` = letrinha mono embaixo ("exemplo · conta fictícia").
- Divida em capítulos: `"capitulos": ["ANTES", "NA HORA", "DEPOIS"]` no edicao.json + `capitulo` (nº) nas cenas. Transição `desfoque`,
  com `chicote` só nas viradas. Fecha com `carimbo` ("SALVA ESSE").

### `padrao` — Explicativo
O que está descrito acima (cards, listas, gráficos); usa `visual` (paleta) do pedido.

## Fatos e números (importante)
Valores de impostos, leis, prazos, preços e estatísticas mudam. Use os números que o usuário escreveu. Se precisar
completar com o que você sabe, **liste esses dados na última mensagem como "confira antes de postar"** (com o ano a que
se referem). Nunca invente fonte ou dado preciso.

## Proibido
Voz por IA (a voz é sempre gravada pelo usuário), imagens/vídeos gerados por IA, baixar imagens da internet por fora do
banco de mídia livre (só `node motor\midia.mjs`: Pexels, Pixabay, Openverse, Wikimedia — com o crédito no `materiais\creditos.txt`
e avisando o usuário na última mensagem do que entrou e de que licença CC BY pede o crédito na descrição).
Imagem enviada pelo usuário com marca/logo de terceiros → avisar sobre direitos.


<!-- oficina-8bit v1 -->
## Oficina 8-bit (`oficina-8bit`)

Ao receber esse estilo, leia `cenas/oficina-8bit/GUIA.md` e o modelo `exemplos/animado-oficina-8bit/edicao.json`. Use a cena 3D de mesmo nome. Abra com o efeito físico em velocidade real, formule uma pergunta visual, isole a causa em câmera lenta, mostre o ciclo e devolva a velocidade. Texto em português, uma causa por cartela. Faça as setas seguirem a peça projetada. Confira as contas e sincronize som, ignição e HUD. Consulte o guia antes de trocar de mecanismo. Para um objeto diferente, modele a geometria e a cinemática adequadas em uma nova cena derivada, sem substituir a original. Preserve o pedido explícito do usuário. Não replique identificação de terceiros.
