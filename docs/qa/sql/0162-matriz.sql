-- Matriz de testes da 0162 (Controladoria como cargo: aprova as horas e é a única que trata publicações).
-- Banco LOCAL e descartável, com perfis-teste-ficticios.sql aplicado e a 0162 instalada. Tudo roda numa transação desfeita no fim.
-- Uso: psql -v ON_ERROR_STOP=1 -f docs/qa/sql/0162-matriz.sql   → termina com "MATRIZ 0162: tudo certo (N conferências)".
-- (A 0161-matriz.sql descreve a regra anterior — tarefa aberta por outra pessoa entra aprovada — e só passa em banco sem a 0162.)
begin;
create temp table _r (n serial, caso text, ok boolean, obtido text) on commit drop;
grant all on _r to authenticated; grant usage on sequence _r_n_seq to authenticated;
create or replace function pg_temp.entra(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', p::text, true); perform set_config('request.jwt.claim.role', 'authenticated', true); end $$;
create or replace function pg_temp.confere(p_caso text, p_ok boolean, p_obtido text default null) returns void language sql as $$
  insert into _r (caso, ok, obtido) values (p_caso, coalesce(p_ok, false), p_obtido) $$;
-- chama uma função como a pessoa da sessão e devolve o código do erro ('' quando passa)
create or replace function pg_temp.tenta(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return ''; exception when others then return sqlstate; end $$;

-- pessoas fictícias: admin (1111/a111) · CONTROLADORIA = acordos (3333/a333), sem o acesso horas_gestao · jurídico (4444/a444, acesso juridico)
-- · colega (2222/a222, sem o Jurídico) · inativo (5555/a555)
update public.escritorio set dados = dados || jsonb_build_object('controladoria', 'a3333333-3333-3333-3333-333333333333') where id = 'responsaveis';
update public.escritorio set dados = dados || jsonb_build_object('conferencia_protocolo_id', 'a3333333-3333-3333-3333-333333333333', 'publicacoes_id', 'a3333333-3333-3333-3333-333333333333', 'cadastro_cliente_id', 'a4444444-4444-4444-4444-444444444444') where id = 'juridico';

-- tarefas do jurídico (a444), cada uma aberta por alguém diferente
select pg_temp.entra('33333333-3333-3333-3333-333333333333');
insert into public.tarefas (id, titulo, responsavel_id, nucleo, prazo) values ('00000000-0000-4000-8000-0000000000c1', 'TC aberta pela Controladoria', 'a4444444-4444-4444-4444-444444444444', 'juridico', current_date);
insert into public.tarefas (id, titulo, responsavel_id, nucleo, prazo) values ('00000000-0000-4000-8000-0000000000c2', 'TC2 da Controladoria para si', 'a3333333-3333-3333-3333-333333333333', 'acordos', current_date);
insert into public.tarefas (id, titulo, responsavel_id, nucleo, prazo, recorrencia) values ('00000000-0000-4000-8000-0000000000c3', 'Série aberta pela Controladoria', 'a4444444-4444-4444-4444-444444444444', 'juridico', current_date, 'semanal');
insert into public.agenda_eventos (id, titulo, inicio, fim, colaborador_id, origem) values ('00000000-0000-4000-8000-0000000000e1', 'Reunião marcada pela Controladoria', now(), now() + interval '1 hour', 'a4444444-4444-4444-4444-444444444444', 'painel');
select pg_temp.entra('11111111-1111-1111-1111-111111111111');
insert into public.tarefas (id, titulo, responsavel_id, nucleo, prazo) values ('00000000-0000-4000-8000-0000000000a1', 'TA aberta pela admin', 'a4444444-4444-4444-4444-444444444444', 'juridico', current_date);
insert into public.tarefas (id, titulo, responsavel_id, nucleo, prazo) values ('00000000-0000-4000-8000-0000000000a5', 'TA5 da admin para a Controladoria', 'a3333333-3333-3333-3333-333333333333', 'acordos', current_date);
insert into public.tarefas (id, titulo, responsavel_id, nucleo, prazo) values ('00000000-0000-4000-8000-0000000000a6', 'TA6 aberta pela admin (regra antiga)', 'a4444444-4444-4444-4444-444444444444', 'juridico', current_date);
insert into public.agenda_eventos (id, titulo, inicio, fim, colaborador_id, origem) values ('00000000-0000-4000-8000-0000000000e2', 'Reunião marcada pela admin', now(), now() + interval '1 hour', 'a4444444-4444-4444-4444-444444444444', 'painel');
select pg_temp.entra('22222222-2222-2222-2222-222222222222');
insert into public.tarefas (id, titulo, responsavel_id, nucleo, prazo) values ('00000000-0000-4000-8000-0000000000a2', 'TB aberta por um colega', 'a4444444-4444-4444-4444-444444444444', 'juridico', current_date);
select pg_temp.entra('44444444-4444-4444-4444-444444444444');
insert into public.tarefas (id, titulo, responsavel_id, nucleo, prazo) values ('00000000-0000-4000-8000-0000000000a3', 'TP aberta pelo próprio', 'a4444444-4444-4444-4444-444444444444', 'juridico', current_date);
insert into public.tarefas (id, titulo, responsavel_id, nucleo, prazo, recorrencia_de) values ('00000000-0000-4000-8000-0000000000c4', 'Série da Controladoria, ocorrência gerada na conclusão', 'a4444444-4444-4444-4444-444444444444', 'juridico', current_date + 7, '00000000-0000-4000-8000-0000000000c3');
reset role;
select set_config('request.jwt.claim.sub', '', true);
insert into public.tarefas (id, titulo, responsavel_id, nucleo, prazo) values ('00000000-0000-4000-8000-0000000000a4', 'TS criada pelo sistema, sem autor', 'a4444444-4444-4444-4444-444444444444', 'juridico', current_date);
update public.tarefas set created_by = null where id = '00000000-0000-4000-8000-0000000000a4';
insert into public.agenda_eventos (id, titulo, inicio, fim, colaborador_id, origem, google_event_id, google_calendar_id) values ('00000000-0000-4000-8000-0000000000e3', 'Evento vindo do Google', now(), now() + interval '1 hour', 'a4444444-4444-4444-4444-444444444444', 'google', 'g1', 'cal1');
select pg_temp.confere('0. preparo: cada tarefa ficou com o autor esperado',
  (select created_by from public.tarefas where id = '00000000-0000-4000-8000-0000000000c1') = '33333333-3333-3333-3333-333333333333'
  and (select created_by from public.tarefas where id = '00000000-0000-4000-8000-0000000000a1') = '11111111-1111-1111-1111-111111111111'
  and (select created_by from public.tarefas where id = '00000000-0000-4000-8000-0000000000a2') = '22222222-2222-2222-2222-222222222222'
  and (select created_by from public.tarefas where id = '00000000-0000-4000-8000-0000000000a3') = '44444444-4444-4444-4444-444444444444'
  and (select created_by from public.tarefas where id = '00000000-0000-4000-8000-0000000000a4') is null,
  (select string_agg(coalesce(left(created_by::text, 4), 'nulo'), ',' order by id) from public.tarefas where id::text like '00000000-0000-4000-8000-0000000000%'));
-- lançamentos anteriores à 0162, gravados sem passar pela regra: aprovado automático pela regra antiga, aprovado à mão e um na fila
select set_config('np.ts_sistema', '1', true);
insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id, status, aprovado_em, aprovado_por, obs_gestor) values
  ('00000000-0000-4000-8000-0000000000b8', 'a4444444-4444-4444-4444-444444444444', current_date - 2, 1, '00000000-0000-4000-8000-0000000000a6', 'aprovado', now(), null, 'Aprovado automaticamente: tarefa aberta por outra pessoa.'),
  ('00000000-0000-4000-8000-0000000000b9', 'a4444444-4444-4444-4444-444444444444', current_date - 2, 1, '00000000-0000-4000-8000-0000000000a6', 'aprovado', now(), '11111111-1111-1111-1111-111111111111', null),
  ('00000000-0000-4000-8000-0000000000b0', 'a4444444-4444-4444-4444-444444444444', current_date - 5, 1, '00000000-0000-4000-8000-0000000000a3', 'pendente', null, null, null);
select set_config('np.ts_sistema', '', true);
-- publicações fictícias: uma comum e uma do Monitoramento
insert into public.publicacoes (id, data_disponibilizacao, numero_processo, texto) values (990001, current_date, '0000001-11.2026.8.26.0001', 'Publicação comum de teste'), (990003, current_date, '0000003-33.2026.8.26.0001', 'Segunda publicação comum'), (-990002, current_date, '0000002-22.2026.8.26.0001', 'Movimentação do monitoramento');
update public.publicacoes set monitoramento = true where id = -990002;

-- =================== HORAS ===================
-- ===== como o jurídico (não gere horas) =====
select pg_temp.entra('44444444-4444-4444-4444-444444444444');
set local role authenticated;
select pg_temp.confere('H0. quem não é do cargo não gere horas nem é Controladoria', not public.gere_horas() and not public.sou_controladoria() and not public.pode_tratar_publicacao());

insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-0000000000b1', 'a4444444-4444-4444-4444-444444444444', current_date, 1.5, '00000000-0000-4000-8000-0000000000c1');
select pg_temp.confere('H1. tarefa aberta pela Controladoria entra aprovada', status = 'aprovado' and aprovado_em is not null and aprovado_por is null and obs_gestor = 'Aprovado automaticamente: tarefa aberta pela Controladoria.', status || ' / ' || coalesce(obs_gestor, '-')) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b1';

insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id, status, aprovado_em) values ('00000000-0000-4000-8000-0000000000b2', 'a4444444-4444-4444-4444-444444444444', current_date, 1, '00000000-0000-4000-8000-0000000000a1', 'aprovado', now());
select pg_temp.confere('H2. tarefa aberta pela administração aguarda a conclusão (mesmo pedindo aprovado)', status = 'aguardando' and aprovado_em is null and obs_gestor is null, status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b2';

insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-0000000000b3', 'a4444444-4444-4444-4444-444444444444', current_date, 1, '00000000-0000-4000-8000-0000000000a2');
select pg_temp.confere('H3. tarefa aberta por um colega aguarda a conclusão', status = 'aguardando', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b3';

insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-0000000000b4', 'a4444444-4444-4444-4444-444444444444', current_date, 1, '00000000-0000-4000-8000-0000000000a3');
select pg_temp.confere('H4. tarefa aberta pela própria pessoa aguarda a conclusão', status = 'aguardando', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b4';

insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-0000000000b5', 'a4444444-4444-4444-4444-444444444444', current_date, 1, '00000000-0000-4000-8000-0000000000a4');
select pg_temp.confere('H5. tarefa criada pelo sistema, sem autor, aguarda a conclusão', status = 'aguardando', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b5';

insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-0000000000b6', 'a4444444-4444-4444-4444-444444444444', current_date, 1, '00000000-0000-4000-8000-0000000000c4');
select pg_temp.confere('H6. série aberta pela Controladoria: ocorrência gerada por outra pessoa entra aprovada', status = 'aprovado', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b6';

-- concluir leva para a fila; reabrir devolve; o antigo não muda
update public.tarefas set status = 'concluida' where id = '00000000-0000-4000-8000-0000000000a1';
select pg_temp.confere('H7. concluída a tarefa da administração, a hora vai para a fila', status = 'pendente' and fila_em is not null, status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b2';
insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-0000000000b7', 'a4444444-4444-4444-4444-444444444444', current_date, 0.5, '00000000-0000-4000-8000-0000000000a1');
select pg_temp.confere('H7b. hora lançada com a tarefa já concluída entra direto na fila', status = 'pendente', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b7';
update public.tarefas set status = 'aberta' where id = '00000000-0000-4000-8000-0000000000a1';
select pg_temp.confere('H8. reaberta antes da aprovação, volta a aguardar', status = 'aguardando' and fila_em is null, status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b2';
update public.tarefas set status = 'concluida' where id = '00000000-0000-4000-8000-0000000000a3';
select pg_temp.confere('H9. lançamento anterior à regra não muda com a conclusão', status = 'pendente' and fila_em is null, status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b0';
select pg_temp.confere('H9b. a tarefa própria concluída leva a hora nova para a fila', status = 'pendente' and fila_em is not null, status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b4';

-- a pessoa não se aprova
update public.apontamentos_horas set status = 'aprovado', obs_gestor = 'eu mesmo' where id = '00000000-0000-4000-8000-0000000000b3';
select pg_temp.confere('H10. a pessoa não consegue aprovar o próprio lançamento', status = 'aguardando' and obs_gestor is null, status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b3';
select pg_temp.confere('H10b. nem pela função de aprovar', pg_temp.tenta($q$select public.ts_aprovar(array['00000000-0000-4000-8000-0000000000b3'::uuid], 'aprovado')$q$) <> '');

-- compromissos e avulso
insert into public.apontamentos_horas (id, colaborador_id, data, horas, evento_id) values ('00000000-0000-4000-8000-0000000000d1', 'a4444444-4444-4444-4444-444444444444', current_date, 1, '00000000-0000-4000-8000-0000000000e1');
insert into public.apontamentos_horas (id, colaborador_id, data, horas, evento_id) values ('00000000-0000-4000-8000-0000000000d2', 'a4444444-4444-4444-4444-444444444444', current_date, 1, '00000000-0000-4000-8000-0000000000e2');
insert into public.apontamentos_horas (id, colaborador_id, data, horas, evento_id) values ('00000000-0000-4000-8000-0000000000d3', 'a4444444-4444-4444-4444-444444444444', current_date, 1, '00000000-0000-4000-8000-0000000000e3');
insert into public.apontamentos_horas (id, colaborador_id, data, horas) values ('00000000-0000-4000-8000-0000000000d4', 'a4444444-4444-4444-4444-444444444444', current_date, 1);
select pg_temp.confere('H11. compromisso marcado pela Controladoria entra aprovado', status = 'aprovado' and obs_gestor = 'Aprovado automaticamente: compromisso marcado pela Controladoria.', status || ' / ' || coalesce(obs_gestor, '-')) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000d1';
select pg_temp.confere('H12. compromisso marcado pela administração vai para a fila', status = 'pendente', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000d2';
select pg_temp.confere('H13. compromisso vindo do Google vai para a fila', status = 'pendente', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000d3';
select pg_temp.confere('H14. sem tarefa e sem compromisso vai para a fila', status = 'pendente', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000d4';

-- alterar lançamento já aprovado
update public.apontamentos_horas set horas = 2 where id = '00000000-0000-4000-8000-0000000000b1';
select pg_temp.confere('H15. acertar hora aprovada pela regra atual não desfaz a aprovação', status = 'aprovado' and aprovado_em is not null, status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b1';
update public.apontamentos_horas set horas = 2 where id = '00000000-0000-4000-8000-0000000000b8';
select pg_temp.confere('H16. acertar hora aprovada pela regra ANTIGA passa a seguir a regra nova (aguarda a conclusão)', status = 'aguardando' and aprovado_em is null and obs_gestor is null, status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b8';
update public.apontamentos_horas set horas = 2 where id = '00000000-0000-4000-8000-0000000000b9';
select pg_temp.confere('H17. acertar hora aprovada à mão volta para a fila', status = 'pendente' and aprovado_por is null, status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b9';
update public.apontamentos_horas set tarefa_id = '00000000-0000-4000-8000-0000000000c1' where id = '00000000-0000-4000-8000-0000000000b3';
select pg_temp.confere('H18. trocar para tarefa da Controladoria refaz a situação: aprovado', status = 'aprovado', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b3';
update public.apontamentos_horas set tarefa_id = '00000000-0000-4000-8000-0000000000a2' where id = '00000000-0000-4000-8000-0000000000b3';
select pg_temp.confere('H18b. trocar de volta para tarefa do colega: aguardando', status = 'aguardando' and aprovado_em is null, status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b3';

-- cronômetro avulso de quem não é do cargo: tarefa própria, hora aguardando
select (public.ts_cronometro_iniciar()).colaborador_id is not null;
reset role; update public.ts_cronometros set inicio = now() - interval '22 minutes' where colaborador_id = 'a4444444-4444-4444-4444-444444444444'; set local role authenticated;
create temp table _g on commit drop as select * from public.ts_cronometro_parar();
select pg_temp.confere('H19. cronômetro avulso: cria tarefa da pessoa e a hora aguarda a conclusão', g.status = 'aguardando' and t.created_by = '44444444-4444-4444-4444-444444444444' and t.status = 'em_andamento', g.status) from _g g join public.tarefas t on t.id = g.tarefa_id;
-- cronômetro em tarefa da Controladoria: aprovado
select (public.ts_cronometro_iniciar(p_tarefa => '00000000-0000-4000-8000-0000000000c1')).colaborador_id is not null;
create temp table _h on commit drop as select * from public.ts_cronometro_parar();
select pg_temp.confere('H20. cronômetro em tarefa aberta pela Controladoria: aprovado', status = 'aprovado', status) from _h;

-- ===== como a Controladoria (sem o acesso horas_gestao marcado) =====
reset role;
select pg_temp.entra('33333333-3333-3333-3333-333333333333');
set local role authenticated;
select pg_temp.confere('H21. o cargo gere as horas sem precisar do acesso marcado', public.gere_horas() and public.sou_controladoria() and not public.sou_admin()
  and not exists (select 1 from public.perfis where id = '33333333-3333-3333-3333-333333333333' and 'horas_gestao' = any(coalesce(acessos, '{}'))));
select pg_temp.confere('H22. a Controladoria vê as horas de todos', count(*) >= 10, count(*)::text) from public.apontamentos_horas where colaborador_id = 'a4444444-4444-4444-4444-444444444444';
select public.ts_aprovar(array['00000000-0000-4000-8000-0000000000b4'::uuid], 'aprovado') as t \gset
select pg_temp.confere('H23. a Controladoria aprova o que está na fila', :t = 1 and status = 'aprovado' and aprovado_por = '33333333-3333-3333-3333-333333333333', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b4';
insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-0000000000f1', 'a3333333-3333-3333-3333-333333333333', current_date, 1, '00000000-0000-4000-8000-0000000000c2');
insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-0000000000f2', 'a3333333-3333-3333-3333-333333333333', current_date, 1, '00000000-0000-4000-8000-0000000000a5');
select pg_temp.confere('H24. hora da própria Controladoria em tarefa que ela abriu: aprovada', status = 'aprovado', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000f1';
select pg_temp.confere('H25. hora da Controladoria em tarefa aberta pela administração: aguarda a conclusão', status = 'aguardando', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000f2';

-- ===== como a admin =====
reset role;
select pg_temp.entra('11111111-1111-1111-1111-111111111111');
set local role authenticated;
insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-0000000000f3', 'a1111111-1111-1111-1111-111111111111', current_date, 1, '00000000-0000-4000-8000-0000000000a1');
select pg_temp.confere('H26. a administração também segue a regra na inclusão', status = 'aguardando', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000f3';
select pg_temp.confere('H27. a administração continua gerindo as horas', public.gere_horas() and not public.sou_controladoria());

-- =================== PUBLICAÇÕES ===================
-- ===== jurídico: lê tudo, não trata =====
reset role;
select pg_temp.entra('44444444-4444-4444-4444-444444444444');
set local role authenticated;
select pg_temp.confere('P1. quem não é do cargo continua lendo as publicações', count(*) = 3, count(*)::text) from public.publicacoes where id in (990001, 990003, -990002);
select pg_temp.confere('P2. não registra providência em publicação comum', pg_temp.tenta($q$select public.publicacao_tratar(990001, 'ciencia', null, null)$q$) = '42501' and (select providencia is null and not lida from public.publicacoes where id = 990001));
select pg_temp.confere('P3. não reabre', pg_temp.tenta($q$select public.publicacao_reabrir(990001)$q$) = '42501');
select pg_temp.confere('P4. não confere prazo sugerido', not public.pode_conferir_prazo(990001));
select pg_temp.confere('P5. não concilia fontes', pg_temp.tenta($q$select public.publicacao_fonte_conciliar(1, 'mesma')$q$) = '42501');
update public.publicacoes set lida = true, ignorada = true, observacao_tratamento = 'x' where id = 990001;
select pg_temp.confere('P6. gravação direta em publicação comum não tem efeito', not lida and not ignorada and observacao_tratamento is null, lida::text) from public.publicacoes where id = 990001;
select pg_temp.tenta($q$select public.publicacao_tratar(-990002, 'ciencia', 'Vista no Monitoramento', null)$q$) as t \gset
select pg_temp.confere('P7. Monitoramento: marca a movimentação como vista', :'t' = '' and providencia = 'ciencia', :'t' || '/' || coalesce(providencia, '-')) from public.publicacoes where id = -990002;
select pg_temp.confere('P8. Monitoramento: outra providência que não a ciência é recusada', pg_temp.tenta($q$select public.publicacao_tratar(-990002, 'gerou_prazo', null, null)$q$) = '42501');
select pg_temp.confere('P8b. Monitoramento: encaminhar é recusado', pg_temp.tenta($q$select public.publicacao_tratar(-990002, 'ciencia', null, 'a2222222-2222-2222-2222-222222222222')$q$) = '42501');
update public.publicacoes set monitoramento = false where id = -990002;
select pg_temp.confere('P9. Monitoramento: envia a movimentação para Publicações', not monitoramento, monitoramento::text) from public.publicacoes where id = -990002;
update public.publicacoes set lida = false where id = -990002;
select pg_temp.confere('P9b. depois de enviada, a publicação deixa de ser alterável por quem não trata', lida, lida::text) from public.publicacoes where id = -990002;
-- ===== colega sem o Jurídico: nem o Monitoramento =====
reset role;
update public.publicacoes set monitoramento = true, providencia = null, tratada_em = null, tratada_por = null, lida = false where id = -990002;
select pg_temp.entra('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select pg_temp.confere('P10. sem o Jurídico, não marca movimentação do Monitoramento', pg_temp.tenta($q$select public.publicacao_tratar(-990002, 'ciencia', null, null)$q$) = '42501');
update public.publicacoes set monitoramento = false where id = -990002;
select pg_temp.confere('P10b. nem envia para Publicações', monitoramento, monitoramento::text) from public.publicacoes where id = -990002;
-- ===== Controladoria: trata =====
reset role;
select pg_temp.entra('33333333-3333-3333-3333-333333333333');
set local role authenticated;
select pg_temp.confere('P11. a Controladoria pode tratar e conferir prazo', public.pode_tratar_publicacao() and public.pode_conferir_prazo(990001));
select pg_temp.tenta($q$select public.publicacao_tratar(990001, 'ciencia', 'ok', null)$q$) as t \gset
select pg_temp.confere('P12. registra a providência', :'t' = '' and providencia = 'ciencia' and lida and tratada_por = '33333333-3333-3333-3333-333333333333', :'t' || '/' || coalesce(providencia, '-')) from public.publicacoes where id = 990001;
select pg_temp.tenta($q$select public.publicacao_reabrir(990001)$q$) as t \gset
select pg_temp.confere('P13. reabre', :'t' = '' and providencia is null, :'t' || '/' || coalesce(providencia, '-')) from public.publicacoes where id = 990001;
update public.publicacoes set lida = true where id = 990003;
select pg_temp.confere('P14. marca como lida direto na lista', lida, lida::text) from public.publicacoes where id = 990003;
select pg_temp.confere('P15. conciliação passa da permissão (falha só por não existir a fonte)', pg_temp.tenta($q$select public.publicacao_fonte_conciliar(-1, 'mesma')$q$) = 'P0002');
-- ===== admin: reserva =====
reset role;
select pg_temp.entra('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select pg_temp.tenta($q$select public.publicacao_tratar(990003, 'nada_a_fazer', 'teste', null)$q$) as t \gset
select pg_temp.confere('P16. a administração continua podendo tratar', public.pode_tratar_publicacao() and :'t' = '' and providencia = 'nada_a_fazer', :'t') from public.publicacoes where id = 990003;

-- =================== TAREFA CONCLUÍDA SEM HORAS ===================
reset role;
select set_config('request.jwt.claim.sub', '', true);
-- a contagem vale desde ontem (na instalação vale desde o momento em que a migração roda); sem aviso anterior
update public.escritorio set dados = (dados - 'sem_horas_aviso_em') || jsonb_build_object('sem_horas_desde', now() - interval '1 day') where id = 'horas';
delete from public.notificacoes where link = '#horas' or titulo = 'Faltam as horas de uma tarefa concluída';
select pg_temp.entra('11111111-1111-1111-1111-111111111111');
insert into public.tarefas (id, titulo, responsavel_id, nucleo, prazo) values
  ('00000000-0000-4000-8000-000000000051', 'S1 concluída sem horas', 'a4444444-4444-4444-4444-444444444444', 'juridico', current_date),
  ('00000000-0000-4000-8000-000000000052', 'S2 concluída com horas', 'a4444444-4444-4444-4444-444444444444', 'juridico', current_date),
  ('00000000-0000-4000-8000-000000000053', 'S3 concluída pela Controladoria', 'a3333333-3333-3333-3333-333333333333', 'acordos', current_date),
  ('00000000-0000-4000-8000-000000000054', 'S4 concluída com cronômetro rodando', 'a4444444-4444-4444-4444-444444444444', 'juridico', current_date),
  ('00000000-0000-4000-8000-000000000055', 'S5 concluída antes da contagem', 'a4444444-4444-4444-4444-444444444444', 'juridico', current_date),
  ('00000000-0000-4000-8000-000000000056', 'S6 concluída sem horas, sem hora mesmo', 'a4444444-4444-4444-4444-444444444444', 'juridico', current_date),
  ('00000000-0000-4000-8000-000000000057', 'S7 cancelada', 'a4444444-4444-4444-4444-444444444444', 'juridico', current_date);
select pg_temp.entra('44444444-4444-4444-4444-444444444444');
set local role authenticated;
insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-000000000061', 'a4444444-4444-4444-4444-444444444444', current_date, 1, '00000000-0000-4000-8000-000000000052');
select (public.ts_cronometro_iniciar(p_tarefa => '00000000-0000-4000-8000-000000000054')).colaborador_id is not null;
update public.tarefas set status = 'concluida' where id in ('00000000-0000-4000-8000-000000000051', '00000000-0000-4000-8000-000000000052', '00000000-0000-4000-8000-000000000054', '00000000-0000-4000-8000-000000000055', '00000000-0000-4000-8000-000000000056');
update public.tarefas set status = 'cancelada' where id = '00000000-0000-4000-8000-000000000057';
select pg_temp.confere('S0. quem não gere as horas não vê a lista nem marca', pg_temp.tenta($q$select count(*) from public.ts_sem_horas_listar()$q$) = '42501' and pg_temp.tenta($q$select public.ts_sem_horas_marcar('00000000-0000-4000-8000-000000000051', 'ciente')$q$) = '42501'
  and not has_table_privilege('authenticated', 'public.ts_sem_horas', 'select') and not has_function_privilege('authenticated', 'public.ts_sem_horas_base()', 'execute') and not has_function_privilege('anon', 'public.ts_sem_horas_listar()', 'execute') and not has_function_privilege('anon', 'public.tarefa_tem_horas(uuid)', 'execute') and not has_function_privilege('anon', 'public.tarefa_sem_horas_motivo(uuid, text)', 'execute'));
reset role;
select pg_temp.entra('33333333-3333-3333-3333-333333333333');
set local role authenticated;
update public.tarefas set status = 'concluida' where id = '00000000-0000-4000-8000-000000000053';
reset role;
update public.tarefas set concluida_em = now() - interval '3 days' where id = '00000000-0000-4000-8000-000000000055';
select pg_temp.entra('33333333-3333-3333-3333-333333333333');
set local role authenticated;
select pg_temp.confere('S1. a Controladoria vê só as concluídas sem hora: fora as com hora, com cronômetro rodando, anteriores à contagem, canceladas e as que ela mesma concluiu',
  string_agg(right(tarefa_id::text, 2), ',' order by tarefa_id) = '51,56' and bool_and(responsavel_nome = 'Juridico T' and concluida_por = '44444444-4444-4444-4444-444444444444' and pedido_em is null),
  string_agg(right(tarefa_id::text, 2), ',' order by tarefa_id)) from public.ts_sem_horas_listar() where tarefa_id::text like '00000000-0000-4000-8000-0000000000%';
-- a pergunta que a tela faz antes de concluir, e o motivo de quem conclui sem horas (feitos por quem não gere as horas)
reset role;
select pg_temp.entra('44444444-4444-4444-4444-444444444444');
set local role authenticated;
select pg_temp.confere('S2. antes de concluir: o banco diz se a tarefa tem hora (de qualquer pessoa) ou cronômetro rodando',
  not public.tarefa_tem_horas('00000000-0000-4000-8000-000000000051') and public.tarefa_tem_horas('00000000-0000-4000-8000-000000000052') and public.tarefa_tem_horas('00000000-0000-4000-8000-000000000054') and not public.tarefa_tem_horas('00000000-0000-4000-8000-000000000056'));
select pg_temp.confere('S3. motivo curto demais é recusado; tarefa inexistente também', pg_temp.tenta($q$select public.tarefa_sem_horas_motivo('00000000-0000-4000-8000-000000000056', 'ok')$q$) = '22023' and pg_temp.tenta($q$select public.tarefa_sem_horas_motivo('00000000-0000-4000-8000-0000000000ee', 'motivo qualquer')$q$) = 'P0002');
select pg_temp.tenta($q$select public.tarefa_sem_horas_motivo('00000000-0000-4000-8000-000000000056', '  Etapa dispensada: o cliente desistiu do recurso  ')$q$) as t \gset
reset role;
select pg_temp.entra('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select pg_temp.confere('S4. hora de um colega na tarefa conta: quem conclui não é perguntado à toa', public.tarefa_tem_horas('00000000-0000-4000-8000-000000000052') and not exists (select 1 from public.apontamentos_horas where tarefa_id = '00000000-0000-4000-8000-000000000052'));
reset role;
select pg_temp.entra('33333333-3333-3333-3333-333333333333');
set local role authenticated;
select pg_temp.confere('S5. a Controladoria vê o motivo de quem concluiu sem horas; a concluída por outro caminho aparece sem motivo', :'t' = ''
  and (select motivo from public.ts_sem_horas_listar() where tarefa_id = '00000000-0000-4000-8000-000000000056') = 'Etapa dispensada: o cliente desistiu do recurso'
  and (select motivo is null from public.ts_sem_horas_listar() where tarefa_id = '00000000-0000-4000-8000-000000000051'), :'t');
select pg_temp.confere('S5b. não existe aviso periódico no sino', not exists (select 1 from pg_proc where proname = 'ts_sem_horas_avisar' and pronamespace = 'public'::regnamespace) and not exists (select 1 from public.notificacoes where link = '#horas' and titulo ~ 'sem horas$'));
-- pedir as horas e dar ciência
select pg_temp.entra('33333333-3333-3333-3333-333333333333');
set local role authenticated;
select pg_temp.tenta($q$select public.ts_sem_horas_marcar('00000000-0000-4000-8000-000000000051', 'pedir')$q$) as t \gset
select pg_temp.tenta($q$select public.ts_sem_horas_marcar('00000000-0000-4000-8000-000000000056', 'ciente')$q$) as t2 \gset
select pg_temp.confere('S6. pedir as horas mantém a tarefa na lista, com a data do pedido; dar ciência tira da lista', :'t' = '' and :'t2' = '' and string_agg(right(tarefa_id::text, 2), ',') = '51' and bool_and(pedido_em is not null), :'t' || '/' || :'t2' || '/' || coalesce(string_agg(right(tarefa_id::text, 2), ','), '-')) from public.ts_sem_horas_listar() where tarefa_id::text like '00000000-0000-4000-8000-0000000000%';
select pg_temp.confere('S6b. ação desconhecida é recusada', pg_temp.tenta($q$select public.ts_sem_horas_marcar('00000000-0000-4000-8000-000000000051', 'apagar')$q$) = '22023');
reset role;
select pg_temp.confere('S7. o pedido chega no sino de quem responde pela tarefa, com atalho para ela', count(*) = 1 and bool_and(perfil_id = '44444444-4444-4444-4444-444444444444' and link = '#tarefas/00000000-0000-4000-8000-000000000051' and texto ~ 'S1 concluída sem horas' and texto ~ 'Horas manuais'), string_agg(texto, ' // ')) from public.notificacoes where titulo = 'Faltam as horas de uma tarefa concluída';
-- a pessoa lança as horas: sai da lista e cai na fila de aprovação
select pg_temp.entra('44444444-4444-4444-4444-444444444444');
set local role authenticated;
insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-000000000062', 'a4444444-4444-4444-4444-444444444444', current_date, 1, '00000000-0000-4000-8000-000000000051');
select pg_temp.confere('S8. a hora lançada depois, em tarefa já concluída, vai para a fila de aprovação', status = 'pendente', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-000000000062';
reset role;
select pg_temp.entra('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select pg_temp.confere('S9. com as horas lançadas a tarefa sai da lista (vista também pela administração)', count(*) = 0, count(*)::text) from public.ts_sem_horas_listar() where tarefa_id::text like '00000000-0000-4000-8000-00000000005%';

-- =================== TROCA DE PESSOA NO CARGO ===================
reset role;
select set_config('request.jwt.claim.sub', '', true);
-- revezamento de outra área (grava "_vez") não mexe em nada
update public.escritorio set dados = dados || jsonb_build_object('_vez', jsonb_build_object('comercial', 1)) where id = 'responsaveis';
select pg_temp.confere('C1. gravar outra coisa nos responsáveis não mexe nas atribuições', dados ->> 'conferencia_protocolo_id' = 'a3333333-3333-3333-3333-333333333333', dados::text) from public.escritorio where id = 'juridico';
update public.escritorio set dados = dados || jsonb_build_object('controladoria', 'a2222222-2222-2222-2222-222222222222') where id = 'responsaveis';
select pg_temp.confere('C2. trocada a pessoa, conferência do protocolo e aviso de publicações passam para a nova',
  dados ->> 'conferencia_protocolo_id' = 'a2222222-2222-2222-2222-222222222222' and dados ->> 'publicacoes_id' = 'a2222222-2222-2222-2222-222222222222', dados::text) from public.escritorio where id = 'juridico';
select pg_temp.confere('C3. o que apontava para outra pessoa fica onde estava', dados ->> 'cadastro_cliente_id' = 'a4444444-4444-4444-4444-444444444444', dados::text) from public.escritorio where id = 'juridico';
select pg_temp.entra('33333333-3333-3333-3333-333333333333');
set local role authenticated;
select pg_temp.confere('C4. quem saiu do cargo perde os poderes', not public.sou_controladoria() and not public.gere_horas() and not public.pode_tratar_publicacao() and pg_temp.tenta($q$select public.publicacao_tratar(990001, 'ciencia', null, null)$q$) = '42501');
reset role;
select pg_temp.entra('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select pg_temp.tenta($q$select public.publicacao_tratar(990001, 'ciencia', null, null)$q$) as t \gset
select pg_temp.confere('C5. quem entrou ganha os poderes', public.sou_controladoria() and public.gere_horas() and public.pode_tratar_publicacao() and :'t' = '' and tratada_por = '22222222-2222-2222-2222-222222222222', :'t') from public.publicacoes where id = 990001;
reset role;
select pg_temp.entra('44444444-4444-4444-4444-444444444444');
set local role authenticated;
insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-0000000000f4', 'a4444444-4444-4444-4444-444444444444', current_date, 1, '00000000-0000-4000-8000-0000000000c1');
insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-0000000000f5', 'a4444444-4444-4444-4444-444444444444', current_date, 1, '00000000-0000-4000-8000-0000000000a2');
select pg_temp.confere('C6. hora nova em tarefa aberta por quem deixou o cargo aguarda a conclusão', status = 'aguardando', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000f4';
select pg_temp.confere('C7. hora nova em tarefa aberta por quem assumiu o cargo entra aprovada', status = 'aprovado', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000f5';
select pg_temp.confere('C8. o que já estava aprovado não muda com a troca', status = 'aprovado', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000b1';
-- duas pessoas no cargo e pessoa inativa
reset role;
update public.escritorio set dados = dados || jsonb_build_object('controladoria', jsonb_build_array('a2222222-2222-2222-2222-222222222222', 'a3333333-3333-3333-3333-333333333333', 'a5555555-5555-5555-5555-555555555555')) where id = 'responsaveis';
select pg_temp.confere('C9. duas pessoas no cargo: as duas têm os poderes; ficha inativa não',
  public.e_controladoria('22222222-2222-2222-2222-222222222222') and public.e_controladoria('33333333-3333-3333-3333-333333333333') and not public.e_controladoria('55555555-5555-5555-5555-555555555555') and not public.e_controladoria(null));
update public.escritorio set dados = dados - 'controladoria' where id = 'responsaveis';
select pg_temp.entra('44444444-4444-4444-4444-444444444444');
set local role authenticated;
insert into public.apontamentos_horas (id, colaborador_id, data, horas, tarefa_id) values ('00000000-0000-4000-8000-0000000000f6', 'a4444444-4444-4444-4444-444444444444', current_date, 1, '00000000-0000-4000-8000-0000000000c1');
select pg_temp.confere('C10. cargo vago: nada entra aprovado sozinho', status = 'aguardando', status) from public.apontamentos_horas where id = '00000000-0000-4000-8000-0000000000f6';
reset role;
select pg_temp.entra('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select pg_temp.confere('C11. cargo vago: a administração segue tratando publicações e aprovando horas', public.pode_tratar_publicacao() and public.gere_horas());

-- o que a 0162 não toca
reset role;
select pg_temp.confere('Z1. a segunda revisão de prazos não foi alterada',
  (select md5(prosrc) from pg_proc where proname = 'prazo_revisor' and pronamespace = 'public'::regnamespace) = 'b69da8854be244eccd2bf96fcc5e5fcf'
  and (select md5(prosrc) from pg_proc where proname = 'publicacao_prazo_revisar' and pronamespace = 'public'::regnamespace) = '0e994fd9d727cb83a069b08127f07250'
  and (select md5(prosrc) from pg_proc where proname = 'publicacao_prazo_conferir' and pronamespace = 'public'::regnamespace) = '8e8552f5ff52c70587725906133af26e');
select pg_temp.confere('Z2. as funções do cargo não ficam abertas a quem não tem login',
  not has_function_privilege('anon', 'public.sou_controladoria()', 'execute') and not has_function_privilege('anon', 'public.pode_tratar_publicacao()', 'execute')
  and not has_function_privilege('anon', 'public.e_controladoria(uuid)', 'execute') and not has_function_privilege('authenticated', 'public.e_controladoria(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.publicacao_tratar(bigint, text, text, uuid)', 'execute'));

-- ===== resultado =====
select n, case when ok then 'ok   ' else 'FALHA' end as r, caso, case when ok then '' else coalesce(obtido, '') end as obtido from _r order by n;
do $$ declare f int; t int; begin select count(*) filter (where not ok), count(*) into f, t from _r;
  if f > 0 then raise exception 'MATRIZ 0162: % falha(s) em % conferências', f, t; end if;
  raise notice 'MATRIZ 0162: tudo certo (% conferências)', t; end $$;
rollback;
