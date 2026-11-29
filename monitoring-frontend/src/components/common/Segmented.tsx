import React from 'react';

interface SegmentedOption {
  value: string;
  label: string;
}

interface SegmentedProps {
  /** Accessible name for the group (not shown visually). */
  label: string;
  value: string;
  options: SegmentedOption[];
  onChange: (value: string) => void;
}

/** Pill-shaped single-choice control; the active option is solid ink. */
export const Segmented: React.FC<SegmentedProps> = ({ label, value, options, onChange }) => (
  <div role="group" aria-label={label} className="inline-flex rounded-full border border-line bg-surface p-1 text-sm">
    {options.map((o) => {
      const active = o.value === value;
      return (
        <button
          key={o.value}
          type="button"
          aria-pressed={active}
          onClick={() => onChange(o.value)}
          className={`whitespace-nowrap rounded-full px-3.5 py-1 font-semibold tabular-nums transition-colors ${
            active ? 'bg-ink text-canvas' : 'text-muted hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      );
    })}
  </div>
);
