import { Navigate } from "react-router-dom";
import { useSession } from "../lib/session";

export default function SplashPage() {
  const { status } = useSession();
  return <Navigate to={status === "authenticated" ? "/menu" : "/login"} replace />;
}
