// =====================================================================================
// VolktraEditor — VÍDEO ANIMADO (feito do zero, sem precisar de vídeo gravado)
// Monta um vídeo explicativo 100% desenhado por código a partir de uma lista de CENAS:
// título, frases, listas, números que contam, cards, comparações, passo a passo, gráficos,
// tabelas, alertas, perguntas, imagens enviadas pelo usuário e final com chamada.
// Narração do usuário é OPCIONAL (sem ela: só textos, música e efeitos). Nada de voz por IA.
//
// Uso (na pasta principal do VolktraEditor):
//   node motor\animado.mjs --pasta video-NOME              gera video_editado.mp4
//   node motor\animado.mjs --pasta video-NOME --previa     1 quadro por cena → trabalho\previa-*.jpg (rápido; --em 12.5,30 = só esses segundos)
//   node motor\animado.mjs --pasta video-NOME --t 12.5     um quadro grande → trabalho\quadro-12.5.jpg
//   node motor\animado.mjs --pasta video-NOME --diagnostico  mundo de blocos: personagem dentro de bloco / flutuando → trabalho\diagnostico.json
//   node motor\animado.mjs --pasta video-NOME --tempos     só mostra a duração de cada cena
//   node motor\animado.mjs --pasta video-NOME --estimar    quantos pedaços de 5 s mudaram e o tempo previsto (linha "ESTIMATIVA {json}")
//   --config trabalho\x.json   usa outro arquivo no lugar do edicao.json (prévias do Editor de cenas)
//   RENDER INCREMENTAL: refazer o vídeo só desenha de novo os pedaços de 5 s cujas cenas mudaram (o resto é aproveitado)
//   node motor\visuais.mjs                                  lista paletas, cores e ícones
//
// video-NOME\edicao.json (tipo "animado"):
//   tipo        "animado"
//   orientacao  "vertical" (padrão, 1080x1920) | "horizontal" (1920x1080)
//   estilo      padrao (explicativo) | cinetico (tipografia em movimento) | pixel (Pixel Pop) | noticia (telejornal) |
//               caderno (anotação à mão) | neon (synthwave)  — ver node motor\visuais.mjs
//   visual      paleta: volktra | azul | dinheiro | roxo | fogo | claro | cinema | pixel | pixel-azul (padrão: a do estilo)
//   apresentador (opcional) { poses: { acenando: "materiais/eu-1.png", ... }, padrao: "acenando", lado: direita|esquerda, tamanho: 0.3 }
//               personagem/foto do usuário no canto; cada cena escolhe "pose" (false = some)
//   cores       (opcional) troca cores da paleta: { "acento": "#FF0000", "acento2": "ouro" }
//   fonteTitulo (opcional) fonte dos títulos, da biblioteca fontes\ (padrão ariblk.ttf)
//   selo        (opcional) etiqueta fixa no topo das cenas (ex.: "IMPOSTO DE RENDA")
//   progresso   (opcional) true = barrinha de progresso no topo
//   transicao   (opcional) corte | deslizar | subir | zoom | giro | desfoque | pixels | glitch | cortina | listras | circulo | tinta | papel | luz | fatias | virar | diagonal | tremor |
//               flash | misturar (variada)   — padrão: a do estilo; cada cena também aceita (é a transição que ENTRA nela)
//   letreiro    (opcional, estilo noticia) texto que corre na faixa de baixo (padrão: o selo)
//   ritmo       (opcional) multiplica as durações automáticas (0.8 = mais rápido, 1.2 = mais calmo)
//   narracao, narracaoInicio, correcoes, legenda   iguais ao editar.mjs (legenda só faz sentido com narração)
//   musica      suave | alegre | tensao | lofi | epica | eletronica | misterio | corporativa | trap | acustica | batidao | retro | emocional | bossa | divertida | relax | chill | false (padrão: a do estilo); musicaVolume { normal, narrando }
//   efeitosSonoros false = sem os sons automáticos (whoosh, pop, ding...); sons [ { t, som, vol } ] avulsos (vol 0–2, padrão 1)
//   volumeEfeitos volume geral dos efeitos sonoros (padrão 0.55; 0.15–0.25 = bem baixinho, só ambiente)
//   ambiente, eco, musicaHumor, musicaSilencio   passam para o editar.mjs (som do lugar, eco, música que acompanha o momento)
//   --orientacao vertical   desenha as cenas em pé (cortes de um animado deitado; o mundo de blocos fecha a lente: --zoom-vertical 2.2)
//   carimbos    textos que pulam do editar.mjs (use pouco: as cenas já são o destaque)
//   duracao     (opcional) duração total fixa
//   motionBlur  (opcional) true | { amostras: 6, obturador: 0.5, tudo: false } = desfoque de movimento nas trocas de cena e na câmera
//   cenas       [ ... ] na ordem. Campos comuns de toda cena:
//       tipo, t (início em s; sem t = logo depois da anterior), dur (sem dur = até o t da próxima ou automático),
//       ts [ ] (tempo em que cada item entra; sem = automático), intervalo (s entre itens), cor, transicao,
//       som (som da entrada; false = nenhum), semSelo, flash
//   Textos: "|" quebra a linha · *palavra* = cor de destaque · {palavra} = caixa colorida atrás.
//   icone: nome da lista (node motor\visuais.mjs), emoji ("💰") ou arquivo ("materiais/logo.png").
//   Tipos:
//     titulo     { txt, selo, sub, icone }
//     texto      { txt, sub, icone, revelar (palavra por palavra), tamanho (px, padrão 96) }
//     lista      { titulo, itens: [ "txt" | { txt, sub, icone, cor } ], marcador: check|x|numero|ponto|icone }
//     numero     { valor, de, prefixo ("R$ "), sufixo ("%"), casas, antes, txt, anel, contar (s),
//                  formato: "relogio" (valor/de em segundos → cronômetro 00:14:59, anda em ritmo constante) }
//     cards      { titulo, itens: [ { icone, titulo, txt, cor } ], layout: linhas|grade }
//     comparacao { titulo, a: { titulo, icone, itens, cor, marcador }, b: {...}, vs, vencedor: a|b }
//     passos     { titulo, itens: [ "txt" | { titulo, txt, icone } ] }           (linha do tempo)
//     grafico    { titulo, itens: [ { rotulo, valor, txt, cor } ], max, prefixo, sufixo, casas, destaque }
//     tabela     { titulo, colunas: [ ], linhas: [ [ ] ], destaque (nº da linha) }
//     imagem     { arquivo ("materiais/x.png"), titulo, txt, modo: cartao|cheia|tela, moldura: false, zoom, ampliar }
//                modo "tela" = print de tela como tutorial: janela com borda + camera [{ t, x, y, zoom, dur }] (a partir de t vai até o foco
//                e fica; x/y = fração do PRINT) + mouse [{ t, x, y, clique }] (chega no ponto em t; clique = anel + som) +
//                destaque [{ t, ate, x, y, w, h }] (retângulo verde) · largura/altura (0,86/0,8 da tela), y (centro 0,45), dx
//     video      { arquivo ("apoio.mp4" ou "materiais/x.mp4"), de (s do clipe em que começa, 0), velocidade (1),
//                  congelar (s do clipe: quadro parado), zoom (0), escurecer (0–1), logo ("materiais/logo.png"), tamanhoLogo (0.42),
//                  titulo, cor, tamanhoTitulo, tTitulo (s do vídeo final em que o título entra), y (0–1 da área: centro dos textos) }
//                speed ramp: rampa [[t da cena, vel], ...] | "entrada" | "saida" | "ambos" (curva suave) · acelerar [{ de, ate, vel }]
//                (segundos do CLIPE que passam rápido, com selo "▶▶ 6x"; seloRampa/somRampa: false tiram o selo/o whoosh)
//                vídeo do usuário em tela cheia (corta as bordas para preencher); sem t/dur dura o clipe. Os quadros saem em
//                trabalho\video-quadros\ e entram na página como imagem: transições, carimbo e HUD do estilo valem por cima.
//     alerta     { titulo, txt, icone, cor (padrão ouro) }
//     pergunta   { txt, opcoes: [ ], certa (nº), tCerta, icone }
//     final      { txt, sub, icone, logo }          (chamada dourada, confete, flash e boom)
//     cinetico   { txt, lado: centro|esquerda|direita, digitar, imagem, gigante, tamanho, inclinar }
//                tipografia em movimento: palavra por palavra no tempo da fala (alinha sozinho com o palavras.json);
//                *palavra* = gigante na cor de destaque · {palavra} = gigante branca · linha só com destaques = linha gigante
//     terminal   { barra (nome na janela), txt (digitado), prompt, resposta: [ ], modo: terminal|chat, notificacao: { titulo, txt }, velocidade, acima }
//     3d         { objeto, titulo, txt, imagem, movimento, material, cor, cor2, tamanho, zoom, velocidade, altura, base, ... }
//                ELEMENTO 3D (three.js r170, motor\tres.js) girando/flutuando no meio da cena:
//                objeto: cubo | esfera | globo | moeda (simbolo: "R$") | diamante | anel | no | piramide |
//                        celular (imagem = print na tela, ou tela: "texto") | cartao (imagem ou rotulo) |
//                        grafico (itens [{ rotulo, valor, cor }], prefixo, sufixo, casas, max, destaque) |
//                        "materiais/modelo.glb" (modelo 3D do usuário; aceita meshopt e toca as animações dele)
//                movimento: girar | flutuar | balancar | orbita (câmera rodando) · material: brilhante | metal | fosco | vidro | arame | neon
//                celular também aceita posts: [imagens] (saem da tela e flutuam) e mergulho: true (câmera entra na tela no fim)
//   MOTION DESIGN (11/11/2026; 3D de tela inteira no tres.js, 2D no cenas-motion.js):
//     texto3d    { txt, camera: voo|orbita|frente, profundidade, fonte }  palavras extrudadas no tempo da fala (como o cinetico)
//     aneis      { txt ("frase|frase|..."), raio }                         túnel de anéis com o texto em volta, câmera descendo
//     formas     { titulo, quantidade }                                    chuva de formas 3D quicando no chão quadriculado
//     particulas { txt | imagem (logo), explodir, quantidade }             pontos que formam o texto/logo
//     bolhas     { txt, quantidade, tamanho }                              bolhas iridescentes na frente de uma palavra gigante
//     recorte    { txt, tamanho }                                          letras de revista recortadas
//     campo      { txt, sub, forma: quadrados|pontos|pilulas, passo }      campo de formas coloridas em onda + frase
//     painel     { titulo, itens: [{ tipo: contador|linha|anel|barras|chave|frase, rotulo, de, valor, prefixo, sufixo, casas, valores, txt, cor, largo }] }
//     roleta     { itens, escolhida, antes, depois, titulo, tamanho }      palavras girando até a caixa de seleção
//     busca      { txt, barra, icone, imagem, resultado, velocidade }      barra de busca: cursor clica, digita, busca
//     mural      { imagens, destaque, rotulo, rotuloFeito, titulo }        mural de imagens rolando + "Salvar" com cursor
//   PRODUTO / VENDA (11/11/2026, cenas-motion.js):
//     caixa      { imagem, titulo, rotulo, corCaixa, corRotulo, sub, corte, raio }  unboxing: caixa cai, treme, abre e o produto sobe
//     anuncio    { imagem, titulo, preco, de, prefixo, casas, estrelas, nota, avaliacoes, loja, etiqueta, botao, botaoFeito, acima, corte, raio }
//                cartão de anúncio de marketplace: foto, estrelas acendendo, preço contando, cursor clica em "Comprar"
//     corte = [cima, direita, baixo, esquerda] em fração da foto (tira sobras/marcas) · raio = canto arredondado (fração da largura)
//   GANCHO (cenas-motion.js):
//     balao      { estouro, calor, rotulo }  balão vermelho + agulha gigante chegando + contador em % caindo com cliques;
//                mapa de calor a partir de "calor" (5 s), estouro em câmera lenta em "estouro" (dur − 2,2) e volta à cena original
//                em3d: true = balão/agulha/pedaços/contador em 3D (tres.js) · volta: false = não volta a outro balão depois do estouro
//                tempoEstouro (s, padrão 1,2) = duração da explosão
//   HISTORINHA (estilo "historia", cenas-motion.js):
//     historia   { cenario, titulo, selo, rotulo, falas: [ ], personagens: [ ], objetos: [ ] }  cena de história com bonequinho de palito
//                cenario: mar | fundo-mar | praia | por-do-sol | noite | campo | cidade | deserto | sala | escuro (sem = o da cena anterior)
//                titulo = amarelo grande no topo (abertura; selo = linha branca pequena em cima) · rotulo = branco no topo ("10 ANOS ATRÁS")
//                falas = frases curtas trocando embaixo (y 1420), *palavra* amarela — só SEM narração (com narração a legenda faz isso)
//                personagens: { pose: em-pe|andar|correr|socorro|comemorar|apontar|pensando|triste|nadar|sentado, x (0–1), ate (anda até),
//                  y (fração da tela, pé), olhar: direita|esquerda, expressao: normal|feliz|triste|susto, nome, cor, tamanho, t (entra em s), agua }
//                objetos: { tipo: barbatana|peixe|nuvem|arvore|casa|pedra|estrela|coracao|bolhas|interrogacao|exclamacao, x, ate, y, yAte,
//                  tamanho, cor, t (aparece com pop), tAte, circular (vai e volta: amplitude, velocidade, fase), frente, virar, sumir }
//     enquete    { titulo, opcoes: [2 ou 3], certa, tCerta, sub (chamada pequena embaixo), cenario, falas, personagens, objetos }
//                cartões numerados "1 / 2" com borda amarela; a última cena escurece no fim
//   VENDAS (estilo "vendas"; 3D no tres.js, textos no cenas-motion.js):
//     ilha       { objetos: ["loja", "boneco", { tipo, x, z, y, escala, rot, t, cor }], chuva (moedas caindo), camera: geral|aproximar|
//                orbita|cima|lado, foco (objeto: a câmera chega nele), zoom, desce, acima (linha fina branca), titulo (negrito amarelo,
//                canto de cima), rotulos: [{ txt, alvo (objeto), cor: azul|verde|vermelho|ouro, t, dx, linha }], falas: [ ] (caixa
//                embaixo, só sem narração), calendario { de, ate, mes, vermelhoNoFim }, abrir (s: o cofre abre), tela, placa, imagem
//                objetos: boneco loja cofre cartao calendario casa moedas caixas planta celular notebook grafico sacola
//   MARKETING (estilo "marketing", 06/12/2026; o mesmo "ilha" com mais coisas — valem em qualquer estilo):
//     objetos novos: ralo (tampado: true = fatias tampam o furo, tTampa) · cano { de, para (objetos), altura, valvula: false, moedas, vel }
//                estrada (carro: false, corCarro, comprimento) · mesa · monitor (tela) · boleto · etiqueta (cor) · banco · funil
//                grade { dias, destaques: [dias dourados], vermelhos: [ ] } (calendário de casinhas)
//     boneco     pose: acenar|parado|apontar|mostrar|pensar|cocar|ombros|comemorar|telefone · poses [{ t, pose }] ·
//                ate: [x, z] (anda até lá; tAnda, velocidade, rotFim)
//     camera     + perto | subir | descer | frente · angulo (graus) · fluxo [{ de, para, n, t, vel, altura }] (moedas voando entre objetos)
//     chuva: "papeis" (contas caindo) · ilhas [{ x, y, z, raio }] (ilhas extras) · semIlha: true · nome (linha negrita branca
//     acima do "acima") · confete: true (tConfete) · desfoque (px: nuvens 3D borradas) · nuvensFofas · nuvensFrente · escalaObjetos
//     o estilo marketing já liga zoom 1.22, desfoque 7, nuvensFofas e nuvensFrente (ESTILOS.marketing.ilha no visuais.mjs)
//     com narração (estilo marketing): a fala vai na caixa translúcida palavra por palavra (falaCaixa); "destaques": ["palavra"]
//     no edicao.json + as palavras do "titulo" das cenas saem na cor de destaque; "legenda": { "caixa": false } = legenda .ass normal
//     transições novas: voo (passa voando por nuvens borradas) · rebobinar (a cena anterior volta para trás 0,7 s com ◀◀ e fita VHS)
//   CONVERSA 3D (estilo "conversa3d"; 3D no tres.js, fala no cenas-motion.js):
//     conversa   { falas: ["a: frase", "b: frase", { quem, txt }] (sem narração; palavra por palavra com marcador da cor de quem fala),
//                plano: geral|a (close no personagem A)|b (close no B)|ombro (por trás, olhando o sol)|mesa (deck de cima)|agua|longe,
//                movimento: aproximar (padrão)|afastar|parado, hora: tarde|noite, quem: a|b (com narração: quem fala a cena), zoom, tamanhoFala }
//                personagens próprios: A = boneco azul de gorro com vara de pesca (cor acento2) · B = bichinho redondo amarelo (cor acento)
//   AVATAR 3D (estilo "avatar"; 3D no tres.js, palavra por palavra no cenas-motion.js):
//     avatar     { cenario: sala|quarto|patio|corredor, hora: dia|tarde|noite (quarto = noite), plano: geral|medio|close|detalhe|cima|baixo,
//                foco (índice do personagem que a câmera segue), angulo (graus em volta dele; 0 = de frente), movimento: aproximar (padrão)|
//                afastar|girar|lado|parado, zoom, falas: "frase" ou ["frase", ...] (sem narração: UMA palavra por vez no meio, *x* vermelho),
//                personagens: [{ visual: heroi|amiga|amigo|rival|professor|aluno (ou { cabelo: curto|longo|touca|bone|careca, corCabelo, pele,
//                  roupa, roupa2, gravata, calca, sapato, oculos, mascara }), cores (troca cores do visual), x, z, ate, zAte, de, por,
//                  olhar (graus; 0 = para a câmera, 180 = de costas), pose, poses [{ t, pose }], expressao, expressoes [{ t, expressao }],
//                  fala (boca mexendo; padrão = o do foco quando a cena tem fala) }],
//                poses: parado andar correr acenar apontar sentado digitar comemorar triste susto pensar celular cobrir rir
//                expressões: normal feliz rindo susto triste bravo malicioso chorando apaixonado
//                figurantes: true|N (alunos em volta), reacao: "!"|"?"|"coracao"|"zzz" ou [{ tipo, t, quem }], coracoes: true,
//                placa: "1 ANO DEPOIS" (ou { txt, t, y }), maiusculas, tamanhoFala, yFala (fração da altura, padrão 0.5), corDestaque
//                pontos fixos: sala = carteiras em x -2.3/0/2.3, z 0 e -2 (quem senta: z -0.55, olhar 0); quarto = mesa do computador
//                em x 0.8 (sentado na cadeira: x 0.8, z -1.15, olhar 180); patio = mesa laranja no meio (sentado atrás: z -0.95);
//                corredor = armários no fundo (andar em x)
//   FORMATOS EM ALTA (cenas-motion.js; estilos quiz, prefere, jornada — também servem em outros estilos):
//     adivinha   { numero ("PERGUNTA 1/5"), pergunta, imagem (ícone, emoji ou materiais/x.png), resposta (faixa amarela), opcoes: [até 3],
//                certa (índice da opção que fica verde), contagem (s, padrão 5), tContagem (padrão 1), cor: ciano|rosa|roxo|verde|laranja
//                (sem cor = troca a cada cena), tamanhoImagem, tamanhoPergunta }  duração automática = tContagem + contagem + 2,4 s
//     escolha    { a: { txt, imagem, pct }, b: { txt, imagem, pct }, tempo (s do relógio, padrão 4), tCartoes (padrão 0,9), ou (texto do selo) }
//                metades azul (a) e rosa (b) com raios; pct nas duas = porcentagem aparece no fim e a maior pulsa
//     percurso   { mapa: corpo|trilha|espiral|reto ou pontos: [[x,y]...] (0–1 na folha), paradas: ["BOCA", { txt, em (0–1 do caminho), sub }],
//                de (onde a bolinha começa), cor, titulo (antes da 1ª parada), desenho: false|"corpo", largura (tubo), tInicio }
//                ~2,4 s por parada; a bolinha anda (whoosh) e para (pop); o nome da etapa aparece no alto; sub = frase numa caixa embaixo
//   fundo (no edicao.json, estilo cinetico) = fundo de todas as cenas (escuro|laranja|vermelho|espaco|preto)
//   fundoEstilo (no edicao.json) troca só o fundo do estilo: "futuro" (túnel de grade neon, varredura, anéis) | app | planta | showreel
//   hud "futuro" | "tecnico" | "planta" | false (moldura por cima) · camera: true (zoom que empurra + soquinho de zoom em cada item)
//   EXPLICADOR (estilo explicador, cenas-motion.js; vale em qualquer estilo):
//     explica    { txt, apoio: janela|celular|fichas|contador|copias|imagem (sem = pelo campo que tiver), nota (letra mono embaixo),
//                capitulo (nº em "capitulos": ["ANTES", "NA HORA", ...] do edicao.json), alinha: esquerda|centro, tamanho (62), gigante (220), cor }
//                txt palavra por palavra no tempo da fala: normal = fina · *x* = negrito com sombra 3D · {x} = negrito maior (linha só
//                com {x} = GIGANTE) · ~x~ = itálico serifado coral
//                janela { barra (endereço), titulo, data, linhas, escura, alta, marcar (s; false = sem marca/cursor), cursor: false }
//                celular { rotulo, tela, imagem, altura, numero { de, valor, rotulo, prefixo, sufixo, casas } } · itens (fichas 01..04:
//                { titulo (rótulo mono), icone, txt }) · contador { de, valor, prefixo, sufixo, casas, rotulo } · copias { n, rotulo, mult, copia }
//                imagem (materiais/x.png) + rotuloImagem
//   cursor (em qualquer cena) [ { t (s desde o início da cena), x, y (fração da tela), clique: true } ] = seta de mouse andando e clicando
//               (o som "clique" vai em "sons" no edicao.json)
//   Textos: ~palavra~ = itálico serifado (fonte extra Serifa).
//   Em qualquer cena: carimbo { txt, cor, t, tipo: carimbo|etiqueta, x, y, rot } · fundo (cinema: escuro|laranja|vermelho|espaco;
//   pixel: claro|azul; tipografia3d: claro|escuro; showreel: preto|laranja|lima|roxo|creme|listras|meio-tom|pontos)
//   padrão e os de fundo próprio (menos cinema/pixel/caderno): estrelas|espiral|xadrez|branco (canal "dark"; branco troca a letra para preta)
//   · pose (apresentador) · fundo3d (ver abaixo; false = sem fundo 3D nesta cena)
//   fundo3d (no edicao.json = todas as cenas): "particulas" | "cubos" | "esferas" | "diamantes" | "moedas" | "aneis"
//               ou { tipo, quantidade, cor, opacidade (0.6), velocidade, material } — objetos 3D flutuando atrás do conteúdo
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { exigirFfmpeg, playwright, resolverPasta } from './dependencias.mjs';
import { aplicarMarca } from './marca.mjs';
import { resolverPaleta, CORES, ICONES, PALETA_PADRAO, PALETAS, ESTILOS, ESTILO_PADRAO, TRANSICOES, TRANSICOES_MISTURA, TRANSICAO_PADRAO, FONTES_EXTRAS, ehArquivoIcone, ehNomeIcone } from './visuais.mjs';
import { temPremium, PASTA_PREMIUM } from './premium.mjs';
import { lerCena, marcaDaCena, listarCenas } from './cenas.mjs';

