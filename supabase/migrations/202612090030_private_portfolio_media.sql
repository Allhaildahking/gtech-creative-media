-- Client work must not remain permanently accessible through public object URLs.
update storage.buckets set public = false where id = 'portfolio';
drop policy if exists "public_reads_portfolio_objects" on storage.objects;
