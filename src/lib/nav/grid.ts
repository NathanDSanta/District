/**
 * Walkable-floor grid and path finding.
 *
 * The house and garden are rasterised into small cells; walls and furniture
 * mark cells as blocked (grown by a person's radius, so paths keep clear of
 * corners). Paths are found with A* and then straightened, so people walk in
 * natural lines instead of zig-zagging from cell to cell.
 */

export interface Point {
  x: number;
  z: number;
}

export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

const SQRT2 = Math.SQRT2;

export class NavGrid {
  readonly cols: number;
  readonly rows: number;
  readonly blocked: Uint8Array;

  constructor(
    readonly bounds: Rect,
    readonly cell = 0.2,
  ) {
    this.cols = Math.ceil((bounds.x1 - bounds.x0) / cell);
    this.rows = Math.ceil((bounds.z1 - bounds.z0) / cell);
    this.blocked = new Uint8Array(this.cols * this.rows);
  }

  col(x: number): number {
    return Math.floor((x - this.bounds.x0) / this.cell);
  }

  row(z: number): number {
    return Math.floor((z - this.bounds.z0) / this.cell);
  }

  centre(c: number, r: number): Point {
    return { x: this.bounds.x0 + (c + 0.5) * this.cell, z: this.bounds.z0 + (r + 0.5) * this.cell };
  }

  private inside(c: number, r: number): boolean {
    return c >= 0 && r >= 0 && c < this.cols && r < this.rows;
  }

  /** Marks a rectangle as blocked, grown by `pad` on every side. */
  blockRect(rect: Rect, pad = 0): void {
    const c0 = Math.max(0, this.col(rect.x0 - pad));
    const c1 = Math.min(this.cols - 1, this.col(rect.x1 + pad));
    const r0 = Math.max(0, this.row(rect.z0 - pad));
    const r1 = Math.min(this.rows - 1, this.row(rect.z1 + pad));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) this.blocked[r * this.cols + c] = 1;
  }

  isFreeCell(c: number, r: number): boolean {
    return this.inside(c, r) && this.blocked[r * this.cols + c] === 0;
  }

  isFree(p: Point): boolean {
    return this.isFreeCell(this.col(p.x), this.row(p.z));
  }

  /** The closest free point to p, searching outwards ring by ring. */
  nearestFree(p: Point, maxRings = 25): Point | null {
    const c0 = this.col(p.x);
    const r0 = this.row(p.z);
    if (this.isFreeCell(c0, r0)) return p;
    for (let ring = 1; ring <= maxRings; ring++) {
      let best: Point | null = null;
      let bestD = Infinity;
      for (let dr = -ring; dr <= ring; dr++) {
        for (let dc = -ring; dc <= ring; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue;
          if (!this.isFreeCell(c0 + dc, r0 + dr)) continue;
          const q = this.centre(c0 + dc, r0 + dr);
          const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
          if (d < bestD) {
            bestD = d;
            best = q;
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  /** True if a straight walk from a to b crosses only free cells. */
  clearLine(a: Point, b: Point): boolean {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(d / (this.cell * 0.4)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (!this.isFree({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })) return false;
    }
    return true;
  }

  /**
   * Shortest path from a to b as a list of points (a excluded, b included),
   * or null if b can't be reached. Both ends are snapped to free cells.
   */
  findPath(from: Point, to: Point): Point[] | null {
    const a = this.nearestFree(from);
    const b = this.nearestFree(to);
    if (!a || !b) return null;
    const start = this.row(a.z) * this.cols + this.col(a.x);
    const goal = this.row(b.z) * this.cols + this.col(b.x);
    if (start === goal) return [to];

    const n = this.cols * this.rows;
    const g = new Float32Array(n).fill(Infinity);
    const came = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const heap = new MinHeap();
    const gc = goal % this.cols;
    const gr = Math.floor(goal / this.cols);
    const h = (i: number) => {
      const dc = Math.abs((i % this.cols) - gc);
      const dr = Math.abs(Math.floor(i / this.cols) - gr);
      return Math.max(dc, dr) + (SQRT2 - 1) * Math.min(dc, dr);
    };
    g[start] = 0;
    heap.push(start, h(start));
    while (heap.size > 0) {
      const cur = heap.pop();
      if (cur === goal) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cc = cur % this.cols;
      const cr = Math.floor(cur / this.cols);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nc = cc + dc;
          const nr = cr + dr;
          if (!this.isFreeCell(nc, nr)) continue;
          // No cutting corners diagonally past a blocked cell.
          if (dr && dc && (!this.isFreeCell(cc + dc, cr) || !this.isFreeCell(cc, cr + dr))) continue;
          const ni = nr * this.cols + nc;
          if (closed[ni]) continue;
          const cost = g[cur] + (dr && dc ? SQRT2 : 1);
          if (cost < g[ni]) {
            g[ni] = cost;
            came[ni] = cur;
            heap.push(ni, cost + h(ni));
          }
        }
      }
    }
    if (came[goal] === -1) return null;

    const cells: Point[] = [];
    for (let i = goal; i !== start; i = came[i]) cells.push(this.centre(i % this.cols, Math.floor(i / this.cols)));
    cells.reverse();
    cells[cells.length - 1] = this.isFree(to) ? to : b;
    return this.smooth(from, cells);
  }

  /** Drops waypoints that can be skipped by walking straight. */
  private smooth(from: Point, path: Point[]): Point[] {
    const out: Point[] = [];
    let anchor = from;
    let i = 0;
    while (i < path.length) {
      let j = path.length - 1;
      while (j > i && !this.clearLine(anchor, path[j])) j--;
      out.push(path[j]);
      anchor = path[j];
      i = j + 1;
    }
    return out;
  }

  /** A random free point inside `area` (or anywhere), or null. */
  randomFree(random: () => number, area: Rect = this.bounds, tries = 60): Point | null {
    for (let t = 0; t < tries; t++) {
      const p = { x: area.x0 + random() * (area.x1 - area.x0), z: area.z0 + random() * (area.z1 - area.z0) };
      if (this.isFree(p)) return p;
    }
    return null;
  }
}

/** Binary min-heap of cell indices keyed by priority. */
class MinHeap {
  private readonly items: number[] = [];
  private readonly keys: number[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: number, key: number): void {
    this.items.push(item);
    this.keys.push(key);
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p] <= this.keys[i]) break;
      this.swap(i, p);
      i = p;
    }
  }

  pop(): number {
    const top = this.items[0];
    const lastItem = this.items.pop()!;
    const lastKey = this.keys.pop()!;
    if (this.items.length > 0) {
      this.items[0] = lastItem;
      this.keys[0] = lastKey;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < this.items.length && this.keys[l] < this.keys[m]) m = l;
        if (r < this.items.length && this.keys[r] < this.keys[m]) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }

  private swap(a: number, b: number): void {
    [this.items[a], this.items[b]] = [this.items[b], this.items[a]];
    [this.keys[a], this.keys[b]] = [this.keys[b], this.keys[a]];
  }
}
