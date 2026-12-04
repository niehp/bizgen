/**
 * Maskat 页面生成方案的 SQLite 持久化（Node 内置 node:sqlite，无第三方依赖）。
 * 数据库：data/maskatMeta.sqlite；所有查询使用参数绑定，避免 SQL 注入。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'maskatMeta.sqlite');
const LEGACY_DB_PATH = path.join(DATA_DIR, 'pagegen.sqlite');

let db = null;

function getDb() {
  if (db) return db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  // 旧文件名升级：只在目标不存在时整体复制，保留既有保存方案。
  if (!fs.existsSync(DB_PATH) && fs.existsSync(LEGACY_DB_PATH)) {
    fs.copyFileSync(LEGACY_DB_PATH, DB_PATH);
  }
  db = new DatabaseSync(DB_PATH);
  db.exec(`
    CREATE TABLE IF NOT EXISTS maskat_pages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      page_type TEXT NOT NULL DEFAULT 'page',
      header_json TEXT NOT NULL,
      widgets_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_maskat_pages_updated ON maskat_pages(updated_at DESC);
  `);
  return db;
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;

const parseRow = (row) => (row ? {
  id: row.id,
  name: row.name,
  pageType: row.page_type,
  header: JSON.parse(row.header_json),
  widgets: JSON.parse(row.widgets_json),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
} : null);

export function listPages() {
  return getDb().prepare('SELECT id, name, page_type, created_at, updated_at FROM maskat_pages ORDER BY updated_at DESC')
    .all().map((row) => ({
      id: row.id, name: row.name, pageType: row.page_type,
      createdAt: row.created_at, updatedAt: row.updated_at,
    }));
}

export function getPage(id) {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(String(id || ''))) return null;
  return parseRow(getDb().prepare('SELECT * FROM maskat_pages WHERE id = ?').get(id));
}

export function savePage(raw) {
  const name = String(raw?.name || '').trim().slice(0, 120) || '無題のページ';
  const header = raw?.header && typeof raw.header === 'object' ? raw.header : {};
  const widgets = Array.isArray(raw?.widgets) ? raw.widgets.slice(0, 500) : [];
  const pageType = raw?.pageType === 'dialog' ? 'dialog' : 'page';
  const now = new Date().toISOString();
  const id = String(raw?.id || '').trim();
  const existing = id ? getPage(id) : null;
  if (existing) {
    getDb().prepare(`UPDATE maskat_pages SET name = ?, page_type = ?, header_json = ?, widgets_json = ?, updated_at = ? WHERE id = ?`)
      .run(name, pageType, JSON.stringify(header), JSON.stringify(widgets), now, id);
    return getPage(id);
  }
  const newId = randomUUID();
  getDb().prepare(`INSERT INTO maskat_pages (id, name, page_type, header_json, widgets_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(newId, name, pageType, JSON.stringify(header), JSON.stringify(widgets), now, now);
  return getPage(newId);
}

export function deletePage(id) {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(String(id || ''))) return false;
  return getDb().prepare('DELETE FROM maskat_pages WHERE id = ?').run(id).changes > 0;
}

/** 按保存名查找（兼容旧版保存按钮生成的 UUID id + 任意 name 记录） */
export function getPageByName(name) {
  const key = String(name || '').trim();
  if (!SAFE_ID.test(key)) return null;
  return parseRow(getDb().prepare(
    'SELECT * FROM maskat_pages WHERE name = ? ORDER BY updated_at DESC LIMIT 1',
  ).get(key));
}

/**
 * 自动保存：以 layout name（applicationId_moduleId_usecaseId_featureId）为自然键。
 * 同名记录只更新一条，id 也直接使用 layout name，便于前端加载时精确定位。
 */
export function savePageByLayoutName(raw) {
  const name = String(raw?.name || '').trim();
  if (!SAFE_ID.test(name)) throw new Error('保存名は英数字・_・- のみ使用できます');
  const header = raw?.header && typeof raw.header === 'object' ? raw.header : {};
  const widgets = Array.isArray(raw?.widgets) ? raw.widgets.slice(0, 500) : [];
  const pageType = header.pageType === 'dialog' ? 'dialog' : 'page';
  const db = getDb();
  const existing = getPage(name) || getPageByName(name);
  const now = new Date().toISOString();
  if (existing) {
    db.prepare(`UPDATE maskat_pages SET name = ?, page_type = ?, header_json = ?, widgets_json = ?, updated_at = ? WHERE id = ?`)
      .run(name, pageType, JSON.stringify(header), JSON.stringify(widgets), now, existing.id);
    return getPage(existing.id);
  }
  db.prepare(`INSERT INTO maskat_pages (id, name, page_type, header_json, widgets_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(name, name, pageType, JSON.stringify(header), JSON.stringify(widgets), now, now);
  return getPage(name);
}

export const DB_FILE = DB_PATH;
