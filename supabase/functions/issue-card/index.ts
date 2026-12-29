// Edge Function: issue-card
// Wrapper fino sobre public.admin_issue_card.
// Gera payload para carteiras digitais:
// - Google Wallet: monta LoyaltyClass/LoyaltyObject (assinatura JWT feita com credenciais do servidor)
// - Apple Wallet: monta pass.json do .pkpass (assinatura via credenciais do servidor)
// Credenciais de servidor nunca vazam para o frontend.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.121.0';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const rateLimit = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000; // 1 minuto
const MAX_REQUESTS = 30; // 30 req/min por IP

function checkRateLimit(ip: string): { ok: boolean; remaining: number } {
  const now = Date.now();
  const entry = rateLimit.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimit.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return { ok: true, remaining: MAX_REQUESTS - 1 };
  }
  entry.count++;
  if (entry.count > MAX_REQUESTS) {
    return { ok: false, remaining: 0 };
  }
  return { ok: true, remaining: MAX_REQUESTS - entry.count };
}

// ---------------------------------------------------------------------------
// Assinatura JWT RS256 com a chave da service account (WebCrypto do Deno).
// O JWT de "Save to Google Wallet" tem formato próprio:
//   { iss, aud: "google", typ: "savetowallet", origins: [...], payload: {...} }
// e é assinado com a private_key RSA da service account em PEM PKCS#8.
// ---------------------------------------------------------------------------

function pemToPkcs8(pem: string): ArrayBuffer {
  const b64 = pem
    .replace(/\\r/g, '')
    .replace(/-----BEGIN [^-]+-----/g, '')
    .replace(/-----END [^-]+-----/g, '')
    .replace(/\s+/g, '');
  const raw = atob(b64);
  const buf = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) buf[i] = raw.charCodeAt(i);
  return buf.buffer;
}

function b64urlBytes(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlJson(obj: unknown): string {
  return b64urlBytes(new TextEncoder().encode(JSON.stringify(obj)));
}

async function signWalletJwt(payload: Record<string, unknown>, origins: string[]): Promise<string> {
  const saEmail = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_EMAIL') ?? '';
  const pemRaw = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY') ?? '';
  if (!saEmail || !pemRaw) {
    throw new Error('GOOGLE_SERVICE_ACCOUNT_EMAIL/PRIVATE_KEY ausentes no servidor');
  }
  // o secret costuma chegar com \n literais; normaliza quebras de linha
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
    aud: 'google',
    typ: 'savetowallet',
    iat: now,
    origins,
    payload,
  };

  const unsigned = `${b64urlJson(header)}.${b64urlJson(claims)}`;
  const sig = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsigned),
  );
  return `${unsigned}.${b64urlBytes(new Uint8Array(sig))}`;
}

async function buildGooglePayload(
  cardId: string,
  cardNumber: string,
  qrToken: string,
  customerName: string,
  origins: string[],
  stamps: number,
  cyclesCompleted: number,
) {
  const issuerId = Deno.env.get('GOOGLE_WALLET_ISSUER_ID') ?? '';
  const classId = Deno.env.get('GOOGLE_WALLET_CLASS_ID') ?? '';
  if (!issuerId || !classId) {
    throw new Error('configuração do Google Wallet ausente no servidor');
  }
  // o ID do objeto precisa carregar o prefixo do issuer: <issuerId>.<suffix>
  const objectId = `${issuerId}.loyalty-object-${cardId}`;

  const STAMPS_REQUIRED = 5;
  const base = (Deno.env.get('PUBLIC_BASE_URL') ?? 'https://proj-dona-rafa.vercel.app')
    .replace(/\/+$/, '');

  // A Google Wallet renderiza NO MÁXIMO uma imagem de módulo por objeto
  // (`imageModulesData`: "maximum number of these fields displayed is 1").
  // Enviar cinco selos separados — como era antes — fazia a Wallet exibir
  // apenas o primeiro e o cliente não via progresso nenhum.
  //
  // Solução: uma única imagem de largura total com os cinco círculos JÁ
  // compostos para o estado atual (`heroImage`). O progresso só tem seis
  // estados possíveis, então seis PNGs estáticos cobrem tudo: sem geração
  // em tempo real, sem custo por requisição, com cache do próprio Google.
  const ringState = Math.min(Math.max(stamps, 0), STAMPS_REQUIRED);
  const stampRing = {
    sourceUri: {
      uri: `${base}/wallet/stampring-${ringState}-1032x812.png`,
    },
    contentDescription: {
      defaultValue: {
        language: 'pt-BR',
        value: `Cartão de selos: ${ringState} de ${STAMPS_REQUIRED} selos marcados`,
      },
    },
  };

  const loyaltyObject = {
    id: objectId,
    classId,
    state: 'ACTIVE',
    accountId: cardNumber,
    accountName: customerName,
    // Campos nativos do template de loyalty: renderizam grandes no topo,
    // como o número e o titular de um cartão de crédito.
    loyaltyPoints: {
      label: 'Selos',
      balance: { string: `${stamps}/${STAMPS_REQUIRED}` },
    },
    textModulesData: [
      {
        id: 'titular',
        header: 'Titular',
        body: customerName,
      },
      {
        id: 'cartao',
        header: 'Cartão',
        body: cardNumber,
      },
      {
        id: 'selos',
        header: 'Selo a cada compra',
        body: `${stamps} de ${STAMPS_REQUIRED} selos${cyclesCompleted > 0 ? ` · ${cyclesCompleted} ciclo(s) completo(s)` : ''}`,
      },
    ],
    heroImage: stampRing,
    linksModuleData: {
      uris: [
        {
          // Botão "Ver meu cartão" na Wallet. Abre a versão web do cartão.
          // URL de caminho real (sem `#`): o app da Wallet abre isso como link
          // externo no navegador, e fragmentos de hash se perdem na passagem.
          uri: `${base}/c/${qrToken}`,
          description: 'Ver meu cartão',
        },
      ],
    },
    // QR do cartão — lido pelo app do admin para marcar o selo.
    barcode: {
      type: 'QR_CODE',
      value: qrToken,
      alternateText: cardNumber,
    },
    hexBackgroundColor: '#5E1F36',
  };

  // JWT de "Adicionar ao Google Wallet" — assinado aqui, nunca no navegador.
  const jwt = await signWalletJwt({ loyaltyObjects: [loyaltyObject] }, origins);

  return {
    issuerId,
    classId,
    objectId,
    loyaltyObject,
    saveUrl: `https://pay.google.com/gp/v/save/${jwt}`,
    jwt,
  };
}

