-- D'où vient le joueur, pour les statistiques : une page qui intègre JokR (ex. itch.io) ajoute ?source=itch
-- à l'adresse du site, et le front renvoie cette origine au serveur pendant toute la visite.
-- null : venu directement sur le site.

-- Origine de la visite pendant laquelle la partie a été lancée
alter table game_sessions
    add column source text check (source ~ '^[a-z0-9-]{1,20}$');

-- Origine de la visite pendant laquelle le compte a été créé
alter table users
    add column signup_source text check (signup_source ~ '^[a-z0-9-]{1,20}$');

create index game_sessions_source_idx on game_sessions (source) where source is not null;
