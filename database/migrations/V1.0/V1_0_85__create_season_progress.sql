-- Saisons (voir backend/src/utils/seasons.ts) : XP gagnée par chaque joueur pendant une saison.
-- Le niveau de saison s'en déduit (500 XP par niveau, jusqu'au 100) ; il repart à 1 à la saison suivante.
create table season_progress
(
    user_id   uuid        not null references users (id) on delete cascade,
    season_id varchar(32) not null,
    xp        integer     not null default 0 check (xp >= 0),
    primary key (user_id, season_id)
);

-- La saison Hiver 2026 commence le 1er décembre (minuit, heure de Paris), avant la mise en ligne des saisons :
-- on reprend l'XP des puzzles gagnée depuis (game_results). Les gains du quizz, de la roue et du calendrier de
-- l'avent ne sont pas enregistrés partie par partie et ne sont pas repris.
insert into season_progress (user_id, season_id, xp)
select user_id, 'hiver-2026', sum(xp)::int
from game_results
where finished_at >= timestamp '2026-12-01 00:00' at time zone 'Europe/Paris'
  and xp > 0
group by user_id;
