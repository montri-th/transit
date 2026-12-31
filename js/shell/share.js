/**
 * citymeter-shell · send what is on screen (0.11.0).
 *
 * One button beside the area path, on every page. On a phone it opens the phone's own share sheet; elsewhere a small
 * dialog with the picture, the name and the line the other person will see, the link with a copy button, and LINE and
 * Facebook. The link is the short, lasting one of the view (js/shell/links.js); a view shaped by filters sends its full
 * address, so what was seen is what opens. Nothing of the link is sent by this page: the reader's own app sends it.
 *
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
import {LANG} from './i18n.js';
import {permalink, picturePath, SITE} from './links.js';
import {currentDemo} from './datasets.js';
import {onAddress} from './url.js';
import {tally} from './tally.js';

const L = (th, en) => (LANG === 'en' ? en : th);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.6 10.7l6.8-3.9M8.6 13.3l6.8 3.9"/><circle cx="6.2" cy="12" r="2.6"/><circle cx="17.8" cy="5.4" r="2.6"/><circle cx="17.8" cy="18.6" r="2.6"/></svg>';

/** Where the picture beside the link is read: the site the page stands on when it draws pictures (also its trial address), else the site the link names. */
export const pictureSite = ({host = '', origin = ''} = {}) => (/(^|\.)citymeter\.pages\.dev$/.test(host) ? origin : SITE);

/** What is being sent: {url, title, text, picture}. Pure but for what it is given. */
export function parcelOf({pathname, search, title = '', about = '', demo = null, lang = LANG, site = SITE}) {
  const path = (demo || currentDemo(pathname))?.path || String(pathname || '').split('/').filter(Boolean)[0] || '';
  const name = String(title).replace(/\s*·\s*CityMETER\s*$/, '').trim();
  return {demo: path, url: permalink(path, search, {name, lang}), title: name || 'CityMETER', text: String(about).trim(), picture: site + picturePath(path, search, lang)};
}

/** The one line that says what this page answers: its own question under the title. */
const aboutOf = doc => doc.querySelector('.dataset-heading .intro')?.textContent.trim() || doc.querySelector('meta[name="description"]')?.content || '';

async function copy(text, doc, view) {
  try { await view.navigator.clipboard.writeText(text); return true; } catch { /* an older browser, or no permission */ }
  const box = doc.createElement('textarea');
  box.value = text; box.setAttribute('readonly', ''); box.className = 'share-copy';
  (doc.querySelector('dialog[open]') || doc.body).append(box);
  box.select();
  let done = false;
  try { done = doc.execCommand('copy'); } catch { done = false; }
  box.remove();
  return done;
}

/** Put the button beside `#crumbs`. → {open, parcel} or null when the page has no area path. */
export function installShare({doc = document, win = window} = {}) {
  const crumbs = doc.getElementById('crumbs');
  if (!crumbs || doc.querySelector('.share-button')) return null;
  const row = doc.createElement('div'), button = doc.createElement('button');
  row.className = 'crumbs-row';
  crumbs.before(row);
  row.append(crumbs, button);
  button.type = 'button'; button.className = 'share-button'; button.setAttribute('aria-haspopup', 'dialog');
  button.innerHTML = `${ICON}<span>${esc(L('แชร์', 'Share'))}</span>`;
  button.setAttribute('aria-label', L('แชร์สิ่งที่เปิดอยู่', 'Share what is open'));
  const parcel = () => parcelOf({pathname: win.location.pathname, search: win.location.search, title: doc.title, about: aboutOf(doc), site: pictureSite(win.location)});
  let dialog = null;

  function build() {
    dialog = doc.createElement('dialog');
    dialog.className = 'share-dialog';
    dialog.setAttribute('aria-labelledby', 'share-title');
    dialog.innerHTML = `<div class="share-head"><h2 id="share-title">${esc(L('แชร์', 'Share'))}</h2><button type="button" class="btn quiet" data-share="close">${esc(L('ปิด', 'Close'))}</button></div>
<div class="share-card"><img class="share-picture" width="1200" height="630" alt="" hidden><div><strong class="share-name"></strong><p class="share-about"></p></div></div>
<label class="share-link"><span>${esc(L('ลิงก์', 'Link'))}</span><input type="text" readonly></label>
<div class="share-actions"><button type="button" class="btn primary" data-share="copy">${esc(L('คัดลอกลิงก์', 'Copy link'))}</button><a class="btn" data-share="line" target="_blank" rel="noopener">LINE</a><a class="btn" data-share="facebook" target="_blank" rel="noopener">Facebook</a></div>
<p class="share-said" role="status" aria-live="polite"></p>`;
    doc.body.append(dialog);
    const picture = dialog.querySelector('.share-picture');
    picture.addEventListener('load', () => { picture.hidden = false; });
    picture.addEventListener('error', () => { picture.hidden = true; });
    dialog.addEventListener('click', async event => {
      if (event.target === dialog) { dialog.close(); return; }
      const what = event.target.closest('[data-share]')?.dataset.share;
      if (what === 'close') dialog.close();
      if (what === 'line' || what === 'facebook') tally('send');
      if (what === 'copy') {
        const done = await copy(dialog.querySelector('input').value, doc, win);
        if (done) tally('send');
        dialog.querySelector('.share-said').textContent = done ? L('คัดลอกแล้ว', 'Copied') : L('คัดลอกไม่ได้ กดค้างที่ลิงก์เพื่อคัดลอกเอง', 'Could not copy: select the link and copy it');
      }
    });
    dialog.addEventListener('close', () => button.focus({preventScroll: true}));
  }

  function fill() {
    const p = parcel(), picture = dialog.querySelector('.share-picture');
    dialog.querySelector('.share-name').textContent = p.title;
    dialog.querySelector('.share-about').textContent = p.text;
    dialog.querySelector('input').value = p.url;
    dialog.querySelector('.share-said').textContent = '';
    dialog.querySelector('[data-share="line"]').href = `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(p.url)}`;
    dialog.querySelector('[data-share="facebook"]').href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(p.url)}`;
    if (picture.src !== p.picture) { picture.hidden = true; picture.src = p.picture; }
  }

  async function open() {
    tally('share');
    const p = parcel(), touch = win.matchMedia?.('(pointer: coarse)').matches;
    if (touch && typeof win.navigator.share === 'function') {
      try { await win.navigator.share({title: p.title, text: p.title, url: p.url}); tally('send'); return; }
      catch (e) { if (e?.name === 'AbortError') return; }      // the reader closed the sheet
    }
    if (!dialog) build();
    fill();
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
  }
  button.addEventListener('click', open);
  onAddress(() => { if (dialog?.open) fill(); });
  return {open, parcel, button};
}
