import type { ReactNode } from "react";
import { IconAlertTriangle, IconCheck, IconInfo } from "./Icons";

export type BannerVariant = "success" | "error" | "warning" | "info";

export function Banner({
  variant,
  children,
  action,
}: {
  variant: BannerVariant;
  children: ReactNode;
  action?: ReactNode;
}) {
  const Icon = variant === "success" ? IconCheck : variant === "info" ? IconInfo : IconAlertTriangle;
  return (
    <div className={`banner banner-${variant}`} role={variant === "error" ? "alert" : "status"}>
      <span className="banner-icon">
        <Icon size={19} />
      </span>
      <div className="banner-text">{children}</div>
      {action ? <div className="banner-action">{action}</div> : null}
    </div>
  );
}
