"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Check, Search, X } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { FlagImage, type CountryIso2 } from "react-international-phone";
import { Button } from "@/components/ui/button";
import { inputClassName } from "@/features/auth/components/form-fields";
import { cn } from "@/lib/utils";
import { IRAN_FLAG_SRC } from "../lib/iran-flag";

/** The one flag source for every country picker; Iran is always the plain tricolour. */
export function Flag({ iso2 }: { iso2: CountryIso2 }) {
  if (iso2 === "ir") {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a tiny inline SVG; next/image adds nothing here
      <img src={IRAN_FLAG_SRC} alt="" width={20} height={15} className="h-[15px] w-5 shrink-0 rounded-[3px] object-cover" />
    );
  }
  return <FlagImage iso2={iso2} size={20} className="shrink-0 rounded-[3px]" />;
}

export interface PickerCountry {
  iso2: CountryIso2;
  name: string;
  /** Shown at the row's end (the phone picker's dial code). */
  detail?: ReactNode;
}

interface CountryPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  searchPlaceholder: string;
  noResults: string;
  /** Already filtered by the caller; this component only displays and selects. */
  countries: readonly PickerCountry[];
  query: string;
  onQueryChange: (query: string) => void;
  selected: CountryIso2 | null;
  onSelect: (iso2: CountryIso2) => void;
}

/**
 * A stacked dialog used by both the phone picker and the address country
 * picker. Radix keeps a dialog stack: while this one is open only its own list
 * scrolls, Escape closes only it, and the dialog below gets its scroll and
 * focus back when it closes. The search stays fixed; only the list scrolls.
 */
export function CountryPickerDialog({
                                      open,
                                      onOpenChange,
                                      title,
                                      searchPlaceholder,
                                      noResults,
                                      countries,
                                      query,
                                      onQueryChange,
                                      selected,
                                      onSelect,
                                    }: CountryPickerDialogProps) {
  const tCommon = useTranslations("common");
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  /** The list only follows the highlight when it moved because of the keyboard, never because of the mouse. */
  const keyboardMoved = useRef(false);

  useEffect(() => {
    if (!keyboardMoved.current) return;
    keyboardMoved.current = false;
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  function move(next: number) {
    keyboardMoved.current = true;
    setActiveIndex(next);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const last = countries.length - 1;
    if (event.key === "ArrowDown") move(Math.min(activeIndex + 1, last));
    else if (event.key === "ArrowUp") move(Math.max(activeIndex - 1, 0));
    else if (event.key === "Enter") {
      const target = countries[activeIndex];
      if (target) onSelect(target.iso2);
    } else return;
    event.preventDefault();
  }

  const active = countries[activeIndex];

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/40 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            searchRef.current?.focus();
          }}
          className={cn(
            "fixed inset-x-4 top-1/2 z-[60] mx-auto flex h-[min(34rem,calc(100dvh-2rem))] max-w-md -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-[var(--elevation-elevated)] outline-none",
            "pb-[env(safe-area-inset-bottom)] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
          )}
        >
          {/* Header and search never scroll. */}
          <div className="shrink-0 border-b border-border/70 p-3">
            <div className="flex items-center justify-between gap-2 ps-1">
              <Dialog.Title className="font-display text-base font-semibold">{title}</Dialog.Title>
              <Dialog.Close asChild>
                <Button variant="ghost" size="icon-lg" className="size-10 rounded-full" aria-label={tCommon("close")}>
                  <X />
                </Button>
              </Dialog.Close>
            </div>
            <Dialog.Description className="sr-only">{searchPlaceholder}</Dialog.Description>

            <div className="relative mt-2">
              <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                ref={searchRef}
                type="text"
                role="combobox"
                aria-expanded
                aria-controls={listId}
                aria-activedescendant={active ? `${listId}-${active.iso2}` : undefined}
                aria-label={searchPlaceholder}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder={searchPlaceholder}
                value={query}
                onChange={(event) => {
                  onQueryChange(event.target.value);
                  setActiveIndex(0);
                  listRef.current?.scrollTo({ top: 0 });
                }}
                onKeyDown={handleKeyDown}
                className={cn(inputClassName, "h-11 w-full min-w-0 ps-10 pe-3")}
              />
            </div>
          </div>

          {/* `min-h-0` lets a flex child shrink below its content, which is what makes `overflow-y-auto` scroll. */}
          {countries.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">{noResults}</p>
          ) : (
            <ul ref={listRef} id={listId} role="listbox" aria-label={title} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1">
              {countries.map((country, index) => (
                <li
                  key={country.iso2}
                  id={`${listId}-${country.iso2}`}
                  role="option"
                  aria-selected={country.iso2 === selected}
                  data-active={index === activeIndex}
                  // Keeps focus in the search field while a row is pressed.
                  onMouseDown={(event) => event.preventDefault()}
                  // Hover only changes the style; it never moves the highlight the list follows.
                  onMouseEnter={() => setHoveredIndex(index)}
                  onMouseLeave={() => setHoveredIndex((current) => (current === index ? null : current))}
                  onClick={() => onSelect(country.iso2)}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm",
                    (index === activeIndex || index === hoveredIndex) && "bg-muted",
                  )}
                >
                  <Flag iso2={country.iso2} />
                  <span className="min-w-0 flex-1 truncate">{country.name}</span>
                  {country.detail ? (
                    <span dir="ltr" className="tabular-amount shrink-0 text-muted-foreground">
                      {country.detail}
                    </span>
                  ) : null}
                  {country.iso2 === selected ? <Check className="size-4 shrink-0 text-brand" aria-hidden /> : null}
                </li>
              ))}
            </ul>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}