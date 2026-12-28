#!/usr/bin/env node
/**
 * Diagnostico da Loyalty Class do Google Wallet.
 *
 * Por que existe: a tela do Business Console mostra "algo deu errado" e nao
 * diz o campo. A API walletobjects devolve JSON com `field`, `reason` e
 * `message` por campo invalido. Este script chama a API e traduz.
 *
 * Uso:
 *   node scripts/wallet-diag.mjs --sa ./google-sa.json            # valida o rascunho local
 *   node scripts/wallet-diag.mjs --sa ./google-sa.json --push     # cria/atualiza a classe no Google
 *   node scripts/wallet-diag.mjs --sa ./google-sa.json --get      # le a classe que ja existe
 *
 * --sa aponta para o JSON da conta de servico (Google Cloud > IAM > Contas de
 * servico > Chaves > Adicionar chave > JSON). Sem a chave nao da para assinar
 * a chamada, porque a API exige OAuth2 de conta de servico.
 */
import { readFileSync, existsSync } from 'node:fs';
import { createSign } from 'node:crypto';

const API = 'https://walletobjects.googleapis.com/walletobjects/v1';
const SCOPE = 'https://www.googleapis.com/auth/wallet_object.issuer';

const ISSUER_ID = process.env.GOOGLE_WALLET_ISSUER_ID ?? '';
const SUFFIX = process.env.GOOGLE_WALLET_CLASS_SUFFIX ?? 'dona_rafa_fidelidade';
const LOGO_URL =
  process.env.WALLET_LOGO_URL ??
  'https://bhxopyenvzenwurnyekc.supabase.co/storage/v1/object/public/wallet-assets/logo-660.png';
const HERO_URL =
  process.env.WALLET_HERO_URL ??
  'https://bhxopyenvzenwurnyekc.supabase.co/storage/v1/object/public/wallet-assets/hero-1800x600.png';

