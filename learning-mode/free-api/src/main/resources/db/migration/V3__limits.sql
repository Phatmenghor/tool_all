create table counters (
 scope_key varchar(100), window_start bigint, hits bigint not null,
 primary key(scope_key,window_start)
);
alter table policy add column guest_minute int default 60 not null;
alter table policy add column guest_day int default 1000 not null;
alter table policy add column key_minute int default 120 not null;
alter table policy add column key_day int default 10000 not null;
alter table policy add column video_minute int default 30 not null;
