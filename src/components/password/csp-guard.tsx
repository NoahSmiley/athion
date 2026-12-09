"use client";

import { useEffect } from "react";

// A page where a password is typed has a strict Content-Security-Policy, but a client-side
// navigation (signing out, a link inside the app) keeps the policy of the page it came from,
// which may have none. Next.js puts the request's nonce on every script of a page loaded with
// the policy, so a page whose scripts carry none was reached the other way: load it again,
// once, in full.
export function CspGuard() {
  useEffect(() => {
    const key = `athion:csp-reload:${window.location.pathname}`;
    const withPolicy = Array.from(document.scripts).some((s) => s.nonce);
    try {
      if (withPolicy) {
        sessionStorage.removeItem(key);
        return;
      }
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      return;
    }
    window.location.reload();
  }, []);
  return null;
}
