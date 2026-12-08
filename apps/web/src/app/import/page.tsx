import { MessageCircle, Paperclip } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { PortalSkeleton } from "@/components/ui/portal-state";
import { requireUser } from "@/lib/auth";
import { getProfile } from "@/lib/profile";
import { ImportForm } from "./import-form";

export const metadata = { title: "Import village · BuilderQueue" };

export default function ImportPage() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6 sm:px-6 sm:py-9">
      <header>
        <h1 className="text-4xl font-semibold tracking-tight">Import village</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Add a village or refresh its upgrades and builder timers.
        </p>
      </header>
      <Suspense fallback={<PortalSkeleton page label="Loading import" />}>
        <AuthedImport />
      </Suspense>
    </div>
  );
}

async function AuthedImport() {
  await requireUser();
  const profile = await getProfile();
  const bot = process.env.TELEGRAM_BOT_USERNAME;
  const botUrl =
    profile.telegram_chat_id && bot && /^[a-z0-9_]+bot$/i.test(bot) ? `https://t.me/${bot}` : null;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
      <ImportForm timezone={profile.timezone} />
      <aside
        aria-labelledby="telegram-import"
        className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5"
      >
        <div className="flex items-center gap-2">
          <MessageCircle aria-hidden className="size-5 text-primary" />
          <h2 id="telegram-import" className="text-lg font-semibold">
            Or send it to the bot
          </h2>
        </div>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
          {!profile.telegram_chat_id && <li>Connect Telegram in Settings.</li>}
          <li>Copy the export in Clash of Clans and open your BuilderQueue bot chat.</li>
          <li>Paste the export in the chat or attach a .txt or .json file up to 1 MB.</li>
        </ol>
        <p className="flex items-start gap-2 border-t border-border pt-4 text-sm text-muted-foreground">
          <Paperclip aria-hidden className="mt-0.5 size-4 shrink-0" />
          On Android, paste a long export into a text editor, save it as village.txt, then use
          Telegram’s paperclip and choose File.
        </p>
        {botUrl ? (
          <a href={botUrl} className={buttonVariants({ variant: "outline", size: "touch" })}>
            Open bot
          </a>
        ) : (
          <Link
            href="/settings#telegram"
            className={buttonVariants({ variant: "outline", size: "touch" })}
          >
            {profile.telegram_chat_id ? "Telegram settings" : "Connect Telegram"}
          </Link>
        )}
      </aside>
    </div>
  );
}
