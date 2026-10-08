-- M3: Etapa 3 - entrega fisica transacional e vinculacao explicita.
-- RASCUNHO NA BRANCH: NAO APLICAR EM PRODUCAO SEM TESTES ISOLADOS.
-- Depende das etapas 1 e 2. Nao utiliza gdc_lancamentos para baixa quantitativa;
-- gdc_lancamentos/saldo sao estruturas financeiras legadas independentes.

begin;

create table if not exists public.m3_material_vinculos_estoque (
  centro_id text not null,
  item_id text not null,
  inv_item_id text not null references public.inv_itens(id) on delete restrict,
  inv_centro_id text not null references public.inv_centros_custo(id) on delete restrict,
  registrado_por uuid references auth.users(id) default auth.uid(),
  registrado_em timestamptz not null default now(),
  primary key(centro_id,item_id),
  foreign key(centro_id,item_id)
    references public.gdc_itens_centro(centro_id,item_id) on delete restrict
);

comment on table public.m3_material_vinculos_estoque is
  'Mapeamento EXPLICITO de item contratual a item/centro do estoque fisico. Nunca vincular somente pelo nome.';

alter table public.m3_material_vinculos_estoque enable row level security;
revoke all on public.m3_material_vinculos_estoque from anon, authenticated;
grant select,insert,update,delete on public.m3_material_vinculos_estoque to authenticated;

create policy m3_material_vinculos_ler on public.m3_material_vinculos_estoque
  for select to authenticated using (
    private.usuario_admin()
    or private.usuario_tem_permissao('contratos','visualizar')
    or private.usuario_tem_permissao('estoque','visualizar')
  );
create policy m3_material_vinculos_inserir on public.m3_material_vinculos_estoque
  for insert to authenticated with check (private.usuario_admin());
create policy m3_material_vinculos_editar on public.m3_material_vinculos_estoque
  for update to authenticated using (private.usuario_admin())
  with check (private.usuario_admin());
create policy m3_material_vinculos_excluir on public.m3_material_vinculos_estoque
  for delete to authenticated using (private.usuario_admin());

create or replace function public.m3_material_confirmar_entrega(
  p_requisicao_id text,
  p_referencia_entrega text,
  p_itens jsonb
) returns jsonb
language plpgsql security definer set search_path = pg_catalog
as $func$
declare
  v_req public.m3_requisicoes_estoque%rowtype;
  v_input jsonb;
  v_item_id text;
  v_qtd numeric;
  v_regular numeric;
  v_excepcional numeric;
  v_saldo_fisico numeric;
  v_item public.inv_itens%rowtype;
  v_res public.m3_material_reservas%rowtype;
  v_vinc public.m3_material_vinculos_estoque%rowtype;
  v_mov_id text;
  v_entregue numeric := 0;
  v_pendente numeric := 0;
  v_excedente_pendente numeric := 0;
  v_novo_status text;
  v_ref text := btrim(coalesce(p_referencia_entrega,''));
