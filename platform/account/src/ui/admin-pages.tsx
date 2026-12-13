/** The admin pages' markup. admin.ts loads the data and handles the forms. */
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, ChevronRight, Mail, Plus, ShieldCheck, ShieldOff, Trash2, UserPlus, X } from 'lucide-react';
import type { Pending, Person } from '../admin-data';
import {
  Alert,
  AlertDescription,
  Avatar,
  Badge,
  Button,
  ButtonLink,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Input,
  Label,
  NativeSelect,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './components/ui';
import { avatarPath } from '../avatars';
import { Shell, Sherryl, type ShellUser } from './layout';

export interface Flash {
  text: string;
  error?: boolean;
}

function FlashAlert({ flash }: { flash: Flash | null }) {
  if (!flash) return null;
  return (
    <Alert variant={flash.error ? 'destructive' : 'default'} data-flash={flash.error ? 'error' : 'ok'}>
      {flash.error ? <AlertTriangle /> : <CheckCircle2 />}
      <AlertDescription>{flash.text}</AlertDescription>
    </Alert>
  );
}

function Hidden({ name, value }: { name: string; value: string }) {
  return <input type="hidden" name={name} value={value} />;
}

function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <ButtonLink href={href} variant="ghost" size="sm" className="text-muted-foreground -ml-3 w-fit">
      <ArrowLeft />
      {label}
    </ButtonLink>
  );
}

// ---------- overview ----------

export interface GroupRow {
  name: string;
  members: number;
  pending: number;
  /** Why it can't be deleted, or null if it can. */
  keep: string | null;
}

export interface AppRow {
  name: string;
  slug: string;
  url: string;
  access: string;
  grantees: { email: string; admin: boolean }[];
}

export interface OverviewProps {
  me: ShellUser;
  flash: Flash | null;
  people: Person[];
  groupNames: string[];
  pending: Pending[];
  groups: GroupRow[];
  missingGroups: string[];
  apps: AppRow[];
}

