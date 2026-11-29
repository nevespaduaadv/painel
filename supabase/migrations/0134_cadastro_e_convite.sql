-- 0134 · Cadastrar pessoa e enviar o convite pelo próprio sistema (pedido da sócia, 29/11/2026). Idempotente.
--   O convite em si sai pela função de servidor "convite" (supabase/functions/convite), que só administradoras chamam.
--   A pessoa recebe o e-mail, clica no link e cria a própria senha: ninguém do escritório define ou vê a senha.
--   Aqui no banco:
--   A) pré-cadastro de cliente do portal: perfis_previstos ganha cliente_id; o perfil já nasce ligado à empresa.
--   B) pessoas_logins(): quando o convite foi enviado e se a pessoa já entrou (só administradoras), para a tela mostrar
--      "Convite enviado, ainda não entrou" e oferecer "Reenviar convite".

alter table public.perfis_previstos add column if not exists cliente_id text references public.clientes(id) on delete set null;

-- igual à 0058, mais o cliente_id do pré-cadastro (só quando o papel é cliente)
create or replace function public.criar_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
declare pv public.perfis_previstos; colab uuid;
begin
  select * into pv from public.perfis_previstos where lower(email) = lower(new.email);
  insert into public.perfis (id, email, nome, papel, acessos, cliente_id)
  values (new.id, new.email, coalesce(pv.nome, new.raw_user_meta_data->>'nome', split_part(new.email,'@',1)),
          case when pv.email is not null then pv.papel
               when not exists (select 1 from public.perfis where papel='admin') then 'admin' else 'pendente' end,
          coalesce(pv.acessos, '{}'),
          case when pv.papel = 'cliente' then pv.cliente_id end)
  on conflict (id) do nothing;
  if pv.email is not null then
    colab := coalesce(pv.colaborador_id, (select id from public.colaboradores c where lower(c.email) = lower(new.email) limit 1));
    if colab is not null then update public.colaboradores set perfil_id = new.id where id = colab and perfil_id is null; end if;
    update public.perfis_previstos set aplicado_em = now() where email = pv.email;
  end if;
  return new;
end $$;

create or replace function public.pessoas_logins() returns table (id uuid, email text, convidado_em timestamptz, confirmado_em timestamptz, ultimo_acesso timestamptz)
language sql stable security definer set search_path = public, auth as $$
  select u.id, u.email::text, u.invited_at, u.email_confirmed_at, u.last_sign_in_at
    from auth.users u
   where (select public.sou_admin())
$$;
revoke all on function public.pessoas_logins() from public, anon;
grant execute on function public.pessoas_logins() to authenticated;

select 'ok 0134' as resultado;

-- PARA DESFAZER
-- drop function if exists public.pessoas_logins();
-- reaplicar criar_perfil da 0058; alter table public.perfis_previstos drop column if exists cliente_id;
