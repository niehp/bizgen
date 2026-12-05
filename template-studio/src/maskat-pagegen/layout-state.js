/**
 * 页面生成器布局偏好：顶部导航 / header / footer / body 高度 / 专注模式。
 * 单一真源 + 订阅：App（顶部导航）与 PageGenStudio（各面板）共用同一模块实例。
 * 全部存 localStorage，与 SQLite 的方案数据完全隔离。
 */
const KEY = 'pg.layout.v1';

export const DEFAULTS = {
  topbarCollapsed: true,   // 顶部导航默认收起（页面生成器追求最大编辑空间）
  headerCollapsed: true,   // header 默认收起为细条
  footerCollapsed: true,   // footer 默认收起为细条
  headerHeight: 112,
  footerHeight: 220,
  bodyHeight: 0,           // 0 = 自适应（flex 填充剩余空间）
  focus: false,            // 专注模式：header/footer/导航全部收起，body 吃满
};

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { ...DEFAULTS, ...(raw && typeof raw === 'object' ? raw : {}) };
  } catch { return { ...DEFAULTS }; }
}

let state = load();
const subs = new Set();

export const getLayout = () => state;

export function updateLayout(patch) {
  state = { ...state, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
  subs.forEach((fn) => { try { fn(state); } catch { /* ignore */ } });
  return state;
}

export function subscribeLayout(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}
