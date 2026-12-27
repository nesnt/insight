import React, { useEffect, useState } from 'react';

interface NumberInputProps {
  id: string;
  value: number;
  min: number;
  max: number;
  onCommit: (next: number) => void;
  className?: string;
}

export const NumberInput: React.FC<NumberInputProps> = ({
  id,
  value,
  min,
  max,
  onCommit,
  className,
}) => {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        const cleaned = e.target.value.replace(/\D/g, '');
        setDraft(cleaned);
        if (cleaned === '') return;
        const parsed = Number.parseInt(cleaned, 10);
        if (!Number.isNaN(parsed)) {
          onCommit(Math.min(max, Math.max(min, parsed)));
        }
      }}
      onBlur={() => {
        setFocused(false);
        if (draft === '') {
          setDraft(String(value));
          return;
        }
        const parsed = Number.parseInt(draft, 10);
        if (Number.isNaN(parsed)) {
          setDraft(String(value));
          return;
        }
        const clamped = Math.min(max, Math.max(min, parsed));
        setDraft(String(clamped));
        if (clamped !== value) {
          onCommit(clamped);
        }
      }}
      className={className}
    />
  );
};
