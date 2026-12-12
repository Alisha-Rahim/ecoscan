import { Suspense } from "react";
import { AuthForm } from "@/components/AuthForm";
import { PageSkeleton } from "@/components/PageSkeleton";

export default function LoginPage() {
  return (
    <Suspense fallback={<PageSkeleton title="Sign in" />}>
      <AuthForm mode="login" />
    </Suspense>
  );
}
