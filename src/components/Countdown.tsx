"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

interface CountdownProps {
  targetIso: string;
  serverNowIso?: string;
  compact?: boolean;
  onExpire?: () => void;
}

function calcParts(ms: number) {
  const clamped = Math.max(0, ms);
  const totalSec = Math.floor(clamped / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds, expired: clamped <= 0 };
}

export function Countdown({
  targetIso,
  serverNowIso,
  compact = false,
  onExpire,
}: CountdownProps) {
  const [offsetMs] = useState(() =>
    serverNowIso ? new Date(serverNowIso).getTime() - Date.now() : 0
  );
  const [remainingMs, setRemainingMs] = useState<number>(() => {
    const target = new Date(targetIso).getTime();
    const now = serverNowIso ? new Date(serverNowIso).getTime() : Date.now();
    return target - now;
  });

  useEffect(() => {
    const target = new Date(targetIso).getTime();
    let expiredFired = false;

    const tick = () => {
      const diff = target - (Date.now() + offsetMs);
      setRemainingMs(diff);
      if (diff <= 0 && !expiredFired) {
        expiredFired = true;
        onExpire?.();
      }
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [targetIso, offsetMs, onExpire]);

  const { days, hours, minutes, seconds, expired } = calcParts(remainingMs);
  const pad = (n: number) => String(n).padStart(2, "0");

  if (expired) {
    return (
      <div className="inline-flex items-center gap-2 rounded-full border border-red-500/35 bg-red-500/10 px-4 py-1.5 text-sm font-medium text-red-300">
        <Clock className="h-4 w-4" />
        Prazo de votação encerrado
      </div>
    );
  }

  if (compact) {
    return (
      <div className="inline-flex items-center gap-2 rounded-lg border border-[#222e42] bg-[#182232] px-3.5 py-1.5 text-xs sm:text-sm font-oswald font-semibold tracking-wider text-amber-300">
        <Clock className="h-3.5 w-3.5 text-[#3b82f6]" />
        <span>
          {days > 0 ? `${days}d ` : ""}
          {pad(hours)}:{pad(minutes)}:{pad(seconds)}
        </span>
      </div>
    );
  }

  const units = [
    { label: "Dias", value: pad(days) },
    { label: "Horas", value: pad(hours) },
    { label: "Min", value: pad(minutes) },
    { label: "Seg", value: pad(seconds) },
  ];

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#60a5fa]">
        <Clock className="h-3.5 w-3.5" />
        <span>Encerramento da votação</span>
      </div>
      <div className="grid grid-cols-4 gap-2 sm:gap-3">
        {units.map((u) => (
          <div
            key={u.label}
            className="flex min-w-[70px] sm:min-w-[88px] flex-col items-center rounded-xl border border-[#222e42] bg-[#121824] px-3 py-3 shadow-lg shadow-black/40"
          >
            <span className="font-oswald text-3xl sm:text-4xl font-bold tracking-wide text-amber-300">
              {u.value}
            </span>
            <span className="mt-0.5 text-[10px] sm:text-xs uppercase tracking-widest text-[#94a3b8]">
              {u.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
