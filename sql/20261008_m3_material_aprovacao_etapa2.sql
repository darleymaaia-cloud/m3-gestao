-- M3: Etapa 2 (RASCUNHO de homologacao).
-- DEPENDE: sql/20261008_m3_material_reservas_etapa1.sql
-- NAO APLICAR NA PRODUCAO: ainda requer integracao da entrega fisica e ajustes de permissoes.
-- Aprovar reserva regular e autorizar excedente por funcoes atomicas, sem baixa fisica.

begin;

create or replace function public.m3_material_aprovar_regular(p_requisicao_id text)
returns jsonb
language plpgsql security definer set search_path = pg_catalog
as $func$
declare
  v_req public.m3_requisicoes_estoque%rowtype;
  v_item jsonb;
  v_item_id text;
  v_qtd numeric;
  v_contratado numeric;
  v_preco numeric;
  v_comprometido numeric;
  v_regular numeric;
  v_excedente numeric;
  v_excedente_total numeric := 0;
  v_regular_total numeric := 0;
  v_status text;
begin
  if auth.uid() is null then raise exception 'Autenticacao necessaria'; end if;
  if not (private.usuario_admin() or
    (private.usuario_setor() = 'estoque' and private.usuario_tem_permissao('estoque','editar')))
  then raise exception 'Sem permissao de aprovacao de material'; end if;

  select * into v_req from public.m3_requisicoes_estoque
  where id = p_requisicao_id for update;
  if not found then raise exception 'Requisicao nao encontrada'; end if;
  if v_req.status <> 'pendente' then
    raise exception 'Requisicao ja analisada (estado: %)',v_req.status;
  end if;
  if coalesce(jsonb_typeof(v_req.payload->'itens'),'null') <> 'array' then
    raise exception 'Requisicao sem lista de itens valida';
  end if;
  if jsonb_array_length(v_req.payload->'itens') = 0 then
    raise exception 'Requisicao sem itens validos';
  end if;
  if coalesce(v_req.projeto_id,'') = '' then raise exception 'Projeto/centro nao identificado'; end if;
  -- Validar tambem no banco: nao confiar apenas no formulario HTML.
  if coalesce(v_req.payload->>'projetoId','') <> v_req.projeto_id then
    raise exception 'Projeto da requisicao diverge do contrato selecionado';
  end if;
  if char_length(btrim(coalesce(v_req.payload->>'justificativa',''))) < 10
     or char_length(btrim(coalesce(v_req.payload->>'justificativa',''))) > 2000 then
    raise exception 'Justificativa obrigatoria de 10 a 2000 caracteres';
  end if;

  -- Ordem estavel previne inversao de travas entre requisicoes concorrentes.
  for v_item in select e.value from jsonb_array_elements(v_req.payload->'itens') e(value)
                order by e.value->>'id'
  loop
    v_item_id := nullif(btrim(v_item->>'id'),'');
    if v_item_id is null then raise exception 'Item sem identificador'; end if;
    if coalesce(v_item->>'qtdSolicitada','') !~ '^[0-9]+([.][0-9]{1,3})?$' then
      raise exception 'Quantidade invalida para o item %', v_item_id;
    end if;
    v_qtd := (v_item->>'qtdSolicitada')::numeric;
    if v_qtd <= 0 then raise exception 'Quantidade deve ser maior que zero'; end if;
    select i.quantidade, i.preco_licitado into v_contratado, v_preco
      from public.gdc_itens_centro i
      where i.centro_id = v_req.projeto_id and i.item_id = v_item_id
      for update;
    if not found then raise exception 'Item % ausente do contrato selecionado',v_item_id; end if;
    if exists(select 1 from public.m3_material_reservas
      where requisicao_id = v_req.id and centro_id = v_req.projeto_id and item_id = v_item_id)
    then raise exception 'Item % duplicado nesta requisicao',v_item_id; end if;

    select coalesce(sum(m.reservado_regular + m.entregue_regular),0)
       into v_comprometido
       from public.m3_material_reservas m
       where m.centro_id = v_req.projeto_id and m.item_id = v_item_id;
    v_regular := least(v_qtd,greatest(0,v_contratado-v_comprometido));
    v_excedente := v_qtd - v_regular;

    insert into public.m3_material_reservas
      (requisicao_id,centro_id,item_id,quantidade_solicitada,
       reservado_regular,valor_unitario_referencia)
    values(v_req.id,v_req.projeto_id,v_item_id,v_qtd,v_regular,v_preco);

    if v_regular > 0 then
      insert into public.m3_material_eventos
        (requisicao_id,centro_id,item_id,tipo,quantidade,referencia_idempotencia)
      values(v_req.id,v_req.projeto_id,v_item_id,'reserva_regular',v_regular,
         v_req.id || ':' || v_item_id || ':aprovar-regular');
    end if;
    v_regular_total := v_regular_total + v_regular;
    v_excedente_total := v_excedente_total + v_excedente;
  end loop;

  v_status := case when v_excedente_total > 0 then 'aguardando_excecao' else 'aprovado' end;
  update public.m3_requisicoes_estoque
  set status = v_status,
      payload = jsonb_set(payload,'{status}',to_jsonb(v_status),true),
      updated_at = now()
  where id = v_req.id;

  return jsonb_build_object('id',v_req.id,'status',v_status,
    'reservado_regular',v_regular_total,'excedente_pendente',v_excedente_total);
