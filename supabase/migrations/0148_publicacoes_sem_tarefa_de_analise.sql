-- 0148 — Publicações: a análise fica só na aba Publicações (decisão da sócia em 07/12/2026: "Vai ficar na análise da aba
-- publicações, sempre"). A publicação continua sendo ligada ao processo pelo número e gerando o andamento interno; deixa de
-- abrir (ou engordar) a tarefa "Analisar publicação" na lista do responsável pelo processo. A fila é a própria aba, por dia
-- de chegada. Tarefas de prazo continuam nascendo pelo tratamento da publicação (Tratar publicação) e pela conferência de prazo.
-- Idempotente. Substitui a publicacao_vincular() da 0081.

create or replace function public.publicacao_vincular() returns trigger
language plpgsql security definer set search_path = public as $$
declare p public.processos%rowtype; a uuid; resumo text; dig text; rotulo text;
begin
  -- publicação já gravada (upsert do cron caindo no "on conflict"): nada a vincular de novo
  if tg_op = 'INSERT' and exists (select 1 from public.publicacoes where id = new.id) then return new; end if;
  dig := regexp_replace(coalesce(new.numero_processo,''), '\D', '', 'g');
  if new.processo_id is null and dig <> '' then
    select * into p from public.processos where regexp_replace(coalesce(numero_cnj,''), '\D', '', 'g') = dig limit 1;
    if found then new.processo_id := p.id; end if;
  end if;
  if new.processo_id is not null and new.andamento_id is null then
    if p.id is null or p.id <> new.processo_id then select * into p from public.processos where id = new.processo_id; end if;
    new.cliente_id := p.cliente_id;
    rotulo := coalesce(new.tipo_documento, new.tipo_comunicacao, 'Publicação');
    resumo := rotulo||' · '||coalesce(new.tribunal,'')||' · '||coalesce(new.orgao,'');
    insert into public.andamentos (processo_id, data, tipo, descricao, visivel_cliente, fonte, id_externo)
    values (new.processo_id, new.data_disponibilizacao, 'intimacao', resumo||E'\n'||left(coalesce(new.texto,''), 1500), false, 'djen', 'djen:'||new.id)
    on conflict do nothing returning id into a;
    new.andamento_id := a;
    -- sem tarefa de análise: new.tarefa_id fica como está (nulo) até alguém tratar a publicação
  end if;
  return new;
end $$;

select 'ok 0148' as resultado, (select count(*) from pg_proc where proname = 'publicacao_vincular') as funcao;

-- Reversão: reaplicar a publicacao_vincular() da 0081_djen_sem_tarefa_duplicada.sql.
