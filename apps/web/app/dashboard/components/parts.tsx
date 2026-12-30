import { ArrowDown, ArrowUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { fmt } from './weeks';

/** Naik atau turun berapa persen. Arah ditulis juga, tidak hanya lewat warna. */
export function Change({ current, previous }: { current: number; previous: number | null }) {
    if (previous === null || previous <= 0) return <span className="text-gray-600">-</span>;
    const percent = ((current - previous) / previous) * 100;
    if (Math.abs(percent) < 1) return <span className="text-gray-700">Sama</span>;
    const up = percent > 0;
    const Icon = up ? ArrowUp : ArrowDown;
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1 whitespace-nowrap align-middle font-medium',
                up ? 'text-brand-700' : 'text-red-700',
            )}
        >
            <Icon className="h-4 w-4" aria-hidden />
            {up ? 'Naik' : 'Turun'} {fmt(Math.abs(percent))}%
        </span>
    );
}

export function Panel({
    title,
    description,
    action,
    children,
    className,
}: {
    title: string;
    description?: React.ReactNode;
    action?: React.ReactNode;
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <section className={cn('min-w-0 overflow-hidden rounded-lg border border-gray-300 bg-white', className)}>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-lg border-b border-gray-300 bg-band px-4 py-3">
                <div className="min-w-0">
                    <h2 className="text-base font-semibold text-gray-900">{title}</h2>
                    {description ? <p className="text-sm text-gray-700">{description}</p> : null}
                </div>
                {action}
            </div>
            {children}
        </section>
    );
}