end;
$func$;

create or replace function public.m3_material_autorizar_excedente(
  p_requisicao_id text, p_justificativa text)
returns jsonb
language plpgsql security definer set search_path = pg_catalog
as $func$
declare
  v_req public.m3_requisicoes_estoque%rowtype;
  v_res public.m3_material_reservas%rowtype;
  v_excedente numeric;
  v_total numeric := 0;
  v_reason text := btrim(coalesce(p_justificativa,''));
begin
  if auth.uid() is null then raise exception 'Autenticacao necessaria'; end if;
  if not (private.usuario_admin() or
    private.usuario_tem_permissao('excecao_contratual','editar')) then
    raise exception 'Autorizacao especial obrigatoria para excedentes';
  end if;
  if char_length(v_reason) < 10 or char_length(v_reason) > 2000 then
    raise exception 'A justificativa deve conter de 10 a 2000 caracteres';
  end if;

  select * into v_req from public.m3_requisicoes_estoque
  where id = p_requisicao_id for update;
  if not found then raise exception 'Requisicao nao encontrada'; end if;
  if v_req.status <> 'aguardando_excecao' then
    raise exception 'Requisicao nao esta aguardando autorizacao especial';
  end if;

  for v_res in
    select * from public.m3_material_reservas
    where requisicao_id = p_requisicao_id
    order by centro_id,item_id
    for update
  loop
    v_excedente := v_res.quantidade_solicitada
      - (v_res.reservado_regular + v_res.entregue_regular
         + v_res.reservado_excepcional + v_res.entregue_excepcional);
    if v_excedente > 0 then
      update public.m3_material_reservas
      set reservado_excepcional = reservado_excepcional + v_excedente,
          justificativa_excecao = v_reason,
          autorizado_excecao_por = auth.uid(),
          autorizado_excecao_em = now(),
          atualizado_em = now()
      where requisicao_id = v_res.requisicao_id
        and centro_id = v_res.centro_id and item_id = v_res.item_id;

      insert into public.m3_material_eventos
        (requisicao_id,centro_id,item_id,tipo,quantidade,
         referencia_idempotencia,justificativa,metadados)
      values(v_res.requisicao_id,v_res.centro_id,v_res.item_id,
        'autorizacao_excepcional',v_excedente,
        v_req.id||':'||v_res.item_id||':excecao-autorizada',v_reason,
        jsonb_build_object('valor_unitario_referencia',v_res.valor_unitario_referencia,
          'valor_excedente_estimado',v_excedente*v_res.valor_unitario_referencia));

      v_total := v_total + v_excedente;
    end if;
  end loop;
  if v_total <= 0 then raise exception 'Nao existe excedente pendente'; end if;

  update public.m3_requisicoes_estoque
  set status='aprovado',
      payload=jsonb_set(payload,'{status}','"aprovado"'::jsonb,true),
      updated_at=now()
  where id = v_req.id;

  return jsonb_build_object('id',v_req.id,'status','aprovado',
     'excedente_autorizado',v_total,'autorizado_por',auth.uid());
end;
$func$;

revoke all on function public.m3_material_aprovar_regular(text) from public, anon;
revoke all on function public.m3_material_autorizar_excedente(text,text) from public, anon;
grant execute on function public.m3_material_aprovar_regular(text) to authenticated;
grant execute on function public.m3_material_autorizar_excedente(text,text) to authenticated;

commit;
