'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import {
    BarChart3,
    Boxes,
    CalendarCheck,
    ChevronDown,
    ClipboardCheck,
    ClipboardList,
    FileText,
    History,
    Layers,
    LayoutDashboard,
    Package,
    PackageCheck,
    PanelLeftClose,
    PanelLeftOpen,
    Settings,
    ShieldCheck,
    UserPlus,
    Users,
    type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { useSidebar } from '@/lib/context/SidebarContext';
import { getMitraOrderRequests } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { UserRole, UiAccessModuleKey } from '@/lib/types/auth';

interface MenuItem {
    name: string;
    href?: string;
    /** Hanya menu tingkat atas yang berikon; anak menu cukup teks. */
    icon?: LucideIcon;
    roles: UserRole[];
    children?: MenuItem[];
}

const MENU_ACCESS_REQUIREMENTS: Record<string, { moduleKey: UiAccessModuleKey; minLevel: number }> = {
    Dashboard: { moduleKey: 'dashboard', minLevel: 1 },
    Performa: { moduleKey: 'dashboard', minLevel: 1 },
    'Terima Baku': { moduleKey: 'baku', minLevel: 1 },
    'Tambah Grading': { moduleKey: 'baku', minLevel: 2 },
    'Tambah Supplier': { moduleKey: 'baku', minLevel: 3 },
    'Permintaan Order': { moduleKey: 'baku', minLevel: 1 },
    'Data Stock': { moduleKey: 'stock', minLevel: 1 },
    Rak: { moduleKey: 'stock', minLevel: 2 },
    'Pecah Bon': { moduleKey: 'stock', minLevel: 3 },
    'Daftar Mitra': { moduleKey: 'mitra_management', minLevel: 1 },
    'Tambah Mitra': { moduleKey: 'mitra_management', minLevel: 2 },
    'Pencabutan Mitra': { moduleKey: 'mitra', minLevel: 1 },
    'Order Lp untuk mitra': { moduleKey: 'trainer_orders', minLevel: 1 },
    'Board Mitra': { moduleKey: 'trainer_orders', minLevel: 2 },
    Setoran: { moduleKey: 'koreksi', minLevel: 1 },
    'Barang Jadi': { moduleKey: 'koreksi', minLevel: 2 },
    'Riwayat Setoran': { moduleKey: 'koreksi', minLevel: 3 },
    Laporan: { moduleKey: 'reports', minLevel: 1 },
    Presensi: { moduleKey: 'reports', minLevel: 1 },
    Pengaturan: { moduleKey: 'settings', minLevel: 1 },
    'Manajemen Data': { moduleKey: 'admin', minLevel: 1 },
    'Manajemen Akun': { moduleKey: 'admin', minLevel: 2 },
    'Assign Pengawas': { moduleKey: 'admin', minLevel: 3 },
    'Manajemen Rak': { moduleKey: 'admin', minLevel: 1 },
    'Ruang Produksi': { moduleKey: 'admin', minLevel: 1 },
};

const menuItems: MenuItem[] = [
    {
        name: 'Dashboard',
        href: '/dashboard',
        icon: LayoutDashboard,
        roles: ['mitra', 'koreksi', 'manager', 'trainer', 'supervisor_produksi'],
    },
    { name: 'Performa', href: '/performa', icon: BarChart3, roles: ['manager', 'trainer', 'supervisor_produksi'] },
    {
        name: 'Baku',
        icon: Package,
        roles: ['baku', 'manager'],
        children: [
            { name: 'Terima Baku', href: '/baku/receive', roles: ['baku', 'manager'] },
            { name: 'Tambah Grading', href: '/baku/grading', roles: ['baku', 'manager'] },
            { name: 'Tambah Supplier', href: '/baku/supplier', roles: ['baku', 'manager'] },
            { name: 'Permintaan Order', href: '/baku/orders', roles: ['baku', 'manager'] },
        ],
    },
    {
        name: 'Stock',
        icon: Boxes,
        roles: ['baku', 'manager'],
        children: [
            { name: 'Data Stock', href: '/stock', roles: ['baku', 'manager'] },
            { name: 'Rak', href: '/stock/rak', roles: ['baku', 'manager'] },
            { name: 'Pecah Bon', href: '/stock/pecah-bon', roles: ['baku', 'manager'] },
        ],
    },
    { name: 'Daftar Mitra', href: '/mitra/list', icon: Users, roles: ['trainer', 'manager'] },
    { name: 'Tambah Mitra', href: '/mitra/add', icon: UserPlus, roles: ['trainer', 'manager'] },
    { name: 'Pencabutan Mitra', href: '/mitra/board', icon: ClipboardList, roles: ['mitra'] },
    {
        name: 'Order Mitra',
        icon: ClipboardCheck,
        roles: ['trainer', 'manager'],
        children: [
            { name: 'Order Lp untuk mitra', href: '/trainer/orders', roles: ['trainer', 'manager'] },
            { name: 'Board Mitra', href: '/trainer/board', roles: ['trainer', 'manager'] },
        ],
    },
    { name: 'Setoran', href: '/koreksi/data', icon: PackageCheck, roles: ['koreksi', 'manager'] },
    { name: 'Barang Jadi', href: '/koreksi/barang-jadi', icon: Layers, roles: ['koreksi', 'manager'] },
    { name: 'Riwayat Setoran', href: '/koreksi/history', icon: History, roles: ['koreksi', 'manager'] },
    { name: 'Laporan', href: '/reports', icon: FileText, roles: ['manager'] },
    { name: 'Presensi', href: '/presensi', icon: CalendarCheck, roles: ['manager'] },
    { name: 'Pengaturan', href: '/settings', icon: Settings, roles: ['manager'] },
    {
        name: 'Admin',
        icon: ShieldCheck,
        roles: ['manager'],
        children: [
            { name: 'Manajemen Data', href: '/admin/rules', roles: ['manager'] },
            { name: 'Manajemen Akun', href: '/admin/users', roles: ['manager'] },
            { name: 'Assign Pengawas', href: '/admin/mitra-pengawas', roles: ['manager'] },
            { name: 'Manajemen Rak', href: '/admin/locations', roles: ['manager', 'baku'] },
            { name: 'Ruang Produksi', href: '/admin/rooms', roles: ['manager', 'baku'] },
        ],
    },
    // Khusus role admin: tidak punya entry di MENU_ACCESS_REQUIREMENTS, jadi
    // dicek langsung dari user.role.
    { name: 'Laporan Bulanan', href: '/laporan-bulanan', icon: FileText, roles: ['admin'] },
];

