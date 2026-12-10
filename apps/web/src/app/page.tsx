import { ArrowDown, ArrowRight, BellRing, Hammer, Wallet } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { islandFixture } from "@/components/island/fixture";
import { IslandPreview } from "@/components/island/island-preview";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";

const features = [
  {
    Icon: Hammer,
    title: "Keep builders busy",
    description: "See when each lane frees up and queue its next upgrade.",
  },
  {
    Icon: Wallet,
    title: "Know what to farm",
    description: "See projected loot and shortfalls before an upgrade starts.",
  },
  {
    Icon: BellRing,
    title: "Reminders around your sleep",
    description: "Get a Telegram heads-up when it fits your schedule.",
  },
];

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-8 sm:gap-12 sm:px-6 sm:py-12">
      <section
        aria-labelledby="home-title"
        className="grid gap-8 overflow-hidden rounded-3xl border border-border bg-hero px-5 py-9 text-hero-text sm:px-11 sm:py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-center"
      >
        <div>
          <h1
            id="home-title"
            className="max-w-[13ch] text-5xl font-semibold leading-[.98] tracking-tight sm:text-7xl"
          >
            Know what to build next.
          </h1>
          <p className="mt-4 max-w-lg text-base text-hero-muted sm:text-lg">
            Plan your Clash of Clans upgrades, get the loot ready, and let BuilderQueue tell you
            when it’s time.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Suspense fallback={<Connect signedIn={false} />}>
              <ConnectLink />
            </Suspense>
            <a href="#demo" className={buttonVariants({ variant: "outline", size: "touch" })}>
              Try the demo <ArrowDown aria-hidden />
            </a>
          </div>
        </div>
        <ul aria-label="BuilderQueue features" className="grid gap-3">
          {features.map(({ Icon, title, description }) => (
            <li key={title} className="flex gap-3 rounded-2xl border border-border bg-card p-4">
              <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <div>
                <h2 className="font-semibold">{title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{description}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section id="demo" aria-labelledby="demo-title" className="scroll-mt-4 space-y-4">
        <div>
          <h2 id="demo-title" className="text-3xl font-semibold tracking-tight">
            Explore a sample village
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Select a lane to see its upgrade and countdown.
          </p>
        </div>
        <IslandPreview mode="demo" startInStatic {...islandFixture()} />
      </section>
    </div>
  );
}

async function ConnectLink() {
  return <Connect signedIn={Boolean(await getCurrentUser())} />;
}

function Connect({ signedIn }: { signedIn: boolean }) {
  return (
    <Link href={signedIn ? "/dashboard" : "/login"} className={buttonVariants({ size: "touch" })}>
      {signedIn ? "Open dashboard" : "Connect your village"} <ArrowRight aria-hidden />
    </Link>
  );
}
