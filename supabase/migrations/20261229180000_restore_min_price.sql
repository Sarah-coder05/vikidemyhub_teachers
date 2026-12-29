-- The ₦500 test payment is done: back to a ₦1,000 minimum class price (see 20261229170000).
alter table public.teachers drop constraint teachers_class_price_range;
alter table public.teachers add constraint teachers_class_price_range check (class_price_ngn between 1000 and 200000);
