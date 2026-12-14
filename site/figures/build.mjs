// Builds the six isometric figures for the "How it works" section of site/index.html
// with the Anatomy kit, and writes them into the page between <!-- fig:step-N --> markers
// (and the scoped figure CSS between /* fig:css */ markers). Idempotent: rerun after any change.
//
//   node site/figures/build.mjs            # rewrite the figures and CSS in site/index.html
//   node site/figures/build.mjs --preview <file.html>   # also write a standalone preview page
//   bash site/build.sh                      # then copy the page to site/dist
//
// Numbers drawn are the product's own sample: batch SAMPLE-LOT-B, a hold sample with two
// excursions (2 h 20 min peaking at 13 °C and 42 min peaking at 10 °C, 182 min in all), a
// 12 h budget with 58 min left, rule R4, verdict HOLD.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SKILL = "/Users/adityasingh/.agents/skills/anatomy/kit";
const k = await import(`${SKILL}/iso-kit.mjs`);
const G = await import(`${SKILL}/lathe.mjs`);
const T = await import(`${SKILL}/tube.mjs`);

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = join(HERE, "..", "index.html");

// The figure sits inside a plate that is 70% × 76% of a 16:10 stage, so its viewBox is 11.2 : 7.6.
const W = 560;
const H = 380;

// ---------- shared world ----------
const PLATE = { x: -92, y: -58, w: 184, d: 116, r: 8 };
const PLATE_H = 7;
const FOOT_H = 4;
const LABEL = { x: 46, y: 34, w: 34, d: 14, r: 1.6 };

const unitP = (scale) => ({ origin: [0, 0], scale, azimuth: 45, elevation: 30 });
function placed(points, scale) {
  const flat = points.map((p) => k.iso(p, unitP(scale)));
  const xs = flat.map((p) => p[0]);
  const ys = flat.map((p) => p[1]);
  return { origin: [W / 2 - (Math.min(...xs) + Math.max(...xs)) / 2, H / 2 - (Math.min(...ys) + Math.max(...ys)) / 2], scale, azimuth: 45, elevation: 30 };
}

// ---------- drawing helpers, bound to one projection ----------
function kitFor(P) {
  const at = (p) => k.iso(p, P);
  const S = (paths, o = {}) => k.solidSvg(paths, { tone: "mid", ...o });
  const L = (d, o = {}) => k.lineSvg(d, o);
  const D = (pts, o = {}) => k.dotsSvg(pts, { size: 0.45, ...o });
  const slab = (plan, z, h, o = {}) => S(k.slabOf(plan, z, h, P, o.steps ?? 4, o.bevel ?? 0.5), o);
  const cyl = (cx, cy, r, z, h, o = {}) => S(k.cylinder(cx, cy, r, z, h, P, o.steps ?? Math.max(20, Math.round(r * 6)), o.bevel ?? 0), o);
  const along = (o, a) => G.frameAlong(o, a);
  const disc = (F, s0, s1, r, o = {}) => S(G.disc(s0, s1, r, F, P), o);
  const turned = (F, profile, o = {}) => S(G.solidOf(profile, F, P, o.lathe ?? {}), o);
  const prism = (F, poly, s0, s1, o = {}) => S(G.prismOf(F, poly, s0, s1, P), o);
  // groups whose local (u, v) is a vertical face: "y" = the +y face at y (u along +x), "x" = the +x face at x (u along -y); v points down
  const faceY = (x0, y, z0, inner) => `<g transform="${k.sideMatrix([x0, y], z0, P, "left")}">${inner}</g>`;
  const faceX = (x, y0, z0, inner) => `<g transform="${k.sideMatrix([x, y0], z0, P, "right")}">${inner}</g>`;
  const top = (x0, y0, z, inner, along = "x") => `<g transform="${k.topMatrix([x0, y0], z, P, along)}">${inner}</g>`;
  const rect = (u, v, w, h, r = 0) =>
    r > 0
      ? `M${u + r} ${v}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`
      : `M${u} ${v}h${w}v${h}h${-w}Z`;
  // a cable or lead: filleted route, chunks sorted far to near; `keep` picks which chunks to draw at this slot
  const tube = (points, r, o = {}) => {
    const route = G.fillet(points, o.bend ?? r * 3, 7, { P, tube: r });
    const pieces = T.tubePieces(route, r, P, { maxLength: o.maxLength ?? 400 });
    const V = G.viewOf(P);
    return pieces
      .filter((piece) => (o.keep ? o.keep(piece.mid) : true))
      .sort((a, b) => G.dot3(a.mid, V) - G.dot3(b.mid, V))
      .map((piece) => T.tubeSvg(piece, { tone: o.tone ?? "mid" }))
      .join("");
  };
  const screwRing = (pts, z, r = 1.8) => L(pts.map(([x, y]) => k.ring(x, y, r, z, P, 14)).join(""), { tone: "lo" }) + D(pts.map(([x, y]) => at([x, y, z])), { size: 0.45, tone: "mid" });
  return { P, at, S, L, D, slab, cyl, along, disc, turned, prism, faceY, faceX, top, rect, tube, screwRing };
}

// The bench plate every figure stands on: halo, four feet, bevelled slab, groove, corner screws, a label plate.
function bench(c, { label = true } = {}) {
  const { P, S, L, slab, cyl, screwRing, D, at } = c;
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  const byDepth = (pts) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
  for (const [x, y] of byDepth(k.corners(PLATE, 16))) {
    out.push(cyl(x, y, 6, -PLATE_H - FOOT_H, 1.4, { tone: "lo", steps: 28 }));
    out.push(cyl(x, y, 4.6, -PLATE_H - FOOT_H + 1.4, FOOT_H - 1.4, { tone: "lo", steps: 28 }));
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.4), { tone: "lo", inner: L(k.sideSeam(PLATE, -PLATE_H + 2.2, P, 8), { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 4.5), 0, P), { tone: "faint" }));
  out.push(screwRing(k.corners(PLATE, 9), 0));
  if (label) {
    out.push(slab(LABEL, 0, 0.7, { tone: "lo", bevel: 0.3, steps: 3 }));
    out.push(L(k.planOutline(k.insetPlan(LABEL, 1.4), 0.7, P, 3), { tone: "faint" }));
    const rows = [
      [LABEL.x + 4, LABEL.x + 24, LABEL.y + 4.6],
      [LABEL.x + 4, LABEL.x + 29, LABEL.y + 7.2],
      [LABEL.x + 4, LABEL.x + 18, LABEL.y + 9.8],
    ];
    out.push(L(rows.map(([a, b, y]) => k.lineOnTop([a, y], [b, y], 0.7, P)).join(""), { tone: "lo", free: true }));
    out.push(D([at([LABEL.x + LABEL.w - 3, LABEL.y + 3, 0.7]), at([LABEL.x + LABEL.w - 3, LABEL.y + LABEL.d - 3, 0.7])], { size: 0.4 }));
  }
  return out.join("");
}

