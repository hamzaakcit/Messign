import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Check, Eye, EyeOff } from 'lucide-react';
import { PASSWORD_RULES } from '@/lib/passwordRules';
import { useUnlisted } from '@/lib/useUnlisted';
import { useAuthStore } from '@/stores/authStore';
import { joinShop, lookAtInvitation, type Invitation } from './joinApi';
import { BrandMark } from './shell/BrandMark';
import { useOwnFrame } from './shell/look';
import { LwButton } from './shell/parts';
import './shell/frame.css';
import './shell/people.css';
import './shell/settings.css';
import './join.css';

/**
 * The page behind an invitation (LW-10, ADR-069): /join#<secret>. Somebody who may never have heard of Messign sees who invites
 * them and to what, chooses a name and a password, and is in. Opening it changes nothing. A link that was used, taken back or is
 * too old looks the same as a made-up one.
 */
type View =
  | { kind: 'loading' } | { kind: 'gone' } | { kind: 'failed'; many: boolean }
  /** This browser is signed in, and one browser holds one person. */
  | { kind: 'somebody-else'; info: Invitation }
  | { kind: 'ready'; info: Invitation }
  /** The account is there, but signing in with it did not work just now. */
  | { kind: 'in'; info: Invitation };

/** The new look: whoever invites has it too. While both looks exist, this keeps it in the browser (ADR-062). */
const FIRST_PAGE = '/marketing?look=new';
const shopOf = (i: Invitation): string => i.shop ?? 'the shop';

