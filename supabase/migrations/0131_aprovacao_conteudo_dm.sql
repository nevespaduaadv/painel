-- 0131 · Aviso de conteúdo para aprovação também por conversa privada (DM) com o robô "Painel Neves Pádua" (pedido da sócia, 29/11/2026).
-- escritorio('discord').canal_aprovacao passa a aceitar vários IDs separados por vírgula: canal do servidor e/ou o ID da conversa
-- privada de cada sócia com o robô (o robô já participa dessas conversas, que são as dos resumos diários). Uma mensagem por destino.
-- Para desfazer: reaplicar a função pauta_aprovacao_avisar da 0130.
create or replace function public.pauta_aprovacao_avisar() returns trigger
language plpgsql security definer set search_path = public as $$
declare quem text; ap uuid; canais text; canal text; painel text; anexos text; quando text; msg text;
begin
  if new.status <> 'em_aprovacao' then return null; end if;
  if tg_op = 'UPDATE' and old.status = 'em_aprovacao' then return null; end if;
  quem := coalesce((select b.marca from public.mencoes_base() b where b.perfil_id = auth.uid()), 'Equipe');
  quando := case when new.data_prevista is not null then ' · previsto para ' || to_char(new.data_prevista, 'DD/MM') else '' end;
  for ap in select (jsonb_array_elements_text(coalesce(dados->'aprovadores', '[]'::jsonb)))::uuid from public.escritorio where id = 'marketing_aprovacao' loop
    insert into public.notificacoes (perfil_id, titulo, texto, link)
    values (ap, 'Conteúdo para aprovação: ' || left(new.titulo, 80), quem || ' enviou para aprovação' || quando || '.', '#marketing');
  end loop;
  select nullif(dados->>'canal_aprovacao', '') into canais from public.escritorio where id = 'discord';
  if canais is not null then
    painel := public.painel_url();
    anexos := substring(coalesce(new.descricao, '') from 'Anexos no cartão de produção: ([^\n]+)');
    msg := '🗂️ **Novo conteúdo para aprovação**' || E'\n' || '**' || left(new.titulo, 200) || '**' || ' · ' || new.formato || quando || E'\n' || 'Enviado por ' || quem
        || case when nullif(new.link_criativo, '') is not null then E'\n' || 'Criativo: ' || new.link_criativo else '' end
        || case when anexos is not null then E'\n' || 'Anexos no cartão: ' || left(anexos, 600) else '' end
        || E'\n' || 'Abrir a pauta: ' || coalesce(painel, '') || '/#marketing';
    -- um ou mais destinos: canal do servidor ou conversa privada (DM) com o robô Painel Neves Pádua
    for canal in select distinct x from regexp_split_to_table(canais, '[^0-9]+') x where length(x) between 15 and 22 loop
      insert into public.discord_fila (canal_discord, texto, referencia) values (canal, msg, 'pauta:' || new.id::text);
    end loop;
  end if;
  return null;
exception when others then return null;   -- aviso nunca impede o envio para a pauta
end $$;

select 'ok 0131' as resultado;
