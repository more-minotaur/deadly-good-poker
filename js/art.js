/* Pixel art, moving background and sounds. All drawn or generated here; no image or audio files. */
const Art = (() => {
  const PIP = ['...XXX...|..XXXXX..|..XXXXX..|.XXXXXXX.|XXXXXXXXX|XXXXXXXXX|.XX.X.XX.|....X....|...XXX...',
    '....X....|...XXX...|..XXXXX..|.XXXXXXX.|XXXXXXXXX|.XXXXXXX.|..XXXXX..|...XXX...|....X....',
    '.XX...XX.|XXXX.XXXX|XXXXXXXXX|XXXXXXXXX|XXXXXXXXX|.XXXXXXX.|..XXXXX..|...XXX...|....X....',
    '....X....|...XXX...|..XXXXX..|.XXXXXXX.|XXXXXXXXX|XXXXXXXXX|.XX.X.XX.|....X....|...XXX...'];
  const INK = ['#1b7a57', '#e07b00', '#e0403c', '#2f3a56'];
  const FACE = {
    rock: ['#7d6a9c', { a: '#8f979c', b: '#b9c0c4', c: '#666e74', k: '#1d2326', w: '#fff' },
      '..............|....bbbbb.....|...bbaaaab....|..bbaaaaaaa...|..baaaaaaaaa..|.bakkaaakkaac.|.baawkaaawkac.|.baaaaaaaaaac.|.baaaaccaaaac.|.aaaaaaaaaaac.|.aakkkkkkkaac.|.caaaaaaaaacc.|..cccccccccc..|..............'],
    shark: ['#155e8a', { a: '#5fa8d3', b: '#a9d8ef', c: '#336f94', k: '#0d1c26', w: '#fff' },
      '......c.......|.....ccc......|....cccc......|...aaaaaaa....|..aaaaaaaaaa..|.aaaaaaaaaaaa.|.aakkaaaakkaa.|.aawkaaaawkaa.|.aaaaaaaaaaaa.|.bkkkkkkkkkkb.|.bwkwkwkwkwkb.|.bbkwkwkwkwbb.|..bbbbbbbbbb..|..............'],
    maniac: ['#5a1530', { a: '#f4504a', b: '#ffb02e', c: '#ffe26a', k: '#3a0a0a', w: '#fff' },
      '......a.......|..a..aa...a...|..aa.aaa.aa...|..aaaaaaaaa.a.|.aaabbaabbaaa.|.aabbbbbbbbaa.|aakkbbbbbbkkaa|aabkkbbbbkkbaa|aabwkbccbwkbaa|.abbbccccbbba.|.abkkkkkkkkba.|.aabkwwwwkbaa.|..aabkkkkbaa..|...aaaaaaaa...'],
    station: ['#7a4b12', { a: '#e0403c', b: '#ff8a80', c: '#d9dfe2', k: '#2b0d0d', w: '#fff' },
      '..............|.ccc......ccc.|.ccc......ccc.|.aaa......aaa.|.baa......aaa.|.baa......aaa.|.baaaaaaaaaaa.|.bakkaaaakkaa.|.bawkaaaawkaa.|.baaaaaaaaaaa.|..aakaaaakaa..|...aakkkkaa...|....aaaaaa....|..............'],
    bluffer: ['#3b2a63', { a: '#f1e9ff', b: '#c9b6ee', c: '#e0403c', k: '#241640', w: '#fff', g: '#f2c14e' },
      '.g..........g.|.gg.gg..gg.gg.|.gggggggggggg.|..aaaaaaaaaa..|.aaaaaaaaaaab.|.akkkaaaakkkb.|.aakkkaakkkab.|.aaaaaaaaaaab.|.acaaaaaaaacb.|.aakaaaaaakab.|..aakkkkkkab..|...aaccccab...|....aaaabb....|..............'],
    trapper: ['#24473a', { a: '#57b86b', b: '#9ee6a0', c: '#2d7a45', k: '#10241a', y: '#f7d84a', r: '#f4504a' },
      '..............|...cccccccc...|..caaaaaaaac..|.caaaaaaaaaac.|.ayyaaaaaayya.|.aykyaaaaykya.|.ayyyaaaayyya.|.aaaaaaaaaaaa.|.aaakaaaakaaa.|..bbbbbbbbbb..|..bkkkkkkkkb..|...bbbrrbbb...|......rr......|.....r..r.....'],
    gambler: ['#8c2f2b', { a: '#f7f3e8', b: '#cfc8b6', k: '#222a36', r: '#e0403c' },
      '..............|.aaaaaaaaaaab.|.arraaaaaarrb.|.arraaaaaarrb.|.aaaaaaaaaaab.|.aakkaaaakkab.|.aakkaaaakkab.|.aaaaaaaaaaab.|.aaaaaaaaaaab.|.arraaaaaarrb.|.arrkkkkkkrrb.|.aaaaaaaaaaab.|.bbbbbbbbbbbb.|..............'],
    rookie: ['#3a86a8', { a: '#ffd84a', b: '#fff0a0', c: '#e0a81e', k: '#33260a', o: '#f58a1f', w: '#fff' },
      '......a.......|.....aa.aa....|....aaaaaa....|...aaaaaaaa...|..abaaaaaaaa..|..akkaaaakka..|..awkaaaawka..|..aaaoooooaa..|..aaooooooooa.|..aaakkkkkkaa.|...aaooooaaa..|....aaaaaac...|..aaaaaaaaaac.|.aaaaaaaaaaaac'],
    house: ['#14090d', { a: '#2b2f3a', b: '#454c5c', k: '#0b0c10', y: '#ffcf4a', r: '#f4504a', w: '#f7f3e8' },
      '......y.......|.....yyy......|...y.yyy.y....|...yyyyyyy....|...bbbbbbbb...|..baaaaaaaab..|.baaaaaaaaaab.|.barraaaarrab.|.baryaaaayrab.|.baaaaaaaaaab.|.baawkwkwkwab.|..bakwkwkwab..|...bbbbbbbb...|..............'],
  };
  /* charm icons, 9 by 9 */
  const INKS = { r: '#f4504a', b: '#1192f0', g: '#3fae7c', y: '#f2c14e', w: '#f7f3e8', k: '#182226', o: '#f59a0b', p: '#8a68c9', s: '#9fb2b8', d: '#5a7078', n: '#8a5a2b' };
  const ICON = {
    abacus: 'nnnnnnnnn|n.r.r.r.n|nnnnnnnnn|n..bbb..n|nnnnnnnnn|n.y...y.n|nnnnnnnnn|n.gg..g.n|nnnnnnnnn', bird: '.........|...bb....|..bkbb...|yybbbb..b|..bbbbbbb|..bwwbbb.|...wwbb..|....y.y..|.........',
    loupe: '..wwwwww.|..wr...w.|..w.r..w.|..wrrr.w.|..w.r..w.|..w....w.|..w...rw.|..wwwwww.|.........', sleeve: '.......ww|......wrw|pppp..www|ppppppw..|pppppppp.|pppppppp.|pppppppp.|yyyy.....|.........',
    shirt: 'oo.....oo|ooo.r.ooo|oyooooyoo|o.oyooo.o|..ooooy..|..oyooo..|..ooyoo..|..ooooo..|.........', rocks: '.........|...ss....|..swss...|..ssssd..|.sswsssd.|.ssssssd.|sssssdsdd|dddddddd.|.........',
    cape: '..yyyyy..|..rrrrr..|.rrrrrrr.|.rryyyrr.|.rrryrrr.|.rrryrrr.|rrrrrrrrr|rrr.r.rrr|r...r...r', smoke: '......yo.|.....n...|...kkk...|..kkkkk..|.kwkkkkk.|.kkkkkkk.|.kkkkkkk.|..kkkkk..|...kkk...',
    river: '.........|..ss.....|.sksss...|wssssss..|..ssssss.|...s..s.p|......pp.|bbbbbbbbb|.bbb.bbb.', stage: 'rrrrrrrrr|rr.....rr|r.......r|r...y...r|r..yyy..r|r...y...r|r.......r|nnnnnnnnn|nnnnnnnnn',
    dealer: '..wwwww..|.wwwwwww.|wwkkkkwww|wwkwwkkww|wwkwwwkww|wwkwwkkww|wwkkkkwww|.wwwwwww.|..wwwww..', socks: '.pp..pp..|.ww..ww..|.pp..pp..|.ww..ww..|.pp..pp..|.ppp.ppp.|.pppppppp|.........|.........',
    dice: '.rrrr....|.rwrr....|.rrrr....|.rrwrrrrr|.rrrrrwrr|....rrrrr|....rwrwr|....rrrrr|.........', talk: '.wwwwwww.|wwwwwwwww|wwkwkwkww|wwwwwwwww|.wwwwwww.|..ww.....|.ww......|.w.......|.........',
    show: '....y....|....y....|...yyy...|yyyyyyyyy|.yyyyyyy.|..yyyyy..|.yyy.yyy.|.yy...yy.|.........', ember: '....r....|...rr....|..rro.r..|..roorr..|.rroyorr.|.royyyor.|.royyyor.|..ryyyr..|...rrr...',
    bellows: '.........|oo.....r.|nooo..rr.|nnooooory|nnnooooyy|nnooooory|nooo..rr.|oo.....r.|.........', mind: '..ppppp..|.ppwpwpp.|pppwpwppp|ppwwwwwpp|ppwbkbwpp|ppwwwwwpp|.ppppppp.|..ppppp..|...pp....',
    ice: '.........|.bbbbbbb.|bwwbbbbbb|bwbbbbwbb|bbbbbbbbb|bbbwbbbbb|bbbbbbwbb|.bbbbbbb.|.........', vest: 'n.......n|nn.....nn|nnn...nnn|nnnn.nnnn|nnnnynnnn|nnnn.nnnn|nnnnynnnn|nnnn.nnnn|nnnn.nnnn',
    coffee: '..s..s...|...s..s..|.........|.wwwwww..|.wnnnnwww|.wwwwww.w|.wwwwwwww|.wwwwww..|ssssssss.', pig: '.........|...yy....|.rrrrrr..|rkrrrrrr.|rrrrrrrrr|rrrrrrrr.|.rrrrrr..|.rr..rr..|.........',
    card: '.........|bbbbbbbbb|bkkkkkkkb|bbbbbbbbb|bywbbbbbb|bbbbbbyyb|bbbbbbyyb|bbbbbbbbb|.........',
  };
  const draw = (rows, fill, bg) => {
    const c = document.createElement('canvas'); c.width = rows[0].length; c.height = rows.length; const x = c.getContext('2d');
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
    rows.forEach((r, j) => [...r].forEach((ch, i) => { const f = fill(ch); if (f) { x.fillStyle = f; x.fillRect(i, j, 1, 1); } })); return c.toDataURL();
  };
  const pips = PIP.map((p, s) => draw(p.split('|'), ch => ch === 'X' ? INK[s] : 0));
  const faces = {}; for (const k in FACE) faces[k] = draw(FACE[k][2].split('|'), ch => FACE[k][1][ch], FACE[k][0]);

  const icons = {}; for (const k in ICON) icons[k] = draw(ICON[k].split('|'), ch => INKS[ch]);

  /* paint swirl */
  const cv = document.getElementById('bg'), gl = cv.getContext('webgl', { antialias: false, alpha: false }), still = matchMedia('(prefers-reduced-motion:reduce)');
  const PAL = { menu: [[.86, .25, .24], [.07, .42, .68], [.09, .15, .2]], table: [[.16, .45, .37], [.1, .33, .32], [.06, .2, .22]], bad: [[.62, .18, .19], [.36, .12, .18], [.14, .08, .12]], good: [[.75, .55, .16], [.24, .45, .3], [.09, .22, .2]], drill: [[.4, .3, .66], [.2, .25, .48], [.1, .11, .22]] };
  let base = 'menu';
  const FELT = { emerald: PAL.table, river: [[.1, .4, .6], [.08, .27, .45], [.04, .13, .24]], plum: [[.45, .25, .5], [.27, .17, .38], [.12, .08, .19]], rust: [[.6, .33, .18], [.36, .22, .17], [.15, .1, .1]], gold: [[.62, .47, .15], [.25, .33, .2], [.1, .13, .1]], blood: [[.55, .08, .13], [.26, .05, .1], [.07, .02, .04]], void: [[.22, .2, .34], [.08, .08, .15], [.01, .01, .03]] };
  const felt = k => { PAL.table = FELT[k] || FELT.emerald; if (base === 'table') want = PAL.table; };
  let want = PAL.menu, now = want.map(a => a.slice()), back = 0;
  if (gl) {
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }, P = gl.createProgram();
    gl.attachShader(P, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(P, sh(gl.FRAGMENT_SHADER, `precision highp float;uniform vec2 r;uniform float t;uniform vec3 a,b,c;
      void main(){vec2 u=(gl_FragCoord.xy-.5*r)/r.y;float d=length(u);float w=atan(u.y,u.x)+1.9*exp(-d*1.6)+t*.05-d*1.3;vec2 q=vec2(cos(w),sin(w))*d*3.2;
      for(int i=0;i<5;i++){float f=float(i)+1.;q+=vec2(sin(q.y*1.35+t*.21+f*1.7),cos(q.x*1.2-t*.17+f*2.3))*.62;}
      float m=.5+.5*sin(q.x*1.1+q.y*.9),n=.5+.5*sin(q.y*1.5-q.x*.5+1.);m=floor(m*7.)/7.;n=floor(n*7.)/7.;
      vec3 k=mix(b,a,smoothstep(.45,.75,m));k=mix(k,c,smoothstep(.55,.9,n));gl_FragColor=vec4(k*(1.08-.42*d),1.);}`));
    gl.linkProgram(P); gl.useProgram(P);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(P, 0, 'p');
    const at = gl.getAttribLocation(P, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    const U = n => gl.getUniformLocation(P, n), ur = U('r'), ut = U('t'), uc = [U('a'), U('b'), U('c')]; let last = 0;
    const frame = ms => {
      requestAnimationFrame(frame); if (ms - last < 40) return; const ease = 1 - Math.exp((last - ms) / 450); last = ms;
      const w = Math.max(2, innerWidth / 4 | 0), h = Math.max(2, innerHeight / 4 | 0); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
      now.forEach((k, i) => { for (let j = 0; j < 3; j++) k[j] += (want[i][j] - k[j]) * ease; gl.uniform3fv(uc[i], k); });
      gl.uniform2f(ur, w, h); gl.uniform1f(ut, still.matches ? 20 : ms / 1000 + 20); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    requestAnimationFrame(frame);
  }
  const mood = (k, flash) => { clearTimeout(back); want = PAL[k]; if (flash) back = setTimeout(() => want = PAL[base], flash); else base = k; };

  /* sounds */
  let ac = null; const on = { v: true };
  const tone = (f, at, len, type, vol, to) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); };
  const FX = { card: () => tone(520, 0, .06, 'triangle', .12, 260), chip: () => { tone(1500, 0, .04, 'square', .03); tone(2100, .04, .05, 'square', .03); }, fold: () => tone(240, 0, .1, 'triangle', .08, 120), click: () => tone(700, 0, .04, 'square', .03), turn: () => tone(660, 0, .09, 'triangle', .09),
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .08, .16, 'square', .05)), good: () => [784, 1047].forEach((f, i) => tone(f, i * .08, .14, 'triangle', .12)), bad: () => tone(200, 0, .3, 'sawtooth', .07, 90), allin: () => tone(120, 0, .45, 'sawtooth', .08, 520),
    coin: () => [988, 1319].forEach((f, i) => tone(f, i * .07, .22, 'square', .05)), heat: n => tone(440, 0, .12, 'square', .05, 900), trophy: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * .1, .3, 'triangle', .11)), clear: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, i * .09, .24, 'square', .06)), lose: () => [330, 294, 262, 196].forEach((f, i) => tone(f, i * .18, .3, 'triangle', .1)) };
  const play = n => { if (!on.v) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') { ac.resume().catch(() => {}); if (ac.state === 'suspended' && !navigator.userActivation?.hasBeenActive) return; } FX[n](); } catch (e) { /* no audio here */ } };
  /* a slow, quiet loop: bass, a soft arpeggio and a brushed tick, made up as it goes */
  const CH = [[45, 57, 60, 64, 67], [41, 53, 57, 60, 64], [48, 55, 60, 64, 71], [43, 55, 59, 62, 65]], hz = n => 440 * 2 ** ((n - 69) / 12); let beat = 0, when = 0, timer = 0, bus = null, playing = false;
  const note = (f, t, len, type, vol) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(bus); o.start(t); o.stop(t + len + .05); };
  const pump = () => { if (!ac || ac.state !== 'running') return; if (when < ac.currentTime) when = ac.currentTime + .1; const step = .42;
    while (when < ac.currentTime + 1) { const b = beat % 16, c = CH[(beat / 16 | 0) % 4]; if (b % 8 === 0) note(hz(c[0]), when, 2.4, 'triangle', .16); if (b === 6 || b === 13) note(hz(c[0] + 12), when, .5, 'triangle', .07); if (b % 2 === 0 ? Math.random() < .75 : Math.random() < .22) note(hz(c[1 + (Math.random() * 4 | 0)] + (Math.random() < .25 ? 12 : 0)), when, .9, 'square', .018); if (b % 4 === 2) note(5200, when, .03, 'square', .006); beat++; when += step; } };
  const music = v => { playing = v; clearInterval(timer); if (bus) bus.gain.value = v ? 1 : 0; if (!v) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (!bus) { bus = ac.createGain(); const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500; bus.connect(f).connect(ac.destination); } bus.gain.value = 1; if (ac.state === 'suspended') ac.resume().catch(() => {}); timer = setInterval(pump, 300); } catch (e) { /* no audio here */ } };
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) { clearInterval(timer); if (bus) bus.gain.value = 0; } else if (playing) music(true); });

  /* things that fly about */
  const spot = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const bit = (cls, x, y) => { const d = document.createElement('div'); d.className = 'fx ' + cls; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.append(d); return d; };
  const go = (d, frames, o) => { const a = d.animate(frames, o); a.onfinish = a.oncancel = () => d.remove(); };
  const chips = (from, to, n) => { if (still.matches || document.hidden || !from || !to || !from.offsetWidth || !to.offsetWidth) return; const [a, b] = spot(from), [c, e] = spot(to); for (let i = 0; i < n; i++) go(bit('chip c' + i % 4, a, b), [{ transform: `translate(${Math.random() * 24 - 12}px,${Math.random() * 24 - 12}px)` }, { transform: `translate(${(c - a) / 2 + Math.random() * 60 - 30}px,${(e - b) / 2 - 40}px)`, offset: .5 }, { transform: `translate(${c - a}px,${e - b}px) scale(.6)`, opacity: .4 }], { duration: 380 + i * 45, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' }); };
  const confetti = (n = 60) => { if (still.matches || document.hidden) return; for (let i = 0; i < n; i++) { const d = bit('conf c' + i % 4, innerWidth / 2, innerHeight * .45), t = Math.random() * 6.3, v = 120 + Math.random() * Math.min(420, innerWidth / 2); go(d, [{ transform: 'none' }, { transform: `translate(${Math.cos(t) * v}px,${Math.sin(t) * v * .7 - 80}px) rotate(300deg)`, offset: .45 }, { transform: `translate(${Math.cos(t) * v * 1.2}px,${innerHeight * .7}px) rotate(900deg)`, opacity: .3 }], { duration: 1300 + Math.random() * 900, easing: 'cubic-bezier(.2,.6,.6,1)', fill: 'forwards' }); } };
  const pop = (el, html, cls = '') => { const [x, y] = spot(el), d = bit('pop ' + cls, x, y); d.innerHTML = html; go(d, still.matches ? [{ opacity: 1 }, { opacity: 1 }] : [{ transform: 'translate(-50%,-50%) scale(.3) rotate(-6deg)', opacity: 0 }, { transform: 'translate(-50%,-60%) scale(1.15) rotate(2deg)', opacity: 1, offset: .15 }, { transform: 'translate(-50%,-70%)', opacity: 1, offset: .75 }, { transform: 'translate(-50%,-150%)', opacity: 0 }], { duration: 1500, fill: 'forwards' }); };
  return { pips, faces, icons, mood, felt, play, music, chips, confetti, pop, sound: on };
})();
