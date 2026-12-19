import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { extrairFalasDoRoteiro } from '../../motor/roteiro-parser.mjs';
import { criarGerenciadorChaves, mascararChave } from '../chaves-api.mjs';
import { criarArmazemRoteiros } from '../roteiros-salvos.mjs';
import { criarCofre } from '../youtube/cofre.mjs';

function mkTempDir(prefixo) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefixo));
}

test('roteiro-parser extrai falas limpas e timestamps ignorando rubricas e hashtags', () => {
  const texto = `TÍTULO: Como entender a internet em menos de 2 minutos

ROTEIRO:
[0:00–0:03] Como entender a *internet* em menos de 2 minutos.
Na tela: Texto grande "A INTERNET EM MENOS DE 2 MINUTOS".

[0:03–0:09] Muita gente acha que a internet flutua na nuvem. Mas ela é bem física.
Na tela: Nuvem se desfazendo.

[0:09–0:15] A internet é uma rede gigante de computadores.

LEGENDA DO POST:
Você usa a internet todos os dias.

HASHTAGS:
#internet #tecnologia`;

  const r = extrairFalasDoRoteiro(texto);
  assert.equal(r.tituloSugerido, 'Como entender a internet em menos de 2 minutos');
  assert.equal(r.temTimestamps, true);
  assert.equal(r.duracaoTotal, 15);
  assert.equal(r.blocos.length, 3);
  assert.equal(r.blocos[0].inicio, 0);
  assert.equal(r.blocos[0].fim, 3);
  assert.equal(r.blocos[0].texto, 'Como entender a internet em menos de 2 minutos.');
  assert.equal(r.blocos[1].texto, 'Muita gente acha que a internet flutua na nuvem. Mas ela é bem física.');
  assert.ok(!r.textoFalado.includes('Na tela'));
  assert.ok(!r.textoFalado.includes('#internet'));
});

test('roteiro-parser trata texto livre sem timestamps', () => {
  const r = extrairFalasDoRoteiro('Primeira frase do vídeo.\nVisual: mapa mundi\nSegunda frase importante.');
  assert.equal(r.temTimestamps, false);
  assert.equal(r.blocos.length, 2);
  assert.equal(r.blocos[0].inicio, null);
  assert.equal(r.blocos[1].texto, 'Segunda frase importante.');
});

test('chaves-api mascara chaves, salva/apaga no cofre e testa AI Studio e Cloud TTS', async () => {
  assert.equal(mascararChave('AIzaSyABCDEF1234567890'), 'AIza••••7890');
  const dir = mkTempDir('soap-chaves-');
  try {
    const cofre = criarCofre({
      arquivo: path.join(dir, 'cofre.dat'),
      area: 'Teste',
      cifrar: async (b) => Buffer.from(b.toString('base64'), 'utf8'),
      decifrar: async (b) => Buffer.from(b.toString('utf8'), 'base64'),
    });

    const chamadas = [];
    const fetchMock = async (url, init = {}) => {
      chamadas.push({ url, init });
      if (url.includes('generativelanguage.googleapis.com')) {
        return { ok: true, status: 200, json: async () => ({ models: [] }) };
      }
      if (url.includes('oauth2.googleapis.com/token')) {
        return { ok: true, status: 200, json: async () => ({ access_token: 'tok-sa-123', expires_in: 3600 }) };
      }
      if (url.includes('texttospeech.googleapis.com')) {
        return { ok: true, status: 200, json: async () => ({ voices: [{ name: 'pt-BR-Chirp3-HD-Puck' }, { name: 'pt-BR-Chirp3-HD-Charon' }] }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    };

    const g = criarGerenciadorChaves({ cofre, fetchImpl: fetchMock, lerEnvGemini: () => '' });

    let st = await g.status();
    assert.equal(st.aiStudio.configurada, false);
    assert.equal(st.cloudTts.configurada, false);

    st = await g.salvar({ aiStudioKey: 'AIzaTestSecretKey9999' });
    assert.equal(st.aiStudio.configurada, true);
    assert.equal(st.aiStudio.origem, 'cofre');
    assert.equal(st.aiStudio.mascarada, 'AIza••••9999');
    assert.ok(!JSON.stringify(st).includes('AIzaTestSecretKey9999'));

    const tAi = await g.testar('ai-studio');
    assert.equal(tAi.ok, true);

    // Service Account JWT RS256 real com par de chaves sintético
    const { privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    const saJson = JSON.stringify({
      type: 'service_account',
      project_id: 'meu-proj-tts',
      client_email: 'tts@meu-proj-tts.iam.gserviceaccount.com',
      private_key: privateKey,
    });
    st = await g.salvar({ cloudTtsTipo: 'service_account', cloudTtsSaJson: saJson });
    assert.equal(st.cloudTts.configurada, true);
    assert.equal(st.cloudTts.tipo, 'service_account');
    assert.equal(st.cloudTts.projeto, 'meu-proj-tts');

    const tCloud = await g.testar('cloud-tts');
    assert.equal(tCloud.ok, true);
    assert.equal(tCloud.vozesChirp, 2);

    st = await g.apagar('ai-studio');
    assert.equal(st.aiStudio.configurada, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('roteiros-salvos executa CRUD completo com extração de falas', () => {
  const dir = mkTempDir('soap-roteiros-');
  try {
    const store = criarArmazemRoteiros({ pasta: dir });
    assert.deepEqual(store.listar(), []);

    const criado = store.salvar({
      titulo: 'Internet em 2 minutos',
      texto: '[0:00–0:03] Olá mundo.\nNa tela: texto\n[0:03–0:09] Segunda cena.',
      tipo: 'animado',
      duracao: '90',
    });
    assert.equal(criado.id, 'internet-em-2-minutos');
    assert.equal(criado.falasExtraidas.length, 2);
    assert.equal(criado.duracaoTimestamps, 9);

    const dup = store.salvar({ titulo: 'Internet em 2 minutos', texto: 'Outro roteiro.' });
    assert.equal(dup.id, 'internet-em-2-minutos-2');

    const lista = store.listar();
    assert.equal(lista.length, 2);

    const atualizado = store.salvar({ id: criado.id, titulo: 'Internet em 2 minutos (v2)', texto: '[0:00–0:05] Atualizado.' });
    assert.equal(atualizado.id, criado.id);
    assert.equal(atualizado.titulo, 'Internet em 2 minutos (v2)');

    assert.equal(store.apagar(criado.id), true);
    assert.equal(store.ler(criado.id), null);
    assert.equal(store.listar().length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
