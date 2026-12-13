-- Login codes remember which sign-in (Better Auth session) they came from, so the
-- passes they turn into can be re-checked against it (the gate's refreshPass).
alter table "auth_tickets" add column "sessionId" text;
