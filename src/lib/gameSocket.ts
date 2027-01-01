import { apiRequest } from "./api";
import { WS_BASE_URL } from "./config";
import type { WsTicketResponse } from "./types";

export type SocketStatus = "connecting" | "open" | "closed";
export type SocketSend = (payload: Record<string, unknown>) => boolean;

export interface SocketOptions {
  onMessage: (message: Record<string, unknown>) => void;
  onStatusChange?: (status: SocketStatus) => void;
  onOpen?: (send: SocketSend) => void;
  onClose?: () => void;
}

export interface GameSocketOptions extends SocketOptions {
  gameId: string;
}

export interface DirectSocketOptions extends SocketOptions {
  playerId: string;
}

const MAX_BACKOFF_MS = 15_000;
const PING_INTERVAL_MS = 25_000;

/**
 * Authenticated WebSocket connection using single-use `/auth/ws-ticket` tickets:
 * - Fresh ticket before every connect.
 * - Reconnect backoff 1s, 2s, 4s… capped at 15s.
 * - Periodic ping.
 */
export function connectSocketPath(
  path: string,
  { onMessage, onStatusChange, onOpen, onClose }: SocketOptions,
): () => void {
  let disposed = false;
  let socket: WebSocket | null = null;
  let reconnectTimer: number | undefined;
  let pingTimer: number | undefined;
  let attempt = 0;

  const send: SocketSend = (payload) => {
    if (!socket || socket.readyState !== WebSocket.OPEN) return false;
    try {
      socket.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  };

  const clearTimers = () => {
    if (reconnectTimer !== undefined) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
    }
    if (pingTimer !== undefined) {
      window.clearInterval(pingTimer);
      pingTimer = undefined;
    }
  };

  const scheduleReconnect = () => {
    if (disposed) return;
    onStatusChange?.("closed");
    const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempt);
    attempt += 1;
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = undefined;
      void open();
    }, delay);
  };

  const open = async () => {
    if (disposed) return;
    onStatusChange?.("connecting");

    const ticketRes = await apiRequest<WsTicketResponse>("POST", "/auth/ws-ticket");
    if (disposed) return;
    if (!ticketRes.ok) {
      scheduleReconnect();
      return;
    }

    const url = `${WS_BASE_URL}${path}?ticket=${encodeURIComponent(ticketRes.data.ticket)}`;
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      scheduleReconnect();
      return;
    }
    socket = ws;

    ws.onopen = () => {
      if (disposed) {
        ws.close();
        return;
      }
      attempt = 0;
      onStatusChange?.("open");
      onOpen?.(send);
      pingTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: "ping" }));
          } catch {
            /* ignore */
          }
        }
      }, PING_INTERVAL_MS);
    };

    ws.onmessage = (event: MessageEvent) => {
      if (disposed) return;
      const raw = typeof event.data === "string" ? event.data : "";
      if (!raw) return;
      try {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          onMessage(parsed as Record<string, unknown>);
        }
      } catch {
        /* ignore malformed server messages */
      }
    };

    ws.onerror = () => {
      /* onclose handles reconnection */
    };

    ws.onclose = () => {
      if (pingTimer !== undefined) {
        window.clearInterval(pingTimer);
        pingTimer = undefined;
      }
      if (socket === ws) socket = null;
      onClose?.();
      if (!disposed) scheduleReconnect();
    };
  };

  void open();

  return () => {
    disposed = true;
    clearTimers();
    if (socket) {
      const ws = socket;
      socket = null;
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      try {
        ws.close();
      } catch {
        /* ignore */
      }
    }
  };
}

export function connectGameSocket(options: GameSocketOptions): () => void {
  return connectSocketPath(`/games/${encodeURIComponent(options.gameId)}/ws`, options);
}

export function connectDirectSocket(options: DirectSocketOptions): () => void {
  return connectSocketPath(`/ws/direct/${encodeURIComponent(options.playerId)}`, options);
}
