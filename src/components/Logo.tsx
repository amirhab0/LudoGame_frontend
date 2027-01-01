export function LogoMark({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="1.5"
        y="1.5"
        width="45"
        height="45"
        rx="13"
        fill="#101830"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="1.5"
      />
      <circle cx="15" cy="15" r="6" fill="#22c55e" />
      <circle cx="33" cy="15" r="6" fill="#ef4444" />
      <circle cx="15" cy="33" r="6" fill="#3b82f6" />
      <circle cx="33" cy="33" r="6" fill="#f59e0b" />
      <circle cx="24" cy="24" r="4.4" fill="#0c1222" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
      <circle cx="24" cy="24" r="1.8" fill="#f8fafc" />
    </svg>
  );
}

export function Logo({
  size = 40,
  subtitle,
  className,
}: {
  size?: number;
  subtitle?: string;
  className?: string;
}) {
  return (
    <div className={`logo ${className ?? ""}`}>
      <LogoMark size={size} />
      <div className="logo-text">
        <span className="logo-word">لودو</span>
        {subtitle ? <span className="logo-sub">{subtitle}</span> : null}
      </div>
    </div>
  );
}