export function JoinPage(): JSX.Element {
  useUnlisted();
  useOwnFrame(true);
  const navigate = useNavigate();
  const token = useLocation().hash.slice(1);
  const [view, setView] = useState<View>({ kind: 'loading' });
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  useEffect(() => {
    const before = document.title;
    document.title = 'Your invitation: Messign';
    return () => { document.title = before; };
  }, []);

  /** Only the answer to the newest link counts. */
  const asked = useRef('');
  const load = useCallback(async () => {
    asked.current = token;
    setView({ kind: 'loading' });
    if (!token) { setView({ kind: 'gone' }); return; }
    const answer = await lookAtInvitation(token);
    if (asked.current !== token) return;
    if (answer.ok) setView({ kind: useAuthStore.getState().isAuthenticated ? 'somebody-else' : 'ready', info: answer.value });
    else setView(answer.why === 'gone' ? { kind: 'gone' } : { kind: 'failed', many: answer.why === 'many' });
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  switch (view.kind) {
    case 'loading': return <Page title="" text=""><p className="sr-only" role="status">Looking at your invitation</p></Page>;
    case 'gone': return (
      <Page title="This link does not work any more" text="It was used already, it ran out, or somebody took it back.">
        <p className="lw-join-text">Ask the person who invited you for a new one.</p>
        <p className="lw-join-text">Have you joined already? Then sign in with your address and your password.</p>
        <div className="lw-side-do"><LwButton onClick={() => navigate('/login')} testId="join-sign-in">Sign in</LwButton></div>
      </Page>
    );
    case 'failed': return (
      <Page title="I could not look just now" text="Your invitation is not affected by this.">
        <p className="lw-join-text" role="alert">{view.many ? 'There were many tries in a short time. Wait a minute, and try again.' : 'Check your connection, and try again.'}</p>
        <div className="lw-side-do"><LwButton kind="main" onClick={() => void load()} testId="join-again">Try again</LwButton></div>
      </Page>
    );
    case 'somebody-else': return (
      <Page title={`Join ${shopOf(view.info)}`} text={`This invitation is for ${view.info.email}.`}>
        <h2>You are signed in as somebody else</h2>
        <p className="lw-join-text">This browser is signed in as {user?.email ?? 'another person'}. To join, sign out there first. Nothing is lost.</p>
        <div className="lw-side-do">
          <LwButton kind="main" onClick={() => void logout().then(() => setView({ kind: 'ready', info: view.info }))} testId="join-sign-out">Sign out and go on</LwButton>
          <LwButton onClick={() => navigate('/marketing')} testId="join-stay">Stay signed in</LwButton>
        </div>
      </Page>
    );
    case 'in': return (
      <Page title="You are in" text={`${shopOf(view.info)} has a place for you now.`}>
        <p className="lw-join-text" role="status">Sign in with {view.info.email} and the password you just chose.</p>
        <div className="lw-side-do"><LwButton kind="main" onClick={() => navigate('/login')} testId="join-sign-in">Sign in</LwButton></div>
      </Page>
    );
    case 'ready': return (
      <Page title={`Join ${shopOf(view.info)}`} text={`${view.info.invitedBy ?? 'Somebody'} invites you to work on its emails and pop-ups. ${view.info.role === 'admin' ? 'As an admin you can send, and change everything.' : 'As a member you prepare things, and an admin sends them.'}`}>
        <JoinForm key={token} token={token} info={view.info} onGone={() => setView({ kind: 'gone' })}
          onJoined={async (email, password) => {
            await useAuthStore.getState().login(email, password, false);
            if (useAuthStore.getState().isAuthenticated) navigate(FIRST_PAGE, { replace: true });
            else setView({ kind: 'in', info: view.info });
          }} />
      </Page>
    );
  }
}

function Page({ title, text, children }: { title: string; text: string; children: ReactNode }): JSX.Element {
  return (
    <main className="lw-join" data-testid="join-page">
      <header>
        <p className="lw-join-logo"><BrandMark size={34} />Messign</p>
        <div>{title && <h1>{title}</h1>}{text && <p>{text}</p>}</div>
      </header>
      <section>{children}</section>
    </main>
  );
}

const REFUSED = {
  taken: 'Somebody uses Messign with this address already. Ask for an invitation to another address of yours.',
  name: 'Enter your name as your colleagues know it, without links or addresses.',
  password: 'This password is missing something. Look at the list.',
  many: 'There were many tries in a short time. Wait a minute, and try again.',
  failed: 'That did not work, and your invitation still does. Try again.',
} as const;

function JoinForm({ token, info, onJoined, onGone }: { token: string; info: Invitation; onJoined: (email: string, password: string) => Promise<void>; onGone: () => void }): JSX.Element {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [seen, setSeen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ at: 'name' | 'password' | null; text: string } | null>(null);
  const [nameField, passwordField] = [useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null)];

  const say = (at: 'name' | 'password' | null, text: string): void => {
    setProblem({ at, text });
    (at === 'name' ? nameField : passwordField).current?.focus();
  };
  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (busy) return;
    if (name.trim().length < 2) { say('name', 'Enter your name.'); return; }
    // The server takes the spaces around it away too.
    if (!PASSWORD_RULES.every((r) => r.test(password.trim()))) { say('password', password ? REFUSED.password : 'Choose a password.'); return; }
    setProblem(null);
    setBusy(true);
    const answer = await joinShop(token, name.trim(), password);
    if (answer.ok) { await onJoined(answer.value.email, password); return; }
    setBusy(false);
    if (answer.why === 'gone') onGone();
    else if (answer.why === 'name' || answer.why === 'password') say(answer.why, REFUSED[answer.why]);
    else setProblem({ at: null, text: REFUSED[answer.why] });
  };
  const wrong = (at: 'name' | 'password' | null): ReactNode => problem?.at === at && <p role="alert" id={`join-${at ?? 'form'}-problem`} className="lw-rule-wrong" data-testid="join-problem">{problem.text}</p>;

  return (
    <form onSubmit={(e) => void submit(e)} noValidate>
      <p className="lw-label">You sign in with</p>
      <p className="lw-join-email" data-testid="join-email">{info.email}</p>
      {/* For the password manager: it keeps the new password together with this address. */}
      <input className="sr-only" type="email" value={info.email} readOnly tabIndex={-1} autoComplete="username" aria-hidden />
      <label className="lw-label" htmlFor="join-name">Your name</label>
      <input ref={nameField} id="join-name" className="lw-input lw-rule-field" value={name} maxLength={80} autoComplete="name" aria-invalid={problem?.at === 'name' || undefined} aria-describedby={problem?.at === 'name' ? 'join-name-problem' : undefined}
        onChange={(e) => { setName(e.target.value); setProblem(null); }} data-testid="join-name" />
      {wrong('name')}
      <label className="lw-label" htmlFor="join-password">Choose a password</label>
      <div className="lw-join-password">
        <input ref={passwordField} id="join-password" className="lw-input lw-rule-field" type={seen ? 'text' : 'password'} value={password} maxLength={128} autoComplete="new-password" autoCapitalize="none" spellCheck={false}
          aria-invalid={problem?.at === 'password' || undefined} aria-describedby={problem?.at === 'password' ? 'join-password-problem join-rules' : 'join-rules'}
          onChange={(e) => { setPassword(e.target.value); setProblem(null); }} data-testid="join-password" />
        <button type="button" onClick={() => setSeen((v) => !v)} aria-label={seen ? 'Hide the password' : 'Show the password'}>{seen ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}</button>
      </div>
      {wrong('password')}
      <ul id="join-rules" className="lw-join-rules" aria-label="Your password needs">
        {PASSWORD_RULES.map((r) => {
          const met = r.test(password.trim());
          return <li key={r.label} className={met ? 'lw-met' : undefined}><span aria-hidden>{met && <Check size={13} strokeWidth={3} />}</span>{r.short}{met && <span className="sr-only"> is there</span>}</li>;
        })}
      </ul>
      {wrong(null)}
      <div className="lw-side-do"><LwButton type="submit" kind="main" disabled={busy} testId="join-go">{busy ? 'One moment…' : `Join ${shopOf(info)}`}</LwButton></div>
    </form>
  );
}
