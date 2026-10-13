-- DEVELOPMENT ONLY: huovujsybpvfttsjylvs. Never run on production.
-- Additive; rollback means revoking the v2 API, preserving proposals and keys.
alter table public.m3_lab_propostas add column requisicao_id uuid;
alter table public.m3_lab_propostas add constraint m3_lab_propostas_requisicao_unique unique(proposto_por,requisicao_id);

create function m3_lab.propor_idempotente(p_requisicao uuid,p_projeto uuid,p_tipo text,p_descricao text,p_valor_centavos bigint)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.m3_lab_propostas;
begin
 if p_requisicao is null then raise exception 'Identificador da operação obrigatório' using errcode='23514'; end if;
 if not m3_lab.pode(p_projeto,array['gestor','patrimonio','frotas']) then
   raise exception 'Projeto ou setor sem autorização' using errcode='42501';
 end if;
 -- Requests from the same actor/key serialize even before the first row exists.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text||':'||p_requisicao::text,0));
 select * into v from public.m3_lab_propostas where proposto_por=auth.uid() and requisicao_id=p_requisicao;
 if found then
   if v.projeto_origem_id is distinct from p_projeto or v.tipo is distinct from p_tipo
     or v.descricao is distinct from trim(p_descricao) or v.valor_centavos is distinct from p_valor_centavos then
     raise exception 'Identificador reutilizado com dados diferentes' using errcode='23514';
   end if;
   return v.id;
 end if;
 insert into public.m3_lab_propostas(projeto_origem_id,tipo,descricao,valor_centavos,proposto_por,requisicao_id)
 values(p_projeto,p_tipo,trim(p_descricao),p_valor_centavos,auth.uid(),p_requisicao) returning * into v;
 insert into public.m3_lab_eventos(projeto_id,usuario_id,tipo,entidade_id)
 values(p_projeto,auth.uid(),'ativo_proposto',v.id);
 return v.id;
end;
$$;
revoke all on function m3_lab.propor_idempotente(uuid,uuid,text,text,bigint) from public,anon;
grant execute on function m3_lab.propor_idempotente(uuid,uuid,text,text,bigint) to authenticated;
create function public.m3_lab_propor_ativo_v2(p_requisicao uuid,p_projeto uuid,p_tipo text,p_descricao text,p_valor_centavos bigint)
returns uuid language sql security invoker set search_path = '' as $$
 select m3_lab.propor_idempotente(p_requisicao,p_projeto,p_tipo,p_descricao,p_valor_centavos);
$$;
revoke all on function public.m3_lab_propor_ativo_v2(uuid,uuid,text,text,bigint) from public,anon;
grant execute on function public.m3_lab_propor_ativo_v2(uuid,uuid,text,text,bigint) to authenticated;
-- Retire the experimental API that had no retry key. No production API affected.
revoke execute on function public.m3_lab_propor_ativo(uuid,text,text,bigint),m3_lab.propor(uuid,text,text,bigint) from authenticated;

