// =====================================================================================
// Soap — COFRE DE CHAVES API (Google AI Studio + Google Cloud TTS)
// Reutiliza o DPAPI do Windows (interface\youtube\cofre.mjs): nenhuma chave fica em texto puro.
// Rotas:
//   GET    /api/config/chaves                  status mascarado (nunca expõe chave completa)
//   POST   /api/config/chaves                  salva chaves no cofre DPAPI
//   POST   /api/config/chaves/testar           testa conexão real (ai-studio | cloud-tts)
//   DELETE /api/config/chaves/<prov>/apagar    remove credencial do cofre
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { RAIZ } from '../motor/dependencias.mjs';
import { criarCofre } from './youtube/cofre.mjs';

const PASTA_COFRE = path.join(RAIZ, 'projetos', 'dados-chaves');
const ARQ_COFRE = path.join(PASTA_COFRE, 'cofre-chaves.dat');
const ENTROPIA = 'Soap-ChavesAPI-v1';

export function mascararChave(chave) {
  const s = String(chave || '').trim();
  if (!s) return '';
  if (s.length <= 8) return '••••' + s.slice(-2);
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

function lerEnvGeminiWindows() {
  if (process.env.GEMINI_API_KEY?.trim()) return process.env.GEMINI_API_KEY.trim();
  if (process.platform !== 'win32') return '';
  try {
    const out = execFileSync('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-Command',
      '[System.Environment]::GetEnvironmentVariable("GEMINI_API_KEY","User")',
    ], { windowsHide: true, encoding: 'utf8', timeout: 3000 });
    return String(out || '').trim();
  } catch {
    return '';
  }
}

function validarServiceAccountJson(bruto) {
  let obj;
  try { obj = typeof bruto === 'string' ? JSON.parse(bruto) : bruto; }
  catch { throw new Error('JSON da conta de serviço inválido.'); }
  if (!obj || typeof obj !== 'object') throw new Error('JSON da conta de serviço inválido.');
  if (!obj.client_email || !obj.private_key) {
    throw new Error('O JSON da conta de serviço precisa conter "client_email" e "private_key".');
  }
  if (!String(obj.private_key).includes('BEGIN') || !String(obj.private_key).includes('PRIVATE KEY')) {
    throw new Error('Campo "private_key" inválido no JSON da conta de serviço.');
  }
  return {
    type: obj.type || 'service_account',
    project_id: String(obj.project_id || ''),
    client_email: String(obj.client_email),
    private_key: String(obj.private_key),
    token_uri: String(obj.token_uri || 'https://oauth2.googleapis.com/token'),
  };
}

const b64url = (v) => Buffer.from(v).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

