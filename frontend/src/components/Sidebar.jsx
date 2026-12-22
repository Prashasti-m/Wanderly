import React, { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  PlusCircle,
  Compass,
  Home,
  LogOut,
  X,
} from 'lucide-react';
import WanderlyLogo from '../assets/WanderlyLogo';
import LogoutConfirmModal from './LogoutConfirmModal';
import MemberAvatar from './MemberAvatar';
import { useAuth } from '../context/AuthContext';
import { useTrips } from '../context/TripContext';

export default function Sidebar({ isOpenMobile, onCloseMobile }) {
  const { user, logout } = useAuth();
  const { trips, invitations } = useTrips();
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  const navLinks = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, badge: invitations.length },
    { to: '/trips/new', label: 'Create Trip', icon: PlusCircle },
    { to: '/explore', label: 'Explore Destinations', icon: Compass },
    { to: '/', label: 'Home Page', icon: Home },
  ];

  const recentTrips = trips.slice(0, 3);

  const handleConfirmLogout = () => {
    setLogoutConfirmOpen(false);
    onCloseMobile?.();
    logout('/');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between overflow-y-auto bg-white border-r border-slate-200/80 px-4 py-5">
      <div>
        <div className="flex items-center justify-between px-2">
          <Link to="/" onClick={onCloseMobile}>
            <WanderlyLogo showTagline />
          </Link>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
              aria-label="Close sidebar"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <nav className="mt-8 space-y-1" aria-label="Dashboard navigation">
          {navLinks.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={onCloseMobile}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-[#087E83] text-white shadow-sm'
                      : 'text-[#42526E] hover:bg-[#F8FAFC] hover:text-[#087E83]'
                  }`
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4.5 w-4.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge > 0 && (
                  <span className="shrink-0 rounded-full bg-[#F08E35] px-2 py-0.5 text-[10px] font-bold text-white">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {recentTrips.length > 0 && (
          <div className="mt-8">
            <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Your Trips
            </p>
            <div className="mt-2.5 space-y-1">
              {recentTrips.map((trip) => (
                <NavLink
                  key={trip.id}
                  to={`/trips/${trip.id}`}
                  onClick={onCloseMobile}
                  className={({ isActive }) =>
                    `flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-[#087E83]/10 text-[#087E83] font-semibold'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-[#172B4D]'
                    }`
                  }
                >
                  <span className="truncate">{trip.name}</span>
                  <span className="ml-2 shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                    {trip.members?.length || 1}
                  </span>
                </NavLink>
              ))}
            </div>
          </div>
        )}

      </div>

      {/* User profile footer */}
      <div className="mt-6 border-t border-slate-100 pt-4">
        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#F8FAFC] p-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <MemberAvatar name={user.name} color={user.avatarColor} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[#172B4D]">{user.name}</p>
                <p className="truncate text-[11px] text-slate-500">{user.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLogoutConfirmOpen(true)}
              title="Log out"
              aria-label="Log out"
              className="rounded-xl p-2 text-slate-400 hover:bg-white hover:text-rose-600 transition-colors"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <Link
            to="/login"
            onClick={onCloseMobile}
            className="block w-full rounded-xl bg-[#087E83] py-2.5 text-center text-xs font-semibold text-white hover:bg-[#066367]"
          >
            Sign In to Sync Trips
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#172B4D]/40 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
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
