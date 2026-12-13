-- Refonte du Quizz : le solo devient un time attack, les salons multi remplacent les duels.
-- quizz_games.mode accepte aussi :
--   attack : solo en time attack (60 s, autant de questions que possible ; score = bonnes réponses)
--   room   : partie jouée dans un salon multi (questions tirées par le serveur, mêmes points que les duels)
-- Une partie de time attack a plus de 7 questions, et une question peut y rester affichée plus de 10 s :
-- les limites de quizz_answers.round et quizz_answers.ms sont élargies.
alter table quizz_games drop constraint quizz_games_mode_check;
alter table quizz_games add constraint quizz_games_mode_check
    check (mode in ('solo', 'random', 'friend', 'live', 'attack', 'room'));

alter table quizz_answers drop constraint quizz_answers_round_check;
alter table quizz_answers add constraint quizz_answers_round_check check (round between 0 and 499);

alter table quizz_answers drop constraint quizz_answers_ms_check;
alter table quizz_answers add constraint quizz_answers_ms_check check (ms between 0 and 70000);

-- record de time attack d'un joueur sur une sélection de thèmes
create index quizz_games_attack_idx on quizz_games (user_id, topic_id, score) where mode = 'attack' and finished_at is not null;
