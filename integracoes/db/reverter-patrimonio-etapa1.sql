-- Refuses to remove populated tables. Use only in the isolated test project.
do $$ begin
 if exists(select 1 from public.m3_lab_projetos)
 or exists(select 1 from public.m3_lab_propostas)
 or exists(select 1 from public.m3_lab_ativos)
 or exists(select 1 from public.m3_lab_eventos)
 or exists(select 1 from m3_lab.perfis)
 or exists(select 1 from m3_lab.acessos) then
   raise exception 'Rollback interrompido: preservar registros e exportar antes de reverter';
 end if;
end $$;
drop function public.m3_lab_homologar_ativo(uuid,text);
drop function public.m3_lab_propor_ativo(uuid,text,text,bigint);
drop function m3_lab.homologar(uuid,text);
drop function m3_lab.propor(uuid,text,text,bigint);
drop table public.m3_lab_eventos;
drop table public.m3_lab_ativos;
drop table public.m3_lab_propostas;
drop table m3_lab.acessos;
drop table m3_lab.perfis;
drop table public.m3_lab_projetos;
drop function m3_lab.pode(uuid,text[]);
drop sequence m3_lab.pat_seq;
drop sequence m3_lab.frt_seq;
drop schema m3_lab;