// ======================================================================
// 1 · A logger file arrives: a data logger in its docking cradle, a USB lead to an in-tray holding the file.
// ======================================================================
function figLogger(c) {
  const { P, S, L, D, slab, cyl, along, disc, turned, faceY, faceX, rect, tube, screwRing, at } = c;
  const out = [bench(c)];
  const CR = { x: -80, y: -44, w: 60, d: 46, r: 5 };
  const LG = { x: -70, y: -31, w: 38, d: 16, r: 3.5 };
  const LG_Z = 7;
  const LG_TOP = 56;
  // probe lead: leaves the top gland, arches over to the left and drops to the plate (drawn behind everything it passes)
  const GLAND = [-40, -23];
  const PROBE_Y = 24;
  const PROBE_X = -78;
  const LEAD = [[GLAND[0], GLAND[1], LG_TOP + 5], [GLAND[0], GLAND[1], LG_TOP + 12], [-86, GLAND[1], LG_TOP + 12], [-86, GLAND[1], 3.1], [-86, PROBE_Y, 3.1], [PROBE_X, PROBE_Y, 3.1]];
  const lead = (keep) => tube(LEAD, 1.0, { bend: 6, tone: "mid", maxLength: 24, keep });
  out.push(lead((m) => m[0] < -80 && m[2] < 60));
  // cradle
  out.push(slab(CR, 0, 7, { bevel: 0.8, steps: 5, inner: L(k.sideSeam(CR, 2.4, P, 5), { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(CR, 3), 7, P, 5), { tone: "faint" }));
  out.push(screwRing([[CR.x + 5, CR.y + 5], [CR.x + CR.w - 5, CR.y + 5], [CR.x + 5, CR.y + CR.d - 5], [CR.x + CR.w - 5, CR.y + CR.d - 5]], 7, 1.4));
  out.push(slab({ x: -74, y: -41, w: 46, d: 9, r: 2 }, 7, 18, { bevel: 0.5 }));
  out.push(D([-68, -51, -34].map((x) => at([x, -36.5, 25])), { size: 0.45 }));
  out.push(slab({ x: -76, y: -32, w: 5, d: 20, r: 1.4 }, 7, 12, { bevel: 0.4 }));
  // logger body
  out.push(slab(LG, LG_Z, LG_TOP - LG_Z, { tone: "hi", crease: "lo", bevel: 0.7, steps: 5, inner: L(k.sideSeam(LG, 47, P, 5), { tone: "lo" }) }));
  out.push(L(k.planOutline(k.insetPlan(LG, 2.4), LG_TOP, P, 5), { tone: "faint" }));
  out.push(D([[LG.x + 4, LG.y + 4], [LG.x + LG.w - 4, LG.y + 4], [LG.x + 4, LG.y + LG.d - 4], [LG.x + LG.w - 4, LG.y + LG.d - 4]].map(([x, y]) => at([x, y, LG_TOP])), { size: 0.45 }));
  // front face (+y): LCD window with the hold sample's peak, two buttons, a vent of closed slots
  const FY = LG.y + LG.d;
  const lcd =
    `<path class="ct-lcd" d="${rect(4, 6, 30, 13, 1.4)}"/>` +
    `<path class="iso-line" data-tone="mid" d="${rect(4, 6, 30, 13, 1.4)}"/>` +
    `<path class="iso-line" data-tone="faint" d="${rect(5.4, 7.4, 27.2, 10.2, 0.8)}"/>` +
    `<text class="ct-digits" x="30.6" y="15.8" font-size="7" text-anchor="end">13.0°C</text>` +
    [0, 1, 2].map((i) => `<path class="iso-line" data-tone="lo" d="${rect(7 + i * 8, 39, 6, 1.6, 0.8)}"/>`).join("");
  out.push(faceY(LG.x, FY, LG_TOP - 3, lcd));
  for (const x of [-60, -50]) out.push(disc(along([x, FY, 29], [0, 1, 0]), 0, 1.3, 2.4, { tone: "mid" }));
  out.push(disc(along([-39, FY, 29], [0, 1, 0]), 0, 0.5, 1.4, { tone: "lo" }));
  // right face (+x): a calibration sticker with printed lines
  const sticker = `<path class="iso-line" data-tone="lo" d="${rect(3, 12, 10, 14, 1)}"/>`;
  out.push(faceX(LG.x + LG.w, FY, LG_TOP - 3, sticker));
  out.push(L(["M5 16h6", "M5 18.6h4.6", "M5 21.2h5.4"].map((d) => d).join(""), { tone: "faint", free: true }).replace("<path", `<path transform="${k.sideMatrix([LG.x + LG.w, FY], LG_TOP - 3, P, "right")}"`));
  // top: probe gland and a lanyard eye
  out.push(cyl(GLAND[0], GLAND[1], 2.8, LG_TOP, 2.6, { tone: "mid" }));
  out.push(cyl(GLAND[0], GLAND[1], 1.9, LG_TOP + 2.6, 2.4, { tone: "mid" }));
  out.push(slab({ x: -64, y: -25.5, w: 7, d: 5, r: 1.2 }, LG_TOP, 2, { tone: "mid", steps: 3 }));
  out.push(lead((m) => !(m[0] < -80 && m[2] < 60)));
  // right cheek and the front lip, nearer than the logger
  out.push(slab({ x: -31, y: -32, w: 5, d: 20, r: 1.4 }, 7, 12, { bevel: 0.4 }));
  out.push(slab({ x: -72, y: -14, w: 42, d: 5, r: 1.6 }, 7, 4, { bevel: 0.4 }));
  out.push(D([-66, -36].map((x) => at([x, -11.5, 11])), { size: 0.4 }));
  // status LED on the cradle front, the one lit part: the file is being read
  out.push(cyl(-26, -3, 2.2, 7, 0.6, { tone: "mid", steps: 20 }));
  out.push(cyl(-26, -3, 1.4, 7.6, 0.9, { tone: "hi", lit: true, className: "ct-copper", steps: 18 }));
  out.push(cyl(-74, -3, 1.6, 7, 0.8, { tone: "lo", steps: 18 }));
  // the probe, lying on the plate in front of the cradle at the end of its lead
  const probeF = along([PROBE_X, PROBE_Y, 3.1], [1, 0, 0]);
  out.push(`<path class="iso-halo" d="${k.haloOf({ x: PROBE_X, y: PROBE_Y - 3, w: 44, d: 6, r: 3 }, 0, 0.1, P)}" style="opacity:.18"/>`);
  out.push(turned(probeF, [[0, 1.6], [3, 2.1], [3, 3.1], [15, 3.1], [15, 2.2], [17, 1.4], [17, 1.15], [41, 1.15], [43, 0.35]], { tone: "hi", crease: "lo" }));
  out.push(k.fadedSvg(G.ribsOf(probeF, 4.5, 13.5, 3.1, 24, P, { fade: [0.1, 0.5], seams: true }), { tone: "lo" }));
  // USB: plug in the cradle side, lead across the plate, plug in the tray's reader
  const TRY = { x: 6, y: -38, w: 76, d: 72, r: 3 };
  out.push(slab({ x: -20, y: -13, w: 4, d: 6, r: 0.8 }, 0.2, 3.4, { tone: "mid", steps: 2 }));
  out.push(tube([[-16, -10, 1.9], [-10, -10, 1.9], [-10, 10, 1.9], [-3, 10, 1.9]], 1.05, { bend: 4, tone: "mid" }));
  out.push(slab({ x: -3, y: 7, w: 4, d: 6, r: 0.8 }, 0.2, 3.4, { tone: "mid", steps: 2 }));
  // tray: floor, back and left walls, two sheets, right wall, front lip
  out.push(slab(TRY, 0, 2.6, { tone: "mid", bevel: 0.5 }));
  out.push(slab({ x: TRY.x, y: TRY.y, w: TRY.w, d: 3, r: 1 }, 2.6, 12, { bevel: 0.4 }));
  out.push(slab({ x: TRY.x, y: TRY.y, w: 3, d: TRY.d, r: 1 }, 2.6, 12, { bevel: 0.4 }));
  out.push(slab({ x: 1, y: 3, w: 5, d: 14, r: 1 }, 0, 9, { tone: "mid", bevel: 0.4 }));
  out.push(D([[3.5, 6], [3.5, 14]].map(([x, y]) => at([x, y, 9])), { size: 0.4 }));
  out.push(cyl(3.5, 10, 1.1, 9, 0.6, { tone: "mid", steps: 14 }));
  out.push(slab({ x: 13, y: -30, w: 56, d: 58, r: 0.6 }, 2.6, 0.5, { tone: "lo", steps: 2, bevel: 0 }));
  const SHEET = { x: 17, y: -26, w: 56, d: 58, r: 0.6 };
  out.push(slab(SHEET, 3.1, 0.5, { tone: "hi", steps: 2, bevel: 0, crease: "lo" }));
  const sz = 3.6;
  // printed report: a title bar, a small chart framed in a box, text rows
  out.push(L(k.planOutline({ x: 22, y: -21, w: 46, d: 6, r: 0.4 }, sz, P, 2), { tone: "lo" }));
  out.push(L(k.planOutline({ x: 22, y: -12, w: 46, d: 18, r: 0.4 }, sz, P, 2), { tone: "lo" }));
  const trace = [];
  for (let i = 0; i <= 46; i++) {
    const x = 22 + i;
    const bump = Math.exp(-(((i - 14) / 6) ** 2)) * 9 + Math.exp(-(((i - 34) / 2.6) ** 2)) * 5;
    trace.push([x, 2 - bump - Math.sin(i * 0.9) * 0.6]);
  }
  out.push(L(k.onTop(trace, sz, P), { tone: "hi" }));
  out.push(L(k.lineOnTop([22, -4], [68, -4], sz, P), { tone: "faint" }));
  out.push(L([10, 13, 16, 19, 22].map((y, i) => k.lineOnTop([22, y], [22 + [40, 33, 44, 28, 37][i], y], sz, P)).join(""), { tone: "faint", free: true }));
  out.push(slab({ x: TRY.x + TRY.w - 3, y: TRY.y, w: 3, d: TRY.d, r: 1 }, 2.6, 12, { bevel: 0.4 }));
  out.push(slab({ x: TRY.x, y: TRY.y + TRY.d - 3, w: TRY.w, d: 3, r: 1 }, 2.6, 4.5, { bevel: 0.4 }));
  out.push(D([TRY.x + 8, TRY.x + TRY.w - 8].map((x) => at([x, TRY.y + TRY.d - 1.5, 7.1])), { size: 0.4 }));
  out.push(faceY(TRY.x, TRY.y + TRY.d, 7.1, `<path class="iso-line" data-tone="lo" d="${rect(TRY.w / 2 - 8, 1.2, 16, 2.6, 1.3)}"/>`));
  out.push(faceX(TRY.x + TRY.w, TRY.y + TRY.d, 14.6, `<path class="iso-line" data-tone="lo" d="${rect(10, 2.4, 50, 6, 1)}"/><path class="iso-line" data-tone="faint" d="${rect(12, 3.6, 46, 3.6, 0.6)}"/>`));
  out.push(D([[TRY.x + TRY.w - 1.5, TRY.y + 4], [TRY.x + TRY.w - 1.5, TRY.y + TRY.d - 6]].map(([x, y]) => at([x, y, 14.6])), { size: 0.4 }));
  return out.join("");
}

// ======================================================================
// 2 · Warm time is measured: a strip-chart recorder drawing the logger's trace past an 8 °C line.
// ======================================================================
function figRecorder(c) {
  const { P, S, L, D, slab, cyl, along, disc, turned, faceY, faceX, rect, screwRing, at } = c;
  const out = [bench(c)];
  const CH = { x: -78, y: -40, w: 152, d: 70, r: 5 };
  const CH_TOP = 14;
  const PAPER_Z = 18.4;
  const Y0 = -28; // paper and roll span in y
  const Y1 = 18;
  const tempY = (t) => -25 + t * 2.3; // °C across the paper
  const TH = tempY(8);
  const PEN_X = -34;
  out.push(slab(CH, 0, CH_TOP, { bevel: 0.9, steps: 6, inner: L(k.sideSeam(CH, 3, P, 6), { tone: "faint" }) }));
  out.push(screwRing([[CH.x + 5, CH.y + 5], [CH.x + CH.w - 5, CH.y + 5], [CH.x + 5, CH.y + CH.d - 5], [CH.x + CH.w - 5, CH.y + CH.d - 5]], CH_TOP, 1.4));
  // front face: counter window with total warm minutes, two knurled knobs, a toggle, vent slots
  const front =
    [0, 1, 2, 3, 4].map((i) => `<path class="iso-line" data-tone="lo" d="${rect(8 + i * 4.2, 4, 2, 6.4, 1)}"/>`).join("") +
    `<path class="ct-lcd" d="${rect(42, 2.8, 22, 8.4, 1)}"/><path class="iso-line" data-tone="mid" d="${rect(42, 2.8, 22, 8.4, 1)}"/>` +
    [1, 2, 3].map((i) => `<path class="iso-line" data-tone="faint" d="M${42 + i * 5.5} 2.8v8.4"/>`).join("") +
    `<text class="ct-digits" x="62.9" y="9.4" font-size="6" text-anchor="end" letter-spacing="1.5">0182</text>`;
  out.push(faceY(CH.x, CH.y + CH.d, CH_TOP, front));
  for (const x of [26, 44]) {
    const F = along([x, CH.y + CH.d, 7], [0, 1, 0]);
    out.push(disc(F, 0, 1.4, 3.2, { tone: "mid" }));
    out.push(disc(F, 1.4, 5, 4.2, { tone: "mid", inner: k.fadedSvg(G.ribsOf(F, 1.4, 5, 4.2, 28, P, { fade: [0.1, 0.5] }), { tone: "lo" }) }));
    out.push(L(G.circleOf(F, 5, 1.6, P), { tone: "lo" }));
  }
  out.push(disc(along([60, CH.y + CH.d, 7], [0, 1, 0]), 0, 1, 2.6, { tone: "mid" }));
  out.push(turned(along([60, CH.y + CH.d + 1, 7], G.unit3([0, 1, 0.5])), [[0, 0.9], [5, 0.7], [5.6, 0]], { tone: "hi" }));
  // right face: closed vent slots
  const side = [0, 1, 2, 3, 4, 5].map((i) => `<path class="iso-line" data-tone="lo" d="${rect(14 + i * 6, 4, 2.4, 6.4, 1.2)}"/>`).join("");
  out.push(faceX(CH.x + CH.w, CH.y + CH.d, CH_TOP, side));
  // back cheeks
  const rolls = [
    { x: -60, r: 9 },
    { x: 58, r: 6 },
  ];
  for (const roll of rolls) {
    const cz = PAPER_Z + roll.r;
    out.push(slab({ x: roll.x - 7, y: Y0 - 5, w: 14, d: 3.4, r: 1.2 }, CH_TOP, cz - CH_TOP + 4, { bevel: 0.4, steps: 3 }));
  }
  // bridge back post (behind the paper)
  out.push(cyl(PEN_X, -35, 3, CH_TOP, 2, { tone: "mid" }));
  out.push(cyl(PEN_X, -35, 2, CH_TOP + 2, 22, { tone: "mid" }));
  // platen and the paper with its grid
  out.push(slab({ x: -52, y: Y0, w: 104, d: Y1 - Y0, r: 1.4 }, CH_TOP, 4, { bevel: 0.4, steps: 3 }));
  out.push(slab({ x: -62, y: Y0 + 2, w: 122, d: Y1 - Y0 - 4, r: 0 }, PAPER_Z - 0.4, 0.4, { tone: "lo", steps: 1, bevel: 0, crease: "faint" }));
  const PX0 = -62;
  const PX1 = 60;
  const PY0 = Y0 + 2;
  const PY1 = Y1 - 2;
  const grid = [];
  for (let t = 2; t <= 16; t += 2) if (Math.abs(tempY(t) - TH) > 0.1 && tempY(t) > PY0 + 0.5 && tempY(t) < PY1 - 0.5) grid.push(k.lineOnTop([PX0, tempY(t)], [PX1, tempY(t)], PAPER_Z, P));
  const cross = [];
  for (let x = -48; x <= 48; x += 8) cross.push(k.lineOnTop([x, PY0], [x, PY1], PAPER_Z, P));
  out.push(L(grid.join("") + cross.join(""), { tone: "faint" }));
  // trace: newest at the pen, older toward the take-up roll; 4 min per unit of paper
  const tempAt = (x) => {
    const m = (x - PEN_X) * 4; // minutes ago
    let t = 5 + Math.sin(m / 23) * 0.5 + Math.sin(m / 7.3) * 0.25;
    const ex = (centre, width, peak) => {
      const u = Math.abs(m - centre) / (width / 2);
      return u < 1.35 ? (peak - 5.6) * Math.max(0, 1 - u ** 4) : 0;
    };
    t += ex(78, 42 + 14, 10) + ex(250, 140 + 30, 13);
    return t;
  };
  const tr = [];
  for (let x = PEN_X; x <= PX1 - 0.5; x += 0.5) tr.push([x, tempY(tempAt(x))]);
  // excursion regions: where the trace is above 8 °C, filled in copper down to the line
  const regions = [];
  let run = null;
  for (const p of tr) {
    if (p[1] > TH) (run ??= []).push(p);
    else if (run) (regions.push(run), (run = null));
  }
  if (run) regions.push(run);
  for (const r of regions) {
    const poly = [[r[0][0], TH], ...r, [r[r.length - 1][0], TH]];
    out.push(`<path class="ct-excursion" d="${k.onTop(poly, PAPER_Z, P, true)}"/>`);
  }
  out.push(L(k.lineOnTop([PX0, TH], [PX1, TH], PAPER_Z, P), { tone: "mid" }));
  out.push(L(k.onTop(tr, PAPER_Z, P), { tone: "hi" }));
  // a scale strip along the paper's near edge: ticks every 1 °C, major every 5
  const strip = { x: -50, y: Y1, w: 100, d: 4, r: 0.6 };
  // rolls
  for (const roll of rolls) {
    const cz = PAPER_Z + roll.r;
    const F = along([roll.x, Y0, cz], [0, 1, 0]);
    out.push(disc(F, 0, Y1 - Y0, roll.r, { tone: "hi", crease: "lo" }));
    const rings = [];
    for (let r = roll.r - 1.4; r > 2.6; r -= 1.4) rings.push(G.circleOf(F, Y1 - Y0, r, P));
    out.push(L(rings.join(""), { tone: "faint" }));
    out.push(L(G.circleOf(F, Y1 - Y0, 2.4, P), { tone: "lo" }));
  }
  // bridge: rod back half, carriage, pen, rod front half, front post
  const PEN_Y = tempY(tempAt(PEN_X));
  const ROD_Z = 34;
  const rodF = along([PEN_X, -35, ROD_Z], [0, 1, 0]);
  out.push(cyl(PEN_X, -35, 2.6, CH_TOP + 24, 3, { tone: "mid" }));
  const CAR = { x: PEN_X - 4.5, y: PEN_Y - 4, w: 9, d: 8, r: 1.2 };
  out.push(disc(rodF, 0, CAR.y + 35, 1.3, { tone: "mid" }));
  out.push(cyl(PEN_X, PEN_Y, 1.9, PAPER_Z + 6, 4, { tone: "mid" }));
  out.push(cyl(PEN_X, PEN_Y, 0.8, PAPER_Z + 0.6, 12, { tone: "mid", crease: "none" }));
  out.push(turned(along([PEN_X, PEN_Y, PAPER_Z], [0, 0, 1]), [[0, 0.2], [1.2, 0.8]], { tone: "hi" }));
  out.push(slab(CAR, ROD_Z - 3, 7, { tone: "hi", crease: "lo", bevel: 0.4, steps: 3 }));
  out.push(D([at([PEN_X - 2.5, PEN_Y, ROD_Z + 4]), at([PEN_X + 2.5, PEN_Y, ROD_Z + 4])], { size: 0.4 }));
  out.push(disc(rodF, CAR.y + CAR.d + 35, 61, 1.3, { tone: "mid" }));
  // scale strip in front of the paper, its ticks rooted on its back edge
  out.push(slab(strip, CH_TOP, 4.6, { tone: "lo", bevel: 0.3, steps: 2 }));
  const ticks = k.topTicks(strip.x + 2, strip.x + strip.w - 2, 2, 5, strip.y, CH_TOP + 4.6, [1.3, 2.6], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(cyl(PEN_X, 26, 3, CH_TOP, 2, { tone: "mid" }));
  out.push(cyl(PEN_X, 26, 2, CH_TOP + 2, 22, { tone: "mid" }));
  out.push(cyl(PEN_X, 26, 2.6, CH_TOP + 24, 3, { tone: "mid" }));
  // front cheeks with axle caps
  for (const roll of rolls) {
    const cz = PAPER_Z + roll.r;
    out.push(slab({ x: roll.x - 7, y: Y1 + 1, w: 14, d: 3.4, r: 1.2 }, CH_TOP, cz - CH_TOP + 4, { bevel: 0.4, steps: 3 }));
    const F = along([roll.x, Y1 + 4.4, cz], [0, 1, 0]);
    out.push(disc(F, 0, 1.4, 3.4, { tone: "mid" }));
    out.push(disc(F, 1.4, 2.4, 1.6, { tone: "mid" }));
    out.push(D([at([roll.x - 4.6, Y1 + 4.4, CH_TOP + 2.5]), at([roll.x + 4.6, Y1 + 4.4, CH_TOP + 2.5])], { size: 0.4 }));
  }
  return out.join("");
}

// ======================================================================
// 3 · The tab is updated: a graduated budget column, 12 h full scale, draining to 58 min left.
// ======================================================================
function figColumn(c) {
  const { P, S, L, D, slab, cyl, along, disc, screwRing, at } = c;
  const out = [bench(c)];
  const TX = 2;
  const TY = 14;
  const R = 6.6; // glass radius
  const Z0 = 36; // 0 min left
  const Z1 = 100; // 720 min = 12 h
  const zOf = (min) => Z0 + ((Z1 - Z0) * min) / 720;
  const LEVEL = zOf(58);
  const BEFORE = zOf(58 + 182);
  const FOOT = { x: -26, y: -18, w: 56, d: 17, r: 3 };
  const BOARD = { x: -20, y: -6, w: 42, d: 3.4, r: 1.2 };
  const BFY = BOARD.y + BOARD.d; // board face
  // stand: a heavy foot, a board standing in it, levelling screws, a thumb screw
  out.push(slab(FOOT, 0, 6, { bevel: 0.7, inner: L(k.sideSeam(FOOT, 2.2, P, 4), { tone: "faint" }) }));
  out.push(screwRing([[FOOT.x + 5, FOOT.y + 5], [FOOT.x + FOOT.w - 5, FOOT.y + 5]], 6, 1.3));
  out.push(slab(BOARD, 6, 106, { tone: "mid", bevel: 0.6, steps: 3, inner: L(k.sideSeam(BOARD, 12, P, 3), { tone: "faint" }) }));
  out.push(slab({ x: BOARD.x - 2, y: BOARD.y - 1, w: BOARD.w + 4, d: BOARD.d + 2, r: 1.6 }, 112, 2.4, { tone: "mid", bevel: 0.4, steps: 3 }));
  out.push(D([[BOARD.x + 3, 20], [BOARD.x + 3, 106], [BOARD.x + BOARD.w - 3, 20], [BOARD.x + BOARD.w - 3, 106]].map(([x, z]) => at([x, BFY, z])), { size: 0.45, tone: "mid" }));
  for (const x of [FOOT.x + 5, FOOT.x + FOOT.w - 5]) {
    out.push(cyl(x, FOOT.y + FOOT.d - 3.4, 2.2, 6, 1.6, { tone: "mid", steps: 18 }));
  }
  // ruler strip on the board: 12 min minor ticks, a major every 5th (each hour), rooted on its left edge
  const SX = 10;
  const SY = BFY;
  out.push(slab({ x: SX, y: SY, w: 8, d: 0.8, r: 0.3 }, Z0 - 3, Z1 - Z0 + 6, { tone: "lo", steps: 2, bevel: 0 }));
  const minor = [];
  const major = [];
  for (let i = 0; i <= 60; i++) {
    const z = Z0 + ((Z1 - Z0) * i) / 60;
    (i % 5 === 0 ? major : minor).push(k.segment([SX, SY + 0.8, z], [SX + (i % 5 === 0 ? 4.4 : 2.2), SY + 0.8, z], P));
  }
  out.push(L(minor.join(""), { tone: "lo" }), L(major.join(""), { tone: "mid" }));
  out.push(k.faceTextSvg(k.sideMatrix([SX + 0.6, SY], Z1 + 8.4, P, "left"), "12 h", { size: 3, tone: "hi" }));
  // the rider left where the level stood before this ticket: 240 min left
  out.push(slab({ x: SX - 1.2, y: SY + 0.8, w: 10.4, d: 1.6, r: 0.4 }, BEFORE - 0.8, 1.6, { tone: "mid", steps: 2, bevel: 0 }));
  // clamp arms from the board face to each collar (behind the tube)
  const CLAMPS = [66, 96];
  for (const z of CLAMPS) {
    out.push(slab({ x: TX - 1.8, y: SY, w: 3.6, d: TY - (R + 1.8) - SY + 0.6, r: 0.6 }, z + 1.4, 3, { tone: "mid", steps: 2, bevel: 0.3 }));
    out.push(slab({ x: TX - 4, y: SY, w: 8, d: 1.2, r: 0.4 }, z - 0.4, 6.6, { tone: "mid", steps: 2, bevel: 0.3 }));
  }
  // beaker: glass, the warm time already drained into it, a lip
  const BK = 15;
  const DRIP = { x: TX - 19, y: 0, w: 38, d: 34, r: 4 };
  out.push(slab(DRIP, 0, 2.4, { tone: "mid", bevel: 0.5, steps: 4 }));
  out.push(L(k.planOutline(k.insetPlan(DRIP, 2), 2.4, P, 4), { tone: "lo" }));
  out.push(D(k.corners(DRIP, 4.2).map(([x, y]) => at([x, y, 2.4])), { size: 0.4 }));
  const BF = along([TX, TY, 2.4], [0, 0, 1]);
  out.push(`<path class="iso-halo" d="${k.haloOf({ x: TX - BK, y: TY - BK, w: BK * 2, d: BK * 2, r: BK }, 2.4, 0.1, P)}" style="opacity:.16"/>`);
  out.push(S(G.solidOf([[0.8, BK - 0.7], [13.4, BK - 0.7]], BF, P), { tone: "lo", className: "ct-fluid" }));
  out.push(S(G.lathe([[0, 0], [0, BK], [22, BK], [22, BK - 0.7], [0.8, BK - 0.7], [0.8, 0]], BF, P, { rims: "none" }), { tone: "mid", className: "ct-glass" }));
  // tip into the beaker
  const TF = along([TX, TY, 0], [0, 0, 1]);
  out.push(S(G.lathe([[18, 0], [18, 1.1], [27, 1.1], [27, 0]], TF, P), { tone: "mid", className: "ct-glass" }));
  // beaker rim front, drawn over the tip; printed graduation marks fade toward the limb
  out.push(L(G.arcOf(BF, 22, BK, P) + G.arcOf(BF, 22, BK - 0.7, P), { tone: "mid" }));
  out.push(k.fadedSvg([5, 9, 13, 17].map((z) => ({ d: G.arcOf(BF, z, BK, P, { from: 0.25, to: 0.9, least: -1 }), alpha: 0.9 })), { tone: "lo", free: true }));
  // stopcock barrel along x with its key
  const SF = along([TX - 5, TY, 28.6], [1, 0, 0]);
  out.push(disc(SF, 0, 10, 2.8, { tone: "mid", crease: "lo" }));
  out.push(disc(SF, 10, 11.2, 1.8, { tone: "mid" }));
  out.push(slab({ x: TX + 6.2, y: TY - 6, w: 1.6, d: 12, r: 0.7 }, 27.2, 2.8, { tone: "hi", crease: "lo", steps: 2 }));
  // the liquid in the column, then the glass around it: 58 min left, the one lit accent
  const LF = along([TX, TY, 0], [0, 0, 1]);
  out.push(S(G.solidOf([[31.4, 1.1], [35.6, R - 0.6], [LEVEL, R - 0.6]], LF, P), { tone: "hi", lit: true, className: "ct-copper" }));
  out.push(L(G.circleOf(LF, LEVEL, R - 0.6, P), { tone: "lit" }));
  out.push(S(G.lathe([[31, 0], [31, 1.7], [36, R], [CLAMPS[0], R], [CLAMPS[0], 0]], LF, P, { rims: "none" }), { tone: "mid", className: "ct-glass" }));
  const collar = (z) =>
    cyl(TX, TY, R + 1.8, z, 6, { tone: "mid", crease: "lo", bevel: 0.4, steps: 48 }) +
    L(k.ring(TX, TY, R, z + 6, P, 48), { tone: "lo" }) +
    disc(along([TX + R + 1.8, TY, z + 3], [1, 0, 0]), 0, 1.4, 1.2, { tone: "mid" }) +
    S(G.disc(1.4, 4.2, 2.2, along([TX + R + 1.8, TY, z + 3], [1, 0, 0]), P), { tone: "mid" });
  out.push(collar(CLAMPS[0]));
  out.push(S(G.lathe([[CLAMPS[0] + 6, 0], [CLAMPS[0] + 6, R], [CLAMPS[1], R], [CLAMPS[1], 0]], LF, P, { rims: "none" }), { tone: "mid", className: "ct-glass" }));
  out.push(collar(CLAMPS[1]));
  out.push(S(G.lathe([[CLAMPS[1] + 6, 0], [CLAMPS[1] + 6, R], [108, R], [109, R + 0.8], [110, R + 0.8], [110, 0]], LF, P, { rims: "last" }), { tone: "mid", className: "ct-glass" }));
  out.push(L(G.circleOf(LF, 110, R - 0.4, P), { tone: "faint" }));
  // the index rider at the level
  out.push(slab({ x: SX - 1.2, y: SY + 0.8, w: 10.4, d: 1.6, r: 0.4 }, LEVEL - 0.8, 1.6, { tone: "hi", lit: true, className: "ct-copper", steps: 2, bevel: 0 }));
  return out.join("");
}

// ======================================================================
// 4 · A verdict, with its rule: a three-lamp signal head and a frame of three levers; HOLD lit and pulled.
// ======================================================================
function figSignal(c) {
  const { P, S, L, D, slab, cyl, along, disc, turned, prism, tube, screwRing, at } = c;
  const out = [bench(c)];
  const POST = [-34, 8];
  const HEAD = { x: POST[0] - 10, y: POST[1] - 4, w: 20, d: 11, r: 2 };
  const HZ0 = 50;
  const HZ1 = 92;
  // lever frame at the back right, drawn first: it is further than the post
  const FR = { x: -6, y: -40, w: 74, d: 32, r: 3 };
  const PIV_Y = FR.y + 15;
  const PIV_Z = 7;
  out.push(slab(FR, 0, 7, { bevel: 0.7, steps: 4, inner: L(k.sideSeam(FR, 2.6, P, 4), { tone: "faint" }) }));
  out.push(screwRing(k.corners(FR, 4), 7, 1.2));
  const levers = [
    { x: 12, pulled: false },
    { x: 31, pulled: true },
    { x: 50, pulled: false },
  ];
  for (const lv of levers) {
    out.push(L(k.planOutline({ x: lv.x - 1.6, y: PIV_Y - 12, w: 3.2, d: 24, r: 1.6 }, 7, P, 4), { tone: "lo" }));
    const QF = G.frameOf([lv.x - 4.4, PIV_Y, PIV_Z], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
    const arc = [];
    for (let a = -0.62; a <= 0.62 + 1e-9; a += 0.124) arc.push([Math.sin(a) * 15, Math.cos(a) * 15 - 3]);
    out.push(S(G.prismOf(QF, [[Math.sin(-0.62) * 15, 0], ...arc, [Math.sin(0.62) * 15, 0]], 0, 1.6, P), { tone: "mid" }));
    out.push(D(arc.slice(1, -1).map(([u, v]) => at([lv.x - 2.8, PIV_Y + u * 0.86, PIV_Z + v * 0.86 + 0.3])), { size: 0.35, tone: "mid" }));
  }
  for (const lv of levers) {
    const tilt = lv.pulled ? 0.46 : -0.3;
    const axis = [0, Math.sin(tilt), Math.cos(tilt)];
    const F = along([lv.x, PIV_Y, PIV_Z], axis);
    out.push(disc(along([lv.x - 2.8, PIV_Y, PIV_Z + 1.6], [1, 0, 0]), 0, 5.6, 2.4, { tone: "mid" }));
    out.push(turned(F, [[0, 1.8], [34, 1.5], [34, 2.4, 1], [36, 2.6, 1], [44, 2.6, 1], [46, 2.2, 1], [47, 0]], lv.pulled ? { tone: "hi", crease: "lo" } : { tone: "mid" }));
    out.push(k.fadedSvg(G.ribsOf(F, 36.5, 43.5, 2.6, 20, P, { fade: [0.1, 0.5], seams: true }), { tone: "lo" }));
    const off = [0, Math.cos(tilt) * 2.4, -Math.sin(tilt) * 2.4];
    const a = G.add3(G.add3([lv.x, PIV_Y, PIV_Z], G.mul3(axis, 10)), off);
    out.push(turned(along(a, axis), [[0, 0.7], [23, 0.7]], { tone: "mid" }));
    out.push(D([k.iso(a, P), k.iso(G.add3(a, G.mul3(axis, 23)), P)], { size: 0.55, tone: "mid" }));
  }
  // rule plate in front of the HOLD lever: the one engraved label
  const RP = { x: 25, y: FR.y + FR.d - 6, w: 12, d: 4.6, r: 0.8 };
  out.push(slab(RP, 7, 0.6, { tone: "lo", steps: 2, bevel: 0 }));
  out.push(k.faceTextSvg(k.topMatrix([31, RP.y + 3.4], 7.6, P, "x"), "R4", { size: 3.4, tone: "hi", anchor: "middle" }));
  out.push(D([at([26.6, RP.y + 2.3, 7.6]), at([35.4, RP.y + 2.3, 7.6])], { size: 0.35 }));
  // signal wire from the frame along the plate to the post's plinth
  const PL = { x: POST[0] - 12, y: POST[1] - 12, w: 24, d: 24, r: 2.5 };
  out.push(disc(along([FR.x, PIV_Y, 2.4], [-1, 0, 0]), 0, 1.6, 2, { tone: "mid" }));
  out.push(tube([[FR.x - 1.6, PIV_Y, 2.4], [POST[0], PIV_Y, 2.4], [POST[0], PL.y - 1.6, 2.4]], 1.05, { bend: 6, tone: "mid" }));
  out.push(disc(along([POST[0], PL.y, 2.4], [0, -1, 0]), 0, 1.6, 2, { tone: "mid" }));
  // plinth and post
  out.push(slab(PL, 0, 6, { bevel: 0.6 }));
  out.push(screwRing(k.corners(PL, 4), 6, 1.2));
  out.push(cyl(POST[0], POST[1], 6, 6, 3, { tone: "mid", bevel: 0.4 }));
  out.push(slab({ x: HEAD.x - 5, y: HEAD.y - 3, w: 30, d: 2.4, r: 6 }, HZ0 - 4, HZ1 - HZ0 + 8, { tone: "lo", steps: 6, bevel: 0.5 }));
  out.push(cyl(POST[0], POST[1], 3.2, 9, HZ0 - 9 - 3, { tone: "mid", crease: "none" }));
  out.push(L([22, 36].map((z) => k.sideArc(POST[0], POST[1], 3.2, z, P, 16)).join(""), { tone: "faint" }));
  out.push(cyl(POST[0], POST[1], 4.6, HZ0 - 3, 3, { tone: "mid" }));
  // head, cap and finial
  out.push(slab(HEAD, HZ0, HZ1 - HZ0, { tone: "mid", bevel: 0.6, steps: 3, inner: L(k.sideSeam(HEAD, HZ1 - 3.4, P, 3), { tone: "faint" }) }));
  out.push(slab({ x: HEAD.x - 1, y: HEAD.y - 1, w: HEAD.w + 2, d: HEAD.d + 2, r: 2.6 }, HZ1, 2, { tone: "mid", bevel: 0.4, steps: 3 }));
  out.push(cyl(POST[0], POST[1] + 1.5, 1.8, HZ1 + 2, 2.4, { tone: "mid" }));
  out.push(S(G.sphereOf([POST[0], POST[1] + 1.5, HZ1 + 6.4], 2.4, P), { tone: "mid" }));
  out.push(D([[HEAD.x + 2.6, HZ1 - 1.8], [HEAD.x + HEAD.w - 2.6, HZ1 - 1.8], [HEAD.x + 2.6, HZ0 + 1.8], [HEAD.x + HEAD.w - 2.6, HZ0 + 1.8]].map(([x, z]) => at([x, HEAD.y + HEAD.d, z])), { size: 0.4 }));
  for (const z of [HZ0 + 8, HZ1 - 8]) out.push(disc(along([HEAD.x + HEAD.w, HEAD.y + 2.6, z], [1, 0, 0]), 0, 0.8, 1.3, { tone: "mid" }));
  out.push(slab({ x: HEAD.x + HEAD.w, y: HEAD.y + HEAD.d - 4.6, w: 0.8, d: 2.2, r: 0.4 }, (HZ0 + HZ1) / 2 - 3, 6, { tone: "mid", steps: 2, bevel: 0 }));
  const FY = HEAD.y + HEAD.d;
  const lamps = [83, 70, 57]; // reject, hold, release
  lamps.forEach((z, i) => {
    const F = along([POST[0], FY, z], [0, 1, 0]);
    const lit = i === 1;
    out.push(disc(F, 0, 0.8, 5.6, { tone: "mid" }));
    out.push(D(G.dotsOf(F, 0.8, 4.9, 8, P, { all: true, phase: Math.PI / 8 }), { size: 0.32 }));
    out.push(disc(F, 0.8, 1.7, 3.9, lit ? { tone: "hi", lit: true, className: "ct-lamp" } : { tone: "lo", className: "ct-lens" }));
    out.push(L(G.circleOf(F, 1.7, 2.6, P) + G.circleOf(F, 1.7, 1.3, P), { tone: lit ? "lit" : "faint" }));
    out.push(slab({ x: POST[0] - 6.4, y: FY, w: 12.8, d: 7, r: 1 }, z + 5.4, 1.1, { tone: "mid", steps: 2, bevel: 0.3 }));
  });
  return out.join("");
}

// ======================================================================
// 5 · A person signs off: a desk stamp beside its HOLD impression on a form on a clipboard, an ink pad, a pen.
// ======================================================================
function figStamp(c) {
  const { P, S, L, D, slab, along, disc, turned, prism, faceY, rect, tube, at } = c;
  const out = [bench(c)];
  // ink pad: open lid standing behind on its hinge, tin, inked pad
  const TIN = { x: 36, y: -44, w: 44, d: 30, r: 3 };
  const LID = { x: TIN.x, y: TIN.y - 3.4, w: TIN.w, d: 2.2, r: 1 };
  out.push(slab(LID, 5, 28, { tone: "mid", steps: 3, bevel: 0.4 }));
  out.push(faceY(LID.x, LID.y + LID.d, 33, `<path class="iso-line" data-tone="lo" d="${rect(3, 3, LID.w - 6, 22, 1.6)}"/><path class="iso-line" data-tone="faint" d="${rect(5, 5, LID.w - 10, 18, 1)}"/>`));
  for (const x of [TIN.x + 4, TIN.x + TIN.w - 12]) out.push(disc(along([x, TIN.y - 1, 5.6], [1, 0, 0]), 0, 8, 1.4, { tone: "mid" }));
  out.push(slab(TIN, 0, 5.4, { tone: "mid", bevel: 0.6, steps: 4, inner: L(k.sideSeam(TIN, 2, P, 4), { tone: "faint" }) }));
  out.push(S(k.slabOf(k.insetPlan(TIN, 3), 5.4, 0.5, P, 3), { tone: "lo", className: "ct-ink", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(TIN, 1.6), 5.4, P, 3), { tone: "lo" }));
  for (const x of [TIN.x + 8, TIN.x + TIN.w - 13]) out.push(slab({ x, y: TIN.y + TIN.d, w: 5, d: 1, r: 0.4 }, 1.6, 3, { tone: "mid", steps: 2, bevel: 0 }));
  // clipboard and the form
  const CB = { x: -80, y: -50, w: 100, d: 104, r: 5 };
  out.push(slab(CB, 0, 2.4, { tone: "mid", bevel: 0.5, steps: 5 }));
  out.push(D([[CB.x + 5, CB.y + CB.d - 5], [CB.x + CB.w - 5, CB.y + CB.d - 5]].map(([x, y]) => at([x, y, 2.4])), { size: 0.45 }));
  out.push(L(k.ring(CB.x + CB.w / 2 - 30, CB.y + 4.2, 1.8, 2.4, P, 20), { tone: "lo" }));
  const FORM = { x: -73, y: -36, w: 86, d: 84, r: 0.5 };
  out.push(slab({ x: FORM.x + 2, y: FORM.y + 2, w: FORM.w, d: FORM.d, r: 0.5 }, 2.4, 0.4, { tone: "lo", steps: 2, bevel: 0 }));
  out.push(slab(FORM, 2.8, 0.4, { tone: "hi", crease: "lo", steps: 2, bevel: 0 }));
  const z = 3.2;
  const fx = (u) => FORM.x + u;
  const fy = (v) => FORM.y + v;
  // header box, a two-row table of numbers, a few lines of text
  out.push(L(k.planOutline({ x: fx(6), y: fy(15), w: 74, d: 8, r: 0.4 }, z, P, 2), { tone: "lo" }));
  out.push(L(k.planOutline({ x: fx(6), y: fy(28), w: 74, d: 16, r: 0.4 }, z, P, 2), { tone: "lo" }));
  out.push(L(k.lineOnTop([fx(6), fy(36)], [fx(80), fy(36)], z, P) + k.lineOnTop([fx(30), fy(28)], [fx(30), fy(44)], z, P) + k.lineOnTop([fx(55), fy(28)], [fx(55), fy(44)], z, P), { tone: "faint" }));
  out.push(L([[18, 40], [48, 62], [52, 54], [56, 30]].map(([v, len]) => k.lineOnTop([fx(8), fy(v)], [fx(8 + len), fy(v)], z, P)).join(""), { tone: "faint", free: true }));
  // the signature, on its line
  out.push(L(k.lineOnTop([fx(8), fy(74)], [fx(42), fy(74)], z, P), { tone: "lo", free: true }));
  const sig = [];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    sig.push([fx(10 + t * 28 + Math.sin(t * 19) * 1.4), fy(72.6 - Math.abs(Math.sin(t * 9.5)) * 3.2 * (1 - t * 0.5))]);
  }
  out.push(L(k.onTop(sig, z, P), { tone: "hi", free: true }));
  // a paper clip holding the form at its corner
  out.push(tube([[fx(72), fy(6.4), z + 0.45], [fx(82), fy(6.4), z + 0.45], [fx(82), fy(2.2), z + 0.45], [fx(65), fy(2.2), z + 0.45], [fx(65), fy(8.6), z + 0.45], [fx(79.6), fy(8.6), z + 0.45], [fx(79.6), fy(4.2), z + 0.45], [fx(69), fy(4.2), z + 0.45]], 0.42, { bend: 1.1, tone: "mid" }));
  // the HOLD impression in copper ink: the one lit part, and the one label
  const IMP = { x: fx(50), y: fy(62), w: 28, d: 16, r: 1.6 };
  out.push(`<path class="ct-stampfill" d="${k.onTop(k.ringOf(IMP, 3), z, P, true)}"/>`);
  out.push(L(k.planOutline(IMP, z, P, 3) + k.planOutline(k.insetPlan(IMP, 1.4), z, P, 3), { tone: "lit" }));
  out.push(`<g class="ct-stamptext">${k.faceTextSvg(k.topMatrix([IMP.x + IMP.w / 2, IMP.y + IMP.d / 2 + 2.6], z, P, "x"), "HOLD", { size: 7.4, anchor: "middle" })}</g>`);
  // the clip at the head of the board: base plate, hinge barrel, jaw on the paper, a wire thumb loop
  const CL = { x: -54, y: -48, w: 48, d: 11, r: 2 };
  out.push(slab(CL, 2.4, 1.4, { tone: "mid", steps: 3, bevel: 0.3 }));
  out.push(D([CL.x + 4, CL.x + CL.w - 4].map((x) => at([x, CL.y + 5.5, 3.8])), { size: 0.55, tone: "mid" }));
  const XF = G.frameOf([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  const BY = CL.y + 5;
  out.push(tube([[CL.x + 10, BY + 1, 6], [CL.x + 10, BY - 7, 12], [CL.x + CL.w - 10, BY - 7, 12], [CL.x + CL.w - 10, BY + 1, 6]], 0.7, { bend: 2.4, tone: "mid" }));
  out.push(disc(along([CL.x + 2, BY, 6.4], [1, 0, 0]), 0, CL.w - 4, 2.4, { tone: "mid", crease: "lo" }));
  out.push(prism(G.frameOf([CL.x + 6, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]), [[BY + 1, 8.6], [FORM.y + 8, 3.6], [FORM.y + 8, 3.2], [BY + 1, 7]], 0, CL.w - 12, { tone: "mid", crease: "lo" }));
  void XF;
  out.push(D([CL.x + 12, CL.x + CL.w - 18].map((x) => at([x, BY + 6, 6.2])), { size: 0.5, tone: "mid" }));
  // pen lying on the form below the table
  const PEN = along([-74, 51, 4.7], [1, 0, 0]);
  out.push(`<path class="iso-halo" d="${k.haloOf({ x: -72, y: 48, w: 56, d: 6, r: 3 }, 2.4, 0.1, P)}" style="opacity:.16"/>`);
  out.push(turned(PEN, [[0, 1.2], [1, 2.3], [14, 2.3], [14, 2.5], [16, 2.5], [16, 2.3], [42, 2.3], [42, 2.1], [52, 2.1], [57, 0.7], [58.4, 0.3]], { tone: "hi", crease: "lo" }));
  out.push(k.fadedSvg(G.ribsOf(PEN, 43, 51, 2.1, 22, P, { fade: [0.1, 0.5], seams: true }), { tone: "lo" }));
  out.push(prism(G.frameOf(PEN.o, PEN.a, [0, 0, 1], G.cross3(PEN.a, [0, 0, 1])), [[2.1, -0.7], [3.1, -0.7], [3.1, 0.7], [2.1, 0.7]], 2, 13, { tone: "mid" }));
  // the stamp, set down on the plate beside the board: rubber die, mount, index label, neck, turned knob
  const SM = { x: 40, y: -2, w: 24, d: 16, r: 2 };
  out.push(`<path class="iso-halo" d="${k.haloOf(SM, 0, 0.1, P)}" style="opacity:.3"/>`);
  out.push(slab(k.insetPlan(SM, 0.8), 0, 1.4, { tone: "lo", steps: 3, bevel: 0 }));
  out.push(slab(SM, 1.4, 8, { tone: "mid", bevel: 0.7, steps: 3, inner: L(k.sideSeam(SM, 3.2, P, 3), { tone: "faint" }) }));
  out.push(slab({ x: SM.x + 3, y: SM.y + 3, w: 7, d: SM.d - 6, r: 0.6 }, 9.4, 0.4, { tone: "lo", steps: 2, bevel: 0 }));
  out.push(L(k.planOutline(k.insetPlan(SM, 2.4), 9.4, P, 3), { tone: "faint" }));
  out.push(D(k.corners(SM, 2.4).map(([x, y]) => at([x, y, 9.4])), { size: 0.4 }));
  const KF = along([SM.x + SM.w / 2, SM.y + SM.d / 2, 9.4], [0, 0, 1]);
  out.push(turned(KF, [[0, 4.4], [1.2, 4.4], [1.2, 2.6], [5, 2.6], [5.6, 3.4, 1], [8, 4.8, 1], [12, 6.2, 1], [15.4, 6.4, 1], [18, 5.4, 1], [19.6, 3.6, 1], [20.4, 1.6, 1], [20.6, 0]], { tone: "hi", crease: "lo" }));
  out.push(L(G.arcOf(KF, 1.2, 4.4, P), { tone: "faint" }));
  return out.join("");
}

// ======================================================================
// 6 · An audit page is saved: a card-index cabinet with its top drawer out and one card raised.
// ======================================================================
function figCabinet(c) {
  const { P, S, L, D, slab, cyl, along, disc, turned, faceX, faceY, rect, screwRing, at } = c;
  const out = [bench(c)];
  const CASE = { x: -48, y: -44, w: 52, d: 68, r: 2.5 };
  const FX = CASE.x + CASE.w; // front face x
  out.push(slab({ x: CASE.x + 2, y: CASE.y + 2, w: CASE.w - 4, d: CASE.d - 4, r: 2 }, 0, 3, { tone: "lo", steps: 3 }));
  out.push(slab(CASE, 3, 61, { tone: "mid", bevel: 0.8, steps: 3, inner: L(k.sideSeam(CASE, 33.5, P, 3), { tone: "faint" }) }));
  out.push(slab({ x: CASE.x - 2, y: CASE.y - 2, w: CASE.w + 4, d: CASE.d + 4, r: 3 }, 64, 3, { tone: "mid", bevel: 0.8, steps: 3 }));
  out.push(L(k.planOutline({ x: CASE.x + 2, y: CASE.y + 2, w: CASE.w, d: CASE.d, r: 2 }, 67, P, 3), { tone: "faint" }));
  out.push(D(k.corners({ x: CASE.x - 2, y: CASE.y - 2, w: CASE.w + 4, d: CASE.d + 4 }, 4).map(([x, y]) => at([x, y, 67])), { size: 0.45 }));
  // side panel (+y): two pressed panels, one per drawer, with rivets at the corners
  const panel = (v) => `<path class="iso-line" data-tone="lo" d="${rect(5, v, CASE.w - 10, 23, 1.6)}"/><path class="iso-line" data-tone="faint" d="${rect(6.6, v + 1.6, CASE.w - 13.2, 19.8, 1)}"/>`;
  out.push(faceY(CASE.x, CASE.y + CASE.d, 64, panel(4) + panel(33.5)));
  out.push(D([[CASE.x + 3, 61], [CASE.x + CASE.w - 3, 61], [CASE.x + 3, 6], [CASE.x + CASE.w - 3, 6]].map(([x, z]) => at([x, CASE.y + CASE.d, z])), { size: 0.45, tone: "mid" }));
  // openings on the front face: dark recess around the pulled drawer
  const opening = `<path class="ct-void" d="${rect(4, 3.4, CASE.d - 8, 28.2, 1)}"/><path class="iso-line" data-tone="lo" d="${rect(4, 3.4, CASE.d - 8, 28.2, 1)}"/>`;
  out.push(faceX(FX, CASE.y + CASE.d, 64, opening));
  // lower drawer, closed
  const lower = { x: FX, y: CASE.y + 3, w: 2.6, d: CASE.d - 6, r: 1 };
  out.push(slab(lower, 5, 26, { tone: "mid", bevel: 0.5, steps: 2 }));
  const LFX = FX + 2.6;
  const holder = (zTop) =>
    `<path class="iso-line" data-tone="mid" d="${rect(CASE.d / 2 - 11 - 3, 4, 22, 9, 0.8)}"/>` +
    `<path class="ct-card" d="${rect(CASE.d / 2 - 12.6, 5.4, 19.2, 6.4, 0.4)}"/>` +
    `<path class="iso-line" data-tone="faint" d="${rect(CASE.d / 2 - 12.6, 5.4, 19.2, 6.4, 0.4)}"/>`;
  out.push(faceX(LFX, CASE.y + CASE.d - 3, 31, holder(31)));
  out.push(D([[CASE.y + CASE.d / 2 - 14.3 + 22.6, 26.5], [CASE.y + CASE.d / 2 + 14.3 - 22.6 + 22.6, 26.5]].map(() => [0, 0]).slice(0, 0)));
  // cup pull on the lower drawer
  const pull = (x, y, z) => {
    const F = along([x, y - 6, z], [0, 1, 0]);
    return slab({ x, y: y - 7, w: 2.2, d: 14, r: 1 }, z - 2.4, 4.4, { tone: "mid", steps: 2 }) + S(G.prismOf(F, [[0, 0], [3.4, 0], [3.4, 1.2], [1, 1.8]].map(([a, b]) => [b, a]).map(([u, v]) => [u, -v]), 0, 12, P), { tone: "hi", crease: "lo" });
  };
  void pull;
  out.push(disc(along([LFX, CASE.y + CASE.d / 2, 13], [1, 0, 0]), 0, 1.6, 2.6, { tone: "mid" }));
  out.push(slab({ x: LFX, y: CASE.y + CASE.d / 2 - 8, w: 3.6, d: 16, r: 1.4 }, 15.6, 2.6, { tone: "hi", crease: "lo", steps: 3, bevel: 0.3 }));
  // the pulled top drawer: floor, far wall, cards back to front, near wall, front panel
  const OUT = 46;
  const DY0 = CASE.y + 5;
  const DY1 = CASE.y + CASE.d - 5;
  const DZ = 36;
  const FRONT = FX + OUT;
  out.push(slab({ x: FX, y: DY0, w: OUT, d: DY1 - DY0, r: 0.6 }, DZ, 1.6, { tone: "mid", steps: 2, bevel: 0 }));
  out.push(slab({ x: FX, y: DY0, w: OUT, d: 2, r: 0.4 }, DZ, 10, { tone: "mid", steps: 2, bevel: 0.3 }));
  // compressor rod through the cards
  out.push(disc(along([FX, (DY0 + DY1) / 2, DZ + 4], [1, 0, 0]), 0, OUT, 0.9, { tone: "mid" }));
  const CY0 = DY0 + 3;
  const CY1 = DY1 - 3;
  const RAISED = 15;
  const cards = [];
  for (let x = FX + 3, i = 0; x < FRONT - 4; x += 2.2, i++) cards.push({ x, i });
  const tabAt = [0, 1, 2, 3];
  for (const card of cards) {
    const divider = card.i % 6 === 0;
    const raised = card.i === RAISED;
    const lift = raised ? 15 : 0;
    const h = divider ? 17.5 : 16;
    const plan = { x: card.x, y: CY0, w: 0.6, d: CY1 - CY0, r: 0 };
    const style = raised ? { tone: "hi", lit: true, className: "ct-raised", crease: "lo", steps: 1, bevel: 0 } : { tone: divider ? "mid" : "lo", steps: 1, bevel: 0 };
    out.push(slab(plan, DZ + 1.6 + lift, h, style));
    const slot = tabAt[(card.i * 3) % 4];
    const TW = divider ? 10 : 8;
    const ty = CY0 + 2 + slot * ((CY1 - CY0 - 4 - TW) / 3);
    out.push(slab({ x: card.x, y: ty, w: 0.6, d: TW, r: 0 }, DZ + 1.6 + lift + h, divider ? 3.2 : 2.6, style));
    if (raised) {
      // printed lines on the raised card's face, above its neighbours
      const lines = [3.2, 5.6, 8, 10.4, 12.8].map((v, j) => `M${3} ${v}h${[26, 34, 21, 30, 16][j]}`).join("");
      out.push(`<path class="iso-line" data-tone="lo" data-free="" transform="${k.sideMatrix([card.x + 0.6, CY1], DZ + 1.6 + lift + h, P, "right")}" d="${lines}"/>`);
    }
  }
  out.push(slab({ x: FX, y: DY1 - 2, w: OUT, d: 2, r: 0.4 }, DZ, 10, { tone: "mid", steps: 2, bevel: 0.3 }));
  out.push(D([FX + 8, FX + OUT - 6].map((x) => at([x, DY1, DZ + 6])), { size: 0.4 }));
  out.push(slab({ x: FRONT, y: CASE.y + 3, w: 2.6, d: CASE.d - 6, r: 1 }, 34, 28, { tone: "mid", bevel: 0.5, steps: 2 }));
  out.push(faceX(FRONT + 2.6, CASE.y + CASE.d - 3, 62, holder(62)));
  out.push(k.faceTextSvg(k.sideMatrix([FRONT + 2.6, CASE.y + CASE.d - 3], 62, P, "right"), "SAMPLE-LOT-B", { size: 2.3, tone: "hi", anchor: "middle" }).replace(">SAMPLE", ` x="${CASE.d / 2 - 3}" y="9.6">SAMPLE`));
  out.push(disc(along([FRONT + 2.6, CASE.y + CASE.d / 2, 40.5], [1, 0, 0]), 0, 2.4, 2.2, { tone: "mid" }));
  out.push(disc(along([FRONT + 2.6, CASE.y + CASE.d / 2, 40.5], [1, 0, 0]), 2.4, 3.4, 1.2, { tone: "mid" }));
  out.push(slab({ x: FRONT + 2.6, y: CASE.y + CASE.d / 2 - 8, w: 3.6, d: 16, r: 1.4 }, 46.4, 2.6, { tone: "hi", crease: "lo", steps: 3, bevel: 0.3 }));
  return out.join("");
}

// ---------- assemble ----------
const TALL = 140;
const FIGS = [
  { id: 1, draw: figLogger, high: 72, label: "A temperature data logger seated in its docking cradle, its probe lying behind it and a USB lead running to an in-tray that holds the printed logger file. The logger's screen shows the hold sample's 13.0 °C peak." },
  { id: 2, draw: figRecorder, high: 46, label: "A strip-chart recorder: paper runs from a supply roll to a take-up roll under a pen on a carriage. The trace crosses the 8 °C line twice, and the two excursions above it, 140 and 42 minutes, are shaded. The counter reads 182 minutes." },
  { id: 3, draw: figColumn, high: TALL, label: "A graduated budget column on a stand: a glass column scaled to 12 hours, draining through a stopcock into a beaker. A rider marks the level before this ticket, 240 minutes left; the liquid now stands at 58 minutes left." },
  { id: 4, draw: figSignal, high: 132, label: "A signal head with three lamps on a post, worked by a frame of three levers. The middle lamp, HOLD, is lit and its lever is pulled; a plate under it reads R4." },
  { id: 5, draw: figStamp, high: 36, label: "A desk rubber stamp on a form clipped to a clipboard, next to its HOLD impression and a signature, with an open ink pad and a pen." },
  { id: 6, draw: figCabinet, high: 82, label: "A card-index cabinet with its top drawer pulled out, full of cards with tabs; one card is raised above the rest. The drawer label reads SAMPLE-LOT-B." },
];
// Fit: draw each figure once at unit scale, measure what it really covers (fills and tube bodies),
// take the one scale that fits every figure into the plate, then centre each on its own extent.
const FIT_W = W * 0.82;
const FIT_H = H * 0.84;
function extentOf(body) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [, d] of body.matchAll(/class="(?:iso-fill|tb-body)" d="([^"]+)"/g)) {
    const n = d.match(/-?\d+(?:\.\d+)?/g).map(Number);
    for (let i = 0; i + 1 < n.length; i += 2) {
      x0 = Math.min(x0, n[i]); x1 = Math.max(x1, n[i]);
      y0 = Math.min(y0, n[i + 1]); y1 = Math.max(y1, n[i + 1]);
    }
  }
  return { x0, y0, x1, y1 };
}
const UNIT = 4;
const extents = FIGS.map((f) => {
  const e = extentOf(f.draw(kitFor({ origin: [0, 0], scale: UNIT, azimuth: 45, elevation: 30 })));
  return { x0: e.x0 / UNIT, y0: e.y0 / UNIT, x1: e.x1 / UNIT, y1: e.y1 / UNIT };
});
const scale = Math.min(...extents.map((e) => Math.min(FIT_W / (e.x1 - e.x0), FIT_H / (e.y1 - e.y0))));

const svgs = FIGS.map((f, i) => {
  const e = extents[i];
  const P = { origin: [W / 2 - ((e.x0 + e.x1) / 2) * scale, H / 2 - ((e.y0 + e.y1) / 2) * scale], scale, azimuth: 45, elevation: 30 };
  const body = f.draw(kitFor(P));
  return `<svg xmlns="http://www.w3.org/2000/svg" class="iso-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${f.label.replace(/"/g, "&quot;")}">${body}</svg>`;
});

// Kit styles, scoped to .step-art, with the tones mapped to the page's warm paper and ink.
const CSS = `
.step-art{--anatomy-paper:#F7F2EB;--anatomy-face:#FFFDF9;--anatomy-top:#FBF8F3;
--anatomy-shade-0:#DCCFBF;--anatomy-shade-1:#E5DBCE;--anatomy-shade-2:#EDE5DA;--anatomy-shade-3:#F3EDE4;
--anatomy-lit-top:#F6DCCB;--anatomy-lit-shade:#EBC4AC;
--anatomy-hi:#2B180A;--anatomy-mid:#8C7766;--anatomy-lo:#B9A898;--anatomy-faint:#D6C9BA;--anatomy-lit:#C8552B;
--anatomy-halo:#6B5A4C;--anatomy-dot:#2B180A}
.step-art .iso-svg{display:block;width:70%;height:76%;overflow:visible}
.step-art .iso-svg path,.step-art .iso-svg circle{vector-effect:non-scaling-stroke}
.step-art .iso-fill{fill:var(--anatomy-paper);stroke:none}
.step-art .iso-solid[data-lit]>.iso-fill{fill:var(--anatomy-face)}
.step-art .iso-shade,.step-art .iso-top{stroke:none}
.step-art .iso-shade[data-shade="0"]{fill:var(--anatomy-shade-0)}
.step-art .iso-shade[data-shade="1"]{fill:var(--anatomy-shade-1)}
.step-art .iso-shade[data-shade="2"]{fill:var(--anatomy-shade-2)}
.step-art .iso-shade[data-shade="3"]{fill:var(--anatomy-shade-3)}
.step-art .iso-top{fill:var(--anatomy-top)}
.step-art .iso-solid[data-lit]>.iso-top{fill:var(--anatomy-lit-top)}
.step-art .iso-solid[data-lit]>.iso-shade{fill:var(--anatomy-lit-shade)}
.step-art .iso-solid[data-seamless]>.iso-shade,.step-art .iso-solid[data-seamless]>.iso-top{stroke-width:.4;stroke-linejoin:round}
.step-art .iso-solid[data-seamless]>.iso-shade[data-shade="0"]{stroke:var(--anatomy-shade-0)}
.step-art .iso-solid[data-seamless]>.iso-shade[data-shade="1"]{stroke:var(--anatomy-shade-1)}
.step-art .iso-solid[data-seamless]>.iso-shade[data-shade="2"]{stroke:var(--anatomy-shade-2)}
.step-art .iso-solid[data-seamless]>.iso-shade[data-shade="3"]{stroke:var(--anatomy-shade-3)}
.step-art .iso-solid[data-seamless]>.iso-top{stroke:var(--anatomy-top)}
.step-art .iso-solid[data-lit]>.iso-edge{stroke:var(--anatomy-lit)}
.step-art .iso-halo{fill:var(--anatomy-halo);stroke:none;filter:blur(7px);opacity:.3;transform:translateY(3px)}
.step-art .iso-line{fill:none;stroke:var(--anatomy-lo);stroke-width:.6px;stroke-linecap:round;stroke-linejoin:round}
.step-art .iso-line[data-tone="hi"]{stroke:var(--anatomy-hi)}
.step-art .iso-line[data-tone="mid"]{stroke:var(--anatomy-mid)}
.step-art .iso-line[data-tone="faint"]{stroke:var(--anatomy-faint)}
.step-art .iso-line[data-tone="lit"]{stroke:var(--anatomy-lit)}
.step-art .iso-dots circle{fill:var(--anatomy-dot);stroke:none;opacity:.32}
.step-art .iso-dots[data-tone="hi"] circle{opacity:.85}
.step-art .iso-dots[data-tone="mid"] circle{opacity:.45}
.step-art .iso-dots[data-tone="lo"] circle{opacity:.22}
.step-art .iso-face-text{fill:var(--anatomy-mid);font-family:var(--mono);letter-spacing:.04em}
.step-art .iso-face-text[data-tone="hi"]{fill:var(--anatomy-hi)}
.step-art .tb-body{fill:var(--anatomy-shade-2);stroke:none}
.step-art .tb-shine{fill:var(--anatomy-top);stroke:none}
.step-art .tb-shade{fill:var(--anatomy-shade-0);stroke:none}
.step-art .ct-copper,.step-art .ct-lamp{--anatomy-paper:#E9A989;--anatomy-face:#E9A989;--anatomy-lit-top:#F2C2A8;--anatomy-lit-shade:#DC8A63}
.step-art .ct-lamp>.iso-fill,.step-art .ct-lamp>.iso-top{fill:#E07A4F}
.step-art .ct-lens{--anatomy-paper:#D9CBBB;--anatomy-top:#CFBFAD;--anatomy-shade-0:#BDAA97;--anatomy-shade-1:#C6B4A2;--anatomy-shade-2:#CFBFAD;--anatomy-shade-3:#D6C8B8}
.step-art .ct-ink{--anatomy-paper:#5A4536;--anatomy-top:#4A3628;--anatomy-shade-0:#3A2A1E;--anatomy-shade-1:#3F2E21;--anatomy-shade-2:#453326;--anatomy-shade-3:#4A3628}
.step-art .ct-glass>.iso-fill{fill:rgba(255,253,249,.32)}
.step-art .ct-glass>.iso-shade,.step-art .ct-glass>.iso-top{fill:none;stroke:none}
.step-art .ct-fluid{--anatomy-paper:#E4D8C9;--anatomy-top:#EADFD2;--anatomy-shade-0:#D6C7B5;--anatomy-shade-1:#DCCEBD;--anatomy-shade-2:#E0D4C4;--anatomy-shade-3:#E4D8C9}
.step-art .ct-lcd{fill:#E6DDCF;stroke:none}
.step-art .ct-void{fill:#B9A898;stroke:none}
.step-art .ct-card{fill:#FFFDF9;stroke:none}
.step-art .ct-digits{fill:var(--anatomy-hi);font-family:var(--mono)}
.step-art .ct-excursion{fill:#C8552B;fill-opacity:.26;stroke:none}
.step-art .ct-stampfill{fill:#C8552B;fill-opacity:.08;stroke:none}
.step-art .ct-stamptext .iso-face-text{fill:#C8552B;font-weight:600;letter-spacing:.12em}
.step-art .ct-raised{--anatomy-lit-top:#FFFDF9;--anatomy-lit-shade:#F6E3D6;--anatomy-face:#FFFDF9}
`.trim();

let page = readFileSync(PAGE, "utf8");
FIGS.forEach((f, i) => {
  const start = `<!-- fig:step-${f.id} -->`;
  const end = `<!-- /fig:step-${f.id} -->`;
  const block = `${start}${svgs[i]}${end}`;
  if (page.includes(start)) page = page.replace(new RegExp(`${start}[\\s\\S]*?${end}`), () => block);
  else {
    const re = new RegExp(`(<div class="step-panel"[^>]*id="step-panel-${f.id}"[^>]*>\\s*<div class="step-art">)[\\s\\S]*?(</div>\\s*<div class="step-caption">)`);
    if (!re.test(page)) throw new Error(`panel ${f.id} not found`);
    page = page.replace(re, (_, a, b) => `${a}${block}${b}`);
  }
});
const cssStart = "/* fig:css */";
const cssEnd = "/* /fig:css */";
if (page.includes(cssStart)) page = page.replace(new RegExp(`${cssStart.replace(/[*/]/g, "\\$&")}[\\s\\S]*?${cssEnd.replace(/[*/]/g, "\\$&")}`), () => `${cssStart}\n${CSS}\n${cssEnd}`);
else throw new Error("CSS markers /* fig:css */ … /* /fig:css */ not found in index.html");
writeFileSync(PAGE, page);
console.log(`wrote 6 figures into ${PAGE} · scale ${scale.toFixed(3)}`);
svgs.forEach((s, i) => {
  const count = (re) => (s.match(re) || []).length;
  console.log(`  fig ${i + 1}: ${count(/class="iso-solid/g)} solids · ${count(/class="tb"/g)} cable chunks · ${count(/<circle/g)} screw/rivet dots · ${count(/<path/g)} paths · ${(s.length / 1024).toFixed(0)} KB`);
});

const at = process.argv.indexOf("--preview");
if (at > 0) {
  const cells = svgs.map((s, i) => `<div class="cell"><div class="step-bg"></div><div class="step-art">${s}</div><p>${i + 1}</p></div>`).join("");
  writeFileSync(
    process.argv[at + 1],
    `<!doctype html><meta charset="utf-8"><style>:root{--mono:"Fragment Mono",ui-monospace,Menlo,monospace}body{margin:0;background:#F6F0E9;font:12px var(--mono)}.grid{display:grid;grid-template-columns:640px;gap:24px;padding:24px}.cell{position:relative;display:grid}.step-bg,.step-art{grid-area:1/1;aspect-ratio:16/10;border-radius:22px;display:grid;place-items:center}.step-bg{background:#C9B88C}.step-bg::after{content:"";width:70%;height:76%;border-radius:18px;background:rgba(246,240,233,.94);border:1px solid rgba(43,24,10,.08)}.cell p{position:absolute;margin:8px 12px}${CSS}</style><div class="grid">${cells}</div>`,
  );
  console.log("preview", process.argv[at + 1]);
}
