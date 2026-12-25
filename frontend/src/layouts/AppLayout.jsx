import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, Plus } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import WanderlyLogo from '../assets/WanderlyLogo';
import MemberAvatar from '../components/MemberAvatar';
import { useAuth } from '../context/AuthContext';

export default function AppLayout({ children, title, subtitle, headerActions }) {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const { user } = useAuth();

  return (
    <div className="flex min-h-screen bg-[#F5F9FE] text-[#172B45]">
      <Sidebar
        isOpenMobile={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-[#DCE7F2] bg-white/90 backdrop-blur-md">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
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
                  <h1 className="truncate font-display text-lg font-bold text-[#172B45]">
                    {title}
                  </h1>
                  {subtitle && <p className="truncate text-xs text-slate-500">{subtitle}</p>}
                </div>
              )}
            </div>

            <div className="flex items-center gap-3">
              {headerActions}
              <Link
                to="/trips/new"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#397FC5] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#123B63] transition-colors"
              >
                <Plus className="h-4 w-4" />
                New Trip
              </Link>
              {user && (
                <Link
                  to="/settings"
                  title="Account Settings"
                  className="hidden md:flex items-center gap-2 pl-2 border-l border-slate-200 hover:opacity-80 transition-opacity"
                >
                  <MemberAvatar name={user.name} color={user.avatarColor} size="sm" />
                  <span className="max-w-[160px] truncate text-xs font-semibold text-[#172B45]">
                    {user.name}
                  </span>
                </Link>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
