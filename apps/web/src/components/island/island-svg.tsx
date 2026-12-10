import { islandPalette, shore, type IslandStation } from "./model";

const project = (x: number, y: number, z: number): [number, number] => [
  320 + 48 * x,
  143 + 27 * z - 41 * y,
];

export function IslandSvg({
  stations,
  selected,
  night,
  onSelect,
}: {
  stations: IslandStation[];
  selected: string | null;
  night: boolean;
  onSelect: (id: string) => void;
}) {
  const colors = islandPalette(night);
  const points = (scale: number, y: number, from = 0, to = shore.length) =>
    shore
      .slice(from, to)
      .map(([x, z]) => project(x * scale, y, z * scale).join(","))
      .join(" ");
  const backToFront = [...stations].sort((a, b) => a.z - b.z);
  return (
    <svg aria-hidden="true" className="absolute inset-0 h-full w-full" viewBox="0 0 640 342">
      <ellipse cx="323" cy="310" rx="187" ry="15" fill="#102e36" opacity=".12" />
      {shore.map(([x, z], i) => {
        const [nextX, nextZ] = shore[(i + 1) % shore.length];
        const mid = project(x * 0.76, -1.12, z * 0.76);
        const midNext = project(nextX * 0.76, -1.12, nextZ * 0.76);
        const top = project(x, 0, z);
        const topNext = project(nextX, 0, nextZ);
        const tip = project(-0.6, -3.55, 0.68);
        return (
          <g key={i}>
            <polygon
              points={`${top} ${topNext} ${midNext} ${mid}`}
              fill={colors.rock[i % colors.rock.length]}
            />
            <polygon
              points={`${mid} ${midNext} ${tip}`}
              fill={colors.rock[(i + 1) % colors.rock.length]}
            />
          </g>
        );
      })}
      <polygon points={points(1, 0)} fill={colors.edge} />
      <polygon points={points(0.96, 0.08)} fill={colors.grass} />
      {[-1.12, 1.12].map((z) => (
        <path
          key={z}
          d={`M ${project(-4.2, 0.11, z).join(" ")} L ${project(4.2, 0.11, z).join(" ")}`}
          stroke={colors.path}
          strokeWidth="6"
          strokeLinecap="round"
          opacity=".85"
        />
      ))}
      {backToFront.map((lane) => {
        const [x, y] = project(lane.x, 0.12, lane.z);
        const active = lane.id === selected;
        const tone = lane.ready ? colors.accent : "#f7f0d7";
        return (
          <g
            key={lane.id}
            transform={`translate(${x} ${y})`}
            onClick={() => onSelect(lane.id)}
            className="cursor-pointer"
          >
            <ellipse cy="2" rx="36" ry="21" fill={colors.ink} fillOpacity={active ? 0.58 : 0.44} />
            <g transform="scale(1 .58) rotate(-90)">
              <circle r="35" stroke={colors.ink} strokeWidth="4" fill="none" />
              <circle
                r="35"
                pathLength="100"
                fill="none"
                stroke={tone}
                strokeDasharray={`${lane.progress * 100} 100`}
                strokeWidth={active ? 5 : 3}
              />
              {active && <circle r="40" fill="none" stroke="#f7f0d7" strokeWidth="2" />}
            </g>
            <path d="M -15 -20 L 11 -20 L 21 -12 L 21 4 L -6 5 L -15 -4 Z" fill={colors.walls} />
            <path d="M 11 -20 L 21 -12 L 21 4 L 11 -4 Z" fill={colors.ink} opacity=".38" />
            {lane.kind === "lab" ? (
              <>
                <path
                  d="M -19 -16 L -15 -33 L -2 -46 L 11 -43 L 23 -27 L 23 -16 Z"
                  fill={colors.lab}
                />
                <path d="M -5 -30 L 6 -30 L 7 -20 L -5 -20 Z" fill={colors.accent} />
              </>
            ) : lane.kind === "pet" ? (
              <path
                d="M -20 -17 L -19 -28 L -11 -40 L 6 -40 L 23 -28 L 24 -17 Z"
                fill={colors.pet}
              />
            ) : (
              <path
                d="M -21 -17 L -6 -39 L 10 -35 L 24 -19 L 13 -19 L -6 -30 Z"
                fill={lane.kind === "bb_builder" ? colors.pet : colors.roofs}
              />
            )}
            <path d="M -4 3 L -4 -10 Q 1 -17 7 -10 L 7 3 Z" fill={colors.ink} />
            {lane.ready && <circle cx="14" cy="-7" r="3" fill={colors.accent} />}
            <rect x="-38" y="-49" width="76" height="73" fill="transparent" />
          </g>
        );
      })}
      {([-1, 1] as const).map((sign) => {
        const [x, y] = project(4.3 * sign, 0, 0);
        return (
          <path
            key={sign}
            transform={`translate(${x} ${y})`}
            d="M -13 0 L -7 -12 L -10 -11 L 0 -31 L 10 -11 L 7 -12 L 13 0 L 3 0 L 3 6 L -3 6 L -3 0 Z"
            fill={colors.tree}
          />
        );
      })}
    </svg>
  );
}
