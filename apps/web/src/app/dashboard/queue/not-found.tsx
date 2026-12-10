import Link from "next/link";

export default function QueueNotFound() {
  return (
    <section className="mx-auto w-full max-w-2xl space-y-2 px-4 py-6">
      <h1 className="text-xl font-semibold">Lane unavailable</h1>
      <p className="text-sm">Choose a lane from your dashboard to open its queue.</p>
      <Link href="/dashboard?account=all" className="text-sm underline">
        See all villages
      </Link>
    </section>
  );
}