export function AdminOverview({ me, flash, people, groupNames, pending, groups, missingGroups, apps }: OverviewProps) {
  return (
    <Shell title="Admin" user={me} wide>
      <div className="flex flex-col gap-6">
        <div className="flex items-center gap-4">
          <Sherryl pose="family_logo" size="sm" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Admin</h1>
            <p className="text-muted-foreground text-sm">Who’s in which group, and who can open what.</p>
          </div>
        </div>
        <FlashAlert flash={flash} />

        <Card>
          <CardHeader>
            <CardTitle>People</CardTitle>
            <CardDescription>Everyone who has signed in. Pick someone to change their groups, grants or admin status.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Person</TableHead>
                  {groupNames.map((g) => (
                    <TableHead key={g} className="text-center">
                      {g}
                    </TableHead>
                  ))}
                  <TableHead>Grants</TableHead>
                  <TableHead className="w-8" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {people.length ? (
                  people.map((p) => (
                    <TableRow key={p.id} data-person={p.id}>
                      <TableCell>
                        <a href={`/admin/people/${p.id}`} className="flex items-center gap-3">
                          <Avatar name={p.name || p.email} src={avatarPath(p.avatar)} className="size-8 text-xs" />
                          <span className="flex min-w-0 flex-col">
                            <span className="flex items-center gap-2 font-medium">
                              {p.name || p.email}
                              {p.isAdmin ? <Badge>admin</Badge> : null}
                            </span>
                            {p.name && p.name !== p.email ? <span className="text-muted-foreground text-xs">{p.email}</span> : null}
                          </span>
                        </a>
                      </TableCell>
                      {groupNames.map((g) => (
                        <TableCell key={g} className="text-center" data-in-group={p.groups.includes(g) ? g : undefined}>
                          {p.groups.includes(g) ? <Check className="text-primary mx-auto size-4" aria-label={`in ${g}`} /> : null}
                        </TableCell>
                      ))}
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {p.grants.map((g) => (
                            <Badge key={g.app} variant={g.role === 'admin' ? 'default' : 'secondary'}>
                              {g.role === 'admin' ? `${g.app} (admin)` : g.app}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        <ChevronRight className="text-muted-foreground size-4" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={groupNames.length + 3} className="text-muted-foreground">
                      Nobody yet.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Add someone by email</CardTitle>
              <CardDescription>
                Use the exact Google address they’ll sign in with (for Gmail, with the dots exactly as they write it). If they already have an
                account it works now; otherwise when they first sign in.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <form method="post" action="/admin/pending" className="flex flex-wrap gap-2">
                <Input type="email" name="email" required maxLength={254} placeholder="name@gmail.com" aria-label="Email" className="min-w-48 flex-1" />
                <NativeSelect name="group" aria-label="Group">
                  {groupNames.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </NativeSelect>
                <Button>
                  <UserPlus />
                  Add
                </Button>
              </form>
              {pending.length ? (
                <div className="flex flex-col gap-2">
                  <h3 className="text-sm font-medium">Waiting for first sign-in</h3>
                  <ul className="divide-y rounded-lg border">
                    {pending.map((p) => (
                      <li key={`${p.email} ${p.groupName}`} className="flex items-center gap-3 px-3 py-2 text-sm" data-pending={p.email}>
                        <Mail className="text-muted-foreground size-4 shrink-0" />
                        <span className="min-w-0 flex-1 truncate">{p.email}</span>
                        <Badge variant="secondary">{p.groupName}</Badge>
                        <form method="post" action="/admin/pending/remove">
                          <Hidden name="email" value={p.email} />
                          <Hidden name="group" value={p.groupName} />
                          <Button variant="ghost" size="icon" className="size-7" aria-label={`Remove ${p.email} from ${p.groupName}`}>
                            <X />
                          </Button>
                        </form>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Groups</CardTitle>
              <CardDescription>Apps open to a group are open to everyone in it.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <ul className="divide-y rounded-lg border">
                {groups.map((g) => (
                  <li key={g.name} className="flex items-center gap-3 px-3 py-2 text-sm" data-group={g.name}>
                    <span className="font-medium">{g.name}</span>
                    <span className="text-muted-foreground flex-1">
                      {g.members} {g.members === 1 ? 'person' : 'people'}
                      {g.pending ? `, ${g.pending} waiting` : ''}
                    </span>
                    {g.keep ? (
                      <span className="text-muted-foreground text-xs">{g.keep}</span>
                    ) : (
                      <form method="post" action="/admin/groups/delete">
                        <Hidden name="name" value={g.name} />
                        <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive h-7">
                          <Trash2 />
                          Delete
                        </Button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
              {missingGroups.length ? (
                <Alert variant="destructive" data-flash="error">
                  <AlertTriangle />
                  <AlertDescription>Apps use groups that don’t exist yet, so they match nobody: {missingGroups.join(', ')}.</AlertDescription>
                </Alert>
              ) : null}
              <form method="post" action="/admin/groups" className="flex gap-2">
                <Input name="name" required maxLength={32} pattern="[a-z][a-z0-9\-]{0,31}" placeholder="new-group" aria-label="New group name" />
                <Button variant="outline">
                  <Plus />
                  Create
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Apps</CardTitle>
            <CardDescription>
              Who can open an app is set in its <code className="bg-muted rounded px-1 py-0.5 text-xs">app.json</code>. Grants add one person to one
              app.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>App</TableHead>
                  <TableHead>Access</TableHead>
                  <TableHead>Grants</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {apps.length ? (
                  apps.map((a) => (
                    <TableRow key={a.slug} data-app={a.slug}>
                      <TableCell>
                        <a href={`${a.url}/`} className="font-medium hover:underline">
                          {a.name}
                        </a>{' '}
                        <span className="text-muted-foreground text-xs">{a.slug}</span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={a.access === 'public' ? 'accent' : 'secondary'}>{a.access}</Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {a.grantees.map((g) => `${g.email}${g.admin ? ' (admin)' : ''}`).join(', ')}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={3} className="text-muted-foreground">
                      No apps yet.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </Shell>
  );
}

// ---------- one person ----------

export interface PersonProps {
  me: ShellUser;
  flash: Flash | null;
  person: Person;
  self: boolean;
  /** Their email is in ADMIN_EMAILS. */
  autoAdmin: boolean;
  groupNames: string[];
  grants: { app: string; name: string | null; role: 'member' | 'admin' }[];
  appOptions: { slug: string; name: string }[];
}

function AutoAdminNote() {
  return (
    <Alert variant="destructive" data-auto-admin>
      <AlertTriangle />
      <AlertDescription>
        This address is in <code>ADMIN_EMAILS</code>, so if their account is deleted and they sign in again, they’re an admin (and in family) again.
        Remove it from <code>ADMIN_EMAILS</code> first.
      </AlertDescription>
    </Alert>
  );
}

export function PersonPage({ me, flash, person, self, autoAdmin, groupNames, grants, appOptions }: PersonProps) {
  const base = `/admin/people/${person.id}`;
  const joined = person.createdAt ? String(person.createdAt).slice(0, 10) : null;
  return (
    <Shell title={person.name || person.email} user={me} wide>
      <div className="flex flex-col gap-6">
        <BackLink href="/admin" label="Admin" />
        <div className="flex items-center gap-4">
          <Avatar name={person.name || person.email} src={avatarPath(person.avatar)} className="size-14 text-lg" />
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
              {person.name || person.email}
              {person.isAdmin ? <Badge>admin</Badge> : null}
            </h1>
            <p className="text-muted-foreground truncate text-sm">
              {person.email}
              {joined ? ` · Joined ${joined}` : ''}
            </p>
          </div>
        </div>
        <FlashAlert flash={flash} />

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Groups</CardTitle>
              <CardDescription>They can open every app their groups can.</CardDescription>
            </CardHeader>
            <CardContent>
              <form method="post" action={`${base}/groups`} className="flex flex-col gap-4">
                {groupNames.map((g) => (
                  <Hidden key={g} name="shown" value={g} />
                ))}
                {groupNames.length ? (
                  <div className="flex flex-wrap gap-x-6 gap-y-3">
                    {groupNames.map((g) => (
                      <Label key={g} className="font-normal">
                        <Checkbox name="group" value={g} defaultChecked={person.groups.includes(g)} />
                        {g}
                      </Label>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm">No groups yet.</p>
                )}
                <Button className="w-fit">Save groups</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Grants</CardTitle>
              <CardDescription>One app for one person, on top of their groups. “admin” makes them an admin inside that app.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {grants.length ? (
                <ul className="divide-y rounded-lg border">
                  {grants.map((g) => (
                    <li key={g.app} className="flex items-center gap-3 px-3 py-2 text-sm" data-grant={g.app}>
                      <span className="flex-1 font-medium">
                        {g.name ?? g.app}
                        {g.name ? null : <span className="text-muted-foreground font-normal"> (no such app)</span>}
                      </span>
                      <Badge variant={g.role === 'admin' ? 'default' : 'secondary'}>{g.role}</Badge>
                      <form method="post" action={`${base}/grants/remove`}>
                        <Hidden name="app" value={g.app} />
                        <Button variant="ghost" size="icon" className="size-7" aria-label={`Remove grant for ${g.app}`}>
                          <X />
                        </Button>
                      </form>
                    </li>
                  ))}
                </ul>
              ) : null}
              {appOptions.length ? (
                <form method="post" action={`${base}/grants`} className="flex flex-wrap gap-2">
                  <NativeSelect name="app" aria-label="App" className="flex-1">
                    {appOptions.map((a) => (
                      <option key={a.slug} value={a.slug}>
                        {a.name}
                      </option>
                    ))}
                  </NativeSelect>
                  <NativeSelect name="role" aria-label="Role">
                    <option value="member">member</option>
                    <option value="admin">admin</option>
                  </NativeSelect>
                  <Button variant="outline">
                    <Plus />
                    Add grant
                  </Button>
                </form>
              ) : (
                <p className="text-muted-foreground text-sm">No apps yet.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Admin</CardTitle>
              <CardDescription>Admins can open every app (as an admin) and use this page.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {self ? (
                <p className="text-muted-foreground text-sm">This is you, so you can’t change it here.</p>
              ) : (
                <>
                  {person.isAdmin && autoAdmin ? <AutoAdminNote /> : null}
                  <form method="post" action={`${base}/admin`}>
                    <Hidden name="admin" value={person.isAdmin ? 'off' : 'on'} />
                    <Button variant="outline">
                      {person.isAdmin ? <ShieldOff /> : <ShieldCheck />}
                      {person.isAdmin ? 'Remove admin' : 'Make admin'}
                    </Button>
                  </form>
                </>
              )}
            </CardContent>
          </Card>

          {self ? null : (
            <Card className="border-destructive/40">
              <CardHeader>
                <CardTitle className="text-destructive">Delete account</CardTitle>
                <CardDescription>
                  Removes their account, groups and grants, and signs them out of webecke.dev. Apps they already have open can take up to 30 minutes
                  to notice. They can sign in again later, with no groups.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form method="post" action={`${base}/delete`} className="flex flex-col gap-4">
                  {autoAdmin ? <AutoAdminNote /> : null}
                  <Label className="font-normal">
                    <Checkbox name="confirm" value="yes" required />
                    Delete {person.email}
                  </Label>
                  <Button variant="destructive" className="w-fit">
                    <Trash2 />
                    Delete account
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </Shell>
  );
}
