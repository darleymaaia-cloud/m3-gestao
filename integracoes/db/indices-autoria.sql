create index m3_lab_propostas_autor on public.m3_lab_propostas(proposto_por);
create index m3_lab_ativos_autor on public.m3_lab_ativos(homologado_por);
create index m3_lab_eventos_autor on public.m3_lab_eventos(usuario_id);
