CREATE TABLE public.dolenc_funeral_announcements (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES auth.users(id),
  style text NOT NULL CHECK (style IN ('simple','embossed')),
  price_cents integer NOT NULL CHECK ((style='simple' AND price_cents=1995) OR (style='embossed' AND price_cents=2995)),
  loved_one text NOT NULL CHECK (char_length(loved_one) BETWEEN 1 AND 100),
  service_date date NOT NULL,
  service_time text CHECK (service_time IS NULL OR service_time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  venue_name text NOT NULL CHECK (char_length(venue_name) BETWEEN 1 AND 120),
  venue_address text NOT NULL CHECK (char_length(venue_address) BETWEEN 1 AND 250),
  venue_zip text NOT NULL CHECK (venue_zip ~ '^[0-9]{5}$'),
  tribute text NOT NULL CHECK (char_length(tribute) BETWEEN 1 AND 700),
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  publish_until timestamptz NOT NULL,
  payment_mode text NOT NULL CHECK (payment_mode IN ('test','live')),
  payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending','paid','expired','refunded','disputed')),
  checkout_session_id text UNIQUE,
  payment_intent_id text UNIQUE,
  published_at timestamptz,
  hidden_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (published_at IS NULL OR payment_mode='live')
);
CREATE INDEX dolenc_funeral_owner_idx ON public.dolenc_funeral_announcements(owner_id,created_at DESC);
CREATE INDEX dolenc_funeral_public_idx ON public.dolenc_funeral_announcements(publish_until,service_date) WHERE payment_mode='live' AND payment_status='paid' AND hidden_at IS NULL AND published_at IS NOT NULL;
ALTER TABLE public.dolenc_funeral_announcements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.dolenc_funeral_announcements FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.dolenc_funeral_announcements TO service_role;
CREATE TABLE public.dolenc_funeral_ai_attempts (
 owner_id uuid NOT NULL REFERENCES auth.users(id),
 day date NOT NULL,
 kind text NOT NULL CHECK(kind IN ('generate','checkout')),
 slot smallint NOT NULL CHECK(slot BETWEEN 1 AND 10),
 PRIMARY KEY(owner_id,day,kind,slot)
);
ALTER TABLE public.dolenc_funeral_ai_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.dolenc_funeral_ai_attempts FROM anon, authenticated;
GRANT SELECT, INSERT ON public.dolenc_funeral_ai_attempts TO service_role;
CREATE FUNCTION public.dolenc_funeral_nearby(p_lat double precision,p_lon double precision)
RETURNS TABLE(id uuid,style text,loved_one text,service_date date,service_time text,venue_name text,venue_address text,venue_zip text,tribute text,distance_miles double precision)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT a.id,a.style,a.loved_one,a.service_date,a.service_time,a.venue_name,a.venue_address,a.venue_zip,a.tribute,d.miles
 FROM public.dolenc_funeral_announcements a
 CROSS JOIN LATERAL (
  SELECT 2.0*3958.7613*asin(sqrt(least(1.0,greatest(0.0,
   power(sin(radians(a.latitude-p_lat)/2),2)+cos(radians(p_lat))*cos(radians(a.latitude))*power(sin(radians(a.longitude-p_lon)/2),2)
  )))) AS miles
 ) d
 WHERE p_lat BETWEEN -90 AND 90 AND p_lon BETWEEN -180 AND 180
  AND a.payment_mode='live' AND a.payment_status='paid' AND a.published_at IS NOT NULL
  AND a.hidden_at IS NULL AND a.publish_until>now() AND d.miles<=50.0
 ORDER BY a.service_date,a.service_time NULLS LAST,d.miles,a.id
 LIMIT 100
$$;
REVOKE ALL ON FUNCTION public.dolenc_funeral_nearby(double precision,double precision) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dolenc_funeral_nearby(double precision,double precision) TO service_role;
