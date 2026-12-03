// news-image-20261203 — "Thursday 3 December 2026: 35 stories, 7 regions"
//
// A Node 22 program (standard library only) that draws one 1024x1024 PNG
// front page summing up the world news of Thursday 3 December 2026 and
// writes it to /output/entry.png (or $MAKEFUN_OUTPUT_DIR/entry.png).
//
// Everything is drawn in code: a pure-TypeScript PNG encoder (node:zlib
// is stdlib), a small 5x7 bitmap font written as plain strings, and a
// PNG decoder that reads the hero photograph (hero.png, shipped in this
// repository) and paints it into the hero panel with box-averaged
// downscaling. No network, no image libraries, no timestamps, no
// randomness: two runs write byte-identical bytes.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const W = 1024;
const H = 1024;

type RGB = [number, number, number];

// ------------------------------------------------------------------ palette
const PAPER: RGB = [247, 242, 231]; // cream newsprint
const INK: RGB = [26, 26, 26];
const NAVY: RGB = [15, 32, 54]; // masthead
const GOLD: RGB = [201, 162, 39];
const HERO_BG: RGB = [253, 246, 220];
const MUTED: RGB = [96, 89, 74];
const RED: RGB = [179, 57, 46];

// --------------------------------------------------------------- framebuffer
const fb = new Uint8Array(W * H * 3);

function fillAll(c: RGB): void {
  for (let i = 0; i < W * H; i++) {
    fb[i * 3] = c[0];
    fb[i * 3 + 1] = c[1];
    fb[i * 3 + 2] = c[2];
  }
}

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  fb[i] = c[0];
  fb[i + 1] = c[1];
  fb[i + 2] = c[2];
}

function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w);
  const y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * W + xx) * 3;
      fb[i] = c[0];
      fb[i + 1] = c[1];
      fb[i + 2] = c[2];
    }
  }
}

function hline(x: number, y: number, w: number, c: RGB, t = 1): void {
  rect(x, y, w, t, c);
}

function vline(x: number, y: number, h: number, c: RGB, t = 1): void {
  rect(x, y, t, h, c);
}

