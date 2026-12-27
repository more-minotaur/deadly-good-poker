/* The page: menus, table, coach panel, reviews, drills and the mistake tracker. */
{
const K = PokerCore(), R = NightRules(K), $ = id => document.getElementById(id), HERO = 0;
const GC = ['gold', 'green', 'blue', 'orange', 'red'], fmt = n => Math.round(n).toLocaleString('en-US'), signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n));
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem('dgp.' + k)); return v === null ? d : v; } catch (e) { return d; } };
const save = (k, v) => { try { v === null ? localStorage.removeItem('dgp.' + k) : localStorage.setItem('dgp.' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } };
const set = Object.assign({ sound: true, styles: true, fast: false, crt: true, odds: 'some', reads: 'some', music: true, talk: true, timer: true, felt: 'emerald', face: 'classic' }, load('set', {}));
let hist = load('hist', []), oddsLog = load('odds', []), readLog = load('reads', []), book = load('book', {}), S = null, run = 0, onKey = null;
const MODES = { coach: 'Coach every move', one: 'One hand', ten: 'Ten hands', drill: 'Practice', night: 'The Long Night', sng: 'Last One Standing', duel: 'Duel', daily: 'Daily Five', replay: 'Rewind' };

/* ---------- the coach runs in a worker, so the table never stutters ---------- */
function Brain(K, post) {
  let an = null, key = '', t = 0;
  const tick = () => { t = 0; if (an && !an.done()) { an.step(60); t = setTimeout(tick, 4); } };
  const use = d => { if (d.key !== key) { an = K.Analysis(d.snap); key = d.key; } return an; };
  return d => {
    if (d.type === 'warm') { use(d); if (!K.chart(d.snap) && !t) tick(); }
    else if (d.type === 'eq') post({ id: d.id, r: use(d).equity(2500) });
    else post({ id: d.id, r: K.grade(d.snap, d.a, use(d), 1200) });
  };
}
let brain; const waiting = new Map(); let mid = 0;
const got = d => { const f = waiting.get(d.id); if (f) { waiting.delete(d.id); f(d.r); } };
const local = () => { const b = Brain(K, got); return d => setTimeout(() => b(d), 0); };
try {
  const w = new Worker(URL.createObjectURL(new Blob([PokerCore.toString() + ';const Brain=' + Brain.toString() + ';const b=Brain(PokerCore(),m=>postMessage(m));onmessage=e=>b(e.data);'], { type: 'text/javascript' })));
  const sent = new Map(); brain = d => { if (d.id) sent.set(d.id, d); w.postMessage(d); };
  w.onmessage = e => { sent.delete(e.data.id); got(e.data); };
  w.onerror = () => { brain = local(); for (const d of sent.values()) brain(d); sent.clear(); };
} catch (e) { brain = local(); }
const ask = d => new Promise(ok => { d.id = ++mid; waiting.set(d.id, ok); brain(d); });

/* ---------- small pieces ---------- */
const face = (c, k = 0, cls = '') => `<div class="card ${cls}" style="--k:${k}"><i class="face s${c & 3}"><b>${K.RS[c >> 2] === 'T' ? '10' : K.RS[c >> 2]}</b><img src="${Art.pips[c & 3]}" alt="${['clubs', 'diamonds', 'hearts', 'spades'][c & 3]}"><em aria-hidden="true">${K.RS[c >> 2] === 'T' ? '10' : K.RS[c >> 2]}</em></i></div>`;
const mini = c => `<span class="mini s${c & 3}">${K.RS[c >> 2] === 'T' ? '10' : K.RS[c >> 2]}<img src="${Art.pips[c & 3]}" alt="${['clubs', 'diamonds', 'hearts', 'spades'][c & 3]}"></span>`;
const minis = (a, b = []) => `<span class="minis">${a.map(mini).join('')}${b.length ? '<u></u>' + b.map(mini).join('') : ''}</span>`;
const who = (g, p) => p === HERO ? 'You' : K.STYLES[g.styles[p]].name;
class Stop extends Error {}
const wait = async ms => { const r = run; await new Promise(f => setTimeout(f, ms)); if (r !== run) throw new Stop(); };
const until = async p => { const r = run, v = await p; if (r !== run) throw new Stop(); return v; };
const show = id => { if ($(id).hidden) for (const x of document.querySelectorAll('.fx:not(.conf)')) x.remove(); for (const v of document.querySelectorAll('.view')) v.hidden = v.id !== id; $(id).scrollTop = 0; onKey = null; };
const shake = () => { const f = $('felt'); f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); };
function story(g) { // what has happened, street by street, leaving out folds
  const out = [];
  for (let s = 0; s <= g.st && s < 4; s++) {
    const e = g.log.filter(x => x.st === s && x.a.t !== 'fold').map(x => { const y = x.p === HERO; return (y ? 'you' : who(g, x.p)) + ' ' + (x.a.t === 'raise' ? (x.a.to >= x.c.maxTo ? (y ? 'go' : 'goes') + ' all-in for ' : x.c.cur ? (y ? 'raise' : 'raises') + ' to ' : (y ? 'bet ' : 'bets ')) + x.a.to : x.c.call ? (y ? 'call' : 'calls') : y ? 'check' : 'checks'); });
    if (e.length) out.push(K.STREET[s] + ': ' + e.join(', ') + '.');
    const t = s === g.st && K.tellNow(g); if (t && !g.done) out[out.length - 1] += ` ${who(g, t.p)} ${K.STYLES[g.styles[t.p]][t.tell]}.`;
  }
  return out;
}

/* ---------- table ---------- */
const shown = {};
function cards(id, list, slots = 0) { // only animates cards that are new
  const el = $(id), key = list.join(), old = shown[id] || []; if (el.dataset.k === key && el.childElementCount) return;
  const keep = old.length && old.every((c, i) => c === list[i]) ? old.length : 0; let h = '';
  list.forEach((c, i) => h += face(c, i < keep ? i : i - keep, i < keep ? '' : 'in')); for (let i = list.length; i < slots; i++) h += '<div class="slot"></div>';
  el.innerHTML = h; el.dataset.k = key; shown[id] = list.slice(); for (let i = keep; i < list.length; i++) setTimeout(() => Art.play('card'), (i - keep) * 70);
}
function table(o = {}) {
  const g = S.g, mine = !g.done && g.turn === HERO ? K.legal(g) : null, N = g.stack.length, fog = S.mode === 'night' && S.night.twist === 'fog' && !g.done, tags = set.styles && !dark(); strip();
  $('mname').textContent = MODES[S.mode]; $('mcount').textContent = S.mode === 'ten' ? `Hand ${S.n} of 10` : S.mode === 'coach' ? `Hand ${S.n}` : S.mode === 'drill' ? K.DRILLS[S.kind].name : S.mode === 'daily' ? `Hand ${S.n} of 5` : S.mode === 'night' ? `Room ${S.night.room + 1} of ${R.ROOMS.length}` : knockout() ? `Hand ${S.n}, blinds ${S.bb / 2}/${S.bb}` : S.mode === 'replay' ? 'Same cards, new choices' : 'Review at the end';
  $('pot').textContent = fog ? '?' : fmt(K.potOf(g)); $('tocall').textContent = mine ? fmt(mine.call) : '0'; $('chips').textContent = fmt(g.stack[HERO]);
  $('netl').textContent = S.mode === 'drill' ? 'Good answers' : 'Won or lost'; $('net').textContent = S.mode === 'drill' ? `${S.good} of ${S.count}` : signed(S.net);
  let h = '';
  $('opps').style.setProperty('--n', N - 1); $('opps').style.setProperty('--m', N === 6 ? 5 : N === 7 ? 3 : Math.min(4, N - 1)); $('opps').classList.toggle('few', N < 8);
  for (let k = 1; k < N; k++) {
    const p = (HERO + k) % N, s = K.STYLES[g.styles[p]], last = [...g.log].reverse().find(e => e.p === p && (e.st === g.st || g.done)), blind = K.off(g, p);
    let txt = '', col = ''; if (g.folded[p]) txt = 'Folded'; else if (o.win && o.win[p]) { txt = 'Wins ' + fmt(o.win[p]); col = 'gold'; } else if (g.stack[p] === 0) { txt = 'All-in'; col = 'red'; } else if (last) { const raised = last.a.t === 'raise'; txt = raised ? (last.c.cur ? 'Raise ' : 'Bet ') + last.a.to : last.c.call ? 'Call ' + (last.c.bet + last.c.call) : 'Check'; col = raised ? 'orange' : last.c.call ? 'blue' : 'grey'; }
    else if (g.st === 0 && (blind === 1 || blind === 2)) { txt = blind === 1 ? 'Small ' + g.bet[p] : 'Big ' + g.bet[p]; col = 'grey'; }
    const tell = !g.done && !g.folded[p] && [...g.log].reverse().find(e => e.p === p && e.st === g.st && e.tell), hot = g.mood && g.mood[p] >= .3, seen = g.known && g.known[p] !== undefined;
    const open = o.reveal && (o.reveal === 'all' || !g.folded[p]);
    h += `<button class="seat${g.folded[p] ? ' out' : ''}${!g.done && g.turn === p ? ' turn' : ''}${o.win && o.win[p] ? ' win' : ''}${hot ? ' hot' : ''}" data-p="${p}" aria-label="${s.name}, ${fmt(g.stack[p])} chips${txt ? ', ' + txt : ''}${hot ? ', steaming' : ''}${tell ? ', ' + s[tell.tell] : ''}">${tell ? `<span class="tl">${cap(s[tell.tell])}</span>` : hot ? '<span class="tl steam">Steaming</span>' : ''}${p === g.btn ? '<span class="d" title="Dealer button">D</span>' : ''}<img src="${Art.faces[g.styles[p]]}" alt=""><b>${s.name}</b>${tags ? `<span class="tag">${s.tag}</span>` : ''}<span class="st">${fmt(g.stack[p])}</span>${open ? minis(g.cards[p]) : seen ? minis([g.known[p]]) : ''}<span class="do ${col}${o.fresh === p ? ' new' : ''}">${txt}</span></button>`;
  }
  $('opps').innerHTML = h; cards('board', g.board, 5); cards('hole', g.cards[HERO]);
  $('me').classList.toggle('out', g.folded[HERO]);
  const made = g.st && !g.folded[HERO] ? K.handName(g.cards[HERO].concat(g.board)) : '';
  $('meinfo').innerHTML = `<b>${made || K.POS[K.off(g, HERO)]}</b><span>${made ? K.POS[K.off(g, HERO)] : g.folded[HERO] ? 'You folded' : 'Your seat this hand'}${g.btn === HERO ? ' <span class="d">(dealer)</span>' : ''}</span>${g.bet[HERO] ? `<br><span class="d">In front of you: ${fmt(g.bet[HERO])}</span>` : ''}`;
  const st = story(g); $('story').textContent = o.msg || (S.mode === 'drill' ? st.join(' ') : st[st.length - 1]) || 'Cards are out.';
  $('quip').innerHTML = S.quip ? `<b>${who(g, S.quip.p)}:</b> ${S.quip.t}` : ''; $('quip').hidden = !S.quip;
}
$('opps').addEventListener('click', e => {
  const b = e.target.closest('.seat'); if (!b) return; const tags = set.styles && !dark(), s = K.STYLES[S.g.styles[b.dataset.p]], t = $('tip'); Art.play('click');
  if (!t.hidden && t.dataset.p === b.dataset.p) { t.hidden = true; return; }
  t.dataset.p = b.dataset.p; t.innerHTML = `<b>${s.name}${tags ? ': ' + s.tag.toLowerCase() : ''}</b><br>${tags ? s.tip : dark() ? 'The lights are out, so work this one out from the betting.' : 'Playing styles are hidden. Watch how they bet, or turn styles on in Settings.'}${S.g.mood && S.g.mood[b.dataset.p] >= .3 ? '<br>Steaming after losing a big pot, so looser and wilder than usual.' : ''}${bookLines(S.g.styles[b.dataset.p]).map(x => '<br>' + x).join('')}`; t.style.top = $('opps').getBoundingClientRect().bottom - $('table').getBoundingClientRect().top + 8 + 'px'; t.hidden = false;
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('.seat,#tip,.ch,.twist')) $('tip').hidden = true; });
$('hole').addEventListener('pointermove', e => { const c = e.target.closest('.card'); if (!c) return; const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; c.firstElementChild.style.cssText = `animation:none;transform:rotateY(${x * 26}deg) rotateX(${-y * 26}deg) scale(1.05)`; });
$('hole').addEventListener('pointerout', e => { const c = e.target.closest('.card'); if (c) c.firstElementChild.style.cssText = ''; });

