"use client";

import { isInWindow, type DailyWindow } from "@builderqueue/core/sleep";
import {
  ArrowUpRight,
  Box,
  FlaskConical,
  Hammer,
  Image as ImageIcon,
  Moon,
  PawPrint,
  Pickaxe,
  RotateCcw,
  Sun,
} from "lucide-react";
import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useOnline } from "@/lib/use-online";
import { Button } from "@/components/ui/button";
import { IslandSvg } from "./island-svg";
import { demoTime, islandStations, type IslandLane } from "./model";
import { IslandSelection } from "./selection";
import styles from "./island.module.css";

const IslandScene = lazy(() => import("./island-scene"));
const icons = { builder: Hammer, lab: FlaskConical, pet: PawPrint, bb_builder: Pickaxe };

class SceneBoundary extends Component<
  { children: ReactNode; onFailure: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFailure();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function useSceneEnvironment() {
  const frame = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [visible, setVisible] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [supported, setSupported] = useState<boolean>();
  const active = inView && visible;

  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setReduced(media.matches);
    const updateVisibility = () => setVisible(!document.hidden);
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    if (frame.current) observer.observe(frame.current);
    updateMotion();
    updateVisibility();
    media.addEventListener("change", updateMotion);
    document.addEventListener("visibilitychange", updateVisibility);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", updateMotion);
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, []);

  useEffect(() => {
    if (!active || reduced || supported !== undefined) return;
    let idle: number | undefined;
    let second: number | undefined;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        idle = window.setTimeout(() => {
          if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) return;
          const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
          if ((memory !== undefined && memory <= 2) || navigator.hardwareConcurrency <= 2) {
            setSupported(false);
            return;
          }
          const probe = document.createElement("canvas");
          let context: WebGL2RenderingContext | null = null;
          try {
            context = probe.getContext("webgl2", { failIfMajorPerformanceCaveat: true });
            setSupported(context !== null);
          } catch {
            setSupported(false);
          } finally {
            context?.getExtension("WEBGL_lose_context")?.loseContext();
          }
        }, 0);
      });
    });
    return () => {
      cancelAnimationFrame(first);
      if (second !== undefined) cancelAnimationFrame(second);
      if (idle !== undefined) clearTimeout(idle);
    };
  }, [active, reduced, supported]);

  return { frame, active, supported, reduced };
}

