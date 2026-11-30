import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ArrowUpRight, CalendarDays, Check, FileText, Leaf, LockKeyhole, ShieldCheck, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { UserProfile } from '@laado/contracts';
import { api } from '../../lib/api';
import { Button, Feedback, SectionHeading, TextLink } from '../../components/ui';

const activityLabels: Record<string, string> = {
  ACCOUNT_CREATED: 'Your Laado account was created',
  EMAIL_VERIFIED: 'Your email address was verified',
  SIGNED_IN: 'You signed in securely',
  SIGNED_OUT: 'You signed out',
  PASSWORD_CHANGED: 'Your password was changed',
  PASSWORD_RESET: 'Your password was reset',
  PROFILE_UPDATED: 'Your profile was updated',
  ACCOUNT_EXPORTED: 'Your account data was exported',
  DOCUMENT_UPLOADED: 'You added a document',
  DOCUMENT_DELETED: 'You deleted a document',
};
export function Dashboard({ user }: { user: UserProfile }) {
  const activity = useQuery({ queryKey: ['activity', user.id], queryFn: api.activity });
  const firstName = user.name.split(' ')[0];
  return <div className="dashboard">
    <div className="page-intro"><div><span className="eyebrow">YOUR PERSONAL SPACE</span><h1>A little more clarity, {firstName}.</h1><p>One place to feel a little more on top of life.</p></div><span className="outline-badge"><span /> ACCOUNT READY</span></div>
    <section className="welcome-card">
      <div className="welcome-copy"><span className="pill"><Leaf size={13} /> SMALL STEPS. LIGHTER DAYS.</span><h2>Less to keep in your head.<br /><em>More room for you.</em></h2><p>Your private space starts here. Settle in, make it yours,<br className="desktop-break" /> and take life one little thing at a time.</p><Link to="/app/account" className="button button-cream">Make yourself at home <ArrowUpRight size={17} /></Link></div>
      <div className="welcome-art" aria-hidden="true"><div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" /><div className="art-note"><span className="art-note-title"><Leaf size={18} /> a little reminder</span><span>You don't have<br />to hold it all.</span><div className="art-note-line" /><small>one thing at a time.</small></div><div className="art-sun"><Sparkles size={28} /></div></div>
    </section>
    <section className="getting-started"><SectionHeading eyebrow="THE BEGINNING OF SOMETHING GOOD" title="Your space, taking shape." /><div className="milestone-grid">
      <div className="milestone-card"><span className="milestone-icon green"><ShieldCheck size={22} /></span><span className="status-tag ready"><Check size={12} /> READY</span><h3>A secure foundation</h3><p>Your email is verified and your account is protected with a private session.</p><TextLink to="/app/account">Manage your account</TextLink></div>
      <div className="milestone-card"><span className="milestone-icon green"><FileText size={22} /></span><span className="status-tag ready"><Check size={12} /> READY</span><h3>A home for your documents</h3><p>Keep PDFs and photos of important papers in your private vault. Preview or download them anytime.</p><TextLink to="/app/documents">Open your documents</TextLink></div>
      <div className="milestone-card upcoming"><span className="milestone-icon"><CalendarDays size={22} /></span><span className="status-tag">ON THE HORIZON</span><h3>One less thing to remember</h3><p>Tasks and reminders will follow. You're always in charge of what gets activated.</p><span className="card-footnote">Planned, not yet available</span></div>
    </div></section>
    <div className="dashboard-bottom">
      <section className="activity-card"><div className="card-heading"><h2>Around your space</h2><span className="eyebrow">ACCOUNT ACTIVITY</span></div>
        {activity.isPending && <p role="status" className="empty-copy">Loading your recent activity...</p>}
        {activity.isError && <><Feedback error={activity.error} /><Button variant="secondary" onClick={() => void activity.refetch()}>Try again</Button></>}
        {activity.data?.length === 0 && <p className="empty-copy">Nothing to catch up on just yet.</p>}
        {activity.data && <ul className="activity-list">{activity.data.map((event) => <li key={event.id}><span className="activity-icon"><Check size={14} /></span><span>{activityLabels[event.action] ?? 'Account activity'}<time dateTime={event.createdAt}>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: user.timezone }).format(new Date(event.createdAt))}</time></span></li>)}</ul>}
      </section>
      <aside className="values-card"><LockKeyhole size={25} strokeWidth={1.5} /><span className="eyebrow">THOUGHTFULLY BUILT</span><h2>Your life.<br />Your space.<br /><em>Your say.</em></h2><p>No AI is involved in your account or documents. Export your data or leave whenever you choose.</p><TextLink to="/app/account">Your account & privacy</TextLink><ArrowRight className="values-arrow" size={70} strokeWidth={0.6} aria-hidden="true" /></aside>
    </div>
  </div>;
}
