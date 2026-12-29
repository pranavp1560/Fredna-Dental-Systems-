import { useEffect, useState } from 'react'

/**
 * Debounces a rapidly changing value (e.g., search input) to avoid excessive
 * re-filtering or server queries on every keystroke.
 */
export function useDebounce<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState<T>(value)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(timer)
  }, [value, delayMs])

  return debounced
}
