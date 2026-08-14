'use client';

import { useTheme } from 'next-themes';

/**
 * Switches between the two palettes.
 *
 * Deliberately stateless. The usual next-themes pattern reads `resolvedTheme`
 * behind a `mounted` flag, which needs a setState inside an effect — the exact
 * thing React 19's set-state-in-effect rule rejects, and which also renders a
 * placeholder on the first paint. Instead both icons are always in the DOM and
 * CSS picks one, so the server and client markup are identical and there is no
 * hydration gap to cover. The current theme is read off <html> at click time,
 * which is where next-themes keeps it anyway.
 */
export function ThemeToggle() {
  const { setTheme } = useTheme();

  return (
    <button
      type="button"
      aria-label="Switch between light and dark"
      onClick={() =>
        setTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark')
      }
      className="grid h-9 w-9 place-items-center rounded-full border border-border text-muted transition-colors hover:border-brand hover:text-brand"
    >
      {/* Sun — shown in dark, where the action is "go light". */}
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        className="hidden h-4 w-4 dark:block"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>

      {/* Moon — shown in light. */}
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4 dark:hidden"
      >
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
      </svg>
    </button>
  );
}