const MOTOR = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(MOTOR, '..');
const FFMPEG = exigirFfmpeg();
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const tem = (n) => process.argv.includes('--' + n);
const PASTA = resolverPasta(arg('pasta', '.'));
// --config trabalho/x.json = outro edicao.json (o Editor de cenas desenha a prévia das mudanças sem gravar no edicao.json)
const ARQ_CFG = arg('config') ? path.resolve(PASTA, arg('config')) : path.join(PASTA, 'edicao.json');
const CFG = JSON.parse(fs.readFileSync(ARQ_CFG, 'utf8').replace(/^﻿/, ''));
const ESTIMAR = tem('estimar'); // só calcula quantos pedaços faltam desenhar e o tempo (linha "ESTIMATIVA {json}")
aplicarMarca(CFG); // cores, fontes e @ da marca (motor/marca.mjs) viram o padrão
const TRAB = path.join(PASTA, 'trabalho');
fs.mkdirSync(TRAB, { recursive: true });
const FPS = 30, PEDACO = 5 * FPS;
const PARALELO = +arg('paralelo', CFG.paralelo ?? 3);
const log = (...a) => console.log(new Date().toLocaleTimeString('pt-BR'), ...a);
const hash = (o) => crypto.createHash('md5').update(JSON.stringify(o)).digest('hex').slice(0, 12);
const lerJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const falhar = (msg) => { console.log('\n' + msg + '\n'); process.exit(1); };
function ffmpeg(args) { return spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] }).status === 0; }
function duracaoDe(arq) {
  const info = String(spawnSync(FFMPEG, ['-hide_banner', '-i', arq]).stderr);
  const md = info.match(/Duration: (\d+):(\d+):([\d.]+)/);
  return md ? +md[1] * 3600 + +md[2] * 60 + +md[3] : 0;
}
const CODECS = [['h264_nvenc', '-preset', 'p5', '-rc', 'vbr', '-cq', '16', '-b:v', '0'], ['h264_qsv', '-global_quality', '17'], ['h264_amf', '-quality', 'quality', '-rc', 'cqp', '-qp_i', '16', '-qp_p', '17'], ['libx264', '-preset', 'veryfast', '-crf', '16']];
function codificar(antes, depois, saida) {
  for (const [cod, ...op] of CODECS) if (ffmpeg([...antes, '-c:v', cod, ...op, '-pix_fmt', 'yuv420p', ...depois, saida])) return cod;
  throw new Error('não consegui codificar ' + saida);
}

// ------------------------------------------------------------------ formato e área útil
const ESTILO_ID = ESTILOS[CFG.estilo] ? CFG.estilo : ESTILO_PADRAO, ES = ESTILOS[ESTILO_ID];
// "livre" (escolhido na tela) = sem estilo fixo: usa a base do padrão e o que o edicao.json pedir em cada cena
if (CFG.estilo && CFG.estilo !== 'livre' && !ESTILOS[CFG.estilo]) console.log(`Aviso: estilo "${CFG.estilo}" não existe — usando ${ESTILO_PADRAO}. Opções: ${Object.keys(ESTILOS).join(', ')}.`);
// --orientacao vertical (cortes verticais de um vídeo animado horizontal): as mesmas cenas desenhadas de novo em 1080x1920.
// O mundo de blocos aproxima a câmera ("reenquadrar") para o personagem não ficar pequeno no quadro em pé.
const ORIENT_ORIG = CFG.orientacao === 'horizontal' ? 'horizontal' : 'vertical';
if (['vertical', 'horizontal'].includes(arg('orientacao'))) CFG.orientacao = arg('orientacao');
const REENQUADRAR = ORIENT_ORIG === 'horizontal' && CFG.orientacao !== 'horizontal';
const HORIZONTAL = CFG.orientacao === 'horizontal';
// modo foto (thumbnail): --foto SEGUNDOS [--com-textos] [--expr feliz|assustado|bravo|decidido|preocupado|cansado] [--olhar] [--aproximar 1.5]
const FOTO = arg('foto') !== undefined ? { textos: tem('com-textos'), expr: arg('expr') || null, olhar: tem('olhar'), zoom: Math.max(0.5, Math.min(4, +arg('aproximar') || 1)) } : null;
const W =HORIZONTAL ? 1920 : 1080, H = HORIZONTAL ? 1080 : 1920, S = HORIZONTAL ? 0.82 : 1;
const NARR = CFG.narracao || null, NARR_INI = NARR ? (CFG.narracaoInicio ?? 0.25) : 0;
if (NARR && !fs.existsSync(path.join(PASTA, NARR))) falhar(`Não achei a narração ${NARR} na pasta do vídeo.`);
// legenda: o estilo dá o padrão (cinético = sem legenda, o texto da cena já é a fala; pixel = legenda pixel embaixo)
const LEG_CFG = CFG.legenda === false || (CFG.legenda === undefined && ES.legenda === false) ? false
  : { ...(ES.legenda || {}), ...Object.fromEntries(Object.entries(CFG.legenda || {}).filter(([, v]) => v !== null)) };
// estilo com "falaCaixa" (marketing): com narração a fala vai na caixa translúcida da página, palavra por palavra no tempo
// do palavras.json, em vez da legenda .ass ("legenda": { "caixa": false } volta para a legenda normal do estilo)
const FALA_CAIXA = !!NARR && !!ES.falaCaixa && CFG.legenda !== false && CFG.legenda?.ativa !== false && CFG.legenda?.caixa !== false;
const LEG_ATIVA = !!NARR && LEG_CFG !== false && LEG_CFG.ativa !== false && !FALA_CAIXA;
const LEG_Y = LEG_CFG?.y ?? (HORIZONTAL ? 870 : 1440);
const SELO = CFG.selo || '';
// área onde as cenas são desenhadas: fora das safe zones, do selo e da legenda
const area = HORIZONTAL
  ? { x0: 150, x1: 1770, y0: SELO ? 175 : 100, y1: 975 }
  : { x0: 80, x1: 1000, y0: SELO ? 420 : 330, y1: 1540 };
if (ES.tituloFixo) area.y0 = HORIZONTAL ? 235 : 560;           // Pixel Pop / Notícia: título fixo no topo
if (ES.fundo === 'noticia') area.y1 = Math.min(area.y1, HORIZONTAL ? 985 : 1440); // letreiro embaixo
if (CFG.apresentador && !HORIZONTAL) area.y1 = Math.min(area.y1, 1400); // o personagem ocupa o canto de baixo
if (LEG_ATIVA) {
  if (LEG_Y > H / 2) area.y1 = Math.min(area.y1, LEG_Y - (HORIZONTAL ? 95 : 120));
  else area.y0 = Math.max(area.y0, LEG_Y + (HORIZONTAL ? 95 : 120));
}

// ------------------------------------------------------------------ cenas: conferir e calcular tempos
const APELIDOS = { cinetica: 'cinetico', kinetic: 'cinetico', tipografia: 'cinetico', chat: 'terminal', digitar: 'terminal', frase: 'texto', 'linha-do-tempo': 'passos', timeline: 'passos', barras: 'grafico', card: 'cards', abertura: 'titulo', chamada: 'final', quiz: 'pergunta', dica: 'alerta', atencao: 'alerta', foto: 'imagem', '3D': '3d', tres: '3d', objeto3d: '3d' };
const TIPOS = ['titulo', 'texto', 'lista', 'numero', 'cards', 'comparacao', 'passos', 'grafico', 'tabela', 'imagem', 'alerta', 'pergunta', 'final', 'cinetico', 'terminal', '3d',
  // motion design (11/11/2026): 3D de tela inteira (tres.js) e 2D (cenas-motion.js)
  'texto3d', 'aneis', 'formas', 'particulas', 'bolhas', 'roleta', 'recorte', 'campo', 'painel', 'busca', 'mural',
  // produto / venda (11/11/2026, cenas-motion.js)
  'caixa', 'anuncio',
  // gancho de atenção (cenas-motion.js)
  'balao',
  // estilo Historinha (cenas-motion.js): cenário chapado + bonequinho de palito, enquete "1 ou 2"
  'historia', 'enquete',
  // mundo de blocos (motor\blocos.js)
  'blocos',
  // estilo vendas (tres.js + cenas-motion.js): diorama 3D na ilha flutuante
  'ilha',
  // estilo conversa3d (tres.js + cenas-motion.js): dois personagens 3D conversando no píer do lago
  'conversa',
  // estilo avatar (tres.js + cenas-motion.js): história com bonecos de blocos 3D em cenários do dia a dia
  'avatar',
  // formatos em alta (cenas-motion.js): quiz com contagem, qual você prefere, bolinha no caminho
  'adivinha', 'escolha', 'percurso',
  // estilo explicador (cenas-motion.js): frase palavra por palavra com 3 pesos + objeto de apoio (janela, celular, fichas...)
  'explica',
  // vídeo do usuário em tela cheia (quadros extraídos pelo ffmpeg em trabalho\video-quadros\)
  'video'];
