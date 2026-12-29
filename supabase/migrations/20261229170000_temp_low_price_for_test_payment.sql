-- TEMPORARY: allow ₦125 a class so a 4-credit bundle costs ₦500, for the first real test payment.
-- Put back to 1,000 afterwards (and PRICE_MIN_NGN in src/lib/pricing.ts).
alter table public.teachers drop constraint teachers_class_price_range;
alter table public.teachers add constraint teachers_class_price_range check (class_price_ngn between 125 and 200000);
