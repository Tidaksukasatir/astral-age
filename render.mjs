// render.mjs — builds Astral Age's pilot video ENTIRELY procedurally with ffmpeg.
//
// Everything on screen and in the speakers is generated here by ffmpeg
// filters (gradients, geq masks, drawtext, aevalsrc synth pads). No image,
// footage, music, font or character is downloaded or borrowed: the only
// outside input is the DejaVu Sans Bold font already installed on this
// machine (a system font, used only to draw original titles and sigil
// glyphs), and ffmpeg itself.
//
// Pipeline:
//   1. makeAssets()  — one-off PNG layers (nebula, traveller, sigil, grid,
//                       pyramid, portal, planet, stars, eyes, titles)
//   2. makeSegment() — one 7.5 s shot per scene: slow push-in (scale+crop),
//                       rotating sigils, fading titles, twinkling stars
//   3. makeAudio()   — a 60 s original synth pad (aevalsrc chords)
//   4. concat + mux  — video.mp4, 720x1280, 30 fps, H.264 + AAC, 60 s
//   5. makeSheet()   — keyframes.jpg with the kit's exact commands
//
// Usage: node render.mjs [output-dir]   (defaults to this file's folder)

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = process.argv[2] || dirname(fileURLToPath(import.meta.url));
const BUILD = join(ROOT, ".build");
const W = 720, H = 1280, FPS = 30, SCENE = 7.5, N_SCENES = 8;
const FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";

mkdirSync(BUILD, { recursive: true });

function ff(args, label) {
  // Skip work whose output file already exists (iteration cache; the
  // final run deletes video.mp4/keyframes.jpg to force a full rebuild).
  const out = args[args.length - 1];
  if (typeof out === "string" && /\.(png|mp4|wav|jpg)$/.test(out) && existsSync(out)) {
    console.log("  skip (exists)", label || out);
    return;
  }
  console.log("  $ ffmpeg", label || args.slice(0, 4).join(" "));
  execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });
}
const A = (p) => join(BUILD, p); // asset path

// ---------------------------------------------------------------- assets
function nebula() {
  // Base diagonal gradient: deep indigo -> violet.
  ff(["-f", "lavfi", "-i", `gradients=s=${W}x${H}:c0=0x070312:c1=0x241040:x0=0:y0=0:x1=${W}:y1=${H}`,
      "-frames:v", "1", A("neb-base.png")], "nebula base");
  // Soft coloured cloud blobs: a radial gaussian alpha mask, blurred.
  const blobs = [
    // [r,g,b, cx, cy, sigma]
    [255, 90, 200, 170, 330, 190],
    [90, 200, 255, 570, 950, 210],
    [150, 90, 255, 540, 240, 150],
    [255, 140, 120, 300, 1080, 170],
    [120, 80, 255, 360, 640, 260],
  ];
  blobs.forEach(([r, g, b, cx, cy, s], i) => {
    const sig2 = 2 * s * s;
    ff(["-f", "lavfi", "-i", `nullsrc=s=${W}x${H}`,
        "-vf", `format=rgba,geq=r='${r}':g='${g}':b='${b}':a='200*exp(-(pow(X-${cx},2)+pow(Y-${cy},2))/${sig2})',gblur=sigma=55`,
        "-frames:v", "1", A(`blob${i}.png`)], `blob ${i}`);
    ff(["-i", A("neb-base.png"), "-i", A(`blob${i}.png`),
        "-filter_complex", "[0][1]overlay=0:0", "-frames:v", "1", A("neb-tmp.png")], `nebula + blob ${i}`);
    renameSync(A("neb-tmp.png"), A("neb-base.png"));
  });
  // Stars: sin-hash speckle (a linear hash makes diagonal stripe artefacts).
  ff(["-f", "lavfi", "-i", `nullsrc=s=${W}x${H}`,
      "-vf", `format=rgba,geq=r='255':g='255':b='255':a='if(lt(mod(sin(X*12.9898+Y*78.233)*43758.5453,1),0.002),255,0)'`,
      "-frames:v", "1", A("stars-dim.png")], "stars dim");
  ff(["-f", "lavfi", "-i", `nullsrc=s=${W}x${H}`,
      "-vf", `format=rgba,geq=r='255':g='245':b='220':a='if(lt(mod(sin(X*26.651+Y*11.135)*24634.6345,1),0.0006),255,0)',gblur=sigma=0.6`,
      "-frames:v", "1", A("stars-bright.png")], "stars bright");
  ff(["-i", A("neb-base.png"), "-i", A("stars-dim.png"), "-i", A("stars-bright.png"),
      "-filter_complex", "[0][1]overlay=0:0[tmp];[tmp][2]overlay=0:0",
      "-frames:v", "1", A("nebula.png")], "nebula composite");
}

