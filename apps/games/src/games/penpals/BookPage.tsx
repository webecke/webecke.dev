/**
 * A Pen Pals book: whatever there is to do now. Pick a word, draw it, watch them draw, or
 * guess; and before the next turn, how the last drawing went. When both people have it
 * open, each sees the other's strokes and guesses as they happen (useBook.ts).
 */
import { usePeople, useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Avatar, Button, Dialog, Input, cn } from '@webecke/ui';
import { BookOpen, Check, Copy, Flame, Lightbulb, LoaderCircle, RotateCcw, Send, Share2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { GUESSES, GUESS_MAX, NOTE_MAX, tells, tidyGuess, tidyNote, type BookView, type Page, type TurnView } from '../../../shared/penpals/game';
import { LEVEL_NAMES, LEVELS } from '../../../shared/penpals/levels';
import { isDrawn, type Sketch } from '../../../shared/sketch';
import { api } from '../../api';
import { copyText } from '../../components/CopyCode';
import { TurnPings, useAskForTurns } from '../../components/TurnPings';
import { trackPlay } from '../../plays';
import { Link, navigate } from '../../router';
import { SketchPad } from '../../sketch/SketchPad';
import { SketchView } from '../../sketch/SketchView';
import { LetterArt, LevelStamp } from './art';
import { Loading, NoBook } from './PenPalsPages';
import { Frame, Panel, SignIn, nameOf, replayMs } from './parts';
import { loadDraft, markSeen, saveDraft, seenUpTo } from './storage';
import { useBook } from './useBook';

type Act = (what: string, body?: Record<string, unknown>) => Promise<{ right?: boolean; close?: boolean } | null>;

export function BookPage({ id }: { id: string }) {
  const { user, loading } = useUser();
  const { book, take, load, error, gone, here, live, drew } = useBook(id, user?.id);
  const other = book ? ('invite' in book ? book.from : book.other) : null;
  const { people, loading: finding } = usePeople(other ? [other] : []);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [seen, setSeen] = useState(0);
  useEffect(() => {
    if (user) setSeen(seenUpTo(user.id, id));
  }, [user, id]);
  const n = book && !('invite' in book) ? book.turn.n : 0;
  const act = useCallback<Act>(
    async (what, body = {}) => {
      setBusy(true);
      setProblem(null);
      try {
        const r = await api<{ right?: boolean; close?: boolean; book: BookView }>(`/api/penpals/books/${id}/${what}`, { method: 'POST', body: JSON.stringify({ n, ...body }) });
        take(r.book);
        return r;
      } catch (e) {
        setProblem((e as { status?: number }).status === 0 ? 'No connection just now. Nothing is lost: try again in a moment.' : (e as Error).message);
        void load(); // A page that was behind catches up.
        return null;
      } finally {
        setBusy(false);
      }
    },
    [id, n, take, load],
  );

  if (gone) return <NoBook />;
  const name = nameOf(people, other);
  const frame = (title: ReactNode, children: ReactNode, aside?: ReactNode) => (
    <Frame title={title} back="/penpals" backLabel="Your books" aside={aside}>
      {children}
    </Frame>
  );
  if (!user) return frame('Pen Pals', loading ? <Loading>Opening the book…</Loading> : <SignIn>Someone wants to share a sketchbook with you. Sign in to open it.</SignIn>);
  if (!book)
    return frame(
      'Pen Pals',
      error ? (
        <Panel className="items-start">
          <p>{error}</p>
          <Button onClick={() => void load()}>
            <RotateCcw /> Try again
          </Button>
        </Panel>
      ) : (
        <Loading>Opening the book…</Loading>
      ),
    );
  if ('invite' in book) return frame('Pen Pals', <Join id={id} name={finding ? '…' : other && people[other] ? name : 'Someone'} picture={(other && people[other]?.picture) || null} onJoined={load} />);

  const { turn, last } = book;
  const result = last && last.n > seen ? last : null;
  const title = (
    <span className="flex items-center gap-2">
      {book.other && <Avatar name={name} src={people[book.other]?.picture ?? null} className="size-8 shrink-0" />}
      <span className="truncate">{book.other ? `You & ${name}` : 'Your new book'}</span>
      {here && <span className="shrink-0 rounded-full bg-green-700 px-2 font-sans py-0.5 text-xs font-semibold text-white">Here now</span>}
    </span>
  );
  return frame(
    title,
    <>
      <Score book={book} id={id} />
      {!book.other && turn.phase === 'guess' && <Share id={id} sent />}
      {problem && (
        <Alert variant="destructive">
          <AlertDescription>{problem}</AlertDescription>
        </Alert>
      )}
      {result ? (
        <Result
          last={result}
          book={book}
          name={name}
          mine={result.artist === user.id}
          onNext={() => {
            markSeen(user.id, id, result.n);
            setSeen(result.n);
          }}
        />
      ) : turn.yours ? (
        turn.phase === 'guess' ? (
          <Sent key={turn.n} turn={turn} name={name} joined={!!book.other} here={here} act={act} busy={busy} />
        ) : (
          <Draw key={turn.n} id={id} userId={user.id} turn={turn} act={act} busy={busy} drew={drew} />
        )
      ) : (
        <Guess key={turn.n} id={id} turn={turn} live={live.n === turn.n ? live.sketch : NOTHING} name={name} here={here} act={act} busy={busy} />
      )}
      {/* Below the drawing until there's something to guess, so the paper isn't pushed off a phone. */}
      {!book.other && turn.phase !== 'guess' && <Share id={id} sent={false} />}
    </>,
  );
}

const NOTHING: Sketch = [];

function Score({ book, id }: { book: BookView; id: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
      <span className="flex items-center gap-1.5">
        <Flame className="text-primary size-5" aria-hidden />
        <strong className="text-lg tabular-nums">{book.streak}</strong> in a row
        {book.best > book.streak && <span className="text-muted-foreground">(best {book.best})</span>}
      </span>
      <span>
        <strong className="text-lg tabular-nums">{book.points}</strong> {book.points === 1 ? 'point' : 'points'}
      </span>
      <Link href={`/penpals/${id}/sketchbook`} className="text-primary focus-visible:ring-ring -mx-2 ml-auto flex min-h-11 items-center gap-1.5 rounded-lg px-2 font-semibold focus-visible:ring-2 focus-visible:outline-none">
        <BookOpen className="size-5" /> Sketchbook
      </Link>
    </div>
  );
}

/** The link, until someone joins. */
function Share({ id, sent }: { id: string; sent: boolean }) {
  const [copied, setCopied] = useState(false);
  const url = `${location.origin}/penpals/${id}`;
  const canShare = typeof navigator.share === 'function';
  async function copy() {
    if (await copyText(url)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }
  return (
    <Panel title={sent ? 'Now send them the link' : 'Send this link to your pen pal'} className="penpals-kraft">
      <p className="text-sm">{sent ? 'Your drawing is waiting in the book. The first person to open the link and join gets to guess it.' : 'The first person to join shares this book with you. You can draw while you wait.'}</p>
      <div className="flex flex-wrap gap-2">
        {canShare && (
          <Button onClick={() => void navigator.share({ title: 'Pen Pals', text: 'I made us a sketchbook. Come guess my drawing!', url }).catch(() => {})}>
            <Share2 /> Send the link
          </Button>
        )}
        <Button variant={canShare ? 'outline' : 'default'} onClick={() => void copy()}>
          {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy the link'}
        </Button>
      </div>
      {sent && <TurnPings />}
    </Panel>
  );
}

function Join({ id, name, picture, onJoined }: { id: string; name: string; picture: string | null; onJoined: () => Promise<void> }) {
  const ask = useAskForTurns();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function join() {
    ask();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ id: string }>(`/api/penpals/books/${id}/join`, { method: 'POST', body: '{}' });
      if (r.id !== id) return navigate(`/penpals/${r.id}`, true); // You two have a book already.
      await onJoined();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }
  return (
    <Panel className="penpals-mail mx-auto w-full max-w-md items-center text-center">
      <LetterArt className="w-36" />
      <p className="font-heading flex items-center gap-2 text-2xl font-bold">
        <Avatar name={name} src={picture} className="size-9" /> {name} sent you a sketchbook
      </p>
      <p>Take turns: one of you draws, the other guesses. Every drawing is kept, for just you two.</p>
      <Button size="lg" onClick={() => void join()} disabled={busy}>
        {busy && <LoaderCircle className="animate-spin" />} Open it
      </Button>
      {error && <p role="alert">{error}</p>}
    </Panel>
  );
}

/** The drawing on the left, what goes with it on the right; one above the other on a phone. */
function Spread({ paper, children }: { paper: ReactNode; children: ReactNode }) {
  return (
    <div className="grid items-start gap-4 md:grid-cols-[minmax(0,32rem)_minmax(0,1fr)] md:gap-6">
      <div className="mx-auto w-full max-w-[32rem]">{paper}</div>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </div>
  );
}

// ---------- Drawing ----------

function Draw({ id, userId, turn, act, busy, drew }: { id: string; userId: string; turn: TurnView; act: Act; busy: boolean; drew: (n: number, s: Sketch) => void }) {
  const ask = useAskForTurns();
  const [sketch, setSketch] = useState<Sketch>(() => loadDraft(userId, id, turn.n));
  const [note, setNote] = useState('');
  const [choosing, setChoosing] = useState(turn.pick === null);
  // A draft from before this page opened goes to their page too.
  useEffect(() => drew(turn.n, sketch), []);
  const change = (s: Sketch) => {
    setSketch(s);
    saveDraft(userId, id, turn.n, s);
    drew(turn.n, s);
  };
  async function pick(i: number) {
    ask();
    if (!(await act('pick', { i }))) return;
    trackPlay('penpals', `${id}:${turn.n}`);
    setChoosing(false);
  }
  async function send() {
    if (await act('send', { sketch, note })) saveDraft(userId, id, turn.n, null);
  }
  if (choosing || turn.pick === null)
    return (
      <Panel title="Pick something to draw" className="mx-auto w-full max-w-xl">
        <ul className="flex flex-col gap-3">
          {(turn.words ?? []).map((w, i) => (
            <li key={w}>
              <button
                type="button"
                disabled={busy}
                onClick={() => void pick(i)}
                aria-pressed={turn.pick === i}
                className={cn('penpals-word focus-visible:ring-ring flex w-full items-center gap-4 rounded-xl border p-3 text-left focus-visible:ring-2 focus-visible:outline-none', turn.pick === i && 'border-primary border-2')}
              >
                <span className="min-w-0 flex-1">
                  <span className="text-muted-foreground block text-sm">{LEVEL_NAMES[LEVELS[i]!]}</span>
                  <span className="font-heading block text-2xl font-bold break-words">{w}</span>
                </span>
                <LevelStamp level={LEVELS[i]!} className="w-10 shrink-0 rotate-3" />
              </button>
            </li>
          ))}
        </ul>
        <p className="text-muted-foreground text-sm">Harder words are worth more when they’re guessed.</p>
      </Panel>
    );
  return (
    <Spread
      paper={
        <>
          <p className="mb-2 text-center">
            <span className="text-muted-foreground">Draw </span>
            <strong className="font-heading text-2xl">{turn.words![turn.pick]}</strong>
          </p>
          <SketchPad value={sketch} onChange={change} disabled={busy} />
        </>
      }
    >
      <ClueField word={turn.words![turn.pick]!} value={note} onChange={setNote} disabled={busy} />
      <div className="flex flex-wrap items-center gap-3">
        <Button size="lg" className="flex-1 md:flex-none" onClick={() => void send()} disabled={busy || !isDrawn(sketch) || tells(turn.words![turn.pick]!, note)}>
          {busy ? <LoaderCircle className="animate-spin" /> : <Send />} Send it
        </Button>
        <Button variant="outline" size="lg" onClick={() => setChoosing(true)} disabled={busy}>
          Change word
        </Button>
      </div>
      <p className="text-muted-foreground text-sm">Take as long as you like. Your drawing is kept on this device until you send it. No letters or numbers: that’s cheating!</p>
    </Spread>
  );
}

/** Where the artist writes a clue. It says so when the clue has the word in it, which the server refuses. */
function ClueField({ word, value, onChange, disabled }: { word: string; value: string; onChange: (v: string) => void; disabled: boolean }) {
  const given = tells(word, value);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="penpals-note" className="font-semibold">
        A clue, if you like
      </label>
      <Input
        id="penpals-note"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={NOTE_MAX}
        autoComplete="off"
        placeholder="In your own words"
        disabled={disabled}
        aria-invalid={given}
        aria-describedby="penpals-note-problem"
      />
      <p id="penpals-note-problem" role="status" className={cn('text-destructive text-sm', !given && 'sr-only')}>
        {given && 'That has the word in it. Try another way to say it.'}
      </p>
    </div>
  );
}

/** The clue on a drawing being guessed: written, or changed, by whoever drew it. */
function MyClue({ turn, act, busy }: { turn: TurnView; act: Act; busy: boolean }) {
  const word = turn.words![turn.pick!]!;
  const [text, setText] = useState(turn.note ?? '');
  const saved = tidyNote(text) === (turn.note ?? '');
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!saved && !busy && !tells(word, text)) void act('note', { text });
      }}
    >
      <ClueField word={word} value={text} onChange={setText} disabled={busy} />
      <Button type="submit" variant="outline" className="self-start" disabled={busy || saved || tells(word, text)}>
        {saved && turn.note ? (
          <>
            <Check /> They can see it
          </>
        ) : turn.note ? (
          'Change the clue'
        ) : (
          'Give the clue'
        )}
      </Button>
    </form>
  );
}

