create schema fran_crm;
revoke all on schema fran_crm from public, anon, authenticated;
grant usage on schema fran_crm to service_role;
create table fran_crm.jobs(nonce uuid primary key, expires timestamptz not null, request_id bigint);
create table fran_crm.queue(id uuid primary key references public.wallet_service_engagements(id) on delete cascade, ticket uuid, attempts int not null default 0, next_try timestamptz not null default now(), result text not null default 'pending',updated_at timestamptz not null default now());
create table fran_crm.config(start_at timestamptz not null default now(), latest_request bigint);
insert into fran_crm.config default values;
alter table fran_crm.jobs enable row level security;
alter table fran_crm.queue enable row level security;
alter table fran_crm.config enable row level security;
revoke all on all tables in schema fran_crm from public, anon, authenticated;
grant select,delete on fran_crm.jobs to service_role;
grant select,update on fran_crm.queue to service_role;
-- Keep reads of auth.users in the scheduled database role. Retain no copy of
-- the user's e-mail in the queue. RPC callers receive only eligible rows.
create function public.fran_crm_take_job(p_nonce uuid) returns boolean language sql security invoker set search_path='' as $$
 with consumed as (delete from fran_crm.jobs where nonce=p_nonce and expires>now() returning 1)
 select exists(select 1 from consumed);
$$;
create function fran_crm.claim() returns jsonb language sql security definer set search_path='' as $
with pending as (
 select q.id,lower(u.email) as email,e.service,e.created_at,
 case when u.raw_user_meta_data->'fran_acquisition_v1'->>'source_hint' in ('web_assessment','chatgpt','claude','broker','fran_mcp','website') then u.raw_user_meta_data->'fran_acquisition_v1'->>'source_hint' else 'unknown' end as source,
 case u.raw_user_meta_data->'fran_acquisition_v1'->>'campaign' when 'fran_launch' then 'launch' when 'fran_operate' then 'operate' when 'fran_exit' then 'exit' else 'unknown' end as journey
 from fran_crm.queue q join public.wallet_service_engagements e on e.id=q.id
 join auth.users u on u.id=e.member_id join public.wallets w on w.id=e.wallet_id and w.member_id=e.member_id
 where q.next_try<=now() and q.result not in ('synced','superseded') and q.attempts<12
 and u.email_confirmed_at is not null and u.deleted_at is null and u.email is not null and (u.banned_until is null or u.banned_until<now())
 and lower(split_part(u.email,'@',2)) not in ('franwallet.com','coverpanda.co','example.com','example.org','example.net','resend.dev')
 and lower(u.email) !~ '\.(invalid|test|example|localhost)create function public.fran_crm_claim() returns jsonb language sql security invoker set search_path='' as $$select fran_crm.claim()$$;
create function public.fran_crm_finish(p_id uuid,p_ticket uuid,p_result text) returns boolean language sql security invoker set search_path='' as $$
 with finished as (update fran_crm.queue set result=left(p_result,40),updated_at=now(),ticket=null,next_try=now()+least(interval '1 day',interval '5 minutes'*power(2,attempts)) where id=p_id and ticket=p_ticket and result='processing' returning 1)
 select exists(select 1 from finished);
$$;
revoke execute on function public.fran_crm_take_job(uuid),public.fran_crm_claim(),public.fran_crm_finish(uuid,uuid,text),fran_crm.claim() from public,anon,authenticated;
grant execute on function public.fran_crm_take_job(uuid),public.fran_crm_claim(),public.fran_crm_finish(uuid,uuid,text),fran_crm.claim() to service_role;
create function fran_crm.dispatch(force_health boolean default false) returns bigint language plpgsql security invoker set search_path='' as $$
declare job_token uuid:=gen_random_uuid();rid bigint;
begin
 delete from fran_crm.jobs where expires<now();
 insert into fran_crm.queue(id) select e.id from public.wallet_service_engagements e
 join public.wallets w on w.id=e.wallet_id and w.member_id=e.member_id join auth.users u on u.id=e.member_id
 where e.created_at>=(select start_at from fran_crm.config) and e.status in ('scope_review','proposal_ready','onboarding','active') and e.service in ('books','payroll','insurance','entity')
 and u.email_confirmed_at is not null and u.deleted_at is null and u.email is not null
 and lower(split_part(u.email,'@',2)) not in ('franwallet.com','coverpanda.co','example.com','example.org','example.net','resend.dev')
 and lower(u.email) !~ '\.(invalid|test|example|localhost)$' on conflict do nothing;
 if not force_health and not exists(select 1 from fran_crm.queue q join public.wallet_service_engagements e on e.id=q.id where e.status in ('scope_review','proposal_ready','onboarding','active') and next_try<=now() and result not in ('synced','superseded') and attempts<12) then return null;end if;
 insert into fran_crm.jobs(nonce,expires) values(job_token,now()+interval '90 seconds');
 select net.http_post(url:='https://nlshvthmcnwuygaeague.supabase.co/functions/v1/fran-crm-sync',headers:=jsonb_build_object('Content-Type','application/json','x-fran-job',job_token::text),body:='{}'::jsonb,timeout_milliseconds:=60000) into rid;
 update fran_crm.config set latest_request=rid;
 return rid;
end;
$$;
revoke execute on function fran_crm.dispatch(boolean) from public,anon,authenticated,service_role;
select cron.schedule('fran-crm-provider-inquiries','*/5 * * * *','select fran_crm.dispatch();');
 and e.status in ('scope_review','proposal_ready','onboarding','active') and e.service in ('payroll','entity','insurance','books')
 order by e.created_at asc limit 3 for update of q skip locked
 ), claimed as (
 update fran_crm.queue q set ticket=gen_random_uuid(),attempts=q.attempts+1,next_try=now()+interval '10 minutes',updated_at=now(),result='processing' from pending p where q.id=p.id returning q.id,q.ticket
 ) select coalesce(jsonb_agg(to_jsonb(p)||jsonb_build_object('ticket',c.ticket) order by p.created_at),'[]'::jsonb) from pending p join claimed c on c.id=p.id;
