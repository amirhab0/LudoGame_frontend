import { useEffect } from "react";
import { socialApi } from "../lib/api";
import { getDmState, initDmStore, recordIncoming, updateContactProfile } from "../lib/dmStore";
import { connectDirectSocket } from "../lib/gameSocket";
import { receiveNotification } from "../lib/notificationStore";
import { useSession } from "../lib/session";
import type { AdminNotification, DirectMessage } from "../lib/types";

/**
 * Keeps a direct-message WebSocket open while signed in so incoming DMs update
 * the local recent-conversations store and unread counters on every page.
 */
export function DirectSocketListener() {
  const { status, player } = useSession();
  const myId = player?.player_id ?? "";

  useEffect(() => {
    if (status !== "authenticated" || !myId) return;
    initDmStore(myId);
    let active = true;

    const disconnect = connectDirectSocket({
      playerId: myId,
      onMessage: (message) => {
        if (!active) return;
        if (message.type === "notification") {
          const rawNotification = message.notification;
          if (!rawNotification || typeof rawNotification !== "object") return;
          const n = rawNotification as Partial<AdminNotification>;
          if (typeof n.id !== "number" || typeof n.message !== "string") return;
          receiveNotification(myId, {
            id: n.id,
            title: typeof n.title === "string" && n.title.trim() ? n.title : null,
            message: n.message,
            priority: n.priority === "important" ? "important" : "normal",
            created_at: typeof n.created_at === "string" ? n.created_at : null,
            read: Boolean(n.read),
          });
          return;
        }
        if (message.type !== "direct_message") return;
        const raw = message.message;
        if (!raw || typeof raw !== "object") return;
        const dm = raw as Partial<DirectMessage>;
        if (
          typeof dm.id !== "number" ||
          typeof dm.sender_id !== "string" ||
          typeof dm.receiver_id !== "string" ||
          typeof dm.message !== "string"
        ) {
          return;
        }
        const incoming: DirectMessage = {
          id: dm.id,
          sender_id: dm.sender_id,
          receiver_id: dm.receiver_id,
          message: dm.message,
          timestamp: typeof dm.timestamp === "string" ? dm.timestamp : null,
          type: typeof dm.type === "string" ? dm.type : "direct_message",
        };
        recordIncoming(myId, incoming);
        // Enrich the contact name only when we have not resolved it yet.
        const contact = getDmState().recent.find((c) => c.player_id === incoming.sender_id);
        if (!contact?.username && !contact?.display_name) {
          void socialApi.lookupById(incoming.sender_id).then((res) => {
            if (!active || !res.ok) return;
            updateContactProfile(myId, {
              player_id: res.data.player_id,
              username: res.data.username,
              display_name: res.data.display_name,
            });
          });
        }
      },
    });

    return () => {
      active = false;
      disconnect();
    };
  }, [status, myId]);

  return null;
}
