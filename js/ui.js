/* The page: menus, table, coach panel, reviews, drills and the mistake tracker. */
{
const K = PokerCore(), $ = id => document.getElementById(id), HERO = 0;
const GC = ['gold', 'green', 'blue', 'orange', 'red'], fmt = n => Math.round(n).toLocaleString('en-US'), signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n));
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem('dgp.' + k)); return v === null ? d : v; } catch (e) { return d; } };
const save = (k, v) => { try { v === null ? localStorage.removeItem('dgp.' + k) : localStorage.setItem('dgp.' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } };
const set = Object.assign({ sound: true, styles: true, fast: false, crt: true, odds: 'some', reads: 'some' }, load('set', {}));
let hist = load('hist', []), oddsLog = load('odds', []), readLog = load('reads', []), book = load('book', {}), S = null, run = 0, onKey = null;
const MODES = { coach: 'Coach every move', one: 'One hand', ten: 'Ten hands', drill: 'Practice' };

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
const show = id => { for (const v of document.querySelectorAll('.view')) v.hidden = v.id !== id; $(id).scrollTop = 0; onKey = null; };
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
  const g = S.g, me = K.potOf(g) && !g.done && g.turn === HERO ? K.legal(g) : null;
  $('mname').textContent = MODES[S.mode]; $('mcount').textContent = S.mode === 'ten' ? `Hand ${S.n} of 10` : S.mode === 'coach' ? `Hand ${S.n}` : S.mode === 'drill' ? K.DRILLS[S.kind].name : 'Review at the end';
  $('pot').textContent = fmt(K.potOf(g)); $('tocall').textContent = me ? fmt(me.call) : '0'; $('chips').textContent = fmt(g.stack[HERO]);
  $('netl').textContent = S.mode === 'drill' ? 'Good answers' : 'Won or lost'; $('net').textContent = S.mode === 'drill' ? `${S.good} of ${S.count}` : signed(S.net);
  let h = '';
  for (let k = 1; k < K.N; k++) {
    const p = (HERO + k) % K.N, s = K.STYLES[g.styles[p]], last = [...g.log].reverse().find(e => e.p === p && (e.st === g.st || g.done)), blind = K.off(g, p);
    let txt = '', col = ''; if (g.folded[p]) txt = 'Folded'; else if (o.win && o.win[p]) { txt = 'Wins ' + fmt(o.win[p]); col = 'gold'; } else if (g.stack[p] === 0) { txt = 'All-in'; col = 'red'; } else if (last) { const raised = last.a.t === 'raise'; txt = raised ? (last.c.cur ? 'Raise ' : 'Bet ') + last.a.to : last.c.call ? 'Call ' + (last.c.bet + last.c.call) : 'Check'; col = raised ? 'orange' : last.c.call ? 'blue' : 'grey'; }
    else if (g.st === 0 && (blind === 1 || blind === 2)) { txt = blind === 1 ? 'Small ' + K.SB : 'Big ' + K.BB; col = 'grey'; }
    const tell = !g.done && !g.folded[p] && [...g.log].reverse().find(e => e.p === p && e.st === g.st && e.tell), hot = g.mood && g.mood[p] >= .3;
    const open = o.reveal && (o.reveal === 'all' || !g.folded[p]);
    h += `<button class="seat${g.folded[p] ? ' out' : ''}${!g.done && g.turn === p ? ' turn' : ''}${o.win && o.win[p] ? ' win' : ''}${hot ? ' hot' : ''}" data-p="${p}" aria-label="${s.name}, ${fmt(g.stack[p])} chips${txt ? ', ' + txt : ''}${hot ? ', steaming' : ''}${tell ? ', ' + s[tell.tell] : ''}">${tell ? `<span class="tl">${cap(s[tell.tell])}</span>` : hot ? '<span class="tl steam">Steaming</span>' : ''}${p === g.btn ? '<span class="d" title="Dealer button">D</span>' : ''}<img src="${Art.faces[g.styles[p]]}" alt=""><b>${s.name}</b>${set.styles ? `<span class="tag">${s.tag}</span>` : ''}<span class="st">${fmt(g.stack[p])}</span>${open ? minis(g.cards[p]) : ''}<span class="do ${col}${o.fresh === p ? ' new' : ''}">${txt}</span></button>`;
  }
  $('opps').innerHTML = h; cards('board', g.board, 5); cards('hole', g.cards[HERO]);
  $('me').classList.toggle('out', g.folded[HERO]);
  const made = g.st && !g.folded[HERO] ? K.handName(g.cards[HERO].concat(g.board)) : '';
  $('meinfo').innerHTML = `<b>${made || K.POS[K.off(g, HERO)]}</b><span>${made ? K.POS[K.off(g, HERO)] : g.folded[HERO] ? 'You folded' : 'Your seat this hand'}${g.btn === HERO ? ' <span class="d">(dealer)</span>' : ''}</span>${g.bet[HERO] ? `<br><span class="d">In front of you: ${fmt(g.bet[HERO])}</span>` : ''}`;
  const st = story(g); $('story').textContent = o.msg || (S.mode === 'drill' ? st.join(' ') : st[st.length - 1]) || 'Cards are out.';
}
$('opps').addEventListener('click', e => {
  const b = e.target.closest('.seat'); if (!b) return; const s = K.STYLES[S.g.styles[b.dataset.p]], t = $('tip'); Art.play('click');
  if (!t.hidden && t.dataset.p === b.dataset.p) { t.hidden = true; return; }
  t.dataset.p = b.dataset.p; t.innerHTML = `<b>${s.name}${set.styles ? ': ' + s.tag.toLowerCase() : ''}</b><br>${set.styles ? s.tip : 'Playing styles are hidden. Watch how they bet, or turn styles on in Settings.'}${S.g.mood && S.g.mood[b.dataset.p] >= .3 ? '<br>Steaming after losing a big pot, so looser and wilder than usual.' : ''}${bookLines(S.g.styles[b.dataset.p]).map(x => '<br>' + x).join('')}`; t.style.top = $('opps').getBoundingClientRect().bottom - $('table').getBoundingClientRect().top + 8 + 'px'; t.hidden = false;
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('.seat,#tip')) $('tip').hidden = true; });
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
const page = k => book[k] = book[k] || { n: 0, in: 0, up: 0, shown: 0, weak: 0, s: [0, 0], w: [0, 0] };
function noteHand(g) { for (let p = 0; p < K.N; p++) if (p !== HERO && K.STYLES[g.styles[p]]) { const b = page(g.styles[p]), m = g.log.filter(e => e.p === p && e.st === 0); b.n++; if (m.some(e => e.a.t === 'raise' || e.a.t === 'call' && e.c.call)) b.in++; if (m.some(e => e.a.t === 'raise')) b.up++; } save('book', book); }
function noteCards(g, p) { // their cards are face up, so compare them with how they acted
  const b = page(g.styles[p]), bets = g.log.filter(e => e.p === p && e.st && e.a.t === 'raise'), hsAt = st => K.table(g.run.slice(0, st + 2)).hs[K.comboId(...g.cards[p])];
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
  show('book'); $('book').innerHTML = `<div class="page"><h1>Notebook</h1><p>What you've seen each opponent do, across every game. The more hands you see to the end, the more it fills up. After a hand, Show all cards adds notes too.</p><div class="cards">${Object.keys(K.STYLES).map(k => { const s = K.STYLES[k], l = bookLines(k); return `<article class="panel note"><img src="${Art.faces[k]}" alt=""><div><h3>${s.name}</h3>${set.styles ? `<p class="sm">${s.tag}</p>` : ''}${l.length ? l.map(x => `<p>${x}</p>`).join('') : '<p>Nothing noted yet.</p>'}</div></article>`; }).join('')}</div><div class="row"><button class="btn green" data-menu>Menu</button></div></div>`;
}

