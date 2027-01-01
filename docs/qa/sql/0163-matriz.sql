-- Matriz de testes da 0163 (agenda reservada de quem é do núcleo Sócios).
-- Banco LOCAL e descartável, com perfis-teste-ficticios.sql aplicado e a 0163 instalada. Tudo roda numa transação desfeita no fim.
-- Uso: psql -v ON_ERROR_STOP=1 -f docs/qa/sql/0163-matriz.sql   → termina com "MATRIZ 0163: tudo certo (N conferências)".
-- Pessoas fictícias: do núcleo Sócios (1111/a111) · equipe: a222 (acompanhamento), a333 (acordos), a444 (jurídico) · inativo (a555).
begin;
create temp table _r (n serial, caso text, ok boolean, obtido text) on commit drop;
grant all on _r to authenticated, anon; grant usage on sequence _r_n_seq to authenticated, anon;
create or replace function pg_temp.entra(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', p::text, true); perform set_config('request.jwt.claim.role', 'authenticated', true); end $$;
create or replace function pg_temp.confere(p_caso text, p_ok boolean, p_obtido text default null) returns void language sql as $$
  insert into _r (caso, ok, obtido) values (p_caso, coalesce(p_ok, false), p_obtido) $$;
create or replace function pg_temp.tenta(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return ''; exception when others then return sqlstate; end $$;
-- quais dos compromissos de teste a pessoa da sessão enxerga (pelas letras do título, em ordem)
create or replace function pg_temp.vejo() returns text language sql as $$
  select coalesce(string_agg(substr(titulo, 4, 2), ',' order by titulo), '') from public.v_agenda where titulo like 'TM-%' $$;
create or replace function pg_temp.ocupados() returns text language sql as $$
  select coalesce(string_agg(lpad((extract(epoch from o.inicio - (date_trunc('day', now()) + interval '1 day')) / 3600)::int::text, 2, '0') || ':' || left(o.colaborador_nome, 3), ',' order by o.inicio, o.colaborador_nome), '')
    from public.agenda_ocupados(date_trunc('day', now()) + interval '1 day', date_trunc('day', now()) + interval '2 days') o $$;

-- ===== preparo: cada compromisso numa hora de amanhã (a hora é o número do caso), para aparecer pela hora em agenda_ocupados =====
-- sem sessão (como a sincronização com o Google e as rotinas do banco)
select set_config('request.jwt.claim.sub', '', true);
insert into public.agenda_eventos (id, titulo, inicio, fim, colaborador_id, tipo, origem) values
  ('00000000-0000-4000-8000-00000000e004', 'TM-04 do Google, de quem é do núcleo', date_trunc('day', now()) + interval '1 day 4 hours', date_trunc('day', now()) + interval '1 day 5 hours', 'a1111111-1111-1111-1111-111111111111', 'compromisso', 'google'),
  ('00000000-0000-4000-8000-00000000e010', 'TM-10 sem dono', date_trunc('day', now()) + interval '1 day 10 hours', date_trunc('day', now()) + interval '1 day 11 hours', null, 'compromisso', 'painel');
insert into public.agenda_eventos (id, titulo, inicio, fim, colaborador_id, tipo, origem, finalidade) values
  ('00000000-0000-4000-8000-00000000e009', 'TM-09 onboarding marcado pelo cliente', date_trunc('day', now()) + interval '1 day 9 hours', date_trunc('day', now()) + interval '1 day 10 hours', 'a1111111-1111-1111-1111-111111111111', 'reuniao', 'painel', 'onboarding');
-- quem é do núcleo marca os próprios
select pg_temp.entra('11111111-1111-1111-1111-111111111111');
insert into public.agenda_eventos (id, titulo, inicio, fim, colaborador_id, tipo, origem) values
  ('00000000-0000-4000-8000-00000000e001', 'TM-01 reservado', date_trunc('day', now()) + interval '1 day 1 hour', date_trunc('day', now()) + interval '1 day 2 hours', 'a1111111-1111-1111-1111-111111111111', 'compromisso', 'painel'),
  ('00000000-0000-4000-8000-00000000e002', 'TM-02 audiência', date_trunc('day', now()) + interval '1 day 2 hours', date_trunc('day', now()) + interval '1 day 3 hours', 'a1111111-1111-1111-1111-111111111111', 'audiencia', 'painel'),
  ('00000000-0000-4000-8000-00000000e007', 'TM-07 reservado com convidado', date_trunc('day', now()) + interval '1 day 7 hours', date_trunc('day', now()) + interval '1 day 8 hours', 'a1111111-1111-1111-1111-111111111111', 'reuniao', 'painel');
insert into public.agenda_eventos (id, titulo, inicio, fim, colaborador_id, tipo, origem, visivel_equipe) values
  ('00000000-0000-4000-8000-00000000e003', 'TM-03 aberto para a equipe', date_trunc('day', now()) + interval '1 day 3 hours', date_trunc('day', now()) + interval '1 day 4 hours', 'a1111111-1111-1111-1111-111111111111', 'reuniao', 'painel', true);
-- a equipe marca
select pg_temp.entra('44444444-4444-4444-4444-444444444444');
insert into public.agenda_eventos (id, titulo, inicio, fim, colaborador_id, tipo, origem) values
  ('00000000-0000-4000-8000-00000000e005', 'TM-05 da equipe', date_trunc('day', now()) + interval '1 day 5 hours', date_trunc('day', now()) + interval '1 day 6 hours', 'a4444444-4444-4444-4444-444444444444', 'compromisso', 'painel'),
  ('00000000-0000-4000-8000-00000000e008', 'TM-08 da equipe com convidada do núcleo', date_trunc('day', now()) + interval '1 day 8 hours', date_trunc('day', now()) + interval '1 day 9 hours', 'a4444444-4444-4444-4444-444444444444', 'reuniao', 'painel');
select pg_temp.entra('22222222-2222-2222-2222-222222222222');
insert into public.agenda_eventos (id, titulo, inicio, fim, colaborador_id, tipo, origem) values
  ('00000000-0000-4000-8000-00000000e006', 'TM-06 marcado por um colega na agenda de quem é do núcleo', date_trunc('day', now()) + interval '1 day 6 hours', date_trunc('day', now()) + interval '1 day 7 hours', 'a1111111-1111-1111-1111-111111111111', 'compromisso', 'painel');
-- convites (as cópias recebem o mesmo título)
select pg_temp.entra('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.agenda_participantes('00000000-0000-4000-8000-00000000e007', array['a4444444-4444-4444-4444-444444444444']::uuid[]);
reset role;
select pg_temp.entra('44444444-4444-4444-4444-444444444444');
set local role authenticated;
select public.agenda_participantes('00000000-0000-4000-8000-00000000e008', array['a1111111-1111-1111-1111-111111111111']::uuid[]);
reset role;

-- ===== A. quem é do núcleo vê tudo =====
select pg_temp.entra('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select pg_temp.confere('A1. quem é do núcleo vê todos os compromissos, com as duas cópias de convite', pg_temp.vejo() = '01,02,03,04,05,06,07,07,08,08,09,10', pg_temp.vejo());
select pg_temp.confere('A2. para quem é do núcleo não há "Ocupado"', pg_temp.ocupados() = '', pg_temp.ocupados());
select pg_temp.confere('A3. a visão diz o que está reservado: 01, 04, 06, 07 e a cópia do 07',
  (select string_agg(substr(titulo, 4, 2), ',' order by titulo) from public.v_agenda where titulo like 'TM-%' and reservado) = '01,04,06,07,07',
  (select string_agg(substr(titulo, 4, 2), ',' order by titulo) from public.v_agenda where titulo like 'TM-%' and reservado));
reset role;

-- ===== B. equipe (jurídico a444, convidado do 07) =====
select pg_temp.entra('44444444-4444-4444-4444-444444444444');
set local role authenticated;
select pg_temp.confere('B1. a equipe não lê os reservados; o convidado vê a própria cópia do 07', pg_temp.vejo() = '02,03,05,07,08,08,09,10', pg_temp.vejo());
select pg_temp.confere('B2. a cópia que o convidado vê é a dele, não o original',
  (select colaborador_id from public.v_agenda where titulo like 'TM-07%') = 'a4444444-4444-4444-4444-444444444444');
select pg_temp.confere('B3. "Ocupado" para a equipe: 01, 04, 06 e o original do 07, todos de quem é do núcleo', pg_temp.ocupados() = '01:Adm,04:Adm,06:Adm,07:Adm', pg_temp.ocupados());
select pg_temp.confere('B4. "Ocupado" não devolve o id do compromisso',
  not exists (select 1 from public.agenda_ocupados(date_trunc('day', now()) + interval '1 day', date_trunc('day', now()) + interval '2 days') o where o.chave like '00000000-0000-4000-8000-%'));
select pg_temp.confere('B5. direto na tabela também não lê', (select count(*) from public.agenda_eventos where id = '00000000-0000-4000-8000-00000000e001') = 0);
with u as (update public.agenda_eventos set titulo = 'TM-01 alterado' where id = '00000000-0000-4000-8000-00000000e001' returning 1)
select pg_temp.confere('B6. a equipe não altera um reservado', (select count(*) from u) = 0);
with d as (delete from public.agenda_eventos where id = '00000000-0000-4000-8000-00000000e004' returning 1)
select pg_temp.confere('B7. a equipe não apaga um reservado', (select count(*) from d) = 0);
select pg_temp.confere('B8. não convida para um reservado', pg_temp.tenta($$select public.agenda_participantes('00000000-0000-4000-8000-00000000e001', array['a2222222-2222-2222-2222-222222222222']::uuid[])$$) = 'P0002',
  pg_temp.tenta($$select public.agenda_participantes('00000000-0000-4000-8000-00000000e001', array['a2222222-2222-2222-2222-222222222222']::uuid[])$$));
select pg_temp.confere('B9. não repete um reservado', pg_temp.tenta($$select public.agenda_repetir('00000000-0000-4000-8000-00000000e001', 'semanal', (now() + interval '30 days')::date)$$) = 'P0002');
select pg_temp.confere('B10. não cancela a repetição de um reservado', pg_temp.tenta($$select public.agenda_serie_cancelar('00000000-0000-4000-8000-00000000e001')$$) = 'P0002');
with u as (update public.agenda_eventos set local = 'Sala 2' where titulo like 'TM-07%' returning 1)
select pg_temp.confere('B11. o convidado mexe na própria cópia', (select count(*) from u) = 1);
with i as (insert into public.agenda_eventos (titulo, inicio, fim, colaborador_id, tipo, origem)
           values ('TM-11 marcado agora pela equipe para quem é do núcleo', date_trunc('day', now()) + interval '1 day 11 hours', date_trunc('day', now()) + interval '1 day 12 hours', 'a1111111-1111-1111-1111-111111111111', 'compromisso', 'painel') returning id)
select pg_temp.confere('B12. a equipe marca na agenda de quem é do núcleo e recebe o id de volta', (select count(*) from i) = 1);
select pg_temp.confere('B13. quem marcou continua vendo o que marcou', (select count(*) from public.v_agenda where titulo like 'TM-11%') = 1);
select pg_temp.confere('B14. resumo do dia de outra pessoa: sem permissão', pg_temp.tenta($$select public.resumo_diario_texto('a1111111-1111-1111-1111-111111111111')$$) = '42501',
  pg_temp.tenta($$select public.resumo_diario_texto('a1111111-1111-1111-1111-111111111111')$$));
reset role;

-- ===== C. colega que marcou o 06 (a222) e colega sem relação (a333) =====
select pg_temp.entra('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select pg_temp.confere('C1. quem marcou o 06 vê o 06; o convite reservado do 07 não aparece', pg_temp.vejo() = '02,03,05,06,08,08,09,10', pg_temp.vejo());
select pg_temp.confere('C2. "Ocupado" mostra quem é do núcleo e também o convidado do 07', pg_temp.ocupados() = '01:Adm,04:Adm,07:Adm,07:Jur,11:Adm', pg_temp.ocupados());
select pg_temp.confere('C2b. os dois blocos do 07 vêm no mesmo grupo: um é o original, o outro a cópia; nenhum é "comigo" para quem não foi convidado',
  (select count(distinct o.grupo) = 1 and count(*) = 2 and count(*) filter (where o.original) = 1 and count(*) filter (where o.comigo) = 0
     from public.agenda_ocupados(date_trunc('day', now()) + interval '1 day', date_trunc('day', now()) + interval '2 days') o
    where o.inicio = date_trunc('day', now()) + interval '1 day 7 hours'));
reset role;
select pg_temp.entra('44444444-4444-4444-4444-444444444444');
set local role authenticated;
select pg_temp.confere('C2c. para o convidado do 07, o bloco de quem marcou vem como "comigo"',
  (select count(*) = 1 and bool_and(o.comigo) and bool_and(o.original)
     from public.agenda_ocupados(date_trunc('day', now()) + interval '1 day', date_trunc('day', now()) + interval '2 days') o
    where o.inicio = date_trunc('day', now()) + interval '1 day 7 hours'));
reset role;
select pg_temp.entra('33333333-3333-3333-3333-333333333333');
set local role authenticated;
select pg_temp.confere('C3. colega sem relação: só o que é aberto', pg_temp.vejo() = '02,03,05,08,08,09,10', pg_temp.vejo());
select pg_temp.confere('C4. o convite da equipe para quem é do núcleo (08) aparece nas duas agendas',
  (select count(*) from public.v_agenda where titulo like 'TM-08%') = 2);
reset role;

-- ===== D. repetição herda a marca =====
select pg_temp.entra('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.agenda_repetir('00000000-0000-4000-8000-00000000e003', 'semanal', (now() + interval '23 days')::date);
select public.agenda_repetir('00000000-0000-4000-8000-00000000e001', 'semanal', (now() + interval '23 days')::date);
reset role;
select pg_temp.confere('D1. as datas seguintes do compromisso aberto nascem abertas',
  (select count(*) from public.agenda_eventos where serie_id = '00000000-0000-4000-8000-00000000e003' and id <> serie_id) >= 2
  and not exists (select 1 from public.agenda_eventos where serie_id = '00000000-0000-4000-8000-00000000e003' and not visivel_equipe));
select pg_temp.confere('D2. as datas seguintes do reservado nascem reservadas',
  not exists (select 1 from public.agenda_eventos where serie_id = '00000000-0000-4000-8000-00000000e001' and visivel_equipe));
select pg_temp.entra('33333333-3333-3333-3333-333333333333');
set local role authenticated;
select pg_temp.confere('D3. a equipe vê a série aberta e não vê a reservada',
  (select count(*) from public.v_agenda where titulo like 'TM-03%') >= 3 and (select count(*) from public.v_agenda where titulo like 'TM-01%') = 0);
reset role;

-- ===== E. a regra, caso a caso =====
select pg_temp.confere('E1. espelho de tarefa de quem é do núcleo não é reservado',
  not public.agenda_reservado(jsonb_populate_record(null::public.agenda_eventos, to_jsonb(e) || jsonb_build_object('tarefa_id', '00000000-0000-4000-8000-0000000000aa'))))
  from public.agenda_eventos e where e.id = '00000000-0000-4000-8000-00000000e001';
select pg_temp.confere('E2. perícia e prazo de quem é do núcleo não são reservados',
  not public.agenda_reservado(jsonb_populate_record(null::public.agenda_eventos, to_jsonb(e) || jsonb_build_object('tipo', 'pericia')))
  and not public.agenda_reservado(jsonb_populate_record(null::public.agenda_eventos, to_jsonb(e) || jsonb_build_object('tipo', 'prazo'))))
  from public.agenda_eventos e where e.id = '00000000-0000-4000-8000-00000000e001';
select pg_temp.confere('E3. reunião, compromisso e outro de quem é do núcleo são reservados',
  public.agenda_reservado(jsonb_populate_record(null::public.agenda_eventos, to_jsonb(e) || jsonb_build_object('tipo', 'reuniao')))
  and public.agenda_reservado(jsonb_populate_record(null::public.agenda_eventos, to_jsonb(e) || jsonb_build_object('tipo', 'outro'))) and public.agenda_reservado(e))
  from public.agenda_eventos e where e.id = '00000000-0000-4000-8000-00000000e001';
select pg_temp.confere('E4. compromisso da equipe nunca é reservado, mesmo sem a marca', not public.agenda_reservado(e))
  from public.agenda_eventos e where e.id = '00000000-0000-4000-8000-00000000e005';

select pg_temp.confere('E5. a coluna "reservado" da visão (caminho rápido) diz o mesmo que a regra, linha a linha',
  not exists (select 1 from public.agenda_eventos e join public.v_agenda v on v.id = e.id where e.titulo like 'TM-%' and v.reservado is distinct from public.agenda_reservado(e)),
  (select string_agg(left(e.titulo, 5), ',') from public.agenda_eventos e join public.v_agenda v on v.id = e.id where e.titulo like 'TM-%' and v.reservado is distinct from public.agenda_reservado(e)));

-- ===== F. mudança de núcleo vale na hora; inativo e quem não tem login =====
-- (núcleo e situação da ficha só mudam pela administradora: a sessão é a dela, com o papel do banco)
select pg_temp.entra('11111111-1111-1111-1111-111111111111');
update public.colaboradores set nucleo = 'socios' where id = 'a2222222-2222-2222-2222-222222222222';
select pg_temp.entra('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select pg_temp.confere('F1. quem entra no núcleo passa a ver os reservados', (select count(*) from public.v_agenda where titulo like 'TM-01%' and inicio < now() + interval '2 days') = 1 and pg_temp.ocupados() = '', pg_temp.ocupados());
reset role;
select pg_temp.entra('11111111-1111-1111-1111-111111111111');
update public.colaboradores set nucleo = 'acompanhamento_pj' where id = 'a2222222-2222-2222-2222-222222222222';
update public.colaboradores set ativo = false where id = 'a1111111-1111-1111-1111-111111111111';
select pg_temp.entra('33333333-3333-3333-3333-333333333333');
set local role authenticated;
select pg_temp.confere('F2. a agenda de quem é do núcleo continua reservada com a ficha inativa', (select count(*) from public.v_agenda where titulo like 'TM-04%') = 0);
reset role;
select pg_temp.entra('11111111-1111-1111-1111-111111111111');
update public.colaboradores set ativo = true where id = 'a1111111-1111-1111-1111-111111111111';
select pg_temp.confere('F3. quem não tem login não chama nada disso',
  not has_function_privilege('anon', 'public.agenda_ocupados(timestamptz, timestamptz)', 'execute') and not has_function_privilege('anon', 'public.sou_socio()', 'execute')
  and not has_function_privilege('anon', 'public.agenda_pode_ver(public.agenda_eventos)', 'execute') and not has_function_privilege('anon', 'public.agenda_reservado(public.agenda_eventos)', 'execute')
  and not has_function_privilege('anon', 'public.e_socio(uuid)', 'execute') and not has_function_privilege('authenticated', 'public.e_socio(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.socios_ids()', 'execute')
  and not has_function_privilege('authenticated', 'public.resumo_diario_texto(uuid)', 'execute'));
select pg_temp.confere('F4. a visão segue as regras de quem consulta',
  (select reloptions::text from pg_class where oid = 'public.v_agenda'::regclass) like '%security_invoker=true%');
select pg_temp.confere('F5. a política antiga, aberta a toda a equipe, saiu',
  not exists (select 1 from pg_policy where polrelid = 'public.agenda_eventos'::regclass and polname = 'agenda: equipe')
  and (select count(*) from pg_policy where polrelid = 'public.agenda_eventos'::regclass) = 4);

-- ===== resultado =====
select n, case when ok then 'ok   ' else 'FALHA' end as r, caso, case when ok then '' else coalesce(obtido, '') end as obtido from _r order by n;
do $$ declare f int; t int; begin select count(*) filter (where not ok), count(*) into f, t from _r;
  if f > 0 then raise exception 'MATRIZ 0163: % falha(s) em % conferências', f, t; end if;
  raise notice 'MATRIZ 0163: tudo certo (% conferências)', t; end $$;
rollback;