function traveller() {
  // Hooded traveller silhouette (original character "Vey"):
  // hood circle + shoulder circle + tapering cloak + staff + glowing orb.
  // All drawn by one geq mask, so the figure is pure geometry, no art.
  const inside = [
    "lt(pow(X-360,2)+pow(Y-470,2),14400)",                    // hood r=120
    "lt(pow(X-360,2)+pow(Y-580,2),22500)",                    // shoulders r=150
    "gt(Y,560)*lt(Y,1180)*lt(abs(X-360),95+(Y-560)*0.22)",    // cloak
    "gt(X,545)*lt(X,560)*gt(Y,520)*lt(Y,1180)",               // staff
    "lt(pow(X-552,2)+pow(Y-480,2),1764)",                     // orb r=42
  ].join("+");
  const orb = "lt(pow(X-552,2)+pow(Y-480,2),1764)"; // staff orb r=42
  ff(["-f", "lavfi", "-i", `nullsrc=s=${W}x${H}`,
      "-vf", `format=rgba,geq=r='if(${orb},170,12)':g='if(${orb},240,8)':b='if(${orb},255,26)':a='if(gt(${inside},0),255,0)',gblur=sigma=1.2`,
      "-frames:v", "1", A("traveller.png")], "traveller silhouette");
  // Glowing eyes inside the hood — the figure's memorable mark.
  ff(["-f", "lavfi", "-i", `nullsrc=s=${W}x${H}`,
      "-vf", `format=rgba,geq=r='150':g='240':b='255':a='if(gt(lt(pow(X-330,2)+pow(Y-478,2),64)+lt(pow(X-390,2)+pow(Y-478,2),64),0),255,0)',gblur=sigma=2.5`,
      "-frames:v", "1", A("eyes.png")], "traveller eyes");
  // Magenta rim-glow copy of the silhouette: take the silhouette's own
  // alpha (alphaextract), merge it onto a solid magenta layer, blur.
  // (geq cannot reference the input pixel's alpha in this ffmpeg build,
  // and deriving alpha from RGB gives alpha>0 across the whole frame,
  // which shows as a visible rectangle wherever the layer is scaled.)
  ff(["-i", A("traveller.png"), "-f", "lavfi", "-i", `color=c=0xc850ff:s=${W}x${H}`,
      "-filter_complex", "[0:v]alphaextract[mask];[1:v]format=rgba[solid];[solid][mask]alphamerge,gblur=sigma=14",
      "-frames:v", "1", A("traveller-glow.png")], "traveller glow");
}

