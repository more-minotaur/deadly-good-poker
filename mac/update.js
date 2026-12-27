// The "new version" bar. Only the Mac app loads this.
(() => {
  const css = document.createElement('style');
  css.textContent = `#upd{position:fixed;z-index:60;left:0;right:0;margin:0 auto;bottom:18px;width:min(720px,calc(100vw - 28px));display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap;background:var(--slab);border:3px solid var(--gold);border-radius:14px;padding:12px 18px;box-shadow:0 8px 0 rgba(0,0,0,.4);animation:pop .3s}
#upd[hidden]{display:none}#upd>div:first-child{flex:1 1 260px}#upd b{color:var(--gold);font-size:25px;font-weight:400;display:block;line-height:1.15}#upd p{margin:2px 0 0;white-space:pre-line;max-height:5.2em;overflow:auto}
body:has(#table:not([hidden])) #upd:not(.asked){display:none}`;
  document.head.append(css);
  const el = document.createElement('div'); el.id = 'upd'; el.hidden = true; el.setAttribute('role', 'status'); document.body.append(el);
  const add = (to, tag, text, cls) => { const x = document.createElement(tag); x.textContent = text; if (cls) x.className = cls; to.append(x); return x; };
  window.__update = i => new Promise(answer => {
    const [title, text] = { new: ['Version ' + i.version + ' is ready', i.notes || 'You have version ' + i.now + '.'], busy: ['Updating…', 'The app will close and open again by itself. Your progress is safe.'], current: ['You\'re up to date', 'This is version ' + i.now + '.'], error: ['No update this time', i.text] }[i.state];
    el.textContent = ''; el.className = i.asked ? 'asked' : ''; el.hidden = false;
    const words = add(el, 'div', ''), row = add(el, 'div', '', 'row'); add(words, 'b', title); add(words, 'p', text);
    if (i.state === 'new' || i.retry) { const go = add(row, 'button', i.retry ? 'Try again' : 'Update now', 'btn green'); go.dataset.u = 'install'; go.onclick = () => answer('install'); }
    if (i.state !== 'busy') add(row, 'button', i.state === 'new' ? 'Later' : 'OK', 'btn grey').onclick = () => { el.hidden = true; answer('later'); };
  });
})();
