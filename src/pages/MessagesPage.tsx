import { useCallback, useEffect, useRef, useState } from "react";
import { ApiErrorNote, useCooldown } from "../components/ApiErrorNote";
import { Avatar } from "../components/Avatar";
import { Banner } from "../components/Banner";
import { IconArrowRight, IconChat, IconPlus } from "../components/Icons";
import { MessageActionsModal, type MessageActionTarget } from "../components/MessageActionsModal";
import { MessageBubble } from "../components/MessageBubble";
import { NewDmModal, type DmPickProfile } from "../components/NewDmModal";
import { Topbar } from "../components/Topbar";
import { useToast } from "../components/Toast";
import { chatApi, socialApi } from "../lib/api";
import {
  ensureContact,
  initDmStore,
  markRead,
  recordOutgoing,
  subscribeIncoming,
  updateContactProfile,
  useDmState,
} from "../lib/dmStore";
import { isChatDisabledError } from "../lib/errors";
import {
  contactDisplayName,
  formatConversationTime,
  formatMessageClock,
  mergeMessages,
} from "../lib/messages";
import { toPersianDigits } from "../lib/persian";
import { useSession } from "../lib/session";
import type { ApiError, ApiResult, DirectMessage } from "../lib/types";

interface ContactProfile {
  player_id: string;
  username: string | null;
  display_name: string | null;
}