const TIPOS_3D_TELA = ['texto3d', 'aneis', 'formas', 'particulas', 'bolhas', 'ilha', 'conversa', 'avatar'];
// avatar (tres.js) — mesmas listas de lá
const CENARIOS_AV = ['sala', 'quarto', 'patio', 'corredor'], PLANOS_AV = ['geral', 'medio', 'close', 'detalhe', 'cima', 'baixo'];
const POSES_AV = ['parado', 'andar', 'correr', 'acenar', 'apontar', 'sentado', 'digitar', 'comemorar', 'triste', 'susto', 'pensar', 'celular', 'cobrir', 'rir'];
const EXPRESSOES_AV = ['normal', 'feliz', 'rindo', 'susto', 'triste', 'bravo', 'malicioso', 'chorando', 'apaixonado'];
const PLANOS_CONV = ['geral', 'a', 'b', 'ombro', 'mesa', 'agua', 'longe']; // mesma lista do tres.js
// falas da conversa: "a: frase" | "b: frase" | { quem, txt } | "frase" (alterna a partir de "quem")
function falasConversa(c) {
  let prox = c.quem === 'b' ? 'b' : 'a';
  return [].concat(c.falas || []).filter(Boolean).map((f) => {
    let quem, txt;
    if (typeof f === 'object') { quem = f.quem; txt = f.txt; } else { const m = String(f).match(/^\s*([ab])\s*:\s*(.*)$/i); quem = m?.[1]?.toLowerCase(); txt = m ? m[2] : String(f); }
    quem = quem === 'b' ? 'b' : quem === 'a' ? 'a' : prox; prox = quem === 'a' ? 'b' : 'a';
    return { quem, txt: String(txt || '') };
  }).filter((f) => f.txt);
}
const OBJETOS_ILHA = ['boneco', 'loja', 'cofre', 'cartao', 'calendario', 'casa', 'moedas', 'caixas', 'planta', 'celular', 'notebook', 'grafico', 'sacola',
  'ralo', 'cano', 'estrada', 'mesa', 'monitor', 'boleto', 'etiqueta', 'banco', 'funil', 'grade']; // mesma lista do tres.js
const POSES_ILHA = ['parado', 'acenar', 'apontar', 'mostrar', 'pensar', 'cocar', 'ombros', 'comemorar', 'telefone']; // mesma lista do tres.js (POSES_BONECO)
const CAMERAS_ILHA = ['geral', 'aproximar', 'orbita', 'cima', 'lado', 'perto', 'subir', 'descer', 'frente'];
Object.assign(APELIDOS, { dialogo: 'conversa', esquete: 'conversa', 'texto-3d': 'texto3d', tunel: 'aneis', chuva: 'formas', 'chuva3d': 'formas', logo: 'particulas', vidro: 'bolhas', 'caca-niquel': 'roleta', revista: 'recorte', pontos: 'campo', dashboard: 'painel', pesquisa: 'busca', galeria: 'mural', pinterest: 'mural', unboxing: 'caixa', anuncio_: 'anuncio', produto: 'anuncio', marketplace: 'anuncio', historinha: 'historia', palito: 'historia', boneco: 'historia', votacao: 'enquete', diorama: 'ilha', adivinhe: 'adivinha', contagem: 'adivinha', prefere: 'escolha', 'voce-prefere': 'escolha', 'qual-prefere': 'escolha', jornada: 'percurso', caminho: 'percurso', trajeto: 'percurso' });
// Historinha: cenários, poses e objetos que o cenas-motion.js sabe desenhar (mesmas listas de lá)
const CENARIOS_HIST = ['mar', 'fundo-mar', 'praia', 'por-do-sol', 'noite', 'campo', 'cidade', 'deserto', 'sala', 'escuro'];
const POSES_HIST = ['em-pe', 'andar', 'correr', 'socorro', 'comemorar', 'apontar', 'pensando', 'triste', 'nadar', 'sentado'];
const OBJETOS_HIST = ['barbatana', 'peixe', 'nuvem', 'arvore', 'casa', 'pedra', 'estrela', 'coracao', 'bolhas', 'interrogacao', 'exclamacao'];
// 3D (motor\tres.js) — mesmas listas de lá
const OBJETOS_3D = ['cubo', 'esfera', 'globo', 'moeda', 'diamante', 'anel', 'no', 'piramide', 'celular', 'cartao', 'grafico'];
const FUNDOS_3D = ['particulas', 'cubos', 'esferas', 'diamantes', 'moedas', 'aneis'];
const ehModelo3d = (n) => /\.(glb|gltf)$/i.test(String(n || ''));
const cenas = (CFG.cenas || []).map((c, i) => ({ ...c, tipo: APELIDOS[c.tipo] || c.tipo, indice: i }));
// CENAS DO USUÁRIO (pasta cenas\ da pasta principal, motor\cenas.mjs): tipos novos criados a pedido do usuário; só as usadas neste vídeo
const CENAS_USUARIO = {};
for (const c of cenas) if (!TIPOS.includes(c.tipo) && !CENAS_USUARIO[c.tipo]) { const u = lerCena(c.tipo); if (u) CENAS_USUARIO[c.tipo] = u; }
const USUARIO_3D = Object.values(CENAS_USUARIO).some((u) => u.usa3d);
// padrões da cena "ilha" no estilo (marketing: câmera mais perto, nuvens fofas desfocadas, nuvens na frente); a cena pode trocar
if (ES.ilha) for (const c of cenas) if (c.tipo === 'ilha') for (const [k, v] of Object.entries(ES.ilha)) if (c[k] === undefined) c[k] = v;
if (!cenas.length) falhar('O edicao.json não tem "cenas". Veja os tipos no topo do motor\\animado.mjs.');
const problemas = [], avisos = [];
const itensDe = (l) => (l || []).map((it) => typeof it === 'string' ? { txt: it } : it);
const palavras = (...txts) => txts.flat(3).filter((x) => x != null).map(String).join(' ').replace(/[|*{}~]/g, ' ').split(/\s+/).filter(Boolean).length;
function textos(c) {
  const it = itensDe(c.itens).flatMap((i) => [i.txt, i.titulo, i.sub, i.rotulo]);
  return [c.txt, c.titulo, c.sub, c.antes, c.selo, c.rotulo, c.falas, it, c.opcoes, c.colunas, c.linhas, itensDe(c.a?.itens).map((i) => i.txt), itensDe(c.b?.itens).map((i) => i.txt), c.a?.titulo, c.b?.titulo];
}
function nItens(c) {
  if (['lista', 'cards', 'passos', 'grafico', 'painel'].includes(c.tipo)) return (c.itens || []).length;
  if (c.tipo === 'explica') return (c.itens || []).slice(0, 4).length; // fichas
  if (c.tipo === 'tabela') return (c.linhas || []).length;
  if (c.tipo === 'pergunta' || c.tipo === 'enquete') return (c.opcoes || []).length;
  if (c.tipo === 'comparacao') return (c.a?.itens || []).length + (c.b?.itens || []).length;
  return 0;
}
// SPEED RAMP da cena "video" (multiplicam a "velocidade"):
//   rampa    curva de velocidade no tempo da CENA: [[t, vel], ...] (passa suave de um ponto ao outro) ou atalho
//            "entrada" (entra a 4x e assenta em 1x), "saida" (acelera para 4x no fim), "ambos"
//   acelerar [{ de, ate, vel }] trechos do CLIPE (segundos do arquivo) que passam rápido: sobe e desce suave e mostra o selo
//            "▶▶ 6x" no canto (seloRampa: false tira); bom para instalação, carregamento, espera numa gravação de tela
// percorrerRampa devolve, para cada quadro do vídeo final, o quadro do clipe (a página mistura os do meio = motion blur)
function curvaRampa(c, dur) {
  const r = c.rampa;
  if (Array.isArray(r)) return r.filter((p) => Array.isArray(p) && Number.isFinite(+p[0]) && +p[1] > 0).map(([t, v]) => [+t, +v]).sort((a, b) => a[0] - b[0]);
  if (r === 'entrada') return [[0, 4], [0.55, 1]];
  if (r === 'saida') return dur ? [[dur - 0.6, 1], [dur, 4]] : null;
  if (r === 'ambos') return dur ? [[0, 4], [0.55, 1], [Math.max(0.6, dur - 0.6), 1], [dur, 4]] : [[0, 4], [0.55, 1]];
  return null;
}
const suave = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
function temRampa(c) { return c.tipo === 'video' && c.congelar == null && (c.rampa || [].concat(c.acelerar || []).length > 0); }
function percorrerRampa(c, { dur = Infinity, srcMax = Infinity } = {}) {
  const kf = curvaRampa(c, Number.isFinite(dur) ? dur : null) || [];
  const segs = [].concat(c.acelerar || []).map((x) => ({ de: +x.de, ate: +x.ate, vel: +x.vel || 4 })).filter((x) => x.ate > x.de && x.vel > 0)
    .map((x) => ({ ...x, borda: Math.min((x.ate - x.de) / 3, 0.35 * (1 + x.vel) / 2) }));
  const base = Math.max(0.1, +c.velocidade || 1), de = +c.de || 0, sub = 4, passo = 1 / (FPS * sub);
  const velKf = (t) => {
    if (!kf.length) return 1;
    if (t <= kf[0][0]) return kf[0][1];
    for (let i = 1; i < kf.length; i++) if (t <= kf[i][0]) { const [t0, v0] = kf[i - 1], [t1, v1] = kf[i]; return v0 + (v1 - v0) * suave((t - t0) / Math.max(1e-3, t1 - t0)); }
    return kf.at(-1)[1];
  };
  const velSeg = (s) => { let m = 1; for (const x of segs) if (s > x.de && s < x.ate) m *= 1 + (x.vel - 1) * Math.min(suave((s - x.de) / x.borda), suave((x.ate - s) / x.borda)); return m; };
  const mapa = [0], selos = segs.map((x) => ({ vel: Math.round(x.vel * base * 10) / 10, de: null, ate: null }));
  let t = 0, s = de, i = 0;
  while (i < FPS * 3600) {
    for (let k = 0; k < sub; k++) {
      s += base * velKf(t) * velSeg(s) * passo; t += passo;
      segs.forEach((x, j) => { if (selos[j].de == null && s >= x.de + x.borda * 0.5) selos[j].de = t; if (selos[j].ate == null && s >= x.ate - x.borda * 0.5) selos[j].ate = t; });
    }
    i++; mapa.push(+((s - de) * FPS).toFixed(2));
    if (i / FPS >= dur || s >= srcMax) break;
  }
  return { mapa, dur: i / FPS, src: s - de, selos: selos.filter((x) => x.de != null).map((x) => [+x.de.toFixed(3), +(x.ate ?? t).toFixed(3), x.vel]) };
}
// duração automática: tempo de leitura (~3,4 palavras/s) + um respiro por item
function durAuto(c) {
  const p = palavras(textos(c)), n = nItens(c);
  if (temRampa(c)) return Math.max(1, percorrerRampa(c, { srcMax: duracaoDe(path.resolve(PASTA, c.arquivo)) }).dur);
  if (c.tipo === 'video') return c.congelar != null ? 3 : Math.max(1, (duracaoDe(path.resolve(PASTA, c.arquivo)) - (c.de || 0)) / (c.velocidade || 1));
  if (c.tipo === 'terminal') return Math.min(12, 1.6 + String(c.txt || '').length / (c.velocidade || 20) + [].concat(c.resposta || []).length * 0.4 + (c.notificacao ? 1.6 : 0.8)) * (CFG.ritmo ?? 1);
  if (c.tipo === 'cinetico') return Math.min(9, Math.max(1.6, 0.7 + palavras(c.txt) / 2.7)) * (CFG.ritmo ?? 1);
  if (c.tipo === 'explica') return Math.min(10, Math.max(2.6, 1.0 + palavras(c.txt) / 2.6 + (c.itens || []).length * 0.45 + (c.janela || c.contador || c.copias ? 1.0 : 0))) * (CFG.ritmo ?? 1);
  if (c.tipo === 'texto3d') return Math.min(9, Math.max(2.4, 1.2 + palavras(c.txt) / 2.6)) * (CFG.ritmo ?? 1);
  if (c.tipo === 'aneis') return Math.min(12, Math.max(3, 0.8 + String(c.txt || '').split('|').length * 1.3)) * (CFG.ritmo ?? 1);
  if (c.tipo === 'busca') return Math.min(10, 1.2 + String(c.txt || '').length / (c.velocidade || 14) + 2.2);
  if (c.tipo === 'ilha') return Math.min(12, Math.max(3.2, 1.0 + palavras(c.falas, c.titulo, c.acima) / 2.8)) * (CFG.ritmo ?? 1); // ritmo de fala
  if (c.tipo === 'conversa') return Math.min(12, Math.max(2.6, 0.9 + falasConversa(c).reduce((s, f) => s + palavras(f.txt) / 2.7 + 0.35, 0))) * (CFG.ritmo ?? 1); // ritmo de fala
  if (c.tipo === 'avatar') return Math.min(9, Math.max(1.5, 0.5 + palavras(c.falas, c.txt) / 3.1)) * (CFG.ritmo ?? 1); // um plano por frase (~3 palavras/s)
  if (c.tipo === 'historia') return Math.min(14, Math.max(3, 0.8 + palavras(c.falas, c.rotulo, c.titulo) / 2.6)) * (CFG.ritmo ?? 1); // ritmo de fala (~2,6 palavras/s)
  if (c.tipo === 'enquete') return Math.min(12, Math.max(4.5, 1.6 + palavras(c.titulo, c.opcoes, c.falas, c.sub) / 2.6)) * (CFG.ritmo ?? 1);
  // formatos em alta: o tempo vem das partes da cena (contagem/relógio não aceleram com o ritmo)
  if (c.tipo === 'adivinha') return (c.tContagem ?? 1.0) + (c.contagem ?? 5) + 2.4;
  if (c.tipo === 'escolha') return (c.tCartoes ?? 0.9) + 0.5 + (c.tempo ?? 4) + (c.a?.pct != null ? 2.2 : 1.4);
  if (c.tipo === 'percurso') return Math.max(4.5, (c.tInicio ?? 0.7) + 0.9 + [].concat(c.paradas || []).length * 2.4 * (CFG.ritmo ?? 1));
  if (c.tipo === 'roleta') return Math.max(3.2, 1.6 + (c.itens || []).length * 0.18) * (CFG.ritmo ?? 1);
  const min = { titulo: 2.6, final: 3.5, numero: 3.4, imagem: 3, alerta: 3.2, pergunta: 3.6, '3d': c.objeto === 'grafico' ? 3.2 + (c.itens || []).length * 0.25 : (c.posts?.length ? 4.2 : 3.2),
    formas: 4.2, particulas: 3.8, bolhas: 3.2, recorte: 2.6, campo: 3, painel: 4.2, mural: 4.2, caixa: 4.2, anuncio: 4.8, balao: 11, blocos: 6 }[c.tipo] ?? (CENAS_USUARIO[c.tipo]?.durMin || (CENAS_USUARIO[c.tipo] ? 3.5 : 2.8));
  return Math.min(11, Math.max(min, 1.2 + p / 3.4 + n * 0.3)) * (CFG.ritmo ?? 1);
}
// ícones/imagens usados
const imagens = new Set(), modelos3d = new Set();
function verIcone(nome, onde) {
  if (!nome) return;
  if (ehArquivoIcone(nome)) imagens.add(nome);
  else if (ehNomeIcone(nome) && !ICONES[nome]) avisos.push(`${onde}: ícone "${nome}" não existe (veja node motor\\visuais.mjs) — vai sair sem ícone.`);
}
cenas.forEach((c, i) => {
  const onde = `cena ${i + 1} (${c.tipo})`;
  if (!TIPOS.includes(c.tipo) && !CENAS_USUARIO[c.tipo]) { const us = listarCenas().map((u) => u.id); problemas.push(`${onde}: tipo desconhecido. Tipos: ${TIPOS.join(', ')}${us.length ? '; cenas do usuário (cenas\\): ' + us.join(', ') : ''}. Para algo que nenhuma cena faz, crie uma cena do usuário: node motor\\cenas.mjs --nova <id> --nome "Nome" [--3d].`); }
  if (CENAS_USUARIO[c.tipo]) for (const v of Object.values(c)) { // imagens/modelos da pasta do vídeo citados nos campos da cena do usuário
    for (const x of [].concat(v)) if (typeof x === 'string' && /\.(png|jpe?g|webp|gif)$/i.test(x) && fs.existsSync(path.resolve(PASTA, x))) imagens.add(x);
  }
  if (c.tipo === 'imagem') { if (!c.arquivo) problemas.push(`${onde}: falta "arquivo".`); else imagens.add(c.arquivo); }
  if (c.tipo === 'video') {
    const f = c.arquivo ? path.resolve(PASTA, c.arquivo) : null;
    if (!f) problemas.push(`${onde}: falta "arquivo" (o vídeo, a partir da pasta do vídeo).`);
    else if (!f.startsWith(PASTA + path.sep) || !fs.existsSync(f)) problemas.push(`${onde}: não achei o vídeo "${c.arquivo}" (caminho a partir da pasta do vídeo).`);
  }
  if (c.tipo === 'numero' && !Number.isFinite(+c.valor)) problemas.push(`${onde}: "valor" precisa ser número (use ponto: 27.5).`);
  if (['lista', 'cards', 'passos', 'grafico'].includes(c.tipo) && !(c.itens || []).length) problemas.push(`${onde}: falta "itens".`);
  if (c.tipo === 'tabela' && !(c.linhas || []).length) problemas.push(`${onde}: falta "linhas".`);
  if (c.tipo === 'comparacao' && (!c.a || !c.b)) problemas.push(`${onde}: precisa de "a" e "b".`);
  if (['titulo', 'texto', 'pergunta', 'cinetico', 'terminal'].includes(c.tipo) && !c.txt) problemas.push(`${onde}: falta "txt".`);
  verIcone(c.icone, onde); verIcone(c.logo, onde); if (c.logo) imagens.add(c.logo);
  itensDe(c.itens).forEach((it) => verIcone(it.icone, onde));
  verIcone(c.a?.icone, onde); verIcone(c.b?.icone, onde); verIcone(c.imagem, onde);
  if (c.tipo === '3d') {
    const ob = c.objeto ?? 'cubo';
    if (ehModelo3d(ob)) modelos3d.add(ob);
    else if (!OBJETOS_3D.includes(ob)) problemas.push(`${onde}: objeto 3D "${ob}" não existe. Opções: ${OBJETOS_3D.join(', ')} ou "materiais/modelo.glb".`);
    if (ob === 'grafico' && !(c.itens || []).length) problemas.push(`${onde}: o gráfico 3D precisa de "itens".`);
    if (c.imagem && !ehArquivoIcone(c.imagem)) problemas.push(`${onde}: "imagem" precisa ser .png/.jpg/.webp da pasta materiais.`);
  }
  if (['texto3d', 'aneis', 'recorte', 'busca'].includes(c.tipo) && !c.txt) problemas.push(`${onde}: falta "txt".`);
  if (c.tipo === 'particulas' && !c.txt && !c.imagem) problemas.push(`${onde}: precisa de "txt" (texto) ou "imagem" (logo).`);
  if (['roleta', 'painel'].includes(c.tipo) && !(c.itens || []).length) problemas.push(`${onde}: falta "itens".`);
  if (c.tipo === 'mural') { if (!(c.imagens || []).length) problemas.push(`${onde}: falta "imagens" (fotos/prints de materiais\\).`); for (const a of c.imagens || []) imagens.add(a); }
  if (c.tipo === '3d') for (const a of c.posts || []) imagens.add(a);
  if (c.tipo === 'explica' && ehArquivoIcone(c.celular?.imagem)) imagens.add(c.celular.imagem);
  if (['caixa', 'anuncio'].includes(c.tipo) && !ehArquivoIcone(c.imagem)) problemas.push(`${onde}: falta "imagem" (foto do produto em materiais\\, .png/.jpg).`);
  if (c.tipo === 'enquete' && ((c.opcoes || []).length < 2 || (c.opcoes || []).length > 3)) problemas.push(`${onde}: a enquete precisa de 2 ou 3 "opcoes".`);
  if (['historia', 'enquete'].includes(c.tipo)) {
    if (c.cenario && !CENARIOS_HIST.includes(c.cenario)) avisos.push(`${onde}: cenário "${c.cenario}" não existe (vai sair "mar"). Opções: ${CENARIOS_HIST.join(', ')}.`);
    for (const p of [].concat(c.personagens || c.personagem || [])) if (p.pose && !POSES_HIST.includes(p.pose)) avisos.push(`${onde}: pose "${p.pose}" não existe. Opções: ${POSES_HIST.join(', ')}.`);
    for (const o of [].concat(c.objetos || [])) if (!OBJETOS_HIST.includes(o.tipo)) avisos.push(`${onde}: objeto "${o.tipo}" não existe. Opções: ${OBJETOS_HIST.join(', ')}.`);
  }
  if (c.tipo === 'ilha') for (const o of [].concat(c.objetos || [])) { const tp = typeof o === 'string' ? o : o?.tipo; if (!OBJETOS_ILHA.includes(tp)) avisos.push(`${onde}: objeto da ilha "${tp}" não existe (fica de fora). Opções: ${OBJETOS_ILHA.join(', ')}.`); }
  if (c.tipo === 'ilha' && c.imagem) imagens.add(c.imagem);
  if (c.tipo === 'ilha') {
    if (c.camera && !CAMERAS_ILHA.includes(c.camera)) avisos.push(`${onde}: câmera "${c.camera}" não existe (vai sair "geral"). Opções: ${CAMERAS_ILHA.join(', ')}.`);
    for (const o of [].concat(c.objetos || [])) for (const ps of [o?.pose, ...[].concat(o?.poses || []).map((q) => q?.pose)]) if (ps && !POSES_ILHA.includes(ps)) avisos.push(`${onde}: pose "${ps}" do boneco não existe. Opções: ${POSES_ILHA.join(', ')}.`);
    const nomes = [].concat(c.objetos || []).map((o) => typeof o === 'string' ? o : o?.tipo);
    for (const f of [...[].concat(c.fluxo || []), ...[].concat(c.objetos || []).filter((o) => o?.tipo === 'cano')]) for (const ref of [f?.de, f?.para]) if (typeof ref === 'string' && !nomes.includes(ref)) avisos.push(`${onde}: "${ref}" (de/para do cano/fluxo) não está nos objetos da cena.`);
  }
  if (c.tipo === 'conversa' && c.plano && !PLANOS_CONV.includes(c.plano)) avisos.push(`${onde}: plano "${c.plano}" não existe (vai sair "geral"). Opções: ${PLANOS_CONV.join(', ')}.`);
  if (c.tipo === 'avatar') {
    if (c.cenario && !CENARIOS_AV.includes(c.cenario)) avisos.push(`${onde}: cenário "${c.cenario}" não existe (vai sair "sala"). Opções: ${CENARIOS_AV.join(', ')}.`);
    if (c.plano && !PLANOS_AV.includes(c.plano)) avisos.push(`${onde}: plano "${c.plano}" não existe (vai sair "medio"). Opções: ${PLANOS_AV.join(', ')}.`);
    for (const p of [].concat(c.personagens || [])) {
      for (const ps of [p?.pose, ...[].concat(p?.poses || []).map((q) => q.pose)]) if (ps && !POSES_AV.includes(ps)) avisos.push(`${onde}: pose "${ps}" não existe. Opções: ${POSES_AV.join(', ')}.`);
      for (const ex of [p?.expressao, ...[].concat(p?.expressoes || []).map((q) => q.expressao)]) if (ex && !EXPRESSOES_AV.includes(ex)) avisos.push(`${onde}: expressão "${ex}" não existe. Opções: ${EXPRESSOES_AV.join(', ')}.`);
    }
  }
  if (c.tipo === 'adivinha') { if (!c.imagem && !c.pergunta) problemas.push(`${onde}: o quiz precisa de "imagem" ou "pergunta".`); if (!c.resposta && c.certa == null) avisos.push(`${onde}: sem "resposta" (nem "certa"): a contagem termina sem revelar nada.`); verIcone(c.imagem, onde); }
  if (c.tipo === 'escolha') { if (!c.a?.txt || !c.b?.txt) problemas.push(`${onde}: precisa de "a": { txt, imagem } e "b": { txt, imagem }.`); verIcone(c.a?.imagem, onde); verIcone(c.b?.imagem, onde); }
  if (c.tipo === 'percurso') { if (!(c.paradas || []).length) problemas.push(`${onde}: falta "paradas" (nomes das etapas).`); if (c.mapa && !['corpo', 'trilha', 'espiral', 'reto'].includes(c.mapa) && !c.pontos) avisos.push(`${onde}: mapa "${c.mapa}" não existe (vai sair "trilha"). Opções: corpo, trilha, espiral, reto (ou "pontos").`); }
  if (c.tipo === 'anuncio' && !Number.isFinite(+c.preco)) problemas.push(`${onde}: "preco" precisa ser número (ex.: 9000).`);
  for (const f3 of [c.fundo3d]) if (f3 && !FUNDOS_3D.includes(typeof f3 === 'string' ? f3 : f3.tipo)) problemas.push(`${onde}: fundo3d "${typeof f3 === 'string' ? f3 : f3.tipo}" não existe. Opções: ${FUNDOS_3D.join(', ')}.`);
});
if (CFG.fundo3d && !FUNDOS_3D.includes(typeof CFG.fundo3d === 'string' ? CFG.fundo3d : CFG.fundo3d.tipo)) problemas.push(`fundo3d do edicao.json não existe. Opções: ${FUNDOS_3D.join(', ')}.`);
for (const arq of modelos3d) {
  const f = path.resolve(PASTA, arq);
  if (!f.startsWith(PASTA + path.sep) || !fs.existsSync(f)) problemas.push(`Não achei o modelo 3D "${arq}" (caminho a partir da pasta do vídeo, ex.: "materiais/modelo.glb").`);
}
// Kit Premium: cenas de motion design (cenas-motion.js), elementos 3D (tres.js) e transições/fundos dos estilos (animado-premium.js)
const KIT_JS = (n) => { for (const d of [MOTOR, path.join(PASTA_PREMIUM, 'motor')]) { const f = path.join(d, n); if ((d === MOTOR || temPremium()) && fs.existsSync(f)) return f; } return null; };
const ARQ_MOTION = KIT_JS('cenas-motion.js'), ARQ_TRES = KIT_JS('tres.js'), ARQ_KIT_JS = KIT_JS('animado-premium.js');
// cenas que a própria página desenha (o resto vem do kit)
const TIPOS_BASE = ['titulo', 'texto', 'lista', 'numero', 'cards', 'comparacao', 'passos', 'grafico', 'tabela', 'imagem', 'alerta', 'pergunta', 'final', 'cinetico', 'terminal', 'video', 'blocos'];
cenas.forEach((c, i) => {
  if (!TIPOS.includes(c.tipo) || TIPOS_BASE.includes(c.tipo)) return;
  const precisa3d = c.tipo === '3d' || TIPOS_3D_TELA.includes(c.tipo);
  if (precisa3d ? !ARQ_TRES || !ARQ_MOTION : !ARQ_MOTION) problemas.push(`cena ${i + 1} (${c.tipo}): esse tipo de cena faz parte do Kit Premium (pasta premium\\). Sem o kit, use: ${TIPOS_BASE.filter((x) => x !== 'blocos').join(', ')}.`);
});
const TEM_3D = cenas.some((c) => c.tipo === '3d' || TIPOS_3D_TELA.includes(c.tipo) || c.fundo3d || (c.tipo === 'balao' && c.em3d)) || !!CFG.fundo3d;
const PASTA_THREE = path.join(RAIZ, 'node_modules', 'three');
const TEM_BLOCOS = cenas.some((c) => c.tipo === 'blocos');
const BLOCOS_3D = cenas.some((c) => c.tipo === 'blocos' && (c.modo || CFG.blocos?.modo || '3d') !== '2d');
if (TEM_BLOCOS && !fs.existsSync(path.join(MOTOR, 'blocos.js'))) problemas.push('Cena "blocos": esse tipo de cena não faz parte desta versão do VolktraEditor.');
if (BLOCOS_3D && !fs.existsSync(path.join(PASTA_THREE, 'build', 'three.module.js'))) problemas.push('Falta a biblioteca three.js (3D). Rode o "Instalar VolktraEditor.bat".');
if (TEM_3D && !ARQ_TRES) problemas.push('Os elementos 3D ("3d", "fundo3d") fazem parte do Kit Premium (pasta premium\\).');
else if (TEM_3D && !fs.existsSync(path.join(PASTA_THREE, 'build', 'three.module.js'))) problemas.push('Falta a biblioteca three.js (3D). Rode o "Instalar VolktraEditor.bat".');
if (USUARIO_3D && !TEM_3D && !fs.existsSync(path.join(PASTA_THREE, 'build', 'three.module.js'))) problemas.push('Falta a biblioteca three.js (3D) para as cenas 3D do usuário. Rode o "Instalar VolktraEditor.bat".');
// apresentador (personagem do usuário): imagens das poses
const AP = CFG.apresentador || null;
if (AP) for (const arq of Object.values(AP.poses || {})) imagens.add(arq);
if (AP?.padrao && !(AP.poses || {})[AP.padrao]) problemas.push(`apresentador: a pose padrão "${AP.padrao}" não está em "poses".`);
cenas.forEach((c, i) => { if (AP && c.pose && !(AP.poses || {})[c.pose]) problemas.push(`cena ${i + 1}: pose "${c.pose}" não existe no apresentador.`); });
for (const arq of imagens) {
  const f = path.resolve(PASTA, arq);
  if (!f.startsWith(PASTA + path.sep) || !fs.existsSync(f)) problemas.push(`Não achei a imagem "${arq}" (caminho a partir da pasta do vídeo, ex.: "materiais/card.png").`);
}
if (problemas.length) falhar('Arrume o edicao.json:\n- ' + problemas.join('\n- '));