export function criarGerenciadorChaves({ cofre = null, fetchImpl = fetch, lerEnvGemini = lerEnvGeminiWindows } = {}) {
  const cofreAtivo = cofre || (() => {
    fs.mkdirSync(PASTA_COFRE, { recursive: true });
    return criarCofre({ arquivo: ARQ_COFRE, area: 'Chaves API', entropia: ENTROPIA });
  })();

  let cacheSaToken = null; // { email, token, expiraEm }

  async function obterTokenServiceAccount(sa) {
    const agora = Math.floor(Date.now() / 1000);
    if (cacheSaToken && cacheSaToken.email === sa.client_email && cacheSaToken.expiraEm > agora + 60) {
      return cacheSaToken.token;
    }
    const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const payload = b64url(JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/cloud-platform',
      aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
      iat: agora,
      exp: agora + 3600,
    }));
    const assinatura = crypto
      .createSign('RSA-SHA256')
      .update(`${header}.${payload}`)
      .sign(sa.private_key, 'base64')
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

    const res = await fetchImpl(sa.token_uri || 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${header}.${payload}.${assinatura}`,
      }),
    });
    const dados = await res.json().catch(() => ({}));
    if (!res.ok || !dados.access_token) {
      throw new Error(dados.error_description || dados.error || `Falha OAuth2 da conta de serviço (HTTP ${res.status}).`);
    }
    cacheSaToken = { email: sa.client_email, token: dados.access_token, expiraEm: agora + Number(dados.expires_in || 3500) };
    return dados.access_token;
  }

  async function status() {
    const aiCofre = await cofreAtivo.ler('aiStudioKey');
    const aiEnv = !aiCofre ? lerEnvGemini() : '';
    const cloudTipo = (await cofreAtivo.ler('cloudTtsTipo')) || 'api_key';
    const cloudKey = await cofreAtivo.ler('cloudTtsKey');
    const cloudSa = await cofreAtivo.ler('cloudTtsSa');
    return {
      aiStudio: {
        configurada: Boolean(aiCofre || aiEnv),
        origem: aiCofre ? 'cofre' : (aiEnv ? 'ambiente' : 'nenhuma'),
        mascarada: mascararChave(aiCofre || aiEnv),
      },
      cloudTts: {
        configurada: cloudTipo === 'service_account' ? Boolean(cloudSa?.client_email) : Boolean(cloudKey),
        tipo: cloudTipo,
        mascarada: cloudTipo === 'service_account' ? (cloudSa?.client_email || '') : mascararChave(cloudKey),
        projeto: cloudSa?.project_id || '',
        temApiKey: Boolean(cloudKey),
        temServiceAccount: Boolean(cloudSa?.client_email),
      },
    };
  }

  async function salvar(d = {}) {
    if (d.aiStudioKey !== undefined) {
      const k = String(d.aiStudioKey || '').trim();
      if (k) await cofreAtivo.gravar('aiStudioKey', k);
      else await cofreAtivo.apagar('aiStudioKey');
    }
    if (d.cloudTtsTipo !== undefined) {
      const t = d.cloudTtsTipo === 'service_account' ? 'service_account' : 'api_key';
      await cofreAtivo.gravar('cloudTtsTipo', t);
    }
    if (d.cloudTtsKey !== undefined) {
      const k = String(d.cloudTtsKey || '').trim();
      if (k) await cofreAtivo.gravar('cloudTtsKey', k);
      else await cofreAtivo.apagar('cloudTtsKey');
    }
    if (d.cloudTtsSaJson !== undefined) {
      const raw = String(d.cloudTtsSaJson || '').trim();
      if (raw) {
        const sa = validarServiceAccountJson(raw);
        cacheSaToken = null;
        await cofreAtivo.gravar('cloudTtsSa', sa);
        if (d.cloudTtsTipo === undefined) await cofreAtivo.gravar('cloudTtsTipo', 'service_account');
      } else {
        cacheSaToken = null;
        await cofreAtivo.apagar('cloudTtsSa');
      }
    }
    return status();
  }

  async function apagar(provedor) {
    if (provedor === 'ai-studio') {
      await cofreAtivo.apagar('aiStudioKey');
      return status();
    }
    if (provedor === 'cloud-tts') {
      cacheSaToken = null;
      await cofreAtivo.apagar('cloudTtsKey');
      await cofreAtivo.apagar('cloudTtsSa');
      await cofreAtivo.apagar('cloudTtsTipo');
      return status();
    }
    throw new Error('Provedor inválido. Use "ai-studio" ou "cloud-tts".');
  }

  async function obterCredencial(provedor) {
    if (provedor === 'ai-studio') {
      const k = (await cofreAtivo.ler('aiStudioKey')) || lerEnvGemini();
      if (!k) throw new Error('Chave do Google AI Studio não configurada. Cadastre em Configurações.');
      return { tipo: 'api_key', apiKey: k };
    }
    if (provedor === 'cloud-tts') {
      const tipo = (await cofreAtivo.ler('cloudTtsTipo')) || 'api_key';
      if (tipo === 'service_account') {
        const sa = await cofreAtivo.ler('cloudTtsSa');
        if (!sa) throw new Error('Conta de serviço do Google Cloud TTS não configurada. Cadastre em Configurações.');
        const accessToken = await obterTokenServiceAccount(sa);
        return { tipo: 'service_account', accessToken, projectId: sa.project_id, clientEmail: sa.client_email };
      }
      const k = await cofreAtivo.ler('cloudTtsKey');
      if (!k) throw new Error('Chave API do Google Cloud TTS não configurada. Cadastre em Configurações.');
      return { tipo: 'api_key', apiKey: k };
    }
    throw new Error(`Provedor desconhecido: ${provedor}`);
  }

  async function testar(provedor) {
    if (provedor === 'ai-studio') {
      const cred = await obterCredencial('ai-studio');
      const res = await fetchImpl('https://generativelanguage.googleapis.com/v1beta/models?pageSize=5', {
        headers: { 'x-goog-api-key': cred.apiKey },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg = err?.error?.message || `HTTP ${res.status}`;
        throw new Error(`Google AI Studio recusou a chave: ${msg}`);
      }
      return { ok: true, provedor: 'ai-studio', mensagem: 'Conexão confirmada com o Google AI Studio (Gemini 3.8 TTS pronto).' };
    }
    if (provedor === 'cloud-tts') {
      const cred = await obterCredencial('cloud-tts');
      const url = cred.tipo === 'api_key'
        ? `https://texttospeech.googleapis.com/v1/voices?languageCode=pt-BR&key=${encodeURIComponent(cred.apiKey)}`
        : 'https://texttospeech.googleapis.com/v1/voices?languageCode=pt-BR';
      const headers = cred.tipo === 'service_account' ? { Authorization: `Bearer ${cred.accessToken}` } : {};
      const res = await fetchImpl(url, { headers });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg = err?.error?.message || `HTTP ${res.status}`;
        if (res.status === 403 && /billing|disabled|not been used/i.test(msg)) {
          throw new Error(`Google Cloud TTS bloqueado: verifique se a API texttospeech.googleapis.com e o faturamento estão ativos no projeto (${msg}).`);
        }
        throw new Error(`Google Cloud TTS recusou a credencial: ${msg}`);
      }
      const dados = await res.json().catch(() => ({}));
      const chirp = (dados.voices || []).filter((v) => /Chirp3-HD/i.test(v.name)).length;
      return { ok: true, provedor: 'cloud-tts', vozesChirp: chirp, mensagem: `Conexão confirmada! ${chirp} vozes Chirp 3: HD em pt-BR disponíveis.` };
    }
    throw new Error('Provedor inválido. Use "ai-studio" ou "cloud-tts".');
  }

  async function rotas(req, res, rota, { json, lerCorpo }) {
    if (!rota.startsWith('/api/config/chaves')) return false;
    try {
      if (rota === '/api/config/chaves' && req.method === 'GET') {
        return json(res, 200, await status()), true;
      }
      if (rota === '/api/config/chaves' && req.method === 'POST') {
        const d = JSON.parse((await lerCorpo(req, 500_000)) || '{}');
        return json(res, 200, await salvar(d)), true;
      }
      if (rota === '/api/config/chaves/testar' && req.method === 'POST') {
        const d = JSON.parse((await lerCorpo(req, 20_000)) || '{}');
        return json(res, 200, await testar(d.provedor)), true;
      }
      const mDel = rota.match(/^\/api\/config\/chaves\/([^/]+)\/apagar$/);
      if (mDel && req.method === 'DELETE') {
        return json(res, 200, await apagar(decodeURIComponent(mDel[1]))), true;
      }
      return false;
    } catch (e) {
      return json(res, 400, { erro: e.message }), true;
    }
  }

  return { status, salvar, apagar, testar, obterCredencial, rotas };
}
