'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { ChevronDown, LogOut, Settings, UserRound } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { formatRoleLabel } from '@/lib/access-control';

export default function UserMenu() {
    const [isOpen, setIsOpen] = useState(false);
    const { user, logout, hasModuleAccess } = useAuth();
    const menuRef = useRef<HTMLDivElement>(null);

    // Close menu when clicking outside
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }

        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
            return () => document.removeEventListener('mousedown', handleClickOutside);
        }
    }, [isOpen]);

    if (!user) return null;

    const getInitials = (name: string) => {
        return name
            .split(' ')
            .map((n) => n[0])
            .join('')
            .toUpperCase()
            .slice(0, 2);
    };

    const itemClass = 'flex min-h-10 w-full items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100';

    return (
        <div className="relative" ref={menuRef}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                aria-expanded={isOpen}
                aria-label={`Menu akun ${user.name}`}
                className="flex min-h-11 items-center gap-2.5 rounded-md px-2 hover:bg-white/15"
            >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-xs font-semibold text-brand-800">
                    {getInitials(user.name)}
                </span>
                <span className="hidden text-left md:block">
                    <span className="block text-sm font-medium text-white">{user.name}</span>
                    <span className="block text-xs text-white/85">{formatRoleLabel(user.role)}</span>
                </span>
                <ChevronDown
                    aria-hidden
                    className={`h-4 w-4 text-white transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
                />
            </button>

            {isOpen && (
                <div className="absolute right-0 z-50 mt-1 w-64 rounded-lg border border-gray-300 bg-white py-1 shadow-lg">
                    <div className="rounded-t-lg border-b border-gray-300 bg-band px-4 py-3">
                        <p className="truncate text-sm font-medium text-gray-900">{user.name}</p>
                        <p className="truncate text-xs text-gray-600">{user.email}</p>
                        <p className="mt-0.5 text-xs text-gray-600">{formatRoleLabel(user.role)}</p>
                    </div>

                    <div className="py-1">
                        <Link href="/profile" onClick={() => setIsOpen(false)} className={itemClass}>
                            <UserRound className="h-4 w-4 text-gray-500" aria-hidden />
                            Profil saya
                        </Link>
                        {hasModuleAccess('settings', 1) && (
                            <Link href="/settings" onClick={() => setIsOpen(false)} className={itemClass}>
                                <Settings className="h-4 w-4 text-gray-500" aria-hidden />
                                Pengaturan
                            </Link>
                        )}
                    </div>

                    <div className="border-t border-gray-200 pt-1">
                        <button
                            type="button"
                            onClick={() => {
                                setIsOpen(false);
                                logout();
                            }}
                            className={itemClass}
                        >
                            <LogOut className="h-4 w-4 text-gray-500" aria-hidden />
                            Keluar
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
