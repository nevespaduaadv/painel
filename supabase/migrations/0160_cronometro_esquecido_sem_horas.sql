-- 0160 — Cronômetro esquecido ligado: passou de 12 horas, parar NÃO grava horas (decisão da sócia, 14/12/2026).
--
-- Antes (produção): parar gravava as horas corridas num lançamento; a tabela só aceita até 24 h por lançamento
-- (apontamentos_horas_horas_check), então um cronômetro ligado por mais de 24 h não parava mais (caso de 14/12: 654 h).
-- A 0106 (teto de 8 h com aviso na descrição) nunca foi aplicada em produção e fica substituída por esta.
--
-- Agora: acima de 12 h, o cronômetro é encerrado sem lançamento e a pessoa recebe um aviso no sino com quando ele foi
-- ligado e em qual tarefa, para lançar o tempo trabalhado à mão em Horas. Até 12 h, tudo como antes.
-- Descartar (p_descartar) continua igual. Idempotente.
create or replace function public.ts_cronometro_parar(p_descricao text default null, p_descartar boolean default false)
returns public.apontamentos_horas language plpgsql security definer set search_path = public as $$
declare me uuid := public.meu_colaborador(); c public.ts_cronometros; a public.apontamentos_horas; mins numeric; onde text;
begin
  select * into c from public.ts_cronometros where colaborador_id = me;
  if c.colaborador_id is null then raise exception 'Nenhum cronômetro rodando.'; end if;
  delete from public.ts_cronometros where colaborador_id = me;
  if p_descartar then return null; end if;
  mins := greatest(5, ceil(extract(epoch from (now() - c.inicio)) / 60 / 5) * 5);
  if mins > 12 * 60 then
    -- esquecido ligado: encerra sem gravar horas; o aviso guarda o início, para o lançamento à mão
    begin
      onde := coalesce((select t.titulo from public.tarefas t where t.id = c.tarefa_id), nullif(btrim(coalesce(c.descricao, '')), ''));
      if auth.uid() is not null then
        insert into public.notificacoes (perfil_id, titulo, texto, link)
        values (auth.uid(), 'Cronômetro parado sem gravar horas',
                'Ficou ligado por ' || round(mins / 60.0) || ' h, desde ' || to_char(c.inicio at time zone 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24"h"MI')
                || coalesce(' (' || left(onde, 80) || ')', '') || '. Lance o tempo que você trabalhou em Horas.', '#horas');
      end if;
    exception when others then null;   -- o aviso nunca impede de parar
    end;
    return null;
  end if;
  insert into public.apontamentos_horas (colaborador_id, data, horas, inicio, fim, cliente_id, tarefa_id, processo_id, tipo_atividade, descricao, cobravel, created_by)
  values (me, (c.inicio at time zone 'America/Sao_Paulo')::date, round(mins / 60.0, 2), (c.inicio at time zone 'America/Sao_Paulo')::time, (now() at time zone 'America/Sao_Paulo')::time,
          c.cliente_id, c.tarefa_id, c.processo_id, coalesce(c.tipo_atividade, 'outro'), coalesce(p_descricao, c.descricao),
          coalesce((select cobravel_padrao from public.ts_atividades where codigo = c.tipo_atividade), true), auth.uid())
  returning * into a;
  return a;
end $$;
grant execute on function public.ts_cronometro_parar(text, boolean) to authenticated;
select 'ok 0160' as resultado;
