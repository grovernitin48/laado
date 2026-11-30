import { useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { ArrowRight, Check, FileText, Leaf, LockKeyhole, Mail, Sparkles } from 'lucide-react';
import { z } from 'zod';
import { emailRequestSchema, loginSchema, passwordSchema, registerSchema, type LoginInput, type RegisterInput } from '@laado/contracts';
import { Brand, Button, ErrorPage, Feedback, Field, LoadingPage, PrivacyNote } from '../../components/ui';
import { api } from '../../lib/api';
import { useLogin, useSession } from './hooks';

function AuthLayout({ children }: { children: ReactNode }) {
  return <main className="auth-page">
    <section className="auth-story">
      <Brand light />
      <div className="story-content">
        <span className="story-eyebrow"><span /> A little less life admin</span>
        <h1>Life is full.<br />Your mind<br />doesn't have to be.</h1>
        <p>A thoughtful home for the important things.<br className="desktop-break" /> More clarity. Less clutter. Room to breathe.</p>
        <div className="paper-scene" aria-hidden="true">
          <div className="paper-back" />
          <div className="paper-front">
            <div className="paper-heading"><span className="paper-icon"><FileText size={23} /></span><span>Made for your<br /><strong>everyday life.</strong></span><Sparkles size={17} /></div>
            <div className="paper-rule" /><div className="paper-rule short" />
            <div className="paper-footer"><span><Check size={13} /> A little more organized</span><Leaf size={19} /></div>
          </div>
          <div className="scene-stamp"><Leaf size={24} /><span>less noise<br />more living</span></div>
        </div>
      </div>
      <div className="story-footer"><span>Considered. Calm. Yours.</span><span>EST. 2026</span></div>
    </section>
    <section className="auth-form-side">
      <div className="mobile-brand"><Brand /></div>
      <div className="auth-topline"><span>Your personal corner of calm</span><Leaf size={18} /></div>
      <div className="auth-form-wrap">{children}</div>
      <div className="auth-bottom"><PrivacyNote /><span>Built with a little extra care.</span></div>
    </section>
  </main>;
}

export function LoginPage() {
  const session = useSession();
  const mutation = useLogin();
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });
  if (session.isPending) return <LoadingPage />;
  if (session.isError) return <ErrorPage retry={() => void session.refetch()} />;
  if (session.data) return <Navigate to="/app" replace />;
  return <AuthLayout>
    <span className="eyebrow">WELCOME TO LAADO</span><h2>A familiar place.<br />A fresh start.</h2><p className="auth-subtitle">Sign in and make yourself at home.</p>
    <form onSubmit={form.handleSubmit((input) => mutation.mutate(input))} noValidate>
      <Field label="Email address" type="email" autoComplete="email" placeholder="you@example.com" {...form.register('email')} error={form.formState.errors.email?.message} />
      <Field label="Password" type="password" autoComplete="current-password" placeholder="Your password" {...form.register('password')} error={form.formState.errors.password?.message} />
      <div className="form-aside"><span><LockKeyhole size={13} /> A private space, just for you</span><Link to="/forgot-password">Forgot password?</Link></div>
      <Feedback error={mutation.error} />
      <Button type="submit" busy={mutation.isPending} className="full-width">Come on in <ArrowRight size={18} /></Button>
    </form>
    <div className="auth-divider"><span>A LITTLE SPACE OF YOUR OWN</span></div>
    <p className="auth-switch">New here? <Link to="/register">Create your account <ArrowRight size={14} /></Link></p>
    <p className="subtle-link"><Link to="/resend-verification">Need a new verification email?</Link></p>
  </AuthLayout>;
}

export function RegisterPage() {
  const session = useSession();
  const mutation = useMutation({ mutationFn: api.register });
  const form = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
  });
  if (session.isPending) return <LoadingPage />;
  if (session.isError) return <ErrorPage retry={() => void session.refetch()} />;
  if (session.data) return <Navigate to="/app" replace />;
  return <AuthLayout>
    <span className="eyebrow">A LITTLE MORE PEACE OF MIND</span><h2>Make room<br />for what matters.</h2><p className="auth-subtitle">Start with a space that's entirely yours.</p>
    {mutation.isSuccess ? <div className="success-panel"><Mail size={32} /><h3>Check your inbox.</h3><p>{mutation.data.message}</p><p>Verify your email before signing in. Already have an account? Use your existing password or reset it.</p><Link className="button button-primary" to="/login">Back to sign in <ArrowRight size={17} /></Link><Link to="/resend-verification">Request a new verification link</Link></div> :
      <form onSubmit={form.handleSubmit((input) => mutation.mutate(input))} noValidate>
        <Field label="Your name" autoComplete="name" placeholder="What should we call you?" {...form.register('name')} error={form.formState.errors.name?.message} />
        <Field label="Email address" type="email" autoComplete="email" placeholder="you@example.com" {...form.register('email')} error={form.formState.errors.email?.message} />
        <Field label="Password" type="password" autoComplete="new-password" placeholder="A good, long passphrase" {...form.register('password')} error={form.formState.errors.password?.message} hint="At least 12 characters. A memorable phrase works well." />
        <Feedback error={mutation.error} />
        <Button type="submit" busy={mutation.isPending} className="full-width">Create my space <ArrowRight size={18} /></Button>
      </form>}
    <p className="auth-switch">Already at home here? <Link to="/login">Sign in</Link></p>
  </AuthLayout>;
}

