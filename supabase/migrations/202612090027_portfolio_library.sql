create table public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  category text not null,
  alt_text text not null,
  storage_path text not null unique,
  media_type text not null check (media_type in ('image','video')),
  sort_order integer not null default 0,
  is_published boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index portfolio_items_public_order_idx
  on public.portfolio_items(is_published,sort_order,created_at desc);
alter table public.portfolio_items enable row level security;

create policy "public_reads_published_portfolio"
  on public.portfolio_items for select to anon,authenticated
  using (is_published);

create policy "management_reads_all_portfolio"
  on public.portfolio_items for select to authenticated
  using (public.is_management_user());

create trigger portfolio_items_set_updated_at
  before update on public.portfolio_items
  for each row execute procedure public.set_updated_at();