// tempos: ini / fim de cada cena
let cursor = 0;
cenas.forEach((c, i) => {
  c.ini = c.t ?? cursor;
  const prox = cenas.slice(i + 1).find((x) => x.t != null);
  const proxImediata = cenas[i + 1]?.t;
  c.dur = c.dur ?? (proxImediata != null ? proxImediata - c.ini : durAuto(c));
  if (prox && proxImediata == null && c.ini + c.dur > prox.t) { /* as próximas sem t se espremem até a que tem t */ }
  if (c.dur < 0.6) problemas.push(`cena ${i + 1}: começa em ${c.ini.toFixed(2)} s e a próxima em ${(c.ini + c.dur).toFixed(2)} s — os tempos estão fora de ordem ou curtos demais.`);
  c.fim = c.ini + c.dur;
  cursor = c.fim;
});
if (problemas.length) falhar('Arrume os tempos no edicao.json:\n- ' + problemas.join('\n- '));
let DUR = cenas.at(-1).fim;
if (NARR) DUR = Math.max(DUR, NARR_INI + duracaoDe(path.join(PASTA, NARR)) + 0.8);
if (CFG.duracao) DUR = CFG.duracao;
const ultima = cenas.at(-1);
ultima.fim = Math.max(ultima.fim, DUR); ultima.dur = ultima.fim - ultima.ini; ultima.ultima = true;
DUR = Math.max(DUR, ultima.fim);

// quando cada item entra (its): ts / t do item / automático espalhado pela cena
cenas.forEach((c) => {
  const n = nItens(c);
  const primeiro = c.titulo ? 0.55 : 0.3;
  const gap = c.intervalo ?? Math.min(1.1, Math.max(0.25, (c.dur - primeiro - 1.0) / Math.max(1, n)));
  let lista = [];
  if (c.tipo === 'comparacao') { // a0, b0, a1, b1...
    const na = (c.a.itens || []).length, nb = (c.b.itens || []).length;
    c.ordem = []; for (let k = 0; k < Math.max(na, nb); k++) { if (k < na) c.ordem.push([0, k]); if (k < nb) c.ordem.push([1, k]); }
    lista = c.ordem.map(([j, k]) => (j ? c.b : c.a).itens[k]);
  } else if (['lista', 'cards', 'passos', 'grafico'].includes(c.tipo)) lista = c.itens || [];
  c.its = Array.from({ length: n }, (_, k) => +(c.ts?.[k] ?? (typeof lista[k] === 'object' && lista[k]?.t != null ? lista[k].t : c.ini + primeiro + 0.25 + k * gap)).toFixed(3));
});

