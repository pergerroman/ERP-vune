-- Restringir ejecución de helper SECURITY DEFINER solo a usuarios autenticados
revoke execute on function public.is_internal_team() from public, anon;
grant execute on function public.is_internal_team() to authenticated;

-- Índices de cobertura sobre claves foráneas
create index if not exists idx_documents_client_id on public.documents(client_id);
create index if not exists idx_documents_project_id on public.documents(project_id);
create index if not exists idx_documents_quote_id on public.documents(quote_id);
create index if not exists idx_documents_uploaded_by on public.documents(uploaded_by);
create index if not exists idx_project_stages_project_id on public.project_stages(project_id);
create index if not exists idx_projects_quote_id on public.projects(quote_id);
create index if not exists idx_prospects_converted_client_id on public.prospects(converted_client_id);
create index if not exists idx_quotes_client_id on public.quotes(client_id);
create index if not exists idx_quotes_prospect_id on public.quotes(prospect_id);
create index if not exists idx_quotes_created_by on public.quotes(created_by);
create index if not exists idx_tasks_assignee_id on public.tasks(assignee_id);
create index if not exists idx_tasks_stage_id on public.tasks(stage_id);
create index if not exists idx_time_entries_task_id on public.time_entries(task_id);
create index if not exists idx_user_kpis_user_id on public.user_kpis(user_id);
