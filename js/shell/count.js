/**
 * citymeter-shell · counting the use of the pages without knowing who (0.12.0, at the owner's request).
 *
 * When a page is left, one short line of numbers goes to the site itself (js/shell/tally.js holds its whole vocabulary): which
 * page, its language, a phone or a wide screen, whether it was opened from another page of the site, by a link or by itself,
 * whether this browser came for the first time, again or often, how long the page was on screen, and how many times things were
 * opened, found, shared, kept and followed. Never what: no name of a place, no words typed, no address of the page, no
 * referring site, no number or code for the reader or the device, no cookie. Nothing in a line ties it to another.
 *
 * A line under the answer says so on every page and opens the list of what is counted, with a switch that turns it off for
 * this browser. Beside it stands the way to the terms of use of the data (0.14.0). A browser that asks not to be tracked (Global Privacy Control, Do Not Track), a page run by a program and a
 * copy of the page on another site are never counted. Without the counter on the site's side the line goes nowhere.
 *
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */
import {LANG} from './i18n.js';
import {currentDemo} from './datasets.js';
import {subjectOf} from './links.js';
import {onAddress} from './url.js';
import {VISITS_KEY} from './keep.js';
import {COUNT_PATH, tally, takeCounts, lineOf} from './tally.js';

export const OFF_KEY = 'citymeter:count';
/** The page that says how the data may be used, at the root of the site (0.14.0). */
export const TERMS_PATH = Object.freeze({th: '/terms/', en: '/en/terms/'});
const L = (th, en) => (LANG === 'en' ? en : th);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/** Why this page is not counted: 'elsewhere' (another site, a file, a program), 'asked' (the browser asks not to be tracked), 'off' (the reader turned it off); '' when it is. */
export function silence({host = '', nav = {}, storage = null} = {}) {
  if (!/(^|\.)citymeter\.pages\.dev$/.test(host) || nav.webdriver || typeof nav.sendBeacon !== 'function') return 'elsewhere';
  if (nav.globalPrivacyControl === true || nav.doNotTrack === '1') return 'asked';
  try { if (storage?.getItem(OFF_KEY) === 'off') return 'off'; } catch { /* a browser that keeps nothing is counted like a first visit */ }
  return '';
}
/** How the page was reached, in one of three words; the address it came from is looked at here and goes nowhere. */
export function reachedBy({referrer = '', host = '', open = false} = {}) {
  let from = ''; try { from = referrer ? new URL(referrer).host : ''; } catch { from = ''; }
  return from === host && host ? 'inside' : open ? 'link' : 'outside';
}
/** The days this browser came (js/shell/keep.js counts them for itself), as a word. */
export const cameWord = days => (days >= 8 ? 'often' : days >= 2 ? 'again' : 'first');

/** What is counted and what never is, in words: the same list the code keeps. */
export function countWords() {
  return {
    line: L('นับการใช้งานแบบไม่ระบุตัวตน', 'Use is counted without knowing who'), open: L('ดูว่านับอะไร', 'See what is counted'), terms: L('ใช้ข้อมูลหน้านี้ได้แค่ไหน', 'How this data may be used'),
    title: L('เรานับอะไรบ้าง', 'What we count'),
    why: L('เราอยากรู้ว่าหน้าไหนช่วยคุณได้จริง จึงนับเป็นตัวเลขรวมของทุกคน', 'To learn which pages help, we keep totals for everyone together.'),
    yes: [L('หน้าที่เปิด ภาษา จอเล็กหรือจอกว้าง และเวลาที่เปิดหน้าไว้', 'The page, its language, a small or a wide screen, and how long it was open'),
      L('เปิดจากหน้าอื่นของ CityMETER จากลิงก์ หรือเปิดเอง และเป็นครั้งแรกหรือกลับมาอีก', 'Whether it was opened from another CityMETER page, by a link or by itself, and for the first time or again'),
      L('จำนวนครั้งที่เปิด ค้นเจอ แชร์ เก็บ เทียบ และกดไปต่อ', 'How many times things were opened, found, shared, kept, compared and followed')],
    no: L('ไม่บันทึกชื่อสถานที่ คำที่พิมพ์ หมายเลข IP หรือรหัสของเครื่อง และไม่ใช้คุกกี้ ตัวเลขแต่ละครั้งอยู่ในระบบไม่เกินสามเดือน หลังจากนั้นเหลือแค่ยอดรวม', 'We do not record the places, the words typed, IP addresses or any code for your device, and we set no cookie. Each count is kept for up to three months; after that only totals remain.'),
    on: L('เบราว์เซอร์นี้ถูกนับอยู่', 'This browser is counted'), off: L('ไม่นับเบราว์เซอร์นี้แล้ว', 'This browser is not counted'),
    asked: L('เบราว์เซอร์นี้ขอไม่ให้ติดตาม เราจึงไม่นับ', 'This browser asks not to be tracked, so we do not count it'),
    stop: L('ไม่ต้องนับเบราว์เซอร์นี้', 'Do not count this browser'), again: L('นับเบราว์เซอร์นี้ได้', 'Count this browser again'), close: L('ปิด', 'Close'),
  };
}

