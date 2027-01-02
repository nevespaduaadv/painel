-- Matriz de testes da 0164 (modelos do construtor de relatórios).
-- Banco LOCAL e descartável, com perfis-teste-ficticios.sql aplicado e a 0164 instalada. Tudo roda numa transação desfeita no fim.
-- Uso: psql -v ON_ERROR_STOP=1 -f docs/qa/sql/0164-matriz.sql   → termina com "MATRIZ 0164: tudo certo (N conferências)".
-- Pessoas fictícias: administradora (1111) · equipe: 2222, 3333, 4444.
begin;
create temp table _r (n serial, caso text, ok boolean, obtido text) on commit drop;
grant all on _r to authenticated, anon; grant usage on sequence _r_n_seq to authenticated, anon;
create or replace function pg_temp.entra(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(p::text, ''), true); perform set_config('request.jwt.claim.role', case when p is null then 'anon' else 'authenticated' end, true); end $$;
create or replace function pg_temp.confere(p_caso text, p_ok boolean, p_obtido text default null) returns void language sql as $$
  insert into _r (caso, ok, obtido) values (p_caso, coalesce(p_ok, false), p_obtido) $$;
create or replace function pg_temp.tenta(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return ''; exception when others then return sqlstate; end $$;
create or replace function pg_temp.vejo() returns text language sql as $$
  select coalesce(string_agg(nome, ',' order by nome), '') from public.relatorio_modelos where nome like 'TM %' $$;

-- 2222 cria um modelo só dele e um compartilhado; 3333 cria um só dele
select pg_temp.entra('22222222-2222-2222-2222-222222222222');
set local role authenticated;
insert into public.relatorio_modelos (id, nome, base, config, compartilhado) values
  ('00000000-0000-4000-8000-0000000000a1', 'TM A pessoal', 'tarefas', '{"cols":["titulo"]}', false),
  ('00000000-0000-4000-8000-0000000000a2', 'TM B equipe', 'processos', '{"cols":["numero_cnj"]}', true);
select pg_temp.confere('1. quem cria recebe a autoria', (select count(*) from public.relatorio_modelos where id in ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000a2') and created_by = '22222222-2222-2222-2222-222222222222') = 2);
select pg_temp.confere('2. não cria em nome de outra pessoa', pg_temp.tenta($$insert into public.relatorio_modelos (nome, base, created_by) values ('TM falso', 'tarefas', '33333333-3333-3333-3333-333333333333')$$) = '42501',
  pg_temp.tenta($$insert into public.relatorio_modelos (nome, base, created_by) values ('TM falso', 'tarefas', '33333333-3333-3333-3333-333333333333')$$));
select pg_temp.confere('3. nome vazio, base inválida e formato que não é objeto são recusados',
  pg_temp.tenta($$insert into public.relatorio_modelos (nome, base) values ('  ', 'tarefas')$$) = '23514'
  and pg_temp.tenta($$insert into public.relatorio_modelos (nome, base) values ('TM x', 'Tarefas; drop')$$) = '23514'
  and pg_temp.tenta($$insert into public.relatorio_modelos (nome, base, config) values ('TM x', 'tarefas', '[1]')$$) = '23514');
reset role;
select pg_temp.entra('33333333-3333-3333-3333-333333333333');
set local role authenticated;
insert into public.relatorio_modelos (id, nome, base) values ('00000000-0000-4000-8000-0000000000a3', 'TM C pessoal', 'tarefas');
select pg_temp.confere('4. colega vê o compartilhado e o próprio, não o pessoal de outra pessoa', pg_temp.vejo() = 'TM B equipe,TM C pessoal', pg_temp.vejo());
with u as (update public.relatorio_modelos set nome = 'TM B alterado' where id = '00000000-0000-4000-8000-0000000000a2' returning 1)
select pg_temp.confere('5. colega não altera o compartilhado de outra pessoa', (select count(*) from u) = 0);
with d as (delete from public.relatorio_modelos where id = '00000000-0000-4000-8000-0000000000a2' returning 1)
select pg_temp.confere('6. colega não exclui o compartilhado de outra pessoa', (select count(*) from d) = 0);
with u as (update public.relatorio_modelos set compartilhado = true, config = '{"cols":["titulo","prazo"]}' where id = '00000000-0000-4000-8000-0000000000a3' returning 1)
select pg_temp.confere('7. dono altera e compartilha o próprio', (select count(*) from u) = 1);
select pg_temp.confere('8. dono não passa a autoria para outra pessoa', pg_temp.tenta($$update public.relatorio_modelos set created_by = '44444444-4444-4444-4444-444444444444', compartilhado = false where id = '00000000-0000-4000-8000-0000000000a3'$$) = '42501',
  pg_temp.tenta($$update public.relatorio_modelos set created_by = '44444444-4444-4444-4444-444444444444', compartilhado = false where id = '00000000-0000-4000-8000-0000000000a3'$$));
reset role;
select pg_temp.entra('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select pg_temp.confere('9. administradora vê os compartilhados, não os pessoais dos outros', pg_temp.vejo() = 'TM B equipe,TM C pessoal', pg_temp.vejo());
with u as (update public.relatorio_modelos set nome = 'TM B revisto' where id = '00000000-0000-4000-8000-0000000000a2' returning 1)
select pg_temp.confere('10. administradora altera um compartilhado', (select count(*) from u) = 1);
with d as (delete from public.relatorio_modelos where id = '00000000-0000-4000-8000-0000000000a3' returning 1)
select pg_temp.confere('11. administradora exclui um compartilhado', (select count(*) from d) = 1);
reset role;
select pg_temp.entra('22222222-2222-2222-2222-222222222222');
set local role authenticated;
with d as (delete from public.relatorio_modelos where id = '00000000-0000-4000-8000-0000000000a1' returning 1)
select pg_temp.confere('12. dono exclui o próprio', (select count(*) from d) = 1);
reset role;
select pg_temp.confere('13. quem não tem login não lê nem grava',
  not has_table_privilege('anon', 'public.relatorio_modelos', 'select') and not has_table_privilege('anon', 'public.relatorio_modelos', 'insert'));
select pg_temp.confere('14. a tabela tem as regras de acesso ligadas, com quatro políticas',
  (select relrowsecurity from pg_class where oid = 'public.relatorio_modelos'::regclass) and (select count(*) from pg_policy where polrelid = 'public.relatorio_modelos'::regclass) = 4);

select n, case when ok then 'ok   ' else 'FALHA' end as r, caso, case when ok then '' else coalesce(obtido, '') end as obtido from _r order by n;
do $$ declare f int; t int; begin select count(*) filter (where not ok), count(*) into f, t from _r;
  if f > 0 then raise exception 'MATRIZ 0164: % falha(s) em % conferências', f, t; end if;
  raise notice 'MATRIZ 0164: tudo certo (% conferências)', t; end $$;
rollback;
