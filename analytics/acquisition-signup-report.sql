-- Read-only administrator report. These source labels are mutable, client-supplied hints,
-- not verified platform referrals, legal consent, or a marketing mailing list.
WITH candidates AS (
 SELECT id,created_at,email_confirmed_at,raw_user_meta_data->'fran_acquisition_v1' AS a
 FROM auth.users WHERE created_at>=now()-interval '30 days'
 AND deleted_at IS NULL AND email IS NOT NULL
 AND lower(split_part(email,'@',2)) NOT IN ('franwallet.com','coverpanda.co','example.com','example.org','example.net','resend.dev')
 AND lower(email) !~ '\.(invalid|test|example|localhost)$'
), normalized AS (
 SELECT id,created_at,email_confirmed_at,
 CASE WHEN a->>'campaign' IN ('fran_launch','fran_operate','fran_exit') THEN a->>'campaign' ELSE 'unattributed' END AS campaign,
 CASE WHEN a->>'source_hint' IN ('web_assessment','chatgpt','claude','broker','fran_mcp','website','unknown') THEN a->>'source_hint' ELSE 'unknown' END AS source_hint
 FROM candidates
)
SELECT campaign,source_hint,count(*) AS signups,
 count(*) FILTER (WHERE email_confirmed_at IS NOT NULL) AS email_verified,
 count(*) FILTER (WHERE email_confirmed_at IS NOT NULL AND EXISTS (SELECT 1 FROM public.members m WHERE m.id=normalized.id)) AS member_created,
 count(*) FILTER (WHERE email_confirmed_at IS NOT NULL AND EXISTS (SELECT 1 FROM public.wallets w WHERE w.member_id=normalized.id)) AS wallet_created,
 count(*) FILTER (WHERE email_confirmed_at IS NOT NULL AND EXISTS (
 SELECT 1 FROM public.wallet_service_engagements e JOIN fran_crm.queue q ON q.id=e.id
 WHERE e.member_id=normalized.id AND e.status IN ('scope_review','proposal_ready','onboarding','active'))) AS owners_requesting_providers,
 count(*) FILTER (WHERE email_confirmed_at IS NOT NULL AND EXISTS (
 SELECT 1 FROM public.wallet_service_engagements e JOIN fran_crm.queue q ON q.id=e.id
 WHERE e.member_id=normalized.id AND q.result='synced')) AS owners_synced_to_hubspot
FROM normalized GROUP BY 1,2 ORDER BY 1,2;
