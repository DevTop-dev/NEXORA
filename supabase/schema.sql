-- NEXORA · Supabase schema
-- Run in the Supabase SQL editor (or `supabase db push`).

-- Per-user JSON documents: profile extras, settings, dashboard layout,
-- conversations, saved reports, subscription, activity and usage.
create table if not exists public.user_documents (
  user_id    uuid not null references auth.users(id) on delete cascade,
  key        text not null check (char_length(key) between 1 and 64),
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.user_documents enable row level security;

create policy "own documents: select" on public.user_documents
  for select using (auth.uid() = user_id);
create policy "own documents: insert" on public.user_documents
  for insert with check (auth.uid() = user_id);
create policy "own documents: update" on public.user_documents
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own documents: delete" on public.user_documents
  for delete using (auth.uid() = user_id);

create or replace function public.touch_updated_at() returns trigger as $$
begin new.updated_at = now(); return new; end;
$$ language plpgsql;

drop trigger if exists user_documents_touch on public.user_documents;
create trigger user_documents_touch before update on public.user_documents
  for each row execute function public.touch_updated_at();

-- Demo / contact requests from the marketing site (anonymous insert only).
create table if not exists public.leads (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 2 and 120),
  email      text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  company    text,
  team_size  text,
  message    text check (char_length(message) <= 2000),
  created_at timestamptz not null default now()
);

alter table public.leads enable row level security;
create policy "anyone can request a demo" on public.leads
  for insert to anon, authenticated with check (true);

-- Optional: allow users to delete their own account data via RPC.
create or replace function public.delete_my_data() returns void as $$
  delete from public.user_documents where user_id = auth.uid();
$$ language sql security definer;
