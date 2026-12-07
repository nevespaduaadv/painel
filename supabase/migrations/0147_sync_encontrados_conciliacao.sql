-- 0147 — Processos encontrados (aba Monitoramento):
--   (1) processo que entra no sistema por QUALQUER caminho (tela, importação, carga) sai sozinho da lista de encontrados;
--   (2) o vínculo por nome passa a valer também para cliente ativo que não está no monitoramento, mas só quando um polo
--       inteiro do processo é exatamente o nome do cliente (sem risco de casar um nome dentro de outro) e o cliente é único.
-- Pedido da sócia em 06/12/2026. Idempotente. Depende de 0119 e 0119b.

-- (1a) varredura: marca como cadastrado o que já tem processo no sistema
create or replace function public.sync_encontrados_conciliar() returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  with p as (select distinct on (regexp_replace(coalesce(numero_cnj, ''), '[^0-9]', '', 'g')) id, cliente_id, regexp_replace(coalesce(numero_cnj, ''), '[^0-9]', '', 'g') as num
               from public.processos where length(regexp_replace(coalesce(numero_cnj, ''), '[^0-9]', '', 'g')) = 20 order by 3, created_at),
       u as (update public.sync_encontrados e set situacao = 'cadastrado', processo_id = p.id, cliente_id = coalesce(e.cliente_id, p.cliente_id), atualizado_em = now()
               from p where p.num = e.numero and e.situacao <> 'cadastrado' returning 1)
  select count(*) into n from u;
  return n;
end $$;

-- (1b) na hora em que o processo é criado ou tem o número corrigido
create or replace function public.sync_encontrado_cadastrado_tg() returns trigger language plpgsql security definer set search_path = public as $$
declare n text := regexp_replace(coalesce(new.numero_cnj, ''), '[^0-9]', '', 'g');
begin
  if length(n) = 20 then
    update public.sync_encontrados set situacao = 'cadastrado', processo_id = new.id, cliente_id = coalesce(cliente_id, new.cliente_id), atualizado_em = now()
     where numero = n and situacao <> 'cadastrado';
  end if;
  return new;
end $$;
drop trigger if exists processos_sync_encontrado on public.processos;
create trigger processos_sync_encontrado after insert or update of numero_cnj on public.processos for each row execute function public.sync_encontrado_cadastrado_tg();

-- (2) cliente pelo nome: primeiro o cliente monitorado cujo nome aparece num dos polos (regra da 0119b); se nenhum, o cliente ATIVO
--     cujo nome é exatamente um dos polos. Só devolve quando é um único.
create or replace function public.sync_cliente_por_nome(p_ativo text, p_passivo text) returns text language sql stable security definer set search_path = public as $$
  with alvo as (select ' ' || public.np_norm_nome(coalesce(p_ativo, '') || ' | ' || coalesce(p_passivo, '')) || ' ' as t,
                       trim(public.np_norm_nome(p_ativo)) as a, trim(public.np_norm_nome(p_passivo)) as p),
       c as (select distinct m.cliente_id from public.monitoramentos m join public.clientes cl on cl.id = m.cliente_id, alvo
              where (length(public.np_norm_nome(cl.nome)) >= 8 and alvo.t like '% ' || trim(public.np_norm_nome(cl.nome)) || ' %')
                 or (length(public.np_norm_nome(cl.nome_fantasia)) >= 8 and alvo.t like '% ' || trim(public.np_norm_nome(cl.nome_fantasia)) || ' %')),
       x as (select distinct cl.id from public.clientes cl, alvo
              where cl.status = 'ativo' and length(trim(public.np_norm_nome(cl.nome))) >= 8 and trim(public.np_norm_nome(cl.nome)) in (alvo.a, alvo.p))
  select case when (select count(*) from c) = 1 then (select cliente_id from c)
              when (select count(*) from c) = 0 and (select count(*) from x) = 1 then (select id from x) end $$;

revoke all on function public.sync_encontrados_conciliar(), public.sync_encontrado_cadastrado_tg(), public.sync_cliente_por_nome(text, text) from public, anon, authenticated;
do $g$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.sync_encontrados_conciliar(), public.sync_cliente_por_nome(text, text) to service_role;
  end if;
end $g$;

-- o que já está na lista: tira os cadastrados e tenta o cliente pelo nome (sem aviso: não mexe em monitoramentos)
select public.sync_encontrados_conciliar();
update public.sync_encontrados e set cliente_id = public.sync_cliente_por_nome(e.polo_ativo, e.polo_passivo), atualizado_em = now()
 where e.cliente_id is null and e.situacao = 'novo' and public.sync_cliente_por_nome(e.polo_ativo, e.polo_passivo) is not null;

-- rede de segurança para cargas feitas sem gatilho: uma varredura por dia, às 8h25 de Brasília
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'sync-encontrados-np';
    perform cron.schedule('sync-encontrados-np', '25 11 * * *', 'select public.sync_encontrados_conciliar()');
  end if;
end $$;

select 'ok 0147' as resultado, (select count(*) from public.sync_encontrados where situacao = 'novo') as a_decidir,
       (select count(*) from public.sync_encontrados where situacao = 'novo' and cliente_id is null) as sem_cliente;

-- Reversão: select cron.unschedule(jobid) from cron.job where jobname = 'sync-encontrados-np'; drop trigger processos_sync_encontrado on public.processos;
--   drop function public.sync_encontrado_cadastrado_tg(); drop function public.sync_encontrados_conciliar(); reaplicar a sync_cliente_por_nome da 0119b.
