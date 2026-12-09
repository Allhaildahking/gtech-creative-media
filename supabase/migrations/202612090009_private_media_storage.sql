-- Private storage buckets and payment-gated delivery access.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values
  ('payment-proofs','payment-proofs',false,15728640,array['image/jpeg','image/png','application/pdf']),
  ('client-deliveries','client-deliveries',false,1073741824,array['image/jpeg','image/png','image/webp','video/mp4','application/pdf','application/zip']),
  ('portfolio','portfolio',true,52428800,array['image/jpeg','image/png','image/webp','video/mp4'])
on conflict(id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "clients_read_own_deliveries" on public.project_deliveries;
create policy "clients_read_own_paid_deliveries" on public.project_deliveries
  for select to authenticated using (
    download_enabled
    and (expires_at is null or expires_at > now())
    and exists (
      select 1 from public.projects p
      where p.id = project_id and p.client_id = (select auth.uid())
    )
    and exists (
      select 1 from public.invoices paid_invoice
      where paid_invoice.project_id = project_deliveries.project_id and paid_invoice.status = 'paid'
    )
    and not exists (
      select 1 from public.invoices i
      where i.project_id = project_deliveries.project_id and i.status not in ('paid','void')
    )
  );

create policy "management_reads_payment_proof_objects"
  on storage.objects for select to authenticated
  using (bucket_id = 'payment-proofs' and public.is_management_user());

create policy "clients_read_own_payment_proofs"
  on storage.objects for select to authenticated
  using (bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "management_reads_delivery_objects"
  on storage.objects for select to authenticated
  using (bucket_id = 'client-deliveries' and public.is_management_user());

create policy "clients_read_own_paid_delivery_objects"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'client-deliveries'
    and exists (
      select 1 from public.project_deliveries d
      join public.projects p on p.id = d.project_id
      where d.storage_bucket = bucket_id
        and name like d.storage_prefix || '%'
        and p.client_id = (select auth.uid())
        and d.download_enabled
        and (d.expires_at is null or d.expires_at > now())
        and exists (
          select 1 from public.invoices paid_invoice
          where paid_invoice.project_id = p.id and paid_invoice.status = 'paid'
        )
        and not exists (
          select 1 from public.invoices i
          where i.project_id = p.id and i.status not in ('paid','void')
        )
    )
  );

create policy "public_reads_portfolio_objects"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'portfolio');

create policy "management_writes_portfolio_objects"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'portfolio' and public.is_management_user());

create table public.media_consents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete restrict,
  purpose text not null check (purpose in ('website','social_media','advertising','portfolio','other')),
  granted boolean not null default false,
  granted_at timestamptz,
  withdrawn_at timestamptz,
  evidence_note text,
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index media_consents_project_idx on public.media_consents(project_id, purpose, created_at desc);
alter table public.media_consents enable row level security;
create policy "clients_read_own_media_consents" on public.media_consents
  for select to authenticated using (client_id = (select auth.uid()));
create policy "management_reads_media_consents" on public.media_consents
  for select to authenticated using (public.is_management_user());