function CountBadge({ count, dot, tone }: { count: number; dot: boolean; tone: 'warning' | 'brand' }) {
    const color = tone === 'warning' ? 'bg-amber-600' : 'bg-brand-600 ring-1 ring-white';
    if (dot) {
        return <span className={cn('absolute right-3 top-1.5 h-2 w-2 rounded-full', color)} />;
    }
    return (
        <span
            className={cn(
                'flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-medium tabular-nums text-white',
                color,
            )}
        >
            {count}
        </span>
    );
}

export default function Sidebar() {
    const pathname = usePathname();
    const { user, hasModuleAccess } = useAuth();
    const { isCollapsed, isMobileOpen, isMobile, toggleSidebar, closeMobileMenu } = useSidebar();
    // Pilihan buka/tutup dari user. Selama belum ada, grup berisi halaman aktif terbuka.
    const [menuToggles, setMenuToggles] = useState<Record<string, boolean>>({});

    // Notification states
    const [pendingBakuCount, setPendingBakuCount] = useState(0);
    const [fulfilledTrainerCount, setFulfilledTrainerCount] = useState(0);

    const fetchNotifications = async () => {
        if (!user) return;
        try {
            const userRole = user.role.toLowerCase();
            
            // 1. Baku / Manager: REQUESTED requests waiting for approval/split
            if (userRole === 'baku' || userRole === 'manager') {
                const reqs = await getMitraOrderRequests({ status: 'REQUESTED', limit: 100 });
                setPendingBakuCount(reqs.length);
            } else {
                setPendingBakuCount(0);
            }

            // 2. Trainer / Manager: FULFILLED requests since last visited
            if (userRole === 'trainer' || userRole === 'manager') {
                const reqs = await getMitraOrderRequests({ status: 'FULFILLED', limit: 100 });
                const lastVisitedStr = localStorage.getItem('secca_last_visited_trainer_orders');
                
                if (lastVisitedStr) {
                    const lastVisited = new Date(lastVisitedStr).getTime();
                    const unread = reqs.filter(r => new Date(r.updatedAt).getTime() > lastVisited);
                    setFulfilledTrainerCount(unread.length);
                } else {
                    // Default: show requests fulfilled in the last 24 hours
                    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
                    const unread = reqs.filter(r => new Date(r.updatedAt).getTime() > oneDayAgo);
                    setFulfilledTrainerCount(unread.length);
                }
            } else {
                setFulfilledTrainerCount(0);
            }
        } catch (error) {
            console.error('Error fetching sidebar notifications:', error);
        }
    };

    // Polling notifications
    useEffect(() => {
        if (user) {
            fetchNotifications();
            const interval = setInterval(fetchNotifications, 30000); // Poll every 30 seconds
            return () => clearInterval(interval);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

    // Clear notifications on visiting orders page
    useEffect(() => {
        if (pathname === '/trainer/orders') {
            localStorage.setItem('secca_last_visited_trainer_orders', new Date().toISOString());
            setFulfilledTrainerCount(0);
        }
    }, [pathname]);

    if (!user) return null;

    const isMenuVisible = (item: MenuItem): boolean => {
        if (item.children && item.children.length > 0) {
            return item.children.some((child) => isMenuVisible(child));
        }

        const accessRequirement = MENU_ACCESS_REQUIREMENTS[item.name];
        if (accessRequirement) {
            return hasModuleAccess(accessRequirement.moduleKey, accessRequirement.minLevel);
        }

        const userRole = (user.role?.toLowerCase() ?? '') as UserRole;
        return item.roles.map((r) => r.toLowerCase()).includes(userRole);
    };

    const visibleMenuItems = menuItems.filter((item) => isMenuVisible(item));

    const iconOnly = isCollapsed && !isMobile;

    const getBadge = (name: string) => {
        if (name === 'Stock' || name === 'Data Stock') {
            return { count: pendingBakuCount, tone: 'warning' as const };
        }
        if (name === 'Order Mitra' || name === 'Order Lp untuk mitra') {
            return { count: fulfilledTrainerCount, tone: 'brand' as const };
        }
        return { count: 0, tone: 'brand' as const };
    };

    const itemClass = (active: boolean, isChild: boolean) =>
        cn(
            'relative flex w-full items-center rounded-md text-sm transition-colors duration-150',
            iconOnly ? 'h-10 justify-center' : 'min-h-10 gap-3 px-3 py-2 md:min-h-9 md:py-1.5',
            isChild && 'pl-10',
            active
                ? 'bg-brand-700 font-medium text-white'
                : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900',
        );

    const renderMenuItem = (item: MenuItem, isChild = false) => {
        const Icon = item.icon;
        const badge = getBadge(item.name);

        if (item.children && item.children.length > 0) {
            const containsActive = item.children.some((child) => pathname === child.href);
            const isOpen = !iconOnly && (menuToggles[item.name] ?? containsActive);
            const handleClick = () => {
                if (iconOnly) {
                    toggleSidebar();
                    setMenuToggles((prev) => ({ ...prev, [item.name]: true }));
                    return;
                }
                setMenuToggles((prev) => ({ ...prev, [item.name]: !isOpen }));
            };

            return (
                <li key={item.name}>
                    <button
                        type="button"
                        onClick={handleClick}
                        aria-expanded={isOpen}
                        aria-label={iconOnly ? item.name : undefined}
                        title={iconOnly ? item.name : undefined}
                        className={itemClass(iconOnly && containsActive, false)}
                    >
                        {Icon && <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />}
                        {!iconOnly && <span className="flex-1 text-left">{item.name}</span>}
                        {badge.count > 0 && !isOpen && (
                            <CountBadge count={badge.count} tone={badge.tone} dot={iconOnly} />
                        )}
                        {!iconOnly && (
                            <ChevronDown
                                aria-hidden
                                className={cn(
                                    'h-4 w-4 shrink-0 text-gray-500 transition-transform duration-150',
                                    isOpen && 'rotate-180',
                                )}
                            />
                        )}
                    </button>
                    {isOpen && (
                        <ul className="mt-0.5 space-y-0.5">
                            {item.children
                                .filter((child) => isMenuVisible(child))
                                .map((child) => renderMenuItem(child, true))}
                        </ul>
                    )}
                </li>
            );
        }

        if (!item.href) return null;

        const isActive = pathname === item.href;
        return (
            <li key={item.name}>
                <Link
                    href={item.href}
                    onClick={isMobile ? closeMobileMenu : undefined}
                    aria-current={isActive ? 'page' : undefined}
                    aria-label={iconOnly ? item.name : undefined}
                    title={iconOnly ? item.name : undefined}
                    className={itemClass(isActive, isChild)}
                >
                    {Icon && <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />}
                    {!iconOnly && <span className="flex-1">{item.name}</span>}
                    {badge.count > 0 && <CountBadge count={badge.count} tone={badge.tone} dot={iconOnly} />}
                </Link>
            </li>
        );
    };

    return (
        <>
            {isMobile && isMobileOpen && (
                <div className="fixed inset-0 z-40 bg-black/40" onClick={closeMobileMenu} aria-hidden />
            )}

            <aside
                className={cn(
                    'fixed bottom-0 left-0 top-[72px] z-40 flex flex-col border-r border-gray-300 bg-white',
                    'transition-[width,transform] duration-200 ease-out',
                    iconOnly ? 'w-20' : 'w-64',
                    isMobile && !isMobileOpen && 'invisible -translate-x-full',
                )}
            >
                <nav aria-label="Menu utama" className="scrollbar-thin flex-1 overflow-y-auto p-3">
                    <ul className="space-y-0.5">{visibleMenuItems.map((item) => renderMenuItem(item))}</ul>
                </nav>

                {!isMobile && (
                    <div className="border-t border-gray-300 p-3">
                        <button
                            type="button"
                            onClick={toggleSidebar}
                            aria-label={iconOnly ? 'Lebarkan menu' : undefined}
                            title={iconOnly ? 'Lebarkan menu' : undefined}
                            className={cn(itemClass(false, false), 'text-gray-600')}
                        >
                            {iconOnly ? (
                                <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden />
                            ) : (
                                <>
                                    <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden />
                                    Ciutkan menu
                                </>
                            )}
                        </button>
                    </div>
                )}
            </aside>
        </>
    );
}
