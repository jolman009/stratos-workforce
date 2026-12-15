interface FilterChipsProps<T extends string> {
  label: string;
  options: { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** A number to show on a chip (e.g. unread or matching items); 0 or missing shows none. */
  counts?: Partial<Record<T, number>>;
  /** Read out after the count, e.g. "unread". */
  countLabel?: string;
}

/** A row of single-choice filter chips that scrolls sideways on narrow screens. */
export function FilterChips<T extends string>({ label, options, value, onChange, counts, countLabel }: FilterChipsProps<T>) {
  return (
    <div role="tablist" aria-label={label} className="-mx-1 flex gap-2 overflow-x-auto no-scrollbar px-1 pb-1">
      {options.map(({ id, label: text }) => {
        const active = value === id;
        const count = counts?.[id] ?? 0;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(id)}
            className={`shrink-0 flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              active ? 'bg-primary text-on-primary' : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest'
            }`}
          >
            {text}
            {count > 0 && (
              <span className={`rounded-full px-1.5 min-w-[1.25rem] text-center text-[10px] leading-4 ${active ? 'bg-on-primary/20 text-on-primary' : 'bg-primary/10 text-primary'}`}>
                {count}
                {countLabel && <span className="sr-only"> {countLabel}</span>}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
