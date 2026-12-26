/* The Long Night: rooms, house rules, charms and scoring. No page code in here, so it can be tested on its own. */
function NightRules(K) {
  const ROOMS = [
    { name: 'The Kitchen Table', sub: 'Warm lamp, cold pizza, five friends.', seats: 6, hands: 5, goal: 300, felt: 'emerald' },
    { name: 'The Garage', sub: 'Somebody brought a real deck this time.', seats: 6, hands: 5, goal: 600, felt: 'rust' },
    { name: 'The Riverboat', sub: 'You can\'t walk out of this one.', seats: 6, hands: 5, goal: 950, felt: 'river' },
    { name: 'The Back Room', sub: 'Knock twice. Don\'t ask names.', seats: 6, hands: 5, goal: 1400, felt: 'plum' },
    { name: 'The Casino', sub: 'No clocks on the walls, for a reason.', seats: 7, hands: 5, goal: 1900, felt: 'gold' },
    { name: 'The Penthouse', sub: 'One chair is taken. The House has been waiting.', seats: 2, hands: 8, goal: 2600, felt: 'blood' },
  ];
  const TWISTS = {
    none: { name: 'House rules: none', text: 'Just good poker.' },
    rowdy: { name: 'Rowdy crowd', text: 'Everyone sits down half-steaming.' },
    dark: { name: 'Lights out', text: 'Playing styles are hidden. Work out who\'s who.' },
    clock: { name: 'On the clock', text: 'You get 20 seconds a move, then you check or fold.' },
    small: { name: 'Short stacks', text: 'Everyone starts each hand with 25 big blinds.' },
    stone: { name: 'Stone faces', text: 'Nobody gives anything away in here.' },
    fog: { name: 'Smoke in the air', text: 'The pot is hidden. Keep count yourself.' },
    rich: { name: 'Big money', text: 'The goal is a quarter higher, but clearing the room pays double.' },
  };
  /* Charms bend the scoring or show you something. They never change how anyone plays, and the coach grades with whatever you've seen. */
  const CHARMS = {
    abacus: { name: 'Abacus', price: 6, text: 'Shows your chance of winning after the flop.' },
    bird: { name: 'Little Bird', price: 6, text: 'Whispers what the player you\'re facing probably has.' },
    loupe: { name: 'Marked Card', price: 5, use: true, text: 'Tap once a room to see one card of the player you\'re facing.' },
    sleeve: { name: 'Up The Sleeve', price: 5, use: true, text: 'Tap once a room, before the flop, to swap both your cards.' },
    shirt: { name: 'Loud Shirt', price: 4, text: 'Opponents always give something away when they bet or call.' },
    rocks: { name: 'Patience', price: 4, text: 'Good folds score 20 more.' },
    cape: { name: 'Hero Cape', price: 5, text: 'Good calls after the flop score 40 more.' },
    smoke: { name: 'Smoke Bomb', price: 6, text: 'Good bets with a losing hand score triple.' },
    river: { name: 'River Rat', price: 5, text: 'Good river decisions score double.' },
    stage: { name: 'Big Stage', price: 6, text: 'Good decisions in pots over 30 big blinds score double.' },
    dealer: { name: 'Dealer\'s Friend', price: 3, text: 'Good decisions on the button score 25 more.' },
    socks: { name: 'Matching Socks', price: 3, text: 'Good decisions with two cards of one suit score 20 more.' },
    dice: { name: 'Twin Dice', price: 4, text: 'Good decisions with a pocket pair score 50 more.' },
    talk: { name: 'Small Talk', price: 4, text: 'Winning because everyone folded scores 50.' },
    show: { name: 'Show-Off', price: 5, text: 'Winning with your cards face up scores 90.' },
    ember: { name: 'Ember', price: 6, text: 'Your heat never drops below 2.' },
    bellows: { name: 'Bellows', price: 7, text: 'Heat climbs twice as fast.' },
    mind: { name: 'Mind Reader', price: 5, text: 'Right reads score triple.' },
    ice: { name: 'Ice Pack', price: 4, text: 'After you lose a big pot, your next good decision scores triple.' },
    vest: { name: 'Thick Skin', price: 6, text: 'The first blunder in each room costs no nerve and no heat.' },
    coffee: { name: 'Strong Coffee', price: 7, text: 'One more hand in every room.' },
    pig: { name: 'Piggy Bank', price: 4, text: 'Each perfect decision after the flop has a 1 in 3 chance to pay a coin.' },
    card: { name: 'Loyalty Card', price: 4, text: 'Everything in the shop costs 1 less, and the first new stock each visit is free.' },
  };
  const SLOTS = 5, NERVE = 5, MAXHEAT = 6, has = (n, k) => n.charms.includes(k);
  const fresh = () => ({ room: 0, hand: 1, pts: 0, total: 0, heat: 1, nerve: NERVE, coins: 4, charms: [], used: {}, twist: 'none', stock: [], seen: ['none'], cleared: 0, best: 0, cold: false, vest: false });
  const goal = n => Math.round(ROOMS[n.room].goal * (n.twist === 'rich' ? 1.25 : 1) / 10) * 10;
  const hands = n => ROOMS[n.room].hands + (has(n, 'coffee') ? 1 : 0);
  const floor = n => has(n, 'ember') ? 2 : 1;
  /* One graded decision. r is the coach's grade, x adds: hole cards, whether you're on the button, and the big blind. */
  function decide(n, r, x, u) {
    const good = r.g < 2, easy = r.st === 0 && r.a.t === 'fold' && r.chart && r.chart.w.fold === 1 && K.PF[r.chart.cls] > r.chart.play + .12, notes = [];
    let base = [40, 30, 0, -20, -60][r.g], coin = 0, nerve = 0;
    if (easy) base = 20; else if (good) base += 5 * r.st + Math.min(40, Math.round(r.pot / x.bb));
    const add = (k, v) => { base += v; notes.push(CHARMS[k].name); }, mul = (k, v) => { base *= v; notes.push(CHARMS[k].name); };
    if (good) {
      if (has(n, 'rocks') && r.a.t === 'fold') add('rocks', 20);
      if (has(n, 'cape') && r.st && r.a.t === 'call' && r.call > 0) add('cape', 40);
      if (has(n, 'dealer') && x.btn) add('dealer', 25);
      if (has(n, 'socks') && (x.hole[0] & 3) === (x.hole[1] & 3)) add('socks', 20);
      if (has(n, 'dice') && x.hole[0] >> 2 === x.hole[1] >> 2) add('dice', 50);
      if (has(n, 'river') && r.st === 3) mul('river', 2);
      if (has(n, 'stage') && r.pot > 30 * x.bb) mul('stage', 2);
      if (has(n, 'smoke') && r.st && r.a.t === 'raise' && r.eq < .45) mul('smoke', 3);
      if (has(n, 'ice') && n.cold && !easy) { mul('ice', 3); n.cold = false; }
      if (has(n, 'pig') && r.g === 0 && r.st && u < 1 / 3) { coin = 1; notes.push(CHARMS.pig.name); }
    }
    // mistakes cost points, but heat doesn't make them worse
    const heat = good ? n.heat : 1, pts = Math.max(-n.pts, Math.round(base * heat)); n.pts += pts; n.total += pts; n.coins += coin; n.best = Math.max(n.best, pts);
    if (good && !easy) n.heat = Math.min(MAXHEAT, n.heat + (has(n, 'bellows') ? .5 : .25));
    else if (r.g === 3) n.heat = Math.max(floor(n), 1 + Math.floor((n.heat - 1) * 2) / 4);
    else if (r.g === 4) { if (has(n, 'vest') && !n.vest) { n.vest = true; notes.push(CHARMS.vest.name); } else { n.heat = floor(n); nerve = -1; n.nerve--; } }
    return { base: Math.round(base), heat, pts, coin, nerve, notes, easy };
  }
  function read(n, ok) { if (ok < 2) return 0; const p = Math.round(15 * n.heat * (has(n, 'mind') ? 3 : 1)); n.pts += p; n.total += p; n.heat = Math.min(MAXHEAT, n.heat + .25); return p; }
  /* A finished hand: net is in big blinds. Winning helps, but it's capped so luck can't carry you. */
  function handDone(n, net, how) {
    let p = Math.round(Math.min(40, Math.max(0, net))); const notes = [];
    if (net > 0 && how === 'fold' && has(n, 'talk')) { p += 50; notes.push(CHARMS.talk.name); }
    if (net > 0 && how === 'showdown' && has(n, 'show')) { p += 90; notes.push(CHARMS.show.name); }
    if (net <= -20) n.cold = true; n.pts += p; n.total += p; return { pts: p, notes };
  }
  const pay = n => { const spare = hands(n) - n.hand; return { room: 4 * (n.twist === 'rich' ? 2 : 1), nerve: n.nerve >= NERVE ? 1 : 0, spare, over: n.pts >= goal(n) * 1.5 ? 2 : 0 }; };
  function clear(n) { const p = pay(n); n.coins += p.room + p.nerve + p.spare + p.over; n.cleared++; return p; }
  function next(n, r) { // on to the next room, with a house rule you haven't had tonight
    n.room++; n.hand = 1; n.pts = 0; n.used = {}; n.vest = false; n.heat = Math.max(floor(n), 1 + Math.floor((n.heat - 1) * 2) / 4);
    n.twist = n.coming; n.coming = null; return n;
  }
  function plan(n, r) { const last = n.room + 1 >= ROOMS.length - 1, left = Object.keys(TWISTS).filter(k => !n.seen.includes(k)); n.coming = last ? 'none' : left[r() * left.length | 0]; n.seen.push(n.coming); return n.coming; }
  function stock(n, r) { const left = Object.keys(CHARMS).filter(k => !n.charms.includes(k)); n.stock = K.shuffle(r).map(i => left[i]).filter(Boolean).slice(0, 3); return n.stock; }
  const price = (n, k) => Math.max(1, CHARMS[k].price - (has(n, 'card') ? 1 : 0));
  const buy = (n, k) => { const p = price(n, k); if (n.coins < p || n.charms.length >= SLOTS || has(n, k)) return false; n.coins -= p; n.charms.push(k); n.stock = n.stock.filter(x => x !== k); if (k === 'ember') n.heat = Math.max(2, n.heat); return true; };
  const sell = (n, k) => { if (!has(n, k)) return 0; const v = Math.floor(CHARMS[k].price / 2); n.charms = n.charms.filter(x => x !== k); n.coins += v; return v; };
  const HEAL = 4, heal = n => { if (n.coins < HEAL || n.nerve >= NERVE) return false; n.coins -= HEAL; n.nerve++; return true; };
  return { ROOMS, TWISTS, CHARMS, SLOTS, NERVE, HEAL, has, fresh, goal, hands, decide, read, handDone, pay, clear, next, plan, stock, price, buy, sell, heal };
}
if (typeof module !== 'undefined') module.exports = NightRules;