// ---------- auth ----------
function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function getToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: SCOPE,
      aud: 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now,
    }),
  );
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  const jwt = `${header}.${claim}.${b64url(signer.sign(sa.private_key, 'base64'))}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`token ${res.status}: ${JSON.stringify(json)}`);
  return json.access_token;
}

// ---------- classe ----------
function buildClass() {
  return {
    id: `${ISSUER_ID}.${SUFFIX}`,
    issuerName: 'Dona Rafa Doceria',
    programName: 'Cartão Fidelidade',
    reviewStatus: 'UNDER_REVIEW',
    hexBackgroundColor: '#B05C28',
    countryCode: 'BR',
    programLogo: {
      sourceUri: { uri: LOGO_URL },
      contentDescription: {
        defaultValue: { language: 'pt-BR', value: 'Dona Rafa Doceria' },
      },
    },
    heroImage: {
      sourceUri: { uri: HERO_URL },
      contentDescription: {
        defaultValue: { language: 'pt-BR', value: 'Doces artesanais' },
      },
    },
    textModulesData: [
      { header: 'Programa', body: 'A cada compra você acumula doces pontos.' },
    ],
    linksModuleData: {
      uris: [{ uri: 'https://donarafadoceria.com.br', description: 'Site da doceria' }],
    },
    infoModuleData: {
      labelValueRows: [
        { columns: [{ label: 'Níveis', value: 'Doce, Confeiteiro' }] },
      ],
    },
  };
}

// ---------- validacao local antes de gastar request ----------
function preflight(cls) {
  const problems = [];
  if (!cls.issuerName?.trim()) problems.push('issuerName vazio');
  if (!cls.programName?.trim()) problems.push('programName vazio');
  if (!cls.id?.includes('.')) problems.push('id precisa ser <issuerId>.<suffix>');
  if (!/^#[0-9a-fA-F]{6}$/.test(cls.hexBackgroundColor ?? '')) {
    problems.push('hexBackgroundColor invalido (use #RRGGBB)');
  }
  if (!/^[A-Z]{2}$/.test(cls.countryCode ?? '')) problems.push('countryCode precisa ser ISO-3166 de 2 letras');
  for (const [name, img] of Object.entries({
    programLogo: cls.programLogo,
    heroImage: cls.heroImage,
  })) {
    const uri = img?.sourceUri?.uri ?? '';
    if (!uri) {
      problems.push(`${name}: sourceUri.uri vazio`);
      continue;
    }
    if (!/^https:\/\//.test(uri)) problems.push(`${name}: precisa ser https`);
    if (/imgbb\.com\/[^/]*$/.test(uri) || /\/album\//.test(uri)) {
      problems.push(`${name}: parece pagina do imgbb, nao arquivo direto (use i.ibb.co/...)`);
    }
    if (/\.(html?|php)(\?|$)/i.test(uri)) problems.push(`${name}: URL aponta para pagina, nao imagem`);
  }
  return problems;
}

// ---------- checagem HTTP da imagem ----------
async function checkImage(name, uri) {
  try {
    const res = await fetch(uri, { method: 'GET', redirect: 'follow' });
    const type = res.headers.get('content-type') ?? '';
    const len = Number(res.headers.get('content-length') ?? 0);
    const out = {
      name,
      status: res.status,
      contentType: type,
      bytes: len,
      ok: res.ok && type.startsWith('image/'),
    };
    if (!type.startsWith('image/')) {
      out.problem = `servidor devolveu "${type}" — o Wallet espera image/png ou image/jpeg`;
    } else if (len > 2 * 1024 * 1024) {
      out.problem = `${(len / 1024 / 1024).toFixed(2)} MB — acima do limite confortavel de 2 MB`;
    }
    return out;
  } catch (err) {
    return { name, ok: false, problem: `nao baixou: ${err.message}` };
  }
}

// ---------- traduz o erro da API ----------
const FIELD_HINTS = {
  'programLogo.sourceUri.uri': 'A imagem do logo nao baixou ou nao e imagem. Use URL direta terminando em .png.',
  'heroImage.sourceUri.uri': 'A imagem do hero nao baixou ou nao e imagem.',
  id: 'O Class ID precisa ser <issuerId>.<suffix>, e o issuerId deve ser o seu numero de emissor.',
  hexBackgroundColor: 'A cor precisa ser hex de 6 digitos, tipo #B05C28.',
  countryCode: 'O pais precisa ser codigo de 2 letras, tipo BR.',
  issuerName: 'O nome do emissor nao pode ficar vazio.',
  programName: 'O nome do programa nao pode ficar vazio.',
  reviewStatus: 'reviewStatus aceita apenas UNDER_REVIEW, APPROVED ou REJECTED.',
};

function explain(payload) {
  const err = payload?.error ?? payload;
  const lines = [];
  if (err?.message) lines.push(`mensagem: ${err.message}`);
  if (err?.status) lines.push(`status: ${err.status}`);
  for (const d of err?.details ?? []) {
    if (d.fieldViolations) {
      for (const v of d.fieldViolations) {
        const path = v.field?.replace(/^loyaltyClass\./, '') ?? '?';
        lines.push(`campo: ${path}`);
        lines.push(`  motivo: ${v.description}`);
        if (FIELD_HINTS[path]) lines.push(`  dica: ${FIELD_HINTS[path]}`);
      }
    }
    if (d.reason && !d.fieldViolations) lines.push(`motivo tecnico: ${d.reason}`);
  }
  return lines.length ? lines.join('\n') : JSON.stringify(payload, null, 2);
}

// ---------- main ----------
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(n);
const opt = (n) => {
  const i = argv.indexOf(n);
  return i >= 0 ? argv[i + 1] : undefined;
};

const saPath = opt('--sa');
if (!saPath) {
  console.error('falta --sa <arquivo.json da conta de servico>');
  process.exit(1);
}
if (!existsSync(saPath)) {
  console.error(`nao achei o arquivo: ${saPath}`);
  process.exit(1);
}
if (!ISSUER_ID) {
  console.error('defina GOOGLE_WALLET_ISSUER_ID (o numero do seu emissor, no topo do Business Console)');
  process.exit(1);
}

const sa = JSON.parse(readFileSync(saPath, 'utf8'));
const cls = buildClass();

console.log(`issuer  : ${ISSUER_ID}`);
console.log(`class   : ${cls.id}`);
console.log('');

console.log('=== 1. arquivos locais (pre-flight) ===');
const problems = preflight(cls);
if (problems.length === 0) {
  console.log('ok — nenhum problema estrutural');
} else {
  problems.forEach((p) => console.log(` ! ${p}`));
}
console.log('');

console.log('=== 2. imagens servidas por HTTP ===');
for (const [name, uri] of [
  ['programLogo', cls.programLogo?.sourceUri?.uri],
  ['heroImage', cls.heroImage?.sourceUri?.uri],
]) {
  const r = await checkImage(name, uri);
  console.log(`${r.ok ? 'ok' : 'ERRO'} ${name} → ${r.status ?? '-'} ${r.contentType ?? ''} ${r.bytes ? r.bytes.toLocaleString('pt-BR') + ' bytes' : ''}`);
  if (r.problem) console.log(`     ${r.problem}`);
  console.log(`     ${uri}`);
}
console.log('');

console.log('=== 3. autenticando na conta de servico ===');
let token;
try {
  token = await getToken(sa);
  console.log(`ok — token obtido para ${sa.client_email}`);
} catch (err) {
  console.log(`ERRO ${err.message}`);
  console.log('dica: confira se a conta de servico tem o papel "Emissor do Google Wallet" no Business Console > Usuarios.');
  process.exit(1);
}
console.log('');

const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };

if (flag('--get')) {
  console.log('=== 4. lendo a classe existente ===');
  const res = await fetch(`${API}/loyaltyClass/${encodeURIComponent(cls.id)}`, { headers });
  const json = await res.json();
  if (res.ok) {
    console.log(`ok — classe ${json.id} existe (reviewStatus: ${json.reviewStatus})`);
    console.log(JSON.stringify(json, null, 2).slice(0, 1200));
  } else {
    console.log('ERRO ao ler:');
    console.log(explain(json));
  }
  process.exit(0);
}

if (flag('--push')) {
  console.log('=== 4. criando/atualizando a classe no Google ===');
  const existing = await fetch(`${API}/loyaltyClass/${encodeURIComponent(cls.id)}`, { headers });
  if (existing.ok) {
    const url = `${API}/loyaltyClass/${encodeURIComponent(cls.id)}?updateMask=${encodeURIComponent('issuerName,programName,hexBackgroundColor,countryCode,programLogo,heroImage,textModulesData,linksModuleData,reviewStatus')}`;
    const res = await fetch(url, { method: 'PATCH', headers, body: JSON.stringify(cls) });
    const json = await res.json();
    if (res.ok) {
      console.log(`ok — classe atualizada (reviewStatus: ${json.reviewStatus})`);
    } else {
      console.log('ERRO ao atualizar:');
      console.log(explain(json));
      process.exit(1);
    }
  } else {
    const res = await fetch(`${API}/loyaltyClass`, { method: 'POST', headers, body: JSON.stringify(cls) });
    const json = await res.json();
    if (res.ok) {
      console.log(`ok — classe criada: ${json.id} (reviewStatus: ${json.reviewStatus})`);
    } else {
      console.log('ERRO ao criar:');
      console.log(explain(json));
      process.exit(1);
    }
  }
  console.log('');
  console.log('proximo passo: node scripts/wallet-diag.mjs --sa <json> --get  para confirmar');
  process.exit(0);
}

console.log('=== 4. validando sem gravar (POST com dry run nao existe; use --push) ===');
console.log('sem --push e sem --get nada foi alterado.');
console.log('para descobrir o erro exato, rode com --push (cria) ou --get (le o que existe).');
