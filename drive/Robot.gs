/**
 * Buzzstride reminder robot on Google's own timer (runs every 10 minutes).
 * The same work as remind.mjs on GitHub: repeating tasks, monthly package work, morning summary,
 * deadline reminders, closing-time check-out reminder, pushing notifications, trends board.
 * It signs in to Firebase as this Google account (owner of the Buzzstride Firebase project).
 */
const BZ_PROJECT = 'buzzstride-team';
const BZ_FS = 'https://firestore.googleapis.com/v1/projects/' + BZ_PROJECT + '/databases/(default)/documents';
function bzTok_() { return ScriptApp.getOAuthToken(); }
function bzEnc_(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(bzEnc_) } };
  if (typeof v === 'object') { const f = {}; for (const k in v) if (v[k] !== undefined) f[k] = bzEnc_(v[k]); return { mapValue: { fields: f } }; }
  return { stringValue: String(v) };
}
function bzDec_(x) {
  if (!x) return null;
  if ('nullValue' in x) return null; if ('booleanValue' in x) return x.booleanValue;
  if ('integerValue' in x) return Number(x.integerValue); if ('doubleValue' in x) return x.doubleValue;
  if ('stringValue' in x) return x.stringValue; if ('timestampValue' in x) return Date.parse(x.timestampValue);
  if ('arrayValue' in x) return (x.arrayValue.values || []).map(bzDec_);
  if ('mapValue' in x) { const o = {}, f = x.mapValue.fields || {}; for (const k in f) o[k] = bzDec_(f[k]); return o; }
  if ('referenceValue' in x) return x.referenceValue;
  return null;
}
function bzFields_(o) { const f = {}; for (const k in o) if (o[k] !== undefined) f[k] = bzEnc_(o[k]); return f; }
function bzPath_(k) { return /^[A-Za-z_][A-Za-z_0-9]*$/.test(k) ? k : '`' + k.replace(/`/g, '\\`') + '`'; }
function bzReq_(method, url, body) {
  const r = UrlFetchApp.fetch(url, { method: method, contentType: 'application/json', headers: { Authorization: 'Bearer ' + bzTok_(), 'x-goog-user-project': BZ_PROJECT }, payload: body ? JSON.stringify(body) : undefined, muteHttpExceptions: true });
  const c = r.getResponseCode();
  if (c === 404 && method === 'get') return null;
  if (c >= 300) throw new Error(method + ' ' + url.split('/documents')[1] + ' → ' + c + ' ' + r.getContentText().slice(0, 300));
  return JSON.parse(r.getContentText() || '{}');
}
function bzSnap_(j, ref) {
  return { id: ref.id, ref: ref, exists: !!j, data: function () { if (!j) return undefined; const o = {}, f = j.fields || {}; for (const k in f) o[k] = bzDec_(f[k]); return o; } };
}
function bzDoc_(path) {
  const ref = { path: path, id: path.split('/').pop() };
  ref.get = function () { return bzSnap_(bzReq_('get', BZ_FS + '/' + path), ref); };
  ref.set = function (data, opt) {
    let u = BZ_FS + '/' + path;
    if (opt && opt.merge) u += '?' + Object.keys(data).filter(k => data[k] !== undefined).map(k => 'updateMask.fieldPaths=' + encodeURIComponent(bzPath_(k))).join('&');
    bzReq_('patch', u, { fields: bzFields_(data) });
  };
  ref.update = function (data) {
    const u = BZ_FS + '/' + path + '?currentDocument.exists=true&' + Object.keys(data).map(k => 'updateMask.fieldPaths=' + encodeURIComponent(bzPath_(k))).join('&');
    bzReq_('patch', u, { fields: bzFields_(data) });
  };
  ref.delete = function () { bzReq_('delete', BZ_FS + '/' + path); };
  return ref;
}
const BZ_OPS = { '==': 'EQUAL', '!=': 'NOT_EQUAL', '<': 'LESS_THAN', '<=': 'LESS_THAN_OR_EQUAL', '>': 'GREATER_THAN', '>=': 'GREATER_THAN_OR_EQUAL', 'in': 'IN', 'array-contains': 'ARRAY_CONTAINS' };
function bzQuery_(colPath, filters, lim) {
  const q = { path: colPath, filters: filters, lim: lim };
  q.where = function (f, op, v) { return bzQuery_(colPath, filters.concat([{ f: f, op: op, v: v }]), lim); };
  q.limit = function (n) { return bzQuery_(colPath, filters, n); };
  q.get = function () {
    const parts = colPath.split('/'), cid = parts.pop(), parent = parts.length ? BZ_FS + '/' + parts.join('/') : BZ_FS;
    const sq = { from: [{ collectionId: cid }] };
    const ff = filters.map(x => ({ fieldFilter: { field: { fieldPath: bzPath_(x.f) }, op: BZ_OPS[x.op], value: bzEnc_(x.v) } }));
    if (ff.length === 1) sq.where = ff[0]; else if (ff.length) sq.where = { compositeFilter: { op: 'AND', filters: ff } };
    if (lim) sq.limit = lim;
    const res = bzReq_('post', parent + ':runQuery', { structuredQuery: sq }) || [];
    const docs = res.filter(r => r.document).map(r => { const p = r.document.name.split('/documents/')[1]; return bzSnap_(r.document, bzDoc_(p)); });
    return { docs: docs, size: docs.length, empty: !docs.length, forEach: function (fn) { docs.forEach(fn); } };
  };
  q.add = function (data) { const j = bzReq_('post', BZ_FS + '/' + colPath, { fields: bzFields_(data) }); return bzDoc_(j.name.split('/documents/')[1]); };
  q.doc = function (id) { return bzDoc_(colPath + '/' + id); };
  return q;
}
const DB_ = { collection: function (p) { return bzQuery_(p, [], 0); }, doc: function (p) { return bzDoc_(p); } };
/** Receipt key for one notification to one person: the phone sends it back so we know it arrived. */
function bzAckKey_(u, id) {
  const P = PropertiesService.getScriptProperties(); let sec = P.getProperty('acksecret');
  if (!sec) { sec = Utilities.getUuid() + Utilities.getUuid(); P.setProperty('acksecret', sec); }
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sec + '|' + u + '|' + id).slice(0, 8).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}
const FCM_ = {
  sendEachForMulticast: function (m) {
    let ok = 0; const responses = [];
    const data = Object.assign({}, m.data);
    if (!data.kind) { const tg = String(data.tag || ''); data.kind = /^meet/.test(tg) ? 'meet' : /^checkout/.test(tg) ? 'checkout' : /^(dsp|wfh-|logrem)/.test(tg) ? 'remind' : /^wfh/.test(tg) ? 'wfh' : /^client-dl/.test(tg) ? 'due' : /^(sdays|events)/.test(tg) ? 'event' : /^digest/.test(tg) ? 'daysum' : 'info'; } // which voice the phone plays
    if (m.u) { data.u = m.u; data.id = String(m.id || data.tag || ('p' + Date.now())); data.k = bzAckKey_(m.u, data.id); }
    // Only phones known to run app 1.7+ (bell + voice) get a silent data message that the app turns into its own alert.
    // Every other phone (older apps with the hooter, or not yet checked) gets a normal notification shown by Android itself,
    // on the app's soft "alerts" channel (phone's normal sound; older apps fall back to the hooter channel for unknown channel ids). No hooter.
    let newTok = '';
    if (m.u) { try { const td = bzDoc_('tokens/' + m.u).get(); const x = td.exists ? td.data() : {}; const vn = Number(String(x.appVer || '').split('.')[1] || 0); if (x.appTok && vn >= 7) newTok = x.appTok; } catch (e) {} }
    for (const token of m.tokens) {
      const msg = { token: token, data: data, webpush: m.webpush || { headers: { Urgency: 'high', TTL: '7200' } }, android: { priority: 'HIGH', ttl: '7200s' } };
      if (token !== newTok) msg.android.notification = { title: String(data.title || 'Buzzstride'), body: String(data.body || ''), channel_id: 'alerts', sound: 'default', tag: String(data.tag || 'bz'), icon: 'ic_stat' };
      const r = UrlFetchApp.fetch('https://fcm.googleapis.com/v1/projects/' + BZ_PROJECT + '/messages:send', { method: 'post', contentType: 'application/json', headers: { Authorization: 'Bearer ' + bzTok_(), 'x-goog-user-project': BZ_PROJECT }, payload: JSON.stringify({ message: msg }), muteHttpExceptions: true });
      const c = r.getResponseCode();
      if (c < 300) { ok++; responses.push({ success: true }); continue; }
      const t = r.getContentText(); const code = /UNREGISTERED|NOT_FOUND|registration-token-not-registered/.test(t) ? 'messaging/registration-token-not-registered' : /INVALID_ARGUMENT/.test(t) ? 'messaging/invalid-argument' : 'messaging/error-' + c;
      responses.push({ success: false, error: { code: code } });
    }
    if (m.u) { try { bzDoc_('tokens/' + m.u).set({ lastSent: Date.now(), lastSentN: ok, lastSentId: data.id }, { merge: true }); } catch (e) {} }
    return { successCount: ok, responses: responses };
  }
};
function fetch(u, o) { const r = UrlFetchApp.fetch(u, { muteHttpExceptions: true, followRedirects: true }); const c = r.getResponseCode(); return { ok: c < 300, status: c, text: function () { return r.getContentText(); }, json: function () { return JSON.parse(r.getContentText()); } }; }
const AbortSignal = { timeout: function () { return undefined; } };


/** Sends one in-app notification to the person's phones at once. Used by the app (Code.gs op "push") and the robot. */
const BZ_TITLES = { meet: 'Voice meeting', test: 'Test notification', wfh: 'Work from home', assign: 'New work for you', comment: 'New comment', done: 'Work finished', due: 'Deadline soon', remind: 'Reminder', late: 'Work is late', bill: 'Billing', event: 'New event', leave: 'Leave', daysum: "Today's team work" };
function bzPushTo_(u, n, id) {
  const t = bzDoc_('tokens/' + u).get(); const list = (t.exists && t.data().list) || []; if (!list.length) return 0;
  let title = BZ_TITLES[n.kind] || 'Buzzstride', body = String(n.text || '');
  if (n.kind === 'chat') { const m = body.match(/^(Team chat · )?([^:]{1,60}): ([\s\S]*)$/); if (m) { title = m[2] + (m[1] ? ' · Team chat' : ' sent you a message'); body = m[3]; } else title = 'New message'; }
  const r = FCM_.sendEachForMulticast({ u: u, id: id, tokens: list, data: { kind: String(n.kind || 'info'), title: title, body: body.slice(0, 300), tag: 'n-' + (id || Date.now()), url: 'https://babacosmeticspk-ship-it.github.io/buzzstride-team/' }, webpush: { headers: { Urgency: 'high', TTL: '7200' } } });
  const bad = []; r.responses.forEach((x, i) => { if (!x.success && /not-registered|invalid-argument/.test(x.error.code)) bad.push(list[i]); });
  if (bad.length) bzDoc_('tokens/' + u).set({ list: list.filter(x => bad.indexOf(x) < 0) }, { merge: true });
  return r.successCount;
}

/** The timer calls this every 10 minutes. */
function robot() { const L = LockService.getScriptLock(); if (!L.tryLock(5000)) return; try { bzRobot_(false); } finally { L.releaseLock(); } }
/** Run once by hand to test, even outside office hours. */
function robotTest() { bzRobot_(true); }
/** Run once by hand to start the 10-minute timer. */
function startRobotTimer() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'robot').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('robot').timeBased().everyMinutes(10).create();
  Logger.log('Robot timer started: every 10 minutes.');
}

function bzRobot_(ROBOT_FORCE) {
const db = DB_, fcm = FCM_;
// Buzzstride reminder robot. Runs every 15 minutes in office hours (GitHub Actions).
// Office hours (Pakistan time): Mon–Thu and Sat 9:00–16:30, Fri 9:00–13:00, Sunday off. The admin can change them in the app (config/office.hrs).
const SITE = 'https://babacosmeticspk-ship-it.github.io/buzzstride-team/';
const OFFICE = { 0: null, 1: ['09:00', '16:30'], 2: ['09:00', '16:30'], 3: ['09:00', '16:30'], 4: ['09:00', '16:30'], 5: ['09:00', '13:00'], 6: ['09:00', '16:30'] };
const PK = 5 * 3600e3, pad = n => String(n).padStart(2, '0');
const hm = s => { const [a, b] = s.split(':').map(Number); return a * 60 + b; };
const now = Date.now(), pk = new Date(now + PK), dow = pk.getUTCDay(), mins = pk.getUTCHours() * 60 + pk.getUTCMinutes();
const today = `${pk.getUTCFullYear()}-${pad(pk.getUTCMonth() + 1)}-${pad(pk.getUTCDate())}`;
// Office hours and holidays come from the app (Attendance → Office hours / Holidays)
const ocfg = (db.doc('config/office').get()).data() || {};
for (const k in (ocfg.hrs || {})) OFFICE[+k] = Array.isArray(ocfg.hrs[k]) && ocfg.hrs[k][0] ? ocfg.hrs[k] : null;
const HOL = ocfg.hol || {};
const office = HOL[today] ? null : OFFICE[dow];
const force = ROBOT_FORCE;
if (!office && !force) { console.log(HOL[today] ? 'Holiday: ' + (HOL[today] || 'office closed') : 'Day off: office closed.'); return; }
if (!force && (mins < hm(office[0]) - 10 || mins > hm(office[1]) + 60)) { console.log('Outside office hours.'); return; }
const dueMs = t => { if (!t.due) return null; const [y, m, d] = t.due.split('-').map(Number); const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); const close = (OFFICE[wd] || ['09:00', '16:00'])[1]; const [h, mi] = (t.dueTime || close).split(':').map(Number); return Date.UTC(y, m - 1, d, h, mi) - PK; };
const t12 = ms => { const d = new Date(ms + PK); let h = d.getUTCHours(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return `${h}:${pad(d.getUTCMinutes())} ${ap}`; };

const members = {}; (db.collection('members').get()).forEach(d => members[d.id] = d.data());
const tokens = {}; (db.collection('tokens').get()).forEach(d => tokens[d.id] = d.data().list || []);
const clients = {}; (db.collection('clients').get()).forEach(d => clients[d.id] = d.data().name);
const admins = Object.keys(members).filter(u => members[u].admin);
const first = u => (members[u]?.name || u).split(' ')[0];
let sent = 0;
function push(u, title, body, tag) {
  const list = tokens[u] || []; if (!list.length) return;
  const r = fcm.sendEachForMulticast({ u: u, id: (tag || 'bz') + '-' + Date.now(), tokens: list, data: { title, body, tag: tag || 'bz', url: SITE }, webpush: { headers: { Urgency: 'high', TTL: '7200' } } });
  sent += r.successCount;
  const bad = []; r.responses.forEach((x, i) => { if (!x.success && /not-registered|invalid-argument|invalid-registration/.test(x.error?.code || '')) bad.push(list[i]); });
  if (bad.length) { tokens[u] = list.filter(t => !bad.includes(t)); db.doc('tokens/' + u).set({ list: tokens[u] }, { merge: true }); }
}
const note = (to, text, taskId, kind) => db.collection('notifs').add({ to, text, taskId: taskId || '', kind, at: Date.now(), read: false, pushed: true });

// 1. Repeating tasks: make today's copy
let made = 0;
if (office) for (const r of (db.collection('recurring').get()).docs) {
  const x = r.data(); if (x.freq === 'weekly' && Number(x.dow) !== dow) continue;
  const ref = db.doc(`tasks/r_${r.id}_${today}`); if ((ref.get()).exists) continue;
  ref.set({ client: x.client, cat: x.cat, title: x.title, who: x.who, target: Number(x.target) || 1, doneN: 0, status: 'todo', due: today, dueTime: ((x.time || '16:00') > office[1] ? office[1] : (x.time || '16:00')), month: today.slice(0, 7), created: Date.now(), rec: r.id, priority: x.priority || 'normal' });
  made++; note(x.who, `New for today: ${x.title}`, ref.id, 'assign');
}
// 1b. Monthly package work for each client: made by the robot on the first office day of the month,
// so the team has its work even if the admin has not opened the app yet. Never changes a task that exists.
const CATN = { cre: 'Social creatives', ugc: 'UGC videos', ai: 'AI videos', anim: 'Animations', plan: 'Planning & scheduling', acc: 'Payments & invoices' };
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
if (office) {
  const m = today.slice(0, 7), flag = db.doc('meta/pkg-' + m);
  if (!(flag.get()).exists) {
    const [y, mo] = m.split('-').map(Number), last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const work = ds => { const d = new Date(Date.UTC(+ds.slice(0, 4), +ds.slice(5, 7) - 1, +ds.slice(8, 10))); for (let i = 0; i < 14; i++) { const k = d.toISOString().slice(0, 10); if (OFFICE[d.getUTCDay()] && !HOL[k]) return k; d.setUTCDate(d.getUTCDate() - 1); } return ds; };
    let pk = 0;
    for (const c of (db.collection('clients').get()).docs) {
      const pkg = c.data().pkg || {};
      for (const k of Object.keys(CATN)) {
        const P = pkg[k], tg = Math.max(0, Math.round(Number(P?.n) || 0)); if (!tg) continue;
        const ref = db.doc(`tasks/${m}_${c.id}_${k}`); if ((ref.get()).exists) continue;
        const day = Number(P.day) || 0, due = work(`${m}-${pad(day ? Math.min(Math.max(1, day), last) : last)}`), dw = new Date(due + 'T00:00:00Z').getUTCDay();
        ref.set({ client: c.id, cat: k, title: `${CATN[k]}, ${MON[mo - 1]} ${y}`, who: P.who || '', target: tg, doneN: 0, status: 'todo', due, dueTime: (OFFICE[dw] || ['09:00', '16:00'])[1], month: m, created: Date.now(), pkg: true });
        pk++; if (P.who) note(P.who, `New monthly work: ${CATN[k]} × ${tg} for ${c.data().name || c.id}`, ref.id, 'assign');
      }
    }
    flag.set({ at: Date.now(), made: pk });
    console.log('Monthly package tasks made:', pk);
  }
}

const open = (db.collection('tasks').where('status', 'in', ['todo', 'doing']).get()).docs.map(d => ({ id: d.id, ref: d.ref, ...d.data() }));

// 2. Morning summary, once a day
const dg = db.doc('meta/digest-' + today);
if (office && !(dg.get()).exists) {
  dg.set({ at: Date.now() });
  for (const u of Object.keys(members)) {
    if (members[u].admin) continue;
    const mine = open.filter(t => t.who === u);
    const late = mine.filter(t => dueMs(t) < now).length, tdy = mine.filter(t => t.due === today).length;
    push(u, `Good morning ${first(u)}`, `Office ${office[0]} to ${office[1]}. Add every job you finish with the + button.`, 'digest');
  }
  // (no task summary for the admin any more: work is tracked against brand targets, and the day's work comes at closing)
}

// 2b. Client deadlines, once a day: each client's nearest open deadline and how much of the month is done
const cd = db.doc('meta/clientdl-' + today);
if (false && office && !(cd.get()).exists) { // off since Dec 2026: brands have monthly targets, not task deadlines
  cd.set({ at: Date.now() });
  const monthT = (db.collection('tasks').where('month', '==', today.slice(0, 7)).get()).docs.map(d => d.data()).filter(t => t.cat !== 'del');
  const pct = c => { const L = monthT.filter(t => t.client === c); let n = 0, g = 0; for (const t of L) { const tg = Math.max(1, Number(t.target) || 1); g += tg; n += t.status === 'done' ? tg : Math.min(tg, Number(t.doneN) || 0); } return g ? Math.round(n / g * 100) : 0; };
  const soon = now + 3 * 86400e3;
  const line = (c, list) => { const n = list.sort((a, b) => dueMs(a) - dueMs(b))[0], ms = dueMs(n); return `${clients[c] || c}: ${ms < now ? 'LATE' : 'due ' + n.due.slice(5)} · ${pct(c)}% done`; };
  const byClient = list => { const g = {}; for (const t of list) (g[t.client] = g[t.client] || []).push(t); return g; };
  const near = open.filter(t => t.cat !== 'del' && t.due && dueMs(t) <= soon);
  const all = byClient(near);
  if (Object.keys(all).length) for (const a of admins) push(a, 'Client deadlines', Object.entries(all).map(([c, l]) => line(c, l)).join('\n'), 'client-dl');
  for (const u of Object.keys(members)) {
    if (members[u].admin) continue;
    const mineC = byClient(near.filter(t => t.who === u));
    if (Object.keys(mineC).length) push(u, 'Client deadlines', Object.entries(mineC).map(([c, l]) => line(c, l) + ' · not complete yet').join('\n'), 'client-dl');
  }
}

// 2c. Dispatch list photo reminder: 30 minutes before closing, to whoever has today's parcel task and has not sent a photo
if (office && mins >= hm(office[1]) - 30 && mins < hm(office[1])) {
  const rf = db.doc('meta/dsprem-' + today);
  if (!(rf.get()).exists) {
    rf.set({ at: Date.now() });
    const ph = new Set((db.collection('dspPhotos').where('date', '==', today).get()).docs.map(d => d.data().client));
    for (const t of open.filter(t => t.cat === 'del' && t.due === today && !ph.has(t.client))) {
      push(t.who, 'Dispatch list photo', `Take a photo of today's ${clients[t.client] || t.client} dispatch list before ${t12(dueMs(t))}.`, 'dsp-' + t.id);
      note(t.who, `Add today's dispatch list photo: ${clients[t.client] || t.client}`, t.id, 'remind');
    }
  }
}

