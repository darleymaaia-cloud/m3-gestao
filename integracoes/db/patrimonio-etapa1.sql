-- DEVELOPMENT ONLY: isolated Supabase huovujsybpvfttsjylvs.
-- This does not migrate the existing production schema or grant production access.
create schema m3_lab;
revoke all on schema m3_lab from public, anon, authenticated;
grant usage on schema m3_lab to authenticated;
create table public.m3_lab_projetos (
 id uuid primary key default gen_random_uuid(), nome text not null check (length(trim(nome)) > 0)
);
create table m3_lab.perfis (
 usuario_id uuid primary key references auth.users(id),
 setor text not null check (setor in ('gestor','patrimonio','frotas','estoque','financeiro','diretoria','admin')),
 ativo boolean not null default false,
 global boolean not null default false,
 check (not global or setor in ('patrimonio','frotas','estoque','financeiro','diretoria','admin'))
);
create table m3_lab.acessos (
 usuario_id uuid not null references m3_lab.perfis(usuario_id),
 projeto_id uuid not null references public.m3_lab_projetos(id),
 primary key(usuario_id,projeto_id)
);
create sequence m3_lab.pat_seq;
create sequence m3_lab.frt_seq;
create table public.m3_lab_propostas (
 id uuid primary key default gen_random_uuid(),
 projeto_origem_id uuid not null references public.m3_lab_projetos(id),
 tipo text not null check(tipo in ('PAT','FRT')),
 descricao text not null check(length(trim(descricao))>0),
 valor_centavos bigint not null check(valor_centavos>=0),
 proposto_por uuid not null references auth.users(id),
 proposto_em timestamptz not null default now(),
 status text not null default 'pendente' check(status in ('pendente','homologada'))
);
create table public.m3_lab_ativos (
 id uuid primary key default gen_random_uuid(),
 proposta_id uuid not null unique references public.m3_lab_propostas(id),
 codigo text not null unique,
 tipo text not null check(tipo in ('PAT','FRT')),
 descricao text not null,
 projeto_origem_id uuid not null references public.m3_lab_projetos(id),
 projeto_local_id uuid not null references public.m3_lab_projetos(id),
 valor_centavos bigint not null check(valor_centavos>=0),
 status text not null default 'disponivel' check(status in ('disponivel','bloqueado','baixado')),
 homologado_por uuid not null references auth.users(id),
 evidencia text not null check(length(trim(evidencia))>0),
 homologado_em timestamptz not null default now()
);
create table public.m3_lab_eventos (
 id bigint generated always as identity primary key,
 projeto_id uuid not null references public.m3_lab_projetos(id),
 usuario_id uuid not null references auth.users(id),
 tipo text not null, entidade_id uuid not null,
 criado_em timestamptz not null default now()
);
create index m3_lab_propostas_projeto on public.m3_lab_propostas(projeto_origem_id);
create index m3_lab_ativos_origem on public.m3_lab_ativos(projeto_origem_id);
create index m3_lab_ativos_local on public.m3_lab_ativos(projeto_local_id);
create index m3_lab_eventos_projeto on public.m3_lab_eventos(projeto_id);
create index m3_lab_acessos_projeto on m3_lab.acessos(projeto_id);
create index m3_lab_propostas_autor on public.m3_lab_propostas(proposto_por);
create index m3_lab_ativos_autor on public.m3_lab_ativos(homologado_por);
create index m3_lab_eventos_autor on public.m3_lab_eventos(usuario_id);
alter table public.m3_lab_projetos enable row level security;
alter table public.m3_lab_propostas enable row level security;
alter table public.m3_lab_ativos enable row level security;
alter table public.m3_lab_eventos enable row level security;
alter table m3_lab.perfis enable row level security;
alter table m3_lab.acessos enable row level security;
revoke all on m3_lab.perfis, m3_lab.acessos from public, anon, authenticated;
revoke all on sequence m3_lab.pat_seq, m3_lab.frt_seq from public, anon, authenticated;
-- Internal authorization lookup: protected assignments, never browser/JWT user_metadata.
create function m3_lab.pode(p_projeto uuid, p_setores text[] default null)
returns boolean language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists (
   select 1 from m3_lab.perfis p where p.usuario_id=auth.uid() and p.ativo
   and (p_setores is null or p.setor=any(p_setores) or p.setor='admin')
   and (p.global or exists(select 1 from m3_lab.acessos a where a.usuario_id=p.usuario_id and a.projeto_id=p_projeto))
 );