function Sent({ turn, name, joined, here, act, busy }: { turn: TurnView; name: string; joined: boolean; here: boolean; act: Act; busy: boolean }) {
  return (
    <Spread paper={<SketchView sketch={turn.sketch ?? NOTHING} label={`Your drawing of ${turn.words![turn.pick!]}`} className="shadow-card border" />}>
      <Panel title={!joined ? 'Your drawing' : here ? `${name} is guessing` : `Sent to ${name}`}>
        <p>
          You drew <strong>{turn.words![turn.pick!]}</strong>. {here ? 'Their guesses show here as they come. Don’t say it out loud!' : 'You’ll see how they did when you’re back.'}
        </p>
        {joined && <Guesses guesses={turn.guesses} empty="No guesses yet." />}
        {turn.guesses.length > 0 && <p className="text-muted-foreground text-sm">{leftText(turn.left)}</p>}
        <MyClue turn={turn} act={act} busy={busy} />
      </Panel>
      {joined && <TurnPings />}
    </Spread>
  );
}

// ---------- Guessing ----------

const leftText = (n: number) => (n === 1 ? 'Last guess!' : `${n} guesses left`);

function Guesses({ guesses, empty }: { guesses: string[]; empty?: string }) {
  if (!guesses.length) return empty ? <p className="text-muted-foreground text-sm">{empty}</p> : null;
  return (
    <ul className="flex max-h-40 flex-wrap gap-2 overflow-y-auto" aria-label="Guesses so far" aria-live="polite">
      {[...guesses].reverse().map((g, i) => (
        <li key={guesses.length - i} className="bg-muted max-w-full rounded-full px-3 py-1 text-sm break-words">
          {g}
        </li>
      ))}
    </ul>
  );
}

