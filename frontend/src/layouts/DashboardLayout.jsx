import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Bell,
  BriefcaseBusiness,
  ChevronDown,
  Compass,
  House,
  LogOut,
  Menu,
  Plus,
  Receipt,
  Settings,
  Users,
  X,
} from 'lucide-react';
import WanderlyLogo from '../assets/WanderlyLogo';
import LogoutConfirmModal from '../components/LogoutConfirmModal';
import MemberAvatar from '../components/MemberAvatar';
import { useAuth } from '../context/AuthContext';

function isActiveItem(item, location) {
  const tripTab = new URLSearchParams(location.search).get('tab');

  if (item.id === 'dashboard') {
    return location.pathname === '/dashboard' && location.hash !== '#trips';
  }
  if (item.id === 'trips') {
    return location.pathname === '/trips' ||
      (location.pathname === '/dashboard' && location.hash === '#trips') ||
      (location.pathname.startsWith('/trips/') && !['expenses', 'voting'].includes(tripTab));
  }
  if (item.id === 'expenses') {
    return location.pathname === '/expenses' ||
      (location.pathname.startsWith('/trips/') && tripTab === 'expenses');
  }
  if (item.id === 'group') {
    return location.pathname === '/group' ||
      (location.pathname.startsWith('/trips/') && tripTab === 'voting');
  }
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

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', to: '/dashboard', icon: House },
    { id: 'trips', label: 'Trips', to: '/trips', icon: BriefcaseBusiness },
    { id: 'explore', label: 'Explore', to: '/explore', icon: Compass },
    { id: 'expenses', label: 'Expenses', to: '/expenses', icon: Receipt },
    { id: 'group', label: 'Group', to: '/group', icon: Users },
    { id: 'settings', label: 'Settings', to: '/settings', icon: Settings },
  ];

  useEffect(() => {
    if (location.pathname !== '/dashboard' || location.hash !== '#trips') return undefined;

    const frame = window.requestAnimationFrame(() => {
      document.getElementById('trips')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname, location.hash]);

  const renderNavigation = (mobile = false) => (
    <nav
      aria-label="Main navigation"
      className={mobile
        ? 'flex flex-col gap-1 border-t border-slate-100 px-4 py-3'
        : 'hidden items-center gap-1 xl:flex'}
    >
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = isActiveItem(item, location);
        return (
          <Link
            key={item.id}
            to={item.to}
            onClick={() => setMobileMenuOpen(false)}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-2.5 text-[13px] font-semibold transition-colors ${
              active
                ? 'bg-[#E4EEFC] text-[#0866E9]'
                : 'text-[#334968] hover:bg-[#F2F6FC] hover:text-[#0866E9]'
            } min-h-11 ${mobile ? 'w-full justify-start' : ''}`}
          >
            <Icon className="h-[17px] w-[17px] shrink-0" strokeWidth={2} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F2F6FC] text-[#102A50]">
      <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex h-[72px] w-full items-center justify-between gap-3 px-[3%]">
          <Link to="/" aria-label="Wanderly home" className="shrink-0">
            <WanderlyLogo compact showTagline />
          </Link>

          {renderNavigation()}

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <Link
              to="/trips/new"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#0866E9] px-3.5 text-[13px] font-bold text-white shadow-[0_6px_14px_-7px_rgba(8,102,233,0.75)] transition-colors hover:bg-[#075BD8] xl:h-10 xl:px-5"
            >
              <Plus className="h-4 w-4" strokeWidth={2.5} />
              <span className="hidden sm:inline">New Trip</span>
            </Link>

            <button
              type="button"
              onClick={onShowInvitations}
              aria-label={invitationCount ? `${invitationCount} pending invitations` : 'Invitations'}
              className="relative inline-flex h-11 w-11 items-center justify-center rounded-full text-[#334968] transition-colors hover:bg-[#F2F6FC] xl:h-10 xl:w-10"
            >
              <Bell className="h-5 w-5" />
              {invitationCount > 0 && (
                <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                  {invitationCount > 9 ? '9+' : invitationCount}
                </span>
              )}
            </button>

            {user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileOpen((open) => !open)}
                  aria-expanded={profileOpen}
                  aria-haspopup="menu"
                  aria-label={`Open ${user.name}'s profile menu`}
                  className="inline-flex items-center gap-1.5 rounded-full p-1 transition-colors hover:bg-[#F2F6FC]"
                >
                  <MemberAvatar name={user.name} color={user.avatarColor} size="sm" />
                  <ChevronDown className={`hidden h-3.5 w-3.5 text-[#64748B] transition-transform sm:block ${profileOpen ? 'rotate-180' : ''}`} />
                </button>
                {profileOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-2 w-52 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl"
                  >
                    <Link
                      to="/settings"
                      role="menuitem"
                      onClick={() => setProfileOpen(false)}
                      className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-[#102A50] hover:bg-[#F2F6FC]"
                    >
                      <Settings className="h-4 w-4 text-[#0866E9]" />
                      Account Settings
                    </Link>
                    <Link
                      to="/"
                      role="menuitem"
                      onClick={() => setProfileOpen(false)}
                      className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-[#102A50] hover:bg-[#F2F6FC]"
                    >
                      <House className="h-4 w-4 text-[#0866E9]" />
                      Home Page
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileOpen(false);
                        setLogoutConfirmOpen(true);
                      }}
                      className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <LogOut className="h-4 w-4" />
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
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#334968] transition-colors hover:bg-[#F2F6FC] xl:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {mobileMenuOpen && (
          <div className="mobile-nav-panel border-t border-[#E2E8F0] bg-white xl:hidden">
            {renderNavigation(true)}
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-[1600px] px-[3%] pb-10 pt-4 sm:pt-5">
        {children}
      </main>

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
