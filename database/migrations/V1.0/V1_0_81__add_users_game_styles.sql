-- Styles des jeux choisis dans la boutique (null : le style classique) : dés et tapis du Yams, tapis, billes et queue du billard
alter table users add column dice_skin varchar(60);
alter table users add column yams_felt varchar(60);
alter table users add column pool_table varchar(60);
alter table users add column pool_balls varchar(60);
alter table users add column pool_cue varchar(60);
