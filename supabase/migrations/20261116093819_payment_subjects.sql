-- What a bundle is for (chosen by the learner before paying), shown to the teacher.
alter table public.payments
  add column subjects text[] not null default '{}'
    constraint payments_subjects_count check (coalesce(array_length(subjects, 1), 0) <= 5);