$;
create function public.fran_crm_claim() returns jsonb language sql security invoker set search_path='' as $$select fran_crm.claim()$$;
create function public.fran_crm_finish(p_id uuid,p_ticket uuid,p_result text) returns boolean language sql security invoker set search_path='' as $$
 with finished as (update fran_crm.queue set result=left(p_result,40),updated_at=now(),ticket=null,next_try=now()+least(interval '1 day',interval '5 minutes'*power(2,attempts)) where id=p_id and ticket=p_ticket and result='processing' returning 1)
 select exists(select 1 from finished);
$$;
revoke execute on function public.fran_crm_take_job(uuid),public.fran_crm_claim(),public.fran_crm_finish(uuid,uuid,text),fran_crm.claim() from public,anon,authenticated;
grant execute on function public.fran_crm_take_job(uuid),public.fran_crm_claim(),public.fran_crm_finish(uuid,uuid,text),fran_crm.claim() to service_role;
create function fran_crm.dispatch(force_health boolean default false) returns bigint language plpgsql security invoker set search_path='' as $$
declare job_token uuid:=gen_random_uuid();rid bigint;
begin
 delete from fran_crm.jobs where expires<now();
 insert into fran_crm.queue(id) select e.id from public.wallet_service_engagements e
 join public.wallets w on w.id=e.wallet_id and w.member_id=e.member_id join auth.users u on u.id=e.member_id
 where e.created_at>=(select start_at from fran_crm.config) and e.status in ('scope_review','proposal_ready','onboarding','active') and e.service in ('books','payroll','insurance','entity')
 and u.email_confirmed_at is not null and u.deleted_at is null and u.email is not null
 and lower(split_part(u.email,'@',2)) not in ('franwallet.com','coverpanda.co','example.com','example.org','example.net','resend.dev')
 and lower(u.email) !~ '\.(invalid|test|example|localhost)$' on conflict do nothing;
 if not force_health and not exists(select 1 from fran_crm.queue q join public.wallet_service_engagements e on e.id=q.id where e.status in ('scope_review','proposal_ready','onboarding','active') and next_try<=now() and result not in ('synced','superseded') and attempts<12) then return null;end if;
 insert into fran_crm.jobs(nonce,expires) values(job_token,now()+interval '90 seconds');
 select net.http_post(url:='https://nlshvthmcnwuygaeague.supabase.co/functions/v1/fran-crm-sync',headers:=jsonb_build_object('Content-Type','application/json','x-fran-job',job_token::text),body:='{}'::jsonb,timeout_milliseconds:=60000) into rid;
 update fran_crm.config set latest_request=rid;
 return rid;
end;
$$;
revoke execute on function fran_crm.dispatch(boolean) from public,anon,authenticated,service_role;
select cron.schedule('fran-crm-provider-inquiries','*/5 * * * *','select fran_crm.dispatch();');