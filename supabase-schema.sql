-- Lead-capture Spin the Wheel backend
-- Run this entire file in Supabase SQL Editor.
-- The frontend must use ONLY the anon/public key. Never expose service_role.

create extension if not exists pgcrypto;

create table if not exists public.fair_spin_leads (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  email text not null,
  email_norm text not null,
  phone text not null,
  study_level text not null check (study_level in ('Bachelor''s','Master''s','PhD')),
  intake text not null,
  consented_at timestamptz not null default now(),

  spin_token uuid not null unique default gen_random_uuid(),
  spin_used boolean not null default false,
  reward_index integer,
  reward text,
  spun_at timestamptz,

  attended boolean not null default false,
  reward_redeemed boolean not null default false,

  created_at timestamptz not null default now()
);

create unique index if not exists fair_spin_leads_email_uq
  on public.fair_spin_leads(email_norm);

create unique index if not exists fair_spin_leads_phone_uq
  on public.fair_spin_leads(phone);

alter table public.fair_spin_leads enable row level security;

-- No direct SELECT/INSERT/UPDATE/DELETE from browser clients.
-- Data is handled only through tightly-scoped RPC functions below.
revoke all on table public.fair_spin_leads from anon, authenticated;

create or replace function public.register_spin(
  p_name text,
  p_email text,
  p_phone text,
  p_study_level text,
  p_intake text
)
returns table(spin_token uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(p_email));
  v_phone text := regexp_replace(p_phone, '[^0-9]', '', 'g');
  v_id uuid;
  v_token uuid;
begin
  if char_length(trim(p_name)) < 2 then
    raise exception 'Invalid name';
  end if;

  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Invalid email';
  end if;

  if char_length(v_phone) <> 10 then
    raise exception 'Invalid phone';
  end if;

  if p_study_level not in ('Bachelor''s','Master''s','PhD') then
    raise exception 'Invalid study level';
  end if;

  if p_intake is null or char_length(trim(p_intake)) = 0 then
    raise exception 'Invalid intake';
  end if;

  begin
    insert into public.fair_spin_leads(
      name, email, email_norm, phone, study_level, intake
    )
    values (
      trim(p_name), v_email, v_email, v_phone, p_study_level, trim(p_intake)
    )
    returning fair_spin_leads.id, fair_spin_leads.spin_token into v_id, v_token;
  exception
    when unique_violation then
      raise exception 'Already registered';
  end;

  return query select v_token;
end;
$$;

create or replace function public.consume_spin(
  p_spin_token uuid
)
returns table(
  success boolean,
  reward_index integer,
  reward text,
  already_used boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_used boolean;
  v_index integer;
  v_reward text;
begin
  select id, spin_used
    into v_id, v_used
  from public.fair_spin_leads
  where spin_token = p_spin_token
  for update;

  if v_id is null then
    raise exception 'Invalid spin token';
  end if;

  if v_used then
    return query
      select true,
             (select f.reward_index from public.fair_spin_leads f where f.id = v_id),
             (select f.reward from public.fair_spin_leads f where f.id = v_id),
             true;
    return;
  end if;

  v_index := floor(random() * 6)::integer;

  v_reward := case v_index
    when 0 then 'Win a Free SOP'
    when 1 then 'FREE Profile Evaluation'
    when 2 then 'FREE University Shortlisting'
    when 3 then 'FREE IELTS Coaching'
    when 4 then 'FREE Scholarship Guidance'
    when 5 then 'Priority Counselling Slot'
  end;

  update public.fair_spin_leads
  set
    spin_used = true,
    reward_index = v_index,
    reward = v_reward,
    spun_at = now()
  where id = v_id;

  return query
    select true, v_index, v_reward, false;
end;
$$;

create or replace function public.get_spin_status(
  p_spin_token uuid
)
returns table(
  found boolean,
  used boolean,
  reward text
)
language sql
security definer
set search_path = public
as $$
  select
    (f.id is not null) as found,
    coalesce(f.spin_used, false) as used,
    f.reward
  from (select 1) dummy
  left join public.fair_spin_leads f
    on f.spin_token = p_spin_token;
$$;

revoke all on function public.register_spin(text,text,text,text,text) from public;
revoke all on function public.consume_spin(uuid) from public;
revoke all on function public.get_spin_status(uuid) from public;

grant execute on function public.register_spin(text,text,text,text,text) to anon;
grant execute on function public.consume_spin(uuid) to anon;
grant execute on function public.get_spin_status(uuid) to anon;

-- Optional: create an admin-only view later, rather than exposing the table to anon.
-- For exports, use Supabase Table Editor or CSV export while logged into the dashboard.
