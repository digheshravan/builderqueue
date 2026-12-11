import { AuthLinks, TextLink } from "../auth-ui";
import { SignupForm } from "./signup-form";

export const metadata = { title: "Create account · BuilderQueue" };

export default function SignupPage() {
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-6 px-4 py-12">
      <div>
        <h1 className="text-2xl font-semibold">Create an account</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose a password. We’ll email you a code once to confirm your address.
        </p>
      </div>
      <SignupForm />
      <AuthLinks>
        Already have an account? <TextLink href="/login">Sign in</TextLink>
      </AuthLinks>
    </div>
  );
}