/* waits for one of the buttons in an element */
function choose(el, keys = {}) {
  return until(new Promise(ok => {
    const fin = v => { el.onclick = null; onKey = null; Art.play('click'); ok(v); };
    el.onclick = e => { const b = e.target.closest('[data-v]'); if (b && !b.disabled) fin(b.dataset.v); };
    onKey = k => { if (keys[k]) { fin(keys[k]); return true; } };
  }));
}

async function oddsPrompt(snap, key) {
  const eq = ask({ type: 'eq', snap, key }), n = K.ranges(snap).length, a = $('acts');
  a.innerHTML = `<form class="ask"><label for="guess">What's your chance of winning against ${n === 1 ? 'this opponent' : 'these ' + n + ' opponents'}?</label><input type="range" id="guess" min="0" max="100" value="50"><output id="gout" for="guess">50%</output><button class="btn purple" data-v="ok" type="submit">Lock it in</button></form>`;
  a.querySelector('form').onsubmit = e => e.preventDefault(); $('guess').oninput = e => $('gout').textContent = e.target.value + '%';
  await choose(a, { Enter: 'ok' }); const mine = +$('guess').value, real = Math.round(await until(eq) * 100), d = Math.abs(mine - real);
  oddsLog.push([mine, real]); oddsLog = oddsLog.slice(-300); save('odds', oddsLog); Art.play(d <= 8 ? 'good' : 'click');
  a.innerHTML = `<div class="ask"><span>You said ${mine}%. It's about <output>${real}%</output>. ${d <= 4 ? 'Spot on.' : d <= 10 ? 'Close.' : mine > real ? 'You were too hopeful.' : 'You were too gloomy.'}</span><button class="btn purple" data-v="ok">Now play</button></div>`;
  await choose(a, { Enter: 'ok', ' ': 'ok' }); return [mine, real];
}

const HOLD = [['strong', 'Strong hand'], ['medium', 'Medium hand'], ['draws', 'Drawing'], ['weak', 'Weak or bluffing']];
async function readPrompt(snap, x) {
  const a = $('acts'), t = K.tellNow(snap), n = who(snap, x.p), s = K.STYLES[snap.styles[x.p]];
  a.innerHTML = `<div class="ask"><span>${t && t.p === x.p ? `${n} ${s[t.tell]}. ` : ''}What do you think ${n} has?</span><div class="row reads">${HOLD.map(([k, l]) => `<button class="btn purple" data-v="${k}">${l}</button>`).join('')}</div></div>`;
  const pick = await choose(a, { 1: 'strong', 2: 'medium', 3: 'draws', 4: 'weak' }), top = Math.max(...HOLD.map(h => x.mix[h[0]])), best = HOLD.find(h => x.mix[h[0]] === top)[0];
  const r = { style: snap.styles[x.p], pick, best, mix: x.mix, ok: x.mix[pick] >= top - .08 ? 2 : x.mix[pick] >= top * .6 ? 1 : 0 };
  readLog.push(r.ok); readLog = readLog.slice(-300); save('reads', readLog); return r;
}
const readHTML = r => `<p class="ln"><b class="k">Your read:</b> ${HOLD.find(h => h[0] === r.pick)[1].toLowerCase()}. ${r.ok === 2 ? 'That\'s the most likely answer' : r.ok === 1 ? 'Possible, but ' + HOLD.find(h => h[0] === r.best)[1].toLowerCase() + ' is a bit more likely' : HOLD.find(h => h[0] === r.best)[1] + ' is much more likely'}, going by the betting and what they gave away.</p>`;

/* ---------- notebook: only what you've actually seen each opponent do ---------- */
const leaf = k => book[k] = book[k] || { n: 0, in: 0, up: 0, shown: 0, weak: 0, s: [0, 0], w: [0, 0] };
function noteHand(g) { for (let p = 0; p < g.stack.length; p++) if (p !== HERO && K.STYLES[g.styles[p]]) { const b = leaf(g.styles[p]), m = g.log.filter(e => e.p === p && e.st === 0); b.n++; if (m.some(e => e.a.t === 'raise' || e.a.t === 'call' && e.c.call)) b.in++; if (m.some(e => e.a.t === 'raise')) b.up++; } save('book', book); }
function noteCards(g, p) { // their cards are face up, so compare them with how they acted
  const b = leaf(g.styles[p]), bets = g.log.filter(e => e.p === p && e.st && e.a.t === 'raise'), hsAt = st => K.table(g.run.slice(0, st + 2)).hs[K.comboId(...g.cards[p])];
  if (bets.length) { b.shown++; if (hsAt(bets[bets.length - 1].st) < .5) b.weak++; }
  for (const e of g.log) if (e.p === p && e.tell) { const q = e.tell === 'strong' ? b.s : b.w, h = hsAt(e.st); if (h > .8 || h < .5) { q[0]++; if (h > .8) q[1]++; } }
  save('book', book);
}
function bookLines(k) {
  const b = book[k], s = K.STYLES[k], out = []; if (!b) return out;
  if (b.n >= 5) out.push(`Has played ${K.pc(b.in / b.n)} of hands and raised ${K.pc(b.up / b.n)}, over ${b.n} hands.`);
  if (b.shown) out.push(`Weak hand after betting: ${b.weak} of ${b.shown} seen.`);
  for (const [q, t] of [[b.s, s.strong], [b.w, s.weak]]) if (q[0]) out.push(`${cap(t)}: strong hand ${q[1]} of ${q[0]} seen.`);
  return out;
}
function bookPage() {
  show('book'); $('book').innerHTML = `<div class="page"><h1>Notebook</h1><p>What you've seen each opponent do, across every game. The more hands you see to the end, the more it fills up. After a hand, Show all cards adds notes too.</p><div class="cards">${[...Object.keys(K.STYLES), ...(book.house ? ['house'] : [])].map(k => { const s = K.STYLES[k], l = bookLines(k); return `<article class="panel note"><img src="${Art.faces[k]}" alt=""><div><h3>${s.name}</h3>${set.styles ? `<p class="sm">${s.tag}</p>` : ''}${l.length ? l.map(x => `<p>${x}</p>`).join('') : '<p>Nothing noted yet.</p>'}</div></article>`; }).join('')}</div><div class="row"><button class="btn green" data-menu>Menu</button></div></div>`;
}

