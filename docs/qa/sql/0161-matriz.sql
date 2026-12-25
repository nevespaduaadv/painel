-- Matriz de testes da 0161 (horas: aprovação pela origem da tarefa e cronômetro que vira tarefa).
-- Banco LOCAL e descartável, com perfis-teste-ficticios.sql aplicado. Tudo roda numa transação desfeita no fim.
-- ATENÇÃO: descreve a regra anterior à 0162 (tarefa aberta por OUTRA PESSOA entra aprovada). Só passa em banco SEM a 0162;
-- com a 0162 instalada, use docs/qa/sql/0162-matriz.sql.
-- Uso: psql -v ON_ERROR_STOP=1 -f docs/qa/sql/0161-matriz.sql   → termina com "MATRIZ 0161: tudo certo (N conferências)".
begin;
create temp table _r (n serial, caso text, ok boolean, obtido text) on commit drop;
grant all on _r to authenticated; grant usage on sequence _r_n_seq to authenticated;
create or replace function pg_temp.entra(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', p::text, true); perform set_config('request.jwt.claim.role', 'authenticated', true); end $$;
create or replace function pg_temp.confere(p_caso text, p_ok boolean, p_obtido text default null) returns void language sql as $$
  insert into _r (caso, ok, obtido) values (p_caso, coalesce(p_ok, false), p_obtido) $$;

-- pessoas fictícias: admin (1111/a111), jurídico (4444/a444), acordos (3333/a333)
-- tarefas: T1 aberta pela admin para o jurídico; T2 aberta pelo próprio jurídico; T3 do jurídico, para cancelar
select pg_temp.entra('11111111-1111-1111-1111-111111111111');
insert into public.tarefas (id, titulo, responsavel_id, nucleo, prazo) values ('00000000-0000-4000-8000-0000000000a1', 'T1 aberta pela admin', 'a4444444-4444-4444-4444-444444444444', 'juridico', current_date);
insert into public.tarefas (id, titulo, responsavel_id, nucleo, prazo) values ('00000000-0000-4000-8000-0000000000a4', 'T4 da admin para si', 'a1111111-1111-1111-1111-111111111111', 'socios', current_date);
insert into public.agenda_eventos (id, titulo, inicio, fim, colaborador_id, origem) values ('00000000-0000-4000-8000-0000000000e1', 'Reunião marcada pela admin', now(), now() + interval '1 hour', 'a4444444-4444-4444-4444-444444444444', 'painel');
select pg_temp.entra('44444444-4444-4444-4444-444444444444');
insert into public.tarefas (id, titulo, responsavel_id, nucleo, prazo) values ('00000000-0000-4000-8000-0000000000a2', 'T2 aberta pelo próprio', 'a4444444-4444-4444-4444-444444444444', 'juridico', current_date);
insert into public.tarefas (id, titulo, responsavel_id, nucleo, prazo) values ('00000000-0000-4000-8000-0000000000a3', 'T3 do próprio, a cancelar', 'a4444444-4444-4444-4444-444444444444', 'juridico', current_date);
insert into public.agenda_eventos (id, titulo, inicio, fim, colaborador_id, origem) values ('00000000-0000-4000-8000-0000000000e2', 'Compromisso do próprio', now(), now() + interval '1 hour', 'a4444444-4444-4444-4444-444444444444', 'painel');
reset role;
select set_config('request.jwt.claim.sub', '', true);
insert into public.agenda_eventos (id, titulo, inicio, fim, colaborador_id, origem, google_event_id, google_calendar_id) values ('00000000-0000-4000-8000-0000000000e3', 'Evento vindo do Google', now(), now() + interval '1 hour', 'a4444444-4444-4444-4444-444444444444', 'google', 'g1', 'cal1');
-- lançamento ANTIGO (anterior à regra): pendente, sem fila_em, na tarefa do próprio
select set_config('np.ts_sistema', '1', true);
insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id, status) values ('00000000-0000-4000-8000-0000000000b0', 'a4444444-4444-4444-4444-444444444444', current_date - 5, 1, '00000000-0000-4000-8000-0000000000a2', 'pendente');
select set_config('np.ts_sistema', '', true);

