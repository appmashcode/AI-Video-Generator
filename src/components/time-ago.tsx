"use client";

import { useEffect, useState } from "react";

const full = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
const short = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });

function relative(then: number, now: number) {
  const minutes = Math.round((now - then) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return null; // older: show the date
}

/**
 * "5 min ago", "yesterday" or "5 Dec, 7:13 pm", in the viewer's own time zone, with the full date and
 * time on hover. Updates every minute.
 */
export function TimeAgo({ iso, className }: { iso: string; className?: string }) {
  const then = new Date(iso).getTime();
  const [now, setNow] = useState<number | null>(null); // null until mounted: the server does not know the viewer's clock
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 60_000);
    return () => clearInterval(timer);
  }, []);

  const text = now === null ? short.format(then) : (relative(then, now) ?? short.format(then));
  return (
    <time dateTime={iso} title={full.format(then)} className={className} suppressHydrationWarning>
      {text}
    </time>
  );
}
