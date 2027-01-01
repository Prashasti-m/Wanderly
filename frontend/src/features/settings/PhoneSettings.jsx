import React, { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, HeartPulse, KeyRound, LogOut, Mail, Sparkles, User } from 'lucide-react';
import MemberAvatar from '../../components/MemberAvatar';
import Button from '../../components/Button';
import StatusMark from '../../components/StatusMark';

const count = (list, one, many) => (list?.length ? `${list.length} ${list.length === 1 ? one : many}` : '');
const join = (parts) => parts.filter(Boolean).join(', ');

/** What each part says about itself in the menu, so nobody has to open it to check. */
const summaries = (user) => ({
  you: join([user?.homeCity, user?.phoneNumber]) || 'Add your city and phone number',
  likes: join([count(user?.travelInterests, 'interest', 'interests'), count(user?.foodPreferences, 'food', 'foods')]) || 'Nothing chosen yet',
  emergency: user?.emergencyContactName || user?.emergencyContactPhone || 'Nobody added yet',
  email: user?.pendingEmail ? `Changing to ${user.pendingEmail}` : user?.email,
});

function Row({ to, icon: Icon, label, value, unsaved }) {
  return (
    <li>
      <Link to={to} state={{ fromMenu: true }} className="tap grid min-h-[4.25rem] grid-cols-[2.25rem_1fr_auto] items-center gap-3 py-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-pale text-navy"><Icon className="h-[1.125rem] w-[1.125rem]" /></span>
        <span className="min-w-0">
          <span className="block text-base font-semibold leading-snug text-ink">{label}</span>
          <span className={`block truncate text-[15px] leading-snug ${unsaved ? 'font-semibold text-action' : 'text-muted'}`}>{unsaved ? 'Changed, not saved yet' : value}</span>
        </span>
        <ChevronRight className="h-4 w-4 text-muted" />
      </Link>
    </li>
  );
}

/** Settings on a phone: a short menu, and one thing at a time behind it. */
export default function PhoneSettings({ user, colour, name, notice, verify, sections, section, unsaved, saving, onSave, onLogout }) {
  const navigate = useNavigate();
  const location = useLocation();
  const open = Object.hasOwn(sections, section) ? sections[section] : null;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [section]);

  if (open) {
    const back = (event) => {
      if (!location.state?.fromMenu) return;
      event.preventDefault();
      navigate(-1);
    };
    return (
      <div key={section} className="tab-enter">
        <header className="flex items-center gap-3">
          <Link to="/settings" replace onClick={back} aria-label="All settings" className="tap flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-ink shadow-card">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-[1.375rem] font-bold leading-tight tracking-[-0.035em]">{open.title}</h1>
        </header>
        {open.text && <p className="mt-3 text-[15px] leading-snug text-muted">{open.text}</p>}
        {open.profile ? (
          <form onSubmit={onSave} noValidate className="mt-5 space-y-6">
            {notice}
            {open.body}
            {/* Once there is something to save, the button stays in reach above the navigation. */}
            <Button type="submit" variant="blue" size="lg" className={`w-full ${unsaved[section] ? 'sticky bottom-[calc(var(--dock,0px)+env(safe-area-inset-bottom,0px)+0.75rem)] z-10 shadow-float' : ''}`} disabled={saving || !unsaved[section]}>
              {saving ? 'Saving' : 'Save'}
            </Button>
          </form>
        ) : open.body}
      </div>
    );
  }

  const says = summaries(user);
  return (
    <div key="menu" className="tab-enter">
      <h1 className="text-[1.75rem] font-bold leading-none tracking-[-0.04em]">Settings</h1>
      {notice}
      <div className="mt-5 flex items-center gap-4">
        <MemberAvatar name={name} color={colour} size="lg" />
        <div className="min-w-0">
          <h2 className="truncate text-xl font-bold leading-tight tracking-[-0.025em]">{user?.name}</h2>
          <div className="mt-1"><StatusMark tone={user?.isEmailVerified ? 'done' : 'alert'}>{user?.isEmailVerified ? 'Email verified' : 'Email not verified'}</StatusMark></div>
        </div>
      </div>
      {verify}

      <ul className="panel mt-5 divide-y divide-line px-4">
        <Row to="/settings?section=you" icon={User} label="About you" value={says.you} unsaved={unsaved.you} />
        <Row to="/settings?section=likes" icon={Sparkles} label="What you like" value={says.likes} unsaved={unsaved.likes} />
        <Row to="/settings?section=emergency" icon={HeartPulse} label="In an emergency" value={says.emergency} unsaved={unsaved.emergency} />
      </ul>

      <h2 className="mt-7 text-xl font-bold tracking-[-0.025em]">Logging in</h2>
      <ul className="panel mt-3 divide-y divide-line px-4">
        <Row to="/settings?section=email" icon={Mail} label="Email address" value={says.email} />
        <Row to="/settings?section=password" icon={KeyRound} label="Password" value={sections.password.says} />
      </ul>

      <button type="button" onClick={onLogout} className="tap mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl text-base font-semibold text-rose-700">
        <LogOut className="h-4 w-4" /> Log out
      </button>
    </div>
  );
}
