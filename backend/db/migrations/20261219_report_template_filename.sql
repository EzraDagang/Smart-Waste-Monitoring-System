begin;

alter table public.report_templates
    add column if not exists original_filename text;

-- The setup script has always imported this file for the initial system revision.
update public.report_templates
set original_filename = 'UM Zero Waste Campaign annual report template - updated placeholders.docx'
where original_filename is null and created_by is null;

commit;
