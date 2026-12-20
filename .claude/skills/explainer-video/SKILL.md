---
name: explainer-video
description: Cria vídeos animados 2D/3D em código puro (HTML5 Canvas, SVG e Three.js 0.170) usando os 132 estilos do catálogo Explainer (Vox, Kurzgesagt, Fern, 3Blue1Brown, LEMMiNO, neo, Branch Education etc.) integrados ao motor de áudio e mixagem em 3 pistas do Soap.
---

# Skill Explainer Video (Soap)

Use esta skill quando o pedido tiver `"motorEstilo": "explainer"` (ou quando o usuário escolher um dos 132 estilos do **Catálogo Explainer** em `explainer\styles\<id>\`).

## Regras fundamentais no Soap
1. **NUNCA use Python, `edge-tts` ou scripts externos de áudio.** Toda a narração, música, efeitos sonoros (`sons`), legenda, ducking por sidechain e normalização (`-14 LUFS`) são feitos pelo motor nativo do Soap (`motor\explainer.mjs` → `motor\editar.mjs` → `motor\mixar.mjs`).
2. **Função determinística de tempo `t`:** a cena em `cena-explainer.html` deve depender estritamente de `t` (em segundos) via `ExplainerStage`. Nunca use `Math.random()` ou `Date.now()` — use `createRng(seed)` de `/core/runtime/motion.js`.
3. **Dual-Aspect nativo (`9:16` e `16:9`):** use `st.isPortrait`, `st.W`, `st.H` e `st.safe` para manter títulos, rótulos e elementos importantes longe das safe zones (topo e base no `9:16`).
4. **Imports locais obrigatórios (100% offline):**
   - `<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script>`
   - `import { ExplainerStage } from "/core/runtime/stage.js";`
   - Helpers disponíveis em `/core/runtime/`: `motion.js`, `primitives.js`, `cinema.js`, `cinema-fx.js`, `three-helpers.js`, `shaders.js`, `sketch-fx.js`, `physical-world.js`.
5. **Guia de direção e retenção:** consulte `references/director-playbook.md` quando precisar aprofundar ritmo, hierarquia visual e câmera.

## Passo a passo obrigatório
1. **Estudar o estilo escolhido (`pedido.estiloExplainer`):**
   - Leia `explainer\styles\<estiloExplainer>\STYLE.md`, `style.json` e `demo\index.html`.
   - Adote a paleta, tipografia, iluminação/shaders, ritmo de câmera e linguagem visual desse estilo, adaptando 100% do conteúdo e textos ao **roteiro em português do Brasil** do usuário.
2. **Sincronizar com a fala (quando houver narração):**
   - Se o projeto tiver `narracao.wav` e `palavras.json`, use os tempos reais das frases/palavras para definir a duração total (`duration`) e os cortes/capítulos (`chapters`) da animação.
   - Se não houver `palavras.json` mas houver `narracao.wav`, rode `node motor\transcrever.mjs --pasta video-<id>` primeiro.
3. **Escrever a cena em `projetos\video-<id>\cena-explainer.html`:**
   - Registre textos desenhados via `ExplainerStage` (para o `readcheck` validar colisão e margens).
   - Mantenha movimento contínuo (câmera, partículas, revelações graduais, micro-animações) — nunca deixe tela congelada.
   - **Não desenhe legendas fixas duplicadas** se `pedido.legenda.ativa` for `true` (o `editar.mjs` já queima a legenda palavra a palavra).
4. **QA Visual obrigatório (`readcheck`):**
   - Rode `node motor\explainer.mjs --pasta video-<id> --check`.
   - Se houver qualquer erro de texto fora da tela, colisão (overlap > 32%) ou quadro estático, corrija `cena-explainer.html` e rode `--check` novamente até `passed: true`.
5. **Montar `projetos\video-<id>\edicao.json` e renderizar:**
   - Grave `edicao.json` com:
     ```json
     {
       "tipo": "explainer",
       "motorEstilo": "explainer",
       "estiloExplainer": "<id>",
       "html": "cena-explainer.html",
       "orientacao": "vertical",
       "narracao": "narracao.wav",
       "narracaoInicio": 0,
       "musica": "alegre",
       "volumeEfeitos": 0.45,
       "sons": [{ "t": 0.2, "som": "whoosh" }],
       "legenda": { "ativa": false }
     }
     ```
   - Escolha `sons` (`whoosh`, `pop`, `ding`, `boom`, `glitch`, `brilho` etc.) sincronizados com os momentos-chave da animação.
   - Rode `node motor\explainer.mjs --pasta video-<id>` → gera `trabalho\base.mp4`, os 3 stems em `trabalho\` (`musica.wav`, `efeitos.wav`, `narracao.wav`) e o vídeo final `video_editado.mp4` (-14 LUFS com sidechain ducking).
   - Rode `node motor\conferir.mjs --pasta video-<id>` para validar o vídeo pronto.