function buildApplePayload(cardId: string, cardNumber: string, qrToken: string, customerName: string) {
  const passTypeId = Deno.env.get('APPLE_PASS_TYPE_ID') ?? '';
  const teamId = Deno.env.get('APPLE_TEAM_ID') ?? '';
  if (!passTypeId || !teamId) {
    throw new Error('configuração do Apple Wallet ausente no servidor');
  }
  // O .pkpass é assinado com o certificado da Apple e só pode ser empacotado no
  // servidor; até o certificado existir, devolvemos o payload + serial para o
  // front, sem saveUrl (nada para "adicionar à carteira" ainda).
  return {
    objectId: `card-${cardId}`,
    passTypeIdentifier: passTypeId,
    teamIdentifier: teamId,
    serialNumber: `card-${cardId}`,
    formatVersion: 1,
    organizationName: 'Dona Rafa Doceria',
    description: 'Cartão de fidelidade',
    logoText: 'Dona Rafa',
    foregroundColor: 'rgb(255,255,255)',
    backgroundColor: 'rgb(165,120,70)',
    couponCode: cardNumber,
    barcodes: [
      {
        message: qrToken,
        format: 'PKBarcodeFormatQR',
        messageEncoding: 'iso-8859-1',
        altText: qrToken,
      },
    ],
    primaryFields: [
      {
        key: 'card',
        label: 'Cartão',
        value: cardNumber,
      },
    ],
    secondaryFields: [
      {
        key: 'qr',
        label: 'QR Code',
        value: qrToken,
      },
    ],
  };
}

/**
 * Lista de origens confiáveis — fonte única de verdade.
 *
 * Alimenta tanto o header CORS quanto o claim `origins` do JWT `savetowallet`
 * (o Google rejeita o save se a origem não estiver no token). Manter uma
 * segunda leitura de ALLOWED_ORIGINS em outro ponto foi o bug original: CORS e
 * JWT podiam discordar.
 *
 * Vazio = modo permissivo (reflete o Origin da requisição). Serve para
 * desenvolvimento; em produção ALLOWED_ORIGINS deve estar preenchido.
 */