async function heroTurn() {
  const g = S.g, snap = K.snapshot(g), c = K.ctx(g), L = K.legal(g), key = run + ':' + S.n + ':' + S.count + ':' + g.log.length + ':' + S.nonce, full = JSON.stringify(g), night = S.mode === 'night' ? S.night : null;
  brain({ type: 'warm', snap, key }); persist(); Art.play('turn'); let guess = null, read = null; const x = g.st ? K.readOn(snap) : null, tl = K.tellNow(g);
  const spot = [S.n, S.count, g.log.length, run].join(':'), ask1 = S.asked !== spot; S.asked = spot;
  if (!ask1) { /* already asked on this turn, before a charm was used */ }
  else if (x && !(night && R.has(night, 'bird')) && (S.kind === 'read' || set.reads === 'all' || set.reads === 'some' && Math.random() < (night ? .5 : tl && tl.p === x.p ? .6 : .2))) read = S.read = await readPrompt(snap, x);
  else if (g.st > 0 && !(night && R.has(night, 'abacus')) && (set.odds === 'all' || set.odds === 'some' && Math.random() < .3)) guess = await oddsPrompt(snap, key);
  if (ask1) S.read = read; else read = S.read;
  const P = c.pot + c.call, r5 = x => Math.max(L.minTo, Math.min(L.maxTo, Math.round(x / 5) * 5));
  let pre = g.st === 0 ? (c.raises ? [['2.5x', c.cur * 2.5], ['3x', c.cur * 3], ['4x', c.cur * 4]] : [['2.5 blinds', g.bb * 2.5], ['3 blinds', g.bb * 3], ['4 blinds', g.bb * 4]]) : c.call ? [['Half pot', c.cur + P * .5], ['¾ pot', c.cur + P * .75], ['Pot', c.cur + P]] : [['⅓ pot', c.pot / 3], ['⅔ pot', c.pot * 2 / 3], ['Pot', c.pot]];
  pre = pre.filter((x, i) => r5(x[1]) < L.maxTo && !pre.slice(0, i).some(y => r5(y[1]) === r5(x[1]))); let to = pre.length ? r5(pre[Math.min(1, pre.length - 1)][1]) : L.maxTo; pre.push(['All-in', L.maxTo]);
  const a = $('acts');
  const hint = night && g.st > 0 && (R.has(night, 'abacus') || x && R.has(night, 'bird')), clock = night && night.twist === 'clock' && set.timer; let tick = 0;
  const pick = await until(new Promise(ok => {
    a.innerHTML = (clock ? '<div class="clock"><i></i></div>' : '') + (hint ? '<div class="hint" id="hint"></div>' : '') + (L.canRaise ? `<div class="sizes">${pre.map((x, i) => `<button class="btn grey" data-i="${i}">${x[0]}</button>`).join('')}<input type="range" id="size" aria-label="Bet size" min="${L.minTo}" max="${L.maxTo}" step="5"></div>` : '') +
      `<div class="big">${L.call ? '<button class="btn red" data-do="fold">Fold</button>' : ''}<button class="btn blue" data-do="call">${L.call ? (L.call >= g.stack[HERO] ? 'All-in ' : 'Call ') + fmt(L.call) : 'Check'}</button>${L.canRaise ? '<button class="btn orange" data-do="raise" id="rbtn"></button>' : ''}</div>`;
    const upd = () => { if (!L.canRaise) return; $('size').value = to; $('rbtn').textContent = to >= L.maxTo ? 'All-in ' + fmt(to) : (c.cur ? 'Raise to ' : 'Bet ') + fmt(to); a.querySelectorAll('[data-i]').forEach((b, i) => b.classList.toggle('on', r5(pre[i][1]) === to)); };
    const fin = t => { a.onclick = null; onKey = onCharm = null; clearTimeout(tick); a.innerHTML = ''; ok(t === 'raise' ? { t, to } : { t }); };
    if (night) onCharm = k => { fin('charm:' + k); }; if (clock) { const r0 = run; tick = setTimeout(() => { if (r0 === run) fin(L.call ? 'fold' : 'call'); }, 20000); }
    if (hint) { const bits = []; if (x && R.has(night, 'bird')) { const m = HOLD.map(h => [x.mix[h[0]], h[1]]).sort((p, q) => q[0] - p[0]); bits.push(`Little Bird: ${who(g, x.p)} probably has ${{ 'Strong hand': 'a strong hand', 'Medium hand': 'a medium hand', Drawing: 'a draw', 'Weak or bluffing': 'nothing much' }[m[0][1]]} (${K.pc(m[0][0])}).`); } const put = () => { if ($('hint')) $('hint').textContent = bits.join(' '); }; put(); if (R.has(night, 'abacus')) ask({ type: 'eq', snap, key }).then(e => { bits.push(`Abacus: you win about ${K.pc(e)}.`); put(); }); }
    a.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.i) { to = r5(pre[b.dataset.i][1]); Art.play('click'); upd(); } else if (b.dataset.do) fin(b.dataset.do); };
    if (L.canRaise) $('size').oninput = e => { to = +e.target.value >= L.maxTo - 5 ? L.maxTo : +e.target.value; upd(); };
    onKey = k => { k = k.toLowerCase(); if (k === 'f' && L.call) fin('fold'); else if (k === 'c') fin('call'); else if (k === 'r' && L.canRaise) fin('raise'); else if (L.canRaise && k >= '1' && k <= String(pre.length)) { to = r5(pre[k - 1][1]); upd(); } else if (L.canRaise && (k === 'arrowup' || k === 'arrowdown')) { to = r5(to + (k === 'arrowup' ? 5 : -5)); upd(); } else return false; return true; };
    upd();
  }));
  if (pick.t.startsWith('charm:')) { useCharm(pick.t.slice(6)); table(); return heroTurn(); }
  const rec = { snap, full, a: pick, hand: S.n, guess, read, hot: S.sting > 0, res: null, story: story(g) }; S.recs.push(rec); rec.p = judge(rec, key); return { pick, rec };
}
function judge(rec, key) { return ask({ type: 'grade', snap: rec.snap, a: rec.a, key: key || 'r' + Math.random() }).then(r => { rec.res = r; rec.snap = null; if (r.g < 2) rec.full = null; note(r, rec); return r; }); }
function note(r, rec) {
  xp([10, 8, 3, 1, 0][r.g] + (rec.read && rec.read.ok === 2 ? 5 : 0)); me.run = r.g < 2 ? me.run + 1 : 0; if (me.run >= 15) trophy('ten'); if (rec.read) { me.reads = rec.read.ok === 2 ? me.reads + 1 : 0; if (me.reads >= 5) trophy('read'); }
  if (r.g < 2 && r.a.t === 'fold' && r.st && /^(Two pair|Three|Straight|Flush|Full|Four)/.test(r.made)) trophy('fold');
  hist.push({ t: Date.now(), g: r.g, c: Math.round(r.cost * 100) / 100, l: r.g > 1 ? r.leak || '' : '', s: r.st, k: r.kind, d: S && (S.mode === 'drill' || S.mode === 'replay') ? 1 : 0 }); hist = hist.slice(-2000); save('hist', hist); }
function sound(a, all) { if (a.t === 'fold') Art.play('fold'); else if (all) { Art.play('allin'); shake(); } else Art.play(a.t === 'raise' ? 'chip' : 'card'); }

