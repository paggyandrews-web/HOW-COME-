import Dropdown from './Dropdown'

/**
 * Search box + sort picker shown above a list (subjects, topics, papers).
 * Same look as the search/year row on the English Papers page.
 *
 *   query, setQuery     search text
 *   sort, setSort       current sort key
 *   sortOptions         [{ value, label }]
 *   children            extra controls (e.g. a year picker) shown before the sort
 */
export default function ListControls({ query, setQuery, placeholder = 'Search...', sort, setSort, sortOptions, children }) {
  return (
    <div className="flex flex-wrap gap-3 mb-4">
      <div className="relative flex-1 min-w-40">
        <input
          type="text"
          placeholder={placeholder}
          value={query}
          onChange={e => setQuery(e.target.value)}
          className="w-full rounded-lg px-3 py-2 pr-8 text-sm theme-input"
          style={{ background: 'var(--input-bg)', border: `1px solid ${query ? 'var(--accent)' : 'rgba(26,157,142,0.4)'}`, color: 'var(--accent)', outline: 'none' }}
        />
        {query && (
          <button type="button" onClick={() => setQuery('')} aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-sm"
            style={{ color: 'var(--text2)', background: 'transparent', border: 'none' }}>
            ✕
          </button>
        )}
      </div>
      {children}
      {sortOptions && (
        <Dropdown value={sort} onChange={setSort} placeholder="Sort" className="w-40" options={sortOptions} />
      )}
    </div>
  )
}

/** Case-insensitive "does any of these strings contain the query". */
export function matchesQuery(query, ...fields) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return fields.some(f => String(f || '').toLowerCase().includes(q))
}
