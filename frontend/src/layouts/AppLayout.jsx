import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, LogOut, Menu, Plus, Settings } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import WanderlyLogo from '../assets/WanderlyLogo';
import MemberAvatar from '../components/MemberAvatar';
import LogoutConfirmModal from '../components/LogoutConfirmModal';
import { useAuth } from '../context/AuthContext';

export default function AppLayout({ children, title, subtitle, headerActions }) {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const { user, logout } = useAuth();

  return (
    <div className="flex min-h-screen max-w-full overflow-x-clip bg-[#F3F6FB] text-[#14284D]">
      <Sidebar
        isOpenMobile={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-[#E5ECF6]/70 bg-[#F3F6FB]/90 backdrop-blur-md">
          <div className="flex h-[70px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="lg:hidden rounded-xl p-2 text-[#172B45] hover:bg-slate-100"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="lg:hidden">
                <Link to="/">
                  <WanderlyLogo />
                </Link>
              </div>
              {title && (
                <div className="hidden lg:block min-w-0">
                  <h1 className="truncate font-display text-[18px] font-bold text-[#14284D]">
                    {title}
                  </h1>
                  {subtitle && <p className="mt-0.5 truncate text-[11px] text-[#71809B]">{subtitle}</p>}
                </div>
              )}
            </div>

            <div className="flex items-center gap-4">
              {headerActions}
              <Link
                to="/trips/new"
                className="hidden sm:inline-flex h-[46px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#2166D1] px-5 text-[13.5px] font-bold leading-none text-white shadow-[0_8px_18px_-4px_rgba(33,102,209,0.42)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#1A56B5] hover:shadow-[0_12px_24px_-6px_rgba(33,102,209,0.52)]"
              >
                <Plus className="h-4 w-4 shrink-0" strokeWidth={2.6} />
                <span className="leading-none">New Trip</span>
              </Link>
              {user && (
                <div className="relative hidden md:block">
                  <button
                    type="button"
                    onClick={() => setProfileOpen((open) => !open)}
                    className="flex items-center gap-2 border-l border-slate-200 pl-3 text-left"
                    aria-expanded={profileOpen}
                    aria-haspopup="menu"
                  >
                    <MemberAvatar name={user.name} color={user.avatarColor} size="sm" />
                    <span className="max-w-[140px] truncate text-xs font-bold text-[#14284D]">
                      {user.name}
                    </span>
                    <ChevronDown className={`h-3.5 w-3.5 text-[#71809B] transition-transform ${profileOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {profileOpen && (
                    <div className="absolute right-0 mt-3 w-52 overflow-hidden rounded-2xl border border-slate-100 bg-white p-1.5 shadow-xl" role="menu">
                      <Link
                        to="/settings"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-[#14284D] hover:bg-[#EFF4FF]"
                        role="menuitem"
                      >
                        <Settings className="h-4 w-4 text-[#1554C7]" />
                        Account Settings
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          setLogoutConfirmOpen(true);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50"
                        role="menuitem"
                      >
                        <LogOut className="h-4 w-4" />
                        Log out
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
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
        </header>

        <main className="flex-1 px-4 pb-8 pt-2 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
