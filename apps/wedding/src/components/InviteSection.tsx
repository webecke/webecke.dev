import { useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { STATES } from '../../shared/states';
import {
  LIMITS, validateInvite,
  type Attending, type Field, type Messages,
} from '../../shared/validate';
import { useHumanCheck } from '@webecke/sdk/react';
import { Picture, Sprig } from './Art';

interface Values {
  householdName: string;
  email: string;
  street1: string;
  street2: string;
  city: string;
  state: string;
  postalCode: string;
}
const EMPTY: Values = { householdName: '', email: '', street1: '', street2: '', city: '', state: '', postalCode: '' };

type Art = 'barn' | 'stake' | 'unsure';
/** Each reception choice, the picture on its button, and the stamp(s) it puts on the envelope. */
const RECEPTION_OPTIONS: Array<[Attending, string, Art[]]> = [
  ['utah', 'Utah', ['barn']],
  ['missouri', 'Missouri', ['stake']],
  ['both', 'Both', ['barn', 'stake']],
  ['unsure', 'Not sure', ['unsure']],
];

type Status = 'editing' | 'sending' | 'sent';

export function InviteSection() {
  const [values, setValues] = useState<Values>(EMPTY);
  const [attending, setAttending] = useState<Attending | null>(null);
  const [errors, setErrors] = useState<Messages>({});
  const [zipWarning, setZipWarning] = useState<string | null>(null);
  const [zipConfirmed, setZipConfirmed] = useState(false);
  const [triedSubmit, setTriedSubmit] = useState(false);
  const [status, setStatus] = useState<Status>('editing');
  const [formError, setFormError] = useState<string | null>(null);
  const honeypot = useRef<HTMLInputElement>(null);
  const firstField = useRef<HTMLInputElement>(null);
  const human = useHumanCheck();
  const uid = useId();

  const payload = () => ({ ...values, attending });

  const recheck = (next: Values) => {
    if (!triedSubmit) return;
    const r = validateInvite({ ...next, attending });
    setErrors(r.ok ? {} : r.errors);
  };

  const set = (field: keyof Values) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const next = { ...values, [field]: e.target.value };
    setValues(next);
    if (field === 'postalCode' || field === 'state') { setZipWarning(null); setZipConfirmed(false); }
    recheck(next);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTriedSubmit(true);
    setFormError(null);
    const result = validateInvite(payload());
    if (!result.ok) {
      setErrors(result.errors);
      const first = Object.keys(result.errors)[0];
      document.getElementById(`${uid}-${first}`)?.focus();
      return;
    }
    setErrors({});
    const warning = result.warnings.postalCode ?? null;
    if (warning && !zipConfirmed) {
      setZipWarning(warning);
      setZipConfirmed(true); // a second press means "yes, it's right"
      document.getElementById(`${uid}-postalCode`)?.focus();
      return;
    }

    setStatus('sending');
    // The platform's "are you a person?" check; the gate verifies it before the API.
    const check = await human.headers();
    try {
      const res = await fetch('/api/invite', {
        method: 'POST',
        headers: { ...check, 'content-type': 'application/json' },
        body: JSON.stringify({ ...payload(), website: honeypot.current?.value ?? '' }),
      });
      // The API says what's wrong in `error`; the gate (human check) in `message`.
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string; fields?: Messages };
      if (!res.ok) {
        if (data.fields) setErrors(data.fields);
        setFormError(data.message ?? data.error ?? 'Something went wrong sending the form. Please try again.');
        setStatus('editing');
        return;
      }
      setStatus('sent');
    } catch {
      setFormError('We couldn’t reach the server. Check your connection and try again.');
      setStatus('editing');
    }
  }

  function startOver() {
    setValues(EMPTY);
    setAttending(null);
    setErrors({});
    setZipWarning(null);
    setZipConfirmed(false);
    setTriedSubmit(false);
    setFormError(null);
    setStatus('editing');
    requestAnimationFrame(() => firstField.current?.focus());
  }

  // The envelope wears a rose stamp until they pick a reception (and for "not sure").
  const picked = RECEPTION_OPTIONS.find(([v]) => v === attending)?.[2] ?? [];
  const stamps = picked.filter((a): a is 'barn' | 'stake' => a !== 'unsure');
  const envStamps: Array<'barn' | 'stake' | 'rose'> = stamps.length ? stamps : ['rose'];
  const cityLine = [values.city, [values.state, values.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', ');

  const message = (name: Field, hint?: string | null) =>
    errors[name] ? <p className="fld-error" id={`${uid}-${name}-msg`}>{errors[name]}</p>
      : hint ? <p className="fld-warn" id={`${uid}-${name}-msg`}>{hint}</p>
      : null;
  /** `inline: false` leaves the message out, for fields in the city/state/ZIP row. */
  const field = (name: Field, label: ReactNode, input: ReactNode, hint?: string | null, inline = true) => (
    <div className={`fld fld-${name}`}>
      <label htmlFor={`${uid}-${name}`}>{label}</label>
      {input}
      {inline && message(name, hint)}
    </div>
  );
  const aria = (name: Field, hint?: string | null) => ({
    id: `${uid}-${name}`,
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] || hint ? `${uid}-${name}-msg` : undefined,
  });

  return (
    <section className="invite" aria-labelledby="invite-title">
      <div className="invite-title">
        <h2 id="invite-title" className="script">Want an invitation?</h2>
      </div>

      <div className="invite-grid">
        <div className="envelope" aria-hidden="true">
          <div className="env-return caps"><span className="script">Sierra &amp; Dallin</span>Lehi, Utah</div>
          <div className="env-stamps" key={envStamps.join('-')}>
            {envStamps.map((art) => (
              <div className="env-stamp" key={art}><div><Picture art={art} /></div></div>
            ))}
          </div>
          <div className="env-to">
            <div className="script env-name">{values.householdName || 'Your name here'}</div>
            <div className="caps">{values.street1 || 'Street address'}</div>
            {values.street2 && <div className="caps">{values.street2}</div>}
            <div className="caps">{cityLine || 'City, State ZIP'}</div>
            {values.email.trim() && <div className="env-email">&amp; by email · {values.email.trim()}</div>}
          </div>
          <Sprig className="env-sprig" />
          {status === 'sent' && <div className="env-postmark">Received<br />with love<br />· S &amp; D ·</div>}
        </div>

        {status === 'sent' ? (
          <div className="sent" role="status">
            <p className="script sent-title">Thank you!</p>
            <button type="button" className="btn ghost" onClick={startOver}>Address another envelope</button>
          </div>
        ) : (
          <form className="invite-form" onSubmit={submit} noValidate>
            {field('householdName', 'Name(s) on the envelope',
              <input ref={firstField} {...aria('householdName')} autoComplete="name" maxLength={LIMITS.householdName}
                placeholder="The Jensen Family" value={values.householdName} onChange={set('householdName')} />)}

            {field('street1', 'Street address',
              <input {...aria('street1')} autoComplete="address-line1" maxLength={LIMITS.street}
                value={values.street1} onChange={set('street1')} />)}
            {field('street2', 'Apt, suite, unit (optional)',
              <input {...aria('street2')} autoComplete="address-line2" maxLength={LIMITS.street}
                value={values.street2} onChange={set('street2')} />)}
            <div className="row3">
              {field('city', 'City',
                <input {...aria('city')} autoComplete="address-level2" maxLength={LIMITS.city}
                  value={values.city} onChange={set('city')} />, null, false)}
              {field('state', 'State',
                <select {...aria('state')} autoComplete="address-level1" value={values.state} onChange={set('state')}>
                  <option value="">—</option>
                  {STATES.map(([code, name]) => <option key={code} value={code}>{code} · {name}</option>)}
                </select>, null, false)}
              {field('postalCode', 'ZIP',
                <input {...aria('postalCode', zipWarning)} autoComplete="postal-code" inputMode="numeric" maxLength={10}
                  value={values.postalCode} onChange={set('postalCode')} />, zipWarning, false)}
            </div>
            {/* The row's messages go underneath it at full width, so the three boxes stay lined up. */}
            {(errors.city || errors.state || errors.postalCode || zipWarning) && (
              <div className="row-msgs">
                {message('city')}
                {message('state')}
                {message('postalCode', zipWarning)}
              </div>
            )}

            {field('email', <>Email <span className="opt">only if you’d like an invite by email too</span></>,
              <input {...aria('email')} type="email" autoComplete="email" inputMode="email" maxLength={LIMITS.email}
                value={values.email} onChange={set('email')} />)}

            <fieldset className="chips">
              <legend>Which reception you’ll likely make it to</legend>
              <div className="chip-row">
                {RECEPTION_OPTIONS.map(([value, label, arts]) => (
                  <button key={value} type="button" aria-pressed={attending === value}
                    onClick={() => setAttending(attending === value ? null : value)}>
                    <span className="chip-art">
                      {arts.map((a) => (a === 'unsure' ? <span key={a} className="chip-q" aria-hidden="true">?</span> : <Picture key={a} art={a} />))}
                    </span>
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="hp" aria-hidden="true">
              <label htmlFor={`${uid}-website`}>Leave this empty</label>
              <input ref={honeypot} id={`${uid}-website`} name="website" tabIndex={-1} autoComplete="off" />
            </div>

            <div ref={human.ref} className="turnstile" />

            {formError && <p className="form-error" role="alert">{formError}</p>}

            <button className="btn" type="submit" disabled={status === 'sending'}>
              {status === 'sending' ? 'Sending…' : zipWarning ? 'The ZIP is right, send it' : 'Send it our way'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
