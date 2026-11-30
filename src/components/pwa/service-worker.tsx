"use client";

import { WifiOff } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { toast } from "sonner";

function signedIn() {
  return document.cookie.split(";").some((c) => {
    const name = c.trim().split("=")[0];
    return name.startsWith("sb-") && name.includes("-auth-token");
  });
}

/**
 * Registers `/sw.js` (production), shows an "offline" pill while the connection is down and clears pages saved
 * for offline reading once the person has signed out, so the next person on a shared phone can't read them.
 */
function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function ServiceWorker() {
  const offline = !useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then(() => {
          if (!signedIn()) navigator.serviceWorker.controller?.postMessage({ type: "clear-saved-pages" });
        })
        .catch(() => {
          // Registration failures (private mode, blocked storage) only lose offline support.
        });
    }
    const goOffline = () => toast.warning("You're offline. Pages you opened before still work.", { id: "network" });
    const goOnline = () => toast.success("Back online", { id: "network" });
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  if (!offline) return null;
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-[max(0.5rem,env(safe-area-inset-top))] z-[70] flex justify-center px-4">
      <span className="inline-flex items-center gap-2 rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background shadow-lg">
        <WifiOff aria-hidden className="size-4" /> Offline — showing saved pages
      </span>
    </div>
  );
}
