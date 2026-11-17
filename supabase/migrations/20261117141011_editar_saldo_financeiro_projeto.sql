alter table public.gdc_centros_custo
  add column if not exists saldo_financeiro_ajuste numeric(14, 2) not null default 0;
