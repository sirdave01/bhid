CREATE TABLE public.membership_tier_prices (
    tier public.membership_tier PRIMARY KEY,
    amount_hbt bigint NOT NULL CHECK (amount_hbt > 0),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT membership_tier_prices_paid_tier_check
        CHECK (tier <> 'BASIC')
);

INSERT INTO public.membership_tier_prices (tier, amount_hbt)
VALUES
    ('PREMIUM', 5000),
    ('GOLD', 10000),
    ('PLATINUM', 15000),
    ('DIAMOND', 20000)
ON CONFLICT (tier) DO NOTHING;