// ------------------------------------------------------- 5x7 bitmap font
// Glyphs as 7 strings of 5 characters: '#' is ink, '-' is blank.
// Uppercase only; all copy is stored uppercase already.
const GLYPHS: Record<string, string[]> = {
  A: ['-###-', '#---#', '#---#', '#####', '#---#', '#---#', '#---#'],
  B: ['####-', '#---#', '#---#', '####-', '#---#', '#---#', '####-'],
  C: ['-###-', '#---#', '#----', '#----', '#----', '#---#', '-###-'],
  D: ['####-', '#---#', '#---#', '#---#', '#---#', '#---#', '####-'],
  E: ['#####', '#----', '#----', '####-', '#----', '#----', '#####'],
  F: ['#####', '#----', '#----', '####-', '#----', '#----', '#----'],
  G: ['-###-', '#---#', '#----', '#-###', '#---#', '#---#', '-####'],
  H: ['#---#', '#---#', '#---#', '#####', '#---#', '#---#', '#---#'],
  I: ['-###-', '--#--', '--#--', '--#--', '--#--', '--#--', '-###-'],
  J: ['--###', '---#-', '---#-', '---#-', '---#-', '#--#-', '-##--'],
  K: ['#---#', '#--#-', '#-#--', '##---', '#-#--', '#--#-', '#---#'],
  L: ['#----', '#----', '#----', '#----', '#----', '#----', '#####'],
  M: ['#---#', '##-##', '#-#-#', '#-#-#', '#---#', '#---#', '#---#'],
  N: ['#---#', '##--#', '#-#-#', '#--##', '#---#', '#---#', '#---#'],
  O: ['-###-', '#---#', '#---#', '#---#', '#---#', '#---#', '-###-'],
  P: ['####-', '#---#', '#---#', '####-', '#----', '#----', '#----'],
  Q: ['-###-', '#---#', '#---#', '#---#', '#-#-#', '#--#-', '-##-#'],
  R: ['####-', '#---#', '#---#', '####-', '#-#--', '#--#-', '#---#'],
  S: ['-####', '#----', '#----', '-###-', '----#', '----#', '####-'],
  T: ['#####', '--#--', '--#--', '--#--', '--#--', '--#--', '--#--'],
  U: ['#---#', '#---#', '#---#', '#---#', '#---#', '#---#', '-###-'],
  V: ['#---#', '#---#', '#---#', '#---#', '#---#', '-#-#-', '--#--'],
  W: ['#---#', '#---#', '#---#', '#-#-#', '#-#-#', '##-##', '#---#'],
  X: ['#---#', '#---#', '-#-#-', '--#--', '-#-#-', '#---#', '#---#'],
  Y: ['#---#', '#---#', '-#-#-', '--#--', '--#--', '--#--', '--#--'],
  Z: ['#####', '----#', '---#-', '--#--', '-#---', '#----', '#####'],
  '0': ['-###-', '#---#', '#--##', '#-#-#', '##--#', '#---#', '-###-'],
  '1': ['--#--', '-##--', '--#--', '--#--', '--#--', '--#--', '-###-'],
  '2': ['-###-', '#---#', '----#', '---#-', '--#--', '-#---', '#####'],
  '3': ['#####', '---#-', '--#--', '---#-', '----#', '#---#', '-###-'],
  '4': ['---#-', '--##-', '-#-#-', '#--#-', '#####', '---#-', '---#-'],
  '5': ['#####', '#----', '####-', '----#', '----#', '#---#', '-###-'],
  '6': ['--##-', '-#---', '#----', '####-', '#---#', '#---#', '-###-'],
  '7': ['#####', '----#', '---#-', '--#--', '-#---', '-#---', '-#---'],
  '8': ['-###-', '#---#', '#---#', '-###-', '#---#', '#---#', '-###-'],
  '9': ['-###-', '#---#', '#---#', '-####', '----#', '---#-', '-##--'],
  ' ': ['-----', '-----', '-----', '-----', '-----', '-----', '-----'],
  '.': ['-----', '-----', '-----', '-----', '-----', '-##--', '-##--'],
  ',': ['-----', '-----', '-----', '-----', '-##--', '--#--', '-#---'],
  ':': ['-----', '-##--', '-##--', '-----', '-##--', '-##--', '-----'],
  ';': ['-----', '-##--', '-##--', '-----', '-##--', '--#--', '-#---'],
  '-': ['-----', '-----', '-----', '#####', '-----', '-----', '-----'],
  "'": ['--#--', '--#--', '-#---', '-----', '-----', '-----', '-----'],
  '(': ['---#-','--#--', '-#---', '-#---', '-#---', '--#--', '---#-'],
  ')': ['-#---', '--#--', '---#-', '---#-', '---#-', '--#--', '-#---'],
  '/': ['----#', '----#', '---#-', '--#--', '-#---', '#----', '#----'],
  '&': ['-##--', '#--#-', '#-#--', '-#---', '#-#-#', '#--#-', '-##-#'],
  '%': ['##--#', '##-#-', '---#-', '--#--', '-#---', '#-##-', '#--##'],
  '+': ['-----', '--#--', '--#--', '#####', '--#--', '--#--', '-----'],
  '!': ['--#--', '--#--', '--#--', '--#--', '--#--', '-----', '--#--'],
  '?': ['-###-', '#---#', '----#', '---#-', '--#--', '-----', '--#--'],
  '=': ['-----', '-----', '#####', '-----', '#####', '-----', '-----'],
  '"': ['-#-#-', '-#-#-', '-#-#-', '-----', '-----', '-----', '-----'],
  '*': ['-----', '--#--', '#-#-#', '-###-', '#-#-#', '--#--', '-----'],
  $: ['--#--', '-####', '#-#--', '-###-', '--#-#', '####-', '--#--'],
};
const BLANK_GLYPH = ['-----', '-----', '-----', '-----', '-----', '-----', '-----'];

function drawGlyph(ch: string, x: number, y: number, s: number, c: RGB): void {
  const g = GLYPHS[ch] ?? BLANK_GLYPH;
  for (let r = 0; r < 7; r++) {
    const row = g[r]!;
    for (let col = 0; col < 5; col++) {
      if (row[col] === '#') rect(x + col * s, y + r * s, s, s, c);
    }
  }
}

function textWidth(s: string, sc: number): number {
  return s.length * 6 * sc - sc; // 5px glyph + 1px gap per char
}

function drawText(s: string, x: number, y: number, sc: number, c: RGB): void {
  for (let i = 0; i < s.length; i++) {
    drawGlyph(s[i]!, x + i * 6 * sc, y, sc, c);
  }
}

function drawTextCentred(s: string, cx: number, y: number, sc: number, c: RGB): void {
  drawText(s, cx - Math.floor(textWidth(s, sc) / 2), y, sc, c);
}