-- ===== como o jurídico (não gere horas) =====
select pg_temp.entra('44444444-4444-4444-4444-444444444444');
set local role authenticated;

-- A. tarefa aberta por outra pessoa → aprovado na hora
insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-0000000000b1', 'a4444444-4444-4444-4444-444444444444', current_date, 1.5, '00000000-0000-4000-8000-0000000000a1');
select pg_temp.confere('A. tarefa aberta por outra pessoa entra aprovada', status = 'aprovado' and aprovado_em is not null and aprovado_por is null and obs_gestor like 'Aprovado automaticamente%', status || ' / ' || coalesce(obs_gestor, '-')) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b1';

-- B. tarefa aberta pela própria pessoa → aguardando (mesmo pedindo "aprovado")
insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id, status, aprovado_em) values ('00000000-0000-4000-8000-0000000000b2', 'a4444444-4444-4444-4444-444444444444', current_date, 1, '00000000-0000-4000-8000-0000000000a2', 'aprovado', now());
insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-0000000000b3', 'a4444444-4444-4444-4444-444444444444', current_date, 2, '00000000-0000-4000-8000-0000000000a2');
select pg_temp.confere('B. tarefa aberta pela própria pessoa entra aguardando, mesmo pedindo aprovado', bool_and(status = 'aguardando' and aprovado_em is null and fila_em is null), string_agg(status, ',')) from public.apontamentos_horas where id in ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000b3');

