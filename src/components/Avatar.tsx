export function Avatar({
  name,
  seed,
  size = "sm",
}: {
  name: string;
  seed?: string;
  size?: "sm" | "md" | "lg";
}) {
  const label = (name ?? "").trim();
  const initial = Array.from(label)[0] ?? "?";
  const source = seed && seed.length > 0 ? seed : label || "?";
  let hash = 0;
  for (let i = 0; i < source.length; i++) {
    hash = (hash * 31 + source.charCodeAt(i)) >>> 0;
  }
  const hue = hash % 360;
  const background = `linear-gradient(135deg, hsl(${hue} 68% 58%), hsl(${(hue + 48) % 360} 68% 44%))`;
  return (
    <span className={`avatar avatar-${size}`} style={{ background }} aria-hidden="true">
      {initial}
    </span>
  );
}