// 2c-2. Work log reminder, 20 minutes before closing: everyone who came in today and has logged no work yet
// (people whose job today is parcels are left out; their parcel task counts).
if (office && mins >= hm(office[1]) - 20 && mins < hm(office[1])) {
  const rl = db.doc('meta/logrem-' + today);
  if (!(rl.get()).exists) {
    rl.set({ at: Date.now() });
    const came = new Set((db.collection('attendance').where('date', '==', today).get()).docs.map(d => d.data().u));
    const logged = new Set((db.collection('worklog').where('date', '==', today).get()).docs.map(d => d.data().by));
    const parcel = new Set(open.filter(t => t.cat === 'del' && t.due === today).map(t => t.who));
    for (const u of Object.keys(members)) {
      if (members[u].admin || !came.has(u) || logged.has(u) || parcel.has(u)) continue;
      push(u, 'Log today\u2019s work', `${first(u)}, you have not logged any work today. Tap +, pick the brand and the work, and add the screenshots.`, 'logrem-' + today);
      note(u, 'Log today\u2019s work before you leave: tap + and add what you made.', '', 'remind');
    }
  }
}

// 2d. Special days: Pakistan national, Islamic, global and sale days. Remind everyone 7 days, 3 days and 1 day before,
// and list the whole month on the 1st, so posts are planned in time.
{
  const SD_FIXED = [[1,1,'New Year'],[2,5,'Kashmir Solidarity Day'],[2,14,"Valentine's Day"],[3,8,"International Women's Day"],[3,23,'Pakistan Day'],[4,7,'World Health Day'],[4,22,'Earth Day'],[5,1,'Labour Day'],[5,28,'Youm-e-Takbeer'],[6,5,'World Environment Day'],[8,14,'Independence Day'],[9,6,'Defence Day'],[9,11,'Quaid-e-Azam death anniversary'],[10,5,"World Teachers' Day"],[10,15,'Global Handwashing Day'],[11,9,'Iqbal Day'],[11,11,'11.11 Sale'],[12,12,'12.12 Sale'],[12,25,'Quaid-e-Azam Day & Christmas'],[12,31,"New Year's Eve"]];
  const SD_HIJRI = [[1,1,'Islamic New Year'],[1,10,'Ashura'],[3,12,'Eid Milad-un-Nabi'],[7,27,'Shab-e-Meraj'],[8,15,'Shab-e-Barat'],[9,1,'Ramadan starts'],[9,27,'Laylat-ul-Qadr'],[10,1,'Eid-ul-Fitr'],[12,10,'Eid-ul-Adha']];
  const hf = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', timeZone: 'UTC' });
  const hp = d => { const p = {}; for (const q of hf.formatToParts(d)) p[q.type] = +q.value; return p; };
  const custom = (db.collection('sdays').get()).docs.map(d => d.data());
  const nthSun = (y, mo, n) => { const d = new Date(Date.UTC(y, mo - 1, 1)); return 1 + ((7 - d.getUTCDay()) % 7) + 7 * (n - 1); };
  const whiteFri = y => { const d = new Date(Date.UTC(y, 10, 1)); return 1 + ((4 - d.getUTCDay() + 7) % 7) + 21 + 1; };
  const on = d => { const y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1, dd = d.getUTCDate(), ds = `${y}-${pad(mo)}-${pad(dd)}`, out = [];
    for (const [fm, fd, n] of SD_FIXED) if (fm === mo && fd === dd) out.push(n);
    if (mo === 5 && dd === nthSun(y, 5, 2)) out.push("Mother's Day");
    if (mo === 6 && dd === nthSun(y, 6, 3)) out.push("Father's Day");
    if (mo === 11 && dd === whiteFri(y)) out.push('White Friday');
    const h = hp(new Date(d.getTime() - 86400e3)), nx = hp(d);
    for (const [hm2, hd, n] of SD_HIJRI) if (h.month === hm2 && h.day === hd) out.push(n + ' (expected)');
    if (nx.month === 10 && nx.day === 1) out.push('Chand Raat (expected)');
    for (const c of custom) if (c.yearly ? c.date.slice(5) === ds.slice(5) : c.date === ds) out.push(c.name);
    return out; };
  const base = new Date(Date.UTC(pk.getUTCFullYear(), pk.getUTCMonth(), pk.getUTCDate()));
  const sr = db.doc('meta/sdays-' + today);
  if (office && !(sr.get()).exists) {
    sr.set({ at: Date.now() });
    const msgs = [];
    for (const k of [7, 3, 1]) { const d = new Date(base.getTime() + k * 86400e3); for (const n of on(d)) msgs.push(`${n} ${k === 1 ? 'is tomorrow' : `in ${k} days`} (${d.toUTCString().slice(0, 11)})`); }
    if (pk.getUTCDate() === 1 || (pk.getUTCDate() === 2 && dow === 1)) {
      const list = []; for (let i = 0; i < 31; i++) { const d = new Date(base.getTime() + i * 86400e3); if (d.getUTCMonth() !== base.getUTCMonth()) break; for (const n of on(d)) list.push(`${d.getUTCDate()} ${n}`); }
      if (list.length) msgs.unshift('This month: ' + list.join(', '));
    }
    if (msgs.length) for (const u of Object.keys(members)) push(u, 'Special days: plan the posts', msgs.join('\n'), 'sdays');
    // Upcoming events (exhibitions, launches): remind 14, 7, 3 and 1 days before, and on the first day
    const evs = (db.collection('events').get()).docs.map(d => d.data());
    const evMsgs = [];
    for (const e of evs) {
      const [y, mo, d] = (e.start || '').split('-').map(Number); if (!y) continue;
      const k = Math.round((Date.UTC(y, mo - 1, d) - base.getTime()) / 86400e3);
      if ([14, 7, 3, 1, 0].includes(k)) evMsgs.push(`${e.name}${e.place ? ' · ' + e.place : ''}: ${k === 0 ? 'starts today' : k === 1 ? 'starts tomorrow' : `in ${k} days`}${e.note ? '. Prepare: ' + e.note : ''}`);
    }
    if (evMsgs.length) for (const u of Object.keys(members)) push(u, 'Upcoming event', evMsgs.join('\n'), 'events');
  }
}

