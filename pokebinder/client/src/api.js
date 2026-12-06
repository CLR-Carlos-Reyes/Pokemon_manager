// Every request from Vue to the Express backend goes through this file.
// VITE_API_URL is set in client/.env and should point at the DEPLOYED backend.

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');

async function request(path, options = {}) {
  const res = await fetch(`${API_URL}/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Request failed (${res.status})`);
  return data;
}

export const api = {
  searchCards: (q) => request(`/cards/search?q=${encodeURIComponent(q)}`),

  getCollection: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
    return request(`/collection${qs ? `?${qs}` : ''}`);
  },
  getStats: () => request('/collection/stats'),
  addToCollection: (item) => request('/collection', { method: 'POST', body: item }),
  updateItem: (id, changes) => request(`/collection/${id}`, { method: 'PUT', body: changes }),
  deleteItem: (id) => request(`/collection/${id}`, { method: 'DELETE' }),
  refreshPrices: () => request('/collection/refresh-prices', { method: 'POST' }),
};
