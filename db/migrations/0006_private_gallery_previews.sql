-- Keep low-resolution/watermarked preview assets separate from full-resolution delivery files.
alter table public.project_deliveries
  add column if not exists preview_object_key text,
  add column if not exists content_type text not null default 'application/octet-stream',
  add column if not exists preview_content_type text,
  add column if not exists file_size_bytes bigint;

alter table public.project_deliveries
  add constraint project_deliveries_content_type_check
    check (content_type in (
      'image/jpeg','image/png','image/webp','image/heic',
      'video/mp4','video/quicktime','application/pdf'
    )),
  add constraint project_deliveries_file_size_check
    check (file_size_bytes is null or file_size_bytes > 0),
  add constraint project_deliveries_preview_content_type_check
    check (preview_content_type is null or preview_content_type in ('image/jpeg','image/png','image/webp','image/heic','video/mp4','video/quicktime')),
  add constraint project_deliveries_preview_key_check
    check (
      preview_object_key is null
      or preview_object_key like 'projects/' || project_id::text || '/previews/%'
    );
