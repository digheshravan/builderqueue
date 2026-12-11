import { Bell, Castle, Moon, Settings2, Trash2 } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { ThemeSwitch } from "@/components/theme-switch";
import { buttonVariants } from "@/components/ui/button";
import { PortalSkeleton } from "@/components/ui/portal-state";
import { VerifyVillage } from "@/components/verify-village";
import { requireUser } from "@/lib/auth";
import { requestNow } from "@/lib/now";
import { getProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import {
  BuilderCountForm,
  ConnectTelegramForm,
  DeleteAccountForm,
  DisconnectTelegramForm,
  SettingsForm,
} from "./forms";

export const metadata = { title: "Settings · BuilderQueue" };

export default function SettingsPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-9">
      <h1 className="text-4xl font-medium tracking-tight">Settings</h1>
      <Suspense fallback={<PortalSkeleton page label="Loading settings" />}>
        <Settings />
      </Suspense>
    </div>
  );
}

async function Settings() {
  await requireUser();
  const supabase = await createClient();
  const [profile, now, { data: accounts }] = await Promise.all([
    getProfile(),
    requestNow(),
    supabase
      .from("accounts")
      .select("id, tag, nickname, builder_count, coc_verified_at, lanes(kind, finish_at)")
      .order("created_at")
      .throwOnError(),
  ]);
  const zones = [...new Set(["Asia/Kolkata", "UTC", ...Intl.supportedValuesOf("timeZone")])];
  const canConnect = /^[a-z0-9_]+bot$/i.test(process.env.TELEGRAM_BOT_USERNAME ?? "");

  return (
    <>
      <section
        aria-labelledby="appearance-title"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3"
      >
        <div className="flex items-center gap-3">
          <Settings2 aria-hidden className="size-5 text-muted-foreground" />
          <div>
            <h2 id="appearance-title" className="font-medium">
              Appearance
            </h2>
            <p className="text-sm text-muted-foreground">Light or dark theme on this device</p>
          </div>
        </div>
        <ThemeSwitch />
      </section>

      <SettingsForm
        zones={zones}
        sleepIcon={<Moon aria-hidden className="size-5 text-muted-foreground" />}
        values={{
          timezone: profile.timezone,
          sleepStart: profile.sleep_start.slice(0, 5),
          sleepEnd: profile.sleep_end.slice(0, 5),
          wakeBufferMin: profile.wake_buffer_min,
          warnHours: profile.warn_hours,
          quiet: profile.quiet,
          warnKinds: profile.warn_kinds,
        }}
      />

      <section
        id="telegram"
        aria-labelledby="telegram-title"
        className="scroll-mt-4 space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5"
      >
        <h2 id="telegram-title" className="flex items-center gap-3 text-lg font-medium">
          <Bell aria-hidden className="size-5 text-muted-foreground" /> Telegram
        </h2>
        {profile.telegram_chat_id ? (
          <>
            <p className="text-sm text-primary">Connected</p>
            <p className="text-sm text-muted-foreground">
              Send <code className="rounded bg-muted px-1">/test</code> to the bot to see a sample
              completion reminder for each village.
            </p>
            <DisconnectTelegramForm />
          </>
        ) : canConnect ? (
          <>
            <p className="text-sm text-muted-foreground">
              Connect the bot to get upgrade reminders in Telegram.
            </p>
            <ConnectTelegramForm />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Telegram linking is unavailable.</p>
        )}
      </section>

      <section
        aria-labelledby="settings-villages"
        className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5"
      >
        <h2 id="settings-villages" className="flex items-center gap-3 text-lg font-medium">
          <Castle aria-hidden className="size-5 text-muted-foreground" /> Villages
        </h2>
        {accounts.length === 0 ? (
          <div>
            <p className="text-sm text-muted-foreground">No villages yet.</p>
            <Link href="/import" className={buttonVariants({ variant: "link", size: "touch" })}>
              Import a village
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {accounts.map((account) => (
              <li key={account.id} className="space-y-3 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <h3 className="font-medium [overflow-wrap:anywhere]">{account.nickname}</h3>
                  <span className="font-mono text-xs text-muted-foreground">{account.tag}</span>
                </div>
                <BuilderCountForm
                  accountId={account.id}
                  count={account.builder_count}
                  running={
                    account.lanes.filter(
                      (lane) =>
                        lane.kind === "builder" &&
                        lane.finish_at &&
                        Date.parse(lane.finish_at) / 1000 > now,
                    ).length
                  }
                />
                <VerifyVillage
                  key={account.tag}
                  tag={account.tag}
                  verified={!!account.coc_verified_at}
                />
              </li>
            ))}
          </ul>
        )}
        {accounts.length > 0 && (
          <Link href="/accounts" className={buttonVariants({ variant: "outline", size: "touch" })}>
            Manage accounts
          </Link>
        )}
      </section>

      <section
        aria-labelledby="delete-account-title"
        className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5"
      >
        <h2 id="delete-account-title" className="flex items-center gap-3 text-lg font-medium">
          <Trash2 aria-hidden className="size-5 text-muted-foreground" /> Delete account
        </h2>
        <p className="text-sm text-muted-foreground">
          Permanently deletes your login, villages, upgrade queues, reminders, loot and Telegram
          link. This can&apos;t be undone.
        </p>
        <DeleteAccountForm />
      </section>
    </>
  );
}
