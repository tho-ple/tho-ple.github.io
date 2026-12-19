// A small Game of Life world: wraps at the edges, or (for the open world) has walls where `wall` is set.
export class World {
  constructor(w, h) { this.w = w; this.h = h; const n = w * h; this.grid = new Uint8Array(n); this.next = new Uint8Array(n); this.age = new Uint8Array(n); this.fade = new Uint8Array(n); this.wall = null; this.maxAge = 0; }
  put(cells, x0, y0) { for (const [x, y] of cells) { const i = ((y + y0 + this.h) % this.h) * this.w + (x + x0 + this.w) % this.w; if (!this.wall?.[i]) { this.grid[i] = 1; this.age[i] = 0; } } }
  clear() { this.grid.fill(0); this.age.fill(0); this.fade.fill(0); }
  get alive() { let n = 0; for (const c of this.grid) n += c; return n; }
  step() {
    const { w, h, grid, next, age, fade, wall, maxAge } = this;
    for (let y = 0; y < h; y++) {
      const u = ((y + h - 1) % h) * w, m = y * w, d = ((y + 1) % h) * w;
      for (let x = 0; x < w; x++) {
        const l = (x + w - 1) % w, r = (x + 1) % w, i = m + x, was = grid[i];
        const n = grid[u + l] + grid[u + x] + grid[u + r] + grid[m + l] + grid[m + r] + grid[d + l] + grid[d + x] + grid[d + r];
        let live = n === 3 || (was && n === 2) ? 1 : 0;
        if (live && (wall?.[i] || (maxAge && age[i] >= maxAge))) live = 0;
        next[i] = live;
        if (live) { age[i] = was ? Math.min(age[i] + 1, 250) : 0; fade[i] = 0; }
        else { fade[i] = was ? 6 : fade[i] && fade[i] - 1; age[i] = 0; }
      }
    }
    this.grid = next; this.next = grid;
  }
}

// 5×5 letters for the title
const FONT = { A: '01110100011111110001 10001', B: '11110100011111010001 11110', C: '01111100001000010000 01111', D: '11110100011000110001 11110', E: '11111100001111010000 11111', F: '11111100001111010000 10000', G: '01111100001001110001 01111', H: '10001100011111110001 10001', I: '11111001000010000100 11111', J: '00111000100001010010 01100', K: '10001100101110010010 10001', L: '10000100001000010000 11111', M: '10001110111010110001 10001', N: '10001110011010110011 10001', O: '01110100011000110001 01110', P: '11110100011111010000 10000', Q: '01110100011010110010 01101', R: '11110100011111010010 10001', S: '01111100000111000001 11110', T: '11111001000010000100 00100', U: '10001100011000110001 01110', V: '10001100011000101010 00100', W: '10001100011010111011 10001', X: '10001010100010001010 10001', Y: '10001010100010000100 00100', Z: '11111000100010001000 11111' };
export function letters(text) {
  const cells = []; let x = 0;
  for (const c of text.toUpperCase()) {
    const g = FONT[c]?.replace(' ', '');
    if (!g) { x += 3; continue; }
    const narrow = c === 'I' ? [1, 3] : [0, 4];
    for (let i = 0; i < 25; i++) if (g[i] === '1' && i % 5 >= narrow[0] && i % 5 <= narrow[1]) cells.push([x + i % 5 - narrow[0], (i / 5) | 0]);
    x += narrow[1] - narrow[0] + 2;
  }
  return { cells, w: x - 1, h: 5 };
}