// conversa: tempo de cada fala (proporcional às palavras). Com narração, a legenda mostra a fala e "quem" diz quem fala.
cenas.filter((c) => c.tipo === 'conversa').forEach((c) => {
  const fs = NARR ? [] : falasConversa(c), ini = c.ini + 0.3, fim = c.fim - 0.2;
  const pesos = fs.map((f) => palavras(f.txt) + 1.5), total = pesos.reduce((s, p) => s + p, 0) || 1;
  let t = ini;
  c.falasT = fs.map((f, k) => { const d = (fim - ini) * pesos[k] / total, o = { ...f, t0: +t.toFixed(3), t1: +(t + d - 0.08).toFixed(3) }; t += d; return o; });
});

// avatar: UMA palavra por vez (só sem narração; com narração a legenda do estilo faz isso, porVez 1).
// Tempo de cada palavra proporcional ao tamanho + respiro na pontuação; *palavra* (ou *duas palavras*) = destaque vermelho.
cenas.filter((c) => c.tipo === 'avatar').forEach((c) => {
  c._fala = !!(NARR || c.falas || c.txt);
  if (NARR) { c.palT = []; return; }
  const ws = []; let dentro = false;
  for (const bruto of [].concat(c.falas || c.txt || []).join(' ').replace(/\|/g, ' ').split(/\s+/).filter(Boolean)) {
    const abre = bruto.startsWith('*'), fecha = bruto.replace(/[.,!?;:…]+$/, '').endsWith('*');
    const w = bruto.replace(/\*/g, '').replace(/[.,;:…]+$/, ''); if (!w) continue;
    ws.push({ w, d: dentro || abre, pausa: /[.,!?;:…]$/.test(bruto) });
    if (abre && !fecha) dentro = true; else if (fecha) dentro = false;
  }
  const ini = c.ini + 0.12, fim = c.fim - 0.08, pesos = ws.map((x) => 2 + Math.min(10, x.w.length) * 0.35 + (x.pausa ? 1.6 : 0)), tot = pesos.reduce((a, b) => a + b, 0) || 1;
  let t = ini; c.palT = ws.map((x, k) => { const d = (fim - ini) * pesos[k] / tot, o = { w: x.w, d: x.d, t0: +t.toFixed(3), t1: +(t + d).toFixed(3) }; t += d; return o; });
});

// transição de cada troca: a da cena > a do edicao.json > a do estilo. "misturar" = uma diferente a cada troca.
const TR_GLOBAL = CFG.transicao || ES.transicao || TRANSICAO_PADRAO;
if (!TRANSICOES[TR_GLOBAL]) console.log(`Aviso: transição "${TR_GLOBAL}" não existe. Opções: ${Object.keys(TRANSICOES).join(', ')}.`);
let mistura = 0;
cenas.forEach((c, i) => {
  let tr = c.transicao || TR_GLOBAL;
  if (tr === 'misturar') { const lista = [ES.transicao, ...TRANSICOES_MISTURA.filter((x) => x !== ES.transicao)].filter(Boolean); tr = lista[mistura++ % lista.length]; }
  if (!TRANSICOES[tr] || tr === 'misturar') tr = TRANSICAO_PADRAO;
  c.transicao = tr;
  if (i > 0) cenas[i - 1].saida = tr;
});
// fundo de cada cena: Pixel Pop alterna lavanda/azul; Cinético alterna escuro/laranja (a cena pode escolher com "fundo")
// Tipografia 3D alterna claro/escuro (fundo: claro|escuro); Showreel troca a cor chapada a cada cena (as 3D ficam no preto)
const SEQ_SHOWREEL = ['preto', 'laranja', 'preto', 'lima', 'roxo', 'preto', 'creme', 'listras', 'preto', 'meio-tom'];
cenas.forEach((c, i) => {
  if (ES.fundo === 'pixel' || ES.alternar) c.alt = ['azul', 'escuro'].includes(c.fundo) ? true : c.fundo === 'claro' ? false : i % 2 === 1;
  if (ES.fundo === 'explicador') c.alt = c.fundo === 'claro' ? true : c.fundo === 'escuro' ? false : i % 4 === 2; // Explicador: papel claro a cada 4 cenas
  if (ES.fundo === 'cinema' && !c.fundo) c.fundo = CFG.fundo || (i % 3 === 1 ? 'laranja' : 'escuro'); // "fundo" no edicao.json = todas as cenas
  if (ES.fundo === 'historia' && !c.cenario) c.cenario = c.fundo || CFG.cenario || cenas[i - 1]?.cenario || 'mar'; // Historinha: repete o cenário da cena anterior
  if (ES.fundo === 'showreel' && !c.fundo) c.fundo = TIPOS_3D_TELA.includes(c.tipo) || c.tipo === 'final' || c.tipo === '3d' ? 'preto' : SEQ_SHOWREEL[i % SEQ_SHOWREEL.length];
});

// TIPOGRAFIA CINÉTICA: tempo de cada palavra. Com narração, alinha o texto da cena com as palavras reconhecidas.
const semAcento = (w) => String(w).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
function palavrasNarradas() {
  if (!NARR) return [];
  const arq = path.join(PASTA, 'palavras.json');
  if (!fs.existsSync(arq)) {
    log('Reconhecendo a fala da narração (Whisper) para sincronizar as cenas...');
    const r = spawnSync(process.execPath, [path.join(MOTOR, 'transcrever.mjs'), '--pasta', PASTA], { stdio: 'inherit' });
    if (r.status !== 0) falhar('Falhou o reconhecimento da fala.');
  }
  const { palavras: brutas } = JSON.parse(fs.readFileSync(arq, 'utf8'));
  const cor = CFG.correcoes || {};
  return brutas.map((p, i) => { let c = cor[i]; if (c === undefined) c = {}; if (typeof c === 'string') c = { w: c }; return { w: c.w ?? p.w, t0: (c.t0 ?? p.t0) + NARR_INI, t1: (c.t1 ?? p.t1 ?? (c.t0 ?? p.t0) + 0.3) + NARR_INI }; }).filter((p) => p.w);
}
// FALA NA CAIXA (estilo marketing com narração): grupos de até 6 palavras / ~28 letras, quebrando na pontuação ou numa pausa.
// Palavras do "titulo" das cenas ilha (e "destaques" do edicao.json) saem na cor de destaque, como no anúncio de referência.
const FALA_GRUPOS = [];
if (FALA_CAIXA) {
  const ps = palavrasNarradas();
  const chaves = new Set([...cenas.filter((c) => c.titulo).flatMap((c) => String(c.titulo).replace(/[|*{}~]/g, ' ').split(/\s+/)), ...[].concat(CFG.destaques || []).flatMap((d) => String(d).split(/\s+/))].map(semAcento).filter((w) => w.length > 2));
  let grupo = [];
  const fecha = (prox) => {
    if (!grupo.length) return;
    const ult = grupo.at(-1);
    FALA_GRUPOS.push({ t0: +grupo[0].t0.toFixed(3), t1: +Math.min(prox ?? Infinity, ult.t1 + 1.2).toFixed(3), txt: grupo.map((p) => chaves.has(semAcento(p.w)) ? `*${p.w}*` : p.w).join(' '), ts: grupo.map((p) => +p.t0.toFixed(3)) });
    grupo = [];
  };
  ps.forEach((p, k) => {
    const w = String(p.w).replace(/[|*{}~]/g, '').trim(); if (!w) return;
    grupo.push({ ...p, w });
    const prox = ps[k + 1], letras = grupo.map((x) => x.w).join(' ').length;
    if (!prox || /[.!?:;,…]$/.test(w) || grupo.length >= 6 || letras >= 28 || prox.t0 - p.t1 > 0.6) fecha(prox?.t0);
  });
}
const COM_TOKENS = ['cinetico', 'texto3d', 'explica']; // palavra por palavra no tempo da fala
const NARRADAS = cenas.some((c) => COM_TOKENS.includes(c.tipo)) ? palavrasNarradas() : [];
cenas.filter((c) => COM_TOKENS.includes(c.tipo)).forEach((c) => {
  const toks = [];
  String(c.txt).split('|').forEach((linha, l) => {
    let e = 0, buf = '';
    const push = () => { for (const w of buf.split(/\s+/)) if (w) toks.push({ w, e, l }); buf = ''; };
    for (const ch of linha) { if (ch === '*') { push(); e = e === 1 ? 0 : 1; } else if (ch === '~') { push(); e = e === 3 ? 0 : 3; } else if (ch === '{') { push(); e = 2; } else if (ch === '}') { push(); e = 0; } else buf += ch; }
    push();
  });
  let tempos = toks.map((_, k) => c.ts?.[k]);
  if (NARRADAS.length && !c.ts) { // alinha em ordem, procurando cada palavra até 5 à frente
    const janela = NARRADAS.filter((p) => p.t0 >= c.ini - 0.4 && p.t0 < c.fim);
    let j = 0;
    toks.forEach((tk, k) => {
      for (let o = 0; o < 5 && j + o < janela.length; o++) if (semAcento(janela[j + o].w) === semAcento(tk.w)) { tempos[k] = janela[j + o].t0; j += o + 1; return; }
    });
  }
  // o que não achou: espalha entre os vizinhos (ou no ritmo de leitura)
  const passo = Math.min(0.42, Math.max(0.16, (c.dur * 0.78) / Math.max(1, toks.length)));
  tempos = tempos.map((x, k) => x ?? null);
  for (let k = 0; k < toks.length; k++) {
    if (tempos[k] != null) continue;
    const ant = k ? tempos[k - 1] : c.ini + 0.12 - passo;
    let prox = null, d = 1; for (let q = k + 1; q < toks.length; q++, d++) if (tempos[q] != null) { prox = tempos[q]; break; }
    tempos[k] = prox != null ? ant + (prox - ant) / (d + 1) : ant + passo;
  }
  c.toks = toks.map((tk, k) => ({ ...tk, k, t: +Math.max(c.ini, Math.min(c.fim - 0.25, tempos[k])).toFixed(3) }));
});

const fmtT = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
if (tem('tempos')) {
  cenas.forEach((c, i) => console.log(`${String(i + 1).padStart(2)}. ${fmtT(c.ini)} → ${fmtT(c.fim)} (${c.dur.toFixed(1)} s) ${c.tipo.padEnd(10)} ${String(c.txt || c.titulo || c.arquivo || '').replace(/[|*{}]/g, ' ').slice(0, 60)}`));
  console.log(`Total: ${DUR.toFixed(1)} s`);
  process.exit(0);
}
for (const a of avisos) console.log('Aviso:', a);

