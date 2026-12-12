import { Suspense } from "react";
import { AuthForm } from "@/components/AuthForm";
import { PageSkeleton } from "@/components/PageSkeleton";

export default function SignupPage() {
  return (
    <Suspense fallback={<PageSkeleton title="Sign up" />}>
      <AuthForm mode="signup" />
    </Suspense>
  );
}
