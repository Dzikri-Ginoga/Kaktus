"use client";

import { useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { formatRupiah } from "@/lib/money";

export interface MenuSuggestionOption {
  id: string;
  name: string;
  price: number;
  category: string;
}

export function MenuSuggestionInput({
  value,
  onChange,
  onSelectMenu,
  menuItems,
  placeholder = "Nama item menu...",
}: {
  value: string;
  onChange: (nextValue: string) => void;
  onSelectMenu: (item: MenuSuggestionOption) => void;
  menuItems: MenuSuggestionOption[];
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const blurTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const suggestions = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return menuItems.slice(0, 8);
    return menuItems
      .filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [value, menuItems]);

  const handleSelect = (item: MenuSuggestionOption) => {
    onSelectMenu(item);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || suggestions.length === 0) {
      if (e.key === "ArrowDown" && suggestions.length > 0) {
        setOpen(true);
        setActiveIndex(0);
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === "Enter" && activeIndex >= 0) {
      e.preventDefault();
      const chosen = suggestions[activeIndex];
      if (chosen) handleSelect(chosen);
    } else if (e.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  return (
    <div className="relative">
      <Input
        placeholder={placeholder}
        value={value}
        onFocus={() => {
          if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current);
          setOpen(true);
        }}
        onBlur={() => {
          blurTimeoutRef.current = setTimeout(() => {
            setOpen(false);
            setActiveIndex(-1);
          }, 150);
        }}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onKeyDown={handleKeyDown}
        autoComplete="off"
      />
      {open && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 z-30 mt-1 max-h-56 overflow-y-auto rounded-xl border border-kaktus-border bg-kaktus-surface p-1 shadow-xl"
        >
          {suggestions.map((item, idx) => (
            <li key={item.id}>
              <button
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(item);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs ${
                  idx === activeIndex
                    ? "bg-kaktus-green-dark text-kaktus-green font-medium"
                    : "text-kaktus-text hover:bg-kaktus-surface-hover"
                }`}
              >
                <span className="truncate">{item.name}</span>
                <span className="shrink-0 font-mono text-[11px] text-kaktus-muted">
                  {formatRupiah(item.price)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
