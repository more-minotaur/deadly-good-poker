/* Poker core: cards, hand evaluator, betting rules, opponents and coach.
   It is one function with no outside references, so the page can also run it inside a
   Web Worker (built from PokerCore.toString()) and Node can load it for tests. */
function PokerCore() {
'use strict';
const RS = '23456789TJQKA', SS = 'cdhs';
const BB = 10, SB = 5, START = 1000, N = 9;
const RNAME = ['Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Jack','Queen','King','Ace'];
const plural = r => r === 4 ? 'Sixes' : RNAME[r] + 's';
const cs = c => RS[c >> 2] + SS[c & 3];
const parseCard = s => RS.indexOf(s[0]) * 4 + SS.indexOf(s[1]);

/* ---------- random numbers ---------- */
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function hashU(a, b) { // a repeatable uniform number for (a, b)
  let h = Math.imul(a ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul(b + 0x7F4A7C15 | 0, 0xC2B2AE35);
  h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const sg = x => x > 30 ? 1 : x < -30 ? 0 : 1 / (1 + Math.exp(-x));

/* ---------- hand evaluator (works on one 13-bit rank mask per suit) ---------- */
const BITS = new Uint8Array(8192), HI = new Int8Array(8192), STR = new Uint8Array(8192), SOUT = new Uint8Array(8192);
const T2 = new Uint16Array(8192), T3 = new Uint16Array(8192), T5 = new Uint16Array(8192);
const topk = (m, k) => { let o = 0; for (let r = 12; r >= 0 && k; r--) if (m >> r & 1) { o |= 1 << r; k--; } return o; };
for (let m = 0; m < 8192; m++) {
  let b = 0; for (let r = 0; r < 13; r++) b += m >> r & 1;
  BITS[m] = b; HI[m] = m ? 31 - Math.clz32(m) : -1;
  for (let t = 12; t >= 4; t--) if ((m >> (t - 4) & 31) === 31) { STR[m] = t; break; }
  if (!STR[m] && (m & 0x100F) === 0x100F) STR[m] = 3;
  T2[m] = topk(m, 2); T3[m] = topk(m, 3); T5[m] = topk(m, 5);
}
for (let m = 0; m < 8192; m++) { let n = 0; for (let r = 0; r < 13; r++) if (!(m >> r & 1) && STR[m | 1 << r] > STR[m]) n++; SOUT[m] = n; }

function ev(a, b, c, d) {
  const r = a | b | c | d;
  const f = BITS[a] > 4 ? a : BITS[b] > 4 ? b : BITS[c] > 4 ? c : BITS[d] > 4 ? d : 0;
  if (f && STR[f]) return 8 << 20 | STR[f];
  const q = a & b & c & d;
  if (q) { const h = HI[q]; return 7 << 20 | h << 4 | (HI[r ^ 1 << h] + 1); }
  const x = a ^ b ^ c ^ d, P = r ^ x, T = x & (a & b | c & d);
  if (T) { const t = HI[T], rest = T ^ 1 << t | P; if (rest) return 6 << 20 | t << 4 | HI[rest]; }
  if (f) return 5 << 20 | T5[f];
  if (STR[r]) return 4 << 20 | STR[r];
  if (T) { const t = HI[T]; return 3 << 20 | t << 13 | T2[r ^ 1 << t]; }
  if (P) {
    const p = HI[P], P2 = P ^ 1 << p;
    if (P2) { const s = HI[P2]; return 2 << 20 | p << 8 | s << 4 | (HI[r ^ 1 << p ^ 1 << s] + 1); }
    return 1 << 20 | p << 13 | T3[r ^ 1 << p];
  }
  return T5[r];
}
const M = new Uint16Array(4);
function evalCards(cards) {
  M[0] = M[1] = M[2] = M[3] = 0;
  for (const c of cards) M[c & 3] |= 1 << (c >> 2);
  return ev(M[0], M[1], M[2], M[3]);
}
function handName(cards) {
  const v = evalCards(cards), t = v >> 20;
  switch (t) {
    case 8: return (v & 15) === 12 ? 'Royal flush' : 'Straight flush';
    case 7: return 'Four ' + plural(v >> 4 & 15);
    case 6: return 'Full house, ' + plural(v >> 4 & 15) + ' over ' + plural(v & 15);
    case 5: return 'Flush, ' + RNAME[HI[v & 8191]] + ' high';
    case 4: return 'Straight to the ' + RNAME[v & 15];
    case 3: return 'Three ' + plural(v >> 13 & 15);
    case 2: return 'Two pair, ' + plural(v >> 8 & 15) + ' and ' + plural(v >> 4 & 15);
    case 1: return 'Pair of ' + plural(v >> 13 & 15);
  }
  return RNAME[HI[v]] + ' high';
}

/* ---------- the 1,326 two-card combos and the 169 starting hands ---------- */
const NC = 1326, C1 = new Uint8Array(NC), C2 = new Uint8Array(NC), CM = new Uint16Array(NC * 4), CLS = new Uint8Array(NC);
const comboId = (a, b) => a > b ? a * (a - 1) / 2 + b : b * (b - 1) / 2 + a;
// class index: row*13+col on the usual grid, aces first, suited above the diagonal
const clsOf = (a, b) => { let h = 12 - Math.max(a >> 2, b >> 2), l = 12 - Math.min(a >> 2, b >> 2); return (a & 3) === (b & 3) ? h * 13 + l : l * 13 + h; };
for (let a = 1; a < 52; a++) for (let b = 0; b < a; b++) {
  const i = comboId(a, b); C1[i] = a; C2[i] = b; CLS[i] = clsOf(a, b);
  CM[i * 4 + (a & 3)] |= 1 << (a >> 2); CM[i * 4 + (b & 3)] |= 1 << (b >> 2);
}
const clsName = k => { const r = k / 13 | 0, c = k % 13; return r === c ? RS[12 - r] + RS[12 - r] : r < c ? RS[12 - r] + RS[12 - c] + 's' : RS[12 - c] + RS[12 - r] + 'o'; };
const clsCombos = k => { const r = k / 13 | 0, c = k % 13; return r === c ? 6 : r < c ? 4 : 12; };
// starting-hand strength: a Chen-style score turned into a percentile (0 = best, 1 = worst)
const PF = new Float32Array(169);
{
  const base = r => r === 12 ? 10 : r === 11 ? 8 : r === 10 ? 7 : r === 9 ? 6 : (r + 2) / 2;
  const sc = [];
  for (let k = 0; k < 169; k++) {
    const r = k / 13 | 0, c = k % 13, hi = 12 - Math.min(r, c), lo = 12 - Math.max(r, c), suited = r < c;
    let s;
    if (r === c) s = Math.max(6 + hi * .12, base(hi) * 2);
    else {
      const gap = hi - lo - 1;
      s = base(hi) + (suited ? 2.3 : 0) - (gap === 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5);
      if (gap < 2 && hi < 10) s += 1;
      s += lo * .13 + hi * .03; if (hi === 12 && suited) s += .9; if (hi === 12) s += .5;
    }
    sc.push([s, k]);
  }
  sc.sort((x, y) => y[0] - x[0]);
  let acc = 0; for (const [, k] of sc) { const n = clsCombos(k); PF[k] = (acc + n / 2) / NC; acc += n; }
}

/* ---------- how strong is every possible hand on this board? ---------- */
const cache = new Map();
function table(board) {
  let key = ''; const sorted = board.slice().sort((a, b) => a - b); for (const c of sorted) key += String.fromCharCode(65 + c);
  let t = cache.get(key); if (t) return t;
  let a = 0, b = 0, c = 0, d = 0; const dead = new Uint8Array(52);
  for (const x of board) { dead[x] = 1; const m = 1 << (x >> 2); if ((x & 3) === 0) a |= m; else if ((x & 3) === 1) b |= m; else if ((x & 3) === 2) c |= m; else d |= m; }
  const score = new Int32Array(NC), live = new Int32Array(NC); let n = 0;
  for (let i = 0; i < NC; i++) {
    if (dead[C1[i]] || dead[C2[i]]) { score[i] = -1; continue; }
    const j = i * 4; live[n++] = score[i] = ev(a | CM[j], b | CM[j + 1], c | CM[j + 2], d | CM[j + 3]);
  }
  const s = live.subarray(0, n).sort(), pct = new Map();
  for (let i = 0; i < n;) { let k = i; while (k < n && s[k] === s[i]) k++; pct.set(s[i], (i + (k - i - 1) / 2) / (n - 1)); i = k; }
  const hs = new Float32Array(NC), dr = new Float32Array(NC), left = 5 - board.length;
  const br = a | b | c | d, bs = SOUT[br];
  for (let i = 0; i < NC; i++) if (score[i] >= 0) {
    hs[i] = pct.get(score[i]);
    if (left > 0 && score[i] < 4 << 20) dr[i] = outsOf(i, a, b, c, d, br, bs) / 47 * (left === 2 ? 1.85 : 1);
  }
  t = { score, hs, dr };
  if (cache.size > 1400) { let k = 0; for (const x of cache.keys()) { cache.delete(x); if (++k > 300) break; } }
  cache.set(key, t); return t;
}
function outsOf(i, a, b, c, d, br, bs) {
  const j = i * 4, A = CM[j], B = CM[j + 1], C = CM[j + 2], D = CM[j + 3];
  const fd = A && BITS[a | A] === 4 || B && BITS[b | B] === 4 || C && BITS[c | C] === 4 || D && BITS[d | D] === 4;
  const so = Math.max(0, SOUT[br | A | B | C | D] - bs);
  return (fd ? 9 : 0) + Math.min(so, 2) * (fd ? 3 : 4);
}
function drawInfo(hole, board) {
  if (board.length < 3 || board.length > 4) return { outs: 0, name: '' };
  const m = [0, 0, 0, 0]; for (const c of board) m[c & 3] |= 1 << (c >> 2);
  const i = comboId(hole[0], hole[1]), br = m[0] | m[1] | m[2] | m[3];
  if (evalCards(hole.concat(board)) >= 4 << 20) return { outs: 0, name: '' };
  const outs = outsOf(i, m[0], m[1], m[2], m[3], br, SOUT[br]);
  const name = outs >= 12 ? 'a flush draw and a straight draw' : outs === 9 ? 'a flush draw' : outs === 8 ? 'an open straight draw' : outs === 4 ? 'an inside straight draw' : '';
  return { outs, name };
}

/* ---------- betting rules: no-limit hold'em for two to nine players ---------- */
/* Seat names count back from the button, so with fewer players the early seats are the ones missing. Heads-up, the button is the small blind. */
const off = (g, p) => { const n = g.stack.length, r = (p - g.btn + n) % n; return n === 2 ? r + 1 : r < 3 ? r : r + 9 - n; }; // 0 button, 1 small blind, 2 big blind, 3 first to act
const POS = ['Button', 'Small blind', 'Big blind', 'Under the gun', 'UTG+1', 'Middle', 'Lojack', 'Hijack', 'Cutoff'];
const POSS = ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'MP', 'LJ', 'HJ', 'CO'];
function shuffle(r) { const d = Array.from({ length: 52 }, (_, i) => i); for (let i = 51; i > 0; i--) { const j = r() * (i + 1) | 0; const t = d[i]; d[i] = d[j]; d[j] = t; } return d; }
function newHand(o) {
  const r = o.rng || Math.random, d = shuffle(r), N = o.stacks.length, BB = o.bb || 10, SB = BB / 2;
  const g = { bb: BB, btn: o.btn, stack: o.stacks.map(s => s), bet: Array(N).fill(0), total: Array(N).fill(0), folded: Array(N).fill(false),
    acted: Array(N).fill(false), lock: Array(N).fill(false), cards: [], run: [], board: [], st: 0, turn: 0, cur: BB, min: BB,
    raises: 0, callers: 0, limps: 0, agg: -1, opener: -1, done: '', log: [], styles: o.styles, hero: o.hero, mood: o.mood || Array(N).fill(0), image: o.image || 0 };
  for (let p = 0; p < N; p++) g.cards.push([d[p * 2], d[p * 2 + 1]]);
  g.run = d.slice(18, 23);
  const s = (o.btn + (N > 2 ? 1 : 0)) % N, b = (s + 1) % N; put(g, s, SB); put(g, b, BB);
  g.turn = (b + 1) % N; if (!g.stack[g.turn]) street(g, 1); // heads-up and already all-in from the blind
  return g;
}
function put(g, p, x) { x = Math.min(x, g.stack[p]); g.stack[p] -= x; g.bet[p] += x; g.total[p] += x; return x; }
const potOf = g => { let s = 0; for (let i = 0; i < g.total.length; i++) s += g.total[i]; return s; };
function legal(g) {
  const N = g.stack.length, p = g.turn, call = Math.min(g.cur - g.bet[p], g.stack[p]), maxTo = g.bet[p] + g.stack[p];
  let other = false; for (let i = 0; i < N; i++) if (i !== p && !g.folded[i] && g.stack[i] > 0) other = true;
  return { call, minTo: Math.min(g.cur + g.min, maxTo), maxTo, canRaise: other && maxTo > g.cur && !g.lock[p] };
}
function apply(g, a) {
  const N = g.stack.length, p = g.turn, L = legal(g);
  if (g.log) g.log.push({ p, st: g.st, c: ctx(g), a: { t: a.t, to: a.to || 0 }, pot: potOf(g) });
  if (a.t === 'fold') g.folded[p] = true;
  else if (a.t === 'raise' && L.canRaise) {
    const to = clamp(a.to, L.minTo, L.maxTo), inc = to - g.cur; put(g, p, to - g.bet[p]);
    for (let i = 0; i < N; i++) if (i !== p) {
      if (inc >= g.min) { g.acted[i] = false; g.lock[i] = false; }
      else if (g.acted[i]) { g.acted[i] = false; g.lock[i] = true; } // a short all-in doesn't reopen the betting
    }
    if (inc >= g.min) g.min = inc;
    g.cur = to; g.raises++; g.callers = 0; g.agg = p; if (g.st === 0 && g.raises === 1) g.opener = p;
  } else {
    if (L.call > 0) { if (g.st === 0 && g.raises === 0) g.limps++; else g.callers++; }
    put(g, p, L.call);
  }
  g.acted[p] = true;
  let live = 0, can = 0; for (let i = 0; i < N; i++) if (!g.folded[i]) { live++; if (g.stack[i] > 0) can++; }
  if (live === 1) { g.done = 'fold'; return; }
  for (let k = 1; k < N; k++) {
    const q = (p + k) % N; if (g.folded[q] || g.stack[q] === 0) continue;
    if (g.bet[q] < g.cur || !g.acted[q] && can > 1) { g.turn = q; return; }
  }
  street(g, can);
}
function street(g, can) {
  const N = g.stack.length;
  for (let i = 0; i < N; i++) { g.bet[i] = 0; g.acted[i] = false; g.lock[i] = false; }
  g.cur = 0; g.min = g.bb || 10; g.raises = 0; g.callers = 0;
  if (can <= 1) { g.st = 4; g.board = g.run.slice(0, 5); g.done = 'showdown'; return; }
  g.st++;
  if (g.st === 4) { g.done = 'showdown'; return; }
  g.board = g.run.slice(0, g.st + 2);
  for (let k = 1; k <= N; k++) { const q = (g.btn + k) % N; if (!g.folded[q] && g.stack[q] > 0) { g.turn = q; return; } }
}
function settle(g, sc) { // pays main and side pots; returns what each seat collects
  const N = g.total.length, pay = Array(N).fill(0), t = g.total.slice();
  const score = sc || g.cards.map((c, i) => g.folded[i] || g.done === 'fold' ? 0 : evalCards(c.concat(g.board)));
  for (;;) {
    let lvl = Infinity; for (let i = 0; i < N; i++) if (!g.folded[i] && t[i] > 0 && t[i] < lvl) lvl = t[i];
    if (lvl === Infinity) break;
    let pot = 0, best = -1, w = [];
    for (let i = 0; i < N; i++) if (t[i] > 0) {
      const x = Math.min(t[i], lvl), in_ = !g.folded[i]; pot += x; t[i] -= x;
      if (in_) { if (score[i] > best) { best = score[i]; w = [i]; } else if (score[i] === best) w.push(i); }
    }
    const each = Math.floor(pot / w.length); let odd = pot - each * w.length;
    w.sort((a, b) => (a - g.btn - 1 + N) % N - (b - g.btn - 1 + N) % N);
    for (const i of w) { pay[i] += each + (odd >= 1 ? 1 : 0); if (odd >= 1) odd--; }
  }
  let left = 0; for (let i = 0; i < N; i++) left += t[i]; // folded chips above every live stack
  if (left) { const w = pay.indexOf(Math.max(...pay)); pay[w] += left; }
  return pay;
}
/* Everything an opponent may use besides their own two cards. No hidden cards in here. */
function ctx(g) {
  const N = g.stack.length, p = g.turn, L = legal(g); let opp = 0, last = true, before = true;
  for (let k = 1; k < N; k++) { const q = (g.btn + k) % N; if (q === p) { before = false; continue; } if (!g.folded[q]) { opp++; if (!before && g.stack[q] > 0) last = false; } }
  if (p !== g.btn && !g.folded[g.btn] && g.stack[g.btn] > 0) last = false;
  // win: the chips this player could actually win (a short stack can't win more than it matches). hi: your table image, when it's your bet they face.
  const mine = g.total[p] + L.call; let win = 0; for (let i = 0; i < N; i++) win += Math.min(g.total[i], mine);
  return { n: N, bb: g.bb || 10, win, hi: L.call > 0 && g.raises > 0 && g.agg === g.hero && p !== g.hero ? g.image || 0 : 0, st: g.st, call: L.call, pot: potOf(g), stack: g.stack[p], bet: g.bet[p], cur: g.cur, minTo: L.minTo, maxTo: L.maxTo, can: L.canRaise,
    opp, raises: g.raises, callers: g.callers, limps: g.limps, o: off(g, p), oo: g.opener < 0 ? -1 : off(g, g.opener), agg: g.agg === p, last };
}

/* ---------- opponents ---------- */
const STYLES = {
  rock:    { name: 'Granite', tag: 'Tight, passive', tip: 'Waits for strong hands. When Granite raises, believe it.', loose: .6, agg: .55, bluff: .04, sticky: -.05, trap: .1, chase: 0, size: .4, limp: .3, tell: 0, read: -.09, temper: .3, aware: .5, acc: .65, strong: 'sits up straight', weak: 'taps the table', why: 'Quiet players often sit up when they plan to stay in the hand.' },
  shark:   { name: 'Finn', tag: 'Solid, aggressive', tip: 'Plays good hands hard and picks sensible bluffs. The toughest seat.', loose: .95, agg: 1.1, bluff: .4, sticky: 0, trap: .08, chase: 0, size: .55, limp: 0, tell: 0, read: 0, temper: .12, aware: 1, acc: .5, strong: 'stares you down', weak: 'looks away', why: 'Finn acts on purpose, so ignore it and watch the betting instead.' },
  maniac:  { name: 'Blaze', tag: 'Reckless raiser', tip: 'Raises with nearly anything. Call wider and let Blaze keep betting.', loose: 1.9, agg: 1.6, bluff: .95, sticky: .04, trap: 0, chase: .04, size: .9, limp: 0, tell: 0, read: .07, temper: .9, aware: .3, acc: .76, strong: 'goes quiet', weak: 'laughs loudly', why: 'When a loud player suddenly goes quiet, the hand has their full attention.' },
  station: { name: 'Magnus', tag: 'Never folds', tip: 'Calls far too much. Bet good hands bigger and never bluff.', loose: 2, agg: .35, bluff: .03, sticky: .17, trap: .1, chase: .1, size: .4, limp: .75, tell: 0, read: -.05, temper: .5, aware: 0, acc: .75, strong: 'grabs chips early', weak: 'sighs', why: 'Someone who can\'t wait to put chips in usually likes their cards.' },
  bluffer: { name: 'Masque', tag: 'Loves to bluff', tip: 'Bets big with nothing, but folds when you push back.', loose: 1.25, agg: 1.15, bluff: 1, sticky: -.06, trap: 0, chase: 0, size: .8, limp: .05, tell: 0, read: .07, temper: .8, aware: .7, acc: .76, strong: 'relaxes', weak: 'freezes', why: 'Bluffers often hold still because they\'re scared of giving something away.' },
  trapper: { name: 'Viper', tag: 'Slow-plays monsters', tip: 'Checks and calls with huge hands. Be careful when Viper wakes up late.', loose: .9, agg: .7, bluff: .2, trap: .75, sticky: .02, chase: 0, size: .6, limp: .25, tell: 0, read: -.03, temper: .35, aware: .8, acc: .64, strong: 'looks bored', weak: 'leans in', why: 'Acting weak when strong is one of the oldest tricks at the table.' },
  gambler: { name: 'Dicey', tag: 'Chases every draw', tip: 'Pays too much to hit straights and flushes. Charge full price early.', loose: 1.6, agg: .9, bluff: .45, sticky: .07, trap: 0, chase: .15, size: .6, limp: .35, tell: 0, read: .02, temper: .7, aware: .4, acc: .8, strong: 'stacks chips neatly', weak: 'bounces a leg', why: 'Nervous legs often mean someone is hoping for a card.' },
  rookie:  { name: 'Ducky', tag: 'Bet size gives it away', tip: 'Bets big with big hands and small with weak ones. Read the size.', loose: 1.5, agg: .6, bluff: .12, sticky: .08, trap: 0, chase: .05, size: .35, limp: .6, tell: 1, read: -.03, temper: 1, aware: .2, acc: .9, strong: 'has shaking hands', weak: 'talks too much', why: 'Shaking hands are usually excitement about a big hand, not fear.' },
};
/* The House is met only in duels and at the end of The Long Night, so it stays out of the usual line-up. */
Object.defineProperty(STYLES, 'house', { value: { name: 'The House', tag: 'Always wins', tip: 'Mixes strong hands and bluffs, notices everything and never gets rattled. No tells, so read the betting.', loose: 1.05, agg: 1.2, bluff: .5, sticky: .02, trap: .25, chase: 0, size: .6, limp: 0, tell: 0, read: 0, temper: 0, aware: 1, acc: .5, strong: 'smiles', weak: 'smiles', why: 'The House always smiles. It means nothing.' } });
/* A player who has just lost a big pot plays looser and wilder until they cool off. */
const steamed = {};
function styleOf(g, p) {
  const k = g.styles[p], s = STYLES[k] || SOLID, t = g.mood ? Math.round(clamp(g.mood[p] || 0, 0, 1) * 10) / 10 : 0; if (t < .1) return s;
  return steamed[k + t] = steamed[k + t] || Object.assign({}, s, { loose: Math.min(2.3, s.loose * (1 + .6 * t)), agg: s.agg * (1 + .35 * t), bluff: Math.min(1, s.bluff + .35 * t), sticky: s.sticky + .07 * t, trap: s.trap * (1 - .7 * t), chase: s.chase + .05 * t });
}
const SOLID = { loose: 1, agg: 1, bluff: .35, sticky: 0, trap: 0, chase: 0, size: .5, limp: 0, tell: 0, read: 0, aware: 0 };
const OPEN = [.45, .38, .3, .11, .12, .14, .17, .21, .28];
const O = { f: 0, c: 0, r: [0, 0, 0], to: [0, 0, 0] };
const P5 = x => Math.round(x / 5) * 5;
function sizes(c, a, b, d) {
  O.to[0] = a; O.to[1] = b; O.to[2] = d;
  for (let i = 0; i < 3; i++) { let t = clamp(P5(O.to[i]), c.minTo, c.maxTo); if (t - c.bet > c.stack * .62) t = c.maxTo; O.to[i] = t; }
}
/* One player's chances of folding, calling and raising, from public facts (c), habits (s)
   and their own hand (hs, dr, pf). Opponents act by sampling this. The coach reads ranges with it. */
function policy(c, s, hs, dr, pf) {
  const BB = c.bb || 10, hu = c.n === 2 ? 1.6 : 1, short = c.cur / BB < 25 ? clamp(Math.pow(60 * BB / c.cur, .9), 1, 8) : 1; // short: how much wider to call when stacks are small
  let r = 0, w0 = 1 - s.size * .8, w1 = 1, w2 = s.size * 1.2;
  const odds = c.call > 0 ? c.call / ((c.win === undefined ? c.pot : c.win) + c.call) : 0, im = (c.hi || 0) * (s.aware || 0); // im: how your reputation changes their response
  if (c.st === 0) {
    if (c.raises === 0) {
      let t = Math.min(.9, OPEN[c.o] * s.loose * hu); if (c.limps) t *= c.o === 2 ? 1 : .9;
      if (c.o === 2) { r = sg((.13 * s.loose * Math.min(1, s.agg) - pf) / .02) * (1 - s.limp * .6); O.c = 1 - r; O.f = 0; }
      else {
        const e = sg((t - pf) / (.08 * t + .006)); r = e * (1 - s.limp * (pf < .05 ? .4 : 1)) * (c.limps ? sg((t * .7 - pf) / (.1 * t + .006)) : 1);
        const rest = e - r, lc = c.limps ? .8 : clamp(s.limp * 1.5, 0, 1); O.c = rest * lc; O.f = 1 - r - O.c;
        if (c.o === 1) { const x = O.f * .35 * Math.min(1.5, s.loose) * (pf < .6 ? 1 : .2); O.c += x; O.f -= x; }
      }
      const b = c.stack + c.bet < 12 * BB ? c.maxTo : BB * (2.2 + s.size * 1.3 + c.limps); sizes(c, b, b + BB / 2, b + BB * 1.5);
    } else {
      const deep = c.call / (c.stack + c.bet);
      if (c.raises === 1) {
        const ok = OPEN[c.oo < 0 ? 5 : c.oo], sf = clamp(3 * BB / c.cur, .25, 1.15);
        let t = (.075 + .22 * ok) * s.loose * sf * (c.o === 2 ? 2 : c.o === 1 ? .8 : 1) * (1 + .15 * c.callers) * (1 + .3 * im); t *= c.n === 2 ? 1.45 : 1; if (deep > .3) t = short > 1 ? Math.min(.75, .05 * Math.sqrt(s.loose) * short * hu) : Math.min(t, .05 * Math.sqrt(s.loose));
        const r3 = (.02 + .07 * ok) * s.agg * Math.sqrt(sf); r = sg((r3 - pf) / .006) * (1 - s.trap * .5);
        const bl = s.bluff * .1 * (pf > t * .5 && pf < t * 1.7 ? 1 : 0) * (c.o === 2 || c.o === 1 || ok > .2 ? 1 : .5) * (deep > .2 ? 0 : 1); r = Math.min(.97, r + bl);
        const e = sg((t - pf) / (.08 * t + .006)); O.c = (1 - r) * e; O.f = 1 - r - O.c;
      } else {
        const wide = clamp(.33 / Math.max(.1, odds), .6, 2.6), k = c.raises > 2 ? .55 : 1;
        let t = .05 * s.loose * wide * k * (1 + .3 * im); if (deep > .35) t = Math.min(.6, .032 * Math.sqrt(s.loose) * wide * (c.raises > 2 ? .8 : 1) * short * hu);
        r = sg((.016 * Math.sqrt(s.agg) * k - pf) / .004); const e = sg((t - pf) / (.08 * t + .005)); O.c = (1 - r) * e; O.f = 1 - r - O.c;
      }
      const m = c.raises === 1 ? 3 : 2.3; sizes(c, c.cur * m + c.callers * c.cur, c.cur * (m + .4) + c.callers * c.cur, c.cur * (m + .9) + c.callers * c.cur);
    }
  } else if (c.call <= 0) {
    const v = Math.pow(hs, 1 + .35 * (c.opp - 1)), vt = .8 - .07 * s.agg, val = sg((v - vt) / .05);
    let pv = val * clamp(.5 + .35 * s.agg, 0, .95); if (hs > .92 && c.st < 3) pv *= 1 - s.trap;
    let pb = s.bluff * (.16 + dr * 1.2 + (c.agg ? .24 : 0) + (c.last ? .1 : 0)) * (1 - val) / Math.pow(c.opp, .8); if (hs > .45 && hs < .75) pb *= .5;
    r = Math.min(.96, pv + pb); O.c = 1 - r; O.f = 0;
    if (s.tell) { w2 *= hs > .85 ? 6 : .15; w0 *= hs > .85 ? .3 : 2; }
    sizes(c, c.pot * .33, c.pot * .66, c.pot);
  } else {
    const thr = .42 + .75 * odds + .07 * (c.raises - 1) + .025 * (c.st - 1) - s.sticky - .08 * im + .03 * (c.opp - 1);
    const pc = sg((hs - thr) / .04), need = odds - .06 - s.chase, pd = dr > 0 ? sg((dr - need) / .025) : 0, e = 1 - (1 - pc) * (1 - pd);
    const rt = .935 - .04 * (s.agg - .5) + .022 * (c.raises - 1), rv = sg((hs - rt) / .012) * clamp(.35 + .5 * s.agg, 0, .95) * (c.st < 3 ? 1 - s.trap : 1);
    const rb = c.raises < 2 ? s.bluff * (dr > .15 ? .25 : .05) * (1 - rv) * (hs > .5 && hs < .9 ? .4 : 1) : 0;
    r = Math.min(.96, e * rv + rb); O.c = Math.max(0, e - r); if (O.c + r > 1) O.c = 1 - r; O.f = 1 - r - O.c;
    if (s.tell) { w2 *= hs > .85 ? 6 : .3; }
    const P = c.pot + c.call; sizes(c, c.cur + .6 * P, c.cur + .9 * P, c.cur + 1.2 * P);
  }
  if (!c.can) { O.c += r; r = 0; }
  if (c.call <= 0) { O.c += O.f; O.f = 0; }
  const w = r / (w0 + w1 + w2); O.r[0] = w * w0; O.r[1] = w * w1; O.r[2] = w * w2;
  return O;
}
function pick(o, u) { // turn a uniform number into an action
  if ((u -= o.f) < 0) return { t: 'fold' };
  for (let i = 0; i < 3; i++) if ((u -= o.r[i]) < 0) return { t: 'raise', to: o.to[i] };
  return { t: 'call' };
}
/* An opponent's move. The arguments are the whole of what they know: public facts, their own cards, the board. */
function botMove(c, style, own, board, u) {
  const i = comboId(own[0], own[1]); let hs = 0, dr = 0;
  if (board.length) { const t = table(board); hs = t.hs[i]; dr = t.dr[i]; }
  return pick(policy(c, style, hs, dr, PF[CLS[i]]), u);
}
const botAct = (g, u) => botMove(ctx(g), styleOf(g, g.turn), g.cards[g.turn], g.board, u === undefined ? Math.random() : u);

/* ---------- pre-flop charts (9 players, about 100 big blinds) ---------- */
/* ---------- people: tells, tempers and your reputation ---------- */
/* After a bet or call, an opponent sometimes gives something away. It depends only on their own cards. */
const STRONG = .8, WEAK = .5;
function showTell(g, u, v) { // looks at the last move made; u and v are random numbers
  const e = g.log[g.log.length - 1]; if (!e || e.p === g.hero || !e.st || e.a.t === 'fold' || e.a.t === 'call' && !e.c.call) return null;
  const s = STYLES[g.styles[e.p]], own = g.cards[e.p]; if (!s || u > (e.a.t === 'raise' ? .6 : .3)) return null;
  const hs = table(g.run.slice(0, e.st + 2)).hs[comboId(own[0], own[1])];
  return e.tell = v < tellOdds(s, hs) ? 'strong' : 'weak';
}
const tellOdds = (s, hs) => hs > STRONG ? s.acc : hs < WEAK ? 1 - s.acc : .5; // chance the sign shown is the "strong" one
/* What the table feels after a hand, from things everyone saw: chips lost, bets made, cards shown down. */
function aftermath(g, pay) {
  const N = g.stack.length, BB = g.bb || 10, h = g.hero, mood = (g.mood || Array(N).fill(0)).map(x => x * .7), out = { mood, image: (g.image || 0) * .88, steam: [], caught: false };
  for (let p = 0; p < N; p++) { const s = STYLES[g.styles[p]], lost = (g.total[p] - pay[p]) / BB; if (p === h || !s || lost < 20) continue; const b = mood[p]; mood[p] = clamp(b + s.temper * clamp(lost / 50, .4, 1), 0, 1); if (mood[p] >= .3 && b < .3) out.steam.push(p); }
  const mine = g.log.filter(e => e.p === h), bets = mine.filter(e => e.a.t === 'raise'); let d = 0;
  if (!mine.length) d = 0; else if (!bets.length && g.total[h] <= BB) d = -.07; else d = Math.min(.24, bets.length * .08);
  if (g.done === 'showdown' && !g.folded[h] && bets.some(e => e.st)) { // your cards are face up after a hand you bet
    const last = bets[bets.length - 1], hs = table(g.board).hs[comboId(g.cards[h][0], g.cards[h][1])];
    if (last.st >= 2 && hs < WEAK) { d = .5; out.caught = true; } else if (hs > STRONG) d = -.25;
  }
  out.image = clamp(out.image + d, -1, 1); return out;
}

/* Charms: see one of an opponent's cards, or swap your own two before the flop. */
function peek(g, p, u) { g.known = Object.assign({}, g.known, { [p]: g.cards[p][u < .5 ? 0 : 1] }); return g.known[p]; }
function swapHand(g, r) { const h = g.hero, used = new Set(g.cards.flat().concat(g.run)), left = []; for (let c = 0; c < 52; c++) if (!used.has(c)) left.push(c); g.gone = g.cards[h]; const a = left.splice(r() * left.length | 0, 1)[0], b = left[r() * left.length | 0]; return g.cards[h] = [a, b]; }

function parseRange(str) {
  const set = new Set(), add = (h, l, t) => { const a = 12 - h, b = 12 - l; set.add(h === l ? a * 13 + a : t === 's' ? a * 13 + b : b * 13 + a); };
  for (const x of str.split(',')) {
    if (!x) continue; const [p, q] = x.split('-'), h = RS.indexOf(p[0]), l = RS.indexOf(p[1]), t = p[2], plus = p.endsWith('+');
    if (h === l) { const to = q ? RS.indexOf(q[0]) : plus ? 12 : h; for (let r = Math.min(h, to); r <= Math.max(h, to); r++) add(r, r); }
    else { const to = q ? RS.indexOf(q[1]) : plus ? h - 1 : l; for (let r = Math.min(l, to); r <= Math.max(l, to); r++) add(h, r, t); }
  }
  return set;
}
const RFI = [ // first to act, UTG+1, middle, lojack, hijack, cutoff, button, wider than button
  '77+,ATs+,A5s,KTs+,QJs,JTs,T9s,AJo+,KQo',
  '66+,ATs+,A5s-A4s,KTs+,QTs+,JTs,T9s,AJo+,KQo',
  '55+,A9s+,A5s-A3s,KTs+,QTs+,J9s+,T9s,98s,AJo+,KQo',
  '33+,A7s+,A5s-A2s,K9s+,Q9s+,J9s+,T9s,98s,87s,76s,ATo+,KJo+',
  '22+,A2s+,K9s+,Q9s+,J8s+,T8s+,98s,87s,76s,65s,ATo+,KJo+,QJo',
  '22+,A2s+,K5s+,Q8s+,J8s+,T8s+,97s+,86s+,76s,65s,54s,A8o+,KTo+,QTo+,JTo',
  '22+,A2s+,K2s+,Q4s+,J6s+,T6s+,96s+,85s+,75s+,64s+,53s+,43s,A2o+,K8o+,Q9o+,J9o+,T8o+,98o',
  '22+,A2s+,K2s+,Q2s+,J2s+,T4s+,95s+,84s+,74s+,63s+,52s+,42s+,A2o+,K5o+,Q7o+,J7o+,T7o+,97o+,87o,76o',
].map(parseRange);
const RSB = parseRange('22+,A2s+,K2s+,Q5s+,J7s+,T7s+,96s+,86s+,75s+,65s,54s,A4o+,K9o+,Q9o+,J9o+,T9o');
const vs = o => ({ r: parseRange(o.r), rm: parseRange(o.rm), c: parseRange(o.c), cm: parseRange(o.cm) });
const VS = {
  E: { IP: vs({ r: 'QQ+,AKs,AKo', rm: 'A5s,KQs,JJ', c: 'JJ-77,AQs-ATs,KQs,QJs,JTs', cm: '66-22,KJs,T9s,98s,AQo' }),
    SB: vs({ r: 'QQ+,AKs,AKo', rm: 'JJ,AQs,A5s,KQs', c: '', cm: 'JJ-77,AQs-AJs,KQs' }),
    BB: vs({ r: 'QQ+,AKs,AKo', rm: 'A5s-A4s,JJ', c: 'JJ-22,AQs-A2s,KQs-KTs,QJs-QTs,JTs-J9s,T9s-T8s,98s-97s,87s,76s,65s,54s,AQo-AJo,KQo', cm: 'K9s,Q9s,86s,75s,64s,ATo,KJo,QJo' }) },
  M: { IP: vs({ r: 'JJ+,AKs-AQs,AKo', rm: 'TT,A5s-A4s,KQs,KJs,AQo', c: 'TT-66,AJs-ATs,KQs-KJs,QJs,JTs,T9s,AQo', cm: '55-22,A9s,KTs,QTs,98s,87s,KQo,AJo' }),
    SB: vs({ r: 'JJ+,AKs-AQs,AKo', rm: 'TT-99,AJs-ATs,A5s,KQs,AQo', c: '', cm: 'TT-66,AJs,KQs' }),
    BB: vs({ r: 'JJ+,AKs-AQs,AKo', rm: 'TT,A5s-A3s,KQs,AQo', c: 'TT-22,AJs-A2s,KQs-K8s,QJs-Q9s,JTs-J9s,T9s-T8s,98s-97s,87s-86s,76s-75s,65s,54s,AQo-ATo,KQo-KJo,QJo', cm: 'K7s-K5s,Q8s,J8s,64s,53s,A9o,KTo,QTo,JTo' }) },
  L: { IP: vs({ r: 'TT+,AKs-AJs,KQs,AKo-AQo', rm: '99,ATs,A5s-A3s,KJs,QJs,KQo,AJo', c: '99-55,ATs-A8s,KJs-KTs,QJs-QTs,JTs,T9s,98s,AJo,KQo', cm: '44-22,A7s-A2s,K9s,Q9s,J9s,87s,76s,ATo,KJo' }),
    SB: vs({ r: '99+,AKs-ATs,KQs-KJs,AKo-AQo', rm: '88-77,A9s,A5s-A4s,KTs,QJs,JTs,AJo,KQo', c: '', cm: '88-22,A9s-A7s,KTs,QJs-QTs,JTs,T9s' }),
    BB: vs({ r: 'TT+,AKs-AJs,KQs,AKo-AQo', rm: '99,ATs,A5s-A2s,KJs,QJs,JTs,T9s,AJo,KQo', c: '99-22,ATs-A2s,KJs-K2s,QJs-Q5s,JTs-J7s,T9s-T7s,98s-96s,87s-85s,76s-75s,65s-64s,54s-53s,43s,AJo-A5o,KQo-K9o,QJo-Q9o,JTo-J9o,T9o-T8o,98o', cm: 'Q4s-Q2s,J6s,T6s,A4o-A2o,K8o,Q8o,J8o,87o' }) },
};
const V3 = vs({ r: 'KK+,AKs', rm: 'QQ,AKo,A5s-A4s', c: 'QQ-TT,AKo,AQs-AJs,KQs', cm: '99-77,ATs,KJs,QJs,JTs,T9s,AQo' });
const VC = vs({ r: 'KK+', rm: 'QQ,AKs', c: 'QQ,AKs', cm: 'AKo,JJ' });
const LIMP = parseRange('22+,A2s+,K9s+,Q9s+,J9s+,T8s+,97s+,87s,76s,65s,54s,ATo+,KJo+,QJo');
const GRID = Array.from({ length: 169 }, (_, i) => i);
const share = f => GRID.reduce((s, k) => s + (f(k) ? clsCombos(k) : 0), 0) / NC;
/* How acceptable each action is (1 recommended, about .5 close, 0 wrong), or null when a chart doesn't cover the spot. */
function chart(g) {
  const c = ctx(g), k = clsOf(...g.cards[g.turn]); if (c.st !== 0) return null;
  const BB = g.bb || 10; let deepest = 0; for (let i = 0; i < g.stack.length; i++) if (i !== g.turn && !g.folded[i]) deepest = Math.max(deepest, g.stack[i] + g.bet[i]);
  if (g.stack.length === 2 || Math.min(c.stack + c.bet, deepest) < 20 * BB) return null; // charts are for full tables with deep stacks
  const pos = POS[c.o]; let W, title;
  const mix = t => x => ({ raise: t.r.has(x) ? 1 : t.rm.has(x) ? .5 : 0, call: t.c.has(x) ? 1 : t.cm.has(x) ? .5 : t.r.has(x) ? .4 : 0, fold: t.r.has(x) || t.c.has(x) ? 0 : t.rm.has(x) || t.cm.has(x) ? .7 : 1 });
  if (c.raises === 0) {
    const i = c.o === 0 ? 6 : c.o - 3, main = c.o === 1 ? RSB : c.o === 2 ? RFI[2] : RFI[i];
    if (c.o === 2) { title = 'Big blind, nobody raised'; W = x => ({ raise: RFI[1].has(x) ? 1 : RFI[4].has(x) ? .6 : 0, call: RFI[1].has(x) ? .4 : 1, fold: 0 }); }
    else if (c.limps === 0) {
      const tight = c.o === 1 ? RFI[5] : RFI[Math.max(0, i - 1)], wide = c.o === 1 ? RFI[7] : RFI[i + 1];
      title = 'First to enter from ' + pos.toLowerCase();
      W = x => main.has(x) ? { raise: 1, call: c.o === 1 ? .45 : 0, fold: i !== 0 && !tight.has(x) ? .5 : 0 } : { raise: wide.has(x) ? .5 : 0, call: c.o === 1 && wide.has(x) ? .6 : 0, fold: 1 };
    } else {
      const m = c.o === 1 ? RFI[4] : RFI[Math.max(0, i - 1)]; title = pos + ', facing a limp';
      W = x => m.has(x) ? { raise: 1, call: .4, fold: 0 } : { raise: main.has(x) ? .5 : 0, call: LIMP.has(x) ? 1 : c.o === 1 && PF[x] < .55 ? 1 : 0, fold: LIMP.has(x) ? .6 : 1 };
    }
  } else {
    if (c.call > c.stack * .22 || c.cur > (c.raises === 1 ? 6 : 16) * BB || c.raises > 2) return null;
    if (c.raises === 1) {
      const e = c.oo >= 3 && c.oo <= 5 ? 'E' : c.oo === 6 || c.oo === 7 ? 'M' : 'L', h = c.o === 1 ? 'SB' : c.o === 2 ? 'BB' : 'IP';
      title = pos + ' against a raise from ' + POS[c.oo].toLowerCase(); W = mix(VS[e][h]);
    } else if (g.opener === g.turn) { title = 'You raised and got re-raised'; W = mix(V3); }
    else { title = 'Facing a raise and a re-raise'; W = mix(VC); }
  }
  const grid = GRID.map(W), w = grid[k];
  const top = x => x.raise >= x.call && x.raise >= x.fold ? 'raise' : x.call >= x.fold ? 'call' : 'fold';
  return { title, w, best: top(w), grid: grid.map(top), cls: k, play: share(x => top(grid[x]) !== 'fold'), raise: share(x => top(grid[x]) === 'raise') };
}

/* ---------- coach ---------- */
/* What the coach is given: the hero's cards and public information. Everyone else's cards and the undealt board are removed. */
function snapshot(g) {
  const s = JSON.parse(JSON.stringify(g)); s.cards = s.cards.map((c, i) => i === g.turn ? c : null); s.run = null; s.hero = g.turn; return s;
}
/* One player's likely hands, from every action (and tell) they have shown this hand. dead marks cards they can't hold. */
function rangeOf(g, p, s, dead, noTell) {
  const w = new Float64Array(NC), see = g.known && g.known[p] !== undefined ? g.known[p] : -1; for (let i = 0; i < NC; i++) w[i] = dead[C1[i]] || dead[C2[i]] || see >= 0 && C1[i] !== see && C2[i] !== see ? 0 : 1;
  for (const e of g.log) if (e.p === p) {
    const t = e.st ? table(g.board.slice(0, e.st + 2)) : null; let top = 0;
    for (let i = 0; i < NC; i++) if (w[i] > 0) {
      const o = policy(e.c, s, t ? t.hs[i] : 0, t ? t.dr[i] : 0, PF[CLS[i]]); let l;
      if (e.a.t === 'fold') l = o.f; else if (e.a.t === 'call') l = o.c;
      else { l = 0; let z = 0; for (let j = 0; j < 3; j++) { const q = Math.exp(-3 * Math.abs(Math.log(o.to[j] / e.a.to))); l += o.r[j] * q; z += q; } l *= 1 / Math.max(1, z); }
      l = Math.max(l, .002); if (e.tell && t && !noTell) { const q = tellOdds(s, t.hs[i]); l *= e.tell === 'strong' ? q : 1 - q; }
      w[i] *= l; if (w[i] > top) top = w[i];
    }
    for (let i = 0; i < NC; i++) w[i] /= top;
  }
  const cum = new Float64Array(NC); let a = 0; for (let i = 0; i < NC; i++) { a += w[i]; cum[i] = a; }
  return { p, w, cum, sum: a };
}
/* Cards player p can't hold: yours, the board, ones you swapped away, and any you have seen in someone else's hand. */
const deadFor = (g, own, p) => { const d = new Uint8Array(52); for (const c of (own || []).concat(g.board, own && g.gone || [])) d[c] = 1; if (own && g.known) for (const q in g.known) if (+q !== p) d[g.known[q]] = 1; return d; };
function ranges(g) {
  const out = [];
  for (let p = 0; p < g.stack.length; p++) if (p !== g.turn && !g.folded[p]) out.push(rangeOf(g, p, styleOf(g, p), deadFor(g, g.cards[g.turn], p)));
  return out;
}
/* How your betting looks from across the table. It never uses your cards: only what you've done, and the bet you're about to make. */
function looksLike(g, a) {
  const h = g.turn, x = Object.assign({}, g, { log: g.log.concat(a ? [{ p: h, st: g.st, c: ctx(g), a: { t: a.t, to: a.to || 0 } }] : []) });
  return mix(g, rangeOf(x, h, Object.assign({}, SOLID, { bluff: clamp(.35 + .4 * (g.image || 0), .05, .9), loose: 1 + .5 * (g.image || 0) }), deadFor(g)));
}
const draw1 = (R, u) => { const x = u * R.sum; let lo = 0, hi = NC - 1; while (lo < hi) { const m = lo + hi >> 1; if (R.cum[m] > x) hi = m; else lo = m + 1; } return lo; };
function candidates(g) {
  const BB = g.bb || 10, c = ctx(g), out = [], P = c.pot + c.call, add = to => { to = clamp(P5(to), c.minTo, c.maxTo); if ((to - c.bet) > c.stack * .8) to = c.maxTo; if (!out.some(x => x.to === to)) out.push({ t: 'raise', to }); };
  if (c.call > 0) out.push({ t: 'fold', to: 0 }); out.push({ t: 'call', to: 0 });
  if (c.can) {
    if (c.st === 0) { const b = c.raises ? c.cur * 3 + c.callers * c.cur : BB * (3 + c.limps); add(b); }
    else if (c.call > 0) { add(c.cur + .7 * P); add(c.cur + 1.2 * P); }
    else { add(c.pot * .33); add(c.pot * .66); add(c.pot); }
    if (c.maxTo - c.bet <= P * 1.8 || c.raises >= 2) add(c.maxTo);
  }
  return out;
}
/* Plays the rest of the hand out many times for each option, dealing opponents hands they'd plausibly hold,
   and compares average chips won. Every option meets the same deals, so the differences are fair. */
function Analysis(snap) {
  const N = snap.stack.length, g = snap, h = g.turn, own = g.cards[h], hid = comboId(own[0], own[1]), R = ranges(g), start = g.stack[h];
  const dead = deadFor(g, own, -1);
  const seed = own[0] * 7919 + own[1] * 104729 + g.log.length * 31 + g.board.reduce((s, c) => s * 53 + c | 0, 7) | 0, r = rng(seed);
  const live = []; for (let c = 0; c < 52; c++) if (!dead[c]) live.push(c);
  const pool = [], need = 5 - g.board.length, size = need === 0 ? 1 : need === 1 ? live.length : need === 2 ? 420 : 300;
  for (let i = 0; i < size; i++) {
    if (need === 1) { pool.push(g.board.concat(live[i])); continue; }
    for (let j = 0; j < need; j++) { const k = j + (r() * (live.length - j) | 0); const t = live[j]; live[j] = live[k]; live[k] = t; } pool.push(g.board.concat(live.slice(0, need)));
  }
  for (let i = pool.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
  let read = 0; for (const x of R) read += ((STYLES[g.styles[x.p]] || SOLID).read + .05 * (g.mood ? g.mood[x.p] : 0)) / R.length;
  const me = Object.assign({}, SOLID, { sticky: read }), sty = g.styles.map((s, i) => i === h ? me : styleOf(g, i)), most = g.st ? 6000 : 12000;
  const deals = [], opts = candidates(g).map(mk); let eqSum = 0, eqN = 0;
  function mk(a) { return { t: a.t, to: a.to, v: [], fold: 0, cw: 0, cn: 0 }; }
  function deal(i) {
    if (deals[i]) return deals[i];
    for (let tr = 0; tr < 12; tr++) {
      const run = pool[(i + tr * 7) % pool.length], used = new Uint8Array(52), ids = new Int32Array(N).fill(-1); let ok = true;
      for (const c of run) used[c] = 1; used[own[0]] = used[own[1]] = 1; ids[h] = hid;
      for (let q = 0; q < R.length && ok; q++) {
        const x = R[(q + i) % R.length]; ok = false;
        for (let k = 0; k < 40; k++) { const id = draw1(x, hashU(seed + i * 131 + tr, x.p * 64 + k)); if (!used[C1[id]] && !used[C2[id]] && x.w[id] > 0) { used[C1[id]] = used[C2[id]] = 1; ids[x.p] = id; ok = true; break; } }
      }
      if (!ok) continue;
      const m = [0, 0, 0, 0]; for (const c of run) m[c & 3] |= 1 << (c >> 2);
      const sc = Array(N).fill(0); let best = 0, n = 0;
      for (let p = 0; p < N; p++) if (ids[p] >= 0) { const j = ids[p] * 4; sc[p] = ev(m[0] | CM[j], m[1] | CM[j + 1], m[2] | CM[j + 2], m[3] | CM[j + 3]); if (sc[p] > best) { best = sc[p]; n = 1; } else if (sc[p] === best) n++; }
      const win = sc[h] === best ? 1 / n : 0; eqSum += win; eqN++;
      return deals[i] = { run, ids, sc, win };
    }
    return deals[i] = 0;
  }
  function play(o, i) {
    if (o.t === 'fold') { o.v.push(0); return; }
    const d = deal(i); if (!d) { o.v.push(0); return; }
    const s = { bb: g.bb, btn: g.btn, stack: g.stack.slice(), bet: g.bet.slice(), total: g.total.slice(), folded: g.folded.slice(), acted: g.acted.slice(), lock: g.lock.slice(),
      run: d.run, board: g.board, st: g.st, turn: h, cur: g.cur, min: g.min, raises: g.raises, callers: g.callers, limps: g.limps, agg: g.agg, opener: g.opener, done: '', log: null, hero: g.hero, image: g.image };
    apply(s, o); let k = 0;
    while (!s.done) {
      const p = s.turn, id = d.ids[p]; let hs = 0, dr = 0; if (s.st) { const t = table(s.board); hs = t.hs[id]; dr = t.dr[id]; }
      apply(s, pick(policy(ctx(s), sty[p], hs, dr, PF[CLS[id]]), hashU(seed ^ i * 7717, p * 256 + s.st * 32 + k))); k++;
      if (k > 90) break;
    }
    if (o.t === 'raise') { if (s.done === 'fold' && !s.folded[h]) o.fold++; else { o.cw += d.win; o.cn++; } }
    const pay = settle(s, d.sc); o.v.push(s.stack[h] + pay[h] - start);
  }
  const self = {
    opts, R, n: 0,
    step(k) { for (let i = 0; i < k; i++) { for (const o of opts) play(o, self.n); self.n++; } },
    add(a) { // make sure the move the hero really made is one of the options
      let o = opts.find(x => x.t === a.t && (a.t !== 'raise' || Math.abs(x.to - a.to) <= Math.max(5, a.to * .06))); if (o) return o;
      o = mk(a); opts.push(o); for (let i = 0; i < self.n; i++) play(o, i); return o;
    },
    equity(k) { for (let i = 0; i < k; i++) deal(i); return eqN ? eqSum / eqN : 0; },
    eq: () => eqN ? eqSum / eqN : 0,
    se: (a, b) => sePair(a.v, b.v, need >= 2 ? pool.length : 0),
    done() { // enough deals to separate the top options?
      if (self.n >= most) return true; if (self.n < 1600) return false;
      const m = opts.map(o => mean(o.v)), b = m.indexOf(Math.max(...m)); return opts.every((o, i) => i === b || o.t === 'raise' && opts[b].t === 'raise' && self.n >= 3000 || Math.abs(m[b] - m[i]) > 4 * self.se(o, opts[b]));
    },
  };
  return self;
}
const mean = v => { let s = 0; for (const x of v) s += x; return s / (v.length || 1); };
/* Standard error of the difference between two options. Deals that share the same board aren't independent, so they're averaged by board first. */
function sePair(a, b, boards) {
  let n = Math.min(a.length, b.length), d = []; for (let i = 0; i < n; i++) d.push(a[i] - b[i]);
  if (boards > 1 && n > boards) { const t = Array(boards).fill(0), k = Array(boards).fill(0); d.forEach((x, i) => { t[i % boards] += x; k[i % boards]++; }); d = t.map((x, i) => x / k[i]); n = boards; }
  const m = mean(d); let q = 0; for (const x of d) q += (x - m) ** 2; return Math.sqrt(q / n / Math.max(1, n - 1));
}

const GRADES = ['Perfect', 'Good', 'Slip', 'Mistake', 'Blunder'];
/* One scale everywhere, in big blinds given up: under .15 perfect, under .5 good, under 2 a slip, under 6 a mistake, then a blunder. */
const level = x => x < .15 ? 0 : x < .5 ? 1 : x < 2 ? 2 : x < 6 ? 3 : 4;
/* Score out of 100 from the big blinds given up, so one huge mistake can't hide behind easy folds. */
const score = (lost, hands) => Math.round(100 * Math.exp(-lost / (9 + 1.1 * hands)));
const LEAKS = {
  pf_loose: { name: 'Playing too many hands', fix: 'Fold more before the flop, above all from early seats.' },
  pf_tight: { name: 'Folding good starting hands', fix: 'Play more hands when you are on or near the button.' },
  pf_passive: { name: 'Calling instead of raising pre-flop', fix: 'If a hand is worth playing first in, raise it.' },
  pf_size: { name: 'Odd pre-flop bet sizes', fix: 'Open to about 2.5 to 3 big blinds, plus one for each player who has called.' },
  pf_call: { name: 'Playing weak hands against a raise', fix: 'Someone has shown strength, so continue with fewer hands than you would open.' },
  pf_over: { name: 'Folding too much to raises', fix: 'Look at who raised. Defend more against players who raise with anything.' },
  pf_flat: { name: 'Just calling with your best hands', fix: 'Re-raise your strongest hands so weaker ones pay to stay in.' },
  pf_wild: { name: 'Re-raising too much pre-flop', fix: 'Save re-raises for your best hands and a few good bluffs.' },
  pf_size3: { name: 'Odd re-raise sizes', fix: 'Re-raise to about 3 times the raise.' },
  call: { name: 'Calling when you should fold', fix: 'Compare your chance of winning with the price before you call.' },
  fold: { name: 'Folding when you should continue', fix: 'With a good price you only need to win some of the time.' },
  miss_value: { name: 'Missing bets with good hands', fix: 'Bet when worse hands will call.' },
  miss_bluff: { name: 'Missing good bluffs', fix: 'Bet draws and weak hands when opponents fold often enough.' },
  bad_bet: { name: 'Betting when checking is better', fix: 'If only better hands call and few hands fold, check.' },
  size: { name: 'Wrong bet size', fix: 'Bet bigger against callers and when draws are possible.' },
};
const STREET = ['Pre-flop', 'Flop', 'Turn', 'River'];
const pc = x => Math.round(x * 100) + '%';
const bbs = x => { const v = Math.round(x * 10) / 10; return v + ' big blind' + (v === 1 ? '' : 's'); };
function act(a, c) {
  if (a.t === 'fold') return 'fold'; if (a.t === 'call') return c.call > 0 ? 'call ' + c.call : 'check';
  return a.to >= c.maxTo ? 'go all-in for ' + a.to : c.cur > 0 ? 'raise to ' + a.to : 'bet ' + a.to;
}
function mix(g, R) { // rough make-up of one opponent's likely hands
  const t = table(g.board); let s = 0, m = 0, d = 0, w = 0;
  for (let i = 0; i < NC; i++) if (R.w[i] > 0) { if (t.hs[i] > .86) s += R.w[i]; else if (t.dr[i] > .15) d += R.w[i]; else if (t.hs[i] > .55) m += R.w[i]; else w += R.w[i]; }
  const z = s + m + d + w; return { strong: s / z, medium: m / z, draws: d / z, weak: w / z };
}
/* The most recent tell still on show from someone in the hand, on this street. */
function tellNow(g) { for (let i = g.log.length - 1; i >= 0 && g.log[i].st === g.st; i--) { const e = g.log[i]; if (e.tell && !g.folded[e.p]) return e; } return null; }
/* The opponent worth reading right now (whoever is betting, or the only one left) and what they probably hold. */
function readOn(g) {
  const live = []; for (let p = 0; p < g.stack.length; p++) if (p !== g.turn && !g.folded[p]) live.push(p);
  const p = g.agg >= 0 && live.includes(g.agg) && ctx(g).call > 0 ? g.agg : live.length === 1 ? live[0] : -1; if (p < 0 || !g.st) return null;
  return { p, mix: mix(g, rangeOf(g, p, styleOf(g, p), deadFor(g, g.cards[g.turn], p))) };
}
/* The human side of one decision: tells, tempers, habits, and what your own betting says. */
function people(g, a, c, R, bluffing) {
  const out = [], name = p => STYLES[g.styles[p]].name, t = tellNow(g), h = g.turn;
  if (t && STYLES[g.styles[t.p]]) {
    const s = STYLES[g.styles[t.p]], n = name(t.p), line = n + ' ' + s[t.tell] + '. ';
    if (s.acc <= .5) out.push({ k: 'Tell', t: line + s.why });
    else {
      const d = deadFor(g, g.cards[h], t.p), st = styleOf(g, t.p), x = mix(g, rangeOf(g, t.p, st, d)).strong, y = mix(g, rangeOf(g, t.p, st, d, true)).strong;
      out.push({ k: 'Tell', t: line + s.why + ' From ' + n + ' it ' + (s.acc > .7 ? 'usually' : 'slightly more often') + ' means ' + (t.tell === 'strong' ? 'strength' : 'weakness') + '. It moves a strong hand from ' + pc(y) + ' to ' + pc(x) + ' likely.' });
    }
  }
  const hot = R.map(x => x.p).filter(p => g.mood && g.mood[p] >= .3).sort((x, y) => g.mood[y] - g.mood[x])[0];
  if (hot !== undefined) out.push({ k: 'Mood', t: name(hot) + ' is steaming after losing a big pot, so expect looser calls and wilder bets. ' + (g.st ? 'Bet your good hands bigger and skip the fancy bluffs.' : 'Good hands go up in value here.') });
  if (g.st && a.t === 'raise') {
    const l = looksLike(g, a), real = l.strong + l.medium, aware = R.some(x => (STYLES[g.styles[x.p]] || SOLID).aware >= .5), only = R.length === 1 ? R[0].p : -1;
    if (bluffing && only >= 0 && STYLES[g.styles[only]].sticky > .1) out.push({ k: 'Who you\'re up against', t: name(only) + ' hardly ever folds, so there\'s nobody to bluff. Wait for a real hand.' });
    else if (bluffing) out.push({ k: 'Your story', t: 'From across the table, your betting this hand looks like a good hand about ' + pc(real) + ' of the time. ' + (real >= .7 ? 'That\'s a believable bluff.' : real >= .5 ? 'They have some reason to doubt it.' : 'It doesn\'t add up, so expect to get called.') });
    if (aware && Math.abs(g.image || 0) >= .25) out.push({ k: 'Your image', t: g.image < 0 ? 'You\'ve been folding a lot, so the players paying attention give your bets extra respect. ' + (bluffing ? 'That\'s when bluffs work.' : 'Don\'t expect many weak calls.') : 'You\'ve been betting a lot, so they\'ll call you lighter. ' + (bluffing ? 'It\'s a bad time to bluff.' : 'That gets your good hands paid.') });
  } else if (c.call > 0 && g.agg >= 0 && g.agg !== h && !g.folded[g.agg] && STYLES[g.styles[g.agg]] && !out.length) out.push({ k: 'Who you\'re up against', t: STYLES[g.styles[g.agg]].tip });
  return out.slice(0, 3);
}
/* Grades one decision. Pass an Analysis that is already running, or it makes one. */
function grade(snap, a, an, ms) {
  const BB = snap.bb || 10, g = snap, c = ctx(g), ch = chart(g), hole = g.cards[g.turn]; an = an || Analysis(snap);
  const kind = g.st ? c.call > 0 ? 'face' : 'bet' : c.raises ? 'vs' : 'open';
  const out = { st: g.st, kind, hole, board: g.board, pot: c.pot, call: c.call, pos: POS[c.o], a: { t: a.t, to: a.to || 0 }, did: act(a, c), c, lines: [], opps: [], rows: [], close: false };
  const made = g.st ? handName(hole.concat(g.board)) : '', dw = drawInfo(hole, g.board); out.made = made;
  for (const x of an.R) { const e = { p: x.p, style: g.styles[x.p] }; if (g.st) e.mix = mix(g, x); out.opps.push(e); }
  const run = () => { const t0 = Date.now(); while (!an.done() && Date.now() - t0 < (ms || 1200)) an.step(60); };
  if (ch) { // before the flop: the standard play is the yardstick, and the simulation says what leaving it cost against these players
    const k = ch.cls, nm = clsName(k), w = ch.w[a.t], p = PF[k], rgood = c.raises ? c.cur * 3 + c.callers * c.cur : BB * (3 + c.limps); out.chart = ch; out.best = ch.best; out.eq = an.equity(1500);
    const std = { t: ch.best, to: ch.best === 'raise' ? clamp(rgood, c.minTo, c.maxTo) : 0 }, mine = an.add(a), ref = an.add(std); run();
    const say = { fold: 'fold', call: c.call > 0 ? 'call ' + c.call : 'check', raise: (c.raises ? 're-raise to about ' : 'raise to about ') + std.to }; out.should = say[ch.best];
    const ev = o => mean(o.v) / BB, raw = mine === ref ? 0 : ev(ref) - ev(mine), se = mine === ref ? 0 : an.se(ref, mine) / BB, vf = an.opts.find(o => o.t === 'fold');
    const lo = c.raises ? c.cur * 2.2 : BB * 2, hi = c.raises ? c.cur * 4.6 + c.callers * c.cur : BB * (4.2 + c.limps * 1.5), size = a.t !== 'raise' ? 0 : a.to > hi ? 1 : a.to < lo ? -1 : 0;
    const ok = w >= .4 && !size, op = c.raises && g.opener !== g.turn && STYLES[g.styles[g.opener]] ? STYLES[g.styles[g.opener]].name : '', them = op ? 'against ' + op : 'at this table', sure = Math.abs(raw) > 2.5 * se;
    // Habits that cost against people even when this simulated table lets them slide: weak hands, folding clear ones, and huge pre-flop bets.
    const good = a.t === 'fold' && w < .1 && ch.play - p > .05, wild = size === 1 && a.to > hi * 2.5, far = w < .1 && a.t !== 'fold' && p - ch.play > .1; let note = '';
    if (ok) {
      out.g = w >= .9 ? 0 : 1; out.cost = 0;
      const loses = vf && a.t !== 'fold' && ev(mine) < -1 && -ev(mine) > 2.5 * an.se(vf, mine) / BB;
      if (loses) { out.g = 1; note = 'It\'s the standard play, but ' + them + ' it lost about ' + bbs(-ev(mine)) + ' on average. Folding is fine here too.'; }
      else if (a.t === 'fold') { const alt = an.opts.filter(o => o.t === 'call').find(o => ev(o) > 1 && ev(o) > 2.5 * an.se(o, mine) / BB); if (alt && op) note = 'You can play more hands ' + them + ', though. Calling made about ' + bbs(ev(alt)) + ' on average.'; }
    } else if (raw >= .5 && sure || wild || far && !(raw < 0 && sure) || good && !(op && raw < 0 && sure)) { out.cost = Math.max(raw, .5); out.g = level(out.cost); }
    else if (raw >= .5) { out.cost = 0; out.g = 1; out.close = true; }
    else { out.cost = Math.max(0, raw); out.g = 1; note = a.t === 'call' && ch.best === 'raise' ? 'Calling did fine at this table, but make ' + (c.raises ? 're-raising' : 'raising') + ' your habit here. It can win the pot at once, and it makes your good hands harder to read.' : raw < -.5 && sure && op ? 'By the book you\'d ' + out.should + ', but ' + them + ' your play did better by about ' + bbs(-raw) + '.' : 'By the book you\'d ' + out.should + ', but ' + them + ' your play gave up almost nothing.'; }
    if (out.g > 1) out.leak = a.t === 'fold' ? c.raises ? 'pf_over' : 'pf_tight' : size && w >= .4 ? c.raises ? 'pf_size3' : 'pf_size' : ch.best === 'fold' ? c.raises ? 'pf_call' : 'pf_loose' : ch.best === 'raise' ? c.raises ? 'pf_flat' : 'pf_passive' : 'pf_wild';
    const pl = pc(ch.play);
    if (c.raises === 0 && c.o !== 2) out.lines.push(c.limps ? 'From here you can play about ' + pl + ' of hands once someone has limped.' : (c.o === 0 || c.o === 1 ? 'Few players are left to act, so you can open about ' : (c.o === 3 ? 8 : 11 - c.o) + ' players still act after you, so open only about ') + pl + ' of hands.');
    else if (c.o === 2 && !c.raises) out.lines.push('You see the flop for free. Raise only your stronger hands.');
    else out.lines.push('Against a typical raise here, continue with about ' + pl + ' of hands and re-raise about ' + pc(ch.raise) + '.');
    out.lines.push(nm + (p > .5 ? ' is in the weaker half of starting hands.' : ' ranks around the top ' + Math.max(1, Math.round(p * 100)) + '% of starting hands.') + (note ? '' : out.close ? ' These two plays came out too close to separate.' : ok ? w >= .9 ? ' This is the standard play.' : ' It\'s a borderline hand here, so either choice is fine.' : ''));
    if (note) out.lines.push(note);
    if (out.g > 1) out.lines.push(size === 1 ? (ch.best === 'fold' ? 'That\'s far too much to risk with a hand that isn\'t strong enough for this seat.' : 'Your size is too big. Weaker hands fold and better ones stay in.') : size === -1 && w >= .4 ? 'Your size is too small. It gives everyone a cheap look at the flop.' : ch.best === 'fold' ? 'It isn\'t strong enough for this seat.' : a.t === 'fold' ? 'That\'s good enough to play here.' : ch.best === 'raise' ? 'Raising can win the pot at once and makes weaker hands pay.' : 'Raising pushes out weaker hands and leaves you against better ones.');
    out.table = [ref, mine, vf].filter((o, i, x) => o && x.indexOf(o) === i).map(o => ({ name: act(o, c), ev: ev(o), mine: o === mine, std: o === ref })); out.n = an.n;
    out.people = people(g, a, c, an.R, false); return out;
  }
  const mine = an.add(a); run();
  // First in before the flop, just calling isn't used as the yardstick: it only looks good here because these opponents raise so often.
  const limpy = g.st === 0 && c.raises === 0 && c.call > 0 && a.t !== 'call', m = an.opts.map(o => mean(o.v) / BB), top = Math.max(...m.filter((x, i) => !(limpy && an.opts[i].t === 'call'))), b = m.findIndex((x, i) => x === top && !(limpy && an.opts[i].t === 'call')), best = an.opts[b], mi = an.opts.indexOf(mine);
  const raw = m[b] - m[mi], se = mi === b ? 0 : an.se(best, mine) / BB, need = c.call > 0 ? c.call / (c.win + c.call) : 0;
  out.close = raw >= .5 && raw < 2.5 * se; out.g = out.close ? 1 : level(raw); out.cost = out.close ? 0 : raw;
  const shown = out.g < 1 ? mine : best; out.best = shown.t; out.should = act(shown, c); out.eq = an.eq(); out.need = need; out.n = an.n;
  out.rows = an.opts.map((o, i) => ({ name: act(o, c), ev: m[i], loss: Math.max(0, m[b] - m[i]), mine: i === mi, best: i === b, fold: o.t === 'raise' ? o.fold / (o.v.length || 1) : 0, called: o.cn ? o.cw / o.cn : 0 })).sort((x, y) => y.ev - x.ev);
  const e = out.eq, bf = best.t === 'raise' ? best.fold / best.v.length : 0, bq = best.cn ? best.cw / best.cn : 0, mf = mine.t === 'raise' ? mine.fold / mine.v.length : 0, mq = mine.cn ? mine.cw / mine.cn : 0;
  const nO = an.R.length, who = nO === 1 ? STYLES[g.styles[an.R[0].p]].name : nO + ' opponents', bad = out.g > 1;
  if (g.st) out.lines.push('You have ' + (/^(Pair|Straight|Flush|Full|Royal)/.test(made) ? 'a ' : '') + made.charAt(0).toLowerCase() + made.slice(1) + (dw.name ? ' with ' + dw.name + ' (' + dw.outs + ' outs)' : '') + '. Against the hands ' + who + ' would play this way, you win about ' + pc(e) + '.');
  else out.lines.push('Against the hands ' + who + ' would play this way, you win about ' + pc(e) + '.');
  if (c.call > 0) out.lines.push('Calling costs ' + c.call + ' to win ' + c.win + ', so you need ' + pc(need) + ' to break even.' + (g.st < 3 && c.stack > c.call ? ' Later betting shifts that a little.' : ''));
  if (out.close) out.lines.push('This one is too close to call. Your move and the top choice came out about even, so go with your read of the player.');
  else if (bad) {
    if (a.t === 'fold') { out.leak = 'fold'; out.lines.push(e >= need ? 'You win often enough to continue, so folding gives up money.' : best.t === 'raise' ? 'Folding misses a good chance to raise. Everyone folds about ' + pc(bf) + ' of the time.' : 'You\'re a little short on price, but what you can win on later cards makes up for it.'); }
    else if (best.t === 'fold') { out.leak = a.t === 'call' ? 'call' : 'bad_bet'; out.lines.push(a.t === 'call' ? (e < need ? 'You don\'t win often enough for that price.' : 'The price looks close, but you\'d face more bets and rarely improve.') : 'They fold only about ' + pc(mf) + ' of the time, and when called you win just ' + pc(mq) + '.'); }
    else if (a.t === 'call' && best.t === 'raise') { const v = bq > .5 || e > .55; out.leak = v ? 'miss_value' : 'miss_bluff'; out.lines.push(v ? 'You\'re ahead often enough to ' + (c.call > 0 ? 'raise' : 'bet') + ' for value. When called you still win about ' + pc(bq) + '.' : 'A ' + (c.call > 0 ? 'raise' : 'bet') + ' wins the pot at once about ' + pc(bf) + ' of the time' + (g.st < 3 ? ', and you can still improve when called.' : '.')); }
    else if (a.t === 'raise' && best.t === 'call') { out.leak = 'bad_bet'; out.lines.push('This makes weaker hands fold and stronger ones continue. When called you win only ' + pc(mq) + '.'); }
    else { out.leak = 'size'; const bluff = mq < .4 && e < .45; out.lines.push(best.to > mine.to
      ? (bluff ? 'This is a bluff, and a bigger bet works more often. Everyone folds about ' + pc(bf) + ' of the time, against ' + pc(mf) + ' for your size.' : bf > mf + .08 ? 'A bigger size wins the pot at once more often, about ' + pc(bf) + ' against ' + pc(mf) + ', and charges more to anyone who calls.' : 'A bigger size earns more, because worse hands still call it.')
      : (bluff ? 'This is a bluff, and a smaller one risks less. Everyone folds about ' + pc(bf) + ' of the time, against ' + pc(mf) + ' for your size.' : 'A smaller size risks less and keeps more weaker hands in.')); }
  } else if (a.t === 'raise') out.lines.push('They all fold about ' + pc(mf) + ' of the time. When called you win about ' + pc(mq) + '.');
  else if (a.t === 'fold') out.lines.push('Continuing loses money on average, so letting it go is right.');
  else if (c.call > 0) out.lines.push(e >= need ? 'You\'re getting the right price.' : 'What you can win later makes up for the slightly high price.');
  else out.lines.push('Checking keeps the pot small and keeps weaker hands in.');
  out.people = people(g, a, c, an.R, a.t === 'raise' && mq < .4 && e < .45); return out;
}

/* ---------- practice spots ---------- */
const DRILLS = {
  open: { name: 'Opening hands', test: (g, c) => c.st === 0 && c.raises === 0 && c.o !== 2 },
  vsraise: { name: 'Facing a raise pre-flop', test: (g, c) => c.st === 0 && c.raises > 0 && !!chart(g) },
  bet: { name: 'Bet or check', test: (g, c) => c.st > 0 && c.call === 0 },
  facing: { name: 'Facing a bet', test: (g, c) => c.st > 0 && c.call > 0 },
  river: { name: 'River decisions', test: (g, c) => c.st === 3 },
  read: { name: 'Read the player', test: (g, c) => c.st > 0 && c.call > 0 && !!tellNow(g) },
};
const LEAKDRILL = { pf_loose: 'open', pf_tight: 'open', pf_passive: 'open', pf_size: 'open', pf_call: 'vsraise', pf_over: 'vsraise', pf_flat: 'vsraise', pf_wild: 'vsraise', pf_size3: 'vsraise', call: 'facing', fold: 'facing', miss_value: 'bet', miss_bluff: 'bet', bad_bet: 'bet', size: 'bet' };
/* Sometimes one player arrives already annoyed about an earlier hand. */
function someMood(styles, hero, r) { const N = styles.length, m = Array(N).fill(0); if (r() < .45) { const p = (hero + 1 + (r() * (N - 1) | 0)) % N, s = STYLES[styles[p]]; if (s && s.temper > .25) m[p] = .5 + .4 * s.temper; } return m; }
/* Deals until you have a hand with a real decision, and remembers how the others played before you. A few close folds are left in. */
function dealPlayable(styles, hero, r, o) {
  r = r || Math.random; const N = styles.length, mood = o && o.mood || someMood(styles, hero, r); let start = null, moves = [];
  for (let t = 0; t < 400; t++) {
    const g = newHand(Object.assign({ btn: r() * N | 0, stacks: Array(N).fill(START), styles, hero, rng: r, mood }, o)); start = JSON.parse(JSON.stringify(g)); moves = [];
    while (!g.done && g.turn !== hero) { const a = botAct(g, r()); moves.push(a); apply(g, a); }
    if (g.done || g.st) continue; const x = chart(g); if (!x || x.w.fold <= .7 || PF[x.cls] - x.play < .06 && r() < .25) break;
  }
  return { g: start, moves };
}
function spot(kind, styles, hero, r) {
  r = r || Math.random; const D = DRILLS[kind]; let any = null;
  for (let t = 0; t < 1500; t++) {
    const g = newHand({ btn: r() * N | 0, stacks: Array(N).fill(START), styles, hero, rng: r, mood: someMood(styles, hero, r) });
    while (!g.done) {
      if (g.turn !== hero) { apply(g, botAct(g, r())); showTell(g, r(), r()); continue; }
      const c = ctx(g);
      if (D.test(g, c)) {
        any = g; let keep = true;
        if (c.st === 0) { const x = chart(g); if (x) { const d = PF[x.cls] - x.play; keep = Math.abs(d) < .13 || r() < .12; } }
        else if (c.call > 0) { const h = table(g.board).hs[comboId(...g.cards[hero])]; keep = h > .4 && h < .96 || r() < .3; }
        if (keep) return g; break;
      }
      const m = botMove(c, SOLID, g.cards[hero], g.board, r()); if (m.t === 'fold' && c.st === 0 && r() < .5 && c.call < 60) m.t = 'call'; apply(g, m);
      if (g.folded[hero]) break;
    }
  }
  return any;
}
return { BB, SB, START, N, RS, SS, POS, POSS, STREET, STYLES, SOLID, GRADES, LEAKS, DRILLS, LEAKDRILL, PF, CLS, C1, C2, rng, cs, parseCard, evalCards, handName, clsOf, clsName, clsCombos, comboId,
  off, newHand, legal, apply, settle, potOf, ctx, policy, botMove, botAct, chart, snapshot, ranges, rangeOf, looksLike, mix, tellNow, readOn, showTell, aftermath, peek, swapHand, hashU, shuffle, styleOf, score, level, dealPlayable, table, drawInfo, Analysis, grade, act, bbs, pc, spot, parseRange, mean };
}
if (typeof module !== 'undefined') module.exports = PokerCore;
