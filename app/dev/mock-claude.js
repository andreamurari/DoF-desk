// Local stand-in for the artifact platform (window.claude.use('db' | 'user')), for testing dist/dev.html
// in a normal browser. In-memory only: data is lost on reload. Never published.
(() => {
  const docs = new Map(); // path -> body
  const listeners = new Set();
  const snap = (path) => {
    const body = docs.get(path);
    return { id: path.split('/').pop(), exists: body !== undefined, data: () => body && structuredClone(body), metadata: { fromCache: false, hasPendingWrites: false } };
  };
  const notify = () => queueMicrotask(() => listeners.forEach((l) => l()));
  const childrenOf = (col) => [...docs.keys()].filter((p) => p.startsWith(col + '/') && p.split('/').length === col.split('/').length + 1);
  const merge = (a, b) => {
    const o = { ...a };
    for (const [k, v] of Object.entries(b)) o[k] = v && typeof v === 'object' && !Array.isArray(v) && a?.[k] && typeof a[k] === 'object' ? merge(a[k], v) : v;
    return o;
  };
  const docRef = (path) => ({
    id: path.split('/').pop(), path,
    get: async () => snap(path),
    set: async (d) => { docs.set(path, structuredClone(d)); notify(); },
    update: async (d) => { if (!docs.has(path)) throw { code: 'invalid_argument', message: 'missing' }; docs.set(path, merge(docs.get(path), structuredClone(d))); notify(); },
    delete: async () => { docs.delete(path); notify(); },
    onSnapshot: (next) => { const l = () => next(snap(path)); listeners.add(l); l(); return () => listeners.delete(l); },
    collection: (sub) => colRef(`${path}/${sub}`),
  });
  const colRef = (path, q = {}) => {
    const run = () => {
      let list = childrenOf(path).map(snap);
      if (q.order) { const [f, dir] = q.order; list.sort((a, b) => ((a.data()[f] ?? 0) - (b.data()[f] ?? 0)) * (dir === 'desc' ? -1 : 1)); }
      if (q.limit) list = list.slice(0, q.limit);
      return { docs: list, size: list.length, empty: !list.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } };
    };
    return {
      path,
      where: () => colRef(path, q),
      orderBy: (f, dir = 'asc') => colRef(path, { ...q, order: [f, dir] }),
      limit: (n) => colRef(path, { ...q, limit: n }),
      get: async () => run(),
      onSnapshot: (next) => { const l = () => next(run()); listeners.add(l); setTimeout(l, 150); return () => listeners.delete(l); },
      doc: (id = Math.random().toString(36).slice(2, 12)) => docRef(`${path}/${id}`),
      add: async (d) => { const r = docRef(`${path}/${Math.random().toString(36).slice(2, 12)}`); await r.set(d); return r; },
    };
  };
  const db = { doc: docRef, collection: (p) => colRef(p) };
  const user = {
    id: async () => 'u_dev', isOwner: async () => true, canEdit: async () => true, can: async () => true,
    me: async () => ({ id: 'u_dev', name: 'Sviluppo' }), profiles: async (ids) => Object.fromEntries(ids.map((i) => [i, { name: i === 'u_dev' ? 'Sviluppo' : 'Amico' }])),
  };
  // Stand-in for Claude: streams a canned answer. A message "PROPOSTA {json}" calls the page's first tool with that
  // JSON, as the model would, and "STRUMENTO name {json}" the tool with that name; a message "ERRORE" fails like a refused call. Prompts are kept in window.__prompts.
  window.__prompts = [];
  const sample = async (input, opts = {}) => {
    window.__prompts.push(input);
    if (opts.images?.length) {
      // Reading screenshots: one row per image, named after the file; every other call also reads the height.
      window.__photoCalls = (window.__photoCalls ?? 0) + 1;
      const h = window.__photoCalls % 2 === 0 ? '181' : '';
      const csv = ['Nome;Ruolo;Età;OVR;Altezza', ...[...opts.images].map((f) => `${f.name.replace(/\.\w+$/, '')};ATT;25;70;${h}`)].join('\n');
      const text = 'Ecco il CSV:\n```csv\n' + csv + '\n```';
      opts.onText?.({ text, delta: text });
      return { text, truncated: false };
    }
    const msg = String(input).split('NUOVO MESSAGGIO\n').pop();
    if (msg.includes('ERRORE')) throw { code: 'rate_limited', message: 'mock' };
    let text = `Risposta di prova: prompt di ${String(input).length} caratteri.`;
    const m = msg.match(/PROPOSTA (\{[\s\S]*\})/);
    if (m && opts.tools?.[0]) text += '\nEsito: ' + JSON.stringify(await opts.tools[0].execute(JSON.parse(m[1])));
    const t = msg.match(/STRUMENTO (\w+) (\{[\s\S]*\})/);
    const tool = t && opts.tools?.find((x) => x.name === t[1]);
    if (tool) text += '\nEsito: ' + JSON.stringify(await tool.execute(JSON.parse(t[2])));
    for (let i = 1; i <= 3; i++) {
      if (opts.signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
      await new Promise((r) => setTimeout(r, 120));
      opts.onText?.({ text: text.slice(0, Math.ceil((text.length * i) / 3)) });
    }
    return { text, truncated: false };
  };
  sample.limits = async () => ({ maxPromptBytes: 262144, images: { maxCount: 2, maxInputBytes: 20e6, mediaTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] }, tools: { maxCount: 16 } });
  window.claude = { use: async (name) => ({ db, user, sample })[name] ?? null };
})();
