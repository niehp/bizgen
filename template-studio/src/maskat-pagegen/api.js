const BASE = '/api/pagegen';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export const getSpec = () => request('/spec');
export const getDict = () => request('/dict');
export const generate = (definition) => request('/generate', {
  method: 'POST', body: JSON.stringify({ definition }),
});
export const listPages = () => request('/pages');
export const getPage = (id) => request(`/pages/${encodeURIComponent(id)}`);
export const savePage = (payload) => request('/pages', {
  method: 'POST', body: JSON.stringify(payload),
});
export const autosave = (payload) => request('/autosave', {
  method: 'POST', body: JSON.stringify(payload),
});
export const deletePage = (id) => request(`/pages/${encodeURIComponent(id)}`, { method: 'DELETE' });