-- L. a pessoa não muda a própria situação
update public.apontamentos_horas set status = 'aprovado' where id = '00000000-0000-4000-8000-0000000000b2';
select pg_temp.confere('L. a pessoa não consegue aprovar o próprio lançamento', status = 'aguardando', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b2';

-- C. concluir a tarefa leva tudo para a fila, de uma vez; o antigo fica como estava
update public.tarefas set status = 'concluida' where id = '00000000-0000-4000-8000-0000000000a2';
select pg_temp.confere('C. concluída a tarefa, os dois lançamentos vão para a fila', bool_and(status = 'pendente' and fila_em is not null), string_agg(status, ',')) from public.apontamentos_horas where id in ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000b3');
select pg_temp.confere('C. lançamento antigo não muda com a conclusão', status = 'pendente' and fila_em is null, status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b0';
-- hora lançada depois, com a tarefa já concluída → direto na fila
insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-0000000000b4', 'a4444444-4444-4444-4444-444444444444', current_date, 0.5, '00000000-0000-4000-8000-0000000000a2');
select pg_temp.confere('C. hora lançada em tarefa própria já concluída vai direto para a fila', status = 'pendente', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b4';

-- D. reabrir antes da aprovação: voltam a aguardar; o antigo e o lançado depois da conclusão ficam na fila
update public.tarefas set status = 'aberta' where id = '00000000-0000-4000-8000-0000000000a2';
select pg_temp.confere('D. reaberta a tarefa, o que entrou pela conclusão volta a aguardar', bool_and(status = 'aguardando' and fila_em is null), string_agg(status, ',')) from public.apontamentos_horas where id in ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000b3');
select pg_temp.confere('D. lançamento antigo continua pendente na reabertura', status = 'pendente', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b0';
update public.tarefas set status = 'concluida' where id = '00000000-0000-4000-8000-0000000000a2';

-- F. cancelar também libera
insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-0000000000b5', 'a4444444-4444-4444-4444-444444444444', current_date, 1, '00000000-0000-4000-8000-0000000000a3');
update public.tarefas set status = 'cancelada' where id = '00000000-0000-4000-8000-0000000000a3';
select pg_temp.confere('F. cancelada a tarefa, as horas vão para a fila', status = 'pendente' and fila_em is not null, status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b5';

-- P. completar ou acertar um lançamento aprovado automaticamente não desfaz a aprovação
update public.apontamentos_horas set horas = 3, inicio = '09:00', fim = '12:00' where id = '00000000-0000-4000-8000-0000000000b1';
select pg_temp.confere('P. acertar o horário de um aprovado automaticamente mantém a aprovação', status = 'aprovado' and horas = 3 and obs_gestor like 'Aprovado automaticamente%', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b1';

-- M. trocar a tarefa refaz a situação
insert into public.apontamentos_horas (id, colaborador_id, data, horas) values ('00000000-0000-4000-8000-0000000000b6', 'a4444444-4444-4444-4444-444444444444', current_date, 1);
select pg_temp.confere('M. sem tarefa e sem compromisso entra pendente', status = 'pendente', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b6';
update public.apontamentos_horas set tarefa_id = '00000000-0000-4000-8000-0000000000a1' where id = '00000000-0000-4000-8000-0000000000b6';
select pg_temp.confere('M. ligar depois a uma tarefa aberta por outra pessoa aprova', status = 'aprovado', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b6';

-- I. compromissos
insert into public.apontamentos_horas (id, colaborador_id, data, horas, evento_id) values ('00000000-0000-4000-8000-0000000000c1', 'a4444444-4444-4444-4444-444444444444', current_date, 1, '00000000-0000-4000-8000-0000000000e1');
insert into public.apontamentos_horas (id, colaborador_id, data, horas, evento_id) values ('00000000-0000-4000-8000-0000000000c2', 'a4444444-4444-4444-4444-444444444444', current_date, 1, '00000000-0000-4000-8000-0000000000e2');
insert into public.apontamentos_horas (id, colaborador_id, data, horas, evento_id) values ('00000000-0000-4000-8000-0000000000c3', 'a4444444-4444-4444-4444-444444444444', current_date, 1, '00000000-0000-4000-8000-0000000000e3');
select pg_temp.confere('I. compromisso marcado por outra pessoa entra aprovado', status = 'aprovado' and obs_gestor like '%compromisso%', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000c1';
select pg_temp.confere('I. compromisso marcado pela própria pessoa entra pendente', status = 'pendente', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000c2';
select pg_temp.confere('I. compromisso vindo do Google entra pendente', status = 'pendente', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000c3';

-- G. cronômetro avulso vira tarefa em andamento da própria pessoa, e a hora aguarda a conclusão
select (public.ts_cronometro_iniciar()).colaborador_id is not null;
reset role; update public.ts_cronometros set inicio = now() - interval '22 minutes' where colaborador_id = 'a4444444-4444-4444-4444-444444444444'; set local role authenticated;
create temp table _g on commit drop as select * from public.ts_cronometro_parar();
select pg_temp.confere('G. cronômetro avulso: lançamento de 25 min (blocos de 5), aguardando, sem atividade "outro"', g.horas = 0.42 and g.status = 'aguardando' and g.tipo_atividade is null and g.tarefa_id is not null, g.horas || ' / ' || g.status || ' / ' || coalesce(g.tipo_atividade, 'null')) from _g g;
select pg_temp.confere('G. cronômetro avulso: tarefa em andamento, da própria pessoa, com prazo hoje', t.status = 'em_andamento' and t.responsavel_id = 'a4444444-4444-4444-4444-444444444444' and t.created_by = '44444444-4444-4444-4444-444444444444' and t.prazo = (now() at time zone 'America/Sao_Paulo')::date and t.titulo = 'Trabalho avulso (a detalhar)' and t.nucleo = 'juridico', t.status || ' / ' || t.titulo || ' / ' || coalesce(t.nucleo, '-')) from public.tarefas t join _g g on g.tarefa_id = t.id;
select pg_temp.confere('G. o cronômetro parou', not exists (select 1 from public.ts_cronometros where colaborador_id = 'a4444444-4444-4444-4444-444444444444'));
-- a pessoa completa os detalhes (o que a tela faz) e depois conclui
update public.tarefas set titulo = 'Análise de documentos' where id = (select tarefa_id from _g);
update public.apontamentos_horas set descricao = 'Análise de documentos — 20 documentos do cliente' where id = (select id from _g);
select pg_temp.confere('G. completar os detalhes não tira a hora de aguardando', status = 'aguardando', status) from public.apontamentos_horas where id = (select id from _g);
update public.tarefas set status = 'concluida' where id = (select tarefa_id from _g);
select pg_temp.confere('G. concluída a tarefa do cronômetro, a hora vai para a fila', status = 'pendente' and fila_em is not null, status) from public.apontamentos_horas where id = (select id from _g);

-- G2. cronômetro avulso com descrição: a tarefa nasce com ela
select (public.ts_cronometro_iniciar(p_descricao => 'Ligação do cliente')).colaborador_id is not null;
create temp table _g2 on commit drop as select * from public.ts_cronometro_parar();
select pg_temp.confere('G2. tarefa do cronômetro nasce com a descrição informada; mínimo de 5 minutos', t.titulo = 'Ligação do cliente' and g.horas = 0.08, t.titulo || ' / ' || g.horas) from _g2 g join public.tarefas t on t.id = g.tarefa_id;

-- H. cronômetro em tarefa aberta por outra pessoa: aprovado, sem "outro", sem criar tarefa
select (public.ts_cronometro_iniciar(p_tarefa => '00000000-0000-4000-8000-0000000000a1', p_evento => '00000000-0000-4000-8000-0000000000e2')).evento_id is null;
create temp table _h on commit drop as select * from public.ts_cronometro_parar();
select pg_temp.confere('H. cronômetro em tarefa de outra pessoa: aprovado, sem atividade "outro", compromisso ignorado', h.status = 'aprovado' and h.tipo_atividade is null and h.tarefa_id = '00000000-0000-4000-8000-0000000000a1' and h.evento_id is null, h.status || ' / ' || coalesce(h.tipo_atividade, 'null')) from _h h;

-- I2. cronômetro em compromisso: não cria tarefa; marcado por outra pessoa entra aprovado
select (public.ts_cronometro_iniciar(p_evento => '00000000-0000-4000-8000-0000000000e1', p_atividade => 'audiencia')).evento_id is not null;
create temp table _i on commit drop as select * from public.ts_cronometro_parar();
select pg_temp.confere('I2. cronômetro em compromisso de outra pessoa: aprovado, ligado ao compromisso, sem tarefa nova', i.status = 'aprovado' and i.evento_id = '00000000-0000-4000-8000-0000000000e1' and i.tarefa_id is null and i.tipo_atividade = 'audiencia', i.status || ' / ' || coalesce(i.tarefa_id::text, 'sem tarefa')) from _i i;

-- K. esquecido ligado por mais de 12 h: para sem gravar e sem criar tarefa
select (public.ts_cronometro_iniciar()).colaborador_id is not null;
reset role; update public.ts_cronometros set inicio = now() - interval '30 hours' where colaborador_id = 'a4444444-4444-4444-4444-444444444444'; set local role authenticated;
create temp table _k on commit drop as select count(*) as tarefas_antes from public.tarefas;
select pg_temp.confere('K. mais de 12 h: devolve vazio', (public.ts_cronometro_parar()).id is null);
select pg_temp.confere('K. mais de 12 h: nenhuma tarefa criada', (select count(*) from public.tarefas) = (select tarefas_antes from _k));

-- Q. visão: colunas novas, lidas como usuário comum
select pg_temp.confere('Q. v_apontamentos traz número da tarefa, quem abriu e o compromisso', count(*) filter (where tarefa_numero is not null and tarefa_aberta_por is not null) >= 1 and count(*) filter (where evento_titulo = 'Reunião marcada pela admin') >= 1, count(*)::text) from public.v_apontamentos;

-- R. o que é de outra pessoa continua invisível para quem não gere
select pg_temp.entra('33333333-3333-3333-3333-333333333333');
select pg_temp.confere('R. outra pessoa, sem gestão de horas, não vê estes lançamentos', (select count(*) from public.apontamentos_horas) = 0, (select count(*) from public.apontamentos_horas)::text);
select pg_temp.confere('R. e não aprova', not exists (select 1 from (select public.gere_horas() as g) x where g));

-- N. recorrência: vale quem abriu a primeira da série
reset role; select pg_temp.entra('11111111-1111-1111-1111-111111111111');
insert into public.tarefas (id, titulo, responsavel_id, nucleo, prazo, recorrencia) values ('00000000-0000-4000-8000-0000000000d1', 'Rotina diária aberta pela admin', 'a4444444-4444-4444-4444-444444444444', 'juridico', current_date, 'diaria');
select pg_temp.entra('44444444-4444-4444-4444-444444444444'); set local role authenticated;
update public.tarefas set status = 'concluida' where id = '00000000-0000-4000-8000-0000000000d1';
create temp table _n on commit drop as select id, created_by from public.tarefas where recorrencia_de = '00000000-0000-4000-8000-0000000000d1';
select pg_temp.confere('N. a próxima da série foi criada por quem concluiu', count(*) = 1 and bool_and(created_by = '44444444-4444-4444-4444-444444444444'), count(*)::text) from _n;
insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) select '00000000-0000-4000-8000-0000000000c9', 'a4444444-4444-4444-4444-444444444444', current_date, 1, id from _n;
select pg_temp.confere('N. hora na próxima da série entra aprovada (a série foi aberta por outra pessoa)', status = 'aprovado', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000c9';

-- ===== como a admin (gere horas) =====
reset role; select pg_temp.entra('11111111-1111-1111-1111-111111111111'); set local role authenticated;
-- O. quem gere também segue a regra na inclusão
insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-0000000000f1', 'a1111111-1111-1111-1111-111111111111', current_date, 1, '00000000-0000-4000-8000-0000000000a4');
select pg_temp.confere('O. quem gere horas, em tarefa própria, também aguarda a conclusão', status = 'aguardando', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000f1';
-- aprovar a fila de uma tarefa de uma vez (o que a tela faz: ts_aprovar com os lançamentos pendentes da tarefa)
select pg_temp.confere('E. gestão aprova de uma vez os lançamentos da tarefa concluída', public.ts_aprovar(array(select id from public.apontamentos_horas where tarefa_id = '00000000-0000-4000-8000-0000000000a2' and status = 'pendente'), 'aprovado') = 4);
select pg_temp.confere('E. ficam aprovados, com quem aprovou', bool_and(status = 'aprovado' and aprovado_por = '11111111-1111-1111-1111-111111111111'), string_agg(status, ',')) from public.apontamentos_horas where tarefa_id = '00000000-0000-4000-8000-0000000000a2';
-- gestão edita e aprova sem devolver
update public.apontamentos_horas set horas = 0.75, descricao = 'corrigido pela gestão' where id = '00000000-0000-4000-8000-0000000000b5';
select pg_temp.confere('E. gestão edita o lançamento sem tirá-lo da fila', status = 'pendente' and horas = 0.75, status || ' / ' || horas) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b5';
-- P2. o que a gestão aprovou à mão e a pessoa altera volta para a fila (regra antiga, mantida)
reset role; select pg_temp.entra('44444444-4444-4444-4444-444444444444'); set local role authenticated;
update public.apontamentos_horas set horas = 5 where id = '00000000-0000-4000-8000-0000000000b3';
select pg_temp.confere('P2. alterar as horas do que a gestão aprovou à mão devolve para a fila', status = 'pendente' and aprovado_por is null, status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b3';
reset role; select pg_temp.entra('11111111-1111-1111-1111-111111111111'); set local role authenticated;
select pg_temp.confere('P2. a gestão aprova de novo', public.ts_aprovar(array['00000000-0000-4000-8000-0000000000b3'::uuid], 'aprovado') = 1);
-- reabrir depois de aprovado não desfaz a aprovação
update public.tarefas set status = 'aberta' where id = '00000000-0000-4000-8000-0000000000a2';
select pg_temp.confere('D2. reabrir depois da aprovação não desfaz o que foi aprovado', bool_and(status = 'aprovado'), string_agg(status, ',')) from public.apontamentos_horas where tarefa_id = '00000000-0000-4000-8000-0000000000a2';

-- ===== resultado =====
reset role;
select n, case when ok then 'ok   ' else 'FALHA' end as r, caso, case when ok then '' else coalesce(obtido, '') end as obtido from _r order by n;
do $$ declare f int; t int; begin select count(*) filter (where not ok), count(*) into f, t from _r;
  if f > 0 then raise exception 'MATRIZ 0161: % falha(s) em % conferências', f, t; end if;
  raise notice 'MATRIZ 0161: tudo certo (% conferências)', t; end $$;
rollback;