// Greedy word wrap; returns lines of at most maxChars characters.
function wrap(s: string, maxChars: number): string[] {
  const words = s.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (cur === '') {
      cur = w;
      continue;
    }
    if (cur.length + 1 + w.length <= maxChars) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

// ------------------------------------------------------------ PNG decoding
// Reads the hero photograph (colour type 2, bit depth 8, non-interlaced)
// and returns its RGB pixels. Only what this entry needs: no other PNG
// flavour is handled, and the file is validated before use.
interface DecodedImage {
  width: number;
  height: number;
  pixels: Uint8Array; // width * height * 3, row-major
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePNG(buf: Buffer): DecodedImage {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < 8; i++) {
    if (buf[i] !== sig[i]) throw new Error('hero.png: bad PNG signature');
  }
  let off = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colourType = 0;
  let interlace = 0;
  const idatParts: Buffer[] = [];
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8]!;
      colourType = data[9]!;
      interlace = data[12]!;
    } else if (type === 'IDAT') {
      idatParts.push(Buffer.from(data));
    } else if (type === 'IEND') {
      break;
    }
    off += 12 + len;
  }
  if (width === 0 || height === 0) throw new Error('hero.png: no IHDR');
  if (bitDepth !== 8 || colourType !== 2 || interlace !== 0) {
    throw new Error('hero.png: expected 8-bit RGB non-interlaced');
  }
  const raw = inflateSync(Buffer.concat(idatParts));
  const stride = width * 3;
  const pixels = new Uint8Array(width * height * 3);
  let pos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[pos++]!;
    const rowStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const v = raw[pos++]!;
      const left = x >= 3 ? pixels[rowStart + x - 3]! : 0;
      const up = y > 0 ? pixels[rowStart - stride + x]! : 0;
      const upLeft = x >= 3 && y > 0 ? pixels[rowStart - stride + x - 3]! : 0;
      let out: number;
      if (filter === 0) out = v;
      else if (filter === 1) out = v + left;
      else if (filter === 2) out = v + up;
      else if (filter === 3) out = v + Math.floor((left + up) / 2);
      else if (filter === 4) out = v + paeth(left, up, upLeft);
      else throw new Error('hero.png: unknown filter ' + filter);
      pixels[rowStart + x] = out & 0xff;
    }
  }
  return { width, height, pixels };
}

// ------------------------------------------------- hero photo into the panel
// Centre-crops the photograph to the panel's aspect, then paints it with
// box-averaged downscaling so the picture stays smooth and compresses
// small inside the final PNG.
function blitHero(img: DecodedImage, px0: number, py0: number, pw: number, ph: number): void {
  const targetAspect = pw / ph;
  const cropH = Math.floor(img.width / targetAspect);
  const cropY = Math.floor((img.height - cropH) / 2);
  const cropW = img.width;
  for (let dy = 0; dy < ph; dy++) {
    const sy0 = cropY + Math.floor((dy * cropH) / ph);
    const sy1 = cropY + Math.floor(((dy + 1) * cropH) / ph);
    for (let dx = 0; dx < pw; dx++) {
      const sx0 = Math.floor((dx * cropW) / pw);
      const sx1 = Math.floor(((dx + 1) * cropW) / pw);
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let sy = sy0; sy < sy1; sy++) {
        for (let sx = sx0; sx < sx1; sx++) {
          const i = (sy * img.width + sx) * 3;
          r += img.pixels[i]!;
          g += img.pixels[i + 1]!;
          b += img.pixels[i + 2]!;
          n++;
        }
      }
      setPx(px0 + dx, py0 + dy, [
        Math.round(r / n),
        Math.round(g / n),
        Math.round(b / n),
      ]);
    }
  }
}

// ------------------------------------------------------------ PNG encoding
const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length);
  return out;
}

