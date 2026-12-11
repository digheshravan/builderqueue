import { Suspense } from "react";
import { AuthLinks, TextLink } from "./auth-ui";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in · BuilderQueue" };

const NOTICES: Record<string, string> = {
  "password-saved": "Password saved. Sign in with your new password.",
  "account-deleted": "Your account and all its data were deleted.",
  link: "That sign-in link didn't work. Sign in below instead.",
};

async function Notice({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  const { notice, error } = await searchParams;
  const text = NOTICES[notice ?? error ?? ""];
  if (!text) return null;
  return (
    <p role="status" className="text-sm text-green-700 dark:text-green-400">
      {text}
    </p>
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-6 px-4 py-12">
      <div>
        <h1 className="text-2xl font-medium">Sign in</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Use your password, or get a 6-digit code by email.
        </p>
      </div>
      <Suspense>
        <Notice searchParams={searchParams} />
      </Suspense>
      <LoginForm />
      <AuthLinks>
        New here? <TextLink href="/login/signup">Create an account</TextLink>
      </AuthLinks>
    </div>
  );
}