async function heroTurn() {
  const g = S.g, snap = K.snapshot(g), c = K.ctx(g), L = K.legal(g), key = run + ':' + S.n + ':' + S.count + ':' + g.log.length;
  brain({ type: 'warm', snap, key }); persist(); Art.play('turn'); let guess = null, read = null; const x = g.st ? K.readOn(snap) : null, tl = K.tellNow(g);
  if (x && (S.kind === 'read' || set.reads === 'all' || set.reads === 'some' && Math.random() < (tl && tl.p === x.p ? .6 : .2))) read = await readPrompt(snap, x);
  else if (g.st > 0 && (set.odds === 'all' || set.odds === 'some' && Math.random() < .3)) guess = await oddsPrompt(snap, key);
  const P = c.pot + c.call, r5 = x => Math.max(L.minTo, Math.min(L.maxTo, Math.round(x / 5) * 5));
  let pre = g.st === 0 ? (c.raises ? [['2.5x', c.cur * 2.5], ['3x', c.cur * 3], ['4x', c.cur * 4]] : [['2.5 blinds', 25], ['3 blinds', 30], ['4 blinds', 40]]) : c.call ? [['Half pot', c.cur + P * .5], ['¾ pot', c.cur + P * .75], ['Pot', c.cur + P]] : [['⅓ pot', c.pot / 3], ['⅔ pot', c.pot * 2 / 3], ['Pot', c.pot]];
  pre = pre.filter((x, i) => r5(x[1]) < L.maxTo && !pre.slice(0, i).some(y => r5(y[1]) === r5(x[1]))); let to = pre.length ? r5(pre[Math.min(1, pre.length - 1)][1]) : L.maxTo; pre.push(['All-in', L.maxTo]);
  const a = $('acts');
  const pick = await until(new Promise(ok => {
    a.innerHTML = (L.canRaise ? `<div class="sizes">${pre.map((x, i) => `<button class="btn grey" data-i="${i}">${x[0]}</button>`).join('')}<input type="range" id="size" aria-label="Bet size" min="${L.minTo}" max="${L.maxTo}" step="5"></div>` : '') +
      `<div class="big">${L.call ? '<button class="btn red" data-do="fold">Fold</button>' : ''}<button class="btn blue" data-do="call">${L.call ? (L.call >= g.stack[HERO] ? 'All-in ' : 'Call ') + fmt(L.call) : 'Check'}</button>${L.canRaise ? '<button class="btn orange" data-do="raise" id="rbtn"></button>' : ''}</div>`;
    const upd = () => { if (!L.canRaise) return; $('size').value = to; $('rbtn').textContent = to >= L.maxTo ? 'All-in ' + fmt(to) : (c.cur ? 'Raise to ' : 'Bet ') + fmt(to); a.querySelectorAll('[data-i]').forEach((b, i) => b.classList.toggle('on', r5(pre[i][1]) === to)); };
    const fin = t => { a.onclick = null; onKey = null; a.innerHTML = ''; ok(t === 'raise' ? { t, to } : { t }); };
    a.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.i) { to = r5(pre[b.dataset.i][1]); Art.play('click'); upd(); } else if (b.dataset.do) fin(b.dataset.do); };
    if (L.canRaise) $('size').oninput = e => { to = +e.target.value >= L.maxTo - 5 ? L.maxTo : +e.target.value; upd(); };
    onKey = k => { k = k.toLowerCase(); if (k === 'f' && L.call) fin('fold'); else if (k === 'c') fin('call'); else if (k === 'r' && L.canRaise) fin('raise'); else if (L.canRaise && k >= '1' && k <= String(pre.length)) { to = r5(pre[k - 1][1]); upd(); } else if (L.canRaise && (k === 'arrowup' || k === 'arrowdown')) { to = r5(to + (k === 'arrowup' ? 5 : -5)); upd(); } else return false; return true; };
    upd();
  }));
  const rec = { snap, a: pick, hand: S.n, guess, read, hot: S.sting > 0, res: null, story: story(g) }; S.recs.push(rec); rec.p = judge(rec, key); return { pick, rec };
}
function judge(rec, key) { return ask({ type: 'grade', snap: rec.snap, a: rec.a, key: key || 'r' + Math.random() }).then(r => { rec.res = r; note(r); return r; }); }
function note(r) { hist.push({ t: Date.now(), g: r.g, c: Math.round(r.cost * 100) / 100, l: r.g > 1 ? r.leak || '' : '', s: r.st, k: r.kind, d: S && S.mode === 'drill' ? 1 : 0 }); hist = hist.slice(-2000); save('hist', hist); }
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
async function coachPanel(rec, label) {
  const el = $('coach'); el.hidden = false; el.innerHTML = '<div class="body"><h2>Checking your move…</h2></div>'; const r = await until(rec.p);
  Art.mood(r.g > 2 ? 'bad' : r.g === 0 ? 'good' : S.mode === 'drill' ? 'drill' : 'table', 2500); Art.play(r.g > 2 ? 'bad' : r.g < 2 ? 'good' : 'click'); if (r.g === 4) shake();
  el.innerHTML = `<div class="body">${decision(r, { read: rec.read, hot: rec.hot })}</div><div class="go"><button class="btn green" data-v="ok">${label}</button></div>`; el.querySelector('.go button').focus({ preventScroll: true });
  await choose(el, { Enter: 'ok', ' ': 'ok' }); el.hidden = true; return r;
}

