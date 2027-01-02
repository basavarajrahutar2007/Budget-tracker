import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface ThemeToggleProps {
  className?: string;
}

/** One-tap switch between bright and dark mode. */
export function ThemeToggle({ className = '' }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  const label = isDark ? 'Switch to bright mode' : 'Switch to dark mode';

  return (
    <button
      type="button"
      className={`icon-btn theme-toggle${className ? ` ${className}` : ''}`}
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      aria-pressed={isDark}
    >
      {isDark ? (
        <Sun size={18} strokeWidth={2.1} aria-hidden="true" />
      ) : (
        <Moon size={18} strokeWidth={2.1} aria-hidden="true" />
      )}
    </button>
  );
}
