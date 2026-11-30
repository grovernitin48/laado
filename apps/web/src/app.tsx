import { lazy, Suspense } from 'react';
import { Navigate, NavLink, Outlet, Route, Routes, useOutletContext } from 'react-router-dom';
import { CalendarDays, ChevronRight, CircleHelp, FileText, LayoutDashboard, Leaf, LogOut, MessageCircle, Settings2 } from 'lucide-react';
import type { Session } from '@laado/contracts';
import { Brand, Button, ErrorPage, Feedback, LoadingPage } from './components/ui';
import { EmailRequestPage, LoginPage, RegisterPage, ResetPage, VerifyPage } from './features/auth/auth-pages';
import { useLogout, useSession } from './features/auth/hooks';
import { Dashboard } from './features/dashboard/dashboard';

const AccountPage = lazy(() => import('./features/account/account').then((module) => ({ default: module.AccountPage })));
const DocumentsPage = lazy(() => import('./features/documents/documents').then((module) => ({ default: module.DocumentsPage })));
function Shell() {
  const session = useSession();
  const logout = useLogout();
  if (session.isPending) return <LoadingPage />;
  if (session.isError) return <ErrorPage retry={() => void session.refetch()} />;
  if (!session.data) return <Navigate to="/login" replace />;
  const user = session.data.user;
  return <div className="app-shell">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <aside className="sidebar">
      <Brand light /><div className="sidebar-caption">A LITTLE MORE PEACE OF MIND</div>
      <nav aria-label="Main navigation"><span className="nav-caption">YOUR SPACE</span>
        <NavLink to="/app" end><LayoutDashboard size={18} />Overview<ChevronRight size={14} className="nav-chevron" /></NavLink>
        <NavLink to="/app/documents"><FileText size={18} />Documents</NavLink>
        <button disabled title="Reminders are not available yet"><CalendarDays size={18} />Reminders<span className="soon-label">Soon</span></button>
        <button disabled title="Document chat is not available yet"><MessageCircle size={18} />Ask Laado<span className="soon-label">Soon</span></button>
        <span className="nav-caption second-caption">MAKE IT YOURS</span>
        <NavLink to="/app/account"><Settings2 size={18} />Account & privacy</NavLink>
      </nav>
      <div className="sidebar-bottom"><div className="sidebar-note"><Leaf size={22} strokeWidth={1.2} /><p>A little order.<br />A lot more breathing room.</p><span>One small step at a time.</span></div><Button variant="ghost" onClick={() => logout.mutate()} busy={logout.isPending} className="logout-button"><LogOut size={17} />Sign out</Button><Feedback error={logout.error} /></div>
    </aside>
    <div className="app-body"><header className="topbar"><span className="breadcrumb">Your space <ChevronRight size={13} /> <span>Laado</span></span><div className="topbar-right"><span className="early-badge"><CircleHelp size={13} />EARLY CHAPTER</span><NavLink to="/app/account" className="user-chip"><span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span><span>{user.name}<small>Your personal space</small></span></NavLink></div></header>
      <main id="main-content" className="main-content"><Suspense fallback={<p role="status">Opening your space...</p>}><Outlet context={session.data} /></Suspense></main>
      <footer className="app-footer"><span>Less life admin. More living.</span><span>Made with intention <Leaf size={12} /></span></footer>
    </div>
  </div>;
}
function DashboardRoute() { return <Dashboard user={useOutletContext<Session>().user} />; }
function AccountRoute() { return <AccountPage session={useOutletContext<Session>()} />; }
function DocumentsRoute() { return <DocumentsPage user={useOutletContext<Session>().user} />; }
export function App() {
  return <Routes>
    <Route path="/" element={<Navigate to="/app" replace />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route path="/forgot-password" element={<EmailRequestPage key="reset" />} />
    <Route path="/resend-verification" element={<EmailRequestPage key="verify" verification />} />
    <Route path="/verify-email" element={<VerifyPage />} />
    <Route path="/reset-password" element={<ResetPage />} />
    <Route path="/app" element={<Shell />}><Route index element={<DashboardRoute />} /><Route path="documents" element={<DocumentsRoute />} /><Route path="account" element={<AccountRoute />} /></Route>
    <Route path="*" element={<main className="loading-page"><Brand /><h1>This page isn't here.</h1><NavLink to="/app" className="button button-primary">Back to your space</NavLink></main>} />
  </Routes>;
}
