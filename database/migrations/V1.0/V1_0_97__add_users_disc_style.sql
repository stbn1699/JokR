-- Jetons du quatre en ligne choisis dans la boutique (null : les jetons classiques), voir backend/src/utils/gameStyles.ts
alter table users add column disc_style varchar(60);