// ------------------------------------------------------------------ sons automáticos
const sons = [...(CFG.sons || [])];
if (CFG.efeitosSonoros !== false) {
  cenas.forEach((c, i) => {
    // som da troca de cena combina com a transição (e com o estilo: caderno vira página)
    const somTr = (ESTILO_ID === 'conversa3d' || ESTILO_ID === 'avatar') && c.transicao === 'corte' ? null // Conversa 3D: corte de plano sem som (é um "filme")
      : ESTILO_ID === 'caderno' && c.transicao !== 'corte' ? 'pagina'
      : { corte: 'pop', chicote: 'whoosh-curto', flash: 'whoosh-curto', glitch: 'glitch', pixels: 'glitch', cubo: 'whoosh-curto', escurecer: 'whoosh-longo', desfoque: 'whoosh-longo', nuvem: 'whoosh-longo', voo: 'whoosh', rebobinar: 'arranhao', tinta: 'splash', papel: 'pagina', luz: 'whoosh-longo', fatias: 'whoosh-curto', virar: 'whoosh-curto', diagonal: 'whoosh', tremor: 'impacto' }[c.transicao] || 'whoosh';
    const som = c.som === false ? null : c.som || (i === 0 ? (c.tipo === 'titulo' ? (ESTILO_ID === 'noticia' ? 'suspense' : 'impacto') : null) : c.tipo === 'final' ? 'boom' : somTr);
    // rebobinar: o arranhão toca quando a fita começa a voltar (0,7 s antes da troca — REBOBINAR na animado.html)
    if (som) sons.push({ t: i === 0 ? c.ini + 0.12 : som === 'arranhao' && c.transicao === 'rebobinar' ? c.ini - 0.7 : c.ini, som });
    if (c.tipo === 'final' && c.som === undefined && i > 0) sons.push({ t: c.ini - 0.05, som: 'whoosh' });
    for (const ti of c.its) sons.push({ t: ti, som: 'pop' });
    if (c.tipo === 'numero') sons.push({ t: c.ini + 0.25 + (c.contar ?? 1.2), som: 'ding' });
    if (c.tipo === 'alerta') sons.push({ t: c.ini + 0.05, som: c.cor === 'vermelho' ? 'erro' : 'impacto' });
    // "sobe" (subida) levando até a resposta, se der tempo; o som subida TERMINA no tempo dado
    const comSubida = (tr) => { if (tr - c.ini >= 1.8) sons.push({ t: tr, som: 'subida' }); sons.push({ t: tr, som: 'ding' }); };
    if (c.tipo === 'pergunta' && c.certa != null) comSubida(c.tCerta ?? c.fim - Math.min(1.3, c.dur * 0.3));
    if (c.tipo === 'comparacao' && c.vencedor) sons.push({ t: c.tVencedor ?? Math.max(c.ini, ...c.its) + 0.6, som: 'ding' });
    // motion design: sons nos mesmos tempos das animações (cenas-motion.js / tres.js)
    if (c.tipo === 'aneis') String(c.txt || '').split('|').filter((s) => s.trim()).forEach((_, k, l) => { if (k) sons.push({ t: c.ini + 0.25 + k * Math.max(0.5, (c.dur - 0.6) / l.length), som: 'whoosh' }); });
    if (c.tipo === 'formas') { const n = c.quantidade ?? 34, passo = Math.min(0.08, (c.dur * 0.45) / n); for (let k = 0; k < Math.min(n, 14); k++) sons.push({ t: c.ini + 0.15 + k * passo + Math.sqrt(2 * (7 + (k % 5) * 0.9) / 18), som: 'pop' }); }
    if (c.tipo === 'particulas') { sons.push({ t: c.ini + 0.6, som: 'whoosh' }); sons.push({ t: c.ini + 1.75, som: 'ding' }); if (c.explodir) sons.push({ t: c.fim - 0.75, som: 'boom' }); }
    if (c.tipo === 'roleta') { const n = (c.itens || []).length, alvo = c.escolhida ?? n - 1, d = Math.max(0.8, c.dur * 0.55); for (let k = 1; k <= alvo; k++) sons.push({ t: c.ini + 0.25 + d * (k / Math.max(1, alvo)) * 0.95, som: 'tecla' }); sons.push({ t: c.ini + 0.25 + d, som: 'ding' }); }
    if (c.tipo === 'recorte') { const n = String(c.txt || '').replace(/[|\s]/g, '').length, p = Math.min(0.08, (c.dur * 0.5) / Math.max(1, n)); for (let k = 0; k < Math.min(n, 12); k += 2) sons.push({ t: c.ini + 0.1 + k * p, som: 'pop' }); }
    if (c.tipo === 'painel') { for (const [k, it] of (c.itens || []).entries()) { if (it?.tipo === 'chave') sons.push({ t: c.its[k] + 0.7, som: 'clique' }); } sons.push({ t: Math.max(...c.its, c.ini) + 1.35, som: 'ding' }); }
    if (c.tipo === 'busca') { const v = c.velocidade || 14, n = String(c.txt || '').length, fim = c.ini + 1.2 + n / v; sons.push({ t: c.ini + 0.9, som: 'clique' }); for (let k = 0; k < n; k += 2) sons.push({ t: c.ini + 1.2 + k / v, som: 'tecla' }); sons.push({ t: fim + 0.75, som: 'clique' }); if (c.resultado) sons.push({ t: fim + 1.15, som: 'ding' }); }
    if (c.tipo === 'mural') { const ts = Math.min(c.dur * 0.4, 1.6); sons.push({ t: c.ini + ts, som: 'whoosh' }); sons.push({ t: c.ini + ts + 0.9, som: 'clique' }); }
    // caixa / anúncio: mesmos tempos do cenas-motion.js
    if (c.tipo === 'caixa') { sons.push({ t: c.ini + 0.42, som: 'pop' }); sons.push({ t: c.ini + 0.65, som: 'clique' }); sons.push({ t: c.ini + 0.85, som: 'clique' }); sons.push({ t: c.ini + 1.15, som: 'whoosh' }); sons.push({ t: c.ini + 2.2, som: 'brilho' }); }
    if (c.tipo === 'anuncio') { const n = Math.min(5, c.estrelas ?? 5); sons.push({ t: c.ini + 0.35, som: 'pop' }); for (let k = 0; k < n; k++) sons.push({ t: c.ini + 1.0 + k * 0.15, som: 'pop' }); sons.push({ t: c.ini + 2.4, som: 'ding' }); if (c.ini + 3.4 < c.fim - 0.2) { sons.push({ t: c.ini + 3.4, som: 'clique' }); if (c.ini + 3.6 < c.fim - 0.3) sons.push({ t: c.ini + 3.6, som: 'dinheiro' }); } }
    if (c.tipo === 'balao') { // MESMA conta do cenas-motion.js (balaoProg): um clique a cada número do contador
      const te = c.estouro ?? Math.max(3, c.dur - 2.2), tq = c.calor ?? Math.min(5, te - 1), tv = c.volta === false ? c.dur + 1 : te + (c.tempoEstouro ?? 1.2);
      const prog = (tl) => tl < 2 ? 0.06 * (tl / 2) : 0.06 + 0.92 * Math.pow(Math.min(1, Math.max(0, (tl - 2) / Math.max(0.5, te - 2))), 2.2);
      const cliques = (de, ate, base) => { let ant = 100, ult = -9; for (let tl = de; tl < ate; tl += 1 / 30) { const n = Math.max(1, Math.round(100 * (1 - prog(tl - base)))); if (n !== ant && tl - ult >= 0.085) { sons.push({ t: c.ini + tl, som: 'tique' }); ult = tl; } ant = n; } };
      cliques(0.1, te, 0); cliques(tv + 0.1, c.dur, tv);
      sons.push({ t: c.ini + te, som: 'impacto' }); // (whoosh no começo do mapa de calor estourava o pico junto com os cliques) sons.push({ t: c.ini + te + 0.02, som: 'pop' }); sons.push({ t: c.ini + tv - 0.12, som: 'whoosh' });
    }
    if (c.tipo === 'historia' || c.tipo === 'enquete') for (const o of [].concat(c.objetos || [])) if (o.t != null && o.ate == null && ['interrogacao', 'exclamacao', 'coracao', 'estrela'].includes(o.tipo)) sons.push({ t: c.ini + o.t, som: o.tipo === 'coracao' ? 'coracao' : o.tipo === 'estrela' ? 'brilho' : 'pop' });
    if (c.tipo === 'enquete' && c.certa != null) comSubida(c.tCerta ?? c.fim - Math.min(1.4, c.dur * 0.3));
    // formatos em alta: MESMOS tempos do cenas-motion.js (tempoQuiz, tempoPF, paradasJ)
    if (c.tipo === 'adivinha') { const n = c.contagem ?? 5, t0 = c.ini + (c.tContagem ?? 1.0); if (c.imagem) sons.push({ t: c.ini + 0.35, som: 'pop' }); for (let k = 0; k < n; k++) sons.push({ t: t0 + k, som: n - k <= 3 ? 'bipe' : 'tique' }); sons.push({ t: t0 + n, som: 'ding3' }); sons.push({ t: t0 + n + 0.05, som: 'brilho' }); }
    if (c.tipo === 'escolha') { const tc = c.ini + (c.tCartoes ?? 0.9), tempo = c.tempo ?? 4, t1 = tc + 0.5; sons.push({ t: tc, som: 'pop' }); sons.push({ t: tc + 0.12, som: 'pop' }); for (let k = 0; k < tempo; k++) sons.push({ t: t1 + k, som: 'tique' }); sons.push({ t: t1 + tempo, som: c.a?.pct != null ? 'ding3' : 'ding' }); }
    if (c.tipo === 'percurso') { const ps = [].concat(c.paradas || []), n = Math.max(1, ps.length), ini = c.ini + (c.tInicio ?? 0.7), per = Math.max(1, c.fim - 0.9 - ini) / n; ps.forEach((_, k) => { sons.push({ t: ini + per * k, som: 'whoosh-curto' }); sons.push({ t: ini + per * k + per * 0.55, som: 'pop' }); }); }
    if (c.tipo === '3d' && c.posts?.length) c.posts.forEach((_, k) => sons.push({ t: c.ini + 0.8 + k * 0.14, som: 'pop' }));
    if (c.tipo === 'cinetico' || c.tipo === 'texto3d') { // whoosh em cada linha gigante (o impacto grave estourava o pico no AAC); teclas se for máquina de escrever
      const vistas = new Set();
      for (const tk of c.toks) {
        const linhaG = c.toks.filter((x) => x.l === tk.l).every((x) => x.e > 0);
        if (linhaG && !vistas.has(tk.l)) { vistas.add(tk.l); sons.push({ t: tk.t - 0.06, som: 'whoosh' }); }
        else if (!linhaG && c.digitar && !tk.e) sons.push({ t: tk.t, som: 'tecla' });
        else if (!linhaG && tk.e) sons.push({ t: tk.t, som: 'pop' });
      }
    }
    if (c.tipo === 'explica') { // mesmos tempos do cenas-motion.js (CENAS.explica / APOIOS)
      let ult = -9; const linhas = new Set();
      for (const tk of c.toks || []) {
        const linhaG = c.toks.filter((x) => x.l === tk.l).every((x) => x.e === 2);
        if (linhaG) { if (!linhas.has(tk.l)) { linhas.add(tk.l); sons.push({ t: tk.t - 0.06, som: 'whoosh' }); ult = tk.t; } }
        else if ((tk.e === 1 || tk.e === 2) && tk.t - ult > 0.7) { sons.push({ t: tk.t, som: 'pop', vol: 0.7 }); ult = tk.t; }
      }
      if (c.janela && c.janela.marcar !== false) sons.push({ t: c.ini + (c.janela.marcar ?? c.dur * 0.5), som: 'clique' });
      if (c.contador || c.celular?.numero) sons.push({ t: c.ini + 1.75, som: 'ding' });
      if (c.copias) sons.push({ t: c.ini + c.dur * 0.55, som: 'erro', vol: 0.6 });
    }
    if (c.tipo === 'imagem' && c.modo === 'tela') for (const p of c.mouse || []) if (p.clique) sons.push({ t: c.ini + p.t, som: 'clique' });
    if (c.tipo === 'terminal') {
      const t0 = c.ini + 0.35, vel = c.velocidade || 20, n = String(c.txt || '').length;
      for (let k = 0; k < n; k += 2) sons.push({ t: t0 + k / vel, som: 'tecla' });
      const fim = t0 + n / vel;
      [].concat(c.resposta || []).forEach((_, k) => sons.push({ t: fim + 0.3 + k * 0.3, som: 'pop' }));
      if (c.notificacao) sons.push({ t: c.tNotificacao ?? fim + 0.5 + [].concat(c.resposta || []).length * 0.3, som: 'notificacao' });
    }
    if (c.tipo === 'ilha') { // mesmos tempos do tres.js / cenas-motion.js
      [].concat(c.objetos || []).slice(0, 5).forEach((o, k) => sons.push({ t: c.ini + (o?.t ?? 0.25 + k * 0.14) + 0.05, som: 'pop' }));
      [].concat(c.rotulos || []).forEach((ro, k) => sons.push({ t: c.ini + (ro.t ?? 0.9 + k * 0.6), som: 'pop' }));
      if (c.chuva) sons.push({ t: c.ini + 0.6, som: c.chuva === 'papeis' || c.chuva === 'boletos' ? 'pagina' : 'moeda' });
      if (c.abrir != null) { sons.push({ t: c.ini + c.abrir, som: 'clique' }); sons.push({ t: c.ini + c.abrir + 0.7, som: 'brilho' }); }
      // marketing: moedas no cano/fluxo (mesmos tempos do tres.js), carrinho passando, fatias tampando o ralo, confete
      const objs = [].concat(c.objetos || []).map((o) => typeof o === 'string' ? { tipo: o } : o || {});
      const ultimoObj = Math.max(0.5, ...objs.filter((o) => o.tipo !== 'cano').map((o, k) => o.t ?? 0.25 + k * 0.14));
      objs.filter((o) => o.tipo === 'cano').forEach((o) => sons.push({ t: c.ini + (o.t ?? ultimoObj + 0.25) + 0.55, som: 'moeda' }));
      [].concat(c.fluxo || []).forEach((f) => { sons.push({ t: c.ini + (f.t ?? 0.8) + 0.05, som: 'moeda' }); if (c.dur > 2.6) sons.push({ t: c.ini + (f.t ?? 0.8) + 1.3, som: 'moeda' }); });
      if (objs.some((o) => o.tipo === 'estrada' && o.carro !== false)) sons.push({ t: c.ini + 0.7, som: 'whoosh-curto' });
      for (const o of objs.filter((x) => x.tipo === 'ralo' && x.tampado)) [0, 1, 2, 3].forEach((k) => sons.push({ t: c.ini + (o.tTampa ?? 0.9) + k * 0.25 + 0.05, som: 'pop' }));
      if (c.confete) { sons.push({ t: c.ini + (c.tConfete ?? 0.35), som: 'brilho' }); sons.push({ t: c.ini + (c.tConfete ?? 0.35) + 0.05, som: 'pop' }); }
    }
    if (c.tipo === 'avatar') { for (const r of [].concat(c.reacao || [])) { const ro = typeof r === 'string' ? { tipo: r } : r; sons.push({ t: c.ini + (ro.t ?? 0.3), som: ro.tipo === 'coracao' ? 'coracao' : ro.tipo === 'zzz' ? 'pop' : ro.tipo === '?' || ro.tipo === 'interrogacao' ? 'pop' : 'impacto' }); } if (c.coracoes) sons.push({ t: c.ini + 0.2, som: 'brilho' }); if (c.placa) sons.push({ t: c.ini + 0.1, som: 'whoosh' }); }
    if (c.tipo === 'conversa' && (c.plano === 'agua' || (i === 0 && c.som === undefined))) sons.push({ t: c.ini + 0.15, som: 'onda' }); // água do lago
    if (c.tipo === '3d' && c.objeto === 'moeda') sons.push({ t: c.ini + 0.35, som: 'moeda' });
    if (c.tipo === '3d' && c.objeto === 'diamante') sons.push({ t: c.ini + 0.5, som: 'brilho' });
    if (c.tipo === '3d' && c.objeto === 'grafico') (c.itens || []).forEach((_, k) => sons.push({ t: c.ini + 0.4 + k * (c.intervalo ?? 0.22), som: 'pop' }));
    for (const k of [].concat(c.carimbo || [])) sons.push({ t: k.t ?? c.ini + c.dur * 0.55, som: k.tipo === 'etiqueta' ? 'pop' : ESTILO_ID === 'caderno' ? 'rabisco' : 'impacto' });
  });
}

// ------------------------------------------------------------------ fala reconhecida (só com narração)
if (NARR && !fs.existsSync(path.join(PASTA, 'palavras.json'))) {
  log('Reconhecendo a fala da narração (Whisper)...');
  const r = spawnSync(process.execPath, [path.join(MOTOR, 'transcrever.mjs'), '--pasta', PASTA], { stdio: 'inherit' });
  if (r.status !== 0) falhar('Falhou o reconhecimento da fala.');
}

