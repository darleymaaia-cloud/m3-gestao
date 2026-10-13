-- Transactional database tests. Synthetic Auth IDs have no passwords or emails.
-- All fixture rows are rolled back. Sequence gaps are expected and valid.
begin;
insert into auth.users(id) values
 ('10000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002'),
 ('10000000-0000-4000-8000-000000000003'),
 ('10000000-0000-4000-8000-000000000004');
insert into public.m3_lab_projetos(id,nome) values
 ('20000000-0000-4000-8000-000000000001','Projeto fictício A'),
 ('20000000-0000-4000-8000-000000000002','Projeto fictício B');
insert into m3_lab.perfis(usuario_id,setor,ativo,global) values
 ('10000000-0000-4000-8000-000000000001','gestor',true,false),
 ('10000000-0000-4000-8000-000000000002','gestor',true,false),
 ('10000000-0000-4000-8000-000000000003','patrimonio',true,true),
 ('10000000-0000-4000-8000-000000000004','frotas',true,true);
insert into m3_lab.acessos(usuario_id,projeto_id) values
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002');
create temporary table lab_resultados(teste text primary key, passou boolean not null);
create temporary table lab_contexto(tipo text primary key, proposta uuid, ativo uuid);
grant select,insert,update on lab_resultados,lab_contexto to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ begin
 if (select count(*) from public.m3_lab_projetos)<>1 then raise exception 'Isolamento gestor A falhou'; end if;
 insert into lab_resultados values('gestor A só vê seu projeto',true);
 begin
   perform public.m3_lab_propor_ativo_v2(gen_random_uuid(),'20000000-0000-4000-8000-000000000002','PAT','Ataque entre projetos',100);
   raise exception 'Escrita entre projetos permitida';
 exception when insufficient_privilege then insert into lab_resultados values('escrita entre projetos negada',true); end;
 begin
   insert into public.m3_lab_ativos(id) values(gen_random_uuid());
   raise exception 'Escrita direta permitida';
 exception when insufficient_privilege then insert into lab_resultados values('escrita direta negada',true); end;
 begin
   update m3_lab.perfis set setor='admin';
   raise exception 'Escalada de privilégio permitida';
 exception when insufficient_privilege then insert into lab_resultados values('perfil protegido',true); end;
 begin
   perform public.m3_lab_propor_ativo_v2(gen_random_uuid(),'20000000-0000-4000-8000-000000000001','PAT','Valor inválido',-1);
   raise exception 'Valor negativo permitido';
 exception when check_violation then insert into lab_resultados values('valor negativo negado',true); end;
end $$;
insert into lab_contexto(tipo,proposta) values
 ('PAT',public.m3_lab_propor_ativo_v2(gen_random_uuid(),'20000000-0000-4000-8000-000000000001','PAT','Equipamento fictício',10000)),
 ('FRT',public.m3_lab_propor_ativo_v2(gen_random_uuid(),'20000000-0000-4000-8000-000000000001','FRT','Veículo fictício',20000));
do $$ begin
 if (select count(*) from public.m3_lab_ativos)<>0 then raise exception 'Proposta gerou ativo'; end if;
 insert into lab_resultados values('proposta não gera PAT/FRT',true);
 begin
   perform public.m3_lab_homologar_ativo((select proposta from lab_contexto where tipo='PAT'),'Documento');
   raise exception 'Gestor homologou ativo';
 exception when insufficient_privilege then insert into lab_resultados values('gestor não homologa',true); end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
 if (select count(*) from public.m3_lab_propostas)<>0 then raise exception 'Gestor B viu A'; end if;
 insert into lab_resultados values('propostas isoladas por projeto',true);
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$ begin
 if (select count(*) from public.m3_lab_projetos)<>2 then raise exception 'Visão central falhou'; end if;
 insert into lab_resultados values('central com visão global',true);
 begin
   perform public.m3_lab_homologar_ativo((select proposta from lab_contexto where tipo='PAT'),' ');
   raise exception 'Evidência vazia permitida';
 exception when check_violation then insert into lab_resultados values('evidência obrigatória',true); end;
 begin
   perform public.m3_lab_homologar_ativo((select proposta from lab_contexto where tipo='FRT'),'Documento');
   raise exception 'Patrimônio homologou FRT';
 exception when insufficient_privilege then insert into lab_resultados values('FRT exige Frotas',true); end;
end $$;
update lab_contexto set ativo=public.m3_lab_homologar_ativo(proposta,'Conferência fictícia') where tipo='PAT';
do $$ declare v uuid; begin
 select public.m3_lab_homologar_ativo(proposta,'Conferência fictícia') into v from lab_contexto where tipo='PAT';
 if v<>(select ativo from lab_contexto where tipo='PAT') or (select count(*) from public.m3_lab_ativos)<>1 then raise exception 'Homologação duplicada'; end if;
 insert into lab_resultados values('homologação idempotente',true);
 if exists(select 1 from public.m3_lab_ativos where homologado_por<>auth.uid() or projeto_origem_id<>projeto_local_id) then raise exception 'Autoria ou origem incorreta'; end if;
 insert into lab_resultados values('autoria e origem preservadas',true);
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
update lab_contexto set ativo=public.m3_lab_homologar_ativo(proposta,'Conferência fictícia') where tipo='FRT';
do $$ begin
 if (select count(distinct codigo) from public.m3_lab_ativos)<>2 or not exists(select 1 from public.m3_lab_ativos where codigo like 'PAT-%') or not exists(select 1 from public.m3_lab_ativos where codigo like 'FRT-%') then raise exception 'Códigos incorretos'; end if;
 insert into lab_resultados values('sequências PAT/FRT distintas',true);
 if (select count(*) from public.m3_lab_eventos)<>4 then raise exception 'Auditoria incompleta ou duplicada'; end if;
 insert into lab_resultados values('eventos únicos com autoria',true);
end $$;
reset role;
update m3_lab.perfis set ativo=false where usuario_id='10000000-0000-4000-8000-000000000004';
set local role authenticated;
do $$ begin
 if (select count(*) from public.m3_lab_ativos)<>0 then raise exception 'Usuário inativo tem acesso'; end if;
 insert into lab_resultados values('revogação imediata por perfil',true);
 begin
   perform public.m3_lab_homologar_ativo((select proposta from lab_contexto where tipo='FRT'),'Documento');
   raise exception 'Usuário inativo homologou';
 exception when insufficient_privilege then insert into lab_resultados values('usuário inativo não escreve',true); end;
end $$;
select set_config('request.jwt.claim.sub','',true);
do $$ begin
 if (select count(*) from public.m3_lab_projetos)<>0 then raise exception 'Sem identidade tem acesso'; end if;
 insert into lab_resultados values('identidade ausente sem acesso',true);
end $$;
reset role;
set local role anon;
do $$ begin
 begin
   perform public.m3_lab_propor_ativo_v2(gen_random_uuid(),'20000000-0000-4000-8000-000000000001','PAT','Anônimo',10);
   raise exception 'RPC anônimo permitido';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
insert into lab_resultados values('RPC anônimo negado',true);
select json_build_object('total',(select count(*) from lab_resultados),'testes',(select json_agg(r order by teste) from lab_resultados r),'dados_ficticios','rollback ao final') as resultado;
rollback;