function Guess({ id, turn, live, name, here, act, busy }: { id: string; turn: TurnView; live: Sketch; name: string; here: boolean; act: Act; busy: boolean }) {
  const ask = useAskForTurns();
  const [text, setText] = useState('');
  const [said, setSaid] = useState<string | null>(null);
  const [giving, setGiving] = useState(false);
  const [replay, setReplay] = useState(0);
  const sent = turn.phase === 'guess';
  useEffect(() => {
    if (sent) trackPlay('penpals', `${id}:${turn.n}`);
  }, [sent, id, turn.n]);
  const sketch = sent ? (turn.sketch ?? NOTHING) : live;

  async function guess(e: FormEvent) {
    e.preventDefault();
    const g = tidyGuess(text);
    if (!g || busy) return;
    ask();
    const r = await act('guess', { text: g });
    if (!r || r.right) return;
    setText('');
    setSaid(r.close ? `So close! Not quite “${g}”.` : `Not “${g}”. ${leftText(turn.left - 1)}${turn.left > 2 ? '.' : ''}`);
  }

  if (!sent && !sketch.length)
    return (
      <Panel className="mx-auto w-full max-w-md items-center text-center">
        <LetterArt className="penpals-bob w-28" />
        <p className="font-heading text-xl font-bold">{turn.phase === 'pick' ? `${name} is picking a word` : `${name} is drawing`}</p>
        <p className="text-muted-foreground">{here ? 'They’re here now. Their lines show up as they draw.' : 'You can close this. If notifications are on, you’ll hear when it’s your turn.'}</p>
        <TurnPings />
      </Panel>
    );
  return (
    <Spread
      paper={
        <div className="relative">
          <SketchView key={replay} sketch={sketch} playMs={sent ? replayMs(sketch) : 500} label={`${name}’s drawing`} className="shadow-card border" />
          {sent && turn.level && <LevelStamp level={turn.level} className="pointer-events-none absolute top-3 right-3 w-9 rotate-6 opacity-90" />}
        </div>
      }
    >
      {!sent ? (
        <Panel title={`${name} is drawing…`}>
          <p>You can guess once they send it.</p>
        </Panel>
      ) : (
        <>
          {turn.note && (
            <div className="penpals-kraft rounded-xl border p-3" aria-live="polite">
              <p className="text-muted-foreground text-sm">{name}’s clue</p>
              <p className="font-heading text-xl font-bold break-words">{turn.note}</p>
            </div>
          )}
          {turn.clue && <Clue clue={turn.clue} />}
          <form onSubmit={(e) => void guess(e)} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <label htmlFor="penpals-guess" className="font-heading text-lg font-bold">
                What did {name} draw?
              </label>
              <span className="text-muted-foreground text-sm font-semibold">{leftText(turn.left)}</span>
            </div>
            <div className="flex gap-2">
              <Input
                id="penpals-guess"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={GUESS_MAX}
                autoComplete="off"
                autoCapitalize="none"
                enterKeyHint="send"
                placeholder="Your guess"
                className="h-12"
              />
              <Button type="submit" className="h-12" disabled={busy || !tidyGuess(text)}>
                Guess
              </Button>
            </div>
            <p role="status" className="text-primary min-h-6 font-semibold">
              {said}
            </p>
          </form>
          <Guesses guesses={turn.guesses} />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void act('hint')} disabled={busy || !turn.moreHints}>
              <Lightbulb /> {!turn.clue ? 'How many letters?' : turn.moreHints ? 'Show a letter' : 'No more hints'}
            </Button>
            <Button variant="outline" onClick={() => setReplay((r) => r + 1)}>
              <RotateCcw /> Replay
            </Button>
            <Button variant="ghost" onClick={() => setGiving(true)} disabled={busy}>
              Give up
            </Button>
          </div>
          <Dialog
            open={giving}
            onClose={() => setGiving(false)}
            title="Give up on this one?"
            description="You’ll both see the word, and your streak starts over. The drawing stays in your sketchbook."
            footer={
              <>
                <Button variant="outline" onClick={() => setGiving(false)}>
                  Keep guessing
                </Button>
                <Button
                  onClick={() => {
                    setGiving(false);
                    void act('giveup');
                  }}
                >
                  Show me the word
                </Button>
              </>
            }
          />
        </>
      )}
    </Spread>
  );
}

