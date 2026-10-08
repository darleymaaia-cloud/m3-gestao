-- M3 | ETAPA 1: modelo de dados para integracao contratual e requisicoes
-- APENAS RASCUNHO VERSIONADO NA BRANCH DE DESENVOLVIMENTO.
-- NAO EXECUTAR EM PRODUCAO SEM VALIDAR FUNCOES DE TRANSICAO, RLS E BACKFILL.
-- Base consultada: Supabase public.gdc_itens_centro e public.m3_requisicoes_estoque, 08/10/2026.
-- O limite quantitativo deve vir de gdc_itens_centro.quantidade (NAO cota/saldo financeiros).

begin;

create table if not exists public.m3_material_reservas (
  requisicao_id text not null references public.m3_requisicoes_estoque(id) on delete restrict,
  centro_id text not null,
  item_id text not null,
  quantidade_solicitada numeric(18,3) not null check (quantidade_solicitada > 0),
  reservado_regular numeric(18,3) not null default 0 check (reservado_regular >= 0),
  reservado_excepcional numeric(18,3) not null default 0 check (reservado_excepcional >= 0),
  entregue_regular numeric(18,3) not null default 0 check (entregue_regular >= 0),
  entregue_excepcional numeric(18,3) not null default 0 check (entregue_excepcional >= 0),
  justificativa_excecao text,
  autorizado_excecao_por uuid references auth.users(id),
  autorizado_excecao_em timestamptz,
  valor_unitario_referencia numeric(18,4) not null default 0 check (valor_unitario_referencia >= 0),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  primary key (requisicao_id, centro_id, item_id),
  foreign key (centro_id, item_id) references public.gdc_itens_centro (centro_id, item_id) on delete restrict,
  constraint m3_material_reservas_limite_solicitado check (
    reservado_regular + reservado_excepcional + entregue_regular + entregue_excepcional
    <= quantidade_solicitada
  ),
  constraint m3_material_reservas_excecao_identificada check (
    (reservado_excepcional + entregue_excepcional = 0)
    or (
      autorizado_excecao_por is not null and autorizado_excecao_em is not null
      and char_length(btrim(coalesce(justificativa_excecao,''))) >= 10
    )
  )
);

create table if not exists public.m3_material_eventos (
  id uuid primary key default gen_random_uuid(),
  requisicao_id text not null,
  centro_id text not null,
  item_id text not null,
  tipo text not null check (tipo in (
    'reserva_regular','autorizacao_excepcional','reserva_excepcional',
    'entrega_regular','entrega_excepcional','liberacao_reserva',
    'devolucao','ajuste'
  )),
  quantidade numeric(18,3) not null check (quantidade > 0),
  referencia_idempotencia text not null unique,
  justificativa text,
  registrado_por uuid references auth.users(id) default auth.uid(),
  ocorrido_em timestamptz not null default now(),
  metadados jsonb not null default '{}'::jsonb,
  foreign key (requisicao_id, centro_id, item_id)
    references public.m3_material_reservas (requisicao_id, centro_id, item_id) on delete restrict
);

create index if not exists m3_material_reservas_item_idx
  on public.m3_material_reservas(centro_id,item_id);
create index if not exists m3_material_eventos_requisicao_idx
  on public.m3_material_eventos(requisicao_id, ocorrido_em desc);

comment on table public.m3_material_reservas is
  'Projecao do estado por item/requisicao. Reserva na aprovacao; entregue somente na confirmacao do Estoque. Nao confundir com estoque fisico.';
comment on table public.m3_material_eventos is
  'Livro-razão imutavel para trilha de auditoria e prevencao de entregas duplicadas.';
comment on column public.m3_material_reservas.valor_unitario_referencia is
  'Valor estimado; nao caracteriza pagamento nem atualiza custos financeiros automaticamente.';

alter table public.m3_material_reservas enable row level security;
alter table public.m3_material_eventos enable row level security;

-- Nao conceder escrita direta. Operacoes futuras devem ocorrer por RPC com
-- validacao de autorizacao, travas, consistencia e idempotencia no PostgreSQL.
revoke all on public.m3_material_reservas from anon, authenticated;
revoke all on public.m3_material_eventos from anon, authenticated;
grant select on public.m3_material_reservas to authenticated;
grant select on public.m3_material_eventos to authenticated;

create policy m3_material_reservas_select on public.m3_material_reservas
for select to authenticated
using (exists (
  select 1 from public.m3_requisicoes_estoque r
  where r.id = requisicao_id
));

create policy m3_material_eventos_select on public.m3_material_eventos
for select to authenticated
using (exists (
  select 1 from public.m3_requisicoes_estoque r
  where r.id = requisicao_id
));

commit;
