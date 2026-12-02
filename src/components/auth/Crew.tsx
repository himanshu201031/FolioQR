import {
  EYE_WHITE,
  HEART_COLOR,
  HEART_PATH,
  INK,
  STARS,
  STAR_ACCENT,
  SWEAT_COLOR,
  SWEAT_PATH,
  TONGUE,
  blushPath,
  browPath,
  happyPath,
  starPath,
  type Member,
} from '../../lib/oglet/cast';

const line = {
  fill: 'none',
  stroke: INK,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

export function Character({ member: m }: { member: Member }) {
  return (
    <g data-member={m.id}>
      <path d={m.body} fill={m.color} />
      <g data-part="face">
        {m.eyes.map(([x, y, r], k) => {
          const clip = `oglet-eye-${m.id}-${k}`;
          return (
            <g key={k} data-part="eye" transform={`translate(${x} ${y})`}>
              <clipPath id={clip}>
                <circle data-part="clip" r={r} />
              </clipPath>
              <circle data-part="white" r={r} fill={EYE_WHITE} />
              <g clipPath={`url(#${clip})`}>
                <circle data-part="pupil" r={r * 0.52} fill={INK} />
                <rect
                  data-part="lid"
                  x={-r - 2}
                  y={-r - 2}
                  width={2 * r + 4}
                  height={0}
                  fill={m.color}
                />
              </g>
              <path
                data-part="happy"
                d={happyPath(r)}
                {...line}
                strokeWidth={2.6}
                opacity={0}
              />
              <path
                data-part="brow"
                d={browPath(r)}
                {...line}
                strokeWidth={2.2}
                opacity={0}
              />
            </g>
          );
        })}
        <path data-part="mouth" {...line} strokeWidth={2.2} />
        <path
          data-part="sweat"
          d={SWEAT_PATH}
          fill={SWEAT_COLOR}
          stroke={SWEAT_COLOR}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.6}
          opacity={0}
        />
        <path data-part="blush" d={blushPath(m)} {...line} strokeWidth={1.5} opacity={0} />
        <path
          data-part="heart"
          d={HEART_PATH}
          fill={HEART_COLOR}
          stroke={HEART_COLOR}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          opacity={0}
        />
        <ellipse
          data-part="tongue"
          rx={m.mouth[2] * 0.45}
          ry={m.mouth[2] * 0.22}
          fill={TONGUE}
          opacity={0}
        />
      </g>
    </g>
  );
}

export function Stars() {
  return (
    <>
      {STARS.map(([, , r], i) => (
        <g key={i} data-part="star">
          <path
            d={starPath(r)}
            stroke={STAR_ACCENT}
            strokeWidth={1.6}
            strokeLinecap="round"
            opacity={0.7}
          />
        </g>
      ))}
    </>
  );
}