/** The hint: a box for each letter, with the ones shown so far. */
function Clue({ clue }: { clue: string }) {
  const known = [...clue].filter((c) => /[a-z]/i.test(c));
  const count = [...clue].filter((c) => /[_a-z]/i.test(c)).length;
  return (
    <p className="flex flex-wrap gap-x-5 gap-y-2" role="img" aria-label={`${count} letters${known.length ? `, with ${known.join(', ')} shown` : ''}`}>
      {clue.split(' ').map((w, i) => (
        <span key={i} className="flex gap-1">
          {[...w].map((c, j) => (
            <span key={j} className="border-foreground/50 font-heading flex h-8 w-5 items-end justify-center border-b-2 text-xl font-bold sm:w-6">
              {c === '_' ? '' : c}
            </span>
          ))}
        </span>
      ))}
    </p>
  );
}

// ---------- How it went ----------

function Result({ last, book, name, mine, onNext }: { last: Page; book: BookView; name: string; mine: boolean; onNext: () => void }) {
  const who = mine ? name : 'You';
  const next = book.turn.yours ? 'Your turn to draw' : book.turn.phase === 'guess' ? `Guess ${name}’s drawing` : 'Carry on';
  return (
    <Spread
      paper={
        <div className="relative">
          <SketchView sketch={last.sketch} label={`${mine ? 'Your' : `${name}’s`} drawing of ${last.word}`} className="shadow-card border" />
          <span className={cn('penpals-postmark pointer-events-none absolute right-3 bottom-4', !last.solved && 'penpals-postmark-gray')}>{last.solved ? 'Got it!' : 'Next time'}</span>
        </div>
      }
    >
      <Panel>
        <p className="text-muted-foreground" role="status">
          {last.solved ? `${who} got it${last.guesses === 1 ? ' on the first guess' : ` in ${last.guesses} guesses`}!` : last.guesses >= GUESSES ? `${who} ran out of guesses. It was` : `${who} gave up on this one. It was`}
        </p>
        <p className="font-heading text-4xl font-bold break-words">{last.word}</p>
        <p>
          {last.solved ? (
            <>
              <strong>+{last.level}</strong> {last.level === 1 ? 'point' : 'points'}, and {book.streak} in a row.
            </>
          ) : (
            'The streak starts over. The drawing is still in your sketchbook.'
          )}
        </p>
        <Button size="lg" className="self-start" onClick={onNext} autoFocus>
          {next}
        </Button>
      </Panel>
    </Spread>
  );
}
