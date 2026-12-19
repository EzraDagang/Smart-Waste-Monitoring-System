begin;
create table public.report_templates (
    id uuid primary key,
    name text not null check (name = 'Annual Report'),
    storage_key text unique not null check (storage_key = 'annual/' || id::text || '.docx'),
    sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
    manifest jsonb not null,
    contract integer not null,
    generator text not null,
    created_by uuid,
    created_at timestamptz not null default now()
);
create table public.report_default (
    singleton boolean primary key default true check (singleton),
    template_id uuid not null references public.report_templates(id)
);
-- Reserve an object before writing bytes. Promotion consumes this reservation.
create table public.report_pending_uploads (
    id uuid primary key,
    created_at timestamptz not null default now()
);
create table public.report_generations (
    id uuid primary key default gen_random_uuid(),
    actor_id uuid not null,
    template_id uuid not null references public.report_templates(id),
    year integer not null check (year between 2000 and 9999),
    status text not null default 'running' check (status in ('running','failed','succeeded')),
    started_at timestamptz not null default now(),
    finished_at timestamptz,
    error_code text,
    metadata jsonb,
    check ((status = 'running') = (finished_at is null)),
    check ((status = 'succeeded') = (metadata is not null)),
    check ((status = 'failed') = (error_code is not null))
);
create index report_generation_running on public.report_generations(started_at) where status = 'running';
create index report_generation_template on public.report_generations(template_id, started_at);
alter table public.report_templates enable row level security;
alter table public.report_default enable row level security;
alter table public.report_pending_uploads enable row level security;
alter table public.report_generations enable row level security;
revoke all on public.report_templates, public.report_default, public.report_pending_uploads,
    public.report_generations from public, anon, authenticated;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-templates','report-templates',false,10485760,
    array['application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
create policy report_templates_server_only on storage.objects as restrictive for all to anon, authenticated
    using (bucket_id <> 'report-templates') with check (bucket_id <> 'report-templates');

update public.config c set config_value = (
    select jsonb_agg(case when item->>'value' in ('admin','super_admin')
        and not (coalesce(item->'permissions','[]') ? 'Reports')
        then jsonb_set(item,'{permissions}',coalesce(item->'permissions','[]') || '["Reports"]'::jsonb)
        else item end order by ord)::text
    from jsonb_array_elements(c.config_value::jsonb) with ordinality as roles(item,ord)
) where config_key = 'role_permissions' and config_value::jsonb <> '[]'::jsonb;
commit;