// 2d. Work from home: at midday, anyone working from home with nothing uploaded gets a reminder, and the admin is told.
//     At closing time the admin gets each work-from-home person's result (full day, half day or absent).
const WFH_MIN = 2, midW = office ? Math.min(13 * 60, hm(office[1]) - 60) : 0;
const wfhList = () => (db.collection('attendance').where('date', '==', today).get()).docs.map(d => d.data()).filter(r => r.wfh && members[r.u]);
const wfhN = u => { const w = db.doc('daywork/' + today + '_' + u).get(); return (w.exists && w.data().n) || 0; };
if (office && mins >= midW && mins < midW + 30) {
  const wf = db.doc('meta/wfhmid-' + today);
  if (!(wf.get()).exists) {
    wf.set({ at: Date.now() });
    for (const r of wfhList()) {
      if (wfhN(r.u) > 0) continue;
      const msg = 'You are working from home today and nothing is uploaded yet. Upload your finished work with pictures now.';
      push(r.u, 'Upload your work', msg, 'wfh-' + today); note(r.u, msg, '', 'remind');
      for (const a of admins) { note(a, `${members[r.u].name} is working from home and has uploaded nothing yet today.`, '', 'wfh'); push(a, 'Work from home', `${members[r.u].name} has uploaded nothing yet today.`, 'wfha-' + r.u + '-' + today); }
    }
  }
}
if (office && mins >= hm(office[1]) && mins <= hm(office[1]) + 60) {
  const ws = db.doc('meta/wfhsum-' + today);
  if (!(ws.get()).exists) {
    ws.set({ at: Date.now() });
    const L = wfhList().map(r => { const n = wfhN(r.u); return `${members[r.u].name}: ${n} upload${n === 1 ? '' : 's'} (${n >= WFH_MIN ? 'full day' : n === 1 ? 'half day' : 'absent'})`; });
    if (L.length) for (const a of admins) { note(a, 'Work from home today · ' + L.join(' · '), '', 'wfh'); push(a, 'Work from home today', L.join(' · '), 'wfhsum-' + today); }
  }
}

