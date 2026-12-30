import * as React from "react";
import { cn } from "@/lib/utils";

export interface StatItem {
  label: React.ReactNode;
  value: React.ReactNode;
  hint?: React.ReactNode;
  /** Hanya untuk angka yang memang perlu ditindaklanjuti. */
  tone?: "default" | "warning" | "danger";
}

const toneStyles: Record<NonNullable<StatItem["tone"]>, string> = {
  default: "text-gray-900",
  warning: "text-amber-700",
  danger: "text-red-700",
};

/** Deretan angka ringkasan dalam satu kotak: dua kolom di HP, sebaris di desktop. */
export function StatStrip({ items, className }: { items: StatItem[]; className?: string }) {
  return (
    <dl
      className={cn(
        "grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-gray-300 bg-gray-300 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none",
        className,
      )}
    >
      {items.map((item, index) => (
        <div
          key={index}
          className={cn(
            "min-w-0 bg-white px-4 py-3",
            index === items.length - 1 && items.length % 2 === 1 && "col-span-2 lg:col-span-1",
          )}
        >
          <dt className="text-xs font-medium text-gray-700">{item.label}</dt>
          <dd className={cn("mt-1 break-words text-lg font-semibold tabular-nums", toneStyles[item.tone ?? "default"])}>
            {item.value}
          </dd>
          {item.hint ? <dd className="mt-0.5 text-xs text-gray-500">{item.hint}</dd> : null}
        </div>
      ))}
    </dl>
  );
}
