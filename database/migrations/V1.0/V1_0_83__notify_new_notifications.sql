-- Notifications en direct (voir backend/src/services/notificationStream.ts) : chaque notification ajoutée prévient
-- le serveur par NOTIFY, avec l'id du joueur ; le serveur le dit aussitôt aux onglets JokR ouverts de ce joueur.
-- Le message part à la validation de la transaction (rien n'est annoncé si elle est annulée).
create function notify_new_notification() returns trigger
    language plpgsql as
$$
begin
    perform pg_notify('jokr_notifications', new.user_id::text);
    return null;
end;
$$;

create trigger notifications_notify_insert
    after insert
    on notifications
    for each row
execute function notify_new_notification();