// 2e. Check-out reminder at closing time: everyone who checked in today and has not checked out yet.
// Time counts from check-in to check-out, and check-out must be done at the office.
if (office && mins >= hm(office[1]) - 5 && mins <= hm(office[1]) + 60) {
  const rf = db.doc('meta/coutrem-' + today);
  if (!(rf.get()).exists) {
    rf.set({ at: Date.now() });
    const att = (db.collection('attendance').where('date', '==', today).get()).docs.map(d => d.data());
    const close = t12(Date.UTC(pk.getUTCFullYear(), pk.getUTCMonth(), pk.getUTCDate(), ...office[1].split(':').map(Number)) - PK);
    for (const r of att) {
      if (!members[r.u] || r.out || r.wfh) continue;
      push(r.u, 'Time to check out', `It's ${close}, closing time. Please check out in the app before you leave the office.`, 'checkout-' + today);
      note(r.u, `It's ${close}, closing time. Check out before you leave the office.`, '', 'remind');
    }
  }
}

// 2f. End-of-day summary for Hamza (admins): what each person finished and uploaded today
if (office && mins >= hm(office[1]) - 5 && mins <= hm(office[1]) + 15) {
  const sr = db.doc('meta/daysum-' + today);
  if (!(sr.get()).exists) {
    sr.set({ at: Date.now() });
    const start = Date.UTC(pk.getUTCFullYear(), pk.getUTCMonth(), pk.getUTCDate()) - PK;
    const done = (db.collection('tasks').where('doneAt', '>=', start).get()).docs.map(d => d.data());
    const ups = (db.collection('uploads').where('date', '==', today).get()).docs.map(d => d.data());
    const dsp = (db.collection('dspPhotos').where('date', '==', today).get()).docs.map(d => d.data());
    const logs = (db.collection('worklog').where('date', '==', today).get()).docs.map(d => d.data());
    const lines = Object.keys(members).filter(u => !members[u].admin).map(u => {
      const L = logs.filter(l => l.by === u), n = L.reduce((s, l) => s + (Number(l.n) || 0), 0);
      const kinds = [...new Set(L.map(l => l.cat))].length;
      const d = done.filter(t => (t.by || t.who) === u).length, p = ups.filter(x => x.by === u).length + dsp.filter(x => x.by === u).length;
      return `${first(u)}: ${n} piece${n === 1 ? '' : 's'} added${kinds ? ` (${kinds} type${kinds > 1 ? 's' : ''})` : ''}, ${p} upload${p === 1 ? '' : 's'}`;
    });
    for (const a of admins) { push(a, "Today's team work", lines.join('\n'), 'daysum'); note(a, "Today's team work: " + lines.join(' · '), '', 'daysum'); }
  }
}

