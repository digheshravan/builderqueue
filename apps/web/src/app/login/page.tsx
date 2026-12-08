import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in · BuilderQueue" };

export default function LoginPage() {
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-6 px-4 py-12">
      <div>
        <h1 className="text-2xl font-semibold">Sign in</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          We’ll email you a one-time link. No password.
        </p>
      </div>
      <LoginForm />
    </div>
  );
}