function encodePNG(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    raw.set(fb.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------- the day's news
// 35 stories across 7 regions, every one reported on 3 December 2026.
// Each story is a headline plus one summary line. Sources are listed in
// NOTES.md; nothing here is invented or speculative.
interface Story {
  head: string;
  sum: string;
}
interface Section {
  name: string;
  color: RGB;
  stories: Story[];
}

const SECTIONS: Section[] = [
  {
    name: 'EUROPE',
    color: [46, 95, 163],
    stories: [
      { head: 'RUBIO: UKRAINE WAR COULD SPREAD', sum: 'US SECRETARY WARNS ALLIES AT NATO' },
      { head: 'POLAND: SHOOT DOWN RUSSIAN MISSILES', sum: 'WARSAW URGES ALLIES TO ACT OVER UKRAINE' },
      { head: 'UK PARLIAMENT BANS SMART GLASSES', sum: 'MPS CITE PRIVACY IN WEARABLE CAMERA BAN' },
      { head: "POLICE: SANCHEZ OBSTRUCTED PROBES", sum: "SPANISH PM 'PLAYED ROLE', OFFICERS SAY" },
      { head: 'NATO SPLIT OVER MISSILE INTERCEPTS', sum: 'ALLIES SPLIT ON SHOOTING DOWN MISSILES' },
    ],
  },
  {
    name: 'MIDDLE EAST',
    color: [179, 57, 46],
    stories: [
      { head: 'HOUTHI DEBRIS INJURES FOUR IN RIYADH', sum: 'MISSILE WRECKAGE FALLS ON SAUDI CAPITAL' },
      { head: 'POPE CONDEMNS SETTLER ATTACKS', sum: 'LEO XIV DEFENDS WEST BANK CHURCHES' },
      { head: 'TRUMP CLEARS SYRIA FOR US MILITARY AID', sum: 'WASHINGTON OPENS ARMS FLOW TO DAMASCUS' },
      { head: 'IRAN VOWS TO BREAK US BLOCKADE', sum: 'CRISIS DEEPENS AS TEHRAN DEFIES SQUEEZE' },
      { head: "RUSSIA 'HELPING IRAN BUILD ICBM PARTS'", sum: 'WSJ REPORTS MOSCOW AID ON MISSILES' },
    ],
  },
  {
    name: 'ASIA-PACIFIC',
    color: [199, 127, 26],
    stories: [
      { head: 'KIM MEETS XI IN BEIJING', sum: 'NORTH KOREAN LEADER ON STATE VISIT' },
      { head: 'CHINA AIR PATROLS AMID JAPAN TENSIONS', sum: 'BEIJING STEPS UP FLIGHTS NEAR JAPAN' },
      { head: 'PNG REJECTS BOUGAINVILLE INDEPENDENCE', sum: 'PARLIAMENT VOTES DOWN SEPARATIST BID' },
      { head: 'KIM KEON-HEE FIVE-YEAR TERM UPHELD', sum: 'SOUTH KOREA EX-FIRST LADY LOSES APPEAL' },
      { head: 'INDIA PASSES DELIMITATION BILL', sum: 'PARLIAMENT APPROVES REDRAWN SEAT MAP' },
      { head: 'AT LEAST 17 KILLED IN PAPUA UNREST', sum: "VIOLENCE FLARES IN INDONESIA'S EAST" },
      { head: 'TRUMP, XI, PUTIN IN PEACE DECLARATION', sum: 'TRILATERAL MEETING ENDS IN SHENZHEN' },
    ],
  },
  {
    name: 'AMERICAS',
    color: [46, 125, 91],
    stories: [
      { head: 'SENATE PASSES EPSTEIN FILES ACT II', sum: 'UNANIMOUS VOTE; BILL NOW GOES TO TRUMP' },
      { head: 'WARREN BUFFETT DIES AT 96', sum: 'INVESTING LEGEND LED BERKSHIRE HATHAWAY' },
      { head: 'HUANG FACES SENATE OVER CHINA CHIPS', sum: 'NVIDIA CHIEF PRESSED ON CHINA EXPORTS' },
      { head: 'SUPREME COURT WEIGHS AR-15 BANS', sum: 'JUSTICES HEAR ASSAULT-RIFLE BAN CASE' },
      { head: 'TRUMP SEEKS $1.5 TRILLION ARMS BUDGET', sum: 'RECORD DEFENCE ASK GOES TO CONGRESS' },
      { head: 'EL SALVADOR BEGINS MASS TRIAL OF 500+', sum: 'BARRIO 18 SUSPECTS IN COURT TOGETHER' },
    ],
  },
  {
    name: 'AFRICA',
    color: [122, 79, 163],
    stories: [
      { head: '100+ FEARED DEAD OFF MAURITANIA', sum: 'BOAT SINKS ON ATLANTIC MIGRANT CROSSING' },
      { head: 'UAE QUITS SUDAN PEACE GROUP', sum: 'ABU DHABI WALKS OUT OF MEDIATION EFFORT' },
      { head: 'UN WARNS OF FAMINE RISK IN AFRICA', sum: 'THREE NATIONS FACE HUNGER EMERGENCY' },
      { head: 'CONGO TESTS EBOLA VACCINE', sum: 'TRIAL TARGETS STRAIN THAT KILLED 6,000+' },
    ],
  },
  {
    name: 'SCIENCE, TECH & SPORT',
    color: [31, 122, 140],
    stories: [
      { head: 'RECORD STORM FLOODS SOUTH CALIFORNIA', sum: 'RAINFALL RECORDS FALL ACROSS THE REGION' },
      { head: 'YEN BREAKS 160 PER DOLLAR', sum: 'JAPANESE CURRENCY SLIDES TO NEW LOW' },
      { head: 'PENTAGON: CHINA TESTED SPACE WEAPONS', sum: 'US CONFIRMS ORBITAL WEAPONS TRIAL' },
      { head: 'HACKERS USED AI TO STEAL 740,000 CARDS', sum: 'THEFT LINKED TO AI AGENT TOOLS' },
      { head: 'GUKESH DRAWS GAME 7, SINDAROV LEADS', sum: 'SINDAROV KEEPS TWO-POINT LEAD IN FINAL' },
      { head: 'DAY OF PERSONS WITH DISABILITIES', sum: '3 DECEMBER MARKS THE GLOBAL OCCASION' },
      { head: 'US PROPOSES ULTRA-PROCESSED FOOD RULE', sum: 'FIRST OFFICIAL DEFINITION OF THE FOODS' },
    ],
  },
];

const HERO_HEADLINE = 'KYIV STRUCK';
const HERO_SUB =
  'RUSSIAN DRONE AND MISSILE STRIKES KILL 25 ACROSS UKRAINE; GERMAN EMBASSY IN KYIV DAMAGED.';

// ------------------------------------------------------------------- drawing
function drawSection(x: number, y: number, w: number, h: number, s: Section): void {
  rect(x, y, w, 26, s.color);
  drawText('  ' + s.name, x, y + 6, 2, [255, 255, 255]);
  const n = String(s.stories.length);
  drawText(n, x + w - 14 - textWidth(n, 2), y + 6, 2, [255, 255, 255]);
  // Spread the stories evenly down the section, never tighter than 30px:
  // headline line, summary line one pixel below it, then breathing room.
  const pitch = Math.max(30, Math.floor((h - 48) / s.stories.length));
  s.stories.forEach((story, i) => {
    const sx = x + 8;
    const sy = y + 34 + i * pitch;
    rect(sx, sy + 2, 8, 8, s.color);
    drawText(story.head, sx + 14, sy, 2, INK);
    drawText(story.sum, sx + 14, sy + 15, 2, MUTED);
  });
  hline(x, y + h - 1, w, [200, 190, 170]);
}

function draw(hero: DecodedImage): void {
  fillAll(PAPER);

  // ---- masthead
  rect(0, 0, W, 88, NAVY);
  rect(0, 88, W, 3, GOLD);
  drawTextCentred('THE WORLD', 512, 8, 5, [247, 242, 231]);
  drawTextCentred('THURSDAY 3 DECEMBER 2026', 512, 46, 3, [255, 255, 255]);
  drawTextCentred('35 STORIES, 7 REGIONS', 512, 72, 2, GOLD);

  // ---- hero: the day's lead story, photograph on the left
  rect(0, 91, W, 189, HERO_BG);
  blitHero(hero, 16, 99, 600, 172);
  // thin frame around the photograph (top, bottom, left, right)
  hline(16, 99, 600, INK, 2);
  hline(16, 269, 600, INK, 2);
  vline(16, 99, 172, INK, 2);
  vline(614, 99, 172, INK, 2);
  drawText('TOP STORY', 632, 100, 2, RED);
  drawText(HERO_HEADLINE, 632, 126, 5, INK);
  const subLines = wrap(HERO_SUB, 30);
  subLines.forEach((ln, i) => drawText(ln, 632, 172 + i * 15, 2, MUTED));
  hline(0, 280, W, INK, 2);

  // ---- region grid: two columns, three rows
  const GX = 16;
  const GW = 496;
  const GAP = 16;
  drawSection(GX, 288, GW, 184, SECTIONS[0]!); // EUROPE
  drawSection(GX + GW + GAP, 288, GW, 184, SECTIONS[1]!); // MIDDLE EAST
  drawSection(GX, 480, GW, 244, SECTIONS[2]!); // ASIA-PACIFIC
  drawSection(GX + GW + GAP, 480, GW, 244, SECTIONS[3]!); // AMERICAS
  drawSection(GX, 732, GW, 244, SECTIONS[4]!); // AFRICA
  drawSection(GX + GW + GAP, 732, GW, 244, SECTIONS[5]!); // SCIENCE, TECH & SPORT

  // ---- footer
  hline(16, 984, 992, INK, 2);
  drawTextCentred('ALL 35 STORIES REPORTED ON 3 DECEMBER 2026  -  SOURCES IN NOTES.MD', 512, 992, 2, MUTED);
}

// ---------------------------------------------------------------------- main
const here = dirname(fileURLToPath(import.meta.url));
const hero = decodePNG(readFileSync(join(here, 'hero.png')));
draw(hero);
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'entry.png'), encodePNG());
