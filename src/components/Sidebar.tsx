import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  ChevronDown,
  ChevronRight,
  Clock,
  Cpu,
  Eye,
  Home,
  ListTodo,
  Moon,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { SettingsSubTab, TabId, ThemeMode } from '../types/lensa';

interface SidebarProps {
  activeTab: TabId;
  settingsSubTab: SettingsSubTab;
  onSelectTab: (tab: TabId) => void;
  onSelectSettingsSubTab: (subTab: SettingsSubTab) => void;
  theme: ThemeMode;
  onToggleTheme: (next: ThemeMode) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  ruleCount: number;
  sessionCount: number;
  taskCount: number;
}

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'sessions', label: 'Sesi & Daftar Kerja', icon: ListTodo },
  { id: 'focus-desk', label: 'Meja Fokus', icon: Activity },
  { id: 'rules', label: 'Aturan & Privasi', icon: Shield },
  { id: 'summary', label: 'Ringkasan Harian', icon: BarChart3 },
  { id: 'settings', label: 'Pengaturan', icon: SlidersHorizontal },
];

const SETTINGS_SUBMENU: Array<{
  id: SettingsSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'ai', label: 'AI', icon: Cpu },
  { id: 'pomodoro', label: 'Pomodoro', icon: Clock },
  { id: 'permissions', label: 'Izin', icon: ShieldCheck },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  settingsSubTab,
  onSelectTab,
  onSelectSettingsSubTab,
  theme,
  onToggleTheme,
  mobileOpen,
  onCloseMobile,
  ruleCount,
  sessionCount,
  taskCount,
}) => {
  const isDark = theme === 'dark';
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);

  const handleToggleTheme = () => {
    onToggleTheme(isDark ? 'light' : 'dark');
  };

  const handleDesktopNavClick = (id: TabId) => {
    if (id === 'settings') {
      if (activeTab === 'settings') {
        setSettingsMenuOpen((prev) => !prev);
      } else {
        onSelectTab('settings');
        setSettingsMenuOpen(true);
      }
      return;
    }
    setSettingsMenuOpen(false);
    onSelectTab(id);
  };

  const handleChooseSubTab = (sub: SettingsSubTab) => {
    onSelectTab('settings');
    onSelectSettingsSubTab(sub);
    setSettingsMenuOpen(false);
    onCloseMobile();
  };

  return (
    <>
      {/* Desktop Slim Icon Rail (64px wide) */}
      <aside
        aria-label="Bilah navigasi utama"
        data-testid="slim-navbar"
        className="hidden lg:flex w-16 shrink-0 flex-col items-center justify-between border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] h-screen sticky top-0 py-5 z-30 select-none"
      >
        {/* Top Brand Mark */}
        <button
          type="button"
          onClick={() => {
            setSettingsMenuOpen(false);
            onSelectTab('home');
          }}
          aria-label="Lensa Fokus: Kembali ke Home"
          title="Lensa Fokus"
          className="group relative flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
        >
          <span
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-focus-solid)] text-white shadow-xs"
            aria-hidden="true"
          >
            <Eye className="h-4 w-4" />
          </span>
          <span
            role="tooltip"
            className="pointer-events-none absolute left-full ml-3 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] shadow-md opacity-0 translate-x-[-4px] group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 transition-all duration-150 whitespace-nowrap z-50"
          >
            Lensa Fokus
          </span>
        </button>

        {/* Vertically Centered Icon Navigation Stack */}
        <nav
          aria-label="Navigasi utama"
          className="flex flex-col items-center gap-2 w-full"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const isSettingsItem = item.id === 'settings';
            const badgeCount =
              item.id === 'sessions'
                ? taskCount
                : item.id === 'rules'
                ? ruleCount
                : item.id === 'summary'
                ? sessionCount
                : null;

            return (
              <div key={item.id} className="relative w-full flex justify-center">
                {isActive && (
                  <span
                    aria-hidden="true"
                    data-testid={`nav-indicator-${item.id}`}
                    className="absolute right-0 top-1/2 -translate-y-1/2 h-7 w-[2.5px] rounded-l-full bg-[var(--accent-focus)]"
                  />
                )}

                <button
                  type="button"
                  onClick={() => handleDesktopNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  aria-expanded={isSettingsItem ? settingsMenuOpen : undefined}
                  aria-haspopup={isSettingsItem ? 'menu' : undefined}
                  aria-label={item.label}
                  className={`group relative flex h-11 w-11 items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)] ${
                    isActive
                      ? 'text-[var(--accent-focus)] bg-[var(--bg-subtle)]/75'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]/60'
                  }`}
                >
                  <Icon className="h-[19px] w-[19px]" />

                  {!(isSettingsItem && settingsMenuOpen) && (
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute left-full ml-3.5 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] shadow-md opacity-0 translate-x-[-4px] group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 transition-all duration-150 whitespace-nowrap z-50 flex items-center gap-2"
                    >
                      <span>{item.label}</span>
                      {badgeCount !== null && (
                        <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                          {badgeCount}
                        </span>
                      )}
                    </span>
                  )}
                </button>

                {isSettingsItem && settingsMenuOpen && (
                  <>
                    <button
                      type="button"
                      aria-label="Tutup submenu pengaturan"
                      onClick={() => setSettingsMenuOpen(false)}
                      className="fixed inset-0 z-40 cursor-default bg-transparent"
                    />
                    <div
                      role="menu"
                      aria-label="Submenu Pengaturan"
                      data-testid="settings-submenu-flyout"
                      className="absolute left-full ml-3 top-1/2 -translate-y-1/2 z-50 w-44 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 shadow-xl space-y-0.5"
                    >
                      {SETTINGS_SUBMENU.map((sub) => {
                        const SubIcon = sub.icon;
                        const isSubActive = activeTab === 'settings' && settingsSubTab === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            role="menuitem"
                            onClick={() => handleChooseSubTab(sub.id)}
                            className={`w-full text-left flex items-center gap-2.5 px-2.5 py-2 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)] ${
                              isSubActive
                                ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]/60'
                            }`}
                          >
                            <SubIcon
                              aria-hidden="true"
                              className={`h-4 w-4 shrink-0 ${
                                isSubActive
                                  ? 'text-[var(--accent-focus)]'
                                  : 'text-[var(--text-muted)]'
                              }`}
                            />
                            <span className="text-xs font-medium text-[var(--text-primary)]">
                              {sub.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </nav>

        {/* Bottom Zone: Theme Icon + Mini Pill Toggle Switch */}
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={isDark}
            aria-label={
              isDark
                ? 'Mode Night Desk aktif, ganti ke Warm Paper'
                : 'Mode Warm Paper aktif, ganti ke Night Desk'
            }
            onClick={handleToggleTheme}
            className="group relative flex flex-col items-center gap-2 py-1.5 px-2 rounded-xl hover:bg-[var(--bg-subtle)]/60 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
          >
            {isDark ? (
              <Moon className="h-[18px] w-[18px] text-[var(--accent-focus)]" />
            ) : (
              <Sun className="h-[18px] w-[18px] text-[var(--text-secondary)]" />
            )}

            <span
              aria-hidden="true"
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                isDark ? 'bg-[var(--accent-focus-solid)]' : 'bg-[var(--border-hairline)]'
              }`}
            >
              <span
                className={`inline-block h-3 w-3 rounded-full bg-white shadow-xs transition-transform ${
                  isDark ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </span>

            <span
              role="tooltip"
              className="pointer-events-none absolute left-full ml-3.5 bottom-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] shadow-md opacity-0 translate-x-[-4px] group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 transition-all duration-150 whitespace-nowrap z-50"
            >
              {isDark ? 'Tema: Night Desk' : 'Tema: Warm Paper'}
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <button
            type="button"
            aria-label="Tutup menu latar belakang"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/40"
          />
          <aside className="relative w-72 max-w-[85vw] h-full border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] z-10 flex flex-col justify-between">
            <div className="overflow-y-auto">
              <div className="flex items-center justify-between px-5 py-5 border-b border-[var(--border-hairline)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-focus-solid)] text-white"
                    aria-hidden="true"
                  >
                    <Eye className="h-4 w-4" />
                  </span>
                  <span className="font-[family-name:var(--font-display)] text-lg font-semibold tracking-tight whitespace-nowrap truncate">
                    Lensa Fokus
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label="Tutup navigasi"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <nav aria-label="Navigasi seluler" className="px-3 py-4 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  const isSettingsItem = item.id === 'settings';
                  const metaCount =
                    item.id === 'sessions'
                      ? `${taskCount}`
                      : item.id === 'rules'
                      ? `${ruleCount}`
                      : item.id === 'summary'
                      ? `${sessionCount}`
                      : null;

                  if (isSettingsItem) {
                    const expanded = settingsMenuOpen || activeTab === 'settings';
                    return (
                      <div key={item.id} className="space-y-1">
                        <button
                          type="button"
                          onClick={() => setSettingsMenuOpen((prev) => !prev)}
                          aria-expanded={expanded}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                            isActive
                              ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]/60'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              className={`h-4 w-4 shrink-0 ${
                                isActive
                                  ? 'text-[var(--accent-focus)]'
                                  : 'text-[var(--text-muted)]'
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {expanded ? (
                            <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
                          )}
                        </button>

                        {expanded && (
                          <div className="pl-6 space-y-1">
                            {SETTINGS_SUBMENU.map((sub) => {
                              const SubIcon = sub.icon;
                              const isSubActive =
                                activeTab === 'settings' && settingsSubTab === sub.id;
                              return (
                                <button
                                  key={sub.id}
                                  type="button"
                                  onClick={() => handleChooseSubTab(sub.id)}
                                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                                    isSubActive
                                      ? 'bg-[var(--bg-subtle)] text-[var(--accent-focus)]'
                                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]/60'
                                  }`}
                                >
                                  <SubIcon className="h-3.5 w-3.5 shrink-0" />
                                  <span>{sub.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectTab(item.id);
                        onCloseMobile();
                      }}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]/60'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? 'text-[var(--accent-focus)]' : 'text-[var(--text-muted)]'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {metaCount !== null && (
                        <span className="font-mono text-xs tabular-nums text-[var(--text-muted)] shrink-0">
                          {metaCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="p-4 border-t border-[var(--border-hairline)]">
              <p className="text-xs text-[var(--text-muted)] mb-2">Tema Dashboard & Overlay</p>
              <div
                role="group"
                aria-label="Pilih tema tampilan"
                className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--bg-subtle)]"
              >
                <button
                  type="button"
                  onClick={() => onToggleTheme('light')}
                  aria-pressed={theme === 'light'}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    theme === 'light'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5 shrink-0" />
                  <span>Warm Paper</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleTheme('dark')}
                  aria-pressed={theme === 'dark'}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    theme === 'dark'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5 shrink-0" />
                  <span>Night Desk</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
