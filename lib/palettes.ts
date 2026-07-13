// Daily-rotating palettes (30). Each has four solid color roles; UI elements
// pick whichever role fits (primary buttons/streaks = accent; secondary chart
// lines / highlights = contrast). Colors are mid-tone and stay legible on BOTH
// the light near-white and dark near-black backgrounds. The rotation engine
// below cycles through all 30 exactly once per 30-day block.
export interface Palette {
  name: string;
  accent: string;
  accentComplement: string;
  contrast: string;
  contrastComplement: string;
}

export const PALETTES: Palette[] = [
  { name: "Crimson", accent: "#AE3D54", accentComplement: "#BB8658", contrast: "#3DAE97", contrastComplement: "#588DBB" },
  { name: "Ruby", accent: "#AE3D4B", accentComplement: "#BB8E58", contrast: "#3DAEA0", contrastComplement: "#5885BB" },
  { name: "Scarlet", accent: "#AE3D42", accentComplement: "#BB9658", contrast: "#3DAEA9", contrastComplement: "#587DBB" },
  { name: "Vermilion", accent: "#AE413D", accentComplement: "#BB9E58", contrast: "#3DAAAE", contrastComplement: "#5876BB" },
  { name: "Brick", accent: "#AE4A3D", accentComplement: "#BBA558", contrast: "#3DA1AE", contrastComplement: "#586EBB" },
  { name: "Terracotta", accent: "#AE533D", accentComplement: "#B9AB55", contrast: "#3D98AE", contrastComplement: "#5866BB" },
  { name: "Rust", accent: "#AE5C3D", accentComplement: "#B1AB48", contrast: "#3D8FAE", contrastComplement: "#585EBB" },
  { name: "Copper", accent: "#AE653D", accentComplement: "#ACAE47", contrast: "#3D86AE", contrastComplement: "#5A58BB" },
  { name: "Sienna", accent: "#AE6D3D", accentComplement: "#A7B148", contrast: "#3D7DAE", contrastComplement: "#6258BB" },
  { name: "Clay", accent: "#AE763D", accentComplement: "#9FB148", contrast: "#3D74AE", contrastComplement: "#6A58BB" },
  { name: "Garnet", accent: "#AE7F3D", accentComplement: "#9AB54A", contrast: "#3D6BAE", contrastComplement: "#7258BB" },
  { name: "Cayenne", accent: "#AE883D", accentComplement: "#91B54A", contrast: "#3D63AE", contrastComplement: "#7958BB" },
  { name: "Amber", accent: "#AE973D", accentComplement: "#88B851", contrast: "#3D54AE", contrastComplement: "#8658BB" },
  { name: "Marigold", accent: "#AEA63D", accentComplement: "#7DB955", contrast: "#3D45AE", contrastComplement: "#9458BB" },
  { name: "Gold", accent: "#A6AE3D", accentComplement: "#73BB58", contrast: "#453DAE", contrastComplement: "#A158BB" },
  { name: "Honey", accent: "#97AE3D", accentComplement: "#66BB58", contrast: "#543DAE", contrastComplement: "#AE58BB" },
  { name: "Citrine", accent: "#84AE3D", accentComplement: "#58BB5C", contrast: "#663DAE", contrastComplement: "#BB58B8" },
  { name: "Chartreuse", accent: "#72AE3D", accentComplement: "#58BB6C", contrast: "#793DAE", contrastComplement: "#BB58A7" },
  { name: "Lime", accent: "#5FAE3D", accentComplement: "#58BB7D", contrast: "#8C3DAE", contrastComplement: "#BB5897" },
  { name: "Moss", accent: "#4CAE3D", accentComplement: "#58BB8D", contrast: "#9F3DAE", contrastComplement: "#BB5886" },
  { name: "Fern", accent: "#3DAE41", accentComplement: "#58BB9D", contrast: "#AE3DAA", contrastComplement: "#BB5876" },
  { name: "Jade", accent: "#3DAE54", accentComplement: "#55B9AC", contrast: "#AE3D97", contrastComplement: "#BB5866" },
  { name: "Emerald", accent: "#3DAE66", accentComplement: "#58B8BB", contrast: "#AE3D84", contrastComplement: "#BB5C58" },
  { name: "Mint", accent: "#3DAE79", accentComplement: "#58A7BB", contrast: "#AE3D72", contrastComplement: "#BB6C58" },
  { name: "Seafoam", accent: "#3DAE8C", accentComplement: "#5897BB", contrast: "#AE3D5F", contrastComplement: "#BB7D58" },
  { name: "Teal", accent: "#3DAE9F", accentComplement: "#5886BB", contrast: "#AE3D4C", contrastComplement: "#BB8D58" },
  { name: "Turquoise", accent: "#3DAAAE", accentComplement: "#5876BB", contrast: "#AE413D", contrastComplement: "#BB9D58" },
  { name: "Aqua", accent: "#3D97AE", accentComplement: "#5866BB", contrast: "#AE543D", contrastComplement: "#B9AC55" },
  { name: "Cyan", accent: "#3D84AE", accentComplement: "#5C58BB", contrast: "#AE663D", contrastComplement: "#AAAE47" },
  { name: "Sky", accent: "#3D72AE", accentComplement: "#6C58BB", contrast: "#AE793D", contrastComplement: "#9CB148" },
];

// --- deterministic seeded-shuffle rotation ---------------------------------
// Each N-day block is a seeded permutation of all N palettes, so every palette
// appears exactly once per cycle before any repeat. Adjacent-day repeats across
// block boundaries are avoided by swapping the first element when it would equal
// the previous block's last element.

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function seededPerm(seed: number, n: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  const rand = lcg(seed);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function permForCycle(cycle: number, n: number): number[] {
  const perm = seededPerm(cycle + 1, n);
  if (cycle > 0 && n > 2) {
    // previous block's permutation is seededPerm(cycle); its last index is
    // unaffected by that block's own boundary swap (which only touches 0/1).
    const prevLast = seededPerm(cycle, n)[n - 1];
    if (perm[0] === prevLast) [perm[0], perm[1]] = [perm[1], perm[0]];
  }
  return perm;
}

// dateStr is a NY calendar date (YYYY-MM-DD) — stable all day, rotates at NY
// midnight. Purely computed from the date; no storage.
export function paletteForDate(dateStr: string): Palette {
  const [y, m, d] = dateStr.split("-").map(Number);
  const epochDay = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  const n = PALETTES.length;
  const cycle = Math.floor(epochDay / n);
  const pos = ((epochDay % n) + n) % n;
  return PALETTES[permForCycle(cycle, n)[pos]];
}
