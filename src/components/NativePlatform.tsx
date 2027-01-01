import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { Keyboard, KeyboardResize } from "@capacitor/keyboard";
import { useNavigate } from "react-router-dom";

const ROOT_PATHS = new Set(["/", "/menu", "/login", "/register", "/forgot"]);

/**
 * Native Android glue (Capacitor):
 * - Hardware back button closes the top overlay first (modals/chat/square
 *   picker), then navigates back in the app, and only exits from root screens.
 * - Keyboard resize mode keeps chat/DM composers above the soft keyboard.
 * No-op in normal web browsers.
 */
export function NativePlatform() {
  const navigate = useNavigate();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    void Keyboard.setResizeMode({ mode: KeyboardResize.Body }).catch(() => undefined);

    let removeListener: (() => void) | undefined;
    let disposed = false;

    void CapacitorApp.addListener("backButton", () => {
      if (document.querySelector(".modal-overlay, .chat-popup, .square-pick-bar")) {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        return;
      }
      const path = window.location.pathname;
      if (ROOT_PATHS.has(path)) {
        void CapacitorApp.exitApp();
        return;
      }
      if (window.history.length > 1) {
        window.history.back();
      } else {
        navigate("/menu", { replace: true });
      }
    }).then((listener) => {
      if (disposed) {
        void listener.remove();
        return;
      }
      removeListener = () => void listener.remove();
    });

    return () => {
      disposed = true;
      removeListener?.();
    };
  }, [navigate]);

  return null;
}
