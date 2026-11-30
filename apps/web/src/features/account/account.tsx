import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Check, Download, KeyRound, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import { z } from 'zod';
import { changePasswordSchema, profileSchema, reauthenticateSchema, type ChangePasswordInput, type ProfileInput, type Session } from '@laado/contracts';
import { api, clearSession, queryClient, updateSession } from '../../lib/api';
import { Button, Feedback, Field } from '../../components/ui';

function ProfileForm({ session }: { session: Session }) {
  const form = useForm<ProfileInput>({ resolver: zodResolver(profileSchema), defaultValues: { name: session.user.name, timezone: session.user.timezone } });
  const mutation = useMutation({
    mutationFn: api.updateProfile,
    onSuccess: (user) => {
      updateSession({ ...session, user });
      void queryClient.invalidateQueries({ queryKey: ['activity'] });
    },
  });
  return <section className="settings-card"><div className="settings-heading"><span className="milestone-icon"><UserRound size={20} /></span><div><h2>A little about you</h2><p>The details that make this space yours.</p></div></div>
    <form onSubmit={form.handleSubmit((input) => mutation.mutate(input))} noValidate>
      <Field label="Your name" autoComplete="name" {...form.register('name')} error={form.formState.errors.name?.message} />
      <Field label="Email address" value={session.user.email} readOnly hint="Email changes are not supported in this initial release." />
      <Field label="Timezone" {...form.register('timezone')} error={form.formState.errors.timezone?.message} hint="An IANA timezone, for example Asia/Kolkata, Europe/London, or UTC." />
      <Feedback error={mutation.error} message={mutation.isSuccess ? 'Your profile has been updated.' : undefined} />
      <Button type="submit" busy={mutation.isPending}>Save changes <Check size={16} /></Button>
    </form>
  </section>;
}
function PasswordForm() {
  const form = useForm<ChangePasswordInput>({ resolver: zodResolver(changePasswordSchema) });
  const mutation = useMutation({
    mutationFn: api.changePassword,
    onSuccess: (session) => {
      updateSession(session);
      form.reset({ currentPassword: '', newPassword: '' });
      void queryClient.invalidateQueries({ queryKey: ['activity'] });
    },
  });
  return <section className="settings-card"><div className="settings-heading"><span className="milestone-icon"><KeyRound size={20} /></span><div><h2>Keep your space secure</h2><p>Changing your password signs out all other sessions.</p></div></div>
    <form onSubmit={form.handleSubmit((input) => mutation.mutate(input))} noValidate>
      <Field label="Current password" type="password" autoComplete="current-password" {...form.register('currentPassword')} error={form.formState.errors.currentPassword?.message} />
      <Field label="New password" type="password" autoComplete="new-password" {...form.register('newPassword')} error={form.formState.errors.newPassword?.message} hint="At least 12 characters. Spaces and password managers are welcome." />
      <Feedback error={mutation.error} message={mutation.isSuccess ? 'Password changed. Your other sessions have been signed out.' : undefined} />
      <Button type="submit" busy={mutation.isPending}>Change password <KeyRound size={16} /></Button>
    </form>
  </section>;
}
function DataControls() {
  const [action, setAction] = useState<'export' | 'delete' | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [exported, setExported] = useState(false);
  const form = useForm<z.infer<typeof reauthenticateSchema>>({ resolver: zodResolver(reauthenticateSchema) });
  const mutation = useMutation({
    mutationFn: async ({ password }: z.infer<typeof reauthenticateSchema>) => {
      if (action === 'delete') return api.deleteAccount(password);
      if (action !== 'export') throw new Error('Choose an account action.');
      const data = await api.exportAccount(password);
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'laado-account-export.json';
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      return null;
    },
    onSuccess: () => {
      if (action === 'delete') { clearSession(); return; }
      setExported(true);
      setAction(null);
      form.reset();
      void queryClient.invalidateQueries({ queryKey: ['activity'] });
    },
  });
  function chooseAction(next: 'export' | 'delete') {
    setAction(next); setConfirmed(false); setExported(false); form.reset(); mutation.reset();
  }
  return <section className="settings-card data-controls"><div className="settings-heading"><span className="milestone-icon"><ShieldCheck size={20} /></span><div><h2>Always in your hands</h2><p>Your data belongs to you. No hoops to jump through.</p></div></div>
    <div className="data-action"><div><h3>Take a copy with you</h3><p>Download your profile, account activity, and the details of your documents as JSON. The files themselves can be downloaded from Documents. Passwords and security tokens are never exported.</p></div><Button variant="secondary" onClick={() => chooseAction('export')} disabled={mutation.isPending}><Download size={16} /> Export data</Button></div>
    <div className="data-action"><div><h3>Delete your account</h3><p>Permanently remove your account, documents, sessions, tokens, and account activity from the live database and storage. This cannot be undone.</p></div><Button variant="danger" onClick={() => chooseAction('delete')} disabled={mutation.isPending}><Trash2 size={16} /> Delete account</Button></div>
    {exported && <Feedback message="Your account export is ready. Check your browser downloads." />}
    {action && <form className="confirm-action" onSubmit={form.handleSubmit((input) => mutation.mutate(input))} noValidate>
      <h3>{action === 'delete' ? 'Confirm permanent deletion' : 'Confirm your identity'}</h3>
      <Field label="Confirm with your current password" type="password" autoComplete="current-password" {...form.register('password')} error={form.formState.errors.password?.message} />
      {action === 'delete' && <label className="checkbox-label"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />I understand my account will be permanently deleted.</label>}
      <Feedback error={mutation.error} />
      <div className="button-row"><Button type="submit" variant={action === 'delete' ? 'danger' : 'primary'} busy={mutation.isPending} disabled={action === 'delete' && !confirmed}>{action === 'delete' ? 'Permanently delete account' : 'Download my data'}</Button><Button type="button" variant="ghost" disabled={mutation.isPending} onClick={() => { setAction(null); form.reset(); }}>Cancel</Button></div>
    </form>}
  </section>;
}
export function AccountPage({ session }: { session: Session }) {
  return <div className="account-page"><div className="page-intro"><div><span className="eyebrow">MAKE YOURSELF AT HOME</span><h1>Your account, your way.</h1><p>A few small details. A little extra peace of mind.</p></div><span className="outline-badge"><ShieldCheck size={14} /> EMAIL VERIFIED</span></div>
    <div className="settings-grid"><ProfileForm session={session} /><PasswordForm /></div><DataControls />
  </div>;
}
