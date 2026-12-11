"use client";

import { openCookiePreferences } from "@/lib/cookieConsent";

interface CookiePreferencesButtonProps {
  label?: string;
  className?: string;
}

export function CookiePreferencesButton({
  label = "Çerez Tercihleri",
  className = "px-3 py-2 text-[13px] font-extrabold text-lp-muted transition-colors hover:text-lp-text-alt cursor-pointer",
}: CookiePreferencesButtonProps) {
  return (
    <button
      type="button"
      onClick={() => openCookiePreferences()}
      className={className}
    >
      {label}
    </button>
  );
}