/* ---------- one graded decision ---------- */
function bars(r) {
  const rows = r.rows.filter((x, i) => i < 5 || x.mine), mx = Math.max(1, ...rows.map(x => x.loss));
  return `<div class="bars"><span class="sm">What each move gives up, in big blinds, compared with the best one</span>${rows.map(x => `<div class="bar${x.best ? ' best' : ''}"><span>${x.name.charAt(0).toUpperCase() + x.name.slice(1)}${x.mine ? ' (you)' : ''}</span><div><i style="width:${x.best ? 0 : Math.max(3, x.loss / mx * 100)}%"></i></div><b>${x.best ? 'Best' : x.loss < .05 ? 'Even' : '−' + x.loss.toFixed(1)}</b></div>`).join('')}</div>`;
}
function gridHTML(ch) { return `<div><div class="grid" aria-hidden="true">${ch.grid.map((a, k) => `<i class="${a}${k === ch.cls ? ' me' : ''}">${K.clsName(k).slice(0, 2)}</i>`).join('')}</div><p class="key sm" style="margin-top:8px"><span><i style="background:var(--red)"></i>Raise</span><span><i style="background:var(--blue)"></i>${ch.w.call !== undefined && ch.title.startsWith('Big blind, nobody') ? 'Check' : 'Call'}</span><span><i style="background:#33444b"></i>Fold</span><span>Suited hands are above the diagonal</span></p></div>`; }
function mixHTML(r) {
  const o = r.opps.filter(x => x.mix).slice(0, 3); if (!o.length) return '';
  const C = [['strong', '#c23a36', 'Strong'], ['medium', '#a86a08', 'Medium'], ['draws', '#6d4fb0', 'Draws'], ['weak', '#4d626a', 'Weak']];
  return `<div class="bars"><span class="sm">What they likely hold, judging by their bets</span>${o.map(x => `<span>${K.STYLES[x.style].name}</span><div class="mix">${C.filter(c => x.mix[c[0]] >= .01).map(c => `<i style="background:${c[1]};width:${x.mix[c[0]] * 100}%" title="${c[2]} ${K.pc(x.mix[c[0]])}">${x.mix[c[0]] > .2 ? c[2] + ' ' + K.pc(x.mix[c[0]]) : x.mix[c[0]] > .1 ? K.pc(x.mix[c[0]]) : ''}</i>`).join('')}</div>`).join('')}</div>`;
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
function decision(r, o = {}) {
  return `<div class="dec"><div class="verdict"><span class="stamp ${GC[r.g]}">${r.close ? 'Too close to call' : K.GRADES[r.g]}</span>${r.g > 1 ? `<span class="cost">Cost about ${K.bbs(r.cost)}</span>` : ''}</div>
    <div>${minis(r.hole, r.board)}</div>
    <div class="moves"><span>You</span><b>${cap(r.did)}</b>${r.g > 0 && r.should !== r.did ? `<span>${r.g > 1 ? 'Better' : r.chart ? 'Standard' : 'Also good'}</span><b>${cap(r.should)}</b>` : ''}</div>
    <div>${r.lines.map(l => `<p class="ln">${l}</p>`).join('')}</div>${o.read || r.people && r.people.length || o.hot && r.g > 1 ? `<div class="folk">${o.read ? readHTML(o.read) : ''}${(r.people || []).map(x => `<p class="ln"><b class="k">${x.k}:</b> ${x.t}</p>`).join('')}${o.hot && r.g > 1 ? '<p class="ln"><b class="k">Your own head:</b> you\'d just lost a big pot. That\'s when most people play worse, so slow down and fold more for a hand or two.</p>' : ''}</div>` : ''}${o.short ? `<details><summary>Show the numbers</summary><div class="dec">${extra(r)}</div></details>` : extra(r)}</div>`;
}
const tableHTML = r => `<div class="bars"><span class="sm">Average result against this table, in big blinds</span>${r.table.map(x => `<div class="bar two${x.std ? ' best' : ''}"><span>${cap(x.name)}${x.mine ? ' (you)' : ''}${x.std ? ' (standard)' : ''}</span><b>${x.ev > .05 ? '+' : ''}${(Math.abs(x.ev) < .05 ? 0 : x.ev).toFixed(1).replace('-', '−')}</b></div>`).join('')}</div>`;
const extra = r => (r.table && r.table.length > 1 ? tableHTML(r) : '') + (r.chart ? gridHTML(r.chart) : '') + (r.rows.length ? bars(r) : '') + mixHTML(r);
async function coachPanel(rec, label, redo) {
  const el = $('coach'); el.hidden = false; el.innerHTML = '<div class="body"><h2>Checking your move…</h2></div>'; const r = await until(rec.p);
  Art.mood(r.g > 2 ? 'bad' : r.g === 0 ? 'good' : S.mode === 'drill' ? 'drill' : 'table', 2500); Art.play(r.g > 2 ? 'bad' : r.g < 2 ? 'good' : 'click'); if (r.g === 4) shake();
  el.innerHTML = `<div class="body">${decision(r, { read: rec.read, hot: rec.hot })}</div><div class="go">${redo && r.g > 1 && rec.full ? '<button class="btn purple" data-v="redo">Take it back</button>' : ''}<button class="btn green" data-v="ok">${label}</button></div>`; el.querySelector('.go .green').focus({ preventScroll: true });
  const v = await choose(el, { Enter: 'ok', ' ': 'ok' }); el.hidden = true; return redo ? v : r;
}

/* ---------- you: rank, trophies, unlocks ---------- */
const blank = () => ({ xp: 0, hands: 0, trophies: {}, duels: {}, run: 0, reads: 0, best: { pts: 0, rooms: 0, wins: 0 } });
let me = Object.assign(blank(), load('me', null) || { xp: hist.reduce((s, h) => s + ([10, 8, 3, 1, 0][h.g] || 0), 0) }), daily = load('daily', {});
const saveMe = () => save('me', me);
const toasts = []; let toasting = false;
function toast(html) { toasts.push(html); if (!toasting) nextToast(); }
function nextToast() { const h = toasts.shift(), t = $('toast'); toasting = !!h; if (!h) { t.hidden = true; return; } t.innerHTML = h; t.hidden = false; t.style.animation = 'none'; void t.offsetWidth; t.style.animation = ''; setTimeout(nextToast, 3200); }
function trophy(k) { if (me.trophies[k] || S && S.mode === 'replay' && k !== 'undo') return; me.trophies[k] = dayKey(); saveMe(); Art.play('trophy'); toast(`<b>Trophy: ${Extra.TROPHIES[k][0]}</b><span>${Extra.TROPHIES[k][1]}</span>`); }
function xp(n) {
  const a = Extra.rank(me.xp); me.xp += n; const b = Extra.rank(me.xp); saveMe(); if (b.i === a.i) return;
  const un = [...Extra.FELTS, ...Extra.FACES].filter(x => x[2] === b.i).map(x => x[1].toLowerCase()); Art.play('trophy'); toast(`<b>New rank: ${b.name}</b><span>${un.length ? `New look in Settings: ${un.join(' and ')}.` : 'Keep climbing.'}</span>`); if (b.i === Extra.RANKS.length - 1) trophy('deadly');
}
function feltNow() { const own = Extra.FELTS.find(x => x[0] === set.felt), ok = own && Extra.rank(me.xp).i >= own[2]; Art.felt(S && S.mode === 'night' ? R.ROOMS[S.night.room].felt : ok ? set.felt : 'emerald'); }
const page = html => { ++run; $('coach').hidden = true; show('extra'); Art.mood('menu'); $('extra').innerHTML = `<div class="page">${html}<div class="row"><button class="btn green" data-menu>Menu</button></div></div>`; };
$('extra').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if ('menu' in b.dataset) { Art.play('click'); menu(); } else if (b.dataset.duel) { Art.play('click'); startDuel(b.dataset.duel); } });
function trophyPage() {
  const r = Extra.rank(me.xp), T = Object.entries(Extra.TROPHIES), got = T.filter(x => me.trophies[x[0]]).length;
  page(`<h1>Trophies</h1><p>${got} of ${T.length} found. You're ranked ${r.name}${r.next ? `, ${fmt(r.need)} points from ${r.next}` : ', the highest there is'}. You've played ${fmt(me.hands)} ${me.hands === 1 ? 'hand' : 'hands'}${me.best.pts ? `, and your best Long Night scored ${fmt(me.best.pts)} points over ${me.best.rooms} ${me.best.rooms === 1 ? 'room' : 'rooms'}` : ''}.</p><div class="cards tro">${T.map(([k, [n, t]]) => `<article class="panel${me.trophies[k] ? ' got' : ''}"><h3>${n}</h3><p>${t}</p><p class="sm">${me.trophies[k] ? 'Found ' + me.trophies[k] : 'Not yet'}</p></article>`).join('')}</div>`);
}
function handbook() {
  const c = s => minis(s.split(' ').map(K.parseCard));
  page(`<h1>How to play</h1><div class="panel"><h2>The idea</h2><p>Everyone gets two private cards. Five shared cards come out in the middle: three, then one, then one. Your hand is the best five cards from those seven. You win by having the best hand at the end, or by getting everyone else to fold.</p><p class="gap">On your turn you can fold (give up), check (pass, when there's nothing to pay), call (match the bet) or raise (make it bigger). There's a round of betting before the shared cards and after each time they come out.</p></div>
    <div class="panel"><h2>Hands, best first</h2><div class="hands">${Extra.HANDS.map(([n, s, t]) => `<div><b>${n}</b>${c(s)}<span class="sm">${t}</span></div>`).join('')}</div></div>
    <div class="panel"><h2>Six habits that win</h2><ol><li>Fold most hands. Around one in five is worth playing.</li><li>Raise the hands you play instead of just calling.</li><li>Play more hands when you act last, and fewer when you act first.</li><li>Before you call, compare the price with your chance of winning.</li><li>Ask what they'd do this with. The answer matters more than your own cards.</li><li>After a bad beat, slow down for a few hands.</li></ol></div>
    <div class="panel"><h2>Words you'll meet</h2><dl>${Extra.WORDS.map(([w, t]) => `<dt>${w}</dt><dd>${t}</dd>`).join('')}</dl></div>
    <div class="panel"><h2>Keys</h2><p>F folds, C checks or calls, R raises. 1 to 4 pick a bet size or a read, and the up and down arrows adjust it. Enter moves on.</p></div>`);
}
/* Progress lives in one browser or app, so this moves it to another. Anything that isn't a plain number or short word is refused. */
const KEEP = ['hist', 'odds', 'reads', 'book', 'me', 'daily', 'set'];
const pack = () => 'DGP1.' + btoa(JSON.stringify(Object.fromEntries(KEEP.map(k => [k, load(k, null)]).filter(x => x[1] !== null))));
function unpack(t) {
  const d = JSON.parse(atob(t.trim().replace(/^DGP1\./, ''))), fine = (v, n) => v === null || typeof v === 'boolean' || typeof v === 'number' && Number.isFinite(v) || typeof v === 'string' && /^[\w-]{0,24}$/.test(v) || n < 6 && typeof v === 'object' && Object.entries(v).every(([k, x]) => /^[\w-]{1,24}$/.test(k) && k !== '__proto__' && fine(x, n + 1));
  if (!d || typeof d !== 'object' || !Object.keys(d).length || !Object.entries(d).every(([k, v]) => KEEP.includes(k) && v && typeof v === 'object' && Array.isArray(v) === ['hist', 'odds', 'reads'].includes(k) && fine(v, 0))) throw new Error('bad'); return d;
}
$('b-copy').onclick = async () => { const t = pack(); $('b-text').value = t; $('b-text').select(); let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch (e) { /* they can copy it by hand */ } $('b-say').textContent = ok ? 'Copied. Paste it into the other copy of the game.' : 'Select the text and copy it.'; };
$('b-load').onclick = e => { const b = e.currentTarget; try { const d = unpack($('b-text').value); if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Replace my progress here'; $('b-say').textContent = 'This replaces the progress saved here.'; return; } for (const k in d) save(k, d[k]); location.reload(); } catch (x) { $('b-say').textContent = 'That code doesn\'t look right. Copy the whole thing and try again.'; } };
$('b-text').oninput = () => { const b = $('b-load'); delete b.dataset.sure; b.textContent = 'Load a code'; $('b-say').textContent = ''; };

/* results you can paste to a friend */
const SITE = 'https://more-minotaur.github.io/deadly-good-poker/';
function shareText(score, all) {
  if (S.mode === 'daily') { const sq = ['🟩', '🟩', '🟨', '🟧', '🟥']; return `Deadly good poker, Daily Five ${S.day}\n${[1, 2, 3, 4, 5].map(h => sq[Math.max(0, ...all.filter(r => r.hand === h).map(r => r.g))]).join('')} ${score}/100\n${SITE}`; }
  if (S.mode === 'night') { const n = S.night; return `Deadly good poker, The Long Night\n${R.ROOMS.map((m, i) => i < n.cleared ? '🌕' : '🌑').join('')} ${fmt(n.total)} points${n.over === 'won' ? ', and I beat the House' : ''}\n${SITE}`; }
  return `Deadly good poker, ${MODES[S.mode]}: ${score}/100\n${SITE}`;
}
async function share(b, t) { try { await navigator.clipboard.writeText(t); b.textContent = 'Copied'; } catch (e) { const a = document.createElement('textarea'); a.value = t; a.className = 'sharebox'; a.rows = 4; a.setAttribute('aria-label', 'Result to copy'); b.replaceWith(a); a.select(); } }
function headline(all, bad, score, lost, luck) { // the top of the review, for whichever game just ended
  const fix = bad.length ? `${bad.length} ${bad.length === 1 ? 'decision' : 'decisions'} to fix` : 'Clean play, nothing to fix', gave = lost < .05 ? 'gave nothing away in mistakes' : `gave up about ${K.bbs(lost)} in mistakes`; let big = `<b>${score}</b><span>out of 100</span>`, h = fix, p = `${S.net ? `You ${S.net > 0 ? 'won' : 'lost'} ${fmt(Math.abs(S.net))} chips` : 'You broke even'} and ${gave}. ${luck}`;
  if (S.mode === 'night') { const n = S.night, m = R.ROOMS[n.room]; big = `<b>${fmt(n.total)}</b><span>points</span>`; h = n.over === 'won' ? 'You beat the House' : n.over === 'nerve' ? 'You lost your nerve' : 'The night got away from you';
    p = n.over === 'won' ? `The sun's coming up and the House is out of moves. Best single decision: ${fmt(n.best)} points.` : `${n.over === 'nerve' ? `Five blunders is all anyone gets. You were in ${m.name}` : `You ran out of hands in ${m.name}, ${fmt(R.goal(n) - n.pts)} points short`}, room ${n.room + 1} of ${R.ROOMS.length}. Best single decision: ${fmt(n.best)} points.`; }
  else if (S.mode === 'sng') { h = S.place === 1 ? 'Last one standing!' : `Out in ${['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth'][S.place]} place`; p = `${S.n} hands played. You ${gave}. ${S.place === 1 ? 'All 3,600 chips are yours.' : bad.length ? fix + '.' : 'You played it well, and the cards said no.'}`; }
  else if (S.mode === 'duel') { h = S.place === 1 ? `You beat ${K.STYLES[S.rival].name}` : `${K.STYLES[S.rival].name} wins this one`; p = `${S.n} ${S.n === 1 ? 'hand' : 'hands'} played. You ${gave}. ${S.place === 1 ? '' : bad.length ? 'The mistakes below are where to start.' : 'You played it well, and the cards said no.'}`; }
  else if (S.mode === 'daily') p = `${S.again ? 'Your first try today is the one that counts, but here\'s how this one went. ' : streak() > 1 ? `That's ${streak()} days in a row. ` : 'Come back tomorrow to start a streak. '}You ${gave}. Everyone playing today gets these same cards.`;
  return `<div class="top"><div class="big100">${big}</div><div><h1>${h}</h1><p>${p}</p></div></div>`;
}
function wrapUp(score) { // records, once per game
  if (S.logged) return; S.logged = true;
  if (S.mode === 'ten' && score >= 95) trophy('clean');
  if (S.mode === 'sng') { xp(S.place === 1 ? 60 : 15); if (S.place === 1) { trophy('sng'); if (S.low < 10) trophy('back'); } }
  if (S.mode === 'duel') { const w = me.duels[S.rival] = me.duels[S.rival] || [0, 0]; w[S.place === 1 ? 0 : 1]++; xp(S.place === 1 ? 40 : 10); if (S.place === 1) { trophy('duel'); if (Object.keys(K.STYLES).every(k => (me.duels[k] || [0])[0])) trophy('eight'); } }
  if (S.mode === 'daily') { S.again = daily[S.day] !== undefined; if (!S.again) { daily[S.day] = score; save('daily', daily); xp(25); if (streak() >= 3) trophy('daily'); if (streak() >= 7) trophy('week'); } }
  if (S.mode === 'night') { const n = S.night; xp(20 * n.cleared); me.best.rooms = Math.max(me.best.rooms, n.cleared); me.best.pts = Math.max(me.best.pts, n.total); if (n.over === 'won') { me.best.wins++; trophy('dawn'); Art.confetti(140); } else Art.play('lose'); }
  if (S.place === 1) Art.confetti(120); saveMe();
}

