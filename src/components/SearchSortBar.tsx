import { Search, X } from 'lucide-react';

interface SearchSortBarProps<S extends string> {
  query: string;
  onQueryChange: (query: string) => void;
  placeholder: string;
  /** What the search box is for, read out by screen readers. */
  searchLabel: string;
  sort: S;
  sortOptions: { id: S; label: string }[];
  onSortChange: (sort: S) => void;
}

/** A search box with a clear button, and a sort menu beside it. */
export function SearchSortBar<S extends string>({ query, onQueryChange, placeholder, searchLabel, sort, sortOptions, onSortChange }: SearchSortBarProps<S>) {
  return (
    <div className="flex gap-2">
      <label className="relative flex-1 min-w-0">
        <span className="sr-only">{searchLabel}</span>
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-xl bg-surface-container-high py-2.5 pl-9 pr-9 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-primary [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button type="button" onClick={() => onQueryChange('')} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-outline hover:text-primary">
            <X size={16} />
          </button>
        )}
      </label>
      <label className="shrink-0">
        <span className="sr-only">Sort</span>
        <select
          value={sort}
          onChange={(e) => onSortChange(e.target.value as S)}
          className="h-full rounded-xl bg-surface-container-high px-3 text-sm font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
        >
          {sortOptions.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
