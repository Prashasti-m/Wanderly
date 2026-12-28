import React, { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  CirclePlus,
  Compass,
  House,
  LogOut,
  Settings,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import WanderlyLogo from '../assets/WanderlyLogo';
import LogoutConfirmModal from './LogoutConfirmModal';
import MemberAvatar from './MemberAvatar';
import { useAuth } from '../context/AuthContext';
import { useTrips } from '../context/TripContext';

export default function Sidebar({ isOpenMobile, onCloseMobile }) {
  const { user, isLoading, logout } = useAuth();
  const { invitations } = useTrips();
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const navLinks = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, badge: invitations.length },
    { to: '/trips/new', label: 'Create Trip', icon: CirclePlus },
    { to: '/explore', label: 'Explore Destinations', icon: Compass },
    { to: '/settings', label: 'Account Settings', icon: Settings },
    { to: '/', label: 'Home Page', icon: House },
  ];

  const handleConfirmLogout = () => {
    setLogoutConfirmOpen(false);
    onCloseMobile?.();
    logout('/');
  };

  const sidebarContent = (
    <div className={`relative flex h-full w-full flex-col justify-between overflow-hidden border-r border-white/[0.08] bg-[linear-gradient(180deg,#102B55_0%,#0E264D_58%,#0B2145_100%)] px-3 pb-5 pt-0 shadow-[10px_0_28px_-18px_rgba(11,33,69,0.65)] transition-[width] ${collapsed ? 'lg:px-2.5' : 'lg:px-3.5'}`}>
      <div className="relative z-10">
        <div className="relative flex h-[106px] items-center border-b border-[rgba(255,255,255,0.12)] px-1">
          <Link to="/" onClick={onCloseMobile} className="min-w-0 max-w-full">
            {collapsed && !isOpenMobile ? (
              <div className="flex h-10 w-10 items-center justify-center">
                <img src="/images/wanderly-logo.svg" alt="Wanderly" className="h-9 w-9" />
              </div>
            ) : (
              <WanderlyLogo light showTagline compact />
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            className="absolute right-0 hidden h-8 w-8 items-center justify-center rounded-lg text-white/50 transition-colors hover:bg-white/10 hover:text-white lg:flex"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="absolute right-0 lg:hidden rounded-xl p-1.5 text-white/70 hover:bg-white/10"
              aria-label="Close sidebar"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <nav className="mt-4 space-y-1.5 px-0.5" aria-label="Dashboard navigation">
          {navLinks.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={onCloseMobile}
                className={({ isActive }) =>
                  `flex min-h-[46px] w-full min-w-0 items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-[13.5px] font-semibold transition-all duration-200 ${
                    isActive
                      ? 'bg-[linear-gradient(135deg,#2573EC_0%,#1559CE_100%)] text-white shadow-[0_10px_24px_-6px_rgba(37,115,236,0.75),inset_0_1px_0_rgba(255,255,255,0.22)]'
                      : 'text-[#C5D5EE] hover:translate-x-0.5 hover:bg-white/[0.08] hover:text-white'
                  }`
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="h-5 w-5 shrink-0 text-[#A9D7FF]" />
                  {(!collapsed || isOpenMobile) && <span className="truncate">{item.label}</span>}
                </span>
                {item.badge > 0 && (!collapsed || isOpenMobile) && (
                  <span className="shrink-0 rounded-full bg-[#F08E35] px-2 py-0.5 text-[10px] font-bold text-white">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

      </div>

      {(!collapsed || isOpenMobile) ? (
        <div
          className="pointer-events-none absolute bottom-[92px] left-0 z-0 h-[136px] w-full overflow-hidden"
          aria-hidden="true"
        >
          <svg viewBox="0 0 275 136" preserveAspectRatio="xMidYMax slice" className="h-full w-full" fill="none">
            {/* Low-opacity mountain silhouettes */}
            <path d="M-8 136L46 92L94 120L146 84L198 118L244 90L283 136H-8Z" fill="#1D4786" opacity="0.22" />
            <path d="M18 136L78 102L126 126L180 96L238 136H18Z" fill="#28589E" opacity="0.16" />
            {/* Thin dashed flight path */}
            <path
              d="M-10 98C36 86 68 104 104 78C138 54 168 48 214 30"
              stroke="#A9D7FF"
              strokeWidth="1.1"
              strokeDasharray="4 6"
              strokeLinecap="round"
              opacity="0.28"
            />
            {/* Small airplane silhouette along path */}
            <g transform="translate(216 29) rotate(-21)" fill="#CFE8FF" opacity="0.42">
              <path d="M-9 1l18-4.5-4.5 4.5 4.5 4.5-18-4.5z" />
              <path d="M1.5-1l5.5-6 1.8 1-3.5 6M1.5 2.5l5.5 6 1.8-1-3.5-6" />
            </g>
          </svg>
        </div>
      ) : (
        <div
          className="pointer-events-none absolute bottom-[92px] left-0 z-0 h-[84px] w-full overflow-hidden"
          aria-hidden="true"
        >
          <svg viewBox="0 0 76 84" preserveAspectRatio="xMidYMax slice" className="h-full w-full" fill="none">
            <path d="M-6 84L26 54L52 72L82 48V84H-6Z" fill="#1D4786" opacity="0.22" />
          </svg>
        </div>
      )}

      {/* User profile footer */}
      <div className="relative z-10 mt-6 border-t border-[rgba(255,255,255,0.10)] pt-4">
        {user ? (
          <div className={`mx-auto flex min-w-0 items-center justify-between gap-2 rounded-[14px] border border-[rgba(169,215,255,0.16)] bg-[#0D254B]/70 p-2.5 shadow-[0_10px_24px_-16px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-md ${collapsed && !isOpenMobile ? 'justify-center' : 'w-full'}`}>
            <Link
              to="/settings"
              onClick={onCloseMobile}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-0.5 pr-1 hover:bg-white/10 transition-colors"
              title="Account Settings"
            >
              <MemberAvatar name={user.name} color={user.avatarColor} size="sm" />
              {(!collapsed || isOpenMobile) && (
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-white">{user.name}</p>
                  <p className="truncate text-[11px] text-white/60">{user.email}</p>
                </div>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setLogoutConfirmOpen(true)}
              title="Log out"
              aria-label="Log out"
              className="rounded-xl p-2 text-white/60 hover:bg-white/10 hover:text-white transition-colors"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : !isLoading ? (
          <Link
            to="/login"
            onClick={onCloseMobile}
            className="block w-full rounded-xl bg-[#397FC5] py-2.5 text-center text-xs font-semibold text-white hover:bg-[#78B8ED]"
          >
            Sign In to Sync Trips
          </Link>
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        className="sticky top-0 hidden h-screen shrink-0 lg:block"
        style={{
          width: collapsed ? '76px' : '275px',
          flexBasis: collapsed ? '76px' : '275px',
          transition: 'width 180ms ease, flex-basis 180ms ease',
        }}
      >
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#172B45]/40 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full w-[304px] max-w-[85vw] shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}

      <LogoutConfirmModal
        isOpen={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={handleConfirmLogout}
        userEmail={user?.email}
      />
    </>
  );
}
