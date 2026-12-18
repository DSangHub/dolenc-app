-- Keep all existing private invitations intact. Existing requests can be updated by their owner.
ALTER TABLE public.dolenc_family_requests
  ADD COLUMN support_method text NOT NULL DEFAULT 'unconfigured',
  ADD COLUMN fundraiser_url text,
  ADD COLUMN venmo_group_name text,
  ADD CONSTRAINT dolenc_family_requests_external_support_check CHECK (
    (support_method = 'unconfigured' AND fundraiser_url IS NULL AND venmo_group_name IS NULL)
    OR (support_method = 'venmo' AND fundraiser_url IS NULL AND venmo_group_name IS NOT NULL
      AND char_length(btrim(venmo_group_name)) BETWEEN 3 AND 80)
    OR (support_method = 'gofundme' AND venmo_group_name IS NULL AND fundraiser_url IS NOT NULL
      AND char_length(fundraiser_url) <= 512 AND
      (fundraiser_url ~ '^https://www[.]gofundme[.]com/f/[A-Za-z0-9_-]+$'
        OR fundraiser_url ~ '^https://gofund[.]me/[A-Za-z0-9]+$'))
  );