/* ---------- playing hands ---------- */
const shuffled = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
const everyone = () => shuffled(Object.keys(K.STYLES));
const fresh = mode => ({ mode, n: 1, btn: Math.random() * K.N | 0, stacks: Array(K.N).fill(K.START), styles: ['hero', ...everyone()], g: null, recs: [], mood: null, image: 0, sting: 0, script: null, net: 0, hands: [], count: 0, good: 0, kind: '', seed: 0, bb: 10, place: 0, low: 0, nonce: 0, phase: '', night: null });
function persist() { if (S && S.mode !== 'drill' && S.mode !== 'replay') save('sess', packed()); }
const packed = () => ({ ...S, recs: S.recs.map(r => ({ snap: r.snap, full: r.full, a: r.a, hand: r.hand, guess: r.guess, read: r.read, hot: r.hot, res: r.res, story: r.story })) });
const knockout = () => S.mode === 'sng' || S.mode === 'duel', dark = () => S.mode === 'night' && S.night.twist === 'dark';
const teach = () => S.mode === 'coach' || S.mode === 'replay' || S.mode === 'duel' && S.coached;
/* Random numbers for the opponents. The Daily Five uses fixed ones, so everybody gets the same cards and the same table. */
const dice = k => S.seed ? K.hashU(S.seed + S.n * 1009, S.g.log.length * 8 + k) : Math.random();
const LEVELS = [10, 20, 30, 50, 80, 120, 200, 300, 500, 800], level = () => LEVELS[Math.min(LEVELS.length - 1, (S.n - 1) / (S.mode === 'duel' ? 8 : 5) | 0)];
const seatEl = p => p === HERO ? $('me') : $('opps').querySelector(`[data-p="${p}"]`);
function quip(p, what, odds = 1) { const q = Extra.QUIPS[S.g.styles[p]]; if (!q || !q[what] || !set.talk || Math.random() > odds) return; const l = q[what]; S.quip = { p, t: l[Math.random() * l.length | 0] }; }
function deal() {
  const n = S.styles.length, o = { btn: S.btn % n, styles: S.styles, hero: HERO, mood: S.mood || undefined, image: S.image || 0 }; S.over = false; S.script = null; S.quip = null;
  if (S.mode === 'one') { const d = K.dealPlayable(S.styles, HERO); S.g = d.g; S.script = d.moves; }
  else if (S.mode === 'night') { const st = S.night.twist === 'small' ? 250 : n === 2 ? 500 : K.START, d = K.dealPlayable(S.styles, HERO, null, { ...o, stacks: S.stacks.map(x => S.night.twist === 'small' ? st : Math.max(x, st)) }); S.g = d.g; S.script = d.moves; }
  else if (knockout()) { const b = level(); S.rose = S.n > 1 && b > S.bb; S.bb = b; S.g = K.newHand({ ...o, bb: b, stacks: S.stacks }); S.low = Math.min(S.low || 99, S.stacks[HERO] / b); }
  else S.g = K.newHand({ ...o, stacks: S.stacks.map(x => Math.max(x, K.START)), rng: S.seed ? K.rng(S.seed + S.n * 7919) : Math.random });
  shown.board = shown.hole = null; $('board').dataset.k = $('hole').dataset.k = 'x';
  if (S.n === 1 || S.mode === 'night' && S.night.hand === 1) quip(1 + (Math.random() * (n - 1) | 0), 'hi', .8);
}
async function allGrade(rec) { // The Long Night: score the move at once, and stop to explain only when it went wrong
  const n = S.night, r = await until(rec.p), g = S.g; const rd = rec.read ? R.read(n, rec.read.ok) : 0;
  const d = R.decide(n, r, { hole: r.hole, btn: g.btn === HERO, bb: g.bb }, Math.random()); if (n.heat >= 6) trophy('heat');
  Art.pop($('mid'), `<b>${r.close ? 'Close one' : K.GRADES[r.g]}</b><span>${d.pts < 0 ? '−' : '+'}${fmt(Math.abs(d.pts))}${d.heat > 1 && d.pts > 0 ? ` <i>(${d.base} × ${d.heat})</i>` : ''}</span>${rd ? `<em>Good read +${rd}</em>` : ''}${d.coin ? '<em>+1 coin</em>' : ''}${d.notes.length ? `<em>${d.notes.join(', ')}</em>` : ''}${d.nerve ? '<em>Lost a nerve</em>' : ''}`, 'g' + r.g);
  Art.play(d.coin ? 'coin' : r.g < 2 ? (n.heat > 2 ? 'heat' : 'good') : 'bad'); if (r.g === 4) shake(); table(); if (r.g > 1) await coachPanel(rec, n.nerve <= 0 ? 'That was your last nerve' : 'Keep going');
}
async function playHand() {
  let g = S.g; Art.mood('table'); $('coach').hidden = true; $('acts').innerHTML = ''; table(); if (S.rose) { Art.pop($('mid'), `<b>Blinds are up</b><span>${S.bb / 2} and ${S.bb}</span>`); S.rose = false; } await wait(set.fast ? 250 : 650);
  while (!g.done) {
    const p = g.turn, st = g.st, nb = g.board.length, had = g.stack[p]; let a;
    if (p === HERO) {
      table(); const t = await heroTurn(); a = t.pick; const all = a.t === 'raise' && a.to >= K.legal(g).maxTo; K.apply(g, a); sound(a, all); if (had > g.stack[p]) Art.chips($('hole'), $('pot'), all ? 10 : 4);
      if (teach()) { table(); if (await coachPanel(t.rec, 'Continue', true) === 'redo') { S.redo = t.rec.res.cost; S.g = g = JSON.parse(t.rec.full); S.recs.pop(); S.nonce++; Art.mood('table'); shown.board = shown.hole = null; $('board').dataset.k = $('hole').dataset.k = 'x'; continue; } if (S.redo && t.rec.res.g < 2) trophy('undo'); S.redo = 0; }
      if (S.mode === 'night') { table(); await allGrade(t.rec); if (S.night.nerve <= 0) { S.night.over = 'nerve'; S.over = true; persist(); return; } }
      if (a.t === 'raise' && g.done === 'fold') t.rec.p.then(r => { if (r.g < 2 && r.st && r.eq < .4) trophy('bluff'); });
    } else {
      table(); await wait(g.folded[HERO] ? 60 : set.fast ? 160 : 520); a = S.script && S.script.length ? S.script.shift() : K.botAct(g, dice(0)); const all = a.t === 'raise' && a.to >= K.legal(g).maxTo; K.apply(g, a);
      if (!(S.mode === 'night' && S.night.twist === 'stone')) K.showTell(g, S.mode === 'night' && R.has(S.night, 'shirt') ? 0 : dice(1), dice(2));
      if (!g.folded[HERO] || a.t === 'raise') sound(a, all); if (had > g.stack[p] && !g.folded[HERO]) Art.chips(seatEl(p), $('pot'), all ? 10 : 3); if (a.t === 'fold' && g.st && g.agg === HERO) quip(p, 'fold', .35);
    }
    if (g.done === 'showdown' && nb < 5 && st < 3) { // all-in: turn the rest of the board over slowly
      const full = g.board; for (let n = Math.max(3, nb + (nb >= 3 ? 1 : 0)); n <= 5; n++) { g.board = full.slice(0, n); table({ reveal: 'live', msg: 'All-in. No more betting.' }); await wait(set.fast || g.folded[HERO] ? 500 : 1100); } g.board = full;
    } else { table({ fresh: p }); if (g.st !== st && !g.done) await wait(g.folded[HERO] ? 150 : 500); }
  }
  finish(g); await handOver();
}
function finish(g) { // pay the pot and work out what everyone feels about it
  const N = g.stack.length, pay = K.settle(g), before = g.stack[HERO] + g.total[HERO], win = {}; pay.forEach((x, i) => { if (x > g.total[i] || x > 0 && g.done === 'fold') win[i] = x; if (x > 0 && !Object.keys(win).length) win[i] = x; g.stack[i] += x; });
  const f = K.aftermath(g, pay); S.mood = f.mood; S.image = f.image; S.caught = (S.caught || 0) + (f.caught ? 1 : 0); noteHand(g); if (g.done === 'showdown') for (let p = 0; p < N; p++) if (p !== HERO && !g.folded[p]) noteCards(g, p);
  const d = g.stack[HERO] - before, bb = g.bb || 10; S.net += d; S.sting = d <= -20 * bb ? 2 : Math.max(0, (S.sting || 0) - 1); S.hands.push({ n: S.n, d }); S.stacks = g.stack.slice(); S.over = true; g.bet.fill(0);
  const names = Object.keys(win).map(Number), msg = names.map(i => `${who(g, i)} ${i === HERO ? 'win' : 'wins'} ${fmt(win[i])}${g.done === 'showdown' ? ' with ' + lower(K.handName(g.cards[i].concat(g.board))) : ''}`).join('. ') + '.';
  const out = knockout() ? g.stack.map((x, i) => x === 0 ? i : -1).filter(i => i > 0) : [];
  if (S.mode !== 'replay') { me.hands++; if (d > 0) trophy('first'); if (d >= 100 * bb) trophy('big'); if (me.hands >= 100) trophy('hundred'); if (d > 0 && f.steam.length) trophy('steam'); if (d > 0 && (out.length || S.mode === 'night' && g.stack.length === 2 && !g.stack[1])) trophy('broke'); if (!g.folded[HERO] && g.board.length === 5 && /^(Four|Straight flush|Royal)/.test(K.handName(g.cards[HERO].concat(g.board)))) trophy('quads'); saveMe(); }
  let extra = '';
  if (S.mode === 'night') {
    const n = S.night, h = R.handDone(n, d / bb, g.done), broke = N === 2 && !g.stack[1]; n.state = n.pts >= R.goal(n) || broke ? 'clear' : n.hand >= R.hands(n) ? 'fail' : '';
    if (h.pts) extra = ` That's ${h.pts} more points${h.notes.length ? ` (${h.notes.join(', ')})` : ''}.`; if (broke) extra += ' You took everything the House had!';
  }
  if (S.mode === 'replay') extra = ` First time round, you ${S.first > 0 ? 'won ' + fmt(S.first) : S.first < 0 ? 'lost ' + fmt(-S.first) : 'broke even'}. This time you ${d > 0 ? 'won ' + fmt(d) : d < 0 ? 'lost ' + fmt(-d) : 'broke even'}.`;
  S.end = { win, msg: msg + (out.length ? ` ${out.map(p => who(g, p)).join(' and ')} ${out.length > 1 ? 'are' : 'is'} out.` : '') + (f.steam.length && S.mode !== 'one' ? ` ${f.steam.map(p => who(g, p)).join(' and ')} ${f.steam.length > 1 ? 'look' : 'looks'} rattled.` : '') + (f.caught && S.mode !== 'one' ? ' The table saw your bluff.' : '') + extra };
  S.quip = null; const lost = g.total.map((x, i) => i && x > 5 * bb && !win[i] ? i : 0).filter(Boolean);
  if (out.length) quip(out[0], 'bust'); else if (f.steam.length) quip(f.steam[0], 'steam', .9); else if (names[0] && !g.folded[HERO]) quip(names[0], 'win', .7); else if (lost.length) quip(lost[0], 'lose', .6);
  if (d > 0) { Art.play('win'); Art.mood('good', 1800); if (d >= 40 * bb) Art.confetti(); } requestAnimationFrame(() => { for (const i of names) Art.chips($('pot'), seatEl(i), 7); });
}
const lower = s => (/^(Pair|Straight|Flush|Full|Royal)/.test(s) ? 'a ' : '') + s.charAt(0).toLowerCase() + s.slice(1);
const limit = () => ({ one: 1, ten: 10, daily: 5, replay: 1 })[S.mode] || 0;
const ending = () => limit() && S.n >= limit() || knockout() && (S.stacks[HERO] === 0 || S.stacks.every((x, i) => i === HERO || x === 0));
async function handOver() {
  const g = S.g, N = g.stack.length; let all = false; persist();
  const go = S.mode === 'replay' ? 'Back to the review' : S.mode === 'night' ? { clear: S.night.room === 5 ? 'See the sunrise' : 'Room cleared! To the shop', fail: 'Out of hands' }[S.night.state] || 'Next hand' : ending() ? 'See my review' : 'Next hand';
  if (S.mode === 'night' && S.night.state === 'clear') { Art.play('clear'); Art.confetti(80); }
  for (;;) {
    table({ win: S.end.win, reveal: all ? 'all' : g.done === 'showdown' ? 'live' : '', msg: S.end.msg });
    $('acts').innerHTML = `<div class="big"><button class="btn grey" data-v="all"${all ? ' disabled' : ''}>Show all cards</button><button class="btn green" data-v="go">${go}</button></div>`;
    if (await choose($('acts'), { Enter: 'go', ' ': 'go' }) === 'go') return; if (!all) for (let p = 0; p < N; p++) if (p !== HERO && (g.folded[p] || g.done !== 'showdown')) noteCards(g, p); all = true;
  }
}
function advance() { // set up the next hand; true when the session is over
  if (S.mode === 'night') {
    const n = S.night; if (n.over) return true; if (n.state === 'fail') { n.over = 'hands'; return true; }
    if (n.state === 'clear') { S.paid = R.clear(n); trophy('room1'); if (n.cleared >= 3) { trophy('room3'); if (!n.charms.length && !n.bought) trophy('pure'); } if (n.room === R.ROOMS.length - 1) { n.over = 'won'; return true; } R.plan(n, Math.random); R.stock(n, Math.random); n.free = R.has(n, 'card'); S.phase = 'shop'; return false; }
    n.hand++;
  } else if (limit() && S.n >= limit()) return true;
  if (knockout()) {
    const N = S.stacks.length, keep = S.stacks.map((x, i) => x > 0 ? i : -1).filter(i => i >= 0);
    if (!S.stacks[HERO] || keep.length === 1) { S.place = S.stacks[HERO] ? 1 : keep.length + 1; return true; }
    let b = S.btn % N; do b = (b + 1) % N; while (!S.stacks[b]); S.btn = keep.indexOf(b); S.styles = keep.map(i => S.styles[i]); S.stacks = keep.map(i => S.stacks[i]); S.mood = S.mood && keep.map(i => S.mood[i]);
  } else S.btn = (S.btn + 1) % S.styles.length;
  S.n++; if (S.mode === 'coach') S.recs = []; return false;
}
async function session(resume) {
  ++run; show('table'); Art.mood('table'); feltNow();
  try {
    for (;;) {
      if (S.phase === 'shop') { await shop(); resume = false; show('table'); feltNow(); continue; }
      if (resume && S.g && S.over) { if (!(S.night && S.night.over)) await handOver(); }
      else { if (!(resume && S.g)) deal(); await playHand(); }
      resume = false; if (S.mode === 'replay') { back(); return; } if (advance()) break;
    }
    await review();
  } catch (e) { if (!(e instanceof Stop)) throw e; }
}
/* Go back to one decision, with the same cards in the same hands, and play it differently. */
let kept = null;
function rewind(i) {
  const rec = S.recs[i]; if (!rec || !rec.full) return; kept = S; const first = (S.hands.find(h => h.n === rec.hand) || { d: 0 }).d; S = fresh('replay'); S.g = JSON.parse(rec.full); S.styles = S.g.styles; S.first = first; S.redo = rec.res.cost; shown.board = shown.hole = null; $('board').dataset.k = $('hole').dataset.k = 'x';
  session(true);
}
function back() { ++run; S = kept; kept = null; show('review'); Art.mood('menu'); }

