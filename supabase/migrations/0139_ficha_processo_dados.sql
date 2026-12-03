-- 0139 — Ficha do processo: dados (03/12/2026, sócia)
--  A) DataJud: 97% das consultas falhavam. O lote de 40 saía de uma vez, em horário comercial, e o CNJ recusava (HTTP 429) ou
--     estourava o tempo. Passa a sair aos poucos (3 a cada 5 minutos, todos os dias, o dia todo). O índice do TJDFT estava errado.
--  B) Vara: processos sem vara recebem o órgão das publicações (de preferência o de 1º grau) e passam a receber sozinhos.
--  C) Andamentos que são cópia de publicação: texto limpo (rótulo no lugar do código, sem restos de formatação).
--     Nada é apagado: a ficha deixa de repetir a intimação na aba Andamentos (ela fica em Publicações).
-- Idempotente.

-- ============================== A) DataJud ==============================
create or replace function public.datajud_alias(p_numero text) returns text language plpgsql immutable as $$
declare d text := regexp_replace(coalesce(p_numero,''), '[^0-9]', '', 'g'); j text; tr text; uf text;
begin
  if length(d) <> 20 then return null; end if;
  j := substr(d, 14, 1); tr := substr(d, 15, 2);
  uf := case tr when '01' then 'ac' when '02' then 'al' when '03' then 'ap' when '04' then 'am' when '05' then 'ba' when '06' then 'ce' when '07' then 'df' when '08' then 'es'
                when '09' then 'go' when '10' then 'ma' when '11' then 'mt' when '12' then 'ms' when '13' then 'mg' when '14' then 'pa' when '15' then 'pb' when '16' then 'pr'
                when '17' then 'pe' when '18' then 'pi' when '19' then 'rj' when '20' then 'rn' when '21' then 'rs' when '22' then 'ro' when '23' then 'rr' when '24' then 'sc'
                when '25' then 'se' when '26' then 'sp' when '27' then 'to' end;
  return case j
    when '1' then 'stf' when '3' then 'stj'
    when '4' then 'trf' || (tr::int)::text
    when '5' then case when tr = '00' then 'tst' else 'trt' || (tr::int)::text end
    when '6' then case when tr = '00' then 'tse' else 'tre-' || uf end
    when '7' then 'stm'
    when '8' then case when uf is null then null when uf = 'df' then 'tjdft' else 'tj' || uf end   -- o índice do DF é tjdft
    when '9' then case when uf is null then null else 'tjm' || uf end
    else null end;
end $$;

-- "lote_por_hora" passa a valer por rodada (o nome da chave fica, para não mexer na função que a lê)
update public.regras set dados = dados || '{"lote_por_hora": 3}'::jsonb where id = 'datajud';

do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'datajud_solicitar';
  perform cron.schedule('datajud_solicitar', '2-59/5 * * * *', $c$select public.datajud_solicitar()$c$);
exception when others then raise notice 'cron indisponível: %', sqlerrm;
end $$;

-- os processos do DF, que davam "índice não encontrado", voltam para a fila
update public.processos set datajud_consulta_em = null, datajud_erro = null
 where datajud_erro like 'HTTP 404%' and public.datajud_alias(numero_cnj) = 'tjdft';

-- ============================== B) Vara pelas publicações ==============================
create or replace function public.processo_vara_das_publicacoes(p_processo uuid) returns text
language sql stable security definer set search_path = public as $$
  select btrim(b.orgao) from public.publicacoes b
   where b.processo_id = p_processo and coalesce(btrim(b.orgao), '') <> ''
   order by (b.orgao ~* '(vara|juizado|upj|foro|comarca|unidade|ju[ií]zo)') desc, b.data_disponibilizacao desc nulls last
   limit 1
$$;
revoke all on function public.processo_vara_das_publicacoes(uuid) from public, anon;

create or replace function public.publicacao_preenche_vara() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.processo_id is not null and coalesce(btrim(new.orgao), '') <> '' then
    update public.processos p set vara = public.processo_vara_das_publicacoes(p.id)
     where p.id = new.processo_id and coalesce(btrim(p.vara), '') = '';
  end if;
  return null;
exception when others then return null;   -- nunca atrapalha a chegada da publicação
end $$;
drop trigger if exists publicacao_preenche_vara on public.publicacoes;
create trigger publicacao_preenche_vara after insert or update of processo_id, orgao on public.publicacoes
  for each row execute function public.publicacao_preenche_vara();

-- ============================== C) Texto dos andamentos vindos de publicação ==============================
create or replace function public.andamento_texto_limpo(p text) returns text language plpgsql immutable as $$
declare t text := coalesce(p, ''); cab text; resto text; cod text;
begin
  -- restos de página: <style>…</style>, marcações e regras de CSS soltas (body{…}; #divHeader{…})
  t := regexp_replace(t, '<style.*?</style>', ' ', 'gi');
  t := regexp_replace(t, '<[a-zA-Z/!][^>]{0,250}>', ' ', 'g');
  t := regexp_replace(t, '[#.]?[A-Za-z][A-Za-z0-9_-]*\s*\{[^{}]{0,250}\}\s*;?', ' ', 'g');
  t := replace(t, '&nbsp;', ' ');
  -- 1ª linha "codigo · tribunal · órgão": o código vira o rótulo que a equipe lê
  cab := split_part(t, E'\n', 1); resto := case when position(E'\n' in t) > 0 then substr(t, position(E'\n' in t)) else '' end;
  cod := btrim(split_part(cab, '·', 1));
  if cod ~ '^[a-z]+(_[a-z]+)*$' and cab like '%·%' then cab := public.publicacao_tipo_rotulo(cod) || substr(cab, position('·' in cab) - 1); end if;
  cab := regexp_replace(cab, '(\s*·\s*)+$', '');
  t := cab || resto;
  t := regexp_replace(t, '[ \t]{2,}', ' ', 'g');
  t := regexp_replace(t, E'\\n[ \\t]*(\\n[ \\t]*)+', E'\n', 'g');
  return btrim(t);
end $$;

create or replace function public.andamento_limpa_texto() returns trigger language plpgsql as $$
begin
  if new.fonte in ('djen', 'sync') then new.descricao := coalesce(nullif(public.andamento_texto_limpo(new.descricao), ''), new.descricao); end if;
  return new;
exception when others then return new;   -- nunca atrapalha a gravação do andamento
end $$;
drop trigger if exists andamento_limpa_texto on public.andamentos;
create trigger andamento_limpa_texto before insert on public.andamentos
  for each row execute function public.andamento_limpa_texto();

-- ============================== carga única, silenciosa (sem auditoria nem avisos) ==============================
do $$
declare r record;
begin
  set local session_replication_role = replica;
  update public.processos p set vara = public.processo_vara_das_publicacoes(p.id)
   where coalesce(btrim(p.vara), '') = '' and public.processo_vara_das_publicacoes(p.id) is not null;
  for r in select id, descricao from public.andamentos where fonte in ('djen', 'sync') loop
    if public.andamento_texto_limpo(r.descricao) is distinct from r.descricao and public.andamento_texto_limpo(r.descricao) <> '' then
      begin update public.andamentos set descricao = public.andamento_texto_limpo(r.descricao) where id = r.id;
      exception when unique_violation then null; end;
    end if;
  end loop;
  set local session_replication_role = origin;
end $$;

select 'ok 0139' as resultado,
       (select count(*) from public.processos where coalesce(btrim(vara), '') = '') as sem_vara,
       (select dados->>'lote_por_hora' from public.regras where id = 'datajud') as lote;
