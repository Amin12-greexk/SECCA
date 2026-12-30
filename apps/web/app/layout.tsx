'use client';

import { usePathname } from 'next/navigation';
import { Inter } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import "./globals.css";
import UserMenu from "@/components/UserMenu";
import Sidebar from "@/components/Sidebar";
import { ToastProvider } from "@/lib/toast";
import { AuthProvider, useAuth } from "@/lib/auth/AuthContext";
import { SidebarProvider, useSidebar } from "@/lib/context/SidebarContext";
import { reduceMotionInitScript } from "@/lib/motion";

// Dipakai label grafik (lihat components/charts/chart-theme.ts), bukan teks halaman.
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

function Header() {
  const { toggleMobileMenu, isMobile, isMobileOpen } = useSidebar();

  return (
    <header className="fixed top-0 left-0 right-0 z-50 h-[72px] bg-brand-800 text-white">
      <div className="flex h-full items-center justify-between px-4 sm:px-5">
        <div className="flex items-center gap-2">
          {isMobile && (
            <button
              onClick={toggleMobileMenu}
              className="-ml-2 flex h-11 w-11 items-center justify-center rounded-md text-white hover:bg-white/15"
              aria-label={isMobileOpen ? 'Tutup menu' : 'Buka menu'}
              aria-expanded={isMobileOpen}
            >
              {isMobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          )}
          <Link href="/" className="flex items-center gap-2.5 rounded-md">
            <Image
              src="/Assets/Logo-secca.png"
              alt=""
              width={36}
              height={36}
              className="h-9 w-9 rounded-md bg-white object-contain p-1"
              priority
            />
            <span className="text-lg font-semibold text-white">SECCA</span>
          </Link>
        </div>

        <UserMenu />
      </div>
    </header>
  );
}

function MainContent({ children }: { children: React.ReactNode }) {
  const { isCollapsed, isMobile, isAppFullscreen } = useSidebar();
  const pathname = usePathname();
  // Dashboard Performa dirancang di atas latar hijau muda; halaman lain netral.
  const isPerforma = pathname.startsWith('/performa');
  const background = isPerforma ? 'bg-emerald-50/50' : 'bg-canvas';
  // Satu animasi masuk yang sama untuk semua halaman (Performa punya sendiri).
  const page = isPerforma ? children : <div key={pathname} className="animate-fade-in">{children}</div>;

  if (isAppFullscreen) {
    return (
      <main data-page={isPerforma ? 'performa' : undefined} className={`min-h-screen ${background}`}>
        {page}
      </main>
    );
  }

  return (
    <main
      data-page={isPerforma ? 'performa' : undefined}
      className={`
        mt-[72px] min-h-[calc(100vh-72px)] pb-24
        transition-[margin] duration-200 ease-out
        ${background}
        ${isMobile ? 'ml-0' : (isCollapsed ? 'ml-20' : 'ml-64')}
      `}
    >
      {page}
    </main>
  );
}

/** Header & Sidebar dirender di sini (bukan langsung di LayoutContent) karena
 * keduanya perlu tahu isAppFullscreen, yang hidup di dalam SidebarProvider —
 * LayoutContent sendiri ada DI LUAR provider itu. */
function AppShell({ children }: { children: React.ReactNode }) {
  const { isAppFullscreen } = useSidebar();

  return (
    <>
      {!isAppFullscreen && <Header />}
      {!isAppFullscreen && <Sidebar />}
      <MainContent>{children}</MainContent>
    </>
  );
}

function LayoutContent({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const pathname = usePathname();

  // Pages that don't need sidebar/topbar
  const publicPages = ['/login', '/register/mitra', '/not-found', '/unauthorized', '/cek'];
  const isPublicPage = publicPages.includes(pathname);

  if (isPublicPage || !isAuthenticated) {
    return (
      <main data-page={pathname.startsWith('/performa') ? 'performa' : undefined} className="min-h-screen">
        {children}
      </main>
    );
  }

  return (
    <SidebarProvider>
      <AppShell>{children}</AppShell>
    </SidebarProvider>
  );
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <title>SECCA</title>
        <meta name="description" content="Sistem manajemen operasional" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <script dangerouslySetInnerHTML={{ __html: reduceMotionInitScript }} />
      </head>
      <body className={`${inter.variable} font-sans antialiased`}>
        <AuthProvider>
          <ToastProvider>
            <LayoutContent>{children}</LayoutContent>
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
