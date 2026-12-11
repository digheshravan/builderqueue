import { AuthLinks, TextLink } from "../auth-ui";
import { ResetForm } from "./reset-form";

export const metadata = { title: "Reset password · BuilderQueue" };

export default function ResetPage() {
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-6 px-4 py-12">
      <div>
        <h1 className="text-2xl font-semibold">Reset password</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          We’ll email you a 6-digit code, then you choose a new password.
        </p>
      </div>
      <ResetForm />
      <AuthLinks>
        Remembered it? <TextLink href="/login">Sign in</TextLink>
      </AuthLinks>
    </div>
  );
}
