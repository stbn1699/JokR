-- Crédits posés sur une table de poker du multijoueur (une ligne par joueur et par table) : retirés du compte au
-- lancement, rendus quand le joueur quitte la table ou qu'elle finit. `stack` : ses jetons à la fin de la dernière main.
-- Les lignes encore là au démarrage du serveur (parties coupées) sont rendues aux joueurs.
create table poker_stakes
(
    table_id   text        not null,
    user_id    uuid        not null references users (id) on delete cascade,
    cave       int         not null check (cave > 0),
    stack      int         not null check (stack >= 0),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (table_id, user_id)
);
