-- Public reviews: the learner's stars and optional written review show on the teacher's profile with their first name.
-- Ratings given before this (when the form said "Only <teacher> sees this") stay private: is_public is false for them.
alter table public.class_feedback
  add column review text constraint feedback_review_length check (review is null or char_length(review) <= 500),
  add column is_public boolean not null default false,
  add column reviewer_name text constraint feedback_reviewer_name check (reviewer_name is null or char_length(reviewer_name) <= 60),
  add column reported_at timestamptz,
  add column report_reason text constraint feedback_report_reason check (report_reason is null or char_length(report_reason) <= 500),
  add column hidden_at timestamptz;

comment on column public.class_feedback.is_public is 'Shown on the teacher''s profile (stars, review, reviewer_name). Tags always stay private to the teacher.';
comment on column public.class_feedback.reviewer_name is 'Snapshot shown publicly, e.g. "Funmi · Parent". First name only.';
comment on column public.class_feedback.reported_at is 'The teacher reported this review as unfair; Vikidemy checks it.';
comment on column public.class_feedback.hidden_at is 'Removed from the profile by Vikidemy after a report.';

create index class_feedback_public_idx on public.class_feedback (teacher_id, created_at desc) where is_public and hidden_at is null;
