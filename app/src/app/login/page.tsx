import { authMode } from "@/lib/authMode";
import { LoginView } from "@/components/LoginView";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  return <LoginView mode={authMode()} />;
}
