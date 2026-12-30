'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { getDefaultAuthorizedPath } from '@/lib/access-control';

export default function Home() {
  const { isAuthenticated, loading, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && isAuthenticated) {
      router.push(getDefaultAuthorizedPath(user));
    }
  }, [isAuthenticated, loading, router, user]);

  if (loading || isAuthenticated) return null;

  return (
    <div className="relative min-h-[100dvh] bg-white">
      <Image
        src="/Assets/Background.png"
        alt=""
        fill
        priority
        quality={55}
        sizes="100vw"
        className="object-cover opacity-10"
      />

      <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-sm animate-fade-in flex-col justify-center px-5 py-12">
        <Image
          src="/Assets/Logo-secca.png"
          alt=""
          width={72}
          height={72}
          className="h-[72px] w-[72px] object-contain"
          priority
        />
        <h1 className="mt-4 text-2xl font-semibold text-gray-900">SECCA</h1>
        <p className="mt-1 text-sm text-gray-600">Pilih cara masuk</p>

        <nav className="mt-6 space-y-3" aria-label="Cara masuk">
          <EntryLink href="/cek" primary title="Cek Performa & Gaji" description="Untuk mitra, dengan PIN atau password" />
          <EntryLink href="/login" title="Masuk Aplikasi" description="Untuk staf, dengan email dan password" />
        </nav>
      </div>
    </div>
  );
}

function EntryLink({
  href,
  title,
  description,
  primary = false,
}: {
  href: string;
  title: string;
  description: string;
  primary?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-4 rounded-lg px-4 py-4 transition-colors duration-150 ${
        primary
          ? 'bg-brand-700 text-white hover:bg-brand-800'
          : 'border border-gray-300 bg-white text-gray-900 hover:border-brand-600'
      }`}
    >
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className={`mt-0.5 block text-sm ${primary ? 'text-white/90' : 'text-gray-600'}`}>{description}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0" aria-hidden />
    </Link>
  );
}
