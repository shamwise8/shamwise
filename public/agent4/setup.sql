-- Project submissions for shamwise.com/agent4.
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
-- Wallets stay private: the public gallery function never returns them. See everything in Table Editor → agent4_submissions.
-- To hide a submission from the gallery, set hidden = true on its row.

create table if not exists public.agent4_submissions (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  event         text not null,
  team          text not null check (length(btrim(team)) between 1 and 80),
  members       text not null default '',
  project       text not null check (length(btrim(project)) between 1 and 80),
  pitch         text not null default '',
  link          text not null default '',
  contract      text not null check (contract ~ '^0x[0-9a-f]{40}$'),
  wallet        text not null check (wallet ~ '^0x[0-9a-f]{40}$'),
  creator_match boolean,
  hidden        boolean not null default false
);
create unique index if not exists agent4_submissions_contract_key on public.agent4_submissions (contract);

-- No direct table access from the browser key. Everything goes through the two functions below.
alter table public.agent4_submissions enable row level security;
revoke all on public.agent4_submissions from anon, authenticated;

create or replace function public.agent4_submit(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  insert into agent4_submissions (event, team, members, project, pitch, link, contract, wallet, creator_match)
  values (
    left(coalesce(p->>'event', ''), 20),
    left(btrim(coalesce(p->>'team', '')), 80),
    left(coalesce(p->>'members', ''), 300),
    left(btrim(coalesce(p->>'project', '')), 80),
    left(coalesce(p->>'pitch', ''), 280),
    left(coalesce(p->>'link', ''), 300),
    lower(coalesce(p->>'contract', '')),
    lower(coalesce(p->>'wallet', '')),
    (p->>'creator_match')::boolean
  ) returning id into new_id;
  return jsonb_build_object('ok', true, 'id', new_id);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'error', 'duplicate');
end $$;

create or replace function public.agent4_gallery()
returns table (created_at timestamptz, event text, team text, members text, project text, pitch text, link text, contract text, creator_match boolean)
language sql stable security definer set search_path = public as $$
  select created_at, event, team, members, project, pitch, link, contract, creator_match
  from agent4_submissions where not hidden order by created_at desc limit 300
$$;

grant execute on function public.agent4_submit(jsonb) to anon;
grant execute on function public.agent4_gallery() to anon;

-- Tell the API to pick up the new functions right away.
notify pgrst, 'reload schema';
