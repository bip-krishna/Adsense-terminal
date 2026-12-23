import React from "react";

function sample(seed) {
  return Array.from(
    { length: 30 },
    (_, i) =>
      23 + i * 0.96 + Math.sin(i * 1.32) * 6 + ((i + seed) ** 3 % 17) * 0.76,
  );
}

export function Trend({
  seed = 7,
  color = "#ff843e",
  id = "trend",
  values = sample(seed),
  max = 76,
  previous,
  spark = false,
}) {
  const points = (a) =>
    a.map((n, i) => [
      a.length === 1 ? 500 : (1000 * i) / (a.length - 1),
      200 - (n / max) * 196,
    ]);
  const line = (a) =>
    "M" +
    points(a)
      .map((p) => p.join(","))
      .join(" L");
  return (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 1000 200"
      preserveAspectRatio="none"
      style={{ display: "block", overflow: "visible" }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id} x1="0%" x2="0%" y1="0%" y2="100%">
          <stop stopColor={color} stopOpacity=".35" />
          <stop offset="1" stopColor={color} stopOpacity=".015" />
        </linearGradient>
      </defs>
      {previous && (
        <path
          d={line(previous)}
          fill="none"
          stroke="#77808f"
          vectorEffect="non-scaling-stroke"
          strokeWidth="1.4"
          strokeDasharray="4 5"
        />
      )}
      <path
        d={line(values) + " L1000 200 L0 200 Z"}
        fill={"url(#" + id + ")"}
      />
      <path
        d={line(values)}
        vectorEffect="non-scaling-stroke"
        strokeWidth={spark ? 1.45 : 2.35}
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
        stroke={color}
      />
    </svg>
  );
}
export function Ring({ positive = 62, neutral = 22, negative = 16 }) {
  const counts = [positive, neutral, negative],
    total = counts.reduce((a, b) => a + b);
  let offset = 0;
  return (
    <svg viewBox="0 0 120 120" width="100%" height="100%" aria-hidden="true">
      {counts.map((v, i) => {
        const size = total ? (v * 100) / total : 0,
          start = offset;
        offset += size;
        if (!v) return null;
        const xy = (percent) => [
          60 + 51 * Math.sin((percent * Math.PI) / 50),
          60 - 51 * Math.cos((percent * Math.PI) / 50),
        ];
        const arc = Math.max(
          0.15,
          size - (size === 100 ? 0.001 : Math.min(0.8, size * 0.15)),
        );
        return (
          <path
            key={i}
            d={`M${xy(start)} A51 51 0 ${arc > 50 ? 1 : 0} 1 ${xy(start + arc)}`}
            fill="none"
            stroke={["#44d5a2", "#838da5", "#ff6573"][i]}
            strokeWidth="12"
          />
        );
      })}
    </svg>
  );
}
