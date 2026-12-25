-- Notifications: one row per device and app that has them on (see src/push.ts).
-- Deleting a person deletes theirs (on delete cascade).
create table "push_subscriptions" (
  "id" text not null primary key,
  "userId" text not null references "user" ("id") on delete cascade,
  "app" text not null,
  "endpoint" text not null unique,
  "p256dh" text not null,
  "auth" text not null,
  "createdAt" integer not null
);
create index "push_subscriptions_user_app" on "push_subscriptions" ("userId", "app", "createdAt");
create index "push_subscriptions_app" on "push_subscriptions" ("app", "userId");
