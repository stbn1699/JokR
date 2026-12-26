-- Signes du morpion choisis dans la boutique (null : les signes au crayon), voir backend/src/utils/gameStyles.ts
alter table users add column mark_style varchar(60);
