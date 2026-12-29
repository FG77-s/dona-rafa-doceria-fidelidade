import { getSupabase, supabaseConfigured } from './supabase';

// Cliente único compartilhado com o resto do app (getSupabase / supabase.ts).
// Não criar uma segunda instância via createClient aqui: duas instâncias
// GoTrue no mesmo browser disparam "Multiple GoTrueClient instances" e podem
// produzir comportamento indefinido sob a mesma storage key.
export const supabase = supabaseConfigured ? getSupabase() : null;

export async function signInAdmin(email: string, password: string) {
  if (!supabase) throw new Error('Supabase não configurado');
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(traduzErroAuth(error.message));
  return data;
}

/** Traduz as mensagens de erro mais comuns do Supabase/GoTrue para português. */
function traduzErroAuth(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes('invalid login credentials') || m.includes('invalid credentials')) {
    return 'E-mail ou senha incorretos.';
  }
  if (m.includes('email not confirmed')) {
    return 'E-mail ainda não confirmado. Fale com o responsável pela conta.';
  }
  if (m.includes('too many requests') || m.includes('rate limit')) {
    return 'Muitas tentativas. Aguarde um minuto e tente de novo.';
  }
  if (m.includes('network') || m.includes('fetch') || m.includes('failed to fetch')) {
    return 'Sem conexão com o servidor. Verifique a internet e tente de novo.';
  }
  return 'Não foi possível entrar. Tente novamente.';
}

export async function signOutAdmin() {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function getAdminSession() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export async function isAdmin() {
  const session = await getAdminSession();
  return Boolean(session?.access_token);
}