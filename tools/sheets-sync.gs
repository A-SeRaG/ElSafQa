/**
 * ElSafQa: keeps a Google Sheet in step with the emails saved in the email builder.
 * Every save, send and delete in the builder updates the "Emails" tab (one row per email).
 *
 * Setup (once):
 *  1. Make a new Google Sheet, then Extensions > Apps Script. Replace the code with this file.
 *  2. Change SECRET below to a long random text.
 *  3. Deploy > New deployment > type "Web app". Execute as: Me. Who has access: Anyone. Deploy, allow access.
 *  4. In Vercel > Settings > Environment Variables add:
 *       SHEETS_WEBHOOK_URL    = the Web app URL (ends in /exec)
 *       SHEETS_WEBHOOK_SECRET = the same SECRET
 *     then redeploy. Existing emails are added the next time each one is saved
 *     (or import the CSV from "Download all (CSV)" once).
 */
const SECRET = 'change-me';
const HEAD = ['ID', 'Type', 'Name', 'To', 'Subject', 'Status', 'Sent at', 'Times sent', 'Created', 'Updated', 'Text', 'Data (JSON)'];

function doPost(e) {
  const p = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  if (!SECRET || SECRET === 'change-me' || p.secret !== SECRET) return out({ ok: false, error: 'forbidden' });
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const sh = book.getSheetByName('Emails') || book.insertSheet('Emails');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (sh.getLastRow() === 0) { sh.appendRow(HEAD); sh.setFrozenRows(1); sh.getRange(1, 1, 1, HEAD.length).setFontWeight('bold'); }
    const n = sh.getLastRow() - 1;
    const ids = n > 0 ? sh.getRange(2, 1, n, 1).getValues().map((r) => String(r[0])) : [];
    const at = ids.indexOf(String(p.email && p.email.id));
    if (p.action === 'delete') { if (at >= 0) sh.deleteRow(at + 2); return out({ ok: true }); }
    const m = p.email || {};
    const row = [m.id, m.kind, m.title, m.recipient, m.subject, m.status, m.sentAt || '', m.sentCount || 0, m.createdAt, m.updatedAt,
      String(m.text || '').slice(0, 45000), String(m.data || '').slice(0, 45000)].map(safe);
    if (at >= 0) sh.getRange(at + 2, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
    return out({ ok: true });
  } finally { lock.releaseLock(); }
}
// Text that starts like a formula is kept as text.
function safe(v) { return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v; }
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
