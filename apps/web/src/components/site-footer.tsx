import { equipmentSource, staticData } from "@builderqueue/core";

export function SiteFooter() {
  return (
    <footer className="mt-auto px-4 py-6 text-center text-xs text-muted-foreground">
      <p>
        BuilderQueue is an unofficial fan project. It is not affiliated with or endorsed by
        Supercell. See{" "}
        <a
          href="https://supercell.com/en/fan-content-policy/"
          className="underline underline-offset-2"
        >
          Supercell’s Fan Content Policy
        </a>
        .
      </p>
      <p>
        Equipment costs adapted from{" "}
        <a href={equipmentSource.url} className="underline underline-offset-2">
          Goblins Farm
        </a>{" "}
        (game build {equipmentSource.gameBuild},{" "}
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          className="underline underline-offset-2"
        >
          CC BY 4.0
        </a>
        ).
      </p>
      Game data {staticData.version.slice(0, 7)} from {staticData.source.name}, synced{" "}
      {staticData.fetchedAt.slice(0, 10)}. Costs and times may differ after balance changes.
      <p>
        Game artwork from the Supercell Fan Kit and{" "}
        <a
          href="https://github.com/ClashKingInc/ClashKingAssets"
          className="underline underline-offset-2"
        >
          ClashKing Assets
        </a>
        .
      </p>
    </footer>
  );
}
