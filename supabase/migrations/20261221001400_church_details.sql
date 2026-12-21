-- More about each church: the street address, a phone number and its denomination or
-- network. Asked for when a church registers, editable later under Manage > Settings.

alter table organizations
  add column address      text check (char_length(address) <= 240),
  add column phone        text check (char_length(phone) <= 40),
  add column denomination text check (char_length(denomination) <= 80);

comment on column organizations.address is 'Where the church meets, e.g. 12 Allen Avenue, Ikeja.';
comment on column organizations.denomination is 'Denomination or network, e.g. Anglican.';