/** Count this page and put the line under the answer. → {send, silence} or null on a copy of the page elsewhere. */
export function installCount({doc = document, win = window, clock = () => Date.now()} = {}) {
  const demo = currentDemo(win.location.pathname), nav = win.navigator || {};
  let storage = null; try { storage = win.localStorage; } catch { storage = null; }
  const why = () => silence({host: win.location.hostname, nav, storage});
  if (!demo || why() === 'elsewhere') return null;
  const opened = () => { const s = subjectOf(demo.path, win.location.search); return s?.kind ? `${s.kind}:${s.item || ''}:${s.id}` : ''; };
  let days = 1; try { days = JSON.parse(storage?.getItem(VISITS_KEY) || '{}').days || 1; } catch { days = 1; }
  let last = opened();
  const words = {page: demo.path, lang: LANG === 'en' ? 'en' : 'th', screen: win.matchMedia?.('(max-width: 760px)').matches ? 'phone' : 'wide', from: reachedBy({referrer: doc.referrer, host: win.location.host, open: Boolean(last)}), came: cameWord(days)};
  if (last) tally('open');
  onAddress(() => { const now = opened(); if (now && now !== last) tally('open'); last = now; });

  /* the time on screen, and one line each time the page is left */
  let since = doc.visibilityState === 'hidden' ? 0 : clock(), stay = 0, told = false;
  function send() {
    if (since) { stay += (clock() - since) / 1000; since = 0; }
    const counts = takeCounts();
    if (why()) { stay = 0; return false; }
    if (told && !Object.keys(counts).length && stay < 30) return false;          // nothing new since the last line
    const done = nav.sendBeacon(COUNT_PATH, lineOf({...words, view: !told, stay, counts}));
    told = true; stay = 0;
    return done;
  }
  doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'hidden') send(); else since = clock(); });
  win.addEventListener('pagehide', () => { if (since) send(); });
  win.addEventListener('pageshow', event => { if (event.persisted) since = clock(); });

  /* the line and the list */
  const panel = doc.getElementById('panel'), w = countWords();
  if (panel && !doc.getElementById('count-line')) {
    const line = doc.createElement('p'); let dialog = null;
    line.id = 'count-line'; line.className = 'count-line';
    line.innerHTML = `${esc(w.line)} <button type="button" class="link-button" aria-haspopup="dialog">${esc(w.open)}</button> <a class="link-button" href="${TERMS_PATH[LANG === 'en' ? 'en' : 'th']}">${esc(w.terms)}</a>`;
    (doc.getElementById('next-step') || doc.getElementById('panel-view') || panel.lastElementChild)?.after(line);
    const button = line.querySelector('button');
    const state = () => {
      const s = why(), b = dialog.querySelector('[data-count="turn"]');
      dialog.querySelector('.count-state').textContent = s === 'asked' ? w.asked : s === 'off' ? w.off : w.on;
      b.hidden = s === 'asked' || !storage; b.textContent = s === 'off' ? w.again : w.stop;
    };
    button.addEventListener('click', () => {
      if (!dialog) {
        dialog = doc.createElement('dialog');
        dialog.className = 'share-dialog count-dialog'; dialog.setAttribute('aria-labelledby', 'count-title');
        dialog.innerHTML = `<div class="share-head"><h2 id="count-title">${esc(w.title)}</h2><button type="button" class="btn quiet" data-count="close">${esc(w.close)}</button></div>
<p>${esc(w.why)}</p><ul>${w.yes.map(t => `<li>${esc(t)}</li>`).join('')}</ul><p>${esc(w.no)}</p>
<p class="count-state" role="status" aria-live="polite"></p><div class="share-actions"><button type="button" class="btn" data-count="turn"></button></div>`;
        doc.body.append(dialog);
        dialog.addEventListener('click', event => {
          if (event.target === dialog) { dialog.close(); return; }
          const what = event.target.closest('[data-count]')?.dataset.count;
          if (what === 'close') dialog.close();
          if (what === 'turn') { try { if (why() === 'off') storage.removeItem(OFF_KEY); else storage.setItem(OFF_KEY, 'off'); } catch { /* not kept */ } state(); }
        });
        dialog.addEventListener('close', () => button.focus({preventScroll: true}));
      }
      state();
      if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    });
  }
  return {send, silence: why};
}
