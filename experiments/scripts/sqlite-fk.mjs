// E7: node:sqlite (no native addon) with the SPEC §4 composite foreign keys: are mismatched
// accomplishment/variant pairs rejected, and are referenced deletes restricted?
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys = ON;');
db.exec(`
CREATE TABLE experiences(id TEXT PRIMARY KEY);
CREATE TABLE accomplishments(id TEXT PRIMARY KEY, experience_id TEXT NOT NULL REFERENCES experiences ON DELETE CASCADE,
  UNIQUE(id, experience_id));
CREATE TABLE variants(id TEXT PRIMARY KEY, accomplishment_id TEXT NOT NULL REFERENCES accomplishments ON DELETE CASCADE,
  text TEXT NOT NULL, UNIQUE(id, accomplishment_id));
CREATE TABLE resumes(id TEXT PRIMARY KEY);
CREATE TABLE resume_experiences(resume_id TEXT NOT NULL REFERENCES resumes ON DELETE CASCADE,
  experience_id TEXT NOT NULL REFERENCES experiences ON DELETE RESTRICT, sort_index INTEGER NOT NULL CHECK(sort_index>=0),
  PRIMARY KEY(resume_id, experience_id), UNIQUE(resume_id, sort_index));
CREATE TABLE resume_bullets(resume_id TEXT NOT NULL, experience_id TEXT NOT NULL, accomplishment_id TEXT NOT NULL,
  variant_id TEXT NOT NULL, sort_index INTEGER NOT NULL,
  PRIMARY KEY(resume_id, accomplishment_id), UNIQUE(resume_id, experience_id, sort_index),
  FOREIGN KEY(resume_id, experience_id) REFERENCES resume_experiences(resume_id, experience_id) ON DELETE CASCADE,
  FOREIGN KEY(accomplishment_id, experience_id) REFERENCES accomplishments(id, experience_id) ON DELETE RESTRICT,
  FOREIGN KEY(variant_id, accomplishment_id) REFERENCES variants(id, accomplishment_id) ON DELETE RESTRICT);
INSERT INTO experiences VALUES('e1'),('e2');
INSERT INTO accomplishments VALUES('a1','e1'),('a3','e2');
INSERT INTO variants VALUES('v11','a1','x'),('v12','a1','y'),('v31','a3','z');
INSERT INTO resumes VALUES('r-security');
INSERT INTO resume_experiences VALUES('r-security','e1',0);
INSERT INTO resume_bullets VALUES('r-security','e1','a1','v11',0);
`);
const tryRun = (label, sql) => {
  try { db.exec(sql); console.log(`${label}: accepted`); }
  catch (e) { console.log(`${label}: rejected (${e.message})`); }
};
const count = () => db.prepare('SELECT (SELECT count(*) FROM variants) v, (SELECT count(*) FROM accomplishments) a, (SELECT count(*) FROM resume_bullets) b').get();
db.exec("INSERT INTO resumes VALUES('r-eng'); INSERT INTO resume_experiences VALUES('r-eng','e1',0);"); tryRun('variant of other accomplishment (a1/v31, fresh resume)', "INSERT INTO resume_bullets VALUES('r-eng','e1','a1','v31',0)");
tryRun('accomplishment under wrong experience (e1/a3)', "INSERT INTO resume_bullets VALUES('r-security','e1','a3','v31',1)");
tryRun('delete referenced variant v11', "DELETE FROM variants WHERE id='v11'");
tryRun('delete referenced accomplishment a1 (cascade to variants would hit RESTRICT)', "DELETE FROM accomplishments WHERE id='a1'");
tryRun('delete referenced experience e1', "DELETE FROM experiences WHERE id='e1'");
console.log('counts after rejected deletes', count());
tryRun('delete unreferenced variant v12', "DELETE FROM variants WHERE id='v12'");
tryRun('delete unreferenced experience e2 (cascades a3, v31)', "DELETE FROM experiences WHERE id='e2'");
tryRun('delete resume (cascades selections only)', "DELETE FROM resumes WHERE id='r-security'");
console.log('final counts', count());
