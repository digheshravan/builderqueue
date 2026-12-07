import "server-only";
import { io } from "next/cache";

/** Request-time clock in UTC epoch seconds. Call behind <Suspense>; pass the value into core. */
export async function requestNow(): Promise<number> {
  await io();
  return Math.floor(Date.now() / 1000);
}
