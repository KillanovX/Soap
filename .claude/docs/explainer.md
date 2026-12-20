# Catálogo Explainer (132 estilos 2D/3D em código puro)

> Parte do CLAUDE.md do Soap (`VolktraEditor`). Baseado em `doorlessai/explainer-video` v4.0.0 (licença MIT em `explainer\LICENSE`), adaptado para 100% Node.js (zero Python) e integrado ao pipeline de áudio em 3 pistas do Soap.

## Arquitetura
- **Runtime & Catálogo (`explainer\`):**
  - `explainer\core\runtime\` (`ExplainerStage`, `motion.js`, `primitives.js`, `cinema.js`, `three-helpers.js`, `shaders.js`, etc.)
  - `explainer\core\render\` (`browser.mjs`, `server.mjs`, `readcheck.mjs`, `render-video.mjs`) adaptados para usar `playwright`, `three@0.170.0` e `ffmpeg-static` locais do Soap (`windowsHide: true`, zero Python).
  - `explainer\styles\<id>\` (132 estilos com `style.json`, `STYLE.md` e `demo/index.html`).
- **Ponte Soap (`motor\explainer.mjs`):**
  - `node motor\explainer.mjs --pasta video-X --check [--aspect 9:16|16:9|both]` — roda `readcheck.mjs` (colisão de texto, safe zones, contraste e delta de movimento).
  - `node motor\explainer.mjs --pasta video-X [--duracao N]` — renderiza `cena-explainer.html` quadro a quadro → `trabalho\base.mp4` e finaliza via `motor\editar.mjs` + `motor\mixar.mjs` (música + efeitos + narração + legenda + sidechain ducking + `-14 LUFS`).
- **API & UI (`interface\explainer-catalogo.mjs` + `#tela-animado`):**
  - `GET /api/explainer/estilos`, `GET /explainer/styles/*`, `GET /core/runtime/*`, `GET /node_modules/three/*`.
  - Em **Vídeo animado → 5. Estilo de edição**, aba dedicada **Catálogo Explainer (132 estilos)** com busca, filtro por categoria, paleta de cores e modal de **Prévia ao vivo** (`9:16` / `16:9`).
  - `POST /api/projetos` grava `motorEstilo: "explainer"` e `estiloExplainer` em `pedido.json`.
  - `interface\edicao-claude.mjs` orienta o agente automaticamente a seguir `.claude\skills\explainer-video\SKILL.md`.
- **Editor de Áudio:** projetos `tipo: "explainer"` preservam os 3 stems (`musica.wav`, `efeitos.wav`, `narracao.wav`) em `trabalho\` e abrem no Editor para remixagem rápida das 3 faixas (`-c:v copy`).
