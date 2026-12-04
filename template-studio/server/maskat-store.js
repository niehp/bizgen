/**
 * Maskat Widget 编辑器程序的本地存储（一个画面 = 一个 JSON 文件）。
 * 与 DB / 模板存储分离，避免改动既有数据结构；所有 id 都经过白名单校验，防止路径穿越。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(__dirname, '..', 'data', 'maskat-programs');
const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;

const ensureDir = () => fs.mkdirSync(DIR, { recursive: true });
const fileOf = (id) => path.join(DIR, `${id}.json`);

const checkId = (id) => {
  const value = String(id || '');
  if (!SAFE_ID.test(value)) throw new Error('程序 ID 不合法（只允许字母、数字、_、-）');
  return value;
};

export function nextId() {
  return `prog_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function listPrograms() {
  ensureDir();
  return fs.readdirSync(DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        const raw = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
        return {
          id: raw.id || f.replace(/\.json$/, ''),
          name: raw.name || '(無題)',
          layoutName: raw.layoutName || '',
          widgetCount: Array.isArray(raw.widgets) ? raw.widgets.length : 0,
          updatedAt: raw.updatedAt || '',
        };
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

export function getProgram(id) {
  ensureDir();
  const p = fileOf(checkId(id));
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

export function saveProgram(id, program) {
  ensureDir();
  const finalId = id ? checkId(id) : nextId();
  const now = new Date().toISOString();
  const raw = program && typeof program === 'object' ? program : {};
  if (!Array.isArray(raw.widgets)) throw new Error('widgets 必须是数组');
  if (raw.widgets.length > 3000) throw new Error('一个画面最多 3000 个 widget');
  const data = {
    id: finalId,
    name: String(raw.name || '無題の画面').slice(0, 120),
    layoutName: String(raw.layoutName || 'pageLayout').slice(0, 80),
    naming: raw.naming && typeof raw.naming === 'object' ? raw.naming : {},
    canvas: raw.canvas && typeof raw.canvas === 'object' ? raw.canvas : {},
    widgets: raw.widgets.slice(0, 3000),
    layoutExtras: Array.isArray(raw.layoutExtras) ? raw.layoutExtras : [],
    updatedAt: now,
    createdAt: (getProgram(finalId) || {}).createdAt || now,
  };
  fs.writeFileSync(fileOf(finalId), `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  return { id: finalId, program: data };
}

export function deleteProgram(id) {
  ensureDir();
  const p = fileOf(checkId(id));
  if (!fs.existsSync(p)) return false;
  fs.unlinkSync(p);
  return true;
}
