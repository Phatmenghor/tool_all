create table request_stats (
 box_id bigint not null references boxes(id) on delete cascade,
 stat_day varchar(10) not null,
 method varchar(7) not null,
 endpoint varchar(200) not null,
 status int not null,
 hits bigint not null,
 millis bigint not null,
 primary key(box_id,stat_day,method,endpoint,status)
);