// ------------------------------------------------------------------ página de desenho
const existeFonte = (f) => f && fs.existsSync(path.join(RAIZ, 'fontes', path.basename(f)));
const fonteTitulo = existeFonte(CFG.fonteTitulo) ? path.basename(CFG.fonteTitulo) : existeFonte(ES.fonteTitulo) ? ES.fonteTitulo : 'ariblk.ttf';
const fonteTexto = existeFonte(CFG.fonteTexto) ? path.basename(CFG.fonteTexto) : existeFonte(ES.fonteTexto) ? ES.fonteTexto : null;
// fontes extras (Serifa itálica ~x~, Mono, Script) e a fonte de cada texto 3D (padrão: a dos títulos)
const FONTES_EXTRAS_OK = Object.fromEntries(Object.entries(FONTES_EXTRAS).filter(([, f]) => existeFonte(f)));
const FONTES_3D = new Set();
cenas.filter((c) => c.tipo === 'texto3d' || (c.tipo === 'balao' && c.em3d)).forEach((c) => { c.fonte3d = existeFonte(c.fonte) ? path.basename(c.fonte) : fonteTitulo; FONTES_3D.add(c.fonte3d); });
if (ES.fonteTitulo && !existeFonte(ES.fonteTitulo)) console.log(`Aviso: falta a fonte ${ES.fonteTitulo} do estilo ${ESTILO_ID} (node motor\\fontes.mjs --baixar ...).`);
// cena "video": tira os quadros do clipe (30 fps, já cortados para preencher a tela) em trabalho\video-quadros\<hash>\
// (reaproveita se nada mudou); a página carrega o quadro de cada instante como imagem
for (const c of cenas.filter((x) => x.tipo === 'video')) {
  const arq = path.resolve(PASTA, c.arquivo), st = fs.statSync(arq);
  const vel = Math.max(0.1, +c.velocidade || 1), congelar = c.congelar != null ? Math.max(0, +c.congelar) : null;
  // speed ramp: os quadros saem na velocidade normal do clipe e o "mapa" diz qual mostrar em cada quadro do vídeo
  const R = temRampa(c) ? percorrerRampa(c, { dur: c.fim - c.ini, srcMax: duracaoDe(arq) }) : null;
  const len = congelar != null ? 0 : R ? R.src + 0.5 : (c.fim - c.ini) * vel + 0.5;
  const cartao = c.modo === 'cartao'; // "cartao": o clipe inteiro (sem cortar) num cartão no meio da tela
  const h = hash({ a: c.arquivo, s: st.size, m: st.mtimeMs, de: c.de || 0, vel: R ? 'rampa' : vel, congelar, len: +len.toFixed(2), W, H, FPS, cartao, tam: c.tamanho || 0 });
  const rel = `trabalho/video-quadros/${h}`, dir = path.join(PASTA, rel), ok = path.join(dir, 'ok.txt');
  if (!fs.existsSync(ok) && ESTIMAR) { c.quadros = { dir: rel, pendente: true }; continue; } // estimativa: não tira os quadros (conta como cena mudada)
  if (!fs.existsSync(ok)) {
    log(`Tirando os quadros do vídeo "${c.arquivo}" (cena ${c.indice + 1})...`);
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const k = Math.min(1, +c.tamanho || 0.74), cw = Math.round(W * k / 2) * 2, ch = Math.round(H * k / 2) * 2;
    const cobre = cartao ? `scale=${cw}:${ch}:force_original_aspect_ratio=decrease` : `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`;
    const deu = congelar != null
      ? ffmpeg(['-ss', String(congelar), '-i', arq, '-frames:v', '1', '-vf', cobre, '-q:v', '2', path.join(dir, '000000.jpg')])
      : ffmpeg(['-ss', String(c.de || 0), '-i', arq, '-t', String(len), '-an', '-vf', `${R ? '' : `setpts=PTS/${vel},`}fps=${FPS},${cobre}`, '-q:v', '2', '-start_number', '0', path.join(dir, '%06d.jpg')]);
    if (!deu) falhar(`Não consegui ler o vídeo "${c.arquivo}" (cena ${c.indice + 1}).`);
    fs.writeFileSync(ok, 'ok');
  }
  c.quadros = { dir: rel, n: fs.readdirSync(dir).filter((f) => f.endsWith('.jpg')).length };
  if (R) {
    c.quadros.mapa = R.mapa;
    c.quadros.selos = c.seloRampa === false ? [] : R.selos.map(([a, b, v]) => [+(c.ini + a).toFixed(3), +(c.ini + b).toFixed(3), v]);
    // som do trecho acelerado: whoosh curto quando acelera e quando volta ao normal
    if (CFG.efeitosSonoros !== false && c.somRampa !== false) for (const [a, b] of c.quadros.selos) { sons.push({ t: a - 0.1, som: 'whoosh-curto' }); if (b < c.fim - 0.3) sons.push({ t: b - 0.1, som: 'whoosh-curto' }); }
    log(`   speed ramp na cena ${c.indice + 1}: ${(R.src).toFixed(1)} s do clipe em ${(c.fim - c.ini).toFixed(1)} s${R.selos.length ? ` (acelera: ${R.selos.map((x) => x[2] + 'x').join(', ')})` : ''}`);
  }
  if (!c.quadros.n) falhar(`O vídeo "${c.arquivo}" (cena ${c.indice + 1}) não deu nenhum quadro (confira "de").`);
}
// MOTION BLUR ("motionBlur": true | { amostras (6), obturador (0.5 do quadro), tudo (false) }): nos momentos de movimento
// (trocas de cena que não são "corte" e a câmera dos prints em modo "tela") cada quadro é a média de várias amostras
// no tempo, como uma câmera de verdade. Custa ~amostras vezes mais só nesses trechos. Os trechos acelerados do speed ramp
// misturam os quadros do clipe sempre (motionBlur: false desliga também isso).
const MOTION_BLUR = (() => {
  const mb = CFG.motionBlur;
  if (mb === false) return { desligado: true };
  if (!mb) return null;
  const o = typeof mb === 'object' ? mb : {};
  const janelas = [];
  if (o.tudo) janelas.push([0, DUR + 1]);
  else {
    cenas.forEach((c, i) => {
      if (i > 0 && c.transicao !== 'corte') janelas.push([c.ini - 0.32, c.ini + 0.42]);
      if (c.tipo === 'imagem') for (const p of [].concat(c.camera || [])) if (Number.isFinite(+p.t)) janelas.push([c.ini + +p.t, c.ini + +p.t + (+p.dur || 0.9)]);
      if (c.tipo === 'video' && c.modo === 'cartao' && i > 0) janelas.push([c.ini, c.ini + 0.5]); // cartão entra com pulo
    });
  }
  return { amostras: Math.max(2, Math.min(12, Math.round(+o.amostras || 6))), obturador: Math.max(0.1, Math.min(1, +o.obturador || 0.5)), janelas: janelas.map(([a, b]) => [+a.toFixed(3), +b.toFixed(3)]) };
})();
// mundo de blocos: tempo de cada palavra da narração (no tempo do vídeo), para a boca do personagem mexer no close
function falaTempos() {
  if (!NARR) return [];
  try { const pal = JSON.parse(fs.readFileSync(path.join(PASTA, CFG.palavras || 'palavras.json'), 'utf8')); return (pal.palavras || []).map((p) => [+(p.t0 + NARR_INI).toFixed(3), +((p.t1 ?? p.t0 + 0.3) + NARR_INI).toFixed(3), String(p.w || '')]); } catch { return []; }
}
const cfgRender = {
  fps: FPS, W, H, S, orientacao: HORIZONTAL ? 'horizontal' : 'vertical', dur: DUR,
  paleta: resolverPaleta(CFG.visual || ES.paleta || PALETA_PADRAO, CFG.cores), cores: CORES, icones: ICONES,
  paletaAlt: ES.paletaAlt && !CFG.visual ? resolverPaleta(ES.paletaAlt, CFG.cores) : null,
  // "fundoEstilo" (ex.: "futuro") e "hud" (futuro | tecnico | planta) no edicao.json trocam só o fundo/moldura do estilo
  estilo: { ...ES, ...(CFG.fundoEstilo ? { fundo: CFG.fundoEstilo } : {}), ...(CFG.hud !== undefined ? { hud: CFG.hud } : {}), id: ESTILO_ID, fonteTexto },
  apresentador: AP, camera: !!(CFG.camera ?? ES.camera), capitulos: CFG.capitulos || null,
  letreiro: CFG.letreiro || null,
  area, selo: SELO, progresso: !!(CFG.progresso ?? ES.progresso), transicao: CFG.transicao || ES.transicao || TRANSICAO_PADRAO, fonteTitulo,
  kit: { premium: !!ARQ_KIT_JS, motion: !!ARQ_MOTION },
  cenasUsuario: Object.keys(CENAS_USUARIO), cenasUsuario3d: USUARIO_3D,
  imagens: [...imagens], cenas,
  tem3d: TEM_3D, modelos3d: [...modelos3d], fundo3d: CFG.fundo3d || null,
  fontes3d: [...FONTES_3D], fontesExtras: FONTES_EXTRAS_OK,
  temBlocos: TEM_BLOCOS, blocos: CFG.blocos ? { ...CFG.blocos, falaTempos: TEM_BLOCOS ? falaTempos() : undefined, ...(REENQUADRAR ? { reenquadrar: +(arg('zoom-vertical') ?? CFG.blocos.zoomVertical ?? 2.2) } : {}), ...(FOTO ? { foto: FOTO } : {}) } : null, // falaTempos: a boca do personagem mexe nas palavras
  ...(FOTO ? { foto: FOTO } : {}), // modo foto (thumbnail): sem textos por cima, expressão e aproximação escolhidas
  falaCaixa: FALA_GRUPOS, // estilo marketing com narração: fala na caixa translúcida (cenas-motion.js falaCaixa)
  motionBlur: MOTION_BLUR,
};
if (CFG.visual && !PALETAS[CFG.visual]) console.log(`Aviso: visual "${CFG.visual}" não existe — usando ${PALETA_PADRAO}. Opções: ${Object.keys(PALETAS).join(', ')}.`);
const HTML = fs.readFileSync(path.join(MOTOR, 'animado.html'), 'utf8');
const lerKit = (f) => (f ? fs.readFileSync(f, 'utf8') : '');
const TRES_JS = lerKit(ARQ_TRES), MOTION_JS = lerKit(ARQ_MOTION), KIT_JS_TXT = lerKit(ARQ_KIT_JS);
const lerSeExistir = (n) => { try { return fs.readFileSync(path.join(MOTOR, n), 'utf8'); } catch { return ''; } }; // o mundo de blocos não vem no pacote de venda
const BLOCOS_JS = lerSeExistir('blocos.js'), BLOCOS_ILHA_JS = lerSeExistir('blocos-ilha.js');
const MARCA_USUARIO = Object.fromEntries(Object.keys(CENAS_USUARIO).map((id) => [id, marcaDaCena(id)]));
const marcaImagens = [...imagens, ...modelos3d].map((a) => { const st = fs.statSync(path.resolve(PASTA, a)); return [a, st.size, st.mtimeMs]; });
const hRender = hash({ cfgRender, HTML, usuario: MARCA_USUARIO, MOTION_JS, KIT_JS_TXT, tres: TEM_3D ? TRES_JS : null, blocos: TEM_BLOCOS ? BLOCOS_JS + BLOCOS_ILHA_JS : null, marcaImagens, fontes: [fonteTitulo, fonteTexto, ...Object.values(FONTES_EXTRAS_OK)].filter(Boolean).map((f) => fs.statSync(path.join(RAIZ, 'fontes', f)).size) });
const N_FINAL = Math.round(DUR * FPS);

// ------------------------------------------------------------------ RENDER INCREMENTAL
// Cada pedaço de 5 s tem a sua "impressão digital": o que vale para o vídeo todo (estilo, paleta, página, fontes...) + SÓ as cenas
// que aparecem nele (com MARGEM_INC s de folga para as transições). Mudou o texto de uma cena → só os pedaços dela são desenhados
// de novo; mudou a duração → os pedaços dali para a frente (as cenas andam). A duração total só entra quando algo da tela depende
// dela (barrinha de progresso, HUD com %). Antes de aproveitar pedaços velhos, uma amostra deles é desenhada de novo e comparada
// (conferirAmostra): se não bater, desenha tudo.
const MARGEM_INC = 2;
const { cenas: _cn, imagens: _im, modelos3d: _md, falaCaixa: _fc, motionBlur: _mb, dur: _du, ...cfgGlobal } = cfgRender;
const marcaApresentador = AP ? marcaImagens.filter(([a]) => Object.values(AP.poses || {}).includes(a)) : [];
const hGlobal = hash({
  cfgGlobal, nCenas: cenas.length, dur: cfgRender.progresso || cfgRender.estilo?.hud ? DUR : null,
  mb: MOTION_BLUR ? { ...MOTION_BLUR, janelas: undefined } : null,
  HTML, usuario: MARCA_USUARIO, MOTION_JS, KIT_JS_TXT, tres: TEM_3D ? TRES_JS : null, blocos: TEM_BLOCOS ? BLOCOS_JS + BLOCOS_ILHA_JS : null, marcaApresentador,
  fontes: [fonteTitulo, fonteTexto, ...Object.values(FONTES_EXTRAS_OK)].filter(Boolean).map((f) => fs.statSync(path.join(RAIZ, 'fontes', f)).size),
});
const jsonCena = cenas.map((c) => JSON.stringify(c));
function hashPedaco(ini, fim) { // ini/fim em quadros
  const a = ini / FPS - MARGEM_INC, b = fim / FPS + MARGEM_INC;
  const cs = []; cenas.forEach((c, i) => { if (c.fim > a && c.ini < b) cs.push([i, jsonCena[i]]); });
  const arqs = marcaImagens.filter(([arq]) => cs.some(([, j]) => j.includes(JSON.stringify(arq).slice(1, -1))));
  return hash({ hGlobal, ini, fim, cs, arqs,
    falas: FALA_GRUPOS.filter((g) => g.t1 > a && g.t0 < b), mb: (MOTION_BLUR?.janelas || []).filter(([x, y]) => y > a && x < b) });
}
// medições de velocidade (para a estimativa): as deste vídeo + a média por estilo/orientação em projetos\medidas-render.json
const ARQ_MEDIDAS = path.join(TRAB, 'medidas-render.json'), ARQ_MEDIDAS_GERAL = path.join(RAIZ, 'projetos', 'medidas-render.json');
const CHAVE_MEDIDA = `${ESTILO_ID}|${HORIZONTAL ? 'h' : 'v'}|${TEM_3D || TEM_BLOCOS || USUARIO_3D ? '3d' : '2d'}`;
function medidas() { const m = lerJson(ARQ_MEDIDAS) || {}, g = lerJson(ARQ_MEDIDAS_GERAL)?.[CHAVE_MEDIDA] || {}; return { ...g, ...Object.fromEntries(Object.entries(m).filter(([, v]) => v != null)) }; }
function anotarMedida(campos) { // média móvel: a medida nova pesa 60%
  const junta = (velho, novo) => Object.fromEntries(Object.entries({ ...velho, ...novo }).map(([k, v]) => [k, velho?.[k] != null && novo[k] != null ? +(velho[k] * 0.4 + novo[k] * 0.6).toFixed(3) : v]));
  try { fs.writeFileSync(ARQ_MEDIDAS, JSON.stringify(junta(lerJson(ARQ_MEDIDAS) || {}, campos))); } catch { }
  try { const g = lerJson(ARQ_MEDIDAS_GERAL) || {}; g[CHAVE_MEDIDA] = junta(g[CHAVE_MEDIDA] || {}, campos); fs.mkdirSync(path.dirname(ARQ_MEDIDAS_GERAL), { recursive: true }); fs.writeFileSync(ARQ_MEDIDAS_GERAL, JSON.stringify(g, null, 1)); } catch { }
}

async function abrirPaginas(qtd, aoAbrir) {
  const pw = playwright();
  const browser = await abrirNavegador(pw);
  try {
    await Promise.all(Array.from({ length: qtd }, async (_, k) => {
      const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => { console.log('[erro na página]', e.message); process.exit(2); });
      if (process.env.CONSOLE) page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log('[página ' + m.type() + ']', m.text().slice(0, 1500)); }); // CONSOLE=1: erros do WebGL (shader que não compila)
      await page.route('http://local/**', (route) => {
        const u = decodeURIComponent(new URL(route.request().url()).pathname);
        if (u === '/animado.html') return route.fulfill({ status: 200, body: HTML, headers: { 'content-type': 'text/html; charset=utf-8' } });
        if (u === '/cfg.json') return route.fulfill({ status: 200, body: JSON.stringify(cfgRender), headers: { 'content-type': 'application/json' } });
        if (u === '/tres.js') return route.fulfill({ status: 200, body: TRES_JS, headers: { 'content-type': 'text/javascript; charset=utf-8' } });
        if (u === '/blocos.js') return route.fulfill({ status: 200, body: BLOCOS_JS, headers: { 'content-type': 'text/javascript; charset=utf-8' } });
        if (u === '/blocos-ilha.js') return route.fulfill({ status: 200, body: BLOCOS_ILHA_JS, headers: { 'content-type': 'text/javascript; charset=utf-8' } });
        if (u === '/animado-premium.js') return route.fulfill({ status: 200, body: KIT_JS_TXT, headers: { 'content-type': 'text/javascript; charset=utf-8' } });
        if (u === '/cenas-motion.js') return route.fulfill({ status: 200, body: MOTION_JS, headers: { 'content-type': 'text/javascript; charset=utf-8' } });
        let f = null;
        if (u.startsWith('/cenas-usuario/')) { // cenas\<id>\cena.js e os arquivos da cena (só das cenas usadas neste vídeo)
          const [id, ...resto] = u.slice(15).split('/'); const cu = CENAS_USUARIO[id];
          if (cu) { f = path.resolve(cu.dir, ...resto); if (!f.startsWith(cu.dir + path.sep)) f = null; }
        }
        if (u.startsWith('/fontes/')) f = path.join(RAIZ, 'fontes', path.basename(u));
        if (u.startsWith('/m/')) { f = path.resolve(PASTA, u.slice(3)); if (!f.startsWith(PASTA + path.sep)) f = null; }
        if (u.startsWith('/three/')) { f = path.resolve(PASTA_THREE, u.slice(7)); if (!f.startsWith(PASTA_THREE + path.sep)) f = null; }
        if (!f || !fs.existsSync(f)) return route.fulfill({ status: 404, body: 'não achei ' + u });
        const ext = path.extname(f).toLowerCase();
        const tipo = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.ttf': 'font/ttf', '.otf': 'font/otf', '.js': 'text/javascript; charset=utf-8', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json' }[ext] || 'application/octet-stream';
        route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': tipo } });
      });
      await page.goto('http://local/animado.html');
      await page.waitForFunction(() => window.PRONTO === true || window.ERRO, null, { timeout: 120000 });
      const erro = await page.evaluate(() => window.ERRO);
      if (erro) falhar('Erro ao preparar a página: ' + erro);
      await aoAbrir(page, k);
      await ctx.close();
    }));
  } finally { await browser.close(); }
}
const salvar = (url, arq) => fs.writeFileSync(arq, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));