export default function MessagesPage() {
  const { player } = useSession();
  const toast = useToast();
  const myId = player?.player_id ?? "";
  const dmState = useDmState();

  const [activeId, setActiveId] = useState<string | null>(null);
  const activeIdRef = useRef<string | null>(null);

  const [profiles, setProfiles] = useState<Record<string, ContactProfile>>({});
  const lookupTriedRef = useRef<Set<string>>(new Set());

  const [threadMessages, setThreadMessages] = useState<DirectMessage[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadLoaded, setThreadLoaded] = useState(false);
  const [threadError, setThreadError] = useState<ApiError | null>(null);
  const [threadReloadKey, setThreadReloadKey] = useState(0);

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<ApiError | null>(null);
  const sendCooldown = useCooldown(sendError);

  const [chatDisabled, setChatDisabled] = useState(false);
  const [newDmOpen, setNewDmOpen] = useState(false);
  const [actionTarget, setActionTarget] = useState<MessageActionTarget | null>(null);

  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    if (!myId) return;
    initDmStore(myId);
    lookupTriedRef.current = new Set();
    setActiveId(null);
    setThreadMessages([]);
    setThreadLoaded(false);
    setThreadError(null);
    setSendError(null);
    setInput("");
    setChatDisabled(false);
  }, [myId]);

  // Resolve display names for stored conversations that only have an id.
  useEffect(() => {
    if (!myId) return;
    const missing = dmState.recent.filter(
      (contact) => !contact.username && !contact.display_name && !lookupTriedRef.current.has(contact.player_id),
    );
    for (const contact of missing) {
      lookupTriedRef.current.add(contact.player_id);
      void socialApi.lookupById(contact.player_id).then((res) => {
        if (!res.ok) return;
        const profile: ContactProfile = {
          player_id: res.data.player_id,
          username: res.data.username,
          display_name: res.data.display_name,
        };
        setProfiles((prev) => ({ ...prev, [res.data.player_id]: profile }));
        updateContactProfile(myId, profile);
      });
    }
  }, [dmState.recent, myId]);

  // Load conversation history when the active contact changes.
  useEffect(() => {
    if (!myId || !activeId) {
      setThreadMessages([]);
      setThreadLoaded(false);
      setThreadLoading(false);
      setThreadError(null);
      return;
    }
    let cancelled = false;
    setThreadMessages([]);
    setThreadLoaded(false);
    setThreadLoading(true);
    setThreadError(null);
    setSendError(null);
    void (async () => {
      const res = await chatApi.getDirectMessages(myId, activeId, 50);
      if (cancelled) return;
      setThreadLoading(false);
      setThreadLoaded(true);
      if (!res.ok) {
        if (isChatDisabledError(res.error)) {
          setChatDisabled(true);
          setThreadError(null);
        } else {
          setThreadError(res.error);
        }
        return;
      }
      setThreadError(null);
      setThreadMessages((prev) => mergeMessages(prev, res.data.messages ?? []));
    })();
    return () => {
      cancelled = true;
    };
  }, [myId, activeId, threadReloadKey]);

  // Keep the open conversation marked as read.
  useEffect(() => {
    if (!myId || !activeId) return;
    if ((dmState.unread[activeId] ?? 0) > 0) markRead(myId, activeId);
  }, [myId, activeId, dmState.unread]);

  // Live incoming direct messages for the open conversation.
  useEffect(() => {
    if (!myId) return;
    const unsubscribe = subscribeIncoming((incoming) => {
      const otherId = incoming.sender_id === myId ? incoming.receiver_id : incoming.sender_id;
      if (!otherId || otherId !== activeIdRef.current) return;
      setThreadMessages((prev) => mergeMessages(prev, [incoming]));
      markRead(myId, otherId);
    });
    return unsubscribe;
  }, [myId]);

  // Close per-message action state when switching conversations.
  useEffect(() => {
    setActionTarget(null);
  }, [activeId]);

  // Auto-scroll to the newest message.
  useEffect(() => {
    if (!activeId) return;
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [activeId, threadMessages.length, threadLoading, chatDisabled]);

  const openConversation = useCallback(
    (profile: DmPickProfile) => {
      if (!myId || !profile.player_id) return;
      if (profile.player_id === myId) {
        toast("نمی‌توانی به خودت پیام خصوصی بدهی.", "error");
        return;
      }
      setProfiles((prev) => {
        const existing = prev[profile.player_id];
        return {
          ...prev,
          [profile.player_id]: {
            player_id: profile.player_id,
            username: profile.username ?? existing?.username ?? null,
            display_name: profile.display_name ?? existing?.display_name ?? null,
          },
        };
      });
      ensureContact(myId, {
        player_id: profile.player_id,
        username: profile.username ?? null,
        display_name: profile.display_name ?? null,
      });
      setActiveId(profile.player_id);
      setNewDmOpen(false);
      setSendError(null);
      setInput("");
    },
    [myId, toast],
  );

  if (!player) return null;

  const activeRecent = activeId
    ? dmState.recent.find((contact) => contact.player_id === activeId) ?? null
    : null;
  const activeProfile = activeId ? profiles[activeId] ?? null : null;
  const activeUsername = activeProfile?.username ?? activeRecent?.username ?? null;
  const activeDisplayName = contactDisplayName(
    activeProfile?.display_name ?? activeRecent?.display_name,
    activeUsername,
  );

  const handleSend = async () => {
    if (!myId || !activeId || sending || chatDisabled) return;
    const text = input.trim();
    if (!text) return;
    if (text.length > 500) {
      setSendError({ status: 400, message: "پیام خیلی بلند است (حداکثر ۵۰۰ کاراکتر)." });
      return;
    }
    if (sendCooldown > 0) return;
    setSendError(null);
    setSending(true);
    const res = await chatApi.sendDirectMessage(myId, activeId, text);
    setSending(false);
    if (!res.ok) {
      if (isChatDisabledError(res.error)) {
        setChatDisabled(true);
        setSendError(null);
        return;
      }
      setSendError(res.error);
      return;
    }
    const msg = res.data.message;
    if (msg) {
      setThreadMessages((prev) => mergeMessages(prev, [msg]));
      recordOutgoing(
        myId,
        {
          player_id: activeId,
          username: activeUsername,
          display_name: activeDisplayName,
        },
        msg.message,
        msg.timestamp,
      );
    }
    setInput("");
  };

  const openMessageActions = (msg: DirectMessage) => {
    const isOwn = msg.sender_id === myId;
    setActionTarget({
      messageId: msg.id,
      messageType: "direct_message",
      isOwn,
      canDelete: isOwn,
      preview: msg.message.length > 120 ? `${msg.message.slice(0, 117)}…` : msg.message,
    });
  };

  const handleDeleteMessage = async (target: MessageActionTarget): Promise<ApiResult<unknown>> => {
    if (!myId || !activeId) {
      return { ok: false, error: { status: 400, message: "گفت‌وگو انتخاب نشده است." } };
    }
    const res = await chatApi.deleteDirectMessage(myId, activeId, target.messageId);
    if (res.ok) {
      setThreadMessages((prev) => prev.filter((message) => message.id !== target.messageId));
    }
    return res;
  };

  const handleReportMessage = (target: MessageActionTarget, reason: string): Promise<ApiResult<unknown>> => {
    return chatApi.reportMessage("direct_message", target.messageId, reason);
  };

  return (
    <div className="app-page">
      <Topbar backTo="/menu" backLabel="منو" showLogout />

      <main className="app-main dm-main">
        <div className="section-head dm-head">
          <div>
            <h2>پیام‌های خصوصی</h2>
            <p className="dm-head-note">گفت‌وگوهای دو نفره‌ات را اینجا ببین و پیام تازه بفرست.</p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setNewDmOpen(true)}
          >
            <IconPlus size={18} />
            گفت‌وگوی جدید
          </button>
        </div>

        {chatDisabled ? <Banner variant="warning">چت توسط مدیر غیرفعال شده است.</Banner> : null}

        <div className={`dm-layout ${activeId ? "has-active" : ""}`}>
          <aside className="card dm-sidebar" aria-label="گفت‌وگوها">
            <div className="dm-sidebar-head">
              <h3>گفت‌وگوها</h3>
              <span className="dm-count">{toPersianDigits(dmState.recent.length)}</span>
            </div>
            {dmState.recent.length === 0 ? (
              <div className="dm-sidebar-empty">
                <p className="empty-state">هنوز گفت‌وگویی نداری. با «گفت‌وگوی جدید» شروع کن.</p>
              </div>
            ) : (
              <ul className="dm-list">
                {dmState.recent.map((contact) => {
                  const profile = profiles[contact.player_id];
                  const username = profile?.username ?? contact.username;
                  const displayName = contactDisplayName(
                    profile?.display_name ?? contact.display_name,
                    username,
                  );
                  const unread = dmState.unread[contact.player_id] ?? 0;
                  const isActive = contact.player_id === activeId;
                  return (
                    <li key={contact.player_id}>
                      <button
                        type="button"
                        className={`dm-contact ${isActive ? "is-active" : ""} ${
                          unread > 0 ? "has-unread" : ""
                        }`}
                        onClick={() =>
                          openConversation({
                            player_id: contact.player_id,
                            username,
                            display_name: profile?.display_name ?? contact.display_name,
                          })
                        }
                        aria-current={isActive ? "true" : undefined}
                      >
                        <Avatar name={displayName} seed={contact.player_id} size="sm" />
                        <span className="dm-contact-body">
                          <span className="dm-contact-top">
                            <strong className="dm-contact-name">{displayName}</strong>
                            {contact.last_timestamp ? (
                              <span className="dm-contact-time">
                                {formatConversationTime(contact.last_timestamp)}
                              </span>
                            ) : null}
                          </span>
                          <span className="dm-contact-bottom">
                            <span className="dm-contact-preview">
                              {contact.last_message || "هنوز پیامی نیست"}
                            </span>
                            {unread > 0 ? (
                              <span className="unread-badge">
                                {toPersianDigits(unread > 99 ? 99 : unread)}
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          <section className="card dm-thread" aria-label="گفت‌وگو">
            {!activeId ? (
              <div className="dm-placeholder">
                <IconChat size={44} />
                <p>یک گفت‌وگو را انتخاب کن یا گفت‌وگوی جدید بساز.</p>
              </div>
            ) : (
              <>
                <header className="dm-thread-head">
                  <button
                    type="button"
                    className="icon-btn dm-back-btn"
                    aria-label="بازگشت به گفت‌وگوها"
                    onClick={() => setActiveId(null)}
                  >
                    <IconArrowRight size={20} />
                  </button>
                  <Avatar name={activeDisplayName} seed={activeId} size="sm" />
                  <div className="dm-thread-info">
                    <strong className="dm-thread-name">{activeDisplayName}</strong>
                    {activeUsername ? (
                      <span className="dm-thread-user" dir="ltr">
                        @{activeUsername}
                      </span>
                    ) : null}
                  </div>
                </header>

                <div className="msg-list" ref={listRef} aria-live="polite">
                  {threadLoading && !threadLoaded ? (
                    <div className="list-loading">
                      <span className="spinner" aria-hidden="true" />
                      در حال بارگذاری پیام‌ها…
                    </div>
                  ) : chatDisabled ? null : threadError && threadMessages.length === 0 ? (
                    <div className="dm-thread-notice">
                      <ApiErrorNote error={threadError} />
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setThreadReloadKey((key) => key + 1)}
                      >
                        تلاش دوباره
                      </button>
                    </div>
                  ) : threadMessages.length === 0 ? (
                    <p className="dm-thread-empty">هنوز پیامی در این گفت‌وگو نیست. اولین پیام را بفرست!</p>
                  ) : (
                    threadMessages.map((message) => {
                      const isOwn = message.sender_id === myId;
                      return (
                        <MessageBubble
                          key={message.id}
                          messageId={message.id}
                          text={message.message}
                          timestampLabel={formatMessageClock(message.timestamp)}
                          senderName={isOwn ? "تو" : activeDisplayName}
                          isOwn={isOwn}
                          onOpenActions={() => openMessageActions(message)}
                        />
                      );
                    })
                  )}
                </div>

                {!chatDisabled ? (
                  <div className="dm-compose-wrap">
                    <ApiErrorNote error={sendError} />
                    <form
                      className="chat-compose dm-compose"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void handleSend();
                      }}
                    >
                      <input
                        type="text"
                        className="input chat-input"
                        value={input}
                        onChange={(event) => {
                          setInput(event.target.value);
                          if (sendError && sendError.status !== 429) setSendError(null);
                        }}
                        placeholder="پیامت را بنویس…"
                        aria-label="متن پیام"
                        maxLength={500}
                        autoComplete="off"
                        disabled={sending}
                      />
                      <button
                        type="submit"
                        className="btn btn-primary dm-send-btn"
                        disabled={sending || sendCooldown > 0 || input.trim().length === 0}
                      >
                        {sending ? <span className="spinner" aria-hidden="true" /> : "ارسال"}
                      </button>
                    </form>
                  </div>
                ) : null}
              </>
            )}
          </section>
        </div>
      </main>

      <NewDmModal open={newDmOpen} onClose={() => setNewDmOpen(false)} onPick={openConversation} />
      <MessageActionsModal
        target={actionTarget}
        onClose={() => setActionTarget(null)}
        onDeleteMessage={handleDeleteMessage}
        onReportMessage={handleReportMessage}
      />
    </div>
  );
}
