-- 0137 · Título legível nas tarefas de análise de publicação (pedido da sócia, 01/12/2026). Idempotente.
-- O conector de intimações manda o tipo do ato como código ("decisao_interlocutoria", "sentenca"...). A tarefa passava a
-- aparecer como "Analisar publicação: decisao_interlocutoria · nº". Agora o código vira o nome do ato, nas novas e nas antigas.
-- Não muda prazo, responsável nem situação; só o texto do título.

create or replace function public.publicacao_tipo_rotulo(p text) returns text language sql immutable as $$
  select case lower(coalesce(p, ''))
    when 'decisao_interlocutoria' then 'Decisão interlocutória'
    when 'despacho' then 'Despacho'
    when 'sentenca' then 'Sentença'
    when 'acordao' then 'Acórdão'
    when 'audiencia_designada' then 'Audiência designada'
    when 'intimacao_prazo' then 'Intimação com prazo'
    when 'intimacao' then 'Intimação'
    when 'citacao' then 'Citação'
    when 'juntada' then 'Juntada'
    when 'publicacao' then 'Publicação'
    when 'baixa' then 'Baixa'
    when 'arquivamento' then 'Arquivamento'
    when 'outro' then 'Outro'
    when 'outros' then 'Outros'
    else p end
$$;

create or replace function public.tarefa_titulo_publicacao_tg() returns trigger language plpgsql as $$
declare cod text;
begin
  if new.titulo like 'Analisar publicação: %' then
    cod := substring(new.titulo from '^Analisar publicação: ([a-z_]+)( ·|$)');
    if cod is not null and public.publicacao_tipo_rotulo(cod) is distinct from cod then
      new.titulo := 'Analisar publicação: ' || public.publicacao_tipo_rotulo(cod) || substring(new.titulo from length('Analisar publicação: ' || cod) + 1);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists tarefa_titulo_publicacao on public.tarefas;
create trigger tarefa_titulo_publicacao before insert or update of titulo on public.tarefas
  for each row when (new.titulo like 'Analisar publicação: %') execute function public.tarefa_titulo_publicacao_tg();

-- as que já existem: sem disparar os gatilhos de histórico (seriam 183 registros "editada" sem valor)
begin;
set local session_replication_role = replica;
update public.tarefas t set titulo = 'Analisar publicação: ' || public.publicacao_tipo_rotulo(x.cod) || substring(t.titulo from length('Analisar publicação: ' || x.cod) + 1)
  from (select id, substring(titulo from '^Analisar publicação: ([a-z_]+)( ·|$)') cod from public.tarefas where titulo ~ '^Analisar publicação: [a-z_]+( ·|$)') x
 where x.id = t.id and public.publicacao_tipo_rotulo(x.cod) is distinct from x.cod;
set local session_replication_role = origin;
commit;

select 'ok 0137' as resultado;
-- PARA DESFAZER: drop trigger tarefa_titulo_publicacao on public.tarefas; drop function public.tarefa_titulo_publicacao_tg(); (os títulos já corrigidos ficam como estão)
