import type { EscalationStage, FocusStatus } from "../types";

interface FocusLensIconProps {
  status: FocusStatus;
  stage?: EscalationStage;
  size?: number;
  className?: string;
}

/**
 * Geometric Focus Lens motif (R-23 user-confirmed asset, R-04 relevant motif):
 * - focused: concentric rings aligned on center moss core
 * - distracted / grace: inner focal dot shifts off-axis according to escalation stage
 * - privacy_paused: horizontal aperture shutter closes over center
 * - idle / ambiguous: resting centered hollow aperture
 */
export function FocusLensIcon({
  status,
  stage = 0,
  size = 36,
  className = "",
}: FocusLensIconProps) {
  const isPrivacy = status === "privacy_paused";
  const isDistracted = status === "distracted";
  const isFocused = status === "focused";

  const offsetX = isDistracted ? (stage >= 2 ? 4.5 : 2.8) : 0;
  const offsetY = isDistracted ? (stage >= 2 ? -3.2 : -1.8) : 0;

  const ringStroke = isFocused
    ? "var(--focus-border)"
    : isDistracted
    ? "var(--accent-bg)"
    : "var(--border-control)";

  const coreFill = isFocused
    ? "var(--focus-ink)"
    : isDistracted
    ? "var(--accent-bg)"
    : "var(--text-secondary)";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle
        cx="18"
        cy="18"
        r="15"
        stroke={ringStroke}
        strokeWidth="2"
      />
      <circle
        cx="18"
        cy="18"
        r="9.5"
        stroke={ringStroke}
        strokeWidth="1.5"
        strokeDasharray={status === "ambiguous" ? "3 2.5" : undefined}
      />
      <line
        x1="18"
        y1="1.5"
        x2="18"
        y2="5.5"
        stroke={ringStroke}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <line
        x1="18"
        y1="30.5"
        x2="18"
        y2="34.5"
        stroke={ringStroke}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <line
        x1="1.5"
        y1="18"
        x2="5.5"
        y2="18"
        stroke={ringStroke}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <line
        x1="30.5"
        y1="18"
        x2="34.5"
        y2="18"
        stroke={ringStroke}
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      {isPrivacy ? (
        <g>
          <line
            x1="10"
            y1="16"
            x2="26"
            y2="16"
            stroke="var(--text-primary)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line
            x1="10"
            y1="20"
            x2="26"
            y2="20"
            stroke="var(--text-primary)"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      ) : (
        <circle
          cx={18 + offsetX}
          cy={18 + offsetY}
          r={isFocused || isDistracted ? 4.2 : 3}
          fill={coreFill}
        />
      )}
    </svg>
  );
}