/* ---------- playing hands ---------- */
const shuffled = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
const fresh = mode => ({ mode, n: 1, btn: Math.random() * K.N | 0, stacks: Array(K.N).fill(K.START), styles: ['hero', ...shuffled(Object.keys(K.STYLES))], g: null, recs: [], mood: null, image: 0, sting: 0, script: null, net: 0, hands: [], count: 0, good: 0, kind: '' });
function persist() { if (S && S.mode !== 'drill') save('sess', packed()); }
const packed = () => ({ ...S, recs: S.recs.map(r => ({ snap: r.snap, a: r.a, hand: r.hand, guess: r.guess, read: r.read, hot: r.hot, res: r.res, story: r.story })) });

async function playHand() {
  const g = S.g; Art.mood('table'); $('coach').hidden = true; $('acts').innerHTML = ''; table(); await wait(set.fast ? 250 : 650);
  while (!g.done) {
    const p = g.turn, st = g.st, nb = g.board.length; let a;
    if (p === HERO) {
      table(); const t = await heroTurn(); a = t.pick; const all = a.t === 'raise' && a.to >= K.legal(g).maxTo; K.apply(g, a); sound(a, all);
      if (S.mode === 'coach') { table(); await coachPanel(t.rec, 'Continue'); }
    } else {
      table(); await wait(g.folded[HERO] ? 60 : set.fast ? 160 : 520); a = S.script && S.script.length ? S.script.shift() : K.botAct(g); const all = a.t === 'raise' && a.to >= K.legal(g).maxTo; K.apply(g, a); K.showTell(g, Math.random(), Math.random()); if (!g.folded[HERO] || a.t === 'raise') sound(a, all);
    }
    if (g.done === 'showdown' && nb < 5 && st < 3) { // all-in: turn the rest of the board over slowly
      const full = g.board; for (let n = Math.max(3, nb + (nb >= 3 ? 1 : 0)); n <= 5; n++) { g.board = full.slice(0, n); table({ reveal: 'live', msg: 'All-in. No more betting.' }); await wait(set.fast ? 500 : 1100); } g.board = full;
    } else { table({ fresh: p }); if (g.st !== st && !g.done) await wait(g.folded[HERO] ? 150 : 500); }
  }
  const pay = K.settle(g), before = g.stack[HERO] + g.total[HERO], win = {}; pay.forEach((x, i) => { if (x > g.total[i] || x > 0 && g.done === 'fold') win[i] = x; if (x > 0 && !Object.keys(win).length) win[i] = x; g.stack[i] += x; });
  const f = K.aftermath(g, pay); S.mood = f.mood; S.image = f.image; S.caught = (S.caught || 0) + (f.caught ? 1 : 0); noteHand(g); if (g.done === 'showdown') for (let p = 0; p < K.N; p++) if (p !== HERO && !g.folded[p]) noteCards(g, p);
  const d = g.stack[HERO] - before; S.net += d; S.sting = d <= -20 * K.BB ? 2 : Math.max(0, (S.sting || 0) - 1); S.hands.push({ n: S.n, d }); S.stacks = g.stack.slice(); S.over = true; g.bet.fill(0);
  const names = Object.keys(win).map(Number), msg = names.map(i => `${who(g, i)} ${i === HERO ? 'win' : 'wins'} ${fmt(win[i])}${g.done === 'showdown' ? ' with ' + lower(K.handName(g.cards[i].concat(g.board))) : ''}`).join('. ') + '.';
  S.end = { win, msg: msg + (f.steam.length && S.mode !== 'one' ? ` ${f.steam.map(p => who(g, p)).join(' and ')} ${f.steam.length > 1 ? 'look' : 'looks'} rattled.` : '') + (f.caught && S.mode !== 'one' ? ' The table saw your bluff.' : '') }; if (d > 0) { Art.play('win'); Art.mood('good', 1800); }
  await handOver();
}
const lower = s => (/^(Pair|Straight|Flush|Full|Royal)/.test(s) ? 'a ' : '') + s.charAt(0).toLowerCase() + s.slice(1);
async function handOver() {
  const g = S.g, last = S.mode === 'one' || S.mode === 'ten' && S.n >= 10; let all = false; persist();
  for (;;) {
    table({ win: S.end.win, reveal: all ? 'all' : g.done === 'showdown' ? 'live' : '', msg: S.end.msg });
    $('acts').innerHTML = `<div class="big"><button class="btn grey" data-v="all"${all ? ' disabled' : ''}>Show all cards</button><button class="btn green" data-v="go">${last ? 'See my review' : 'Next hand'}</button></div>`;
    if (await choose($('acts'), { Enter: 'go', ' ': 'go' }) === 'go') return; if (!all) for (let p = 0; p < K.N; p++) if (p !== HERO && (g.folded[p] || g.done !== 'showdown')) noteCards(g, p); all = true;
  }
}
async function session(resume) {
  const me = ++run; show('table'); Art.mood('table');
  try {
    for (;;) {
      if (resume && S.g && S.over) await handOver();
      else {
        if (!(resume && S.g)) { const st = S.stacks.map(x => Math.max(x, K.START)); S.over = false; if (S.mode === 'one') { const d = K.dealPlayable(S.styles, HERO); S.g = d.g; S.script = d.moves; } else S.g = K.newHand({ btn: S.btn, stacks: st, styles: S.styles, hero: HERO, mood: S.mood || undefined, image: S.image || 0 }); shown.board = shown.hole = null; $('board').dataset.k = $('hole').dataset.k = 'x'; }
        await playHand();
      }
      resume = false; if (S.mode === 'one' || S.mode === 'ten' && S.n >= 10) break;
      S.n++; S.btn = (S.btn + 1) % K.N; if (S.mode === 'coach') S.recs = [];
    }
    await review();
  } catch (e) { if (!(e instanceof Stop)) throw e; }
}

