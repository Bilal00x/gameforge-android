create table if not exists public.token_usage (
  user_id     uuid        not null references auth.users(id) on delete cascade,
  usage_date  date        not null,
  tokens      bigint      not null default 0,
  requests    integer     not null default 0,
  updated_at  timestamptz not null default now(),
  primary key (user_id, usage_date)
);

-- Keep this table out of the public API. The proxy connects with a privileged DB role.
alter table public.token_usage enable row level security;
