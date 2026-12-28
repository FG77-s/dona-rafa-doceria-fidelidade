-- ─────────────────────────────────────────────────────────────────
-- Chave de criptografia via Supabase Vault
--
-- Em Supabase hospedado o role `postgres` NÃO é superuser, então
-- `ALTER DATABASE ... SET app.settings.encryption_key = '...'` falha com
--   42501: permission denied to set parameter
-- GUCs com prefixo `app.` são reservados ao superuser pela plataforma.
--
-- Solução: guardar a chave no Vault (vault.create_secret) e lê-la de lá.
-- O GUC continua aceito como override para desenvolvimento local.
-- ─────────────────────────────────────────────────────────────────

-- 1. Semeia a chave no Vault se ainda não existir nenhuma.
do $$
declare
  k text;
  v_id uuid;
begin
  -- Já existe? (create_secret falharia com nome duplicado? não — nome não é único.
  -- Então checamos antes para sermos idempotentes.)
  select ds.id into v_id
    from vault.decrypted_secrets ds
   where ds.name = 'encryption_key'
   limit 1;

  if v_id is not null then
    return;
  end if;

  -- Preferência: reaproveita a chave do GUC se estiver disponível (local dev).
  k := nullif(current_setting('app.settings.encryption_key', true), '');

  if k is null then
    -- Gera 48 bytes aleatórios, base64 urlsafe, sem padding.
    k := translate(rtrim(encode(extensions.gen_random_bytes(48), 'base64'), '='), '+/', '-_');
  end if;

  perform vault.create_secret(
    k,
    'encryption_key',
    'Chave usada por private.hash_value / private.encrypt_value / private.decrypt_value'
  );
end;
$$;

-- 2. Leitura da chave: Vault primeiro, GUC como fallback.
create or replace function private.encryption_key()
returns text
language plpgsql
stable
security definer
set search_path = public, private, extensions, vault, pg_temp
as $$
declare
  k text;
begin
  -- Fonte primária: Vault (funciona em Supabase hospedado sem superuser).
  select ds.decrypted_secret into k
    from vault.decrypted_secrets ds
   where ds.name = 'encryption_key'
   order by ds.created_at
   limit 1;

  if k is not null and k <> '' then
    return k;
  end if;

  -- Fallback: GUC (útil em ambiente local onde podemos setá-lo).
  k := nullif(current_setting('app.settings.encryption_key', true), '');
  if k is not null and k <> '' then
    return k;
  end if;

  raise exception 'chave de criptografia não configurada (Vault: encryption_key)'
    using errcode = '55000',
          hint = 'Execute: select vault.create_secret(''<chave>'', ''encryption_key'');';
end;
$$;

comment on function private.encryption_key() is
  'Retorna a chave simétrica do Vault (nome: encryption_key), com fallback para o GUC app.settings.encryption_key.';
