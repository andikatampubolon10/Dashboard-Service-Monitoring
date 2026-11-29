import React from 'react';
import { TimeRangePicker } from '../filters/TimeRangePicker';
import { AutoRefreshControl } from '../filters/AutoRefreshControl';
import { useTheme } from '../../context/ThemeContext';
import { Sun, Moon } from 'lucide-react';

export const Topbar: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const nextLabel = theme === 'dark' ? 'Tema terang' : 'Tema gelap';

  return (
    <header className="z-20 flex h-16 shrink-0 items-center justify-end gap-2 px-8">
      <TimeRangePicker />
      <AutoRefreshControl />
      <button
        type="button"
        onClick={toggleTheme}
        className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-slate-600 transition-colors hover:text-ink dark:text-slate-300"
        title={nextLabel}
        aria-label={nextLabel}
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>
    </header>
  );
};
