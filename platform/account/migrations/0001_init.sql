-- Better Auth's tables (generated with Better Auth 1.7's getMigrations for SQLite),
-- plus "isAdmin" on user.
create table "user" ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" integer not null, "image" text, "createdAt" date not null, "updatedAt" date not null, "isAdmin" integer);

create table "session" ("id" text not null primary key, "expiresAt" date not null, "token" text not null unique, "createdAt" date not null, "updatedAt" date not null, "ipAddress" text, "userAgent" text, "userId" text not null references "user" ("id") on delete cascade);

create table "account" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "user" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" date, "refreshTokenExpiresAt" date, "scope" text, "password" text, "createdAt" date not null, "updatedAt" date not null);

create table "verification" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" date not null, "createdAt" date not null, "updatedAt" date not null);

create index "session_userId_idx" on "session" ("userId");
create index "account_userId_idx" on "account" ("userId");
create index "verification_identifier_idx" on "verification" ("identifier");

-- webecke.dev: groups, who's in them, one-off app grants.
create table "groups" ("name" text not null primary key, "createdAt" integer not null);

create table "user_groups" (
  "userId" text not null references "user" ("id") on delete cascade,
  "groupName" text not null references "groups" ("name") on delete cascade,
  primary key ("userId", "groupName")
);

-- Group memberships added by email before the person has signed in.
-- Applied (and deleted) when their account is created.
create table "pending_memberships" (
  "email" text not null,
  "groupName" text not null references "groups" ("name") on delete cascade,
  primary key ("email", "groupName")
);

create table "grants" (
  "userId" text not null references "user" ("id") on delete cascade,
  "app" text not null,
  "role" text not null default 'member' check ("role" in ('member', 'admin')),
  primary key ("userId", "app")
);

-- One-time login codes (kind 'code') and logout tickets (kind 'logout').
-- Only a SHA-256 hash of each is stored.
create table "auth_tickets" (
  "hash" text not null primary key,
  "kind" text not null check ("kind" in ('code', 'logout')),
  "app" text not null,
  "userId" text,
  "returnTo" text,
  "expiresAt" integer not null,
  "usedAt" integer
);
create index "auth_tickets_expiresAt_idx" on "auth_tickets" ("expiresAt");

insert into "groups" ("name", "createdAt") values ('family', 0), ('friends', 0);
