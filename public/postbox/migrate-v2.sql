-- Postbox v2: posting times and resolvable comments. Additive and safe on a live install.
-- The app works before this has run; it just uses default posting times and hides "Resolve".

-- {"times": ["09:00","12:00","18:00"], "weekends": true} — read in each viewer's own time zone.
alter table postbox.workspaces add column if not exists slots jsonb;

alter table postbox.comments add column if not exists resolved_at timestamptz;

-- Drafts used to be stamped with "today at noon" on creation, and to start life as an idea.
-- New ones start undated and as a draft. Existing rows are left exactly as they are.
alter table postbox.drafts alter column status set default 'draft';
