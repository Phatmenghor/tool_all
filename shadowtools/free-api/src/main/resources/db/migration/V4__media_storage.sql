-- Images now live in Resource Storage; only the relative url is kept here.
-- Rows written before this migration keep their bytes in content.
alter table uploads add column media_url varchar(255);
alter table uploads alter column content drop not null;
