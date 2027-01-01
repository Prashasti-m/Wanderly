import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, ChevronDown, House, LogOut, Menu, Plus, Settings, X } from 'lucide-react';
import WanderlyLogo from '../assets/WanderlyLogo';
import Button from '../components/Button';
import LogoutConfirmModal from '../components/LogoutConfirmModal';
import PhoneDock from './PhoneDock';
import MemberAvatar from '../components/MemberAvatar';
import { useAuth } from '../context/AuthContext';

/** Everything inside a trip belongs to Trips, whichever of its tabs is open. */
function isActiveItem(item, location) {
  const onTripsList = location.pathname === '/dashboard' && location.hash === '#trips';
  if (item.id === 'dashboard') return location.pathname === '/dashboard' && !onTripsList;
  if (item.id === 'trips') return location.pathname === '/trips' || location.pathname.startsWith('/trips/') || onTripsList;
  return location.pathname === item.to;
}

export default function DashboardLayout({
  children,
  invitationCount = 0,
  onShowInvitations,
}) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const profileRef = useRef(null);

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', to: '/dashboard' },
    { id: 'trips', label: 'Trips', to: '/trips' },
    { id: 'explore', label: 'Explore', to: '/explore' },
    { id: 'expenses', label: 'Expenses', to: '/expenses' },
    { id: 'group', label: 'Group', to: '/group' },
    { id: 'settings', label: 'Settings', to: '/settings' },
  ];

  useEffect(() => {
    if (location.pathname !== '/dashboard' || location.hash !== '#trips') return undefined;

    const frame = window.requestAnimationFrame(() => {
      document.getElementById('trips')?.scrollIntoView({ block: 'start' });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname, location.hash]);

  // Close the profile menu on an outside press or Escape.
  useEffect(() => {
    if (!profileOpen) return undefined;
    const handlePointer = (event) => {
      if (!profileRef.current?.contains(event.target)) setProfileOpen(false);
    };
    const handleKey = (event) => {
      if (event.key === 'Escape') setProfileOpen(false);
    };
    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [profileOpen]);

  const menuItem =
    'flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm font-medium text-ink transition-colors hover:bg-wash';

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-paper text-ink">
      <header className="site-header sticky top-0 z-40 border-b border-line bg-white">
        <div className="frame flex h-14 items-stretch sm:h-[4.5rem] justify-between gap-4">
          <Link to="/" aria-label="Wanderly home" className="flex shrink-0 items-center">
            <WanderlyLogo compact />
          </Link>

          <nav aria-label="Main navigation" className="hidden items-stretch gap-7 lg:flex">
            {navItems.map((item) => {
              const active = isActiveItem(item, location);
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex items-center text-[15px] transition-colors hover:text-action ${
                    active
                      ? 'font-semibold text-ink'
                      : 'font-medium text-muted'
                  }`}
                >
                  {item.label}
                  {active && <span aria-hidden="true" className="nav-mark absolute inset-x-0 bottom-0 h-0.5 bg-action" />}
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <Button
              to="/trips/new"
              size="sm"
              aria-label="New trip"
              iconLeft={<Plus className="h-4 w-4" strokeWidth={2.25} />}
              className="max-sm:h-11 max-sm:w-11 max-sm:!px-0 max-[359px]:hidden"
            >
              <span className="hidden sm:inline">New trip</span>
            </Button>

            <button
              type="button"
              onClick={onShowInvitations}
              aria-label={invitationCount ? `${invitationCount} pending invitations` : 'Invitations'}
              className="tap relative inline-flex h-10 w-10 items-center justify-center rounded text-ink hover:bg-wash"
            >
              <Bell className="h-5 w-5" strokeWidth={1.75} />
              {invitationCount > 0 && (
                <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-xs font-bold leading-none text-white ring-2 ring-white">
                  {invitationCount > 9 ? '9+' : invitationCount}
                </span>
              )}
            </button>

            {user && (
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((open) => !open)}
                  aria-expanded={profileOpen}
                  aria-haspopup="menu"
                  aria-label={`Open ${user.name}'s profile menu`}
                  className="tap inline-flex items-center gap-1.5 rounded p-1 hover:bg-wash"
                >
                  <MemberAvatar name={user.name} color={user.avatarColor} size="sm" />
                  <ChevronDown
                    className={`hidden h-3.5 w-3.5 text-muted transition-transform duration-200 sm:block ${
                      profileOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {profileOpen && (
                  <div
                    role="menu"
                    className="menu-pop absolute right-0 top-full mt-2 w-60 overflow-hidden rounded-xl bg-white shadow-overlay"
                  >
                    <div className="border-b border-line px-4 py-3">
                      <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                      <p className="truncate text-sm text-muted">{user.email}</p>
                    </div>
                    <Link to="/settings" role="menuitem" onClick={() => setProfileOpen(false)} className={menuItem}>
                      <Settings className="h-4 w-4 text-muted" />
                      Account settings
                    </Link>
                    <Link to="/" role="menuitem" onClick={() => setProfileOpen(false)} className={menuItem}>
                      <House className="h-4 w-4 text-muted" />
                      Home page
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileOpen(false);
                        setLogoutConfirmOpen(true);
                      }}
                      className={`${menuItem} border-t border-line`}
                    >
                      <LogOut className="h-4 w-4 text-muted" />
                      Log out
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="tap -mr-2 inline-flex h-10 w-10 items-center justify-center rounded text-ink hover:bg-wash max-sm:hidden lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="menu-drop absolute inset-x-0 top-full border-b-2 border-navy bg-white lg:hidden"
          >
            <div className="frame flex flex-col pb-3">
              {navItems.map((item) => {
                const active = isActiveItem(item, location);
                return (
                  <Link
                    key={item.id}
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`border-b border-line py-3.5 text-lg font-semibold tracking-[-0.01em] last:border-b-0 ${
                      active ? 'text-action' : 'text-ink'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </nav>
        )}
      </header>

      <main className="frame pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] pt-4 sm:pb-20 sm:pt-10">{children}</main>

      {/* Setting up a trip has its own buttons at the bottom. */}
      {location.pathname !== '/trips/new' && <PhoneDock items={navItems} isActive={(item) => isActiveItem(item, location)} />}

      <LogoutConfirmModal
        isOpen={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={() => {
          setLogoutConfirmOpen(false);
          logout('/');
        }}
        userEmail={user?.email}
      />
    </div>
  );
}
