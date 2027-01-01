import { useSyncExternalStore } from "react";
import type { DirectMessage } from "./types";

export interface DmContact {
  player_id: string;
  username: string | null;
  display_name: string | null;
  last_message: string;
  last_timestamp: string | null;
}

export interface DmState {
  recent: DmContact[];
  unread: Record<string, number>;
}

export interface DmProfile {
  player_id: string;
  username?: string | null;
  display_name?: string | null;
}

const EMPTY: DmState = { recent: [], unread: {} };

let ownerId = "";
let state: DmState = EMPTY;
const listeners = new Set<() => void>();
const incomingListeners = new Set<(message: DirectMessage) => void>();

function storageKey(id: string): string {
  return `ludo.dm.v1:${id}`;
}

function notify(): void {
  for (const listener of listeners) listener();
}

function persist(): void {
  if (!ownerId) return;
  try {
    window.localStorage.setItem(storageKey(ownerId), JSON.stringify(state));
  } catch {
    /* storage unavailable */
  }
}

function readStored(id: string): DmState {
  try {
    const raw = window.localStorage.getItem(storageKey(id));
    if (!raw) return { recent: [], unread: {} };
    const parsed = JSON.parse(raw) as Partial<DmState> | null;
    const recent: DmContact[] = Array.isArray(parsed?.recent)
      ? parsed!.recent
          .filter((item): item is DmContact => Boolean(item) && typeof item.player_id === "string")
          .map((item) => ({
            player_id: String(item.player_id),
            username: typeof item.username === "string" ? item.username : null,
            display_name: typeof item.display_name === "string" ? item.display_name : null,
            last_message: typeof item.last_message === "string" ? item.last_message : "",
            last_timestamp: typeof item.last_timestamp === "string" ? item.last_timestamp : null,
          }))
      : [];
    const unread: Record<string, number> = {};
    if (parsed?.unread && typeof parsed.unread === "object") {
      for (const [key, value] of Object.entries(parsed.unread)) {
        if (typeof value === "number" && value > 0) unread[key] = value;
      }
    }
    return { recent, unread };
  } catch {
    return { recent: [], unread: {} };
  }
}

export function initDmStore(id: string): void {
  if (!id || id === ownerId) return;
  ownerId = id;
  state = readStored(id);
  notify();
}

export function subscribeDm(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getDmState(): DmState {
  return state;
}

export function useDmState(): DmState {
  return useSyncExternalStore(subscribeDm, getDmState, getDmState);
}

export function subscribeIncoming(listener: (message: DirectMessage) => void): () => void {
  incomingListeners.add(listener);
  return () => {
    incomingListeners.delete(listener);
  };
}

export function unreadTotal(dmState: DmState): number {
  return Object.values(dmState.unread).reduce((sum, value) => sum + (value > 0 ? value : 0), 0);
}

/** Called by the global direct socket listener when a direct_message arrives. */
export function recordIncoming(owner: string, message: DirectMessage): void {
  if (!message || typeof message !== "object") return;
  if (owner !== ownerId) initDmStore(owner);
  const senderId = typeof message.sender_id === "string" ? message.sender_id : "";
  if (!senderId || senderId === owner) return;
  const text = typeof message.message === "string" ? message.message : "";
  const timestamp = typeof message.timestamp === "string" ? message.timestamp : null;
  const existing = state.recent.find((contact) => contact.player_id === senderId);
  const updated: DmContact = {
    player_id: senderId,
    username: existing?.username ?? null,
    display_name: existing?.display_name ?? null,
    last_message: text,
    last_timestamp: timestamp,
  };
  const recent = [updated, ...state.recent.filter((c) => c.player_id !== senderId)].slice(0, 60);
  const unread = { ...state.unread, [senderId]: (state.unread[senderId] ?? 0) + 1 };
  state = { recent, unread };
  persist();
  notify();
  for (const listener of incomingListeners) listener(message);
}

/** Called after sending a DM successfully. */
export function recordOutgoing(
  owner: string,
  contact: DmProfile,
  message: string,
  timestamp: string | null,
): void {
  if (owner !== ownerId) initDmStore(owner);
  const existing = state.recent.find((item) => item.player_id === contact.player_id);
  const updated: DmContact = {
    player_id: contact.player_id,
    username: contact.username ?? existing?.username ?? null,
    display_name: contact.display_name ?? existing?.display_name ?? null,
    last_message: message,
    last_timestamp: timestamp,
  };
  const recent = [updated, ...state.recent.filter((c) => c.player_id !== contact.player_id)].slice(0, 60);
  state = { ...state, recent };
  persist();
  notify();
}

/** Add a contact to the conversation list if missing (e.g. after starting a new DM). */
export function ensureContact(owner: string, profile: DmProfile): void {
  if (!profile.player_id) return;
  if (owner !== ownerId) initDmStore(owner);
  const existing = state.recent.find((item) => item.player_id === profile.player_id);
  if (existing) {
    const username = profile.username ?? existing.username;
    const displayName = profile.display_name ?? existing.display_name;
    if (username === existing.username && displayName === existing.display_name) return;
    state = {
      ...state,
      recent: state.recent.map((item) =>
        item.player_id === profile.player_id
          ? { ...item, username, display_name: displayName }
          : item,
      ),
    };
    persist();
    notify();
    return;
  }
  const contact: DmContact = {
    player_id: profile.player_id,
    username: profile.username ?? null,
    display_name: profile.display_name ?? null,
    last_message: "",
    last_timestamp: null,
  };
  state = { ...state, recent: [contact, ...state.recent].slice(0, 60) };
  persist();
  notify();
}

export function updateContactProfile(owner: string, profile: DmProfile): void {
  if (owner !== ownerId) initDmStore(owner);
  if (!state.recent.some((item) => item.player_id === profile.player_id)) return;
  state = {
    ...state,
    recent: state.recent.map((item) =>
      item.player_id === profile.player_id
        ? {
            ...item,
            username: profile.username ?? item.username,
            display_name: profile.display_name ?? item.display_name,
          }
        : item,
    ),
  };
  persist();
  notify();
}

export function markRead(owner: string, playerId: string): void {
  if (owner !== ownerId) initDmStore(owner);
  if (!state.unread[playerId]) return;
  const unread = { ...state.unread };
  delete unread[playerId];
  state = { ...state, unread };
  persist();
  notify();
}
