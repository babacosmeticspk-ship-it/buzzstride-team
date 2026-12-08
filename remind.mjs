// Buzzstride reminder robot. Runs every 15 minutes in office hours (GitHub Actions).
// Office hours (Pakistan time): Mon–Thu and Sat 9:00–16:00, Fri 9:00–13:00, Sunday off.
import admin from 'firebase-admin';
const sa = JSON.parse(process.env.FIREBASE_SA || '{}');
if (!sa.project_id) { console.log('FIREBASE_SA secret is not set yet. Nothing to do.'); process.exit(0); }
admin.initializeApp({ credential: admin.credential.cert(sa) });
const db = admin.firestore(), fcm = admin.messaging();
const SITE = 'https://babacosmeticspk-ship-it.github.io/buzzstride-team/';
const OFFICE = { 0: null, 1: ['09:00', '16:00'], 2: ['09:00', '16:00'], 3: ['09:00', '16:00'], 4: ['09:00', '16:00'], 5: ['09:00', '13:00'], 6: ['09:00', '16:00'] };
const PK = 5 * 3600e3, pad = n => String(n).padStart(2, '0');
const hm = s => { const [a, b] = s.split(':').map(Number); return a * 60 + b; };
const now = Date.now(), pk = new Date(now + PK), dow = pk.getUTCDay(), mins = pk.getUTCHours() * 60 + pk.getUTCMinutes();
const today = `${pk.getUTCFullYear()}-${pad(pk.getUTCMonth() + 1)}-${pad(pk.getUTCDate())}`;
const office = OFFICE[dow];
const force = process.env.FORCE === '1';
if (!office && !force) { console.log('Sunday: office closed.'); process.exit(0); }
if (!force && (mins < hm(office[0]) - 10 || mins > hm(office[1]) + 15)) { console.log('Outside office hours.'); process.exit(0); }
const dueMs = t => { if (!t.due) return null; const [y, m, d] = t.due.split('-').map(Number); const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); const close = (OFFICE[wd] || ['09:00', '16:00'])[1]; const [h, mi] = (t.dueTime || close).split(':').map(Number); return Date.UTC(y, m - 1, d, h, mi) - PK; };
const t12 = ms => { const d = new Date(ms + PK); let h = d.getUTCHours(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return `${h}:${pad(d.getUTCMinutes())} ${ap}`; };

const members = {}; (await db.collection('members').get()).forEach(d => members[d.id] = d.data());
const tokens = {}; (await db.collection('tokens').get()).forEach(d => tokens[d.id] = d.data().list || []);
const clients = {}; (await db.collection('clients').get()).forEach(d => clients[d.id] = d.data().name);
const admins = Object.keys(members).filter(u => members[u].admin);
const first = u => (members[u]?.name || u).split(' ')[0];
let sent = 0;
async function push(u, title, body, tag) {
  const list = tokens[u] || []; if (!list.length) return;
  const r = await fcm.sendEachForMulticast({ tokens: list, data: { title, body, tag: tag || 'bz', url: SITE }, webpush: { headers: { Urgency: 'high', TTL: '7200' } } });
  sent += r.successCount;
  const bad = []; r.responses.forEach((x, i) => { if (!x.success && /not-registered|invalid-argument|invalid-registration/.test(x.error?.code || '')) bad.push(list[i]); });
  if (bad.length) { tokens[u] = list.filter(t => !bad.includes(t)); await db.doc('tokens/' + u).set({ list: tokens[u] }, { merge: true }); }
}
const note = (to, text, taskId, kind) => db.collection('notifs').add({ to, text, taskId: taskId || '', kind, at: Date.now(), read: false, pushed: true });

// 1. Repeating tasks: make today's copy
let made = 0;
if (office) for (const r of (await db.collection('recurring').get()).docs) {
  const x = r.data(); if (x.freq === 'weekly' && Number(x.dow) !== dow) continue;
  const ref = db.doc(`tasks/r_${r.id}_${today}`); if ((await ref.get()).exists) continue;
  await ref.set({ client: x.client, cat: x.cat, title: x.title, who: x.who, target: Number(x.target) || 1, doneN: 0, status: 'todo', due: today, dueTime: ((x.time || '16:00') > office[1] ? office[1] : (x.time || '16:00')), month: today.slice(0, 7), created: Date.now(), rec: r.id, priority: x.priority || 'normal' });
  made++; await note(x.who, `New for today: ${x.title}`, ref.id, 'assign');
}
const open = (await db.collection('tasks').where('status', 'in', ['todo', 'doing']).get()).docs.map(d => ({ id: d.id, ref: d.ref, ...d.data() }));

// 2. Morning summary, once a day
const dg = db.doc('meta/digest-' + today);
if (office && !(await dg.get()).exists) {
  await dg.set({ at: Date.now() });
  for (const u of Object.keys(members)) {
    const mine = open.filter(t => t.who === u); if (!mine.length) continue;
    const late = mine.filter(t => dueMs(t) < now).length, tdy = mine.filter(t => t.due === today).length;
    await push(u, `Good morning ${first(u)}`, `Today: ${tdy} due${late ? `, ${late} late` : ''}. ${mine.length} open tasks. Office ${office[0]} to ${office[1]}.`, 'digest');
  }
  if (admins.length) { const late = open.filter(t => dueMs(t) < now); for (const a of admins) await push(a, 'Team summary', `${open.length} open tasks, ${late.length} late.`, 'digest-admin'); }
}

// 2b. Client deadlines, once a day: each client's nearest open deadline and how much of the month is done
const cd = db.doc('meta/clientdl-' + today);
if (office && !(await cd.get()).exists) {
  await cd.set({ at: Date.now() });
  const monthT = (await db.collection('tasks').where('month', '==', today.slice(0, 7)).get()).docs.map(d => d.data()).filter(t => t.cat !== 'del');
  const pct = c => { const L = monthT.filter(t => t.client === c); let n = 0, g = 0; for (const t of L) { const tg = Math.max(1, Number(t.target) || 1); g += tg; n += t.status === 'done' ? tg : Math.min(tg, Number(t.doneN) || 0); } return g ? Math.round(n / g * 100) : 0; };
  const soon = now + 3 * 86400e3;
  const line = (c, list) => { const n = list.sort((a, b) => dueMs(a) - dueMs(b))[0], ms = dueMs(n); return `${clients[c] || c}: ${ms < now ? 'LATE' : 'due ' + n.due.slice(5)} · ${pct(c)}% done`; };
  const byClient = list => { const g = {}; for (const t of list) (g[t.client] = g[t.client] || []).push(t); return g; };
  const near = open.filter(t => t.cat !== 'del' && t.due && dueMs(t) <= soon);
  const all = byClient(near);
  if (Object.keys(all).length) for (const a of admins) await push(a, 'Client deadlines', Object.entries(all).map(([c, l]) => line(c, l)).join('\n'), 'client-dl');
  for (const u of Object.keys(members)) {
    if (members[u].admin) continue;
    const mineC = byClient(near.filter(t => t.who === u));
    if (Object.keys(mineC).length) await push(u, 'Client deadlines', Object.entries(mineC).map(([c, l]) => line(c, l) + ' · not complete yet').join('\n'), 'client-dl');
  }
}

// 2c. Dispatch list photo reminder: 30 minutes before closing, to whoever has today's parcel task and has not sent a photo
if (office && mins >= hm(office[1]) - 30 && mins < hm(office[1])) {
  const rf = db.doc('meta/dsprem-' + today);
  if (!(await rf.get()).exists) {
    await rf.set({ at: Date.now() });
    const ph = new Set((await db.collection('dspPhotos').where('date', '==', today).get()).docs.map(d => d.data().client));
    for (const t of open.filter(t => t.cat === 'del' && t.due === today && !ph.has(t.client))) {
      await push(t.who, 'Dispatch list photo', `Take a photo of today's ${clients[t.client] || t.client} dispatch list before ${t12(dueMs(t))}.`, 'dsp-' + t.id);
      await note(t.who, `Add today's dispatch list photo: ${clients[t.client] || t.client}`, t.id, 'remind');
    }
  }
}

// 3. One hour before the deadline, and when it passes
for (const t of open) {
  const ms = dueMs(t); if (!ms) continue; const left = ms - now, cn = clients[t.client] || t.client;
  if (left > 0 && left <= 60 * 60e3 && !t.r1) {
    await push(t.who, 'Deadline in 1 hour', `${t.title} · ${cn} · due ${t12(ms)}`, 'due-' + t.id);
    await note(t.who, `Due at ${t12(ms)}: ${t.title}`, t.id, 'remind'); await t.ref.update({ r1: true });
  }
  if (left <= 0 && !t.rLate) {
    await push(t.who, 'Deadline passed', `${t.title} · ${cn} was due ${t12(ms)}`, 'late-' + t.id);
    await note(t.who, `Late: ${t.title} (${cn})`, t.id, 'late');
    for (const a of admins) if (a !== t.who) { await note(a, `${members[t.who]?.name || t.who} is late on: ${t.title} (${cn})`, t.id, 'late'); await push(a, 'Task is late', `${members[t.who]?.name || t.who}: ${t.title}`, 'late-' + t.id); }
    await t.ref.update({ rLate: true });
  }
}

// 4. Push the in-app notifications made since the last run (new tasks, comments, finished work)
const pend = (await db.collection('notifs').where('pushed', '==', false).limit(300).get()).docs;
for (const d of pend) { const n = d.data(); await push(n.to, 'Buzzstride', n.text, 'n-' + d.id); await d.ref.update({ pushed: true }); }
console.log({ today, made, open: open.length, pending: pend.length, sent });
process.exit(0);
