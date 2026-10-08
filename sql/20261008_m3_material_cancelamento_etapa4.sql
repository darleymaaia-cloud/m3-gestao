-- M3 etapa 4: cancelamento auditable e liberacao da parte NAO entregue.
-- SOMENTE PREPARADO EM BRANCH; depende das etapas 1-3.
begin;
create or replace function public.m3_material_cancelar_requisicao(
  p_requisicao_id text, p_motivo text
) returns jsonb
language plpgsql security definer set search_path = pg_catalog
as $func$
declare
  v_req public.m3_requisicoes_estoque%rowtype;
  v_res public.m3_material_reservas%rowtype;
  v_qtd_liberada numeric := 0;
  v_parcela numeric;
  v_entregue numeric := 0;
  v_motivo text := btrim(coalesce(p_motivo,''));
  v_status text;
begin
  if auth.uid() is null then raise exception 'Autenticacao necessaria'; end if;
  if char_length(v_motivo)<10 or char_length(v_motivo)>2000 then
    raise exception 'Motivo deve ter entre 10 e 2000 caracteres';
  end if;

  select * into v_req from public.m3_requisicoes_estoque
    where id=p_requisicao_id for update;
  if not found then raise exception 'Requisicao nao encontrada'; end if;
  if v_req.status not in ('pendente','aguardando_excecao','aprovado','atendido_parcial') then
    raise exception 'Estado nao permite cancelamento: %',v_req.status;
  end if;
  if not (private.usuario_admin()
    or (private.usuario_setor()='estoque'
        and private.usuario_tem_permissao('estoque','editar'))
    or (v_req.status='pendente' and v_req.solicitante_id=auth.uid()
        and private.usuario_tem_permissao('solicitacao','excluir')))
  then raise exception 'Sem permissao para cancelar requisicao'; end if;

  for v_res in select * from public.m3_material_reservas
    where requisicao_id=v_req.id order by centro_id,item_id for update
  loop
    v_parcela := v_res.reservado_regular + v_res.reservado_excepcional;
    v_entregue := v_entregue + v_res.entregue_regular + v_res.entregue_excepcional;
    if v_parcela>0 then
      insert into public.m3_material_eventos(
        requisicao_id,centro_id,item_id,tipo,quantidade,
        referencia_idempotencia,justificativa,metadados)
      values(v_req.id,v_res.centro_id,v_res.item_id,'liberacao_reserva',
        v_parcela,v_req.id||':'||v_res.item_id||':cancelamento',
        v_motivo,jsonb_build_object(
          'reserva_regular_liberada',v_res.reservado_regular,
          'reserva_excepcional_liberada',v_res.reservado_excepcional));
      update public.m3_material_reservas
       set reservado_regular=0,reservado_excepcional=0,atualizado_em=now()
       where requisicao_id=v_res.requisicao_id
        and centro_id=v_res.centro_id and item_id=v_res.item_id;
      v_qtd_liberada := v_qtd_liberada + v_parcela;
    end if;
  end loop;

  v_status := case when v_entregue>0 then 'finalizado_parcial' else 'cancelado' end;
  update public.m3_requisicoes_estoque
   set status=v_status,
       payload=jsonb_set(
         jsonb_set(payload,'{status}',to_jsonb(v_status),true),
         '{motivoCancelamento}',to_jsonb(v_motivo),true),
       updated_at=now()
   where id=v_req.id;
  return jsonb_build_object('id',v_req.id,'status',v_status,
    'quantidade_liberada',v_qtd_liberada,'entregue_preservado',v_entregue);
end;
$func$;

revoke all on function public.m3_material_cancelar_requisicao(text,text) from public,anon;
grant execute on function public.m3_material_cancelar_requisicao(text,text) to authenticated;
commit;
