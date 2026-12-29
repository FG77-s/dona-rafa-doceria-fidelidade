import { getSupabase } from './supabase';
import type { RegistrationFields } from './validation';

export type RegisteredCard = {
  customer_id: string;
  card_id: string;
  card_number: string;
  qr_token: string;
  points_balance: number;
  /** Nome do titular, exibido no cartão no formato de pagamento. */
  customer_name?: string;
  /** Selos marcados no ciclo atual (0..4). */
  stamps?: number;
};

/** Estado devolvido ao marcar um selo (banco + sincronismo da Wallet). */
export type StampResult = {
  card_id: string;
  customer_id: string;
  card_number: string;
  qr_token: string;
  stamps: number;
  stamps_required: number;
  cycles_completed: number;
  cycle_closed: boolean;
  wallet: { updated: boolean; error?: string };
};

/** Erros conhecidos devolvidos pelas RPCs (mensagens em português do contrato). */
const FRIENDLY_ERRORS: Record<string, string> = {
  'consentimento LGPD obrigatório': 'É necessário aceitar a política de privacidade (LGPD).',
  'nome inválido': 'Informe seu nome completo.',
  'CPF inválido': 'CPF inválido. Confira os 11 dígitos.',
  'e-mail inválido': 'E-mail inválido.',
  'celular inválido': 'Celular inválido. Use DDD + número.',
  'CEP inválido': 'CEP inválido. Use o formato 00000-000.',
  'cliente já cadastrado para este CPF': 'Já existe um cartão cadastrado para este CPF.',
  'cliente já cadastrado para este e-mail': 'Já existe um cartão cadastrado para este e-mail.',
};

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function translateDbError(message: string | undefined, code?: string): string {
  if (!message) return 'Não foi possível concluir a operação. Tente novamente.';
  for (const [needle, friendly] of Object.entries(FRIENDLY_ERRORS)) {
    if (message.includes(needle)) return friendly;
  }
  if (code === '23505') return 'Registro já cadastrado.';
  return message;
}

export async function registerCustomer(fields: RegistrationFields): Promise<RegisteredCard> {
  const { data, error } = await getSupabase().rpc('register_customer', {
    p_full_name: fields.fullName.trim(),
    p_cpf: fields.cpf,
    p_email: fields.email.trim().toLowerCase(),
    p_phone: fields.phone,
    p_cep: fields.cep.trim(),
    p_consent: fields.consent,
  });

  if (error) {
    throw new ApiError(translateDbError(error.message, error.code), error.code);
  }
  return data as RegisteredCard;
}

export type PublicCard = {
  card_number: string;
  qr_token: string;
  status: 'active' | 'cancelled' | string;
  first_name: string;
  stamps: number;
  stamps_required: number;
  cycles_completed: number;
};

/**
 * Lê o cartão pelo QR token — sem login.
 *
 * O token é a credencial do cliente (o mesmo QR que o caixa escaneia). Devolve
 * apenas primeiro nome, número, selos e ciclos; nunca CPF, e-mail ou telefone.
 */
export async function fetchCardByToken(qrToken: string): Promise<PublicCard | null> {
  const { data, error } = await getSupabase().rpc('public_card_by_token', {
    p_qr_token: qrToken,
  });
  if (error) throw new ApiError(translateDbError(error.message, error.code), error.code);
  return (data as PublicCard | null) ?? null;
}

export async function fetchActiveRewards(): Promise<
  Array<{ id: string; name: string; description: string | null; points_cost: number }>
> {
  const { data, error } = await getSupabase().rpc('list_active_rewards');
  if (error) throw new ApiError(translateDbError(error.message, error.code), error.code);
  return (data ?? []) as Array<{ id: string; name: string; description: string | null; points_cost: number }>;
}

export type PurchaseResult = {
  purchase_id: string;
  customer_id: string;
  amount_cents: number;
  points_awarded: number;
  points_balance: number;
  already_registered: boolean;
};

export async function registerPurchase(params: {
  qrToken: string;
  amountCents: number;
  idempotencyKey: string;
}): Promise<PurchaseResult> {
  const { data, error } = await getSupabase().rpc('admin_register_purchase', {
    p_qr_token: params.qrToken,
    p_amount_cents: params.amountCents,
    p_idempotency_key: params.idempotencyKey,
  });
  if (error) throw new ApiError(translateDbError(error.message, error.code), error.code);
  return data as PurchaseResult;
}

export async function fetchCustomerHistory(customerId: string): Promise<{
  customer_id: string;
  points_balance: number;
  entries: Array<{
    kind: string;
    at: string;
    points: number;
    amount_cents: number | null;
    status: string | null;
  }>;
}> {
  const { data, error } = await getSupabase().rpc('admin_list_customer_history', {
    p_customer_id: customerId,
  });
  if (error) throw new ApiError(translateDbError(error.message, error.code), error.code);
  return data as {
    customer_id: string;
    points_balance: number;
    entries: Array<{
      kind: string;
      at: string;
      points: number;
      amount_cents: number | null;
      status: string | null;
    }>;
  };
}

export type CustomerSummary = {
  id: string;
  full_name: string;
  cpf: string;
  email: string;
  phone: string;
  cep: string;
  points_balance: number;
  consent_at: string | null;
  created_at: string | null;
  card: {
    id: string;
    card_number: string;
    qr_token: string;
    status: string;
  };
};

