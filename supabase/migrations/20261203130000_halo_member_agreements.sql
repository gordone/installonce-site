BEGIN;

CREATE SCHEMA halo_member_legal;
REVOKE ALL ON SCHEMA halo_member_legal FROM PUBLIC, anon, authenticated;

CREATE TABLE halo_member_legal.policy_release (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  terms_version text NOT NULL,
  privacy_version text NOT NULL,
  enforce_new_accounts boolean NOT NULL DEFAULT false
);
INSERT INTO halo_member_legal.policy_release (terms_version, privacy_version)
VALUES ('2026-12-03.1', '2026-12-03.1');

CREATE TABLE halo_member_legal.signup_receipts (
  owner_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  terms_version text NOT NULL,
  privacy_version text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE halo_member_legal.policy_release ENABLE ROW LEVEL SECURITY;
ALTER TABLE halo_member_legal.policy_release FORCE ROW LEVEL SECURITY;
ALTER TABLE halo_member_legal.signup_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE halo_member_legal.signup_receipts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA halo_member_legal FROM PUBLIC, anon, authenticated;

CREATE FUNCTION halo_member_legal.capture_signup_agreement() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $agreement$
DECLARE
  release halo_member_legal.policy_release%ROWTYPE;
  agreement jsonb := NEW.raw_user_meta_data -> 'halo_member_agreement';
BEGIN
  SELECT * INTO STRICT release FROM halo_member_legal.policy_release WHERE singleton;
  IF agreement -> 'accepted' = 'true'::jsonb
     AND agreement -> 'terms' = to_jsonb(release.terms_version)
     AND agreement -> 'privacy' = to_jsonb(release.privacy_version) THEN
    INSERT INTO halo_member_legal.signup_receipts (owner_id, terms_version, privacy_version)
    VALUES (NEW.id, release.terms_version, release.privacy_version);
  ELSIF release.enforce_new_accounts THEN
    RAISE EXCEPTION 'Current HALO Terms acceptance is required to create an account';
  END IF;
  RETURN NEW;
END;
$agreement$;
REVOKE ALL ON FUNCTION halo_member_legal.capture_signup_agreement() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER halo_capture_signup_agreement
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION halo_member_legal.capture_signup_agreement();

COMMIT;
