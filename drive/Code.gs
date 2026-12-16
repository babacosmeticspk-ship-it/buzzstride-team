/**
 * Buzzstride Team Board – file storage on this Google account's Drive.
 * The app sends photos here; they are saved in the "Buzzstride App Files" folder
 * and the app keeps only the link. Only signed-in Buzzstride team members can upload.
 */
const API_KEY = 'AIzaSyAsYcJjqJ3XexSTWBZJ88y7xd-1i4CCuec'; // public web key of the Buzzstride Firebase project
const ROOT_NAME = 'Buzzstride App Files';
const KINDS = { proof: 'Task proofs', parcels: 'Parcel lists', log: 'Work log', invoice: 'Invoices', agreement: 'Agreements (private)', backup: 'Backups (private)', other: 'Other' };
const PRIVATE = { agreement: true, backup: true };

function who_(idToken) {
  if (!idToken) return null;
  const r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + API_KEY, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify({ idToken: idToken }), muteHttpExceptions: true
  });
  if (r.getResponseCode() !== 200) return null;
  const users = JSON.parse(r.getContentText()).users || [];
  const email = (users[0] && users[0].email) || '';
  return /@buzzstride\.team$/i.test(email) ? email.split('@')[0] : null;
}

function isAdmin_(user, idToken) {
  const r = UrlFetchApp.fetch('https://firestore.googleapis.com/v1/projects/buzzstride-team/databases/(default)/documents/members/' + encodeURIComponent(user), {
    headers: { Authorization: 'Bearer ' + idToken }, muteHttpExceptions: true
  });
  if (r.getResponseCode() !== 200) return false;
  const f = JSON.parse(r.getContentText()).fields || {};
  return !!(f.admin && f.admin.booleanValue);
}

function sub_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function root_() {
  const p = PropertiesService.getScriptProperties();
  const id = p.getProperty('root');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = DriveApp.createFolder(ROOT_NAME);
  p.setProperty('root', f.getId());
  return f;
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.op === 'ack') { // a phone or browser reports that a notification arrived (no login: checked with the receipt key)
      let u = String(b.u || '').replace(/[^a-z0-9._-]/gi, ''); const id = String(b.id || '').slice(0, 120);
      if (!u && /^[A-Za-z0-9]{15,}$/.test(id)) { try { const nd = bzDoc_('notifs/' + id).get(); if (nd.exists) u = String(nd.data().to || ''); } catch (x) {} } // older apps did not send the name
      if (!u || !id || b.k !== bzAckKey_(u, id)) { console.log('bad receipt', u, id, b.via); return out_({ error: 'bad receipt' }); }
      const via = String(b.via || 'web').replace(/[^a-z-]/gi, '').slice(0, 12), now = Date.now();
      bzDoc_('tokens/' + u).set({ lastGot: now, lastGotVia: via, lastGotId: id }, { merge: true });
      if (/^[A-Za-z0-9]{15,}$/.test(id)) { try { bzDoc_('notifs/' + id).update({ got: now, gotVia: via }); } catch (x) {} }
      return out_({ ok: true });
    }
    const user = who_(b.t);
    if (!user) return out_({ error: 'not allowed' });
    if (b.op === 'push') { // a team member just made a notification: send it to the phone now
      const ref = bzDoc_('notifs/' + String(b.id || '').replace(/[^A-Za-z0-9_-]/g, ''));
      const n = ref.get(); if (!n.exists) return out_({ error: 'not found' });
      const d = n.data(); if (d.by !== user || d.pushed) return out_({ ok: true, skipped: true });
      ref.update({ pushed: true }); const sent = bzPushTo_(d.to, d, ref.id);
      return out_({ ok: true, sent: sent });
    }
    if (b.op === 'get') { // a private copy (agreements): admins only
      if (!isAdmin_(user, b.t)) return out_({ error: 'not allowed' });
      const f = DriveApp.getFileById(b.id);
      if (String(f.getDescription() || '').indexOf('Uploaded from the Buzzstride app') !== 0) return out_({ error: 'not allowed' });
      return out_({ mime: f.getMimeType(), data: Utilities.base64Encode(f.getBlob().getBytes()) });
    }
    const kind = KINDS[b.kind] ? b.kind : 'other';
    if (kind === 'backup' && !isAdmin_(user, b.t)) return out_({ error: 'not allowed' }); // only the admin saves backups
    const month = (b.month || Utilities.formatDate(new Date(), 'Asia/Karachi', 'yyyy-MM')).slice(0, 7);
    const folder = sub_(sub_(root_(), KINDS[kind]), month);
    const name = String(b.name || (kind + '-' + Date.now() + '.jpg')).replace(/[\\/:*?"<>|]/g, '-').slice(0, 120);
    const blob = Utilities.newBlob(Utilities.base64Decode(b.data), b.mime || 'image/jpeg', name);
    if (b.replace && kind === 'backup') { const old = folder.getFilesByName(name); while (old.hasNext()) old.next().setTrashed(true); } // monthly backup: keep one up-to-date file per month
    const file = folder.createFile(blob);
    file.setDescription('Uploaded from the Buzzstride app by ' + user);
    if (PRIVATE[kind]) return out_({ id: file.getId(), url: '' }); // kept private, only this account can open it
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return out_({ id: file.getId(), url: 'https://lh3.googleusercontent.com/d/' + file.getId() });
  } catch (err) {
    return out_({ error: String(err) });
  }
}

function doGet() {
  return out_({ ok: true, app: 'Buzzstride storage' });
}

/** Run once from the editor to give permission and create the folder. */
function setup() {
  const f = root_();
  Logger.log('Folder ready: ' + f.getUrl());
}
