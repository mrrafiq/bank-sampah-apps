import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Bookmark,
  ChevronDown,
  FolderOpen,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Recycle,
  Smartphone,
  Store,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { type ComponentType, useCallback, useEffect, useState } from 'react';
import { AuthView } from './components/AuthView.tsx';
import { ApiClientError, apiRequest } from './lib/api.ts';
import type { AuthStatus, AuthUser, DashboardData, NavSection } from './types.ts';
import { CollectorsView, SalesView } from './views/CollectorsSalesView.tsx';
import { DashboardView } from './views/DashboardView.tsx';
import { DepositsView } from './views/DepositsView.tsx';
import { MembersView } from './views/MembersView.tsx';
import { MobileApiView } from './views/MobileApiView.tsx';
import { WasteCatalogsView, WasteCategoriesView } from './views/WasteMasterView.tsx';
import { WithdrawalsView } from './views/WithdrawalsView.tsx';

interface NavItem {
  id: NavSection;
  label: string;
  group?: string;
  ctaLabel?: string;
  icon: ComponentType<{ className?: string }>;
}

const NAV_GROUPS: Array<{ title?: string; defaultCollapsed?: boolean; items: NavItem[] }> = [
  {
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'members', label: 'Anggota', ctaLabel: 'Tambah Anggota', icon: Users },
    ],
  },
  {
    title: 'Master Data Sampah',
    items: [
      {
        id: 'waste-categories',
        label: 'Kategori Sampah',
        group: 'Master Data Sampah',
        ctaLabel: 'Tambah Kategori',
        icon: Bookmark,
      },
      {
        id: 'waste-catalogs',
        label: 'Katalog Sampah',
        group: 'Master Data Sampah',
        ctaLabel: 'Tambah Item',
        icon: FolderOpen,
      },
    ],
  },
  {
    title: 'Transaksi Anggota',
    items: [
      {
        id: 'deposits',
        label: 'Setor Sampah',
        group: 'Transaksi Anggota',
        ctaLabel: 'Catat Setoran',
        icon: ArrowDownToLine,
      },
      {
        id: 'withdrawals',
        label: 'Penarikan Saldo',
        group: 'Transaksi Anggota',
        ctaLabel: 'Catat Penarikan',
        icon: ArrowUpFromLine,
      },
    ],
  },
  {
    title: 'Transaksi Pengepul',
    items: [
      {
        id: 'collectors',
        label: 'Data Pengepul',
        group: 'Transaksi Pengepul',
        ctaLabel: 'Tambah Pengepul',
        icon: Store,
      },
      {
        id: 'sales',
        label: 'Penjualan Pengepul',
        group: 'Transaksi Pengepul',
        ctaLabel: 'Catat Penjualan',
        icon: Truck,
      },
    ],
  },
  {
    title: 'Integrasi',
    defaultCollapsed: true,
    items: [
      {
        id: 'mobile-api',
        label: 'API Mobile',
        group: 'Integrasi',
        icon: Smartphone,
      },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);
const SIDEBAR_STORAGE_KEY = 'bsd_sidebar_collapsed';
const SIDEBAR_GROUPS_STORAGE_KEY = 'bsd_sidebar_groups_collapsed';

const DEFAULT_COLLAPSED_GROUPS: Record<string, boolean> = Object.fromEntries(
  NAV_GROUPS.filter((g) => g.title).map((g) => [g.title as string, Boolean(g.defaultCollapsed)])
);

function writeStorageValue(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage failures in restricted browser modes
  }
}