// 3. Task deadline reminders: off since Dec 2026 (no assigned tasks; they rang every day at 3 PM for the parcel tasks)
for (const t of []) {
  const ms = dueMs(t); if (!ms) continue; const left = ms - now, cn = clients[t.client] || t.client;
  if (left > 0 && left <= 60 * 60e3 && !t.r1) {
    push(t.who, 'Deadline in 1 hour', `${t.title} · ${cn} · due ${t12(ms)}`, 'due-' + t.id);
    note(t.who, `Due at ${t12(ms)}: ${t.title}`, t.id, 'remind'); t.ref.update({ r1: true });
  }
  if (left <= 0 && !t.rLate) {
    push(t.who, 'Deadline passed', `${t.title} · ${cn} was due ${t12(ms)}`, 'late-' + t.id);
    note(t.who, `Late: ${t.title} (${cn})`, t.id, 'late');
    for (const a of admins) if (a !== t.who) { note(a, `${members[t.who]?.name || t.who} is late on: ${t.title} (${cn})`, t.id, 'late'); push(a, 'Task is late', `${members[t.who]?.name || t.who}: ${t.title}`, 'late-' + t.id); }
    t.ref.update({ rLate: true });
  }
}

// 4. Push the in-app notifications made since the last run (new tasks, comments, finished work)
// Voice meetings left open (everyone closed the app without ending it): end them after 3 hours
try {
  for (const d of (db.collection('meets').where('status', '==', 'live').get()).docs) {
    const x = d.data(); if ((x.at || x.created || 0) < now - 3 * 3600e3) d.ref.update({ status: 'ended', ended: now, endedBy: 'robot' });
  }
} catch (e) { console.log('meeting cleanup: ' + e); }
// Voice meetings arranged for later: remind everyone about 10 minutes before
try {
  for (const d of (db.collection('meets').where('status', '==', 'scheduled').get()).docs) {
    const x = d.data(); if (x.reminded || !x.at) continue;
    if (x.at - now <= 11 * 60e3 && x.at - now > -30 * 60e3) {
      const msg = `Voice meeting "${x.title || 'Meeting'}" starts at ${t12(x.at)}. Open Chat and tap Join.`;
      for (const u of (x.invited || [])) { note(u, msg, '', 'meet'); push(u, 'Voice meeting', msg, 'meet-' + d.id); }
      d.ref.update({ reminded: true });
    }
  }
} catch (e) { console.log('meeting reminders: ' + e); }
const pend = (db.collection('notifs').where('pushed', '==', false).limit(300).get()).docs;
for (const d of pend) { const n = d.data(); sent += bzPushTo_(n.to, n, d.id); d.ref.update({ pushed: true }); }

