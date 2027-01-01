import { useSyncExternalStore } from "react";
import { notificationsApi } from "./api";
import type { AdminNotification, ApiError } from "./types";

export interface NotificationState {
  notifications: AdminNotification[];
  loaded: boolean;
  loading: boolean;
  error: ApiError | null;
}

const EMPTY: NotificationState = {
  notifications: [],
  loaded: false,
  loading: false,
  error: null,
};

let ownerId = "";
let state: NotificationState = EMPTY;
let refreshPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getNotificationState(): NotificationState {
  return state;
}

export function useNotificationState(): NotificationState {
  return useSyncExternalStore(subscribe, getNotificationState, getNotificationState);
}

export function initNotificationStore(id: string): void {
  if (!id || id === ownerId) return;
  ownerId = id;
  state = { ...EMPTY };
  notify();
  void refreshNotifications(id);
}

export function resetNotificationStore(): void {
  if (!ownerId && state === EMPTY) return;
  ownerId = "";
  state = EMPTY;
  refreshPromise = null;
  notify();
}

export async function refreshNotifications(id = ownerId): Promise<void> {
  if (!id || id !== ownerId) return;
  if (refreshPromise) {
    await refreshPromise;
    return;
  }
  state = { ...state, loading: true };
  notify();
  refreshPromise = (async () => {
    const res = await notificationsApi.list(100);
    if (id !== ownerId) return;
    if (!res.ok) {
      state = { ...state, loaded: true, loading: false, error: res.error };
      notify();
      return;
    }
    const localById = new Map(state.notifications.map((item) => [item.id, item]));
    const incoming = res.data.notifications.map((item) => {
      const existing = localById.get(item.id);
      // Keep optimistic/local read state if the server response raced a mark-read.
      return existing && existing.read && !item.read ? { ...item, read: true } : item;
    });
    const incomingIds = new Set(incoming.map((item) => item.id));
    const extras = state.notifications.filter((item) => !incomingIds.has(item.id));
    const notifications = [...extras, ...incoming]
      .sort((a, b) => b.id - a.id)
      .slice(0, 100);
    state = { notifications, loaded: true, loading: false, error: null };
    notify();
  })();
  try {
    await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

export function receiveNotification(id: string, incoming: AdminNotification): void {
  if (!id || !Number.isFinite(incoming.id)) return;
  if (id !== ownerId) {
    ownerId = id;
    state = { ...EMPTY };
    notify();
    void refreshNotifications(id);
  }
  const existing = state.notifications.find((item) => item.id === incoming.id);
  const mergedItem: AdminNotification = existing?.read ? { ...incoming, read: true } : incoming;
  const notifications = existing
    ? state.notifications.map((item) => (item.id === incoming.id ? mergedItem : item))
    : [mergedItem, ...state.notifications]
        .sort((a, b) => b.id - a.id)
        .slice(0, 100);
  state = { ...state, notifications, loaded: true };
  notify();
}

export async function markNotificationRead(id: string, notificationId: number): Promise<boolean> {
  if (!id || id !== ownerId) return false;
  const target = state.notifications.find((item) => item.id === notificationId);
  if (!target || target.read) return true;
  state = {
    ...state,
    notifications: state.notifications.map((item) =>
      item.id === notificationId ? { ...item, read: true } : item,
    ),
  };
  notify();
  const res = await notificationsApi.markRead(notificationId);
  if (id !== ownerId) return false;
  if (!res.ok) {
    state = {
      ...state,
      notifications: state.notifications.map((item) =>
        item.id === notificationId ? { ...item, read: false } : item,
      ),
    };
    notify();
    return false;
  }
  return true;
}

export async function markAllNormalRead(id: string): Promise<void> {
  if (!id || id !== ownerId) return;
  const unreadNormal = state.notifications.filter(
    (item) => !item.read && item.priority !== "important",
  );
  if (unreadNormal.length === 0) return;
  const ids = new Set(unreadNormal.map((item) => item.id));
  state = {
    ...state,
    notifications: state.notifications.map((item) =>
      ids.has(item.id) ? { ...item, read: true } : item,
    ),
  };
  notify();
  const results = await Promise.all(unreadNormal.map((item) => notificationsApi.markRead(item.id)));
  if (id !== ownerId) return;
  const failed = new Set(
    unreadNormal.filter((_, index) => !results[index].ok).map((item) => item.id),
  );
  if (failed.size > 0) {
    state = {
      ...state,
      notifications: state.notifications.map((item) =>
        failed.has(item.id) ? { ...item, read: false } : item,
      ),
    };
    notify();
  }
}
