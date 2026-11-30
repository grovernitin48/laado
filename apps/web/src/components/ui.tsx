import { useId, type ComponentPropsWithRef, type ReactNode } from 'react';
import { ArrowUpRight, Coffee, LoaderCircle, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApiError } from '@laado/api-client';

export function Brand({ light = false }: { light?: boolean }) {
  return <Link className={`brand ${light ? 'brand-light' : ''}`} to="/" aria-label="Laado home">
    <span className="brand-icon"><Coffee size={24} strokeWidth={1.6} /></span><span>laado<span className="brand-dot">.</span></span>
  </Link>;
}
export function Field({ label, error, hint, ...input }: ComponentPropsWithRef<'input'> & { label: string; error?: string; hint?: string }) {
  const generated = useId();
  const id = input.id ?? generated;
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <input {...input} id={id} aria-invalid={Boolean(error)} aria-describedby={error || hint ? `${id}-help` : undefined} />
    {(error || hint) && <p id={`${id}-help`} className={error ? 'field-error' : 'field-hint'}>{error ?? hint}</p>}
  </div>;
}
export function Button({ children, busy = false, variant = 'primary', ...props }: ComponentPropsWithRef<'button'> & { busy?: boolean; variant?: 'primary' | 'secondary' | 'danger' | 'ghost' }) {
  return <button {...props} className={`button button-${variant} ${props.className ?? ''}`} disabled={props.disabled || busy} aria-busy={busy}>
    {busy && <LoaderCircle size={17} className="spinner" aria-hidden="true" />}{children}
  </button>;
}
export function Feedback({ error, message }: { error?: unknown; message?: string }) {
  if (error) {
    const text = error instanceof ApiError ? error.message : 'We could not connect or received an unexpected response. Please try again.';
    return <div className="feedback feedback-error" role="alert">{text}</div>;
  }
  return message ? <div className="feedback feedback-success" role="status">{message}</div> : null;
}
export function LoadingPage() {
  return <main className="loading-page" aria-live="polite"><Brand /><LoaderCircle className="spinner" /><p>Making a little space for you...</p></main>;
}
export function ErrorPage({ retry }: { retry: () => void }) {
  return <main className="loading-page"><Brand /><h1>We couldn't reach your space.</h1><p>Check that the API is running, then try again.</p><Button onClick={retry}>Try again</Button></main>;
}
export function SectionHeading({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return <div className="section-heading"><span className="eyebrow">{eyebrow}</span><h2>{title}</h2>{children && <p>{children}</p>}</div>;
}
export function PrivacyNote() {
  return <p className="privacy-note"><ShieldCheck size={16} aria-hidden="true" />Your account essentials. No AI required.</p>;
}
export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link className="text-link" to={to}>{children}<ArrowUpRight size={15} aria-hidden="true" /></Link>;
}
