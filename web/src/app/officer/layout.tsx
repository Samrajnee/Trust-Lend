import type { ReactNode } from "react";
import { RequireRole } from "@/components/auth/RequireRole";

export default function Layout({ children }: { children: ReactNode }) {
  return <RequireRole roles={["officer", "admin"]}>{children}</RequireRole>;
}