/* ---------- the long night ---------- */
const coin = n => `<span class="coin">${n}</span>`, icon = k => `<img src="${Art.icons[k]}" alt="">`;
function enterRoom() {
  const n = S.night, m = R.ROOMS[n.room]; S.phase = ''; S.g = null; S.styles = ['hero', ...(m.seats === 2 ? ['house'] : everyone().slice(0, m.seats - 1))]; S.stacks = Array(m.seats).fill(0); S.btn = Math.random() * m.seats | 0; S.image = 0; S.mood = Array(m.seats).fill(n.twist === 'rowdy' ? .6 : 0); S.mood[HERO] = 0; S.sting = 0; n.state = '';
}
function startNight() { S = fresh('night'); S.night = R.fresh(); enterRoom(); session(false); }
async function shop() {
  const el = $('extra'), n = S.night; let told = S.paid, mark = ''; persist();
  for (;;) {
    show('extra'); Art.mood('drill'); const nx = R.ROOMS[n.room + 1], t = R.TWISTS[n.coming], full = n.charms.length >= R.SLOTS, roll = n.free ? 0 : 2;
    el.innerHTML = `<div class="page shop"><div class="hdr"><h1>Between rooms</h1><span class="purse">${coin(n.coins)}</span></div>
      <p>${told ? `${R.ROOMS[n.room].name} cleared, for ${told.room} ${told.room === 1 ? 'coin' : 'coins'}${told.spare ? `, plus ${told.spare} for hands to spare` : ''}${told.nerve ? ', plus 1 for full nerve' : ''}${told.over ? ', plus 2 for smashing the goal' : ''}.` : ''} Charms bend the scoring or show you something. You can carry ${R.SLOTS}.</p>
      <div class="charms">${n.stock.map(k => { const c = R.CHARMS[k], p = R.price(n, k); return `<article class="charm">${icon(k)}<h3>${c.name}</h3><p>${c.text}</p><button class="btn gold" data-v="buy:${k}"${n.coins < p || full ? ' disabled' : ''}>${full ? 'No room' : `Buy for ${p}`}</button></article>`; }).join('') || '<p>Sold out.</p>'}</div>
      <div class="row"><button class="btn purple" data-v="roll"${n.coins < roll ? ' disabled' : ''}>New stock${roll ? ` for ${roll}` : ', free'}</button><button class="btn red" data-v="heal"${n.coins < R.HEAL || n.nerve >= R.NERVE ? ' disabled' : ''}>Steady a nerve for ${R.HEAL}</button><span class="nerve" role="img" aria-label="${n.nerve} of ${R.NERVE} nerves">${hearts(n)}</span></div>
      <h2>Your charms</h2><div class="charms own">${n.charms.map(k => `<article class="charm">${icon(k)}<h3>${R.CHARMS[k].name}</h3><p>${R.CHARMS[k].text}</p><button class="btn grey" data-v="sell:${k}">${mark === k ? 'Tap again to sell' : `Sell for ${Math.floor(R.CHARMS[k].price / 2)}`}</button></article>`).join('') || '<p>None yet.</p>'}</div>
      <div class="panel next"><div><span class="sm">Next, room ${n.room + 2} of ${R.ROOMS.length}</span><h2>${nx.name}</h2><p>${nx.sub}</p><p><b class="k">${t.name}.</b> ${t.text}</p><p>Score ${fmt(Math.round(nx.goal * (n.coming === 'rich' ? 1.25 : 1) / 10) * 10)} points in ${nx.hands + (R.has(n, 'coffee') ? 1 : 0)} hands.${nx.seats === 2 ? ' Take all the House\'s chips and you win on the spot.' : ''}</p></div><button class="btn green" data-v="go">Go in</button></div></div>`;
    const [v, k] = (await choose(el)).split(':'); const was = mark; mark = '';
    if (v === 'buy' && R.buy(n, k)) { n.bought = true; Art.play('coin'); } else if (v === 'roll') { n.coins -= roll; n.free = false; R.stock(n, Math.random); } else if (v === 'heal') { R.heal(n); Art.play('good'); } else if (v === 'sell') { if (was === k) { R.sell(n, k); Art.play('coin'); } else mark = k; }
    else if (v === 'go') { R.next(n, Math.random); enterRoom(); S.n++; S.btn = 0; persist(); return; }
    persist();
  }
}
const hearts = n => Array.from({ length: R.NERVE }, (_, i) => `<i class="${i < n.nerve ? 'on' : ''}"></i>`).join('');
function strip() { // the run's score line above the table
  const el = $('night'); el.hidden = S.mode !== 'night'; if (el.hidden) return; const n = S.night, goal = R.goal(n), m = R.ROOMS[n.room], turn = !S.g.done && S.g.turn === HERO;
  el.innerHTML = `<div class="room"><b>${m.name}</b><span>Hand ${n.hand} of ${R.hands(n)}</span></div><div class="goal" role="img" aria-label="${n.pts} of ${goal} points"><i style="width:${Math.min(100, n.pts / goal * 100)}%"></i><b>${fmt(n.pts)} / ${fmt(goal)}</b></div><div class="heat h${Math.min(5, Math.floor(n.heat))}" title="Heat: multiplies your points">×${n.heat}</div><span class="nerve" role="img" aria-label="${n.nerve} of ${R.NERVE} nerves">${hearts(n)}</span>${coin(n.coins)}
    ${n.charms.length || n.twist !== 'none' ? `<div class="held">${n.twist !== 'none' ? `<span class="twist" title="${R.TWISTS[n.twist].text}">${R.TWISTS[n.twist].name}</span>` : ''}${n.charms.map(k => { const c = R.CHARMS[k], can = c.use && !n.used[k] && turn && usable(k); return `<button class="ch${can ? ' can' : ''}${n.used[k] ? ' gone' : ''}" data-ch="${k}" title="${c.name}: ${c.text}" aria-label="${c.name}. ${c.text}">${icon(k)}</button>`; }).join('')}</div>` : ''}`;
}
const target = () => { const g = S.g, live = g.stack.map((x, i) => i).filter(i => i && !g.folded[i] && !(g.known && g.known[i] !== undefined)); return live.includes(g.agg) ? g.agg : live[0]; };
const usable = k => k === 'loupe' ? target() !== undefined : k === 'sleeve' ? S.g.st === 0 && !S.g.log.some(e => e.p === HERO) : false;
let onCharm = null;
$('night').addEventListener('click', e => {
  const b = e.target.closest('[data-ch]'), w = e.target.closest('.twist'), t = $('tip'); if (!b && !w) return; const k = b && b.dataset.ch; if (b && b.classList.contains('can') && onCharm) { onCharm(k); return; }
  const c = b ? R.CHARMS[k] : R.TWISTS[S.night.twist]; Art.play('click'); t.dataset.p = 'c' + k; t.innerHTML = `<b>${c.name}</b><br>${c.text}${b && S.night.used[k] ? '<br>Used in this room.' : ''}`; t.style.top = $('night').getBoundingClientRect().bottom - $('table').getBoundingClientRect().top + 8 + 'px'; t.hidden = false;
});
function useCharm(k) {
  const g = S.g, n = S.night; n.used[k] = true; S.nonce++; Art.play('coin');
  if (k === 'loupe') { const p = target(); K.peek(g, p, Math.random()); Art.pop($('mid'), `<b>You saw it</b><span>${who(g, p)} has the ${cardName(g.known[p])}</span>`); }
  else { K.swapHand(g, Math.random); Art.pop($('mid'), '<b>Nobody noticed</b><span>Two new cards</span>'); }
}
const cardName = c => ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'][c >> 2] + ' of ' + ['clubs', 'diamonds', 'hearts', 'spades'][c & 3];