function allowedOrigins(envVar: 'ALLOWED_ORIGINS' | 'WALLET_ORIGINS' = 'ALLOWED_ORIGINS'): string[] {
  return (Deno.env.get(envVar) ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function resolveOrigin(req: Request): string {
  const allowed = allowedOrigins();
  const requestOrigin = (req.headers.get('origin') ?? '').replace(/\/+$/, '');

  if (allowed.length === 0) return requestOrigin || '*';
  if (requestOrigin && allowed.includes(requestOrigin)) return requestOrigin;
  // Origem desconhecida: devolve a primeira da lista. O navegador vai bloquear
  // a leitura da resposta (comportamento correto), mas o preflight e o erro
  // continuam legíveis no console — melhor que um '*' silencioso.
  return allowed[0];
}

function corsHeaders(req: Request): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': resolveOrigin(req),
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req);

  // CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: cors });
  }

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json', ...cors },
    });

  if (req.method !== 'POST') {
    return json({ error: 'método não permitido' }, 405);
  }

  const ip = req.headers.get('x-forwarded-for') ?? 'unknown';
  const limit = checkRateLimit(ip);
  if (!limit.ok) {
    return json({ error: 'limite de requisições excedido' }, 429);
  }

  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return json({ error: 'configuração do servidor ausente' }, 500);
  }

  let body: { customer_id: string; platform: 'google' | 'apple' };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'corpo da requisição inválido' }, 400);
  }

  const { customer_id, platform } = body;
  if (!customer_id || !platform) {
    return json({ error: 'customer_id e platform obrigatórios' }, 400);
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  // Emitir/recuperar o cartão via RPC exclusiva da service_role
  // (admin_issue_card exige JWT de usuário admin; a Edge Function roda como serviço)
  const { data: cardData, error: cardError } = await supabase.rpc('wallet_issue_card', {
    p_customer_id: customer_id,
  });

  if (cardError) {
    return json({ error: cardError.message }, 400);
  }

  const cardId = cardData.card_id as string;
  const cardNumber = cardData.card_number as string;
  const qrToken = cardData.qr_token as string;

  // Nome e estado dos selos numa consulta só
  const { data: customerData } = await supabase
    .from('customers')
    .select('full_name, points_balance, loyalty_cards(stamps, cycles_completed)')
    .eq('id', customer_id)
    .single();

  const cust = (customerData ?? {}) as {
    full_name?: string;
    points_balance?: number;
    loyalty_cards?: { stamps?: number; cycles_completed?: number } | Array<{ stamps?: number; cycles_completed?: number }>;
  };
  const customerName = cust.full_name ?? 'Cliente';

  const cardRel = Array.isArray(cust.loyalty_cards) ? cust.loyalty_cards[0] : cust.loyalty_cards;
  const stamps = typeof cardRel?.stamps === 'number' ? cardRel.stamps : 0;
  const cyclesCompleted = typeof cardRel?.cycles_completed === 'number' ? cardRel.cycles_completed : 0;

  // origins do JWT — allowlist do Google Wallet.
  //
  // WALLET_ORIGINS é separado de ALLOWED_ORIGINS de propósito: o Google exige
  // que o origin seja uma origem WEB. Quando o formulário roda dentro de um
  // WebView de APK/bancada o Origin é "null" ou vazio, e o save falharia se
  // usássemos o origin da requisição. Portanto:
  //   1) WALLET_ORIGINS explícito, se setado;
  //   2) senão, as origens web de ALLOWED_ORIGINS;
  //   3) senão, o domínio canônico.
  const walletConfigured = allowedOrigins('WALLET_ORIGINS');
  const origins = walletConfigured.length > 0
    ? walletConfigured
    : (allowedOrigins().length > 0
        ? allowedOrigins()
        : ['https://proj-dona-rafa.vercel.app']);

  let result: { objectId?: string; saveUrl?: string } & Record<string, unknown> = {};
  let saveUrl: string | null = null;
  try {
    if (platform === 'google') {
      const google = await buildGooglePayload(
        cardId, cardNumber, qrToken, customerName, origins, stamps, cyclesCompleted,
      );
      result = google;
      saveUrl = google.saveUrl ?? null;
    } else {
      // Apple permanece estruturado, mas pausado: sem certificado configurado,
      // a emissão é "skipped" (200) e não um erro 500 — o front não foi feito
      // para tratar falha de plataforma como falha de requisição.
      try {
        result = buildApplePayload(cardId, cardNumber, qrToken, customerName);
      } catch (appleErr) {
        if (!(appleErr instanceof Error) || !/Apple Wallet ausente/.test(appleErr.message)) {
          throw appleErr;
        }
        return json({
          card_id: cardId,
          card_number: cardNumber,
          qr_token: qrToken,
          platform,
          save_url: null,
          external_id: null,
          status: 'skipped',
          message: 'Apple Wallet ainda não configurado (certificado pendente).',
          payload: null,
        });
      }
    }
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : 'erro ao montar payload' },
      500,
    );
  }

  return json({
    card_id: cardId,
    card_number: cardNumber,
    qr_token: qrToken,
    platform,
    // Nível superior para o front consumir direto (mesmo nome da RPC/API)
    save_url: saveUrl,
    external_id: result.objectId ?? null,
    status: saveUrl ? 'issued' : 'skipped',
    message: saveUrl
      ? 'Cartão pronto para adicionar à carteira.'
      : 'Plataforma ainda não configurada para emissão.',
    payload: result,
  });
});
