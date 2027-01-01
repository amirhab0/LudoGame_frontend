import { useEffect, useRef } from "react";
import { useToast } from "./Toast";

/**
 * Shows Persian toasts when the browser/device goes offline or comes back
 * online. Uses navigator.onLine + online/offline events (works in WebView too).
 */
export function NetworkStatus() {
  const toast = useToast();
  const offlineRef = useRef(typeof navigator !== "undefined" && !navigator.onLine);

  useEffect(() => {
    const handleOffline = () => {
      offlineRef.current = true;
      toast("اتصال اینترنت قطع شد.", "error");
    };
    const handleOnline = () => {
      if (!offlineRef.current) return;
      offlineRef.current = false;
      toast("اتصال اینترنت دوباره برقرار شد.", "success");
    };
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, [toast]);

  return null;
}
