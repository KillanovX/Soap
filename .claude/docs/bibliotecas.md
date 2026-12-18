# Bibliotecas: fontes, sons e músicas, temas da legenda

> Parte do CLAUDE.md do VolktraEditor (as regras gerais continuam lá). Ler antes de mexer nesta área.

## BIBLIOTECA DE FONTES
- Pasta global `fontes\` (.ttf/.otf) + `fontes\fontes.json` (origem e licença de cada uma). Código: `motor\fontes.mjs`
  (lê o nome de dentro do arquivo, lista, baixa do Google Fonts). Terminal: `node motor\fontes.mjs` (lista) e
  `node motor\fontes.mjs --baixar "Nome" --peso 900`.
- O programa vem com Arial Black (padrão) e Impact (copiadas do Windows pelo instalador) + Montserrat Black, Poppins e Instrument Serif
  (as do carrossel). O **Kit Premium** traz mais 64 do Google Fonts (OFL) em `premium\fontes`, copiadas para `fontes\` ao abrir o programa
  (catálogo delas em `premium\fontes\fontes.json`). Sem o kit, o usuário baixa as que quiser pelo menu Fontes.
- O `fontes.mjs` confere se a fonte tem os acentos do português (`semAcentos`); a tela e o terminal avisam se faltar.
- Interface: menu **Fontes** (ver amostra de cada uma como legenda, enviar .ttf/.otf, baixar do Google Fonts).
- Nos formulários há o bloco **Legenda**: com/sem legenda, fonte, posição (arrastando a prévia, que mostra as safe zones
  e onde ficam os textos que pulam) e tamanho. Vai no `pedido.json` como
  `"legenda": { "ativa", "fonte", "y" (null = padrão), "tamanho" (%) }`.
- **Ao montar o `edicao.json`, copiar para `"legenda"`**: `fonte`, `tamanho`, `y` (só se não for null) e `"ativa": false`
  se ele pediu sem legenda (o `legenda.srt` continua saindo). O motor iguala o tamanho visual de toda fonte ao da Arial Black
  (92 px), então `tamanho: 100` = padrão. Os textos que pulam continuam em Arial Black.
- Fonte enviada pelo usuário: lembrar de conferir se a licença permite uso em vídeo.

## BIBLIOTECA DE SONS E MÚSICAS
Menu **Sons e músicas** (seção Áudio; tela `#tela-sons`, módulo `SN` no `ferramentas.js`). Mostra e toca **todos** os efeitos e músicas:
os do programa (feitos por código e trazidos pelo Kit Premium; amostras em `premium\publico\efeitos\<nome>.mp3` e `premium\publico\musicas\<id>.mp3`) e os
importados pelo usuário. Filtro Tudo/Meus/Do programa, busca, e cada cartão mostra o código usado nos vídeos (clicar copia).
- Pasta global **`sons\`** (criada no 1º uso): `sons\efeitos\`, `sons\musicas\` + catálogo `sons\sons.json` (nome, original, duração,
  origem, licença, `volume` %). Código: **`motor\sons.mjs`** (lista, importa, muda, tira). Arquivo de áudio posto direto na pasta também
  aparece (sem o preparo abaixo). Terminal: `node motor\sons.mjs` (lista) · `node motor\sons.mjs --importar ARQ [--tipo efeito|musica] [--nome X]`.
- **Importar** (arrastar na tela; vários de uma vez; tipo Automático = até 15 s vira efeito): o áudio é preparado para não destoar —
  **efeito** → WAV 48 kHz sem o silêncio do começo (bate no tempo marcado), pico igual ao dos outros (máx. 30 s); **música** → MP3 192k
  com volume igualado ao das músicas geradas (-18 LUFS, loudnorm em 2 passadas; 5 s a 20 min). O id vem do nome e nunca repete um som
  do programa. Na tela: volume por som (10–300%), mudar o nome (o id não muda), 🗑 (arquivo vai para a Lixeira).
- **Nos vídeos**: efeito do usuário pelo id em `som`/`sons` (varia igual aos do programa); música do usuário em `"musica": "<id>"`
  (repete se for mais curta que o vídeo, entra/sai com fade; `"musicaInicio": s` começa de outro ponto). O `editar.mjs` resolve tudo,
  então vale para editar, tutorial, animado e cortes. As músicas do usuário entram nos seletores de música dos formulários (chip "♪ nome",
  `atualizarMusicas()` no index.html) e os efeitos no 🎬 Editor.
- Rotas: `GET/PUT /api/sons` (PUT `?nome=&tipo=auto|efeito|musica&rotulo=`, corpo = arquivo), `POST/DELETE /api/sons/<id>`,
  `POST /api/sons/abrir`, `GET /biblioteca-sons/<efeitos|musicas>/<arquivo>`.
- **Mudou um efeito do programa (efeitos.mjs ou premium\efeitos.mjs) → rodar `node motor\efeitos.mjs --amostras`** (amostras da tela, em premium\publico\efeitos).
- O Claude pode usar os sons do usuário quando combinarem (`node motor\sons.mjs` lista); os direitos são do usuário (a tela avisa).
  Os sons do programa continuam gerados por código: nunca baixar áudio da internet.

## TEMAS E CORES DA LEGENDA
- Lista de temas em **`motor\temas.mjs`** (usado pelo `editar.mjs` e pela tela, via `/api/temas`). Padrão: **`classico`**
  (branco + palavra falada em #FFE500). Os outros vêm do Kit Premium (`premium\temas.mjs`): volktra, fogo, neon, rosa, amarelo,
  caixa-verde, caixa-amarela, caixa-vermelha, caixa-roxa, karaoke, karaoke-verde, simples, simples-preto, palavra-gigante, gigante-verde,
  com-emoji, caixa-colorida, tremor.
- `estilo` (jeito de destacar a palavra falada; o kit soma `gigante`, `emoji`, `colorida`, `tremer` — ver `premium\docs\kit.md`): `cor` (muda a cor) · `caixa` (caixa colorida atrás da palavra, medida
  pelas larguras reais das letras da fonte) · `revelar` (karaokê: as palavras aparecem conforme são faladas) · `simples` (sem destaque).
- Na tela, o bloco **Legenda** tem Tema, Destaque, Cores (texto, palavra falada/caixa, letra na caixa, contorno) e
  Letras (MAIÚSCULAS ou normal). Vai no `pedido.json` dentro de `"legenda"`: `tema` + só o que foi mudado
  (`estilo`, `cor`, `destaque`, `contorno`, `caixaTexto`, `maiusculas: false`).
- **Ao montar o `edicao.json`, copiar esses campos para `"legenda"`** junto com fonte/tamanho/y.
  Os textos que pulam (carimbos) não mudam com o tema.

## CENAS (menu Cenas — cenas do vídeo animado criadas pelo Claude para o usuário)
- Pasta `cenas\<id>\` na pasta principal (do usuário, como `sons\`): `cena.json` + `cena.js` + `teste\` + `previa.jpg`. Motor: `motor\cenas.mjs`
  (lista, `--nova`, `--testar`); o `animado.mjs` aceita os ids dela como tipos de cena. Como criar e a API: skill video-animado
  ("CENAS DO USUÁRIO" na SKILL.md e na referencia.md).
- Tela: `interface\cenas-usuario.mjs` (rotas `/api/cenas-usuario[/<id>/previa|teste|testar|apagar]`; apagar = rota própria com
  `confirmado: true`) + `interface\publico\cenas-usuario.js` (módulo `CU`, CSS no `ferramentas.css`). Contador no menu.
- O atualizador nunca toca em `cenas\` (`protegido()`); o empacotar não leva (não está na lista do pacote).
