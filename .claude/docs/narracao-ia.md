# Narração por IA, Chaves API, Roteiros Salvos e Mixagem Estúdio

> Parte do CLAUDE.md do Soap (`VolktraEditor`). Ler antes de alterar qualquer uma dessas áreas.

## 1. Chaves de API em Configurações (`interface\chaves-api.mjs`)
- As credenciais ficam cifradas por **DPAPI do Windows** (`criarCofre` de `interface\youtube\cofre.mjs`) em `projetos\dados-chaves\cofre-chaves.dat` (fora do Git).
- Provedores:
  - **Google AI Studio (`ai-studio`):** API Key simples (`GEMINI_API_KEY`; faz fallback de leitura para a variável de ambiente do Windows se o cofre estiver vazio).
  - **Google Cloud TTS (`cloud-tts`):** suporta **API Key simples** (padrão) e **JSON de Conta de Serviço** (JWT RS256 nativo com `node:crypto`, token em cache por 55 min).
- Rotas: `GET /api/config/chaves` (sempre mascarado), `POST /api/config/chaves`, `POST /api/config/chaves/testar`, `DELETE /api/config/chaves/<provedor>/apagar`.

## 2. Biblioteca de Roteiros Salvos (`interface\roteiros-salvos.mjs` + `motor\roteiro-parser.mjs`)
- Armazenamento: `projetos\roteiros\<id>.json`.
- `extrairFalasDoRoteiro()` limpa rubricas (`Na tela:`, `Visual:`, `TÍTULO:`, `LEGENDA DO POST:`, `HASHTAGS:`, marcações `*palavra*`) e extrai blocos com timestamps `[0:00–0:03]`.
- Rotas: `GET /api/roteiros`, `GET /api/roteiros/<id>`, `POST /api/roteiros`, `DELETE /api/roteiros/<id>/apagar`.
- Disponível no menu **Roteiro** (Salvar, consultar, editar, enviar para **Gerar narração**) e via `<select>` nos formulários de criação de vídeo (`Vídeo animado`, `Novo vídeo`, `Tutorial`).

## 3. Gerador de Narração (`motor\narrar.mjs` + `interface\narracoes.mjs` + `interface\publico\narracoes.js`)
- Menu lateral **Áudio > Gerar narração** (`#tela-narrar`).
- Suporta **Google AI Studio** (`gemini-3.8-flash-tts`, `gemini-3.8-flash-lite-tts` com `speech_metadata.style` e 30 vozes estúdio em PT-BR) e **Google Cloud TTS** (`pt-BR-Chirp3-HD-*` com lista ao vivo + fallback offline).
- Amostras de voz ficam em cache local em `projetos\narracoes\_amostras\` para não desperdiçar cota diária.
- Dois modos de tempo: **Ritmo natural** (cenas seguem a fala) ou **Sincronizar nos tempos `[0:00–0:03]`** (alinhamento em silêncios mínimos + `atempo` pontual apenas se algum bloco exceder sua janela).
- Saída sempre normalizada em `-14 LUFS / -1,5 dBTP`: `projetos\narracoes\<id>\narracao.wav` (48 kHz) e `narracao.mp3` (192 kbps).
- Na criação de vídeo, a opção **Narrações geradas** (ao lado de **Minha narração**) envia `narracaoGeradaId` no `POST /api/projetos`, copiando automaticamente `narracao.wav` e `trabalho\narracao.wav` para o projeto.

## 4. Mixagem Estúdio em 3 Pistas (`motor\mixar.mjs`)
- Preserva os 3 stems em `trabalho\` (`musica.wav`, `efeitos.wav`, `narracao.wav`).
- Aplica `sidechaincompress` real na música guiado pela narração, equilibra efeitos e normaliza em **2 passagens (`loudnorm=I=-14:TP=-1.5:LRA=11` + `alimiter`)**.
- Aceita bloco opcional `audioEditor` no `edicao.json` para edição multitrack (clips cortados/movidos, volumes, fades, mute, ducking) e modo `--somente-audio` com `-c:v copy`.
