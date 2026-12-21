create table credentials (
 box_id bigint references boxes(id) on delete cascade, user_id bigint, verification varchar(128) not null,
 primary key(box_id,user_id)
);
create table sessions (
 box_id bigint references boxes(id) on delete cascade, user_id bigint, digest varchar(64) primary key,
 purpose varchar(12) not null, expires bigint not null
);
create table uploads (
 box_id bigint references boxes(id) on delete cascade, id bigint, content_type varchar(32) not null,
 size_bytes bigint not null, content bytea not null, primary key(box_id,id)
);
create table audit_events (
 actor varchar(128), happened_at bigint, event varchar(80)
);
