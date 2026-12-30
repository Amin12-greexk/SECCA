import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFound() {
    return (
        <div className="mx-auto flex min-h-[70vh] max-w-md flex-col items-start justify-center px-5">
            <p className="text-sm font-medium text-gray-600">404</p>
            <h1 className="mt-1 text-xl font-semibold text-gray-900">Halaman tidak ditemukan</h1>
            <p className="mt-2 text-sm text-gray-600">
                Alamatnya mungkin salah atau halamannya sudah dipindah.
            </p>
            <Button asChild className="mt-5">
                <Link href="/">Kembali ke beranda</Link>
            </Button>
        </div>
    );
}
