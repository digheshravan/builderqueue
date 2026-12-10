"use client";

import { useActionState, useState } from "react";
import { sendCode, verifyCode, type LoginState } from "./actions";

const initial: LoginState = { step: "email", status: "idle" };
const input = "rounded-md border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700";
const primary =
  "rounded-md bg-zinc-900 px-3 py-2 font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900";

async function login(prev: LoginState, formData: FormData) {
  return formData.get("intent") === "verify"
    ? verifyCode(prev, formData)
    : sendCode(prev, formData);
}

export function LoginForm() {
  const [state, action, pending] = useActionState(login, initial);
  // "Use a different email" goes back to step 1 until the next server result arrives.
  const [editedState, setEditedState] = useState<LoginState | null>(null);
  const editing = editedState === state;
  const onCodeStep = state.step === "code" && !editing;

  const message = state.message && (
    <p
      role={state.status === "error" ? "alert" : "status"}
      className={
        state.status === "error"
          ? "text-sm text-red-600"
          : "text-sm text-green-700 dark:text-green-400"
      }
    >
      {state.message}
    </p>
  );

  if (!onCodeStep) {
    return (
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="intent" value="send" />
        <label htmlFor="email" className="text-sm font-medium">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          defaultValue={state.email}
          className={input}
        />
        <button type="submit" disabled={pending} className={primary}>
          {pending ? "Sending…" : "Send code"}
        </button>
        {!editing && message}
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="intent" value="verify" />
        <input type="hidden" name="email" value={state.email} />
        <label htmlFor="code" className="text-sm font-medium">
          6-digit code
        </label>
        <input
          id="code"
          name="code"
          required
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          placeholder="123456"
          className={`${input} font-mono text-lg tracking-[0.4em]`}
        />
        <button type="submit" disabled={pending} className={primary}>
          {pending ? "Checking…" : "Sign in"}
        </button>
        {message}
      </form>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <form action={action}>
          <input type="hidden" name="intent" value="send" />
          <input type="hidden" name="email" value={state.email} />
          <button type="submit" disabled={pending} className="min-h-touch hover:underline">
            Send a new code
          </button>
        </form>
        <button
          type="button"
          onClick={() => setEditedState(state)}
          className="min-h-touch hover:underline"
        >
          Use a different email
        </button>
      </div>
    </div>
  );
}
