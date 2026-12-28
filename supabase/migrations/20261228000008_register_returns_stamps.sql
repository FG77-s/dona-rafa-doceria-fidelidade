-- Migration 008: register_customer devolve nome e selos
--
-- O front precisa de `customer_name` e `stamps` para desenhar o cartão no
-- formato de pagamento e a tira de selos no fim do cadastro, sem uma segunda
-- chamada. Mantém o mesmo contrato anterior e só ADICIONA chaves — quem já
-- consome o JSON continua funcionando.

create or replace function public.register_customer(
  p_full_name text,
  p_cpf text,
  p_email text,
  p_phone text,
  p_cep text,
  p_consent boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, extensions, pg_temp
as $$
declare
  v_customer_id uuid;
  v_card public.loyalty_cards%rowtype;
  v_balance integer;
  v_name text;
  v_cpf_digits text;
  v_email_norm text;
  v_phone_digits text;
begin
  if not coalesce(p_consent, false) then
    raise exception 'consentimento LGPD obrigatório' using errcode = 'P0001';
  end if;

  v_name := trim(regexp_replace(coalesce(p_full_name, ''), '\s+', ' ', 'g'));
  if length(v_name) < 3 or position(' ' in v_name) = 0 then
    raise exception 'nome inválido' using errcode = 'P0001';
  end if;

  v_cpf_digits := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
  if not private.is_valid_cpf(v_cpf_digits) then
    raise exception 'CPF inválido' using errcode = 'P0001';
  end if;

  v_email_norm := lower(trim(coalesce(p_email, '')));
  if v_email_norm !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'e-mail inválido' using errcode = 'P0001';
  end if;

  v_phone_digits := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  if length(v_phone_digits) not in (10, 11) then
    raise exception 'celular inválido' using errcode = 'P0001';
  end if;

  insert into public.customers (
    full_name,
    cpf_hash,
    cpf_enc,
    email_hash,
    email_enc,
    phone_hash,
    phone_enc,
    cep,
    consent_at
  )
  values (
    v_name,
    private.hash_value(v_cpf_digits),
    private.encrypt_value(v_cpf_digits),
    private.hash_value(v_email_norm),
    private.encrypt_value(v_email_norm),
    private.hash_value(v_phone_digits),
    private.encrypt_value(v_phone_digits),
    regexp_replace(coalesce(p_cep, ''), '\D', '', 'g'),
    now()
  )
  returning id into v_customer_id;

  insert into public.loyalty_cards (customer_id, card_number, qr_token)
  values (v_customer_id, private.generate_card_number(), gen_random_uuid())
  returning * into v_card;

  select points_balance into v_balance from public.customers where id = v_customer_id;

  return jsonb_build_object(
    'customer_id', v_customer_id,
    'card_id', v_card.id,
    'card_number', v_card.card_number,
    'qr_token', v_card.qr_token,
    'points_balance', v_balance,
    'customer_name', v_name,
    'stamps', v_card.stamps,
    'stamps_required', 5
  );
end;
$$;

grant execute on function public.register_customer(text, text, text, text, text, boolean) to anon, authenticated;