function sigil() {
  // Glowing sigil: concentric rings + angular ticks + DejaVu glyphs.
  // 600x600, centre (300,300). Ring masks from distance to centre.
  const d = "sqrt(pow(X-300,2)+pow(Y-300,2))";
  const ang = "mod(atan2(Y-300,X-300)*57.2958+360,360)";
  const ring = [
    `lt(abs(${d}-285),6)`,                       // outer ring
    `lt(abs(${d}-200),4)`,                       // inner ring
    `lt(abs(${d}-243),3)*lt(mod(${ang},30),3)`,  // tick marks every 30 deg
    `lt(abs(${d}-120),3)`,                       // core ring
  ].join("+");
  ff(["-f", "lavfi", "-i", "nullsrc=s=600x600",
      "-vf", `format=rgba,geq=r='150':g='235':b='255':a='if(gt(${ring},0),255,0)'`,
      "-frames:v", "1", A("sigil-rings.png")], "sigil rings");
  // Glyphs around the ring + big centre star, drawn with the system font.
  const glyphs = ["✦", "◆", "☾", "☆", "✧", "◇", "☾", "◆"];
  let vf = "format=rgba";
  glyphs.forEach((g, i) => {
    const a = (i / glyphs.length) * 2 * Math.PI - Math.PI / 2;
    const x = Math.round(300 + 243 * Math.cos(a) - 22);
    const y = Math.round(300 + 243 * Math.sin(a) - 22);
    vf += `,drawtext=fontfile=${FONT}:text='${g}':fontsize=44:fontcolor=0x96eaff:x=${x}:y=${y}`;
  });
  vf += `,drawtext=fontfile=${FONT}:text='✦':fontsize=150:fontcolor=0xbfefff:x=225:y=225`;
  // NOTE: transparent base is nullsrc + geq zeroed to a=0. nullsrc alone
  // is zero-filled YUV, which converts to opaque GREEN (0,135,0), and the
  // color source drops alpha entirely (0x00000000 still comes out a=255).
  ff(["-f", "lavfi", "-i", "nullsrc=s=600x600",
      "-vf", `format=rgba,geq=r=0:g=0:b=0:a=0,${vf.slice("format=rgba,".length)}`,
      "-frames:v", "1", A("sigil-glyphs.png")], "sigil glyphs");
  ff(["-i", A("sigil-rings.png"), "-i", A("sigil-glyphs.png"),
      "-filter_complex", "[0][1]overlay=0:0", "-frames:v", "1", A("sigil.png")], "sigil composite");
  ff(["-i", A("sigil.png"), "-vf", "format=rgba,gblur=sigma=10",
      "-frames:v", "1", A("sigil-glow.png")], "sigil glow");
}

