-- Preserve existing invitation lists; new hashtag-only requests explicitly use an empty list.
ALTER TABLE public.dolenc_family_requests
  ADD COLUMN access_mode text NOT NULL DEFAULT 'email',
  DROP CONSTRAINT dolenc_family_requests_invite_emails_check,
  ADD CONSTRAINT dolenc_family_requests_invite_mode_check CHECK (
    (access_mode = 'email' AND cardinality(invite_emails) BETWEEN 1 AND 50)
    OR (access_mode = 'hashtag' AND cardinality(invite_emails) = 0)
  );
