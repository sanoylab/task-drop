// Every project page looked identical because `projects.color` has existed
// since Phase 1 and was never rendered — and in practice it is null.
//
// This turns a project into a single hue, used for its monogram and the
// accents around it: the owner's chosen colour when they set one, otherwise a
// stable hash of the project code, so "Acme" is always the same colour without
// anyone configuring anything. Only the hue is taken; saturation and lightness
// stay fixed per theme so no project can pick something unreadable on paper.

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

function hexToHue(value: string): number | null {
  if (!HEX.test(value)) return null;
  let hex = value.replace("#", "");
  if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");

  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta === 0) return 0;

  let hue: number;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;

  return Math.round(((hue * 60) + 360) % 360);
}

// FNV-1a: tiny, stable across runs, and spreads short strings like "DEMO"
// well enough that neighbouring codes don't land on the same hue.
function hashHue(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % 360;
}

export function projectHue(project: { code: string; color?: string | null }): number {
  if (project.color) {
    const fromColor = hexToHue(project.color);
    if (fromColor !== null) return fromColor;
  }
  return hashHue(project.code || "project");
}

// Two letters at most: initials of a multi-word name, otherwise the first two
// characters. "Acme Website Redesign" -> "AW", "Northwind" -> "NO".
export function projectInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
