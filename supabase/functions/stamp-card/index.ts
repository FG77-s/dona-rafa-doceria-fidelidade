// Edge Function: stamp-card
//
// Chamada pelo app do admin quando ele escaneia o QR do cartão do cliente.
// Faz três coisas numa transação lógica:
//   1. avança o selo no banco (wallet_stamp_card)
//   2. remonta o objeto do Google Wallet com o novo estado
//   3. faz PATCH no objeto via Wallet API para o cliente ver o selo marcar
//      no celular sem nenhuma ação dele
//
// Autenticação: exige JWT de admin do Supabase (o admin logado no painel).
// A service_role fica no servidor; o admin nunca a vê.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_METHODS = 'POST, OPTIONS';
const CORS_HEADERS = 'authorization, x-client-info, apikey, content-type';

function json(body: unknown, status = 200, origin?: string | null): Response {
  const headers: Record<string, string> = {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-methods': CORS_METHODS,
    'access-control-allow-headers': CORS_HEADERS,
    vary: 'Origin',
  };
  if (origin) headers['access-control-allow-origin'] = origin;
  return new Response(JSON.stringify(body), { status, headers });
}

function allowedOrigins(envVar: string): string[] {
  return (Deno.env.get(envVar) ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function resolveOrigin(req: Request): string | null {
  const list = allowedOrigins('ALLOWED_ORIGINS');
  const reqOrigin = (req.headers.get('origin') ?? '').replace(/\/+$/, '');
  if (list.length === 0) return reqOrigin || null;
  return list.includes(reqOrigin) ? reqOrigin : null;
}

function b64urlBytes(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlJson(obj: unknown): string {
  return b64urlBytes(new TextEncoder().encode(JSON.stringify(obj)));
}

function pemToPkcs8(pem: string): ArrayBuffer {
  const body = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\s+/g, '');
  const raw = atob(body);
  const buf = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) buf[i] = raw.charCodeAt(i);
  return buf.buffer;
}

/** Access token OAuth 2.0 da service account, escopo wallet_object. */
async function walletAccessToken(): Promise<string> {
  const saEmail = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_EMAIL') ?? '';
  const pemRaw = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY') ?? '';
  if (!saEmail || !pemRaw) {
    throw new Error('GOOGLE_SERVICE_ACCOUNT_EMAIL/PRIVATE_KEY ausentes no servidor');
  }
  const pem = pemRaw.replace(/\\n/g, '\n').replace(/\\r/g, '');
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToPkcs8(pem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );

  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT' };
  const claims = {
    iss: saEmail,
    scope: 'https://www.googleapis.com/auth/wallet_object.issuer',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  };
  const unsigned = `${b64urlJson(header)}.${b64urlJson(claims)}`;
  const sig = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsigned),
  );
  const assertion = `${unsigned}.${b64urlBytes(new Uint8Array(sig))}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!res.ok) {
    throw new Error(`falha ao obter access token do Google: ${res.status} ${await res.text()}`);
  }
  const data = await res.json() as { access_token?: string };
  if (!data.access_token) throw new Error('Google não devolveu access_token');
  return data.access_token;
}

interface StampResult {
  card_id: string;
  customer_id: string;
  card_number: string;
  qr_token: string;
  stamps: number;
  stamps_required: number;
  cycles_completed: number;
  cycle_closed: boolean;
}

Deno.serve(async (req: Request) => {
  const origin = resolveOrigin(req);
  if (req.method === 'OPTIONS') {
    return json(null, 204, origin ?? req.headers.get('origin'));
  }
  if (req.method !== 'POST') {
    return json({ error: 'método não permitido' }, 405, origin);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const issuerId = Deno.env.get('GOOGLE_WALLET_ISSUER_ID') ?? '';

  if (!supabaseUrl || !serviceKey || !anonKey) {
    return json({ error: 'configuração do Supabase ausente no servidor' }, 500, origin);
  }

  // --- 1. Autenticar o admin pelo JWT que o painel envia ---
  const auth = req.headers.get('authorization') ?? '';
  if (!auth.toLowerCase().startsWith('bearer ')) {
    return json({ error: 'token de autenticação ausente' }, 401, origin);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { authorization: auth } },
    auth: { persistSession: false },
  });

  const { data: isAdmin, error: adminError } = await userClient.rpc('is_admin');
  if (adminError || isAdmin !== true) {
    return json({ error: 'acesso negado' }, 403, origin);
  }

  // --- 2. Ler o corpo ---
  let body: { qr_token?: string; customer_id?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'corpo JSON inválido' }, 400, origin);
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  // Aceita qr_token (o QR que o admin escaneou) ou customer_id direto.
  let customerId = body.customer_id ?? '';
  if (!customerId) {
    const qrToken = (body.qr_token ?? '').trim();
    if (!qrToken) {
      return json({ error: 'qr_token ou customer_id obrigatório' }, 400, origin);
    }
    const { data: card, error: cardError } = await admin
      .from('loyalty_cards')
      .select('customer_id')
      .eq('qr_token', qrToken)
      .maybeSingle();
    if (cardError || !card) {
      return json({ error: 'QR Code inválido' }, 404, origin);
    }
    customerId = card.customer_id as string;
  }

  // --- 3. Avançar o selo ---
  const { data: stampData, error: stampError } = await admin.rpc('wallet_stamp_card', {
    p_customer_id: customerId,
  });
  if (stampError) {
    return json({ error: stampError.message }, 400, origin);
  }
  const state = stampData as StampResult;

  // --- 4. Atualizar o cartão na Google Wallet do cliente ---
  // Falha aqui NÃO desfaz o selo: o banco é a fonte da verdade, e o próximo
  // sincronismo (ou nova emissão) corrige. Devolvemos o aviso no payload.
  let wallet: { updated: boolean; error?: string } = { updated: false };
  if (issuerId) {
    try {
      const token = await walletAccessToken();
      const objectId = `${issuerId}.loyalty-object-${state.card_id}`;
      const base = (Deno.env.get('PUBLIC_BASE_URL') ?? 'https://proj-dona-rafa.vercel.app')
        .replace(/\/+$/, '');
      const required = state.stamps_required ?? 5;

      // Nome do titular para remontar o objeto no PATCH.
      const { data: cust } = await admin
        .from('customers')
        .select('full_name')
        .eq('id', state.customer_id)
        .single();
      const customerName = (cust?.full_name as string) ?? 'Cliente';

      // Uma imagem de largura total, com os cinco círculos já compostos para o
      // estado atual. A Wallet só renderiza uma imagem de módulo, então cinco
      // módulos separados sumiam (ver specs/003-premium-ux/research.md).
      const ringState = Math.min(Math.max(state.stamps, 0), required);
      const stampRing = {
        sourceUri: { uri: `${base}/wallet/stampring-${ringState}-1032x812.png` },
        contentDescription: {
          defaultValue: {
            language: 'pt-BR',
            value: `Cartão de selos: ${ringState} de ${required} selos marcados`,
          },
        },
      };

      const patch = {
        loyaltyPoints: {
          label: 'Selos',
          balance: { string: `${state.stamps}/${required}` },
        },
        textModulesData: [
          { id: 'titular', header: 'Titular', body: customerName },
          { id: 'cartao', header: 'Cartão', body: state.card_number },
          {
            id: 'selos',
            header: 'Selos',
            body: `${state.stamps} de ${required}${
              state.cycles_completed > 0
                ? ` · ${state.cycles_completed} ciclo(s) completo(s)`
                : ''
            }`,
          },
        ],
        heroImage: stampRing,
        // Reimpõe o link do cartão web a cada selo marcado: garante que os
        // objetos emitidos antes da rota `/c/<token>` migrem sozinhos, sem
        // precisar reemitir o cartão.
        linksModuleData: {
          uris: [
            {
              uri: `${base}/c/${state.qr_token}`,
              description: 'Ver meu cartão',
            },
          ],
        },
        barcode: {
          type: 'QR_CODE',
          value: state.qr_token,
          alternateText: state.card_number,
        },
      };

      // PATCH parcial com updateMask: só os campos alterados.
      const mask = Object.keys(patch).join(',');
      const res = await fetch(
        `https://walletobjects.googleapis.com/walletobjects/v1/loyaltyObject/${encodeURIComponent(objectId)}?updateMask=${encodeURIComponent(mask)}`,
        {
          method: 'PATCH',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify(patch),
        },
      );

      if (res.ok) {
        wallet = { updated: true };
      } else if (res.status === 404) {
        // Objeto ainda não existe no Google (cliente nunca salvou na Wallet).
        // Não é erro: o cartão será criado com os selos corretos na próxima emissão.
        wallet = { updated: false, error: 'cartão ainda não está na Wallet do cliente' };
      } else {
        wallet = { updated: false, error: `${res.status}: ${(await res.text()).slice(0, 300)}` };
      }
    } catch (err) {
      wallet = {
        updated: false,
        error: err instanceof Error ? err.message : 'falha ao atualizar a Wallet',
      };
    }
  }

  return json({ ...state, wallet }, 200, origin);
});
