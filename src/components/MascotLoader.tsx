import React, { useEffect, useState } from "react";
import { MascotAvatar, MascotMood } from "./MascotAvatar";

const MOOD_CYCLE: MascotMood[] = ["sigma", "speak", "shocked"];

interface MascotLoaderProps {
  variant?: "fullscreen" | "inline";
  label?: string;
}

export const MascotLoader: React.FC<MascotLoaderProps> = ({
  variant = "fullscreen",
  label = "Lensa Fokus",
}) => {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setStep((prev) => (prev + 1) % MOOD_CYCLE.length);
    }, 380);
    return () => window.clearInterval(id);
  }, []);

  const mood = MOOD_CYCLE[step];

  if (variant === "inline") {
    return (
      <span
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]"
      >
        <span className="inline-flex animate-pixel-hop">
          <MascotAvatar mood={mood} className="h-5 w-5" />
        </span>
        <span>{label}</span>
      </span>
    );
  }

  const progressPct = ((step + 1) / MOOD_CYCLE.length) * 100;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Memuat ${label}`}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)] select-none"
    >
      <div className="flex flex-col items-center gap-5">
        <div className="animate-pixel-hop">
          <MascotAvatar mood={mood} className="h-20 w-20" decorative={false} />
        </div>

        <p className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          {label}
        </p>

        <div className="w-44 h-3 bg-[var(--bg-subtle)] border-[1.5px] border-[var(--border-hairline)] shadow-pixel-sm p-[1px] overflow-hidden">
          <div
            className="h-full pixel-bar-fill text-[var(--accent-focus)] transition-all duration-300"
            style={{ width: `${Math.round(progressPct)}%` }}
          />
        </div>

        <p className="font-pixel text-[10px] tracking-tight text-[var(--text-muted)]">
          MEMUAT...
        </p>
      </div>
    </div>
  );
};