// 5. Trends board: refresh what is trending (Pakistan searches, Instagram and TikTok formats) a few times a day
try {
  const tr = db.doc('trends/auto'), old = (tr.get()).data() || {};
  if (force || !old.at || now - old.at > 5 * 3600e3) {
    const get = u => { const r = fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; BuzzstrideTeamBoard/1.0)', 'accept-language': 'en' }, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(u + ' ' + r.status); return r.text(); };
    const txt = h => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<br\s*\/?>|<\/(p|li|h\d|div)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#8217;|&rsquo;|&#0?39;|&apos;/g, "'").replace(/&#8220;|&#8221;|&ldquo;|&rdquo;|&quot;/g, '"').replace(/&#8211;|&ndash;|&#8212;|&mdash;/g, '–').replace(/&nbsp;|&#160;/g, ' ').replace(/&#\d+;/g, '').replace(/[ \t]+/g, ' ');
    const out = { at: now };
    // Google Trends daily searches in Pakistan (RSS)
    try {
      const x = get('https://trends.google.com/trending/rss?geo=PK');
      out.pk = [...x.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 20).map(m => {
        const b = m[1], g = re => (b.match(re) || [])[1] || '';
        const news = [...b.matchAll(/<ht:news_item>([\s\S]*?)<\/ht:news_item>/g)].slice(0, 2).map(n => ({ t: txt((n[1].match(/<ht:news_item_title>([\s\S]*?)<\/ht:news_item_title>/) || [])[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim(), u: ((n[1].match(/<ht:news_item_url>([\s\S]*?)<\/ht:news_item_url>/) || [])[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim(), s: ((n[1].match(/<ht:news_item_source>([\s\S]*?)<\/ht:news_item_source>/) || [])[1] || '').trim() }));
        return { t: txt(g(/<title>([\s\S]*?)<\/title>/)).replace(/<!\[CDATA\[|\]\]>/g, '').trim(), n: g(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/).trim(), p: g(/<ht:picture>([\s\S]*?)<\/ht:picture>/).trim(), news };
      }).filter(x => x.t);
    } catch (e) { console.log('trends pk', e.message); }
    // Instagram: New Engen's weekly list of viral formats
    try {
      const h = txt(get('https://newengen.com/insights/instagram-trends/'));
      const L = [...h.matchAll(/Trend\s*#\s*(\d+)\s*:\s*([^\n]{3,90})/g)].map(m => ({ i: +m[1], n: m[2].trim() }));
      const seen = new Set(); out.ig = L.filter(x => !seen.has(x.i) && seen.add(x.i)).slice(0, 12);
      const up = (h.match(/Last updated:\s*([A-Za-z]+ \d{1,2}, \d{4})/) || [])[1]; if (up) out.igUp = up;
    } catch (e) { console.log('trends ig', e.message); }
    // TikTok: SocialPilot's weekly list (trending sounds and hashtags)
    try {
      const h = txt(get('https://www.socialpilot.co/blog/tiktok-trends'));
      const tags = new Set(); for (const m of h.matchAll(/(?:Tags?|Hashtags?)\s*:\s*((?:#[\p{L}\p{N}_]+[\s,]*){1,8})/gu)) for (const t of m[1].match(/#[\p{L}\p{N}_]+/gu) || []) tags.add(t.toLowerCase());
      out.tt = { tags: [...tags].slice(0, 24) };
      const sm = h.match(/top trending sounds[\s\S]{0,1500}/i);
      if (sm) out.tt.sounds = [...sm[0].matchAll(/\n\s*\d+\.\s*"([^"\n]{2,60})"\s*[—–-]\s*([^\n]{2,60})/g)].slice(0, 8).map(m => ({ n: m[1].trim(), a: m[2].trim() }));
    } catch (e) { console.log('trends tt', e.message); }
    if (out.pk?.length || out.ig?.length || out.tt?.tags?.length) { tr.set({ ...old, ...out }); console.log('trends updated', out.pk?.length || 0, out.ig?.length || 0, out.tt?.tags?.length || 0); }
  }
} catch (e) { console.log('trends', e.message); }
console.log({ today, made, open: open.length, pending: pend.length, sent });
return;

}
