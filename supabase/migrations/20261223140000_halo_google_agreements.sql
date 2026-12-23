BEGIN;
-- Google cannot carry signup metadata. New Google identities remain blocked by
-- the authoritative API verifier until a versioned agreement receipt is saved.
CREATE FUNCTION halo_member_legal.mark_google_agreement_pending() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.raw_app_meta_data->>'provider'='google' THEN
  NEW.raw_app_meta_data := coalesce(NEW.raw_app_meta_data,'{}'::jsonb) || '{"halo_terms_pending":true}'::jsonb;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION halo_member_legal.mark_google_agreement_pending() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER halo_mark_google_agreement_pending BEFORE INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION halo_member_legal.mark_google_agreement_pending();

CREATE OR REPLACE FUNCTION halo_member_legal.capture_signup_agreement() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE release halo_member_legal.policy_release%ROWTYPE;
 agreement jsonb := NEW.raw_user_meta_data->'halo_member_agreement';
BEGIN
 SELECT * INTO STRICT release FROM halo_member_legal.policy_release WHERE singleton;
 IF agreement->'accepted'='true'::jsonb AND agreement->>'terms'=release.terms_version AND agreement->>'privacy'=release.privacy_version THEN
  INSERT INTO halo_member_legal.signup_receipts(owner_id,terms_version,privacy_version)
  VALUES(NEW.id,release.terms_version,release.privacy_version);
 ELSIF NEW.raw_app_meta_data->>'provider'='google' AND NEW.raw_app_meta_data->'halo_terms_pending'='true'::jsonb THEN
  NULL; -- No HALO API access until the authenticated RPC below records assent.
 ELSIF release.enforce_new_accounts THEN
  RAISE EXCEPTION 'Current HALO Terms acceptance is required to create an account';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION halo_member_legal.capture_signup_agreement() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.halo_accept_member_agreement(terms text, privacy text, accepted boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid := auth.uid(); release halo_member_legal.policy_release%ROWTYPE;
BEGIN
 IF actor IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501'; END IF;
 SELECT * INTO STRICT release FROM halo_member_legal.policy_release WHERE singleton;
 IF accepted IS DISTINCT FROM true OR terms IS DISTINCT FROM release.terms_version OR privacy IS DISTINCT FROM release.privacy_version THEN
  RAISE EXCEPTION 'Current age and policy agreement required' USING ERRCODE='23514';
 END IF;
 INSERT INTO halo_member_legal.signup_receipts(owner_id,terms_version,privacy_version)
 VALUES(actor,release.terms_version,release.privacy_version) ON CONFLICT(owner_id) DO NOTHING;
 UPDATE auth.users SET raw_app_meta_data=coalesce(raw_app_meta_data,'{}'::jsonb)||'{"halo_terms_pending":false}'::jsonb WHERE id=actor;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.halo_accept_member_agreement(text,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.halo_accept_member_agreement(text,text,boolean) TO authenticated;
COMMIT;
