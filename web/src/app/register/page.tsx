"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { RegisterForm, type RegisterValues } from "@/components/auth/RegisterForm";
import { Card, PageHeader } from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { homePath, useAuth } from "@/lib/auth";

export default function RegisterPage() {
  const { login } = useAuth();
  const router = useRouter();

  async function submit(values: RegisterValues): Promise<void> {
    await apiFetch("/api/identity/auth/register", {
      method: "POST",
      body: JSON.stringify({ fullName: values.fullName, email: values.email, password: values.password }),
    });
    const res = await apiFetch<{ token: string }>("/api/identity/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: values.email, password: values.password }),
    });
    const role = login(res.token);
    router.replace(role ? homePath(role) : "/");
  }

  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Register" subtitle="Create an account to start your application." />
      <Card>
        <RegisterForm onSubmit={submit} />
      </Card>
      <p className="mt-4 text-sm">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-brand underline">
          Log in
        </Link>
      </p>
    </div>
  );
}