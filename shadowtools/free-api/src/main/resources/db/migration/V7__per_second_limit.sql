-- One request limit per address and endpoint per second; the older minute and day limits are no longer read.
alter table policy add column requests_per_second int default 50 not null;
