import { LoginForm } from "@/components/login-form";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata("/logowanie", "Logowanie");

export default function LoginPage() {
  return <LoginForm />;
}
