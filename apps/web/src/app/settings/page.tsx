import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { requestNow } from "@/lib/now";
import { getProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { connectTelegram } from "./actions";
import { BuilderCountForm, DisconnectTelegramForm, SettingsForm } from "./forms";

export default function SettingsPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-6">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading settings…</p>}>
        <Settings />
      </Suspense>
    </main>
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
      .select("id, nickname, builder_count, lanes(kind, finish_at)")
      .order("created_at"),
  ]);
  // Node lists the old alias "Asia/Calcutta", so add the current name of the default.
  const zones = [...new Set(["Asia/Kolkata", "UTC", ...Intl.supportedValuesOf("timeZone")])];

  return (
    <>
      <section>
        {profile.telegram_chat_id ? (
          <div>
            <p>Telegram connected</p>
            <DisconnectTelegramForm />
          </div>
        ) : process.env.TELEGRAM_BOT_USERNAME ? (
          <form action={connectTelegram}>
            <button className="underline">Connect Telegram</button>
          </form>
        ) : (
          <p>Telegram linking is unavailable.</p>
        )}
      </section>
      <SettingsForm
        zones={zones}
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
      {accounts && accounts.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-semibold">Builder count</h2>
          {accounts.map((a) => (
            <BuilderCountForm
              key={a.id}
              accountId={a.id}
              nickname={a.nickname}
              count={a.builder_count}
              running={
                a.lanes.filter(
                  (l) =>
                    l.kind === "builder" && l.finish_at && Date.parse(l.finish_at) / 1000 > now,
                ).length
              }
            />
          ))}
        </section>
      )}
    </>
  );
}
