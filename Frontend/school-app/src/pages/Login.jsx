import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import { Crest, ThemeButton } from '../components/Layout.jsx';
import { Button, cx, Field, Input, Tabs } from '../components/ui.jsx';
import { api } from '../lib/api.js';

const DEMO = [
  ['Principal', 'admin@fernhill.test'],
  ['Teacher', 'rajesh.sharma@fernhill.test'],
  ['Student', 'aaradhya.sharma@fernhill.test'],
];
const ROWS = [6, 7, 6, 7]; // the class photo, from the back row to the front

export default function Login() {
  const client = useQueryClient();
  const [mode, setMode] = useState('login'); // 'login' | 'join'
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    joinCode: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => {
    const value = key === 'joinCode' ? e.target.value.toUpperCase() : e.target.value;
    setForm({ ...form, [key]: value });
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const user =
        mode === 'join'
          ? await api.post('/auth/join', {
              name: form.name,
              email: form.email,
              password: form.password,
              joinCode: form.joinCode,
            })
          : await api.post('/auth/login', {
              email: form.email,
              password: form.password,
            });
      client.setQueryData(['me'], user);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  let person = 0;
  return (
    <main className="grid min-h-dvh p-4 lg:grid-cols-[minmax(420px,0.8fr)_1fr]">
      <div className="flex flex-col px-[clamp(20px,5vw,88px)] py-8">
        <div className="flex items-center gap-3">
          <Crest />
          <p className="font-display text-xl font-semibold tracking-tight">Fernhill School</p>
          <ThemeButton className="ml-auto" />
        </div>

        <form onSubmit={submit} className="my-auto w-full max-w-[400px] py-8">
          <h1 className="font-display text-[44px] leading-[1.05] font-semibold tracking-[-0.025em]">
            {mode === 'join' ? 'Join your class' : 'Good to see you\u00a0again'}
          </h1>
          <p className="mt-3 mb-6 text-lg text-mute">
            {mode === 'join'
              ? 'Create your student account with the code from your teacher.'
              : 'Sign in with your school email.'}
          </p>

          <div className="mb-6">
            <Tabs
              label="Account mode"
              value={mode}
              onChange={switchMode}
              options={[
                { value: 'login', label: 'Sign in' },
                { value: 'join', label: 'Join a class' },
              ]}
            />
          </div>

          <div className="grid gap-4">
            {mode === 'join' && (
              <>
                <Field label="Class code" hint="Ask your teacher or principal for the code.">
                  <Input
                    required
                    minLength={3}
                    maxLength={20}
                    value={form.joinCode}
                    onChange={set('joinCode')}
                    placeholder="8B-4921"
                    className="tracking-wider uppercase"
                  />
                </Field>
                <Field label="Full name">
                  <Input
                    required
                    minLength={2}
                    maxLength={80}
                    value={form.name}
                    onChange={set('name')}
                    placeholder="Your name"
                  />
                </Field>
              </>
            )}

            <Field label="Email">
              <Input
                type="email"
                autoComplete="username"
                required
                value={form.email}
                onChange={set('email')}
                placeholder="you@fernhill.test"
              />
            </Field>

            <Field label="Password">
              <Input
                type="password"
                autoComplete={mode === 'join' ? 'new-password' : 'current-password'}
                required
                minLength={mode === 'join' ? 6 : 1}
                value={form.password}
                onChange={set('password')}
                placeholder={mode === 'join' ? 'At least 6 characters' : 'Your password'}
              />
            </Field>
          </div>

          {error && (
            <p role="alert" className="mt-4 font-medium text-red">
              {error}
            </p>
          )}

          <Button type="submit" kind="ink" disabled={busy} className="mt-7 h-12 w-full text-base">
            {busy
              ? mode === 'join'
                ? 'Creating account…'
                : 'Signing in…'
              : mode === 'join'
                ? 'Create account & join'
                : 'Sign in'}
          </Button>

          {mode === 'login' && (
            <div className="mt-6 flex flex-wrap items-center gap-2 text-mute">
              <span className="mr-1">Try demo:</span>
              {DEMO.map(([label, email]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setForm({ ...form, email, password: 'fernhill-demo' })}
                  className={cx(
                    'rounded-lg px-2.5 py-1 font-medium transition hover:bg-ink/6 hover:text-ink',
                    form.email === email && 'bg-ink/6 text-ink',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </form>

        <p className="text-sm text-mute">
          {mode === 'join'
            ? 'Teachers and principals are added by the school office.'
            : 'Forgot your password? The school office can reset it.'}
        </p>
      </div>

      <figure className="relative flex flex-col justify-end overflow-hidden rounded-[32px] bg-cobalt max-lg:hidden">
        <svg viewBox="0 0 870 868" preserveAspectRatio="xMidYMin slice" className="absolute inset-0 size-full" aria-hidden="true">
          <circle cx="560" cy="560" r="290" fill="#ffc933" />
          <path d="M870 0v190a190 190 0 0 1-190-190z" fill="#8ce0bf" />
          <circle cx="90" cy="520" r="150" fill="#ffb3d4" />
          <path d="M120 330c70-90 170-120 290-96" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="2 11" strokeLinecap="round" />
          <path d="M424 214l64 9-46 37-4-20z" fill="#fff" />
          <path d="M488 223l-50 17 4 20z" fill="#c9d4fb" />
        </svg>
        <figcaption className="absolute top-11 left-12 text-white">
          <p className="font-display text-[clamp(44px,4.4vw,84px)] leading-[1.02] font-semibold tracking-[-0.02em]">Class of 2026</p>
          <p className="mt-2 text-lg text-white/75">Every student, lesson and mark in one place.</p>
        </figcaption>
        <div className="-mb-[2%] flex flex-col items-center" aria-hidden="true">
          {ROWS.map((count, row) => (
            <div key={row} className="flex justify-center" style={{ marginTop: row ? '-11%' : 0, zIndex: row }}>
              {Array.from({ length: count }, (_, i) => (
                <Avatar key={i} id={person++ * 5 + 1} bare size="clamp(118px,11.4vw,230px)" className="rise -mx-[1.1vw]" style={{ '--i': person }} />
              ))}
            </div>
          ))}
        </div>
      </figure>
    </main>
  );
}