export function EmailRequestPage({ verification = false }: { verification?: boolean }) {
  const mutation = useMutation({ mutationFn: verification ? api.resendVerification : api.forgotPassword });
  const form = useForm<z.infer<typeof emailRequestSchema>>({ resolver: zodResolver(emailRequestSchema) });
  return <AuthLayout>
    <span className="eyebrow">LET'S GET YOU SETTLED</span><h2>{verification ? 'One small step.' : 'A fresh beginning.'}</h2>
    <p className="auth-subtitle">{verification ? 'Request a new link to verify your email address.' : "It happens. We'll email you a link to reset your password."}</p>
    <form onSubmit={form.handleSubmit(({ email }) => mutation.mutate(email))} noValidate>
      <Field label="Email address" type="email" autoComplete="email" {...form.register('email')} error={form.formState.errors.email?.message} />
      <Feedback error={mutation.error} message={mutation.data?.message} />
      <Button type="submit" busy={mutation.isPending} className="full-width">Send {verification ? 'verification' : 'reset'} link <ArrowRight size={17} /></Button>
    </form><p className="auth-switch"><Link to="/login">Back to sign in</Link></p>
  </AuthLayout>;
}

function useLinkToken() {
  const location = useLocation();
  // Keep the secret out of requests/referrers and remove it from visible browser history.
  const [token] = useState(() => new URLSearchParams(location.hash.slice(1)).get('token') ?? '');
  return { token, hasHash: Boolean(location.hash) };
}
export function VerifyPage() {
  const { token, hasHash } = useLinkToken();
  const mutation = useMutation({ mutationFn: () => api.verifyEmail(token) });
  return <AuthLayout>
    {hasHash && <Navigate to="/verify-email" replace />}
    <span className="eyebrow">YOUR SPACE IS ALMOST READY</span><h2>A warm welcome.</h2><p className="auth-subtitle">Confirm your email to finish setting up your account.</p>
    <Feedback error={mutation.error} message={mutation.data?.message} />
    {!mutation.isSuccess && <Button onClick={() => mutation.mutate()} busy={mutation.isPending} disabled={!token} className="full-width">Verify my email <Check size={17} /></Button>}
    {!token && !mutation.isSuccess && <p className="field-error">Open the complete link in your verification email.</p>}
    <p className="auth-switch"><Link to={mutation.isSuccess ? '/login' : '/resend-verification'}>{mutation.isSuccess ? 'Continue to sign in' : 'Request a new link'}</Link></p>
  </AuthLayout>;
}
const resetFormSchema = z.object({ password: passwordSchema, confirmPassword: z.string() }).refine((value) => value.password === value.confirmPassword, { message: 'Passwords must match.', path: ['confirmPassword'] });
export function ResetPage() {
  const { token, hasHash } = useLinkToken();
  const mutation = useMutation({ mutationFn: (password: string) => api.resetPassword(token, password) });
  const form = useForm<z.infer<typeof resetFormSchema>>({ resolver: zodResolver(resetFormSchema) });
  return <AuthLayout>
    {hasHash && <Navigate to="/reset-password" replace />}
    <span className="eyebrow">BACK TO YOUR CORNER OF CALM</span><h2>Something new.<br />Something secure.</h2><p className="auth-subtitle">Choose a new password. All existing sessions will be signed out.</p>
    <form onSubmit={form.handleSubmit(({ password }) => mutation.mutate(password))} noValidate>
      {!mutation.isSuccess && <>
        <Field label="New password" type="password" autoComplete="new-password" {...form.register('password')} error={form.formState.errors.password?.message} hint="Use at least 12 characters." />
        <Field label="Confirm new password" type="password" autoComplete="new-password" {...form.register('confirmPassword')} error={form.formState.errors.confirmPassword?.message} />
      </>}
      <Feedback error={mutation.error} message={mutation.data?.message} />
      {!mutation.isSuccess && <Button type="submit" busy={mutation.isPending} disabled={!token} className="full-width">Reset password <ArrowRight size={17} /></Button>}
      {!token && !mutation.isSuccess && <p className="field-error">Open the complete reset link from your email.</p>}
    </form><p className="auth-switch"><Link to={mutation.isSuccess ? '/login' : '/forgot-password'}>{mutation.isSuccess ? 'Sign in with your new password' : 'Request a new link'}</Link></p>
  </AuthLayout>;
}
