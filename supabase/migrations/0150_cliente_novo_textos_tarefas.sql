-- 0150 — Cliente novo: textos das tarefas automáticas em dia (07/12/2026)
-- Pedido da sócia. As descrições estavam desatualizadas:
--   • a de onboarding dizia que o sistema envia as boas-vindas 5 min após o cadastro; o envio automático está desligado desde 27/11 (0128)
--     e é feito pelo botão “Enviar boas-vindas”, no cartão Onboarding da aba Acompanhamento do cliente;
--   • a da auditoria dizia que a agenda vai ao cliente ao receber o formulário; desde a 0063 o link só sai com a entrada confirmada;
--   • a de monitoramento citava o Escavador, que não é mais a ferramenta usada.
-- Só textos. Responsáveis, prazos e regras são os da 0149. Tarefas já abertas não são alteradas.
-- Reversão: reaplicar public.fluxo_novo_cliente() da 0149.
create or replace function public.fluxo_novo_cliente() returns trigger language plpgsql security definer set search_path = public as $$
declare novo boolean := (tg_op = 'INSERT');
        virou_divida boolean := (tg_op = 'UPDATE' and coalesce(new.tem_divida_atraso,false) and not coalesce(old.tem_divida_atraso,false));
        resp_onb uuid; resp_jur uuid; resp_aco uuid; resp_ctl uuid; nuc_ctl text;
begin
  if not (novo or virou_divida) then return new; end if;
  resp_onb := public.responsavel_padrao('acompanhamento_pj'); resp_jur := public.responsavel_padrao('juridico'); resp_aco := public.responsavel_padrao('acordos');
  if novo then
    insert into public.tarefas (titulo, descricao, cliente_id, responsavel_id, nucleo, prazo, prioridade)
    values ('Onboarding: conferir cadastro, contato principal e boas-vindas (D0)', E'As boas-vindas com o link do formulário não saem sozinhas: envie pelo botão “Enviar boas-vindas”, no cartão Onboarding da aba Acompanhamento do cliente (precisa do WhatsApp no contato principal).\nConfira a ficha, a pasta no Drive e o dossiê (gravações/transcrições do fechamento).', new.id, coalesce(new.responsavel_onboarding_id, resp_onb), 'acompanhamento_pj', current_date + 2, 1),
           ('Onboarding: iniciar auditoria ONB (dossiê, gravações, promessas da venda)', 'Comece antes de o formulário voltar. Ao receber o formulário, o sistema abre a tarefa de conferência; o link da agenda só vai ao cliente depois da entrada confirmada.', new.id, coalesce(new.responsavel_onboarding_id, resp_onb), 'acompanhamento_pj', current_date + 5, 2),
           ('Monitoramento: cadastrar CNPJ/CPFs do cliente e iniciar checagem', 'Preencha a aba Monitoramento do cliente (documentos monitorados, próxima checagem).', new.id, resp_jur, 'juridico', current_date + 3, 2);
    -- 0149: a controladoria acompanha o cadastro do cliente novo e completa o que faltar
    select c.id, c.nucleo into resp_ctl, nuc_ctl
      from public.escritorio e join public.colaboradores c
        on c.id::text = coalesce(nullif(e.dados->>'cadastro_cliente_id', ''), nullif(e.dados->>'conferencia_protocolo_id', ''))
     where e.id = 'juridico' and c.ativo;
    insert into public.tarefas (titulo, descricao, cliente_id, responsavel_id, nucleo, prazo, prioridade)
    values ('Controladoria: acompanhar o cadastro do cliente e completar as informações',
            E'Cliente novo. Confira a ficha e complete o que faltar: dados cadastrais e contatos, contratos, processos e pastas, responsáveis de cada frente.\nAcompanhe até o cadastro ficar completo.',
            new.id, coalesce(resp_ctl, new.responsavel_onboarding_id, resp_onb),
            case when resp_ctl is not null and nuc_ctl in ('juridico','acordos','acompanhamento_pj','pos_vendas','comercial','marketing','administrativo','rh','socios','financeiro') then nuc_ctl else 'acompanhamento_pj' end,
            current_date + 2, 2);
    insert into public.monitoramentos (cliente_id, status, responsavel_id, proxima_checagem)
    values (new.id, 'em_monitoramento', resp_jur, current_date + 3) on conflict (cliente_id) do nothing;
  end if;
  if (novo and coalesce(new.tem_divida_atraso,false)) or virou_divida then
    if not exists (select 1 from public.negociacoes where cliente_id = new.id) then
      insert into public.negociacoes (cliente_id, titulo, etapa, responsavel_id, proximo_passo)
      values (new.id, 'Acompanhamento — '||coalesce(new.nome_fantasia, new.dados->>'nome', new.id), 'iniciar', resp_aco, 'Levantar bancos, valores e situação de cada dívida em atraso');
      insert into public.tarefas (titulo, descricao, cliente_id, responsavel_id, nucleo, prazo, prioridade)
      values ('Acordos: iniciar acompanhamento das dívidas em atraso', 'Cliente marcado com dívida em atraso. Abra uma negociação por banco/contrato.', new.id, resp_aco, 'acordos', current_date + 5, 2);
    end if;
  end if;
  return new;
end $$;