function readSidebarPreference(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function readCollapsedGroupsPreference(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(SIDEBAR_GROUPS_STORAGE_KEY);
    if (!raw) return DEFAULT_COLLAPSED_GROUPS;
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const merged: Record<string, boolean> = { ...DEFAULT_COLLAPSED_GROUPS };
      for (const [key, val] of Object.entries(parsed)) {
        if (key in merged && typeof val === 'boolean') {
          merged[key] = val;
        }
      }
      return merged;
    }
  } catch {
    // Ignore invalid storage payload
  }
  return DEFAULT_COLLAPSED_GROUPS;
}

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);

  const [section, setSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readSidebarPreference);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(
    readCollapsedGroupsPreference
  );
  const [createTrigger, setCreateTrigger] = useState(0);

  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);

  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  const checkAuthStatus = useCallback(async () => {
    try {
      const status = await apiRequest<AuthStatus>('/api/v1/auth/status');
      setAuthStatus(status);
      setBootError(null);
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'Gagal terhubung ke server.');
    }
  }, []);

  useEffect(() => {
    checkAuthStatus();
  }, [checkAuthStatus]);

  const loadDashboard = useCallback(async () => {
    if (!token) return;
    setDashboardLoading(true);
    try {
      const data = await apiRequest<DashboardData>('/api/v1/dashboard', { token });
      setDashboardData(data);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        setToken(null);
        setUser(null);
        return;
      }
      notify(err instanceof Error ? err.message : 'Gagal memuat dashboard.', 'error');
    } finally {
      setDashboardLoading(false);
    }
  }, [token, notify]);

  useEffect(() => {
    if (token && section === 'dashboard') {
      loadDashboard();
    }
  }, [token, section, loadDashboard]);

  function setGroupCollapsed(groupTitle: string, nextCollapsed: boolean) {
    setCollapsedGroups((prev) => {
      if (prev[groupTitle] === nextCollapsed) return prev;
      const updated = { ...prev, [groupTitle]: nextCollapsed };
      writeStorageValue(SIDEBAR_GROUPS_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
  }

  function handleNavigate(next: NavSection) {
    setSection(next);
    setCreateTrigger(0);
    setMobileMenuOpen(false);
    const targetItem = ALL_NAV_ITEMS.find((item) => item.id === next);
    if (targetItem?.group && collapsedGroups[targetItem.group]) {
      setGroupCollapsed(targetItem.group, false);
    }
  }

  function handleToggleGroup(groupTitle: string) {
    setGroupCollapsed(groupTitle, !collapsedGroups[groupTitle]);
  }

  function handleToggleSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      writeStorageValue(SIDEBAR_STORAGE_KEY, String(next));
      return next;
    });
  }

  function handleLogout() {
    setToken(null);
    setUser(null);
    checkAuthStatus();
  }

  if (bootError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h1 className="text-base font-semibold text-slate-900">Server belum merespons</h1>
          <p className="text-sm text-slate-600">{bootError}</p>
          <button
            type="button"
            onClick={checkAuthStatus}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
          >
            Coba Lagi
          </button>
        </div>
      </div>
    );
  }

  if (!authStatus) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Menyiapkan Aplikasi Bank Sampah...
      </div>
    );
  }

  if (!token || !user) {
    return (
      <AuthView
        status={authStatus}
        onAuthenticated={(nextToken, nextUser) => {
          setToken(nextToken);
          setUser(nextUser);
          setAuthStatus({ ...authStatus, needsSetup: false });
          setSection('dashboard');
        }}
      />
    );
  }

  const activeNav = ALL_NAV_ITEMS.find((item) => item.id === section) ?? ALL_NAV_ITEMS[0];
  const userInitials =
    user.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'U';

  const renderSidebar = (collapsed: boolean, isMobile = false) => (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 overflow-hidden">
      <div
        className={`h-16 flex items-center border-b border-slate-200 shrink-0 ${
          collapsed ? 'px-0 justify-center' : 'px-4 justify-between'
        }`}
      >
        {!collapsed && (
          <div className="flex items-center gap-2.5 min-w-0 pl-1">
            <div className="w-8 h-8 rounded-lg bg-emerald-700 flex items-center justify-center text-white shrink-0">
              <Recycle className="w-4 h-4" />
            </div>
            <span className="font-semibold text-sm tracking-tight text-slate-900 whitespace-nowrap truncate">
              Bank Sampah
            </span>
          </div>
        )}
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Tutup menu"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleToggleSidebar}
            aria-label={collapsed ? 'Perluas sidebar' : 'Gulung sidebar'}
            aria-expanded={!collapsed}
            title={collapsed ? 'Perluas sidebar' : 'Gulung sidebar'}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      <nav
        className={`flex-1 overflow-y-auto py-4 ${collapsed ? 'px-2 space-y-2' : 'px-3 space-y-4'}`}
        aria-label="Menu utama"
      >
        {NAV_GROUPS.map((group, idx) => {
          const isGroupCollapsed = Boolean(group.title && collapsedGroups[group.title]);
          const showGroupItems = collapsed || !group.title || !isGroupCollapsed;
          return (
            <div key={group.title ?? idx} className="space-y-1">
              {collapsed ? (
                idx > 0 && <div className="my-2 mx-2 border-t border-slate-200/80" aria-hidden="true" />
              ) : (
                group.title && (
                  <button
                    type="button"
                    onClick={() => handleToggleGroup(group.title as string)}
                    aria-expanded={!isGroupCollapsed}
                    className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-md transition-colors"
                  >
                    <span className="truncate">{group.title}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                        isGroupCollapsed ? '-rotate-90' : 'rotate-0'
                      }`}
                    />
                  </button>
                )
              )}
              {showGroupItems &&
                group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      aria-label={item.label}
                      aria-current={isActive ? 'page' : undefined}
                      title={collapsed ? item.label : undefined}
                      className={`w-full flex items-center text-sm rounded-lg transition-colors whitespace-nowrap ${
                        collapsed ? 'justify-center px-0 py-2.5' : 'gap-2.5 px-3 py-2'
                      } ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-800 font-medium'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
            </div>
          );
        })}
      </nav>

      <div
        className={`border-t border-slate-200 flex items-center shrink-0 ${
          collapsed ? 'p-2.5 flex-col gap-2' : 'p-4 justify-between gap-2'
        }`}
      >
        {collapsed ? (
          <div
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold flex items-center justify-center select-none"
            title={`${user.name} (${user.email})`}
          >
            {userInitials}
          </div>
        ) : (
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-900 truncate">{user.name}</p>
            <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
          </div>
        )}
        <button
          type="button"
          onClick={handleLogout}
          aria-label="Keluar"
          className={`inline-flex items-center justify-center font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors shrink-0 ${
            collapsed ? 'w-full py-1.5 text-[11px]' : 'px-3 py-1.5 text-xs'
          }`}
        >
          Keluar
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-[width] duration-200 ease-in-out ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {renderSidebar(sidebarCollapsed)}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden bg-slate-900/40"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div className="w-64 h-full" onClick={(e) => e.stopPropagation()}>
            {renderSidebar(false, true)}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb Left — Single Primary Contextual Action Right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              {activeNav.group && (
                <>
                  <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                    {activeNav.group}
                  </span>
                  <span className="text-slate-300 hidden sm:inline">/</span>
                </>
              )}
              <h1 className="font-semibold text-slate-900 truncate">{activeNav.label}</h1>
            </div>
          </div>

          <div className="shrink-0">
            {activeNav.ctaLabel ? (
              <button
                type="button"
                onClick={() => setCreateTrigger((c) => c + 1)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                {activeNav.ctaLabel}
              </button>
            ) : section === 'dashboard' ? (
              <button
                type="button"
                onClick={() => {
                  setSection('deposits');
                  setCreateTrigger(1);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Catat Setoran
              </button>
            ) : null}
          </div>
        </header>

        {/* Inline Toast Banner */}
        {toast && (
          <div className="px-4 sm:px-8 pt-4">
            <div
              role="status"
              className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
                toast.tone === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              <span>{toast.message}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Tutup notifikasi"
                className="p-1 opacity-70 hover:opacity-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Active View Viewport */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1400px] w-full mx-auto">
          {section === 'dashboard' && (
            <DashboardView
              data={dashboardData}
              loading={dashboardLoading}
              onNavigate={handleNavigate}
            />
          )}
          {section === 'members' && (
            <MembersView token={token} createTrigger={createTrigger} onNotify={notify} />
          )}
          {section === 'waste-categories' && (
            <WasteCategoriesView token={token} createTrigger={createTrigger} onNotify={notify} />
          )}
          {section === 'waste-catalogs' && (
            <WasteCatalogsView token={token} createTrigger={createTrigger} onNotify={notify} />
          )}
          {section === 'deposits' && (
            <DepositsView token={token} createTrigger={createTrigger} onNotify={notify} />
          )}
          {section === 'withdrawals' && (
            <WithdrawalsView token={token} createTrigger={createTrigger} onNotify={notify} />
          )}
          {section === 'collectors' && (
            <CollectorsView token={token} createTrigger={createTrigger} onNotify={notify} />
          )}
          {section === 'sales' && (
            <SalesView token={token} createTrigger={createTrigger} onNotify={notify} />
          )}
          {section === 'mobile-api' && <MobileApiView />}
        </main>
      </div>
    </div>
  );
}
