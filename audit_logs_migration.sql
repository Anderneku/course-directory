alter table public.audit_logs
    add column if not exists submission_id text;

create index if not exists audit_logs_submission_id_created_at_idx
    on public.audit_logs (submission_id, created_at desc);

create index if not exists audit_logs_student_id_created_at_idx
    on public.audit_logs (student_id, created_at desc);
