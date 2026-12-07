"use client";

export function RetryPanel({ title, retry }: { title: string; retry: () => void }) {
  return (
    <section role="alert" className="mx-auto my-4 w-full max-w-2xl space-y-3 px-4">
      <h2 className="font-semibold">{title}</h2>
      <button
        onClick={retry}
        className="rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700"
      >
        Try again
      </button>
    </section>
  );
}