/* ---------- knockouts, duels and the daily five ---------- */
function startSng() { S = fresh('sng'); S.styles = ['hero', ...everyone().slice(0, 5)]; S.stacks = Array(6).fill(600); S.btn = Math.random() * 6 | 0; session(false); }
function startDuel(k) { S = fresh('duel'); S.styles = ['hero', k]; S.stacks = [500, 500]; S.btn = Math.random() * 2 | 0; S.rival = k; session(false); }
const dayKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const streak = () => { let n = 0; const d = new Date(); if (!daily[dayKey(d)]) d.setDate(d.getDate() - 1); while (daily[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); } return n; };
function startDaily() { S = fresh('daily'); S.day = dayKey(); S.seed = [...S.day].reduce((a, c) => (a * 33 + c.charCodeAt(0)) % 1000003, 7) + 1; const r = K.rng(S.seed), ks = Object.keys(K.STYLES); S.styles = ['hero', ...K.shuffle(r).filter(i => i < 8).map(i => ks[i])]; S.btn = r() * 9 | 0; session(false); }
const duelPage = () => page(`<h1>Pick a fight</h1><p>One opponent, 50 big blinds each, and the blinds go up every 8 hands. Play until one of you is out of chips.</p><div class="cards">${[...Object.keys(K.STYLES), 'house'].map(k => { const s = K.STYLES[k], w = me.duels[k] || [0, 0], lock = k === 'house' && Object.keys(K.STYLES).some(x => !(me.duels[x] || [0])[0]) && !me.trophies.dawn; return `<article class="panel note"><img src="${Art.faces[k]}" alt=""><div><h3>${s.name}</h3>${set.styles ? `<p class="sm">${s.tag}</p>` : ''}<p>${lock ? 'Beat the other eight, or The Long Night, to get this seat.' : w[0] + w[1] ? `You've won ${w[0]} and lost ${w[1]}.` : 'Not played yet.'}</p>${lock ? '' : `<button class="btn red" data-duel="${k}">Duel ${s.name}</button>`}</div></article>`; }).join('')}</div>`);

/* ---------- drills ---------- */
const weakest = () => { const t = {}; for (const h of hist.slice(-200)) if (h.l) t[h.l] = (t[h.l] || 0) + h.c; const k = Object.keys(t).sort((a, b) => t[b] - t[a]); return k[0] || ''; };
async function drill(kind) {
  ++run; show('table'); Art.mood('drill'); S = fresh('drill'); feltNow(); const weak = kind === 'weak';
  try {
    for (;;) {
      if (weak) { const w = weakest(), ks = Object.keys(K.DRILLS); S.kind = w && Math.random() < .75 ? K.LEAKDRILL[w] : ks[Math.random() * ks.length | 0]; } else S.kind = kind;
      S.styles = ['hero', ...shuffled(Object.keys(K.STYLES))]; S.g = K.spot(S.kind, S.styles, HERO); shown.board = shown.hole = null; $('board').dataset.k = $('hole').dataset.k = 'x'; $('coach').hidden = true;
      table(); const t = await heroTurn(); $('acts').innerHTML = ''; const r = await coachPanel(t.rec, 'Next spot'); S.count++; if (r.g < 2) S.good++; S.recs = [];
    }
  } catch (e) { if (!(e instanceof Stop)) throw e; }
}

/* ---------- review ---------- */
function peopleHTML(all) {
  const rd = all.filter(r => r.read), good = rd.filter(r => r.read.ok === 2).length, hot = all.filter(r => r.hot), hc = hot.reduce((s, r) => s + r.cost, 0), l = [];
  if (rd.length) l.push(['Reading them', `${good} of ${rd.length} ${rd.length === 1 ? 'read was' : 'reads were'} right. ${good * 2 >= rd.length ? 'Keep asking what their betting says before you look at your own cards.' : 'Before each decision, go back over what they did on every street and ask which hands play that way.'}`]);
  if (['ten', 'daily', 'sng', 'duel'].includes(S.mode)) {
    const im = S.image || 0; l.push(['How they saw you', S.caught ? `They caught you bluffing${S.caught > 1 ? ' ' + S.caught + ' times' : ''}, so they'd call you more often from now on. Switch to betting good hands.` : im <= -.25 ? 'As a tight player. You folded a lot, so your next bluff would get extra respect.' : im >= .25 ? 'As a busy player. You bet a lot, so they\'d call you lighter. Wait for a good hand and bet it big.' : 'As a balanced player. Nobody had a reason to call you more or less than usual.']);
    if (hot.length) l.push(['Your own head', hc >= 2 ? `After losing a big pot, you gave up about ${K.bbs(hc)} in the hands right after. Take a breath after a loss, and play only clear hands until it stops stinging.` : 'You lost a big pot and kept playing well straight after. Most people don\'t.']);
  }
  return l.length ? `<div class="panel folk"><h2>The people side</h2>${l.map(x => `<p class="ln"><b class="k">${x[0]}:</b> ${x[1]}</p>`).join('')}</div>` : '';
}
async function review() {
  show('review'); Art.mood('menu'); const el = $('review'), recs = S.recs; let left = recs.filter(r => !r.res).length;
  const tell = () => el.innerHTML = `<div class="page"><h1>Checking your decisions…</h1><p>${recs.length - left} of ${recs.length} done</p></div>`;
  if (left) { tell(); recs.forEach(r => { if (!r.res && r.p) r.p.then(() => { left--; if (left) tell(); }); }); await until(Promise.all(recs.map(r => r.res || r.p))); }
  persist(); const all = recs.map((r, i) => ({ ...r.res, hand: r.hand, story: r.story, i, read: r.read, hot: r.hot })), lost = all.reduce((s, r) => s + r.cost, 0), score = K.score(lost, S.mode === 'ten' ? 10 : S.mode === 'daily' ? 5 : S.n);
  const bad = all.filter(r => r.g > 1).sort((a, b) => b.cost - a.cost), ok = all.filter(r => r.g < 2).sort((a, b) => b.pot - a.pot), leaks = {}; for (const r of bad) leaks[r.leak] = (leaks[r.leak] || 0) + r.cost; const main = Object.keys(leaks).sort((a, b) => leaks[b] - leaks[a])[0];
  const box = (r, h) => `<article class="panel dec"><div class="hd"><span>${limit() !== 1 ? 'Hand ' + r.hand + ', ' : ''}${K.STREET[r.st].toLowerCase()}</span><span>Pot ${fmt(r.pot)}</span></div><p class="sm">${r.pos}. ${r.story.join(' ')}</p>${decision(r, { short: true, read: r.read, hot: r.hot })}${r.g > 1 && recs[r.i].full ? `<button class="btn purple" data-rewind="${r.i}">Rewind and try again</button>` : ''}</article>`.replace(/<span>(p|f|t|r)/, (m, c) => limit() !== 1 ? m : '<span>' + c.toUpperCase());
  const luck = S.net > 0 && lost > 3 ? 'You finished ahead, but some of that was luck.' : S.net < 0 && lost < 1.5 ? 'You played well and still lost chips. That happens, so keep doing this.' : S.net < 0 && lost > 3 ? 'Some of those lost chips came from the mistakes below.' : 'Your result matches how you played.';
  wrapUp(score); el.innerHTML = `<div class="page">${headline(all, bad, score, lost, luck)}
    <div class="tally">${K.GRADES.map((n, i) => { const k = all.filter(r => r.g === i).length; return k ? `<span class="${GC[i]}">${k} ${n.toLowerCase()}${i > 1 && k > 1 ? 's' : ''}</span>` : ''; }).join('')}</div>
    ${main ? `<div class="panel row"><div style="flex:1 1 300px"><h3>Work on this first: ${K.LEAKS[main].name.toLowerCase()}</h3><p>${K.LEAKS[main].fix}</p></div><button class="btn purple" data-drill="${K.LEAKDRILL[main]}">Practise this</button></div>` : ''}
    ${peopleHTML(all)}
    ${bad.length ? `<h2>What to do differently</h2><div class="cards">${bad.slice(0, 6).map(box).join('')}</div>${bad.length > 6 ? `<details class="panel"><summary>Show ${bad.length - 6} smaller ${bad.length === 7 ? 'one' : 'ones'}</summary><div class="cards">${bad.slice(6).map(box).join('')}</div></details>` : ''}` : ''}
    ${ok.length ? `<h2>What you did right</h2><div class="cards">${ok.slice(0, 3).map(box).join('')}</div>${ok.length > 3 ? `<details class="panel"><summary>Show ${ok.length - 3} more good ${ok.length === 4 ? 'decision' : 'decisions'}</summary><div class="cards">${ok.slice(3).map(box).join('')}</div></details>` : ''}` : ''}
    <div class="row"><button class="btn green" data-again>Play again</button><button class="btn purple" data-share>Copy result to share</button><button class="btn grey" data-menu>Menu</button></div></div>`;
  save('sess', null); S.finished = true; S.text = shareText(score, all);
}
$('review').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; Art.play('click'); if (b.dataset.drill) drill(b.dataset.drill); else if (b.dataset.rewind) rewind(+b.dataset.rewind); else if ('share' in b.dataset) share(b, S.text); else if ('again' in b.dataset) start(S.mode, S.rival); else if ('menu' in b.dataset) menu(); });

