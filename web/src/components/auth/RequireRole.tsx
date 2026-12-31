"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { homePath, useAuth, type Role } from "@/lib/auth";

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { role, ready } = useAuth();
  const router = useRouter();
  const allowed = role !== null && roles.includes(role);

  useEffect(() => {
    if (!ready) return;
    if (!role) router.replace("/login");
    else if (!allowed) router.replace(homePath(role));
  }, [ready, role, allowed, router]);

  if (!ready || !allowed) return <p className="text-sm">Loading...</p>;
  return <>{children}</>;
}
