import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, Compass, LogOut, LayoutDashboard, Settings } from 'lucide-react';
import WanderlyLogo from '../assets/WanderlyLogo';
import Button from './Button';
import LogoutConfirmModal from './LogoutConfirmModal';
import MemberAvatar from './MemberAvatar';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleAnchorNav = (sectionId) => {
    setMobileOpen(false);
    if (location.pathname === '/') {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    navigate(`/#${sectionId}`);
  };

  const navItems = [
    { label: 'Home', type: 'route', to: '/' },
    { label: 'Explore', type: 'route', to: '/explore' },
    { label: 'How It Works', type: 'anchor', id: 'how-it-works' },
    { label: 'About', type: 'anchor', id: 'about' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" onClick={() => setMobileOpen(false)} aria-label="Wanderly Home">
          <WanderlyLogo />
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-8" aria-label="Main navigation">
          {navItems.map((item) =>
            item.type === 'route' ? (
              <Link
                key={item.label}
                to={item.to}
                className={`text-sm font-medium transition-colors hover:text-[#0866E9] ${
                  location.pathname === item.to ? 'text-[#0866E9] font-semibold' : 'text-[#64748B]'
                }`}
              >
                {item.label}
              </Link>
            ) : (
              <button
                key={item.label}
                type="button"
                onClick={() => handleAnchorNav(item.id)}
                className="text-sm font-medium text-[#64748B] transition-colors hover:text-[#0866E9]"
              >
                {item.label}
              </button>
            )
          )}
        </nav>

        {/* Desktop Auth Actions */}
        <div className="hidden md:flex items-center gap-3">
          {isLoading ? (
            <div className="h-8 w-36" aria-hidden="true" />
          ) : isAuthenticated ? (
            <>
              <Link to="/dashboard">
                <Button
                  variant="secondary"
                  size="sm"
                  iconLeft={<LayoutDashboard className="h-4 w-4" />}
                >
                  Dashboard
                </Button>
              </Link>
              <Link
                to="/trips/new"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0866E9] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#102A50] transition-colors"
              >
                <Compass className="h-3.5 w-3.5" />
                Plan Trip
              </Link>
              <div className="ml-1 flex items-center gap-2 border-l border-slate-200 pl-3">
                <Link
                  to="/settings"
                  title="Account Settings"
                  className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-slate-100 transition-colors"
                >
                  <MemberAvatar name={user.name} color={user.avatarColor} size="sm" />
                  <span className="max-w-[140px] truncate text-xs font-semibold text-[#102A50]">
                    {user.name}
                  </span>
                  <Settings className="h-3.5 w-3.5 text-slate-400" />
                </Link>
                <button
                  type="button"
                  onClick={() => setLogoutConfirmOpen(true)}
                  title="Log out"
                  aria-label="Log out"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : (
            <>
              <Link to="/login">
                <Button variant="ghost" size="sm">
                  Login
                </Button>
              </Link>
              <Link to="/signup">
                <Button variant="primary" size="sm">
                  Sign Up
                </Button>
              </Link>
            </>
          )}
        </div>

        {/* Mobile Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#102A50] hover:bg-slate-100"
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="mobile-nav-panel md:hidden border-t border-slate-100 bg-white px-4 pb-5 pt-3 shadow-lg">
          <div className="flex flex-col gap-1">
            {navItems.map((item) =>
              item.type === 'route' ? (
                <Link
                  key={item.label}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={`flex min-h-11 items-center rounded-xl px-3 py-3 text-sm font-medium ${
                    location.pathname === item.to
                      ? 'bg-[#0866E9]/10 text-[#0866E9] font-semibold'
                      : 'text-[#64748B] hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </Link>
              ) : (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleAnchorNav(item.id)}
                  className="flex min-h-11 items-center rounded-xl px-3 py-3 text-left text-sm font-medium text-[#64748B] hover:bg-slate-50"
                >
                  {item.label}
                </button>
              )
            )}
          </div>

          <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4">
            {isLoading ? null : isAuthenticated && user ? (
              <>
                <div className="flex items-center gap-2.5 rounded-xl bg-[#F2F6FC] px-3 py-2">
                  <MemberAvatar name={user.name} color={user.avatarColor} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#102A50]">{user.name}</p>
                    <p className="truncate text-[11px] text-slate-500">{user.email}</p>
                  </div>
                </div>
                <Link to="/dashboard" onClick={() => setMobileOpen(false)}>
                  <Button variant="secondary" className="min-h-11 w-full">
                    Go to Dashboard
                  </Button>
                </Link>
                <Link to="/trips/new" onClick={() => setMobileOpen(false)}>
                  <Button variant="primary" className="min-h-11 w-full">
                    Plan a New Trip
                  </Button>
                </Link>
                <Link to="/settings" onClick={() => setMobileOpen(false)}>
                  <Button variant="outline" className="min-h-11 w-full">
                    Account Settings
                  </Button>
                </Link>
                <Button
                  variant="ghost"
                  className="min-h-11 w-full text-rose-600"
                  onClick={() => {
                    setMobileOpen(false);
                    setLogoutConfirmOpen(true);
                  }}
                >
                  Log Out
                </Button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <Link to="/login" onClick={() => setMobileOpen(false)}>
                  <Button variant="outline" className="w-full">
                    Login
                  </Button>
                </Link>
                <Link to="/signup" onClick={() => setMobileOpen(false)}>
                  <Button variant="primary" className="w-full">
                    Sign Up
                  </Button>
                </Link>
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