function useIslandClock(sleepWindow?: DailyWindow, initialNow?: number) {
  const started = useRef<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [now, setNow] = useState(initialNow ?? 0);
  const [night, setNight] = useState(() =>
    initialNow !== undefined && sleepWindow
      ? isInWindow(initialNow, sleepWindow) ||
        isInWindow(initialNow, { ...sleepWindow, start: "19:00", end: "06:00" })
      : false,
  );
  useEffect(() => {
    const timeZone = sleepWindow?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    const sleep = sleepWindow ?? { start: "00:30", end: "07:30", timeZone };
    const darkHours = { start: "19:00", end: "06:00", timeZone };
    let interval: number;
    function tick() {
      const now = performance.now();
      started.current ??= now;
      setElapsed(Math.floor((now - started.current) / 1000));
      const epoch = Date.now() / 1000;
      if (initialNow !== undefined) setNow(Math.floor(epoch));
      setNight(isInWindow(epoch, sleep) || isInWindow(epoch, darkHours));
    }
    function sync() {
      clearInterval(interval);
      if (document.hidden) return;
      tick();
      interval = window.setInterval(tick, 1000);
    }
    const first = window.setTimeout(sync, 0);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearTimeout(first);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [initialNow, sleepWindow]);
  return {
    now,
    elapsed,
    night,
    restart() {
      started.current = performance.now();
      setElapsed(0);
    },
  };
}

type Props = {
  lanes: IslandLane[];
  sleepWindow?: DailyWindow;
  children?: ReactNode;
  startInStatic?: boolean;
} & (
  | { mode: "demo"; exportedAt: number; initialNow?: never }
  | { mode: "live"; exportedAt: number | null; initialNow: number }
);

export function IslandPreview(props: Props) {
  const { lanes, exportedAt, sleepWindow, children } = props;
  const [selectedId, select] = useState<string | null>(null);
  const [staticView, setStaticView] = useState(props.startInStatic ?? false);
  const [failed, setFailed] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [requested, setRequested] = useState(false);
  const { elapsed, now, night, restart } = useIslandClock(sleepWindow, props.initialNow);
  const { frame, active, supported, reduced } = useSceneEnvironment();
  const canRender = supported && !reduced && !failed;
  const online = useOnline();
  const at = props.mode === "demo" ? demoTime(props.exportedAt, elapsed) : now;
  const stations = useMemo(() => islandStations(lanes, exportedAt, at), [lanes, exportedAt, at]);
  const inspected = stations.find((lane) => lane.id === selectedId) ?? stations[0];
  const selected = inspected?.id ?? null;
  const selection = useMemo(() => ({ selected, select }), [selected]);

  useEffect(() => {
    if (!canRender || !active || !online || staticView) return;
    const frame = requestAnimationFrame(() => setRequested(true));
    return () => cancelAnimationFrame(frame);
  }, [active, canRender, online, staticView]);

  const showScene = canRender && requested && !staticView;

  return (
    <IslandSelection.Provider value={selection}>
      {children}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <section
          aria-label="Island preview"
          className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card"
        >
          <div
            ref={frame}
            className={`${styles.sky} relative isolate aspect-[4/3] min-h-54 overflow-hidden sm:aspect-[16/10]`}
            data-night={night}
            data-island-view={showScene && drawn ? "3d" : "static"}
            aria-hidden="true"
          >
            <div className={styles.horizon} />
            <div className={styles.orb} />
            {(!showScene || !drawn) && (
              <IslandSvg stations={stations} selected={selected} night={night} onSelect={select} />
            )}
            {showScene && (
              <SceneBoundary onFailure={() => setFailed(true)}>
                <Suspense>
                  <IslandScene
                    stations={stations}
                    selected={selected}
                    onSelect={select}
                    onReady={() => setDrawn(true)}
                    onFailure={() => setFailed(true)}
                    night={night}
                    active={active}
                  />
                </Suspense>
              </SceneBoundary>
            )}
          </div>
          <div className="flex min-h-15 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border px-3 py-2 sm:px-4">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              {night ? (
                <Moon aria-hidden className="size-4" />
              ) : (
                <Sun aria-hidden className="size-4" />
              )}
              {night ? "Local night" : "Local daylight"}
            </p>
            {canRender ? (
              <Button
                size="touch"
                variant="ghost"
                onClick={() => {
                  setDrawn(false);
                  setStaticView(!staticView);
                }}
              >
                {staticView ? <Box aria-hidden /> : <ImageIcon aria-hidden />}
                {staticView ? "Use 3D view" : "Use static view"}
              </Button>
            ) : (
              <span className="text-sm text-muted-foreground">
                {supported === undefined && !reduced && !failed ? "Static preview" : "Static view"}
              </span>
            )}
          </div>
        </section>

        <section
          aria-labelledby="island-lanes"
          className="min-w-0 rounded-2xl border border-border bg-card"
        >
          <div className="border-b border-border p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h2 id="island-lanes" className="text-lg font-semibold">
                Lanes
              </h2>
              {props.mode === "demo" ? (
                <Button variant="ghost" size="touch" onClick={restart}>
                  <RotateCcw aria-hidden /> Restart demo
                </Button>
              ) : (
                selected && (
                  <a
                    href={`#lane-${selected}`}
                    className="inline-flex min-h-touch items-center text-sm text-primary underline-offset-4 hover:underline"
                  >
                    View timeline
                  </a>
                )
              )}
            </div>
            {props.mode === "demo" && (
              <p className="text-xs text-muted-foreground">1 game hour per second</p>
            )}
            {inspected && (
              <p className="mt-2 flex items-start gap-2 text-sm">
                <ArrowUpRight
                  aria-hidden
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                />
                <span>
                  <span className="font-semibold">{inspected.label}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    ·{" "}
                    {inspected.ready
                      ? "Available for an upgrade"
                      : (inspected.job ?? "Upgrade in progress")}
                  </span>
                </span>
              </p>
            )}
          </div>
          <ul
            aria-label="Select an island lane"
            className="grid divide-y divide-border p-1.5 sm:max-lg:grid-cols-2 sm:max-lg:divide-y-0 lg:max-h-[28rem] lg:overflow-y-auto"
          >
            {stations.map((lane) => {
              const Icon = icons[lane.kind];
              return (
                <li key={lane.id}>
                  <button
                    type="button"
                    aria-pressed={lane.id === selected}
                    className="flex min-h-touch w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-sm hover:bg-muted aria-pressed:bg-muted"
                    onClick={() => select(lane.id)}
                  >
                    <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="flex-1 font-medium">{lane.label}</span>
                    <span
                      className={`tabular-nums ${lane.ready ? "font-semibold text-primary" : "text-muted-foreground"}`}
                    >
                      {lane.remaining}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </IslandSelection.Provider>
  );
}
