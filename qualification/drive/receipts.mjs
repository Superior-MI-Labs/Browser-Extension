// Records of attempted copies only. No OAuth credentials, theme contents,
// emails or approvals. Every check needs fresh interactive Drive access.
import {DatabaseSync} from 'node:sqlite';
import {insist,idOK} from './drive.mjs';
export function receipts(path){
  const db=new DatabaseSync(path);
  db.exec(`PRAGMA trusted_schema=OFF; PRAGMA synchronous=FULL; PRAGMA busy_timeout=1200;
    CREATE TABLE IF NOT EXISTS copies(
      owner TEXT NOT NULL, id TEXT PRIMARY KEY, parent TEXT NOT NULL,
      hash TEXT NOT NULL, size INTEGER NOT NULL CHECK(size BETWEEN 1 AND 4096),
      created INTEGER NOT NULL, status TEXT NOT NULL CHECK(status IN ('uncertain','matched','acknowledged'))
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS outstanding ON copies(owner) WHERE status='uncertain';`);
  const pending=owner=>db.prepare("SELECT id,parent,hash,size FROM copies WHERE owner=? AND status='uncertain'").get(owner);
  return {
    pending,
    recent:owner=>db.prepare("SELECT id,created,status FROM copies WHERE owner=? ORDER BY created DESC,rowid DESC LIMIT 12").all(owner),
    begin(owner,id,parent,hash,size){
      insist(idOK(id)&&idOK(parent)&&/^[a-f0-9]{64}$/.test(hash));
      insist(!pending(owner),'Check your previous upload before creating another copy.');
      db.prepare("INSERT INTO copies VALUES(?,?,?,?,?,?,'uncertain')").run(owner,id,parent,hash,size,Date.now());
    },
    finish(owner,id,status){
      insist(['matched','acknowledged'].includes(status));
      insist(db.prepare("UPDATE copies SET status=? WHERE owner=? AND id=? AND status='uncertain'").run(status,owner,id).changes===1);
    },
    close:()=>db.close()
  };
}
