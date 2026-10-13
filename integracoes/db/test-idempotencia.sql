begin;
insert into auth.users(id) values ('10000000-0000-4000-8000-000000000001');
insert into public.m3_lab_projetos(id,nome) values ('20000000-0000-4000-8000-000000000001','Projeto sintético');
insert into m3_lab.perfis(usuario_id,setor,ativo,global) values ('10000000-0000-4000-8000-000000000001','gestor',true,false);
insert into m3_lab.acessos values ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ declare a uuid; b uuid; begin
 a:=public.m3_lab_propor_ativo_v2('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','PAT','Teste',100);
 b:=public.m3_lab_propor_ativo_v2('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','PAT',' Teste ',100);
 if a<>b or (select count(*) from public.m3_lab_propostas)<>1 or (select count(*) from public.m3_lab_eventos)<>1 then raise exception 'Repetição duplicou proposta ou auditoria'; end if;
 begin
  perform public.m3_lab_propor_ativo_v2('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','PAT','Teste',101);
  raise exception 'Chave reutilizada permitida';
 exception when check_violation then null; end;
 begin
  perform public.m3_lab_propor_ativo_v2(null,'20000000-0000-4000-8000-000000000001','PAT','Teste',100);
  raise exception 'Chave ausente permitida';
 exception when check_violation then null; end;
 begin
  perform public.m3_lab_propor_ativo('20000000-0000-4000-8000-000000000001','PAT','Teste',100);
  raise exception 'API anterior permitida';
 exception when insufficient_privilege then null; end;
 begin
  perform m3_lab.propor('20000000-0000-4000-8000-000000000001','PAT','Teste',100);
  raise exception 'Bypass interno permitido';
 exception when insufficient_privilege then null; end;
 if (select count(*) from public.m3_lab_propostas)<>1 or (select count(*) from public.m3_lab_eventos)<>1 then raise exception 'Falha deixou registros parciais'; end if;
end $$;
reset role;
update m3_lab.perfis set ativo=false;
set local role authenticated;
do $$ begin
 begin
  perform public.m3_lab_propor_ativo_v2('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','PAT','Teste',100);
  raise exception 'Repetição ignorou perfil inativo';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
select json_build_object('pass',8,'escopo','repetição, conflito, chave obrigatória, APIs anteriores negadas, atomicidade, revogação','fixtures','rollback') as resultado;
rollback;