export async function fetchCustomer(customerId: string): Promise<CustomerSummary> {
  const { data, error } = await getSupabase().rpc('admin_get_customer', {
    p_customer_id: customerId,
  });
  if (error) throw new ApiError(translateDbError(error.message, error.code), error.code);
  return data as CustomerSummary;
}

export type RedemptionResult = {
  redemption_id: string;
  customer_id: string;
  points_spent: number;
  points_balance: number;
  status: string;
  already_registered: boolean;
};

export async function redeemReward(params: {
  qrToken: string;
  rewardId: string;
  idempotencyKey: string;
}): Promise<RedemptionResult> {
  const { data, error } = await getSupabase().rpc('admin_redeem_reward', {
    p_qr_token: params.qrToken,
    p_reward_id: params.rewardId,
    p_idempotency_key: params.idempotencyKey,
  });
  if (error) throw new ApiError(translateDbError(error.message, error.code), error.code);
  return data as RedemptionResult;
}

export type WalletPass = {
  id: string;
  card_id: string;
  platform: 'google' | 'apple';
  external_id: string | null;
  status: 'pending' | 'issued' | 'revoked';
  issued_at: string | null;
  updated_at: string;
};

export async function fetchWalletPasses(cardId: string): Promise<WalletPass[]> {
  const { data, error } = await getSupabase()
    .from('wallet_passes')
    .select('*')
    .eq('card_id', cardId)
    .order('updated_at', { ascending: false });
  if (error) throw new ApiError(translateDbError(error.message, error.code), error.code);
  return (data ?? []) as WalletPass[];
}

export type WalletIssueResult = {
  platform: 'google' | 'apple';
  status: 'issued' | 'skipped' | 'error';
  external_id: string | null;
  save_url: string | null;
  message: string;
};

/**
 * Emite o cartão na carteira digital.
 *
 * Fluxo: a Edge Function `issue-card` roda como service_role, resolve o cartão
 * (RPC `wallet_issue_card`) e assina o JWT `savetowallet` com a chave privada da
 * service account. A chave nunca chega ao navegador — o front só recebe a
 * `save_url` pronta para o botão "Adicionar à carteira".
 *
 * Depois de obter a URL, o pass é registrado em `wallet_passes` pela RPC
 * `admin_issue_wallet_pass` (essa sim exige JWT de admin, e o front tem).
 */
export async function issueWalletPass(params: {
  customerId: string;
  platform: 'google' | 'apple';
}): Promise<WalletIssueResult> {
  const supabase = getSupabase();

  const { data, error } = await supabase.functions.invoke('issue-card', {
    body: { customer_id: params.customerId, platform: params.platform },
  });

  if (error) {
    throw new ApiError(translateFunctionError(error), 'functions_error');
  }

  const issued = (data ?? {}) as {
    card_id?: string;
    save_url?: string | null;
    external_id?: string | null;
    status?: string;
    message?: string;
    error?: string;
  };

  if (issued.error) {
    throw new ApiError(translateDbError(issued.error));
  }

  const saveUrl = issued.save_url ?? null;
  const externalId = issued.external_id ?? null;

  // Registro do pass (não bloqueia a entrega da URL se falhar)
  if (issued.card_id) {
    const { error: passError } = await supabase.rpc('admin_issue_wallet_pass', {
      p_card_id: issued.card_id,
      p_platform: params.platform,
      p_external_id: externalId,
    });
    if (passError && import.meta.env.DEV) {
      console.warn('[wallet] falha ao registrar pass:', passError.message);
    }
  }

  return {
    platform: params.platform,
    status: saveUrl ? 'issued' : 'skipped',
    external_id: externalId,
    save_url: saveUrl,
    message:
      issued.message ??
      (saveUrl
        ? 'Cartão pronto para adicionar à carteira.'
        : 'Carteira ainda não configurada para emissão.'),
  };
}

/**
 * Marca um selo no cartão do cliente e sincroniza a Google Wallet dele.
 *
 * Chamada pelo painel do admin depois que ele escaneia o QR do cartão. O
 * servidor avança o selo no banco e faz PATCH no objeto da Wallet — o cliente
 * vê o selo preencher no celular sem tocar em nada.
 */
export async function stampCard(params: {
  qrToken?: string;
  customerId?: string;
}): Promise<StampResult> {
  const supabase = getSupabase();

  const { data, error } = await supabase.functions.invoke('stamp-card', {
    body: {
      qr_token: params.qrToken,
      customer_id: params.customerId,
    },
  });

  if (error) {
    throw new ApiError(translateFunctionError(error), 'functions_error');
  }

  const res = (data ?? {}) as StampResult & { error?: string };
  if (res.error) throw new ApiError(translateDbError(res.error));

  return res;
}

function translateFunctionError(error: unknown): string {
  const message =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message: unknown }).message)
      : String(error);
  if (/rate limit|429/i.test(message)) return 'Muitas tentativas. Aguarde um instante.';
  if (/configuração do servidor ausente/i.test(message)) {
    return 'Emissão de carteira não configurada no servidor.';
  }
  return translateDbError(message);
}
