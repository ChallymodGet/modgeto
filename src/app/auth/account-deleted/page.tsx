import type { Metadata } from "next";
import { AccountDeletedScreen } from "@/features/auth/auth-screens";

export const metadata: Metadata = { title: "Account being deleted" };

export default function Page() {
  return <AccountDeletedScreen />;
}
