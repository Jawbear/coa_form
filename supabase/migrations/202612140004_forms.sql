-- Extend the existing list of allowed appendices without changing row policies.
begin;
alter table public.form_records
  drop constraint if exists form_records_form_id_check,
  add constraint form_records_form_id_check check (form_id in (
    'appendix32', 'appendix36', 'appendix60', 'appendix61', 'appendix44',
    'appendix58', 'appendix57', 'appendix5', 'appendix6'
  ));
commit;
