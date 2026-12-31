"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoginForm, type LoginValues } from "@/components/auth/LoginForm";
import { Card, PageHeader } from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { homePath, useAuth } from "@/lib/auth";

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();

  async function submit(values: LoginValues): Promise<void> {
    const res = await apiFetch<{ token: string }>("/api/identity/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: values.email, password: values.password }),
    });
    const role = login(res.token);
    router.replace(role ? homePath(role) : "/");
  }

  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Log in" subtitle="Welcome back. Enter your details to continue." />
      <Card>
        <LoginForm onSubmit={submit} />
      </Card>
      <p className="mt-4 text-sm">
        New to TrustLend?{" "}
        <Link href="/register" className="font-medium text-brand underline">
          Register
        </Link>
      </p>
    </div>
  );
}