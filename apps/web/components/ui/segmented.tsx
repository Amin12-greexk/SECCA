"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface SegmentedProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: React.ReactNode }[];
  /** Nama grup untuk pembaca layar. */
  label: string;
  className?: string;
}

/** Pilihan satu dari beberapa mode tampilan. Bisa digeser bila tidak muat di HP. */
export function Segmented<T extends string>({ value, onChange, options, label, className }: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("inline-flex max-w-full overflow-x-auto rounded-md border border-gray-300 bg-white", className)}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "h-9 shrink-0 whitespace-nowrap border-r border-gray-300 px-3 text-sm last:border-r-0 focus-visible:outline-offset-[-2px]",
              active ? "bg-brand-100 font-medium text-brand-800" : "text-gray-700 hover:bg-gray-100",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
