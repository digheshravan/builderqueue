import type { CocProfileResult } from "@builderqueue/core/coc-profile";

/**
 * The in-game name to adopt as a village's nickname, or null. Exports carry no player name, so an
 * import names the village by its tag; the first profile that comes back with a name replaces
 * that placeholder. A nickname the player chose (anything but the bare tag) is never replaced.
 */
export function adoptedNickname(
  nickname: string,
  tag: string,
  result: CocProfileResult | null | undefined,
) {
  const profile = result?.profile;
  if (nickname !== tag || !profile || profile.tag !== tag) return null;
  const name = profile.name.trim();
  return name.length >= 1 && name.length <= 40 && name !== tag ? name : null;
}