$$;
revoke all on function m3_lab.pode(uuid,text[]) from public, anon;
grant execute on function m3_lab.pode(uuid,text[]) to authenticated;
create policy projetos_leitura on public.m3_lab_projetos for select to authenticated using(m3_lab.pode(id));
create policy propostas_leitura on public.m3_lab_propostas for select to authenticated using(m3_lab.pode(projeto_origem_id));
create policy ativos_leitura on public.m3_lab_ativos for select to authenticated using(m3_lab.pode(projeto_origem_id) or m3_lab.pode(projeto_local_id));
create policy eventos_leitura on public.m3_lab_eventos for select to authenticated using(m3_lab.pode(projeto_id));
revoke all on public.m3_lab_projetos, public.m3_lab_propostas, public.m3_lab_ativos, public.m3_lab_eventos from public, anon, authenticated;
grant select on public.m3_lab_projetos, public.m3_lab_propostas, public.m3_lab_ativos, public.m3_lab_eventos to authenticated;
-- Only validated operations can write; actor and approvals are always server derived.
create function m3_lab.propor(p_projeto uuid,p_tipo text,p_descricao text,p_valor_centavos bigint)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
 if not m3_lab.pode(p_projeto,array['gestor','patrimonio','frotas']) then
   raise exception 'Projeto ou setor sem autorização' using errcode='42501';
 end if;
 insert into public.m3_lab_propostas(projeto_origem_id,tipo,descricao,valor_centavos,proposto_por)
 values(p_projeto,p_tipo,trim(p_descricao),p_valor_centavos,auth.uid()) returning id into v_id;
 insert into public.m3_lab_eventos(projeto_id,usuario_id,tipo,entidade_id) values(p_projeto,auth.uid(),'ativo_proposto',v_id);
 return v_id;
end;
$$;
create function m3_lab.homologar(p_proposta uuid,p_evidencia text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare p public.m3_lab_propostas; v_id uuid; v_num bigint;
begin
 if auth.uid() is null then raise exception 'Autenticação necessária' using errcode='42501'; end if;
 select * into p from public.m3_lab_propostas where id=p_proposta for update;
 if not found or not m3_lab.pode(p.projeto_origem_id,case when p.tipo='FRT' then array['frotas'] else array['patrimonio'] end) then
   raise exception 'Proposta indisponível ou setor sem autorização' using errcode='42501';
 end if;
 if p_evidencia is null or length(trim(p_evidencia))=0 then raise exception 'Evidência obrigatória' using errcode='23514'; end if;
 select id into v_id from public.m3_lab_ativos where proposta_id=p.id;
 if found then return v_id; end if;
 v_num := case when p.tipo='FRT' then nextval('m3_lab.frt_seq'::regclass) else nextval('m3_lab.pat_seq'::regclass) end;
 insert into public.m3_lab_ativos(proposta_id,codigo,tipo,descricao,projeto_origem_id,projeto_local_id,valor_centavos,homologado_por,evidencia)
 values(p.id,p.tipo||'-'||lpad(v_num::text,greatest(6,length(v_num::text)), '0'),p.tipo,p.descricao,p.projeto_origem_id,p.projeto_origem_id,p.valor_centavos,auth.uid(),trim(p_evidencia)) returning id into v_id;
 update public.m3_lab_propostas set status='homologada' where id=p.id;
 insert into public.m3_lab_eventos(projeto_id,usuario_id,tipo,entidade_id) values(p.projeto_origem_id,auth.uid(),'ativo_homologado',v_id);
 return v_id;
end;
$$;
revoke all on function m3_lab.propor(uuid,text,text,bigint), m3_lab.homologar(uuid,text) from public, anon;
grant execute on function m3_lab.propor(uuid,text,text,bigint),m3_lab.homologar(uuid,text) to authenticated;
create function public.m3_lab_propor_ativo(p_projeto uuid,p_tipo text,p_descricao text,p_valor_centavos bigint)
returns uuid language sql security invoker set search_path = '' as $$ select m3_lab.propor(p_projeto,p_tipo,p_descricao,p_valor_centavos); $$;
create function public.m3_lab_homologar_ativo(p_proposta uuid,p_evidencia text)
returns uuid language sql security invoker set search_path = '' as $$ select m3_lab.homologar(p_proposta,p_evidencia); $$;
revoke all on function public.m3_lab_propor_ativo(uuid,text,text,bigint),public.m3_lab_homologar_ativo(uuid,text) from public, anon;
grant execute on function public.m3_lab_propor_ativo(uuid,text,text,bigint),public.m3_lab_homologar_ativo(uuid,text) to authenticated;