// ---------------------------------------------------------------- chrome world
function chromeWorld() {
  // Synthwave floor: sky gradient + striped sun + perspective grid, one geq.
  // Horizon at y=820. Below it: converging verticals + log-spaced horizontals.
  const sky = "if(lt(Y,820),1,0)";
  const sun = "lt(pow(X-360,2)+pow(Y-560,2),32400)"; // r=180 at (360,560)
  const slits = `gt(mod(Y,26),9)`; // horizontal scanline gaps in the sun
  const u = "(X-360)/max(Y-820,1)"; // perspective coordinate
  const vline = "gt(abs(mod((X-360)/max(Y-820,1)*7+100,1)-0.5),0.46)";
  const hline = "gt(abs(mod(log((Y-820)/28)/log(1.45)+100,1)-0.5),0.44)";
  const grid = `gt(Y,820)*gt(${vline}+${hline},0)`;
  // Sun colour: yellow top -> magenta bottom; sky: deep violet; grid: cyan.
  const r = `if(${sun}*${slits}, 255, if(${grid}, 60, if(${sky}, 16+Y/40, 24)))`;
  const g = `if(${sun}*${slits}, 120+((Y-380)/360)*80, if(${grid}, 220, if(${sky}, 6+Y/90, 10)))`;
  const b = `if(${sun}*${slits}, 60+((Y-380)/360)*140, if(${grid}, 255, if(${sky}, 40+Y/22, 60)))`;
  const a = `if(gt(${sun}+${grid}+${sky},0),255,0)`;
  ff(["-f", "lavfi", "-i", `nullsrc=s=${W}x${H}`,
      "-vf", `format=rgba,geq=r='${r}':g='${g}':b='${b}':a='${a}'`,
      "-frames:v", "1", A("grid.png")], "synthwave grid+sun");
  // Chrome pyramid: triangle with horizontal chrome bands + bright edges.
  const tri = "gt(Y,420)*lt(Y,820)*lt(abs(X-360),(Y-420)*0.55)";
  const band = "128+95*sin(Y*0.11)";
  const edge = "lt(abs(abs(X-360)-(Y-420)*0.55),3)+lt(abs(Y-820),3)";
  // Clamp each channel with clip(): geq wraps negative values (mod 256),
  // which painted thin red lines where the left face went below zero.
  const pr = `if(${tri}, clip(${band}+if(lt(X,360),-45,35),0,255), 0)`;
  const pg = `if(${tri}, clip(${band}*0.95+if(lt(X,360),-40,30),0,255), 0)`;
  const pb = `if(${tri}, clip(${band}*1.05+if(lt(X,360),-30,45),0,255), 0)`;
  const pa = `if(gt(${tri}+${edge},0),255,0)`;
  ff(["-f", "lavfi", "-i", `nullsrc=s=${W}x${H}`,
      "-vf", `format=rgba,geq=r='${pr}':g='${pg}':b='${pb}':a='${pa}'`,
      "-frames:v", "1", A("pyramid.png")], "chrome pyramid");
  // Chrome ring (torus): band brightness varies with angle -> metallic sheen.
  const rd = "sqrt(pow(X-300,2)+pow(Y-300,2))";
  const rang = "atan2(Y-300,X-300)";
  const ringBand = `lt(abs(${rd}-250),26)`;
  const sheen = `150+105*sin(${rang}*2+0.6)`;
  ff(["-f", "lavfi", "-i", "nullsrc=s=600x600",
      "-vf", `format=rgba,geq=r='if(${ringBand},min(255,${sheen}),0)':g='if(${ringBand},min(255,${sheen}*0.96),0)':b='if(${ringBand},255,0)':a='if(${ringBand},255,0)'`,
      "-frames:v", "1", A("torus.png")], "chrome torus");
  // Portal ring: glowing cyan rings + a TRANSLUCENT inner disc (alpha 70),
  // so the nebula shows through the gate instead of a solid blue disc.
  const pd = "sqrt(pow(X-350,2)+pow(Y-350,2))";
  const portal = `lt(abs(${pd}-300),14)+lt(abs(${pd}-180),4)`;
  const disc = `lt(${pd},300)`;
  ff(["-f", "lavfi", "-i", "nullsrc=s=700x700",
      "-vf", `format=rgba,geq=r='if(gt(${portal},0),120,60)':g='if(gt(${portal},0),235,110)':b='255':a='if(gt(${portal},0),255,if(${disc},70,0))'`,
      "-frames:v", "1", A("portal.png")], "star gate portal");
  ff(["-i", A("portal.png"), "-vf", "format=rgba,gblur=sigma=18",
      "-frames:v", "1", A("portal-glow.png")], "portal glow");
  // Glass planet: side-lit disc (light from the right) + specular spot,
  // thin tilted ring passing behind it.
  const qd = "sqrt(pow(X-360,2)+pow(Y-420,2))";
  const discM = `lt(${qd},210)`;
  const ringM = `gt(abs(pow((X-360)/430,2)+pow((Y-420)/95,2)-1),0)*lt(abs(pow((X-360)/430,2)+pow((Y-420)/95,2)-1),0.12)`;
  const shade = `70+150*pow(max(0,(X-140)/580),1.6)+130*exp(-(pow(X-500,2)+pow(Y-330,2))/9000)`;
  ff(["-f", "lavfi", "-i", `nullsrc=s=${W}x${H}`,
      "-vf", `format=rgba,geq=r='if(${discM},min(255,${shade}*0.9+30),if(${ringM},200,0))':g='if(${discM},min(255,${shade}*0.55),if(${ringM},230,0))':b='if(${discM},min(255,${shade}*1.05+20),if(${ringM},255,0))':a='if(gt(${discM}+${ringM},0),255,0)'`,
      "-frames:v", "1", A("planet.png")], "glass planet");
}

