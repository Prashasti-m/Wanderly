import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import WanderlyLogo from '../assets/WanderlyLogo';
import Button from './Button';
import LogoutConfirmModal from './LogoutConfirmModal';
import MemberAvatar from './MemberAvatar';
import { glideTo } from '../utils/glide';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { label: 'Home', to: '/' },
  { label: 'Explore', to: '/explore' },
  { label: 'How it works', id: 'how-it-works' },
  { label: 'About', id: 'about' },
];

export default function Navbar({ overlay = false }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!overlay) return undefined;
    const update = () => setScrolled(window.scrollY > window.innerHeight * 0.5);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [overlay]);

  // White on the photograph at the top of the page, solid everywhere else.
  const clear = overlay && !scrolled && !mobileOpen;

  const handleAnchorNav = (sectionId) => {
    setMobileOpen(false);
    if (location.pathname === '/') {
      const element = document.getElementById(sectionId);
      if (element) {
        glideTo(element);
        return;
      }
    }
    navigate(`/#${sectionId}`);
  };

  const renderItem = (item, className, activeClassName) => {
    const active = item.to && location.pathname === item.to;
    const classes = `${className} ${active ? activeClassName : ''}`;
    return item.to ? (
      <Link
        key={item.label}
        to={item.to}
        aria-current={active ? 'page' : undefined}
        onClick={() => setMobileOpen(false)}
        className={classes}
      >
        {item.label}
      </Link>
    ) : (
      <button key={item.label} type="button" onClick={() => handleAnchorNav(item.id)} className={classes}>
        {item.label}
      </button>
    );
  };

  return (
    <header
      className={`site-header top-0 z-40 w-full transition-[background-color,box-shadow] duration-300 ${overlay ? 'fixed' : 'sticky'} ${
        clear ? 'bg-transparent' : 'bg-white shadow-[0_1px_0_0_#DCE7F2]'
      }`}
    >
      <div className="frame flex h-14 items-stretch sm:h-[4.5rem] justify-between gap-6">
        <Link to="/" onClick={() => setMobileOpen(false)} aria-label="Wanderly home" className="flex items-center">
          <WanderlyLogo compact light={clear} />
        </Link>

        <nav className="hidden items-stretch gap-8 md:flex" aria-label="Main navigation">
          {NAV_ITEMS.map((item) =>
            renderItem(
              item,
              `flex items-center border-b-2 border-t-2 border-transparent text-[15px] font-medium transition-colors ${
                clear ? 'text-white hover:text-pale' : 'text-ink hover:text-action'
              }`,
              clear ? '!border-b-white font-semibold' : '!border-b-action font-semibold'
            )
          )}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          {isLoading ? (
            <div className="h-9 w-40" aria-hidden="true" />
          ) : isAuthenticated ? (
            <>
              <Link
                to="/settings"
                title="Account settings"
                className={`mr-1 flex items-center gap-2 rounded px-1.5 py-1 transition-colors ${clear ? 'text-white hover:bg-white/15' : 'text-ink hover:bg-wash'}`}
              >
                <MemberAvatar name={user.name} color={user.avatarColor} size="sm" />
                <span className="hidden max-w-[140px] truncate text-sm font-medium lg:block">
                  {user.name}
                </span>
              </Link>
              <Button to="/dashboard" size="sm">
                Dashboard
              </Button>
              <button
                type="button"
                onClick={() => setLogoutConfirmOpen(true)}
                title="Log out"
                aria-label="Log out"
                className={`tap flex h-9 w-9 items-center justify-center rounded ${clear ? 'text-white hover:bg-white/15' : 'text-muted hover:bg-wash hover:text-ink'}`}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <Button to="/login" variant="ghost" size="sm" className={clear ? '!text-white hover:!bg-white/15' : '!text-ink'}>
                Log in
              </Button>
              <Button to="/signup" size="sm" variant={clear ? 'inverse' : 'primary'}>
                Sign up
              </Button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((open) => !open)}
          className={`tap -mr-2 my-auto flex h-11 w-11 items-center justify-center rounded md:hidden ${clear ? 'text-white' : 'text-ink hover:bg-wash'}`}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="menu-drop absolute inset-x-0 top-full max-h-[calc(100dvh-4.5rem)] overflow-y-auto border-b-2 border-navy bg-white md:hidden">
          <nav className="frame flex flex-col" aria-label="Mobile navigation">
            {NAV_ITEMS.map((item) =>
              renderItem(
                item,
                'border-b border-line py-4 text-left text-xl font-semibold tracking-[-0.015em] text-ink',
                '!text-action'
              )
            )}
          </nav>

          <div className="frame flex flex-col gap-2.5 py-5">
            {isLoading ? null : isAuthenticated && user ? (
              <>
                <div className="mb-2 flex items-center gap-3">
                  <MemberAvatar name={user.name} color={user.avatarColor} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                    <p className="truncate text-sm text-muted">{user.email}</p>
                  </div>
                </div>
                <Button to="/dashboard" onClick={() => setMobileOpen(false)}>
                  Go to dashboard
                </Button>
                <Button to="/trips/new" variant="outline" onClick={() => setMobileOpen(false)}>
                  Plan a new trip
                </Button>
                <Button to="/settings" variant="outline" onClick={() => setMobileOpen(false)}>
                  Account settings
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setMobileOpen(false);
                    setLogoutConfirmOpen(true);
                  }}
                >
                  Log out
                </Button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <Button to="/login" variant="outline" onClick={() => setMobileOpen(false)}>
                  Log in
                </Button>
                <Button to="/signup" onClick={() => setMobileOpen(false)}>
                  Sign up
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      <LogoutConfirmModal
        isOpen={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={() => {
          setLogoutConfirmOpen(false);
          logout('/');
        }}
        userEmail={user?.email}
      />
    </header>
  );
}