/* ---------- mistake tracker ---------- */
const AREA = k => k.startsWith('pf_') ? ['pf_call', 'pf_over', 'pf_flat', 'pf_wild', 'pf_size3'].includes(k) ? ['vs'] : ['open'] : k === 'call' || k === 'fold' ? ['face'] : ['bet', 'face'];
function leaksPage(sure) {
  show('leaks'); const W = 100, games = hist.filter(h => !h.d), dr = hist.filter(h => h.d).slice(-W), now = games.slice(-W), old = games.slice(-2 * W, -W), sum = a => a.reduce((s, h) => s + h.c, 0), per = a => (a.length ? sum(a) / a.length * 10 : 0).toFixed(1);
  const oe = oddsLog.slice(-30), err = oe.length ? Math.round(oe.reduce((s, x) => s + Math.abs(x[0] - x[1]), 0) / oe.length) : 0, rl = readLog.slice(-50);
  const rows = Object.keys(K.LEAKS).map(k => { const ar = AREA(k), f = a => a.filter(h => h.l === k), of = a => a.filter(h => ar.includes(h.k)).length, n = f(now), a = of(now), b = of(old); return { k, n: n.length, c: sum(n), a, r: n.length / (a || 1), o: f(old).filter(h => h.k).length / (b || 1), had: a >= 10 && b >= 10 }; }).filter(x => x.n).sort((a, b) => b.c - a.c);
  const seen = Object.entries({ open: 'Opening hands', vs: 'Facing a raise pre-flop', bet: 'Bet or check', face: 'Facing a bet' }).map(([k, n]) => { const x = dr.filter(h => h.k === k); return x.length ? `<p>${n}: ${x.filter(h => h.g < 2).length} of ${x.length} right</p>` : ''; }).join('');
  $('leaks').innerHTML = `<div class="page"><h1>My mistakes</h1>${hist.length ? `<div class="figs"><div><b>${now.length ? per(now) : 'None yet'}</b>${now.length ? 'big blinds given up per 10 decisions' : 'game decisions'}${old.length >= 30 ? `, was ${per(old)}` : ''}</div><div><b>${rl.length ? K.pc(rl.filter(x => x === 2).length / rl.length) : 'None yet'}</b>${rl.length ? 'of your reads were right' : 'reads of opponents'}</div><div><b>${oe.length ? err + '%' : 'None yet'}</b>${oe.length ? 'average miss when guessing odds' : 'odds guesses'}</div></div>
    ${now.length ? `<div class="panel"><h2>Your costliest habits</h2><p class="sm">From your last ${now.length} decisions in real games, worst first</p>${rows.length ? rows.map(x => `<div class="leak"><div><b>${K.LEAKS[x.k].name}</b><br>${x.n} ${x.n === 1 ? 'time' : 'times'}, costing about ${K.bbs(x.c)}.${x.had ? (x.r < x.o * .8 ? ' Happening less than before.' : x.r > x.o * 1.25 ? ' Happening more than before.' : ' About the same as before.') : ''}<br><span class="sm">${K.LEAKS[x.k].fix}</span></div><button class="btn purple" data-drill="${K.LEAKDRILL[x.k]}">Practise</button></div>`).join('') : '<p>No mistakes in your recent decisions.</p>'}</div>` : ''}
    ${seen ? `<div class="panel"><h2>Practice drills</h2><p class="sm">Your last ${dr.length} practice ${dr.length === 1 ? 'spot' : 'spots'}. Drills are harder than normal play, so they're counted separately.</p>${seen}</div>` : ''}` : '<div class="panel"><h2>Nothing here yet</h2><p>Play a hand or a drill, and every decision you make gets counted here. Your habits show up after a few hands.</p></div>'}
    <div class="row"><button class="btn green" data-menu>Menu</button>${hist.length ? sure ? '<span>Erase your mistakes, reads and notebook? Rank and trophies stay.</span><button class="btn red" data-wipe>Yes, erase it</button><button class="btn grey" data-keep>Keep it</button>' : '<button class="btn grey" data-ask>Reset history</button>' : ''}</div></div>`;
}
$('book').addEventListener('click', e => { if (e.target.closest('[data-menu]')) { Art.play('click'); menu(); } });
$('openbook').onclick = () => { Art.play('click'); bookPage(); };
$('leaks').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; Art.play('click'); const d = b.dataset; if (d.drill) drill(d.drill); else if ('menu' in d) menu(); else if ('ask' in d) leaksPage(true); else if ('keep' in d) leaksPage(); else if ('wipe' in d) { hist = []; oddsLog = []; readLog = []; book = {}; save('book', book); save('hist', hist); save('odds', oddsLog); save('reads', readLog); leaksPage(); } });

/* ---------- menu and settings ---------- */
function start(mode, k) { if (mode === 'night') startNight(); else if (mode === 'sng') startSng(); else if (mode === 'duel') k ? startDuel(k) : duelPage(); else if (mode === 'daily') startDaily(); else { S = fresh(mode); session(false); } }
function revive(s) { S = Object.assign(fresh(s.mode), s); S.count = S.count || 0; for (const r of S.recs) if (!r.res) r.p = judge(r); session(true); }
function menu() {
  ++run; show('menu'); Art.mood('menu'); $('coach').hidden = true; const s = load('sess', null), r = $('resume'); r.hidden = !(s && (s.g || s.phase));
  if (s && (s.g || s.phase)) { r.innerHTML = `<button class="btn green" style="width:100%">Carry on with your ${{ coach: 'coached game, hand ' + s.n, one: 'one-hand game', ten: 'ten hands, hand ' + s.n + ' of 10', night: 'Long Night, room ' + (s.night ? s.night.room + 1 : 1), sng: 'knockout game, hand ' + s.n, duel: 'duel', daily: 'Daily Five, hand ' + s.n }[s.mode]}</button>`; r.onclick = () => { Art.play('click'); revive(s); }; }
  const k = Extra.rank(me.xp), t = daily[dayKey()], z = streak(); $('rank').innerHTML = `<b>${k.name}</b><div class="goal"><i style="width:${k.part * 100}%"></i></div><span>${k.next ? `${fmt(k.need)} to ${k.next}` : 'Top rank'}</span>`;
  $('daytxt').textContent = t !== undefined ? `Today: ${t} out of 100. ${z} ${z === 1 ? 'day' : 'days'} in a row.` : z ? `Keep your ${z}-day streak going.` : 'Five hands a day. Everyone gets the same cards.'; $('nighttxt').textContent = me.best.pts ? `Best night: ${fmt(me.best.pts)} points, ${me.best.rooms} of ${R.ROOMS.length} rooms.` : 'Six rooms, stranger rules in each, and the House waiting at the top.';
  $('drillbtns').innerHTML = [['weak', 'My weak spots'], ...Object.entries(K.DRILLS).map(([k, d]) => [k, d.name])].map(([k, n], i) => `<button class="btn ${i ? 'grey' : 'purple'}" data-drill="${k}">${n}</button>`).join('');
}
$('menu').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.mode) { Art.play('click'); start(b.dataset.mode); } else if (b.dataset.drill) { Art.play('click'); drill(b.dataset.drill); } });
$('rank').onclick = $('opentro').onclick = () => { Art.play('click'); trophyPage(); }; $('openhelp').onclick = () => { Art.play('click'); handbook(); };
$('openleaks').onclick = () => { Art.play('click'); leaksPage(); };
$('openset').onclick = e => { const f = $('settings'); f.hidden = !f.hidden; looks(); e.currentTarget.setAttribute('aria-expanded', !f.hidden); Art.play('click'); if (!f.hidden) f.scrollIntoView({ block: 'nearest' }); };
$('quit').onclick = () => { Art.play('click'); menu(); };
$('settings').onsubmit = e => e.preventDefault();
function looks() { const r = Extra.rank(me.xp).i; for (const [id, l] of [['felt', Extra.FELTS], ['face', Extra.FACES]]) $('s-' + id).innerHTML = l.map(x => `<option value="${x[0]}"${x[2] > r ? ' disabled' : ''}>${x[1]}${x[2] > r ? ` (rank ${Extra.RANKS[x[2]][0]})` : ''}</option>`).join(''), $('s-' + id).value = set[id]; }
looks();
for (const k of ['sound', 'music', 'talk', 'timer', 'styles', 'fast', 'crt', 'odds', 'reads', 'felt', 'face']) { const i = $('s-' + k), pick = ['odds', 'reads', 'felt', 'face'].includes(k); if (pick) i.value = set[k]; else i.checked = set[k]; i.onchange = () => { set[k] = pick ? i.value : i.checked; save('set', set); useSet(); }; }
let woke = false;
function useSet() { if (woke) Art.music(set.music && set.sound); document.body.dataset.face = Extra.rank(me.xp).i >= (Extra.FACES.find(x => x[0] === set.face) || [0, 0, 0])[2] ? set.face : 'classic'; feltNow(); Art.sound.v = set.sound; document.body.classList.toggle('nocrt', !set.crt); }
for (const ev of ['pointerup', 'keyup']) addEventListener(ev, () => { if (!woke) { woke = true; if (set.music && set.sound) Art.music(true); } });
addEventListener('keydown', e => { if (e.target.matches?.('textarea')) return; if (e.metaKey || e.ctrlKey || e.altKey || e.repeat && !e.key.startsWith('Arrow')) return; if (e.key === 'Escape') { $('tip').hidden = true; return; } if (e.target.matches?.('input[type=range]') && e.key.startsWith('Arrow')) return; if (onKey && onKey(e.key)) e.preventDefault(); });
$('fan').innerHTML = ['Ts', 'Jh', 'Qc', 'Kd', 'As'].map((c, i) => face(K.parseCard(c), i, 'in').replace('style="', `style="--i:${i - 2};`)).join('');

useSet();
const boot = d => { menu(); if (d && d.s && (d.s.g || d.s.phase)) revive(d.s); };
boot();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
if (location.protocol === 'https:' && /Mac/.test(navigator.platform) && !navigator.maxTouchPoints) $('getapp').hidden = false;
window.__dgp = { K, get S() { return S; }, get hist() { return hist; } };
}
