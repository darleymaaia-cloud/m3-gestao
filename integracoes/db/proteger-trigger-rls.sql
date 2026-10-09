-- Isolated test project only. Does not disable the automatic RLS event trigger.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