/* ---------- drills ---------- */
const weakest = () => { const t = {}; for (const h of hist.slice(-200)) if (h.l) t[h.l] = (t[h.l] || 0) + h.c; const k = Object.keys(t).sort((a, b) => t[b] - t[a]); return k[0] || ''; };
async function drill(kind) {
  ++run; show('table'); Art.mood('drill'); S = fresh('drill'); const weak = kind === 'weak';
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
  if (S.mode === 'ten') {
    const im = S.image || 0; l.push(['How they saw you', S.caught ? `They caught you bluffing${S.caught > 1 ? ' ' + S.caught + ' times' : ''}, so they'd call you more often from now on. Switch to betting good hands.` : im <= -.25 ? 'As a tight player. You folded a lot, so your next bluff would get extra respect.' : im >= .25 ? 'As a busy player. You bet a lot, so they\'d call you lighter. Wait for a good hand and bet it big.' : 'As a balanced player. Nobody had a reason to call you more or less than usual.']);
    if (hot.length) l.push(['Your own head', hc >= 2 ? `After losing a big pot, you gave up about ${K.bbs(hc)} in the hands right after. Take a breath after a loss, and play only clear hands until it stops stinging.` : 'You lost a big pot and kept playing well straight after. Most people don\'t.']);
  }
  return l.length ? `<div class="panel folk"><h2>The people side</h2>${l.map(x => `<p class="ln"><b class="k">${x[0]}:</b> ${x[1]}</p>`).join('')}</div>` : '';
}
async function review() {
  show('review'); Art.mood('menu'); const el = $('review'), recs = S.recs; let left = recs.filter(r => !r.res).length;
  const tell = () => el.innerHTML = `<div class="page"><h1>Checking your decisions…</h1><p>${recs.length - left} of ${recs.length} done</p></div>`;
  if (left) { tell(); recs.forEach(r => { if (!r.res && r.p) r.p.then(() => { left--; if (left) tell(); }); }); await until(Promise.all(recs.map(r => r.res || r.p))); }
  persist(); const all = recs.map((r, i) => ({ ...r.res, hand: r.hand, story: r.story, i, read: r.read, hot: r.hot })), lost = all.reduce((s, r) => s + r.cost, 0), score = K.score(lost, S.mode === 'ten' ? 10 : 1);
  const bad = all.filter(r => r.g > 1).sort((a, b) => b.cost - a.cost), ok = all.filter(r => r.g < 2).sort((a, b) => b.pot - a.pot), leaks = {}; for (const r of bad) leaks[r.leak] = (leaks[r.leak] || 0) + r.cost; const main = Object.keys(leaks).sort((a, b) => leaks[b] - leaks[a])[0];
  const box = (r, h) => `<article class="panel dec"><div class="hd"><span>${S.mode === 'ten' ? 'Hand ' + r.hand + ', ' : ''}${K.STREET[r.st].toLowerCase()}</span><span>Pot ${fmt(r.pot)}</span></div><p class="sm">${r.pos}. ${r.story.join(' ')}</p>${decision(r, { short: true, read: r.read, hot: r.hot })}</article>`.replace(/<span>(p|f|t|r)/, (m, c) => S.mode === 'ten' ? m : '<span>' + c.toUpperCase());
  const luck = S.net > 0 && lost > 3 ? 'You finished ahead, but some of that was luck.' : S.net < 0 && lost < 1.5 ? 'You played well and still lost chips. That happens, so keep doing this.' : S.net < 0 && lost > 3 ? 'Some of those lost chips came from the mistakes below.' : 'Your result matches how you played.';
  el.innerHTML = `<div class="page"><div class="top"><div class="big100"><b>${score}</b><span>out of 100</span></div><div><h1>${bad.length ? `${bad.length} ${bad.length === 1 ? 'decision' : 'decisions'} to fix` : 'Clean play, nothing to fix'}</h1><p>${S.net ? `You ${S.net > 0 ? 'won' : 'lost'} ${fmt(Math.abs(S.net))} chips` : 'You broke even'} and gave up about ${K.bbs(lost)} in mistakes. ${luck}</p></div></div>
    <div class="tally">${K.GRADES.map((n, i) => { const k = all.filter(r => r.g === i).length; return k ? `<span class="${GC[i]}">${k} ${n.toLowerCase()}${i > 1 && k > 1 ? 's' : ''}</span>` : ''; }).join('')}</div>
    ${main ? `<div class="panel row"><div style="flex:1 1 300px"><h3>Work on this first: ${K.LEAKS[main].name.toLowerCase()}</h3><p>${K.LEAKS[main].fix}</p></div><button class="btn purple" data-drill="${K.LEAKDRILL[main]}">Practise this</button></div>` : ''}
    ${peopleHTML(all)}
    ${bad.length ? `<h2>What to do differently</h2><div class="cards">${bad.map(box).join('')}</div>` : ''}
    ${ok.length ? `<h2>What you did right</h2><div class="cards">${ok.slice(0, 3).map(box).join('')}</div>${ok.length > 3 ? `<details class="panel"><summary>Show ${ok.length - 3} more good ${ok.length === 4 ? 'decision' : 'decisions'}</summary><div class="cards">${ok.slice(3).map(box).join('')}</div></details>` : ''}` : ''}
    <div class="row"><button class="btn green" data-again>Play again</button><button class="btn grey" data-menu>Menu</button></div></div>`;
  save('sess', null); S.finished = true;
}
$('review').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; Art.play('click'); if (b.dataset.drill) drill(b.dataset.drill); else if ('again' in b.dataset) start(S.mode); else if ('menu' in b.dataset) menu(); });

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
    <div class="row"><button class="btn green" data-menu>Menu</button>${hist.length ? sure ? '<span>Erase your whole history?</span><button class="btn red" data-wipe>Yes, erase it</button><button class="btn grey" data-keep>Keep it</button>' : '<button class="btn grey" data-ask>Reset history</button>' : ''}</div></div>`;
}
$('book').addEventListener('click', e => { if (e.target.closest('[data-menu]')) { Art.play('click'); menu(); } });
$('openbook').onclick = () => { Art.play('click'); bookPage(); };
$('leaks').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; Art.play('click'); const d = b.dataset; if (d.drill) drill(d.drill); else if ('menu' in d) menu(); else if ('ask' in d) leaksPage(true); else if ('keep' in d) leaksPage(); else if ('wipe' in d) { hist = []; oddsLog = []; readLog = []; save('hist', hist); save('odds', oddsLog); save('reads', readLog); leaksPage(); } });

/* ---------- menu and settings ---------- */
function start(mode) { S = fresh(mode); session(false); }
function revive(s) { S = s; S.count = S.count || 0; for (const r of S.recs) if (!r.res) r.p = judge(r); session(true); }
function menu() {
  ++run; show('menu'); Art.mood('menu'); $('coach').hidden = true; const s = load('sess', null), r = $('resume'); r.hidden = !(s && s.g);
  if (s && s.g) { r.innerHTML = `<button class="btn green" style="width:100%">Carry on with your ${{ coach: 'coached game, hand ' + s.n, one: 'one-hand game', ten: 'ten hands, hand ' + s.n + ' of 10' }[s.mode]}</button>`; r.onclick = () => { Art.play('click'); revive(s); }; }
  $('drillbtns').innerHTML = [['weak', 'My weak spots'], ...Object.entries(K.DRILLS).map(([k, d]) => [k, d.name])].map(([k, n], i) => `<button class="btn ${i ? 'grey' : 'purple'}" data-drill="${k}">${n}</button>`).join('');
}
$('menu').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.mode) { Art.play('click'); start(b.dataset.mode); } else if (b.dataset.drill) { Art.play('click'); drill(b.dataset.drill); } });
$('openleaks').onclick = () => { Art.play('click'); leaksPage(); };
$('openset').onclick = e => { const f = $('settings'); f.hidden = !f.hidden; e.currentTarget.setAttribute('aria-expanded', !f.hidden); Art.play('click'); if (!f.hidden) f.scrollIntoView({ block: 'nearest' }); };
$('quit').onclick = () => { Art.play('click'); menu(); };
$('settings').onsubmit = e => e.preventDefault();
for (const k of ['sound', 'styles', 'fast', 'crt', 'odds', 'reads']) { const i = $('s-' + k), pick = k === 'odds' || k === 'reads'; if (pick) i.value = set[k]; else i.checked = set[k]; i.onchange = () => { set[k] = pick ? i.value : i.checked; save('set', set); useSet(); }; }
function useSet() { Art.sound.v = set.sound; document.body.classList.toggle('nocrt', !set.crt); }
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || e.repeat && !e.key.startsWith('Arrow')) return; if (e.key === 'Escape') { $('tip').hidden = true; return; } if (e.target.matches?.('input[type=range]') && e.key.startsWith('Arrow')) return; if (onKey && onKey(e.key)) e.preventDefault(); });
$('fan').innerHTML = ['Ts', 'Jh', 'Qc', 'Kd', 'As'].map((c, i) => face(K.parseCard(c), i, 'in').replace('style="', `style="--i:${i - 2};`)).join('');

useSet();
const boot = d => { menu(); if (d && d.s && d.s.g) revive(d.s); };
boot();
window.__dgp = { K, get S() { return S; }, get hist() { return hist; } };
}
