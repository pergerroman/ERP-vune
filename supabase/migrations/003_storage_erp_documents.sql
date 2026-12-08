-- Bucket privado para legajo documental y PDFs generados
insert into storage.buckets (id, name, public)
values ('erp-documents', 'erp-documents', false)
on conflict (id) do update set public = false;

-- Políticas de Storage: solo equipo interno (admin / designer)
drop policy if exists "Internal team can read erp-documents" on storage.objects;
create policy "Internal team can read erp-documents"
  on storage.objects for select to authenticated
  using (bucket_id = 'erp-documents' and public.is_internal_team());

drop policy if exists "Internal team can upload erp-documents" on storage.objects;
create policy "Internal team can upload erp-documents"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'erp-documents' and public.is_internal_team());

drop policy if exists "Internal team can update erp-documents" on storage.objects;
create policy "Internal team can update erp-documents"
  on storage.objects for update to authenticated
  using (bucket_id = 'erp-documents' and public.is_internal_team())
  with check (bucket_id = 'erp-documents' and public.is_internal_team());

drop policy if exists "Internal team can delete erp-documents" on storage.objects;
create policy "Internal team can delete erp-documents"
  on storage.objects for delete to authenticated
  using (bucket_id = 'erp-documents' and public.is_internal_team());