begin
  if auth.uid() is null then raise exception 'Autenticacao necessaria'; end if;
  if not (private.usuario_admin() or
    (private.usuario_setor()='estoque' and private.usuario_tem_permissao('estoque','editar')))
    or not private.usuario_tem_permissao('inventario','inserir')
  then raise exception 'Sem permissao para confirmar entrega e movimentar estoque'; end if;
  if char_length(v_ref)<8 or char_length(v_ref)>120
    or v_ref !~ '^[A-Za-z0-9_-]+$' then
    raise exception 'Referencia de entrega invalida';
  end if;
  if coalesce(jsonb_typeof(p_itens),'null') <> 'array' then
    raise exception 'Itens de entrega devem formar um array';
  end if;
  if jsonb_array_length(p_itens)=0 then raise exception 'Entrega sem itens'; end if;
  if jsonb_array_length(p_itens)>100 then raise exception 'Limite de 100 itens por entrega'; end if;

  select * into v_req from public.m3_requisicoes_estoque
    where id=p_requisicao_id for update;
  if not found then raise exception 'Requisicao nao encontrada'; end if;
  -- Verificar idempotencia ANTES do status final. Uma repeticao apos
  -- a conclusao da requisicao deve ser reconhecida, nunca reexecutada.
  -- Repeticao da mesma referencia nunca produz uma segunda baixa fisica.
  if exists (select 1 from public.m3_material_eventos
     where requisicao_id=v_req.id and metadados->>'referencia_entrega'=v_ref
       and tipo in ('entrega_regular','entrega_excepcional')) then
    return jsonb_build_object('id',v_req.id,'duplicado',true,
      'mensagem','Entrega ja registrada. Nenhuma nova movimentacao executada.');
  end if;
  if v_req.status not in ('aprovado','aguardando_excecao','atendido_parcial') then
    raise exception 'Requisicao nao esta liberada para entrega (estado: %)',v_req.status;
  end if;

  -- Todos os itens sao processados dentro da mesma transacao PostgreSQL.
  -- IDs repetidos sao proibidos para nao alocar duas vezes a mesma reserva.
  if (select count(*) from jsonb_array_elements(p_itens)) <>
     (select count(distinct x.value->>'id') from jsonb_array_elements(p_itens) x(value)) then
    raise exception 'Itens duplicados no lote de entrega';
  end if;

  for v_input in
    select x.value from jsonb_array_elements(p_itens) x(value)
    order by x.value->>'id'
  loop
    v_item_id := nullif(btrim(v_input->>'id'),'');
    if v_item_id is null or coalesce(v_input->>'quantidade','') !~ '^[0-9]+([.][0-9]{1,3})?$' then
      raise exception 'Item ou quantidade de entrega invalida';
    end if;
    v_qtd := (v_input->>'quantidade')::numeric;
    if v_qtd <= 0 then raise exception 'Quantidade de entrega deve ser positiva'; end if;

    select * into v_res from public.m3_material_reservas
      where requisicao_id=v_req.id and centro_id=v_req.projeto_id and item_id=v_item_id
      for update;
    if not found then raise exception 'Item % nao aprovado nem reservado',v_item_id; end if;
    if v_qtd > v_res.reservado_regular+v_res.reservado_excepcional then
      raise exception 'Entrega de % supera reserva disponivel para item %',v_qtd,v_item_id;
    end if;

    select * into v_vinc from public.m3_material_vinculos_estoque
      where centro_id=v_res.centro_id and item_id=v_res.item_id;
    if not found then
      raise exception 'Vinculo do item % com estoque fisico nao configurado',v_item_id;
    end if;

    select * into v_item from public.inv_itens
      where id=v_vinc.inv_item_id for update;
    if not found then raise exception 'Item de estoque vinculado nao encontrado'; end if;
    if coalesce(btrim(v_item.unidade),'') = '' then
      raise exception 'Item de estoque % sem unidade cadastrada',v_vinc.inv_item_id;
    end if;
    if lower(btrim(v_item.unidade)) is distinct from lower(btrim(
      (select unidade from public.gdc_itens_centro
       where centro_id=v_res.centro_id and item_id=v_res.item_id)
    )) then
      raise exception 'Unidade divergente no vinculo de estoque para o item %',v_item_id;
    end if;

    select coalesce(v_item.atual_base,0) +
      coalesce(sum(case when tipo='entrada' then quantidade else -quantidade end),0)
      into v_saldo_fisico
      from public.inv_movimentacoes where item_id=v_vinc.inv_item_id;
    if v_saldo_fisico < v_qtd then
      raise exception 'Estoque fisico insuficiente para item %: % disponiveis',
        v_item_id,v_saldo_fisico;
    end if;

    v_regular := least(v_qtd,v_res.reservado_regular);
    v_excepcional := v_qtd-v_regular;
    v_mov_id := 'IM-M3-'||gen_random_uuid()::text;

    insert into public.inv_movimentacoes
       (id,item_id,centro_id,tipo,quantidade,valor_unitario,data)
    values(v_mov_id,v_vinc.inv_item_id,v_vinc.inv_centro_id,
       'saida',v_qtd,v_res.valor_unitario_referencia,current_date);

    update public.m3_material_reservas
    set reservado_regular=reservado_regular-v_regular,
        entregue_regular=entregue_regular+v_regular,
        reservado_excepcional=reservado_excepcional-v_excepcional,
        entregue_excepcional=entregue_excepcional+v_excepcional,
        atualizado_em=now()
    where requisicao_id=v_res.requisicao_id
      and centro_id=v_res.centro_id and item_id=v_res.item_id;

    if v_regular>0 then
      insert into public.m3_material_eventos
         (requisicao_id,centro_id,item_id,tipo,quantidade,
          referencia_idempotencia,metadados)
      values(v_req.id,v_res.centro_id,v_item_id,'entrega_regular',v_regular,
        v_req.id||':entrega:'||v_ref||':'||v_item_id||':regular',
        jsonb_build_object('movimentacao_id',v_mov_id,'referencia_entrega',v_ref));
    end if;
    if v_excepcional>0 then
      insert into public.m3_material_eventos
         (requisicao_id,centro_id,item_id,tipo,quantidade,
          referencia_idempotencia,metadados)
      values(v_req.id,v_res.centro_id,v_item_id,'entrega_excepcional',v_excepcional,
        v_req.id||':entrega:'||v_ref||':'||v_item_id||':excepcional',
        jsonb_build_object('movimentacao_id',v_mov_id,'referencia_entrega',v_ref));
    end if;

    v_entregue := v_entregue + v_qtd;
  end loop;

  select coalesce(sum(quantidade_solicitada - entregue_regular - entregue_excepcional),0),
         coalesce(sum(quantidade_solicitada -
           reservado_regular-entregue_regular-reservado_excepcional-entregue_excepcional),0)
     into v_pendente,v_excedente_pendente
  from public.m3_material_reservas where requisicao_id=v_req.id;
  v_novo_status := case
    when v_pendente=0 then 'atendido'
    when v_excedente_pendente>0 then 'aguardando_excecao'
    else 'atendido_parcial' end;

  update public.m3_requisicoes_estoque
     set status=v_novo_status,
         payload=jsonb_set(payload,'{status}',to_jsonb(v_novo_status),true),
         updated_at=now()
     where id=v_req.id;

  return jsonb_build_object('id',v_req.id,'status',v_novo_status,
    'entregue_nesta_operacao',v_entregue,'pendente',v_pendente,
    'referencia_entrega',v_ref,'duplicado',false);
end;
$func$;

revoke all on function public.m3_material_confirmar_entrega(text,text,jsonb) from public,anon;
grant execute on function public.m3_material_confirmar_entrega(text,text,jsonb) to authenticated;

commit;
