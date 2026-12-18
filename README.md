# Dolenc.app

Condolences when you cannot be there. A family opens a loss page, gets a hashtag, and invites people by text or email. Friends reply with words and optionally a $15–$1,000 gift.

Live file: [index.html](index.html)

## Fees added on top

The amount the family names is the amount they receive. Dolenc 2% and Stripe (est. 2.9% + $0.30) are added to the payer total and shown as **total needed**.

Example: $50 to the family → about $52.78 charged.

## Partner fees

- Card sellers: 8% of introduced sales
- Funeral homes / geo flyers: 8% of processed flyer or referred checkout

## Trust

Pages that accept money may require a death notice, receipt, or police report number before payout.

## Private Friends & Family support

Dolenc stores invitation-protected requests, not external funds. Venmo Groups are for actual agreed shared expenses and are created/managed by the users in the Venmo app. GoFundMe uses validated external fundraiser links. No external payment tracking or direct Stripe Family Connect/checkout is provided. Existing requests are preserved and their owners can update their support option via `family-help.html?manage=1`. Existing sandbox-payment webhook records are preserved.


## Funeral announcements
Digital Simple ($19.95 USD) and Embossed ($29.95 USD) cards use the existing Supabase verified-account login, Stripe hosted Checkout, and the existing server-side OPENAI_API_KEY (optional OPENAI_FUNERAL_MODEL, default gpt-4.1-mini). No OpenAI key is shipped to browsers. Apply the funeral_announcements migration before deploying. The checkout stays in test mode by default; test purchases never appear in the public 50-mile feed. Use public US venue addresses. Census geocoding validates the address/ZIP; ZIP searches use approximate ZIP-center location. Users approve the exact card and consent to public posting; refunds/disputes hide cards. The feed is limited to 100 eligible cards and announcements expire shortly after the service date. Before considering live activation, confirm platform account and permitted digital-announcement business, live Stripe webhook signatures and events (checkout.session.completed, checkout.session.expired, checkout.session.async_payment_succeeded, charge.refunded, charge.dispute.created), production OpenAI and Supabase configuration, and run a complete sandbox test. The independent FUNERAL_ANNOUNCEMENTS_LIVE_ENABLED=true switch is intentionally not set by this change and never enables family contributions or provider checkout.

Public view-only funeral announcements: `/funerals-near-you.html` bypasses the home gate and does not require an account. It exposes only local search, announcements, scroll controls, and a return-to-home link. Creation, purchases, private assistance and other services remain separate.
