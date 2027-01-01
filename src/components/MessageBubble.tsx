import { useEffect, useRef } from "react";

interface MessageBubbleProps {
  messageId: number;
  text: string;
  timestampLabel: string;
  senderName: string;
  senderIndex?: number | null;
  isOwn: boolean;
  onOpenActions: () => void;
}

export function MessageBubble({
  messageId,
  text,
  timestampLabel,
  senderName,
  senderIndex = null,
  isOwn,
  onOpenActions,
}: MessageBubbleProps) {
  const pressTimer = useRef<number | null>(null);

  const clearPress = () => {
    if (pressTimer.current !== null) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };

  useEffect(() => () => clearPress(), []);

  const startPress = () => {
    clearPress();
    pressTimer.current = window.setTimeout(() => {
      pressTimer.current = null;
      onOpenActions();
    }, 550);
  };

  return (
    <div
      className={`msg-row ${isOwn ? "mine" : "other"}`}
      data-message-id={messageId}
      onPointerDown={startPress}
      onPointerUp={clearPress}
      onPointerCancel={clearPress}
      onPointerLeave={clearPress}
      onContextMenu={(event) => {
        event.preventDefault();
        clearPress();
        onOpenActions();
      }}
    >
      <div className={`msg-bubble ${isOwn ? "msg-bubble-mine" : "msg-bubble-other"}`}>
        <div className="msg-sender">
          {senderIndex !== null ? (
            <span
              className={`player-dot-sm player-color-${senderIndex % 4}`}
              aria-hidden="true"
            />
          ) : null}
          <span className="msg-sender-name">{isOwn ? "تو" : senderName}</span>
        </div>
        <p className="msg-text">{text}</p>
        <div className="msg-meta">
          <span className="msg-time">{timestampLabel}</span>
          <button
            type="button"
            className="msg-menu-btn"
            aria-label="گزینه‌های پیام"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              clearPress();
              onOpenActions();
            }}
          >
            ⋯
          </button>
        </div>
      </div>
    </div>
  );
}