// ------------------------------------------------------------------ diagnóstico do mundo de blocos (personagem dentro de bloco / flutuando)
if (tem('diagnostico')) {
  await abrirPaginas(1, async (page) => {
    const r = await page.evaluate(() => (window.BLOCOS && window.BLOCOS.diagnostico ? window.BLOCOS.diagnostico(CFG) : null));
    const arq = path.join(TRAB, 'diagnostico.json'); fs.writeFileSync(arq, JSON.stringify(r, null, 1));
    console.log(r ? `${r.length} problemas → ${arq}` : 'este vídeo não tem diagnóstico');
  });
  process.exit(0);
}
// ------------------------------------------------------------------ prévia rápida / um quadro
// ------------------------------------------------------------------ foto para a thumbnail (menu Thumbnail → "📸 Foto do motor")
//   --foto 12.5 [--saida trabalho/foto.jpg]  um quadro limpo (sem legenda; no mundo de blocos também sem título, placa e HUD),
//   no tamanho do vídeo (1920x1080 no horizontal). --com-textos mantém os textos; --expr, --olhar e --aproximar mexem no personagem.
if (FOTO) {
  const t = Math.max(0, Math.min(DUR - 0.05, +arg('foto') || 0)), arq = path.resolve(PASTA, arg('saida', 'trabalho/foto.jpg'));
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  log(`Foto em ${t.toFixed(2)} s${FOTO.expr ? ', expressão ' + FOTO.expr : ''}${FOTO.olhar ? ', olhando para a câmera' : ''}${FOTO.zoom !== 1 ? ', aproximar ' + FOTO.zoom : ''}...`);
  await abrirPaginas(1, async (page) => salvar(await page.evaluate((n) => window.desenhar(n), Math.round(t * FPS)), arq));
  console.log('FOTO ' + arq); process.exit(0);
}
if (tem('previa') || arg('t') !== undefined) {
  if (arg('t') !== undefined) {
    const t = +arg('t'), arq = path.join(TRAB, `quadro-${t}.jpg`);
    await abrirPaginas(1, async (page) => salvar(await page.evaluate((n) => window.desenhar(n), Math.round(t * FPS)), arq));
    console.log(arq); process.exit(0);
  }
  const DIR_P = path.join(TRAB, 'previa'); fs.rmSync(DIR_P, { recursive: true, force: true }); fs.mkdirSync(DIR_P, { recursive: true });
  // o momento em que tudo da cena já apareceu (pouco antes de ela sair)
  const MOM = arg('momento') !== undefined ? +arg('momento') : null; // --momento 0.2 = 20% do plano (padrão: perto do fim)
  // --em 12.5,30,61.2 = só esses segundos (conferir planos mudados sem desenhar o vídeo todo)
  const quadros = arg('em') !== undefined ? String(arg('em')).split(',').map(Number).filter((t) => t >= 0 && t < DUR).map((t, k) => ({ i: k, t }))
    : cenas.map((c, i) => ({ i, t: MOM != null ? c.ini + 0.15 + (c.fim - c.ini - 0.3) * MOM : Math.max(c.ini + 0.4, c.ultima ? Math.min(c.fim - 0.3, c.ini + 2.5) : c.fim - 0.55) }));
  log(`Desenhando a prévia (${quadros.length} cenas)...`);
  await abrirPaginas(1, async (page) => {
    for (const q of quadros) salvar(await page.evaluate(([n, r]) => window.desenhar(n, r), [Math.round(q.t * FPS), arg('em') !== undefined ? `${q.t.toFixed(1)}s` : `CENA ${q.i + 1} · ${q.t.toFixed(1)}s`]), path.join(DIR_P, String(q.i).padStart(3, '0') + '.jpg'));
  });
  const cols = HORIZONTAL ? 3 : 6, lin = HORIZONTAL ? 4 : 2, porFolha = cols * lin, esc = HORIZONTAL ? 600 : 340;
  const folhas = Math.ceil(quadros.length / porFolha);
  ffmpeg(['-framerate', '1', '-i', path.join(DIR_P, '%03d.jpg'), '-vf', `scale=${esc}:-2,tpad=stop=${porFolha}:stop_mode=add:color=black,tile=${cols}x${lin}:padding=6:margin=6:color=0x050605`, '-frames:v', String(folhas), '-q:v', '3', path.join(TRAB, 'previa-%02d.jpg')]);
  for (let i = 1; i <= folhas; i++) console.log(path.join(TRAB, `previa-${String(i).padStart(2, '0')}.jpg`), `(cenas ${(i - 1) * porFolha + 1} a ${Math.min(quadros.length, i * porFolha)})`);
  process.exit(0);
}

// ------------------------------------------------------------------ só um trecho, SEM legenda nem som (para cortes de um vídeo animado):
//   --trecho 120.5-180 [--saida trabalho/x.mp4]  → desenha só esses segundos (o vídeo pronto tem a legenda gravada na imagem)
if (arg('trecho') !== undefined) {
  const [a, b] = String(arg('trecho')).split('-').map(Number), n0 = Math.max(0, Math.round(a * FPS)), n1 = Math.min(N_FINAL, Math.round(b * FPS));
  const DIR_T = path.join(TRAB, `trecho-${hRender.slice(0, 6)}-${W}x${H}-${n0}-${n1}`); fs.mkdirSync(DIR_T, { recursive: true }); // vertical e horizontal do mesmo trecho não se misturam
  const arqQ = (n) => path.join(DIR_T, String(n - n0).padStart(6, '0') + '.jpg');
  // render incremental: quadros de pedaços do vídeo inteiro que continuam iguais (mesma impressão digital) são copiados, não desenhados
  const DIR_R0 = path.join(TRAB, 'render-animado'); let copiados = 0;
  for (let k = Math.floor(n0 / PEDACO); k * PEDACO < n1; k++) {
    const ini = k * PEDACO, fim = Math.min(N_FINAL, ini + PEDACO), mk = path.join(DIR_R0, `pedaco-${String(k).padStart(3, '0')}.ok`);
    if (!fs.existsSync(mk) || fs.readFileSync(mk, 'utf8') !== hashPedaco(ini, fim)) continue;
    for (let n = Math.max(n0, ini); n < Math.min(n1, fim); n++) { const q = path.join(DIR_R0, String(n).padStart(6, '0') + '.jpg'); if (fs.existsSync(q) && !fs.existsSync(arqQ(n))) { fs.copyFileSync(q, arqQ(n)); copiados++; } }
  }
  const fila = []; for (let i = n0; i < n1; i += PEDACO) { const j = Math.min(n1, i + PEDACO); for (let n = i; n < j; n++) if (!fs.existsSync(arqQ(n))) { fila.push([i, j]); break; } } // pedaços seguidos por página, como no vídeo inteiro
  log(`Trecho ${a}–${b} s: ${n1 - n0} quadros${copiados ? ` (${copiados} aproveitados do vídeo já desenhado)` : ''}...`);
  if (fila.length) await abrirPaginas(Math.min(PARALELO, fila.length), async (page) => {
    while (fila.length) { const [i0, i1] = fila.shift(); for (let n = i0; n < i1; n++) if (!fs.existsSync(arqQ(n))) salvar(await page.evaluate((n) => window.desenhar(n), n), arqQ(n)); }
  });
  const saida = path.resolve(PASTA, arg('saida', `trabalho/trecho-${a}-${b}.mp4`)); fs.mkdirSync(path.dirname(saida), { recursive: true });
  const cod = codificar(['-framerate', String(FPS), '-i', path.join(DIR_T, '%06d.jpg'), '-frames:v', String(n1 - n0)], ['-r', String(FPS), '-an'], saida);
  fs.rmSync(DIR_T, { recursive: true, force: true });
  log('Pronto:', saida, `(${cod})`); process.exit(0);
}

// ------------------------------------------------------------------ 1. quadros (pedaços de 5 s em paralelo, retoma se parar)
const DIR_R = path.join(TRAB, 'render-animado');
fs.mkdirSync(DIR_R, { recursive: true });
const pedacos = [];
for (let ini = 0; ini < N_FINAL; ini += PEDACO) pedacos.push({ k: pedacos.length, ini, fim: Math.min(N_FINAL, ini + PEDACO) });
const marca = (p) => path.join(DIR_R, `pedaco-${String(p.k).padStart(3, '0')}.ok`);
const arqQuadro = (n) => path.join(DIR_R, String(n).padStart(6, '0') + '.jpg');
for (const p of pedacos) p.h = hashPedaco(p.ini, p.fim);
const pronto = (p) => fs.existsSync(marca(p)) && fs.readFileSync(marca(p), 'utf8') === p.h && fs.existsSync(arqQuadro(p.fim - 1));
const faltam = pedacos.filter((p) => !pronto(p));
const ARQ_BASE = path.join(TRAB, 'base.mp4');
const hBase = hash({ pedacos: pedacos.map((p) => p.h), N_FINAL });
const baseOk = lerJson(path.join(TRAB, 'base.json'))?.hash === hBase && fs.existsSync(ARQ_BASE);

// --estimar: quanto falta desenhar e quanto tempo deve levar (Editor de cenas, antes de aplicar)
if (ESTIMAR) {
  const m = medidas(), pp = Math.min(PARALELO, Math.max(1, faltam.length));
  const sPedaco = m.sPedaco ?? (TEM_3D || TEM_BLOCOS || USUARIO_3D ? 40 : 14); // s para UMA página desenhar um pedaço de 5 s
  const desenhar = faltam.length ? Math.ceil(faltam.length / pp) * sPedaco + 8 : 0; // + abrir o navegador
  const base = baseOk ? 0 : (m.sBasePorMin ?? 12) * DUR / 60, acab = (m.sAcabPorMin ?? 25) * DUR / 60;
  const mudadas = [...new Set(faltam.flatMap((p) => cenas.map((c, i) => (c.fim > p.ini / FPS && c.ini < p.fim / FPS ? i : -1)).filter((i) => i >= 0)))];
  console.log('ESTIMATIVA ' + JSON.stringify({ pedacos: pedacos.length, faltam: faltam.length, quais: faltam.map((p) => p.k), segPedaco: PEDACO / FPS, duracao: +DUR.toFixed(2), cenasNosPedacos: mudadas, segundos: Math.round(desenhar + base + acab), medido: m.sPedaco != null,
    tempos: cenas.map((c) => [+c.ini.toFixed(3), +c.fim.toFixed(3)]) }));
  process.exit(0);
}

// confere se os pedaços aproveitados continuam iguais: desenha 1 quadro de até 2 deles (o vizinho de um mudado e um longe) e compara
async function conferirAmostra(page) {
  const usados = pedacos.filter((p) => !faltam.includes(p));
  if (!faltam.length || !usados.length) return true;
  const vizinho = usados.find((p) => faltam.some((f) => Math.abs(f.k - p.k) === 1)) || usados[0];
  const longe = usados.reduce((m, p) => { const d = Math.min(...faltam.map((f) => Math.abs(f.k - p.k))); return d > m.d ? { p, d } : m; }, { p: null, d: -1 }).p;
  for (const p of [...new Set([vizinho, longe].filter(Boolean))]) {
    const n = p.ini + Math.floor((p.fim - p.ini) / 2), velho = arqQuadro(n), novo = path.join(TRAB, 'conferir-quadro.jpg');
    if (!fs.existsSync(velho)) return false;
    salvar(await page.evaluate((n) => window.desenhar(n), n), novo);
    if (fs.readFileSync(novo).equals(fs.readFileSync(velho))) continue;
    // não é igual byte a byte: mede a diferença (PSNR; acima de 38 dB = igual a olho nu)
    const r = String(spawnSync(FFMPEG, ['-hide_banner', '-i', novo, '-i', velho, '-lavfi', 'psnr', '-f', 'null', '-']).stderr);
    const db = /average:inf/.test(r) ? Infinity : +(r.match(/average:([\d.]+)/)?.[1] ?? 0);
    if (db < 38) { log(`   a conferência achou diferença no pedaço ${p.k + 1} (${db.toFixed(1)} dB): desenhando o vídeo todo de novo`); return false; }
  }
  log('   conferido: os pedaços aproveitados continuam iguais');
  return true;
}

log(`Vídeo animado: ${cenas.length} cenas, ${DUR.toFixed(1)} s, ${W}x${H}${NARR ? ', com narração' : ', sem narração'}.`);
if (faltam.length) {
  const parcial = faltam.length < pedacos.length;
  log(`1/3 Desenhando ${faltam.length} de ${pedacos.length} pedaços de 5 s (${PARALELO} em paralelo)${parcial ? ` — os outros ${pedacos.length - faltam.length} não mudaram e são aproveitados` : ''}...`);
  const fila = [...faltam]; let feitos = 0; const t0 = Date.now(), tempos = [];
  let liberar; const conferido = new Promise((ok) => (liberar = ok));
  await abrirPaginas(Math.min(PARALELO, fila.length), async (page, k) => {
    if (k === 0) { // a 1ª página confere a amostra antes; as outras esperam a resposta
      try { if (parcial && !(await conferirAmostra(page))) { for (const p of pedacos) if (!fila.includes(p) && !faltam.includes(p)) fila.push(p); faltam.push(...pedacos.filter((p) => !faltam.includes(p))); } }
      finally { liberar(); }
    } else await conferido;
    while (fila.length) {
      const p = fila.shift(), tp = Date.now();
      for (let n = p.ini; n < p.fim; n++) salvar(await page.evaluate((n) => window.desenhar(n), n), arqQuadro(n));
      fs.writeFileSync(marca(p), p.h);
      feitos++; tempos.push((Date.now() - tp) / 1000 * PEDACO / (p.fim - p.ini));
      const seg = (Date.now() - t0) / 1000;
      log(`   pedaço ${p.k + 1}/${pedacos.length} pronto (${feitos}/${faltam.length}, ${seg.toFixed(0)} s, faltam ~${(seg / feitos * (faltam.length - feitos)).toFixed(0)} s)`);
    }
  });
  if (tempos.length) anotarMedida({ sPedaco: +(tempos.reduce((a, b) => a + b, 0) / tempos.length).toFixed(2) });
}

// ------------------------------------------------------------------ 2. base.mp4 (só imagem)
if (!baseOk || faltam.length) {
  log('2/3 Montando o vídeo base...');
  const tb = Date.now();
  const cod = codificar(['-framerate', String(FPS), '-i', path.join(DIR_R, '%06d.jpg'), '-frames:v', String(N_FINAL)], ['-r', String(FPS), '-an'], ARQ_BASE);
  log('   codificado com', cod);
  fs.writeFileSync(path.join(TRAB, 'base.json'), JSON.stringify({ hash: hBase }));
  anotarMedida({ sBasePorMin: +((Date.now() - tb) / 1000 / Math.max(0.1, DUR / 60)).toFixed(2) });
}

// ------------------------------------------------------------------ 3. acabamento (editar.mjs): narração, legenda, música, sons
const final = {
  video: 'trabalho/base.mp4',
  marca: CFG.marca || undefined, // logo e vinhetas da marca (motormarca.mjs)
  orientacao: HORIZONTAL ? 'horizontal' : 'vertical',
  saida: CFG.saida || 'video_editado.mp4',
  narracao: NARR || undefined,
  narracaoInicio: NARR_INI,
  palavras: CFG.palavras, // outro arquivo de palavras no lugar do palavras.json (ex.: narração com pausas abertas)
  correcoes: CFG.correcoes || {},
  musica: CFG.musica ?? ES.musica ?? false,
  musicaSemente: CFG.musicaSemente, // outra versão da música (sem o campo: sorteio pela pasta do vídeo)
  musicaInicio: CFG.musicaInicio, // música da biblioteca do usuário: de que segundo começar
  musicaVolume: CFG.musicaVolume || (NARR ? { normal: 0.3, narrando: 0.1 } : { normal: 0.4, narrando: 0.4 }),
  carimbos: CFG.carimbos || [],
  carimboY: CFG.carimboY,
  zooms: CFG.zooms || [], // punch-in sem texto [{ t, zoom }] (editar.mjs; a webcam entra depois do zoom e não treme)
  legenda: LEG_ATIVA ? { ...LEG_CFG } : false,
  sons,
  volumeEfeitos: CFG.volumeEfeitos, // volume geral dos efeitos (padrão 0.55); cada som também aceita "vol"
  musicaHumor: CFG.musicaHumor, musicaSilencio: CFG.musicaSilencio, // música que acompanha o momento
  ambiente: CFG.ambiente, eco: CFG.eco, // som do lugar e eco (motor\efeitos.mjs)
  compressor: CFG.compressor ?? !NARR,
  zoomInicio: CFG.zoomInicio ?? false,
  whooshInicio: CFG.whooshInicio ?? false,
  webcam: CFG.webcam, // webcam por cima (editar.mjs); sem o campo, vale a do pedido.json
  audioEditor: CFG.audioEditor || undefined,
};
fs.writeFileSync(path.join(TRAB, 'edicao-final.json'), JSON.stringify(final, null, 1));
log('3/3 Música, efeitos sonoros' + (NARR ? ', narração e legenda' : '') + '...');
const tAcab = Date.now();
const r = spawnSync(process.execPath, [path.join(MOTOR, 'editar.mjs'), '--pasta', PASTA, '--config', 'trabalho/edicao-final.json'], { stdio: 'inherit' });
if (r.status === 0) anotarMedida({ sAcabPorMin: +((Date.now() - tAcab) / 1000 / Math.max(0.1, DUR / 60)).toFixed(2) });
process.exit(r.status ?? 1);

// ------------------------------------------------------------------ navegador com placa de vídeo (Edge -> Chrome -> Chromium -> CPU)
async function abrirNavegador(pw) {
  const GPU = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-gpu-vsync', '--disable-frame-rate-limit'];
  const COMUNS = ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--mute-audio'];
  const tentativas = ['msedge', 'chrome', undefined].map((channel) => ({ channel, args: [...GPU, ...COMUNS] }));
  tentativas.push({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...COMUNS], cpu: true });
  for (const t of tentativas) {
    let b;
    try {
      b = await pw.chromium.launch({ channel: t.channel, headless: true, args: t.args });
      const pg = await b.newPage();
      const placa = await pg.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'sem webgl'; const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); });
      await pg.close();
      if (t.cpu || !/swiftshader|llvmpipe|software|basic render|sem webgl/i.test(placa)) { log('   navegador:', t.channel || 'chromium', '|', placa); return b; }
      await b.close();
    } catch { try { await b?.close(); } catch { } }
  }
  throw new Error('não consegui abrir nenhum navegador');
}
