-- Executar no SQL Editor do Supabase Dashboard (projeto bhxopyenvzenwurnyekc)
-- Passo 1: Criar usuário no Supabase Auth (via Dashboard > Authentication > Users > Add user)
--   Email: <seu-email-admin>
--   Senha: <sua-senha-forte>
--   Anote o UUID gerado

-- Passo 2: Inserir na tabela administrators (substitua <uuid-do-usuario> pelo UUID do passo 1)
INSERT INTO public.administrators (id, email, role, active)
VALUES ('<uuid-do-usuario>', '<seu-email-admin>', 'owner', true)
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  role = EXCLUDED.role,
  active = EXCLUDED.active;

-- Verificação
SELECT id, email, role, active FROM public.administrators;
