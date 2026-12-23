-- Executar no Supabase Dashboard > SQL Editor
-- Projeto: bhxopyenvzenwurnyekc (Cartao Fidelidade, production)

-- 1. Criar usuário admin no Supabase Auth (mesmo UUID da tabela administrators)
-- Obs: execução no SQL Editor do Dashboard roda com privilégos de serviço.
insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  recovery_token
) values (
  '00000000-0000-0000-0000-000000000000',
  'ff7bb311-9ec3-40a0-bbdd-773fb19bd33a',
  'authenticated',
  'authenticated',
  'admin@dona-rafa.com.br',
  crypt('DonaRafa@2026', gen_salt('bf')),
  now(),
  '{"provider": "email", "providers": ["email"]}',
  '{"role": "owner"}',
  now(),
  now(),
  '',
  ''
);

-- 2. Verificar usuário criado
select id, email, email_confirmed_at is not null as confirmed
from auth.users
where email = 'admin@dona-rafa.com.br';

-- 3. Verificar admin na tabela de administradores
select id, email, role, active
from public.administrators
where id = 'ff7bb311-9ec3-40a0-bbdd-773fb19bd33a';
