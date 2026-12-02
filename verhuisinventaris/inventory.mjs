import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const goals = ['Verkopen', 'Verhuizen', 'Weggeven', 'Weggooien', 'Twijfel'];

export class InputError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function nameOf(value, maxLength) {
  if (typeof value !== 'string') throw new InputError(400, 'Vul een naam in.');
  const name = value.trim().normalize('NFC');
  if (!name || name.length > maxLength || /\p{Cc}/u.test(name)) {
    throw new InputError(400, 'Gebruik een naam van 1 tot ' + maxLength + ' tekens op één regel.');
  }
  return name;
}

function keyOf(name) {
  return name.toLocaleLowerCase('nl').replace(/\s+/gu, ' ');
}

function validId(id) {
  if (!Number.isSafeInteger(id) || id < 1) throw new InputError(400, 'Ongeldig nummer.');
  return id;
}

function checkOriginal(record, expected) {
  if (record.name !== expected) {
    throw new InputError(409, 'De naam is intussen gewijzigd. Sluit dit venster en open het opnieuw.');
  }
}

export class Inventory {
  constructor(filename) {
    this.db = new DatabaseSync(filename);
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
      BEGIN;
      CREATE TABLE IF NOT EXISTS boxes (id INTEGER PRIMARY KEY AUTOINCREMENT);
      CREATE TABLE IF NOT EXISTS labels (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL CHECK (kind IN ('room','category')),
        name TEXT NOT NULL, name_key TEXT NOT NULL,
        UNIQUE (kind, name_key)
      );
      CREATE TABLE IF NOT EXISTS box_labels (
        box_id INTEGER NOT NULL REFERENCES boxes(id) ON DELETE CASCADE,
        label_id INTEGER NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
        PRIMARY KEY (box_id, label_id)
      );
      CREATE INDEX IF NOT EXISTS by_label ON box_labels(label_id);
      CREATE TABLE IF NOT EXISTS items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        box_id INTEGER NOT NULL REFERENCES boxes(id) ON DELETE CASCADE,
        name TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS by_box ON items(box_id, id);
      CREATE TABLE IF NOT EXISTS changes (
        request_id TEXT NOT NULL UNIQUE,
        fingerprint TEXT NOT NULL,
        result TEXT NOT NULL
      );
      COMMIT;`);
    if (this.db.prepare('PRAGMA user_version').get().user_version === 0) {
      this.db.exec(`
        BEGIN IMMEDIATE;
        ALTER TABLE boxes ADD COLUMN goal TEXT NOT NULL DEFAULT 'Twijfel'
          CHECK (goal IN ('Verkopen', 'Verhuizen', 'Weggeven', 'Weggooien', 'Twijfel'));
        ALTER TABLE boxes ADD COLUMN fragile INTEGER NOT NULL DEFAULT 0 CHECK (fragile IN (0,1));
        ALTER TABLE boxes ADD COLUMN priority INTEGER NOT NULL DEFAULT 0 CHECK (priority IN (0,1));
        UPDATE boxes SET fragile = 1 WHERE id IN (
          SELECT box_id FROM box_labels JOIN labels ON label_id = labels.id
          WHERE kind = 'category' AND name_key = 'breekbaar');
        UPDATE boxes SET priority = 1 WHERE id IN (
          SELECT box_id FROM box_labels JOIN labels ON label_id = labels.id
          WHERE kind = 'category' AND name_key IN ('primair', 'eerst openen'));
        PRAGMA user_version = 1;
        COMMIT;`);
    }
  }

  snapshot() {
    const boxes = this.db.prepare('SELECT id, goal, fragile, priority FROM boxes ORDER BY id DESC').all()
      .map(row => ({ id: row.id, goal: row.goal, fragile: Boolean(row.fragile),
        priority: Boolean(row.priority), labelIds: [], items: [] }));
    const byId = new Map(boxes.map(box => [box.id, box]));
    for (const { box_id, label_id } of this.db.prepare('SELECT * FROM box_labels ORDER BY label_id').iterate()) {
      byId.get(box_id).labelIds.push(label_id);
    }
    for (const { id, box_id, name } of this.db.prepare('SELECT id, box_id, name FROM items ORDER BY id').iterate()) {
      byId.get(box_id).items.push({ id, name });
    }
    const labels = this.db.prepare('SELECT id, kind, name FROM labels ORDER BY id').all();
    const { revision } = this.db.prepare('SELECT COALESCE(MAX(rowid), 0) AS revision FROM changes').get();
    const sequence = this.db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'boxes'").get();
    return { boxes, labels, goals, revision, nextBoxNumber: (sequence?.seq || 0) + 1 };
  }

  // The change and its receipt commit together. A retried request returns the same result.
  change(requestId, command) {
    if (typeof requestId !== 'string' || !/^[a-f0-9-]{32,36}$/i.test(requestId)) {
      throw new InputError(400, 'Ongeldige aanvraagcode.');
    }
    if (!command || typeof command !== 'object' || Array.isArray(command)) {
      throw new InputError(400, 'Ongeldige bewerking.');
    }
    const fingerprint = createHash('sha256').update(JSON.stringify(command)).digest('hex');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const previous = this.db.prepare('SELECT fingerprint, result FROM changes WHERE request_id = ?').get(requestId);
      let result;
      if (previous) {
        if (previous.fingerprint !== fingerprint) throw new InputError(409, 'Deze aanvraagcode is al gebruikt.');
        result = JSON.parse(previous.result);
      } else {
        result = this.apply(command);
        this.db.prepare('INSERT INTO changes(request_id, fingerprint, result) VALUES (?, ?, ?)')
          .run(requestId, fingerprint, JSON.stringify(result));
      }
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  box(id) {
    const box = this.db.prepare('SELECT id FROM boxes WHERE id = ?').get(validId(id));
    if (!box) throw new InputError(404, 'Deze doos bestaat niet meer.');
    return box;
  }

  label(id) {
    const label = this.db.prepare('SELECT id, kind, name FROM labels WHERE id = ?').get(validId(id));
    if (!label) throw new InputError(404, 'Deze ruimte of categorie bestaat niet meer.');
    return label;
  }

  item(id) {
    const item = this.db.prepare('SELECT id, name FROM items WHERE id = ?').get(validId(id));
    if (!item) throw new InputError(404, 'Dit item bestaat niet meer.');
    return item;
  }

  attach(boxId, labelId) {
    this.db.prepare('INSERT INTO box_labels (box_id, label_id) VALUES (?, ?) ON CONFLICT DO NOTHING')
      .run(boxId, labelId);
  }

  addLabel(command) {
    const { kind, boxId } = command;
    if (!['room', 'category'].includes(kind)) throw new InputError(400, 'Kies een ruimte of categorie.');
    if (boxId !== undefined) this.box(boxId);
    const name = nameOf(command.name, 80);
    const key = keyOf(name);
    const existing = this.db.prepare('SELECT id FROM labels WHERE kind = ? AND name_key = ?').get(kind, key);
    if (existing && boxId === undefined) {
      throw new InputError(409, kind === 'room' ? 'Deze ruimte bestaat al.' : 'Deze categorie bestaat al.');
    }
    const id = existing?.id ?? Number(this.db.prepare('INSERT INTO labels(kind, name, name_key) VALUES (?, ?, ?)')
      .run(kind, name, key).lastInsertRowid);
    if (boxId !== undefined) this.attach(boxId, id);
    return { id };
  }

  apply(command) {
    const { boxId, labelId, itemId } = command;
    switch (command.type) {
      case 'createBox':
        return { id: Number(this.db.prepare('INSERT INTO boxes DEFAULT VALUES').run().lastInsertRowid) };
      case 'setBoxProperty': {
        this.box(boxId);
        const { field, value } = command;
        if (field === 'goal' && goals.includes(value)) {
          this.db.prepare('UPDATE boxes SET goal = ? WHERE id = ?').run(value, boxId);
        } else if (['fragile', 'priority'].includes(field) && typeof value === 'boolean') {
          const sql = field === 'fragile' ? 'UPDATE boxes SET fragile = ? WHERE id = ?'
            : 'UPDATE boxes SET priority = ? WHERE id = ?';
          this.db.prepare(sql).run(Number(value), boxId);
        } else {
          throw new InputError(400, 'Ongeldig doel of kenmerk.');
        }
        return {};
      }
      case 'removeBox':
        this.box(boxId);
        if (this.db.prepare('SELECT 1 FROM items WHERE box_id = ? LIMIT 1').get(boxId)) {
          throw new InputError(409, 'Maak de doos eerst leeg.');
        }
        this.db.prepare('DELETE FROM boxes WHERE id = ?').run(boxId);
        return {};
      case 'addItem': {
        this.box(boxId);
        const name = nameOf(command.name, 200);
        return { id: Number(this.db.prepare('INSERT INTO items(box_id, name) VALUES (?, ?)').run(boxId, name).lastInsertRowid) };
      }
      case 'renameItem':
        checkOriginal(this.item(itemId), command.expectedName);
        this.db.prepare('UPDATE items SET name = ? WHERE id = ?').run(nameOf(command.name, 200), itemId);
        return {};
      case 'removeItem':
        checkOriginal(this.item(itemId), command.expectedName);
        this.db.prepare('DELETE FROM items WHERE id = ?').run(itemId);
        return {};
      case 'addLabel':
        return this.addLabel(command);
      case 'setLink':
        this.box(boxId);
        this.label(labelId);
        if (typeof command.selected !== 'boolean') throw new InputError(400, 'Ongeldige selectie.');
        if (command.selected) this.attach(boxId, labelId);
        else this.db.prepare('DELETE FROM box_labels WHERE box_id = ? AND label_id = ?').run(boxId, labelId);
        return {};
      case 'renameLabel': {
        const label = this.label(labelId);
        checkOriginal(label, command.expectedName);
        const name = nameOf(command.name, 80);
        const key = keyOf(name);
        if (this.db.prepare('SELECT 1 FROM labels WHERE kind = ? AND name_key = ? AND id <> ?').get(label.kind, key, labelId)) {
          throw new InputError(409, 'Deze naam is al in gebruik.');
        }
        this.db.prepare('UPDATE labels SET name = ?, name_key = ? WHERE id = ?').run(name, key, labelId);
        return {};
      }
      case 'removeLabel':
        checkOriginal(this.label(labelId), command.expectedName);
        if (this.db.prepare('SELECT 1 FROM box_labels WHERE label_id = ? LIMIT 1').get(labelId)) {
          throw new InputError(409, 'Ontkoppel deze naam eerst van de dozen waarin hij wordt gebruikt.');
        }
        this.db.prepare('DELETE FROM labels WHERE id = ?').run(labelId);
        return {};
      default:
        throw new InputError(400, 'Onbekende bewerking.');
    }
  }
}
