-- Codes cadeaux et codes promo (voir backend/src/utils/giftCodes.ts) : créés dans la console d'administration,
-- utilisés une fois par compte depuis le menu du compte.
-- code : la forme normalisée (majuscules, sans espaces ni tirets), unique, jamais modifiée après création ;
-- label : le code tel qu'il s'affiche (ex. « A1B2-C3D4 »). Tout le reste se modifie après coup.
create table gift_codes
(
    id           serial primary key,
    code         varchar(32)  not null unique,
    label        varchar(40)  not null,
    -- note pour l'administrateur (« Noël — Maman », « Youtubeur X ») : jamais montrée au joueur
    note         varchar(200) not null default '',
    -- null : illimité
    max_uses     integer check (max_uses > 0),
    expires_at   timestamptz,
    active       boolean      not null default true,
    -- GiftRewards : { credits, xp, spins, tickets, items: [identifiants d'objets] }
    rewards      jsonb        not null default '{}',
    -- popup affichée après validation (titre et corps vides : message par défaut)
    popup_title  varchar(120) not null default '',
    popup_body   text         not null default '',
    popup_format varchar(8)   not null default 'markdown' check (popup_format in ('markdown', 'html')),
    popup_css    text         not null default '',
    created_at   timestamptz  not null default now(),
    updated_at   timestamptz  not null default now()
);

-- Utilisations : une par compte et par code (la clé primaire l'impose, même avec deux requêtes à la fois).
-- rewards : ce que le code a vraiment donné (un objet déjà possédé est remplacé par des crédits).
create table gift_code_uses
(
    code_id integer     not null references gift_codes (id) on delete cascade,
    user_id uuid        not null references users (id) on delete cascade,
    rewards jsonb       not null default '{}',
    used_at timestamptz not null default now(),
    primary key (code_id, user_id)
);

create index gift_code_uses_user_idx on gift_code_uses (user_id);
