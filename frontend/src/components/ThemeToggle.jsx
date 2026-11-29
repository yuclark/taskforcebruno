import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../lib/theme';

/**
 * Reusable Theme Toggle for Desktop, Mobile, Sidebar, Auth, and Public Passport views.
 * - variant="compact": One-tap Light/Dark button for headers & floating corners
 * - variant="sidebar": 3-way Light / Dark / Auto segmented control for the sidebar footer
 * - variant="on-maroon": Compact toggle styled for dark maroon headers
 */
export default function ThemeToggle({ variant = 'compact', className = '' }) {
  const { theme, isDark, setTheme, toggleTheme } = useTheme();

  if (variant === 'sidebar') {
    const options = [
      { key: 'light', label: 'Light', Icon: Sun },
      { key: 'dark', label: 'Dark', Icon: Moon },
      { key: 'system', label: 'Auto', Icon: Monitor },
    ];
    return (
      <div
        role="group"
        aria-label="Appearance theme"
        className={`grid grid-cols-3 gap-0.5 p-0.5 rounded-lg bg-black/20 dark:bg-white/[0.04] border border-white/10 dark:border-white/[0.08] ${className}`}
      >
        {options.map(({ key, label, Icon }) => {
          const active = theme === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTheme(key)}
              aria-pressed={active}
              title={`Switch to ${label} theme`}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-colors ${
                active
                  ? 'bg-white/18 text-white dark:bg-white/[0.14] dark:text-white'
                  : 'text-white/65 dark:text-zinc-400 hover:text-white hover:bg-white/[0.07]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  if (variant === 'on-maroon') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className={`inline-flex items-center justify-center gap-1.5 min-w-9 h-9 px-2.5 rounded-lg bg-white/10 hover:bg-white/18 border border-white/15 text-white/90 text-xs font-medium transition-colors shrink-0 ${className}`}
      >
        {isDark ? (
          <Sun className="w-4 h-4 text-[#DFBE6F]" aria-hidden="true" />
        ) : (
          <Moon className="w-4 h-4 text-white/85" aria-hidden="true" />
        )}
        <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg border text-xs font-medium transition-colors shrink-0 bg-white hover:bg-[#F1EFEA] border-[#E5E1D8] text-zinc-700 dark:bg-[#1B1B21] dark:hover:bg-[#23232B] dark:border-[#2C2C36] dark:text-zinc-200 ${className}`}
    >
      {isDark ? (
        <Sun className="w-3.5 h-3.5 text-[#DFBE6F] shrink-0" aria-hidden="true" />
      ) : (
        <Moon className="w-3.5 h-3.5 text-[#6B0F1A] shrink-0" aria-hidden="true" />
      )}
      <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
    </button>
  );
}
