import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function UnauthorizedPage() {
    return (
        <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col items-start justify-center px-5">
            <h1 className="text-xl font-semibold text-gray-900">Akses ditolak</h1>
            <p className="mt-1 max-w-2xl text-sm text-gray-600">
                Akun Anda tidak punya izin membuka halaman ini. Hubungi admin jika seharusnya bisa.
            </p>
            {/* "/" mengarahkan ke halaman pertama yang boleh dibuka akun ini. */}
            <Button asChild className="mt-5">
                <Link href="/">Kembali</Link>
            </Button>
        </div>
    );
}
