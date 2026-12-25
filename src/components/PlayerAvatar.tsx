"use client";

import { useState } from "react";
import { resolvePlayerIconSrc } from "@/lib/assets";

interface PlayerAvatarProps {
  name: string;
  icon?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
}

export function PlayerAvatar({ name, icon, size = "md" }: PlayerAvatarProps) {
  const [imgError, setImgError] = useState(false);

  const dims =
    size === "xl"
      ? "h-24 w-24 text-3xl"
      : size === "lg"
      ? "h-16 w-16 text-xl"
      : size === "sm"
      ? "h-9 w-9 text-xs"
      : "h-11 w-11 text-sm";

  const src = !imgError ? resolvePlayerIconSrc(icon) : null;
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  if (src) {
    return (
      <div
        className={`${dims} shrink-0 overflow-hidden rounded-full border border-[#3b82f6]/35 bg-[#182232] shadow-inner`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={name}
          onError={() => setImgError(true)}
          className="h-full w-full object-cover object-top"
        />
      </div>
    );
  }

  return (
    <div
      className={`${dims} shrink-0 flex items-center justify-center rounded-full border border-[#222e42] bg-gradient-to-br from-[#182232] to-[#0b1017] font-oswald font-bold text-[#60a5fa]`}
    >
      {initials || "?"}
    </div>
  );
}
