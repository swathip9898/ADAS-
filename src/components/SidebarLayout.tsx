import React, { useState } from 'react';
import {
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  FolderKanban,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import type { AuthUser } from '../types';

export type AdminTab =
  | 'dashboard'
  | 'categories'
  | 'nominees'
  | 'jury'
  | 'evaluations'
  | 'results'
  | 'reports'
  | 'settings';

export type JuryTab =
  | 'dashboard'
  | 'categories'
  | 'evaluations'
  | 'completed'
  | 'profile';

interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

export function SidebarLayout({
  user,
  activeTab,
  onSelectTab,
  onLogout,
  evaluationPeriodOpen,
  children,
}: {
  user: AuthUser;
  activeTab: string;
  onSelectTab: (tab: string) => void;
  onLogout: () => void;
  evaluationPeriodOpen: boolean;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const adminNav: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'categories', label: 'Award Categories', icon: <FolderKanban className="h-4 w-4" /> },
    { id: 'nominees', label: 'Nominees', icon: <Award className="h-4 w-4" /> },
    { id: 'jury', label: 'Jury Management', icon: <Users className="h-4 w-4" /> },
    { id: 'evaluations', label: 'Evaluations', icon: <ClipboardCheck className="h-4 w-4" /> },
    { id: 'results', label: 'Results & Rankings', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'reports', label: 'Reports', icon: <FileSpreadsheet className="h-4 w-4" /> },
    { id: 'settings', label: 'Settings & Import', icon: <Settings className="h-4 w-4" /> },
  ];

  const juryNav: NavItem[] = [
    { id: 'dashboard', label: 'My Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'categories', label: 'My Categories', icon: <FolderKanban className="h-4 w-4" /> },
    { id: 'evaluations', label: 'My Evaluations', icon: <ClipboardCheck className="h-4 w-4" /> },
    { id: 'completed', label: 'Completed Evaluations', icon: <CheckCircle2 className="h-4 w-4" /> },
    { id: 'profile', label: 'Profile', icon: <UserCircle className="h-4 w-4" /> },
  ];

  const navItems = user.role === 'admin' ? adminNav : juryNav;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0F1B2D] text-slate-100">
      {/* Brand */}
      <div className="border-b border-white/10 px-5 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#C59B27]/15 ring-1 ring-[#C59B27]/40">
            <Award className="h-5 w-5 text-[#E5BE53]" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold tracking-tight text-white">
              ADAS Excellence
            </div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[#E5BE53]">
              Awards 2026 · Jury Portal
            </div>
          </div>
        </div>
      </div>

      {/* Role & Period status */}
      <div className="border-b border-white/10 px-5 py-3">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
            <ShieldCheck className="h-3.5 w-3.5 text-[#E5BE53]" />
            {user.role === 'admin' ? 'Administrator' : 'Jury Member'}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
              evaluationPeriodOpen
                ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30'
                : 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/30'
            }`}
          >
            {!evaluationPeriodOpen && <Lock className="h-2.5 w-2.5" />}
            {evaluationPeriodOpen ? 'Open' : 'Closed'}
          </span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                onSelectTab(item.id);
                setMobileOpen(false);
              }}
              className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
                active
                  ? 'bg-white/10 text-white shadow-xs ring-1 ring-[#C59B27]/40'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <span className={active ? 'text-[#E5BE53]' : 'text-slate-400'}>{item.icon}</span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* User Footer */}
      <div className="border-t border-white/10 p-4">
        <div className="mb-3 rounded-lg bg-white/5 px-3 py-2.5">
          <div className="truncate text-sm font-medium text-white">{user.fullName}</div>
          <div className="truncate text-xs text-slate-400">{user.email}</div>
        </div>
        <button
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F7F8FA]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      {/* Mobile / Tablet Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0F1B2D]/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[80vw]">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* Tablet / Mobile Topbar */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-xs lg:hidden">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-[#B8860B]" />
              <span className="text-sm font-semibold text-[#0F1B2D]">
                ADAS Excellence Awards
              </span>
            </div>
          </div>
          <span className="text-xs font-medium text-slate-500">{user.fullName}</span>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
