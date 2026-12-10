/** Resolves a branch, tag or HEAD of a GitHub repo to a full commit SHA, so synced files
 * always record the exact revision they came from. A full SHA is returned unchanged. */
export async function resolveCommit(repo: string, ref: string): Promise<string> {
  if (/^[0-9a-f]{40}$/.test(ref)) return ref;
  const headers: Record<string, string> = {
    Accept: "application/vnd.github.sha",
    "User-Agent": "builderqueue-data-sync",
  };
  // Optional: raises the API rate limit in CI. Never logged.
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(
    `https://api.github.com/repos/${repo}/commits/${encodeURIComponent(ref)}`,
    { headers },
  );
  if (!res.ok) throw new Error(`Couldn't resolve ${repo}@${ref}: ${res.status}`);
  const sha = (await res.text()).trim();
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`Unexpected commit for ${repo}@${ref}`);
  return sha;
}
