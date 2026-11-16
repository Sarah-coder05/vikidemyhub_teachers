-- The card's last 4 digits and type, from Paystack, for receipts and the learner's payments table.
alter table public.payments
  add column card_last4 text constraint payments_card_last4 check (card_last4 ~ '^\d{4}$'),
  add column card_type text constraint payments_card_type check (char_length(card_type) <= 30);
