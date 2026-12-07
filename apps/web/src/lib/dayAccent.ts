export const DAY_LINE_VARS = [
  "var(--d1)",
  "var(--d2)",
  "var(--d3)",
  "var(--d4)",
  "var(--d5)",
  "var(--d6)",
] as const;

export type DayAccent = {
  solid: string;
  deep: string;
  soft: string;
  border: string;
  text: string;
  glow: string;
};

const dayAccentPalette: DayAccent[] = [
  {
    solid: "#e0531f",
    deep: "#b83e12",
    soft: "rgba(224, 83, 31, 0.14)",
    border: "rgba(224, 83, 31, 0.4)",
    text: "#a63810",
    glow: "rgba(224, 83, 31, 0.16)",
  },
  {
    solid: "#2f5fd0",
    deep: "#2450b8",
    soft: "rgba(47, 95, 208, 0.14)",
    border: "rgba(47, 95, 208, 0.4)",
    text: "#2450b8",
    glow: "rgba(47, 95, 208, 0.16)",
  },
  {
    solid: "#2e8b57",
    deep: "#1f6b41",
    soft: "rgba(46, 139, 87, 0.14)",
    border: "rgba(46, 139, 87, 0.4)",
    text: "#1f6b41",
    glow: "rgba(46, 139, 87, 0.16)",
  },
  {
    solid: "#9c3fb5",
    deep: "#7b2c92",
    soft: "rgba(156, 63, 181, 0.14)",
    border: "rgba(156, 63, 181, 0.4)",
    text: "#7b2c92",
    glow: "rgba(156, 63, 181, 0.16)",
  },
  {
    solid: "#e8a317",
    deep: "#8a5d00",
    soft: "rgba(232, 163, 23, 0.18)",
    border: "rgba(232, 163, 23, 0.45)",
    text: "#8a5d00",
    glow: "rgba(232, 163, 23, 0.18)",
  },
  {
    solid: "#0e8c8c",
    deep: "#0a6b6b",
    soft: "rgba(14, 140, 140, 0.14)",
    border: "rgba(14, 140, 140, 0.4)",
    text: "#0a6b6b",
    glow: "rgba(14, 140, 140, 0.16)",
  },
];

export function getDayAccent(dayNumber = 1) {
  const normalizedIndex = Math.max(0, Number(dayNumber || 1) - 1) % dayAccentPalette.length;
  return dayAccentPalette[normalizedIndex] ?? dayAccentPalette[0];
}