function title(text, sub, size = 54) {
  // Transparent PNG with the shot's title (and optional subtitle).
  const safe = text.replace(/'/g, "\\'");
  let vf = "format=rgba";
  vf += `,drawtext=fontfile=${FONT}:text='${safe}':fontsize=${size}:fontcolor=white:borderw=2:bordercolor=0x2a0a4a:x=(w-text_w)/2:y=190:shadowcolor=0x66d9ff:shadowx=0:shadowy=0`;
  if (sub) {
    const s2 = sub.replace(/'/g, "\\'");
    vf += `,drawtext=fontfile=${FONT}:text='${s2}':fontsize=32:fontcolor=0xcfe9ff:borderw=1:bordercolor=0x2a0a4a:x=(w-text_w)/2:y=${190 + size + 24}`;
  }
  // Transparent base: nullsrc + geq zeroed (see sigil() note — nullsrc
  // alone converts to opaque green, color= drops alpha).
  ff(["-f", "lavfi", "-i", `nullsrc=s=${W}x${H}`,
      "-vf", `format=rgba,geq=r=0:g=0:b=0:a=0,${vf.slice("format=rgba,".length)}`,
      "-frames:v", "1", A(`title-${text.replace(/[^A-Z0-9]/gi, "")}.png`)], `title ${text}`);
  return A(`title-${text.replace(/[^A-Z0-9]/gi, "")}.png`);
}

// ---------------------------------------------------------------- scenes
function segment(i, inputs, filters, label) {
  // inputs: [[path, loop?], ...]; filters: filter_complex string producing [vout].
  // Every input is looped: overlay/fade/rotate filters need advancing
  // timestamps — a single still frame sits at t=0 forever, so fades on
  // unlooped overlays would never start and the layer would stay invisible.
  const args = [];
  inputs.forEach(([p]) => {
    args.push("-loop", "1", "-t", String(SCENE));
    args.push("-i", p);
  });
  args.push("-filter_complex", filters,
    "-map", "[vout]", "-c:v", "libx264", "-preset", "medium", "-crf", "19",
    "-pix_fmt", "yuv420p", "-r", String(FPS), "-t", String(SCENE), "-an", A(`seg${i}.mp4`));
  ff(args, label);
}

function pushIn(idx) {
  // Slow push-in on a looped still: upscale then crop towards the centre.
  return `[${idx}:v]scale=792:1408,crop=${W}:${H}:x='72*(1-t/${SCENE})':y='128*(1-t/${SCENE})',setsar=1,fps=${FPS}[bg];`;
}
function fadeInOut(idx, stIn = 0.8, stOut = 6.0) {
  return `[${idx}:v]format=rgba,fade=t=in:st=${stIn}:d=1:alpha=1,fade=t=out:st=${stOut}:d=1:alpha=1[txt];`;
}
function spin(idx, speed, size, label) {
  return `[${idx}:v]format=rgba,scale=${size}:${size},rotate=a='${speed}*t':c=black@0:ow=${size}:oh=${size},format=rgba[${label}];`;
}

function buildScenes() {
  const neb = A("nebula.png"), trav = A("traveller.png"), glow = A("traveller-glow.png");
  const eyes = A("eyes.png"), sig = A("sigil.png"), sigGlow = A("sigil-glow.png");
  const grid = A("grid.png"), pyr = A("pyramid.png"), torus = A("torus.png");
  const portal = A("portal.png"), portalGlow = A("portal-glow.png"), planet = A("planet.png");
  const sd = A("stars-dim.png"), sb = A("stars-bright.png");

  // S1 0.0–7.5  THE REVEAL — traveller centre frame, ring halo, title.
  segment(0, [[neb, 1], [sigGlow, 1], [sig, 1], [glow, 0], [trav, 0], [eyes, 0],
    [title("ASTRAL AGE", "A PILOT IN STAR MAGIC", 92), 0]],
    pushIn(0) +
    spin(1, 0.12, 640, 'sp1') + `[bg][sp1]overlay=(W-w)/2:180[bg2];` +
    spin(2, 0.12, 640, 'sp2') + `[bg2][sp2]overlay=(W-w)/2:180[bg3];` +
    `[3:v]format=rgba,fade=t=in:st=0.2:d=1.5:alpha=1[gl];[bg3][gl]overlay=0:0[bg4];` +
    `[4:v]format=rgba,fade=t=in:st=0.2:d=1.5:alpha=1[tv];[bg4][tv]overlay=0:0[bg5];` +
    `[5:v]format=rgba,fade=t=in:st=1.2:d=1:alpha=1[ey];[bg5][ey]overlay=0:0[bg6];` +
    fadeInOut(6, 1.6, 6.0) + `[bg6][txt]overlay=0:0,` +
    `fade=t=in:st=0:d=0.5,fade=t=out:st=7.0:d=0.5[vout]`, "scene 1 reveal");

  // S2 7.5–15  NEBULA DRIFT — clouds + twinkling stars, a faint magic
  // circle turning in the deep field, slow zoom.
  segment(1, [[neb, 1], [sd, 1], [sb, 1], [sigGlow, 1], [sig, 1],
    [title("THE STARS REMEMBER", null, 54), 0]],
    pushIn(0) +
    `[1:v]format=rgba[st1];[bg][st1]overlay=0:0:enable='lt(mod(n,60),30)'[bg2];` +
    `[2:v]format=rgba[st2];[bg2][st2]overlay=0:0:enable='gte(mod(n,60),30)'[bg3];` +
    spin(3, 0.1, 520, 'sp12') + `[bg3][sp12]overlay=(W-w)/2:480[bg4];` +
    spin(4, 0.1, 520, 'sp13') + `[bg4][sp13]overlay=(W-w)/2:480[bg5];` +
    fadeInOut(5, 1.0, 5.8) + `[bg5][txt]overlay=0:0,` +
    `fade=t=in:st=0:d=0.5,fade=t=out:st=7.0:d=0.5[vout]`, "scene 2 nebula");

  // S3 15–22.5  CHROME GEOMETRY — pyramid on the grid, spinning torus.
  segment(2, [[grid, 1], [pyr, 0], [torus, 1], [title("CHROME & LIGHT", null, 54), 0]],
    pushIn(0) +
    `[1:v]format=rgba[py];[bg][py]overlay=0:0[bg2];` +
    spin(2, -0.25, 420, 'sp3') + `[bg2][sp3]overlay=(W-w)/2:120[bg3];` +
    fadeInOut(3, 1.0, 5.8) + `[bg3][txt]overlay=0:0,` +
    `fade=t=in:st=0:d=0.5,fade=t=out:st=7.0:d=0.5[vout]`, "scene 3 chrome");

  // S4 22.5–30  THE SIGIL WAKES — big rotating sigil over the nebula.
  segment(3, [[neb, 1], [sigGlow, 1], [sig, 1], [title("THE SIGIL WAKES", null, 54), 0]],
    pushIn(0) +
    spin(1, 0.2, 720, 'sp4') + `[bg][sp4]overlay=(W-w)/2:190[bg2];` +
    spin(2, 0.2, 720, 'sp5') + `[bg2][sp5]overlay=(W-w)/2:190[bg3];` +
    fadeInOut(3, 1.0, 5.8) + `[bg3][txt]overlay=0:0,` +
    `fade=t=in:st=0:d=0.5,fade=t=out:st=7.0:d=0.5[vout]`, "scene 4 sigil");

  // S5 30–37.5  THROUGH THE GATE — traveller before the glowing portal.
  // (No separate blurred glow layer: its square bounding box showed as a
  // faint rectangle against the nebula. The translucent disc glows alone.)
  segment(4, [[neb, 1], [portal, 1], [glow, 0], [trav, 0], [eyes, 0],
    [title("THROUGH THE GATE", null, 54), 0]],
    pushIn(0) +
    spin(1, 0.08, 600, 'sp6') + `[bg][sp6]overlay=(W-w)/2:230[bg2];` +
    `[2:v]format=rgba,scale=576:1024[gl2];[bg2][gl2]overlay=72:190[bg3];` +
    `[3:v]format=rgba,scale=576:1024[tv2];[bg3][tv2]overlay=72:190[bg4];` +
    `[4:v]format=rgba,scale=576:1024[ey2];[bg4][ey2]overlay=72:190[bg5];` +
    fadeInOut(5, 1.0, 5.8) + `[bg5][txt]overlay=0:0,` +
    `fade=t=in:st=0:d=0.5,fade=t=out:st=7.0:d=0.5[vout]`, "scene 5 gate");

  // S6 37.5–45  GLASS WORLD — ringed planet over the chrome grid.
  segment(5, [[grid, 1], [planet, 0], [title("A WORLD OF GLASS STARS", null, 44), 0]],
    pushIn(0) +
    `[1:v]format=rgba[pl];[bg][pl]overlay=0:120[bg2];` +
    fadeInOut(2, 1.0, 5.8) + `[bg2][txt]overlay=0:0,` +
    `fade=t=in:st=0:d=0.5,fade=t=out:st=7.0:d=0.5[vout]`, "scene 6 planet");

  // S7 45–52.5  THE TRAVELLER REMEMBERS — close-up, sigil halo, orb bright.
  segment(6, [[neb, 1], [sigGlow, 1], [sig, 1], [glow, 0], [trav, 0], [eyes, 0],
    [title("THE TRAVELLER REMEMBERS", null, 38), 0]],
    pushIn(0) +
    spin(1, 0.12, 560, 'sp8') + `[bg][sp8]overlay=(W-w)/2:330[bg2];` +
    spin(2, 0.12, 560, 'sp9') + `[bg2][sp9]overlay=(W-w)/2:330[bg3];` +
    `[3:v]format=rgba,scale=936:1664[gl3];[bg3][gl3]overlay=-108:-160[bg4];` +
    `[4:v]format=rgba,scale=936:1664[tv3];[bg4][tv3]overlay=-108:-160[bg5];` +
    `[5:v]format=rgba,scale=936:1664[ey3];[bg5][ey3]overlay=-108:-160[bg6];` +
    fadeInOut(6, 1.0, 5.8) + `[bg6][txt]overlay=0:0,` +
    `fade=t=in:st=0:d=0.5,fade=t=out:st=7.0:d=0.5[vout]`, "scene 7 close-up");

  // S8 52.5–60  RETURN — traveller against the dawn, end card.
  segment(7, [[neb, 1], [sigGlow, 1], [sig, 1], [glow, 0], [trav, 0], [eyes, 0],
    [title("ASTRAL AGE", "PILOT · EPISODE ONE", 92), 0]],
    pushIn(0) +
    spin(1, 0.1, 600, 'sp10') + `[bg][sp10]overlay=(W-w)/2:420[bg2];` +
    spin(2, 0.1, 600, 'sp11') + `[bg2][sp11]overlay=(W-w)/2:420[bg3];` +
    `[3:v]format=rgba,fade=t=in:st=0.2:d=1.5:alpha=1[gl];[bg3][gl]overlay=0:0[bg4];` +
    `[4:v]format=rgba,fade=t=in:st=0.2:d=1.5:alpha=1[tv];[bg4][tv]overlay=0:0[bg5];` +
    `[5:v]format=rgba,fade=t=in:st=1.2:d=1:alpha=1[ey];[bg5][ey]overlay=0:0[bg6];` +
    fadeInOut(6, 1.6, 6.2) + `[bg6][txt]overlay=0:0,` +
    `fade=t=in:st=0:d=0.5,fade=t=out:st=6.8:d=0.7[vout]`, "scene 8 return");
}

// ---------------------------------------------------------------- audio
function makeAudio() {
  // Original 80s New Age pad: Am9 -> Fmaj7 -> Cmaj7 -> G, one chord per
  // 15 s, detuned sines + sub bass + slow swell + high shimmer.
  // t is seconds; chord index c = floor(t/15) in 0..3.
  const chord = (freqs) => freqs.map((f) => `0.09*sin(2*PI*${f}*t)`).join("+");
  const am = chord([110, 164.81, 196, 246.94, 329.63]);   // A2 E3 G3 B3 E4
  const fm = chord([87.31, 130.81, 164.81, 220, 261.63]); // F2 C3 E3 A3 C4
  const cm = chord([130.81, 164.81, 196, 246.94, 329.63]); // C3 E3 G3 B3 E4
  const gm = chord([98, 146.83, 196, 246.94, 293.66]);    // G2 D3 G3 B3 D4
  const pad = `(if(lt(t,15),${am},if(lt(t,30),${fm},if(lt(t,45),${cm},${gm}))))`;
  const sub = "0.10*sin(2*PI*55*t)";
  const shimmer = "0.025*sin(2*PI*880*t)*(0.5+0.5*sin(2*PI*0.25*t))";
  const swell = "(0.55+0.45*sin(2*PI*t/60))";
  const expr = `(${pad}+${sub}+${shimmer})*${swell}`;
  ff(["-f", "lavfi", "-i", `aevalsrc='${expr}':s=44100:d=60`,
      "-c:a", "pcm_s16le", A("pad.wav")], "synth pad audio");
}

// ---------------------------------------------------------------- assemble
function assemble() {
  const inputs = [];
  for (let i = 0; i < N_SCENES; i++) inputs.push("-i", A(`seg${i}.mp4`));
  const concat = Array.from({ length: N_SCENES }, (_, i) => `[${i}:v]`).join("") +
    `concat=n=${N_SCENES}:v=1:a=0[vout]`;
  ff([...inputs, "-i", A("pad.wav"), "-filter_complex", concat,
      "-map", "[vout]", "-map", `${N_SCENES}:a`,
      "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "128k", "-t", "60", "-movflags", "+faststart",
      join(ROOT, "video.mp4")], "concat + mux");
}

function makeSheet() {
  // The kit's exact commands, run from the repo root.
  const script = `set -e
cd ${JSON.stringify(ROOT)}
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 video.mp4)
for i in 0 1 2 3 4 5 6 7; do
  T=$(awk -v i=$i -v d="$D" 'BEGIN { printf "%.3f", (i + 0.5) * d / 8 }')
  ffmpeg -v error -y -ss "$T" -i video.mp4 -frames:v 1 \\
    -vf "scale=248:441:force_original_aspect_ratio=decrease,pad=248:441:(ow-iw)/2:(oh-ih)/2:black" still-$i.png
done
ffmpeg -v error -y -i still-%d.png -vf "tile=4x2:padding=4:color=black" -frames:v 1 -q:v 3 keyframes.jpg
rm -f still-*.png
ls -la video.mp4 keyframes.jpg
ffprobe -v error -show_entries stream=codec_name,width,height -show_entries format=duration,size -of default=noprint_wrappers=1 video.mp4
`;
  execFileSync("bash", ["-c", script], { stdio: "inherit" });
}

console.log("Astral Age — procedural render");
console.log("1/5 assets: nebula"); nebula();
console.log("2/5 assets: traveller + sigil"); traveller(); sigil(); chromeWorld();
console.log("3/5 scenes"); buildScenes();
console.log("4/5 audio"); makeAudio();
console.log("5/5 assemble + sheet"); assemble(); makeSheet();
console.log("DONE — video.mp4 + keyframes.jpg in", ROOT);
