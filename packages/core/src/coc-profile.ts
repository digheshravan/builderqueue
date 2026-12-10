import { z } from "zod";

export const cocTag = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^#[0-9A-Z]{3,15}$/);
export const cocVerificationToken = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9]+$/);

const imageUrl = z.url().refine((value) => {
  const url = new URL(value);
  return url.protocol === "https:" && url.hostname === "api-assets.clashofclans.com";
});
const iconUrls = z.object({
  small: imageUrl.optional(),
  medium: imageUrl.optional(),
  tiny: imageUrl.optional(),
});
const badgeUrls = z.object({
  small: imageUrl.optional(),
  medium: imageUrl.optional(),
  large: imageUrl.optional(),
});

const league = z.object({ name: z.string().max(120), iconUrls: iconUrls.optional() });
const clan = z.object({ tag: cocTag, name: z.string().max(120), badgeUrls: badgeUrls.optional() });
const hero = z.object({
  name: z.string().max(120),
  level: z.number().int().nonnegative(),
  village: z.string().max(40).optional(),
});

export const cocPlayerProfile = z.object({
  tag: cocTag,
  name: z.string().max(120),
  townHallLevel: z.number().int().positive(),
  expLevel: z.number().int().nonnegative(),
  trophies: z.number().int().nonnegative(),
  league: league.optional(),
  clan: clan.optional(),
  heroes: z.array(hero).max(100),
});

export const cocUpstreamPlayer = cocPlayerProfile
  .extend({
    leagueTier: league.optional(),
  })
  .transform(({ leagueTier, league, ...profile }) => ({
    ...profile,
    league: leagueTier?.iconUrls ? leagueTier : (league ?? leagueTier),
  }));

export const cocProfileResult = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("available"),
    profile: cocPlayerProfile,
    fetchedAt: z.string(),
    verified: z.boolean(),
  }),
  z.object({
    status: z.literal("unavailable"),
    profile: cocPlayerProfile.nullable(),
    fetchedAt: z.string().nullable(),
    verified: z.boolean(),
  }),
]);

export type CocProfile = z.infer<typeof cocPlayerProfile>;
export type CocProfileResult = z.infer<typeof cocProfileResult>;
