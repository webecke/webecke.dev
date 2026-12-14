/**
 * A table game's table, as a page sees it, online or on this phone, behind one interface:
 * the table as the person looking sees it, and a way to send it a message.
 *
 * - `useOnlineTable`: the table's Durable Object over a WebSocket (useLiveSocket).
 * - `useLocalTable`: the same rules (shared/table/room.ts) running in the page, for games
 *   against the computer or with friends passing one phone. Each person at a local table
 *   is a made-up `local:<n>` person, and the page says which seat it's showing.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyMessage, botName, createRoom, nextAlarm, timeout, view } from '../../shared/table/room';
import { useLiveSocket } from '../useLiveSocket';
export function useOnlineTable(game, code, signedInAs) {
    const sock = useLiveSocket(`/api/${game}/tables/${code}/socket`, signedInAs);
    return { table: sock.game, send: sock.send, error: sock.error, connected: sock.connected, gone: sock.gone, local: false };
}
const localPerson = (i, name) => ({ id: `local:${i}`, name, picture: null });
/** A fresh local table, its game already dealt. */
export function startLocal(game, seats, options) {
    const ctx = { now: Date.now(), rand: Math.random };
    const people = seats.flatMap((s, i) => ('person' in s ? [localPerson(i, s.person)] : []));
    const host = people[0] ?? localPerson(0, 'You');
    const room = createRoom({ code: 'HERE', game, host, ctx, options });
    const all = seats.map((s, i) => ('person' in s ? { kind: 'person', person: localPerson(i, s.person) } : { kind: 'bot', name: '', level: s.bot }));
    // Bots get names the way an online table names them.
    const named = all.reduce((acc, s) => [...acc, s.kind === 'bot' ? { ...s, name: botName(acc, s.level) } : s], []);
    const d = applyMessage({ ...room, seats: named }, host, { t: 'start' }, ctx);
    if ('error' in d)
        throw new Error(d.error);
    return d.data;
}
/**
 * A table run in the page. `make` deals a fresh one (on first use and on restart). The
 * game's clock, if it has one, runs here too.
 */
export function useLocalTable(make) {
    const [data, setData] = useState(make);
    const makeRef = useRef(make);
    makeRef.current = make;
    // The game's own clock.
    useEffect(() => {
        const at = nextAlarm(data);
        if (at === null)
            return;
        const t = setTimeout(() => {
            setData((d) => {
                const c = timeout(d, { now: Date.now(), rand: Math.random });
                return c && 'data' in c ? c.data : d;
            });
        }, Math.max(0, at - Date.now()));
        return () => clearTimeout(t);
    }, [data]);
    const people = useMemo(() => data.seats.flatMap((s, i) => (s.kind === 'person' ? [i] : [])), [data.seats]);
    const viewAs = useCallback((seat) => {
        const s = data.seats[seat];
        const id = s?.kind === 'person' ? s.person.id : null;
        return view(data, id, new Set(people.map((i) => data.seats[i].person.id)), 0, Date.now());
    }, [data, people]);
    const sendAs = useCallback((seat, m) => {
        const s = data.seats[seat];
        if (s?.kind !== 'person')
            return 'Nobody sits there.';
        const c = applyMessage(data, s.person, m, { now: Date.now(), rand: Math.random });
        if ('error' in c)
            return c.error;
        setData(c.data);
        return null;
    }, [data]);
    const restart = useCallback(() => setData(makeRef.current()), []);
    return { data, viewAs, sendAs, people, restart };
}
