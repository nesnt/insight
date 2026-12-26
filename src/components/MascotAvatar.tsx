import React from "react";

export type MascotMood = "sigma" | "speak" | "shocked" | "sad" | "angry";

const MASCOT_SRC: Record<MascotMood, string> = {
  sigma: "/assets/mascot/mascot_sigma.webp",
  speak: "/assets/mascot/mascot_speak.webp",
  shocked: "/assets/mascot/mascot_shocked.webp",
  sad: "/assets/mascot/mascot_sad.webp",
  angry: "/assets/mascot/mascot_angry.webp",
};

const MASCOT_ALT: Record<MascotMood, string> = {
  sigma: "Maskot Lensa Fokus fokus",
  speak: "Maskot Lensa Fokus mengingatkan",
  shocked: "Maskot Lensa Fokus terkejut",
  sad: "Maskot Lensa Fokus sedih",
  angry: "Maskot Lensa Fokus marah",
};

interface MascotAvatarProps {
  mood?: MascotMood;
  className?: string;
  decorative?: boolean;
}

export const MascotAvatar: React.FC<MascotAvatarProps> = ({
  mood = "sigma",
  className = "h-8 w-8",
  decorative = true,
}) => (
  <img
    src={MASCOT_SRC[mood]}
    alt={decorative ? "" : MASCOT_ALT[mood]}
    aria-hidden={decorative ? "true" : undefined}
    width={192}
    height={192}
    draggable={false}
    className={`pixelated select-none object-contain shrink-0 ${className}`}
  />
);
