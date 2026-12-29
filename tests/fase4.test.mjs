import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderShell, bindShell } from '../src/components/Shell.js';
import { changelog } from '../src/data/changelog.js';
import {
  localDateISO,
  localDayUtcBounds,
  nextCalendarDate,
  zonedMidnightToUtcIso,
} from '../supabase/functions/daily-workday-alerts/timezone.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ============================================================================
// Scoped ESM mock loader (solo para imports con ?fase4mock=<tag>)
// ============================================================================

const loaderSource = String.raw`
export async function resolve(specifier, context, nextResolve) {
  const parentUrl = context.parentURL || '';
  const parentMatch = parentUrl.match(/\?(fase4mock=[^&#]+)/);
  const ownMatch = specifier.match(/\?(fase4mock=[^&#]+)/);
  const activeTag = ownMatch ? ownMatch[1] : (parentMatch ? parentMatch[1] : null);

  if (activeTag && specifier.endsWith('.css')) {
    return { url: 'data:text/javascript,', shortCircuit: true };
  }

  const resolved = await nextResolve(specifier, context);
  if (!activeTag) return resolved;

  if (resolved.url.endsWith('/src/lib/supabase.js') || resolved.url.includes('/src/lib/supabase.js?')) {
    return { url: 'fase4-supabase://mock?' + activeTag, shortCircuit: true };
  }
  if (resolved.url.startsWith('file://') && !resolved.url.includes('node_modules') && !resolved.url.includes('?' + activeTag)) {
    const sep = resolved.url.includes('?') ? '&' : '?';
    return { url: resolved.url + sep + activeTag, shortCircuit: true };
  }
  return resolved;
}

export async function load(url, context, nextLoad) {
  if (url.startsWith('fase4-supabase://mock')) {
    const tag = new URL(url).searchParams.get('fase4mock') || 'default';
    return {
      format: 'module',
      shortCircuit: true,
      source: [
        'const getMock = () => globalThis.__FASE4_MOCKS__?.[' + JSON.stringify(tag) + '] || globalThis.__FASE4_MOCKS__?.default;',
        'export const hasSupabaseCredentials = true;',
        'export const isSupabaseConfigured = () => { const m = getMock(); return m?.isSupabaseConfigured ? Boolean(m.isSupabaseConfigured()) : true; };',
        'export const requireSupabase = () => { const m = getMock(); if (!m || !m.supabase) throw new Error("Supabase mock not configured"); return m.supabase; };',
        'export const supabase = new Proxy({}, { get(_t, prop) { const c = getMock()?.supabase; if (!c) return undefined; const v = c[prop]; return typeof v === "function" ? v.bind(c) : v; } });',
      ].join('\n'),
    };
  }
  return nextLoad(url, context);
}
`;

register(`data:text/javascript,${encodeURIComponent(loaderSource)}`, import.meta.url);

globalThis.__FASE4_MOCKS__ ||= {};

function setSupabaseMock(tag, impl) {
  globalThis.__FASE4_MOCKS__[tag] = impl;
  return () => {
    delete globalThis.__FASE4_MOCKS__[tag];
  };
}

function createQueryChain(resolver) {
  const state = {
    op: 'select',
    selectClause: null,
    payload: null,
    filters: [],
    orders: [],
    limitCount: null,
    singleMode: null,
  };
  const chain = {
    select(clause) {
      if (state.op === 'select') state.selectClause = clause;
      return chain;
    },
    insert(payload) {
      state.op = 'insert';
      state.payload = payload;
      return chain;
    },
    update(payload) {
      state.op = 'update';
      state.payload = payload;
      return chain;
    },
    delete() {
      state.op = 'delete';
      return chain;
    },
    eq(col, val) {
      state.filters.push({ fn: 'eq', col, val });
      return chain;
    },
    neq(col, val) {
      state.filters.push({ fn: 'neq', col, val });
      return chain;
    },
    is(col, val) {
      state.filters.push({ fn: 'is', col, val });
      return chain;
    },
    not(col, op, val) {
      state.filters.push({ fn: 'not', col, op, val });
      return chain;
    },
    in(col, val) {
      state.filters.push({ fn: 'in', col, val });
      return chain;
    },
    gte(col, val) {
      state.filters.push({ fn: 'gte', col, val });
      return chain;
    },
    lt(col, val) {
      state.filters.push({ fn: 'lt', col, val });
      return chain;
    },
    order(col, opts) {
      state.orders.push({ col, opts });
      return chain;
    },
    limit(n) {
      state.limitCount = n;
      return chain;
    },
    single() {
      state.singleMode = 'single';
      return chain;
    },
    maybeSingle() {
      state.singleMode = 'maybeSingle';
      return chain;
    },
    then(onFulfilled, onRejected) {
      return Promise.resolve().then(() => resolver({ ...state })).then(onFulfilled, onRejected);
    },
  };
  return chain;
}

function createClassList(initial = []) {
  const classes = new Set(initial);
  return {
    add(...items) { items.forEach((c) => classes.add(c)); },
    remove(...items) { items.forEach((c) => classes.delete(c)); },
    toggle(name, force) {
      if (force === undefined) {
        if (classes.has(name)) classes.delete(name);
        else classes.add(name);
        return classes.has(name);
      }
      if (force) classes.add(name);
      else classes.delete(name);
      return force;
    },
    contains(name) { return classes.has(name); },
    toString() { return Array.from(classes).join(' '); },
  };
}

function createMockElement(id = '', { tagName = 'DIV', classes = [], dataset = {}, parentElement = null } = {}) {
  const listeners = {};
  return {
    id,
    tagName,
    value: '',
    innerHTML: '',
    textContent: '',
    open: false,
    disabled: false,
    isConnected: true,
    dataset: { ...dataset },
    style: { setProperty() {} },
    options: [],
    children: [],
    parentElement,
    listeners,
    _attrs: {},
    classList: createClassList(classes),
    setAttribute(k, v) { this._attrs[k] = String(v); },
    getAttribute(k) { return this._attrs[k] ?? null; },
    removeAttribute(k) { delete this._attrs[k]; },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    removeEventListener(type, fn) {
      listeners[type] = (listeners[type] || []).filter((cb) => cb !== fn);
    },
    async dispatch(type, event = {}) {
      const ev = { preventDefault() {}, target: this, currentTarget: this, ...event };
      for (const fn of listeners[type] || []) {
        await fn(ev);
      }
    },
    closest(sel) {
      let cur = this;
      while (cur) {
        if (sel === 'a[data-route]' && cur.tagName === 'A' && cur.dataset?.route) return cur;
        cur = cur.parentElement ?? null;
      }
      return null;
    },
    matches(sel) {
      if (sel === 'a[data-route]') return this.tagName === 'A' && Boolean(this.dataset?.route);
      return false;
    },
    contains() { return false; },
    focus() {},
    showPopover() {},
    hidePopover() {},
    showModal() { this.open = true; },
    close() { this.open = false; },
    reset() {},
    appendChild(child) { this.children.push(child); return child; },
    append(...nodes) { this.children.push(...nodes); },
    remove() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
  };
}

async function listJsFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listJsFiles(full));
    } else if (entry.name.endsWith('.js')) {
      files.push(full);
    }
  }
  return files;
}

function extractMaterialIconsFromSource(src, filePath = '') {
  const icons = new Set();

  // 1. Literal or ternary inside <span ...material-symbols-outlined...>CONTENT</span>
  for (const match of src.matchAll(/class="[^"]*\bmaterial-symbols-outlined\b[^"]*"[^>]*>([\s\S]*?)<\/span>/g)) {
    const inner = match[1].trim();
    if (!inner.includes('${')) {
      if (/^[a-z0-9_]+$/.test(inner)) icons.add(inner);
    } else {
      for (const strMatch of inner.matchAll(/['"]([a-z0-9_]+)['"]/g)) {
        icons.add(strMatch[1]);
      }
    }
  }

  // 2. Helper calls icon('name', ...) in modules that define icon(...)
  if (/const\s+icon\s*=/.test(src)) {
    for (const match of src.matchAll(/(?<![.\w])icon\(([^)]+)\)/g)) {
      const firstArg = match[1].split(',')[0];
      for (const strMatch of firstArg.matchAll(/['"]([a-z0-9_]+)['"]/g)) {
        icons.add(strMatch[1]);
      }
    }
  }

  // 3. Object icon definitions: icon: 'name'
  for (const match of src.matchAll(/\bicon:\s*['"]([a-z0-9_]+)['"]/g)) {
    icons.add(match[1]);
  }

  // 4. Shell.js navigation arrays: ['symbol', 'Label', 'route']
  if (filePath.endsWith(path.join('components', 'Shell.js'))) {
    const navBlocks = src.match(/(?:navigation|supportNavigation|accountNavigation)\s*=\s*\[[\s\S]*?\];/g) || [];
    for (const block of navBlocks) {
      for (const match of block.matchAll(/\[\s*['"]([a-z0-9_]+)['"]\s*,\s*['"][^'"]+['"]\s*,\s*['"][a-z-]+['"]\s*\]/g)) {
        icons.add(match[1]);
      }
    }
  }

  return icons;
}

// ============================================================================
// 1. Workstream A — Estático, Google Fonts, Iconos, Favicon, Vite y Vercel
// ============================================================================

test('Workstream A: vune-tokens.css elimina @import de Google Fonts y preserva fuentes/iconos locales', async () => {
  const css = await readFile(path.join(ROOT_DIR, 'src/styles/vune-tokens.css'), 'utf8');
  assert.doesNotMatch(css, /@import\s+url\([^)]*fonts\.googleapis\.com/i);
  assert.match(css, /--font-sans:\s*'Inter'/);
  assert.match(css, /--font-display:\s*'Averia Gruesa Libre'/);
  assert.match(css, /--font-mono:\s*'JetBrains Mono'/);
  assert.match(css, /\.material-symbols-outlined\s*\{/);
});

test('Workstream A: index.html, changelog.html y public/favicon.svg configuran preconnect, favicon e icon_names', async () => {
  const [indexHtml, changelogHtml, faviconSvg] = await Promise.all([
    readFile(path.join(ROOT_DIR, 'index.html'), 'utf8'),
    readFile(path.join(ROOT_DIR, 'changelog.html'), 'utf8'),
    readFile(path.join(ROOT_DIR, 'public/favicon.svg'), 'utf8'),
  ]);

  assert.match(faviconSvg, /<svg[^>]*viewBox="0 0 102 110"/);
  assert.match(faviconSvg, /#32C8E1/i);

  for (const [name, html] of [['index.html', indexHtml], ['changelog.html', changelogHtml]]) {
    assert.match(html, /<link\s+rel="icon"\s+type="image\/svg\+xml"\s+href="\/favicon\.svg"\s*\/?>/, `${name} debe linkear /favicon.svg`);
    assert.match(html, /<link\s+rel="preconnect"\s+href="https:\/\/fonts\.googleapis\.com"\s*\/?>/, `${name} preconnect fonts.googleapis.com`);
    assert.match(html, /<link\s+rel="preconnect"\s+href="https:\/\/fonts\.gstatic\.com"\s+crossorigin\s*\/?>/, `${name} preconnect fonts.gstatic.com`);
    assert.match(html, /fonts\.googleapis\.com\/css2\?family=Averia\+Gruesa\+Libre&family=Inter:wght@400;500;600;700&family=JetBrains\+Mono:wght@400;500;600&display=swap/, `${name} link tipografías`);
    assert.match(html, /fonts\.googleapis\.com\/css2\?family=Material\+Symbols\+Outlined:opsz,wght,FILL,GRAD@24,400,0,0&icon_names=[^"&]+&display=swap/, `${name} link Material Symbols acotado`);

    const idxPreconnect = html.indexOf('https://fonts.googleapis.com');
    const idxScript = html.indexOf('<script type="module"');
    assert.ok(idxPreconnect > -1 && idxScript > idxPreconnect, `${name} preconnect debe anteceder al script`);
  }
});

test('Workstream A: escaneo automático de ligaduras material-symbols-outlined en src/ coincide 100% y en orden alfabético con index.html y changelog.html', async () => {
  const [indexHtml, changelogHtml, jsFiles] = await Promise.all([
    readFile(path.join(ROOT_DIR, 'index.html'), 'utf8'),
    readFile(path.join(ROOT_DIR, 'changelog.html'), 'utf8'),
    listJsFiles(path.join(ROOT_DIR, 'src')),
  ]);

  const indexIconParam = indexHtml.match(/Material\+Symbols\+Outlined:[^"]*?&icon_names=([^"&]+)/)?.[1] || '';
  const changelogIconParam = changelogHtml.match(/Material\+Symbols\+Outlined:[^"]*?&icon_names=([^"&]+)/)?.[1] || '';

  const indexIcons = indexIconParam.split(',').filter(Boolean);
  const changelogIcons = changelogIconParam.split(',').filter(Boolean);

  assert.equal(indexIcons.length, 51, 'index.html debe declarar exactamente 51 ligaduras');
  assert.deepEqual(indexIcons, [...new Set(indexIcons)].sort(), 'index.html icon_names debe estar ordenado alfabéticamente y sin duplicados');

  assert.equal(changelogIcons.length, 7, 'changelog.html debe declarar exactamente 7 ligaduras');
  assert.deepEqual(changelogIcons, [...new Set(changelogIcons)].sort(), 'changelog.html icon_names debe estar ordenado alfabéticamente y sin duplicados');

  const scannedAll = new Set();
  const scannedChangelog = new Set();
  for (const file of jsFiles) {
    const src = await readFile(file, 'utf8');
    const found = extractMaterialIconsFromSource(src, file);
    for (const iconName of found) scannedAll.add(iconName);
    if (
      file.endsWith(path.join('src', 'pages', 'Changelog.js'))
      || file.endsWith(path.join('src', 'changelog-main.js'))
      || file.endsWith(path.join('src', 'data', 'changelog.js'))
    ) {
      for (const iconName of found) scannedChangelog.add(iconName);
    }
  }

  const indexSet = new Set(indexIcons);
  const missingInIndex = [...scannedAll].filter((iconName) => !indexSet.has(iconName));
  assert.deepEqual(missingInIndex, [], `Faltan ligaduras en index.html icon_names: ${missingInIndex.join(', ')}`);

  const changelogSet = new Set(changelogIcons);
  const missingInChangelog = [...scannedChangelog].filter((iconName) => !changelogSet.has(iconName));
  assert.deepEqual(missingInChangelog, [], `Faltan ligaduras en changelog.html icon_names: ${missingInChangelog.join(', ')}`);
  assert.deepEqual([...scannedChangelog].sort(), changelogIcons);
});

test('Workstream A: vite.config.js separa @supabase/* en vendor-supabase sin romper chunks de rutas', async () => {
  const { default: viteConfig } = await import('../vite.config.js');
  const manualChunks = viteConfig?.build?.rollupOptions?.output?.manualChunks;
  assert.equal(typeof manualChunks, 'function');

  assert.equal(
    manualChunks('/Users/pergerroman/Documents/GitHub/ERP-vune/node_modules/@supabase/supabase-js/dist/index.mjs'),
    'vendor-supabase'
  );
  assert.equal(
    manualChunks('/Users/pergerroman/Documents/GitHub/ERP-vune/node_modules/@supabase/realtime-js/dist/main/index.js'),
    'vendor-supabase'
  );
  assert.equal(
    manualChunks('/Users/pergerroman/Documents/GitHub/ERP-vune/src/main.js'),
    undefined
  );
  assert.equal(
    manualChunks('/Users/pergerroman/Documents/GitHub/ERP-vune/src/pages/Inicio.js'),
    undefined
  );
});

test('Workstream A: vercel.json configura Cache-Control immutable para assets, overrides para logos y no-store para HTML sin alterar CSP ni headers de seguridad', async () => {
  const raw = await readFile(path.join(ROOT_DIR, 'vercel.json'), 'utf8');
  const config = JSON.parse(raw);

  assert.deepEqual(config.rewrites, [
    { source: '/changelog', destination: '/changelog.html' },
    { source: '/changelog/', destination: '/changelog.html' },
  ]);

  const rules = config.headers;
  const idxAssetsWildcard = rules.findIndex((r) => r.source === '/assets/(.*)');
  const idxLogoSvg = rules.findIndex((r) => r.source === '/assets/vune-logo.svg');
  const idxLogoPng = rules.findIndex((r) => r.source === '/assets/vune-logo-email.png');
  const idxRootHtml = rules.findIndex((r) => r.source === '/');
  const idxIndexHtml = rules.findIndex((r) => r.source === '/index.html');
  const idxChangelog = rules.findIndex((r) => r.source === '/changelog(.*)');
  const idxSecurityAll = rules.findIndex((r) => r.source === '/(.*)');

  assert.ok(idxAssetsWildcard >= 0);
  assert.ok(idxLogoSvg > idxAssetsWildcard, 'Override /assets/vune-logo.svg debe ir después de /assets/(.*)');
  assert.ok(idxLogoPng > idxAssetsWildcard, 'Override /assets/vune-logo-email.png debe ir después de /assets/(.*)');
  assert.ok(idxRootHtml >= 0 && idxIndexHtml >= 0 && idxChangelog >= 0 && idxSecurityAll >= 0);

  const getHeader = (rule, key) => rule.headers.find((h) => h.key.toLowerCase() === key.toLowerCase())?.value;

  assert.equal(getHeader(rules[idxAssetsWildcard], 'Cache-Control'), 'public, max-age=31536000, immutable');
  assert.equal(getHeader(rules[idxLogoSvg], 'Cache-Control'), 'public, max-age=86400, must-revalidate');
  assert.equal(getHeader(rules[idxLogoPng], 'Cache-Control'), 'public, max-age=86400, must-revalidate');
  assert.equal(getHeader(rules[idxRootHtml], 'Cache-Control'), 'no-store, max-age=0');
  assert.equal(getHeader(rules[idxIndexHtml], 'Cache-Control'), 'no-store, max-age=0');
  assert.equal(getHeader(rules[idxChangelog], 'Cache-Control'), 'no-store, max-age=0');
  assert.equal(getHeader(rules[idxChangelog], 'X-Robots-Tag'), 'noindex, nofollow');

  // Seguridad intacta en /(.*)
  assert.equal(getHeader(rules[idxSecurityAll], 'X-Frame-Options'), 'DENY');
  assert.equal(getHeader(rules[idxSecurityAll], 'X-Content-Type-Options'), 'nosniff');
  assert.match(getHeader(rules[idxSecurityAll], 'Content-Security-Policy') || '', /default-src 'self'; script-src 'self'/);
});

// ============================================================================
// 2. Workstream B — workspace.js, Shell.js intent & main.js carga progresiva
// ============================================================================

test('Workstream B: getDefaultTimeEntriesWindowStart cubre >= 90 días y 1° del mes anterior UTC', async () => {
  const { getDefaultTimeEntriesWindowStart } = await import('../src/services/workspace.js?fase4mock=ws-window');

  for (const iso of ['2026-12-29T18:00:00.000Z', '2026-03-31T12:00:00.000Z', '2026-01-05T03:00:00.000Z']) {
    const now = new Date(iso);
    const startIso = getDefaultTimeEntriesWindowStart(now);
    const startMs = Date.parse(startIso);
    assert.ok(Number.isFinite(startMs));
    assert.ok(startMs <= now.getTime() - 90 * 86400000, `${iso}: debe cubrir >= 90 días`);
    const firstPrevMonthMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1);
    assert.ok(startMs < firstPrevMonthMs, `${iso}: debe ser anterior al 1° del mes previo UTC`);
  }
});

test('Workstream B: ensureTimeEntriesLoaded coalesca llamadas concurrentes, deduplica por id y evita re-consultas si la ventana está cubierta', async () => {
  const tag = 'ws-entries';
  let queryCount = 0;
  const cleanup = setSupabaseMock(tag, {
    supabase: {
      from(table) {
        assert.equal(table, 'time_entries');
        queryCount += 1;
        return createQueryChain(async (q) => {
          await new Promise((r) => setTimeout(r, 15));
          const gte = q.filters.find((f) => f.fn === 'gte')?.val ?? null;
          const lt = q.filters.find((f) => f.fn === 'lt')?.val ?? null;
          return {
            data: [
              // Duplicado que NO debe pisar al registro local activo en curso
              { id: 'e-recent', task_id: 't1', project_id: 'p1', user_id: 'u1', started_at: '2026-12-29T10:00:00.000Z', ended_at: '2026-12-29T11:00:00.000Z', is_billable: true },
              { id: 'e-old-1', task_id: 't1', project_id: 'p1', user_id: 'u1', started_at: '2026-08-15T10:00:00.000Z', ended_at: '2026-08-15T12:00:00.000Z', is_billable: true, _gte: gte, _lt: lt },
            ],
            error: null,
          };
        });
      },
    },
  });

  try {
    const {
      recomputeWorkspaceState,
      ensureTimeEntriesLoaded,
    } = await import(`../src/services/workspace.js?fase4mock=${tag}`);

    const workspace = recomputeWorkspaceState({
      rawClients: [{ id: 'c1', name: 'Cliente' }],
      rawProjects: [{ id: 'p1', client_id: 'c1', name: 'Proyecto', deleted_at: null }],
      rawTasks: [{ id: 't1', project_id: 'p1', name: 'Tarea' }],
      rawEntries: [
        { id: 'e-recent', task_id: 't1', project_id: 'p1', user_id: 'u1', started_at: '2026-12-29T10:00:00.000Z', ended_at: null, is_billable: true },
      ],
      users: [{ id: 'u1', full_name: 'Román' }],
    });
    workspace._timeEntriesFrom = '2026-09-29T00:00:00.000Z';
    workspace._allTimeEntriesLoaded = false;

    // Ventana ya cubierta -> 0 queries
    const covered = await ensureTimeEntriesLoaded(workspace, { requiredFromIso: '2026-10-15T00:00:00.000Z' });
    assert.equal(covered, false);
    assert.equal(queryCount, 0);

    // Dos llamadas concurrentes para 2026-08-01 -> coalescidas en 1 query
    const [res1, res2] = await Promise.all([
      ensureTimeEntriesLoaded(workspace, { requiredFromIso: '2026-08-01T00:00:00.000Z' }),
      ensureTimeEntriesLoaded(workspace, { requiredFromIso: '2026-08-10T00:00:00.000Z' }),
    ]);
    assert.equal(res1, true);
    assert.equal(res2, true);
    assert.equal(queryCount, 1);
    assert.equal(workspace._timeEntriesFrom, '2026-08-01T00:00:00.000Z');
    assert.equal(workspace._allTimeEntriesLoaded, false);

    // Deduplicado por id y preservación del registro local en curso (ended_at: null)
    const ids = workspace.timeEntries.map((e) => e.id);
    assert.deepEqual(ids, ['e-recent', 'e-old-1']);
    assert.equal(workspace._raw.entries.find((e) => e.id === 'e-recent')?.ended_at, null);

    // Segunda llamada cubierta por 2026-08-01 -> 0 queries
    const coveredAfter = await ensureTimeEntriesLoaded(workspace, { requiredFromIso: '2026-08-05T00:00:00.000Z' });
    assert.equal(coveredAfter, false);
    assert.equal(queryCount, 1);

    // Carga full -> actualiza flag _allTimeEntriesLoaded y evita llamadas posteriores
    await ensureTimeEntriesLoaded(workspace, { full: true });
    assert.equal(queryCount, 2);
    assert.equal(workspace._allTimeEntriesLoaded, true);
    assert.equal(workspace._timeEntriesFrom, null);
    assert.equal(await ensureTimeEntriesLoaded(workspace, { requiredFromIso: '2025-01-01T00:00:00.000Z' }), false);
    assert.equal(queryCount, 2);
  } finally {
    cleanup();
  }
});

test('Workstream B: ensureTrashedProjectsLoaded coalesca llamadas concurrentes y actualiza workspace.trashedProjects', async () => {
  const tag = 'ws-trash';
  let trashCalls = 0;
  const cleanup = setSupabaseMock(tag, {
    supabase: {
      from(table) {
        assert.equal(table, 'projects');
        trashCalls += 1;
        return createQueryChain(async () => {
          await new Promise((r) => setTimeout(r, 15));
          return {
            data: [
              { id: 'p-trash-1', client_id: 'c1', name: 'Viejo', deleted_at: '2026-12-10T10:00:00Z', tasks: [{ id: 't1', status: 'done', is_stage: false }] },
            ],
            error: null,
          };
        });
      },
    },
  });

  try {
    const {
      recomputeWorkspaceState,
      ensureTrashedProjectsLoaded,
    } = await import(`../src/services/workspace.js?fase4mock=${tag}`);

    const workspace = recomputeWorkspaceState({
      rawClients: [{ id: 'c1', name: 'Cliente' }],
      rawProjects: [],
      rawTrashedProjects: [],
      rawTasks: [],
      rawEntries: [],
      users: [],
    });
    workspace._trashedProjectsLoaded = false;

    const [a, b] = await Promise.all([
      ensureTrashedProjectsLoaded(workspace),
      ensureTrashedProjectsLoaded(workspace),
    ]);
    assert.equal(a, true);
    assert.equal(b, true);
    assert.equal(trashCalls, 1);
    assert.equal(workspace._trashedProjectsLoaded, true);
    assert.deepEqual(workspace.trashedProjects.map((p) => p.id), ['p-trash-1']);

    assert.equal(await ensureTrashedProjectsLoaded(workspace), false);
    assert.equal(trashCalls, 1);
  } finally {
    cleanup();
  }
});

test('Workstream B: Shell.js bindShell dispara onRouteIntent(route) en mouseover, focusin y touchstart delegados', async () => {
  const prevDoc = globalThis.document;
  const sidebar = createMockElement('app-sidebar', { tagName: 'ASIDE' });
  const linkProyectos = createMockElement('', { tagName: 'A', dataset: { route: 'proyectos' }, parentElement: sidebar });
  const spanLabel = createMockElement('', { tagName: 'SPAN', parentElement: linkProyectos });
  const linkClientes = createMockElement('', { tagName: 'A', dataset: { route: 'clientes' }, parentElement: sidebar });
  const linkPresupuestos = createMockElement('', { tagName: 'A', dataset: { route: 'presupuestos' }, parentElement: sidebar });

  const intents = [];
  try {
    globalThis.document = {
      querySelector: (sel) => (sel === '#app-sidebar' ? sidebar : null),
      querySelectorAll: () => [],
      addEventListener() {},
      removeEventListener() {},
    };

    // Verificar que renderShell incluye data-route en links del sidebar
    const html = renderShell('<p>ok</p>', { route: 'inicio', profile: { id: 'u1', role: 'admin', full_name: 'Román' } });
    assert.match(html, /data-route="proyectos"/);
    assert.match(html, /data-route="ticketera"/);

    bindShell({
      onRouteIntent: (route) => intents.push(route),
    });

    assert.ok(sidebar.listeners.mouseover?.length, 'Debe escuchar mouseover delegado');
    assert.ok(sidebar.listeners.focusin?.length, 'Debe escuchar focusin delegado');
    assert.ok(sidebar.listeners.touchstart?.length, 'Debe escuchar touchstart delegado');
    assert.equal(sidebar.listeners.mouseenter, undefined, 'No debe usar mouseenter porque no burbujea');
    assert.equal(sidebar.listeners.pointerenter, undefined, 'No debe usar pointerenter porque no burbujea');

    // mouseover desde nodo hijo interno del link
    await sidebar.dispatch('mouseover', { target: spanLabel });
    // Repetido en misma ruta se deduplica
    await sidebar.dispatch('focusin', { target: linkProyectos });
    // Cambio de ruta via focusin
    await sidebar.dispatch('focusin', { target: linkClientes });
    // Cambio de ruta via touchstart
    await sidebar.dispatch('touchstart', { target: linkPresupuestos });

    assert.deepEqual(intents, ['proyectos', 'clientes', 'presupuestos']);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('Workstream B: src/main.js runtime — carga progresiva en #inicio, coalescencia en navegación, prefetch por rol, Realtime y sessionEpoch', async () => {
  const tag = 'main-runtime-1';
  const prevGlobals = {
    window: globalThis.window,
    document: globalThis.document,
    localStorage: globalThis.localStorage,
    sessionStorage: globalThis.sessionStorage,
    CSS: globalThis.CSS,
    requestAnimationFrame: globalThis.requestAnimationFrame,
  };

  const queryCalls = [];
  const rpcCalls = [];
  let realtimeStatusCallback = null;
  let realtimeChangeCallback = null;
  let delayedQuotesResolve = null;
  let quotesMode = 'normal';

  const scheduledTimers = new Map();
  let nextTimerId = 1;
  let idlePrefetchIds = [];
  let cancelledTimerIds = [];

  const appEl = createMockElement('app');
  const pageContentEl = createMockElement('page-content');
  const sidebarEl = createMockElement('app-sidebar', { tagName: 'ASIDE' });
  const feedbackEl = createMockElement('app-feedback');
  const onboardingHostEl = createMockElement('onboarding-host');

  const windowListeners = {};
  const mockLocation = { hash: '#inicio' };
  const store = new Map();

  const cleanup = setSupabaseMock(tag, {
    isSupabaseConfigured: () => true,
    supabase: {
      auth: {
        async getSession() {
          return {
            data: {
              session: {
                user: { id: 'u-des', email: 'luana@estudiovune.com', email_confirmed_at: '2026-01-01T00:00:00Z' },
                access_token: 'tok-1',
              },
            },
          };
        },
        onAuthStateChange() {
          return { data: { subscription: { unsubscribe() {} } } };
        },
        async signOut() {},
      },
      realtime: {
        setAuth() {},
      },
      channel() {
        const ch = {
          on(_eventType, filter, cb) {
            if (filter?.table) {
              (realtimeChangeCallback ||= {})[filter.table] = cb;
            }
            return ch;
          },
          subscribe(cb) {
            realtimeStatusCallback = cb;
            return ch;
          },
        };
        return ch;
      },
      async removeChannel() {},
      async rpc(fnName, params) {
        rpcCalls.push({ fnName, params });
        return { data: [], error: null };
      },
      from(table) {
        return createQueryChain(async (q) => {
          queryCalls.push({ table, ...q });
          if (table === 'profiles') {
            if (q.singleMode) {
              return {
                data: {
                  id: 'u-des',
                  full_name: 'Luana',
                  role: 'designer',
                  timezone: 'America/Argentina/Buenos_Aires',
                  time_format: '24h',
                  onboarding_completed_at: '2026-12-01T00:00:00Z',
                },
                error: null,
              };
            }
            return { data: [{ id: 'u-des', full_name: 'Luana', role: 'designer' }], error: null };
          }
          if (table === 'background_colors') {
            return { data: [{ id: 'bg1', hex_color: '#32C8E1', text_color: '#1E1E1E' }], error: null };
          }
          if (table === 'user_kpis') {
            return {
              data: [{ id: 'kpi-1', metric_key: 'hours_total', is_active: true, filters_json: { period: 'week' } }],
              error: null,
            };
          }
          if (table === 'time_entries' && q.limitCount === 1) {
            return { data: null, error: null };
          }
          if (table === 'app_settings') {
            return { data: { value_json: { rate: 1200 } }, error: null };
          }
          if (table === 'quotes' && quotesMode === 'slow') {
            return await new Promise((resolve) => {
              delayedQuotesResolve = () => resolve({ data: [{ id: 'q-stale', quote_number: 'PRES-2026-9999' }], error: null });
            });
          }
          return { data: [], error: null };
        });
      },
    },
  });

  try {
    globalThis.localStorage = {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    };
    globalThis.sessionStorage = {
      getItem: () => null,
      setItem() {},
      removeItem() {},
    };
    globalThis.CSS = { escape: (s) => String(s) };
    globalThis.requestAnimationFrame = () => 1;
    globalThis.document = {
      activeElement: null,
      title: '',
      documentElement: { style: { setProperty() {} } },
      querySelector: (sel) => ({
        '#app': appEl,
        '#page-content': pageContentEl,
        '#app-sidebar': sidebarEl,
        '#app-feedback': feedbackEl,
        '#onboarding-host': onboardingHostEl,
      }[sel] || null),
      querySelectorAll: () => [],
      createElement: (tag) => createMockElement('', { tagName: String(tag).toUpperCase() }),
      addEventListener() {},
      removeEventListener() {},
    };
    globalThis.window = {
      location: mockLocation,
      history: {
        replaceState(_s, _t, url) {
          mockLocation.hash = url;
        },
      },
      scrollX: 0,
      scrollY: 0,
      scrollTo() {},
      addEventListener(type, fn) { (windowListeners[type] ||= []).push(fn); },
      removeEventListener() {},
      setTimeout(fn, ms) {
        const id = nextTimerId++;
        scheduledTimers.set(id, { fn, ms });
        return id;
      },
      clearTimeout(id) {
        cancelledTimerIds.push(id);
        scheduledTimers.delete(id);
      },
      setInterval() { return 9999; },
      clearInterval() {},
      requestIdleCallback(fn) {
        const id = nextTimerId++;
        idlePrefetchIds.push(id);
        scheduledTimers.set(id, { fn, idle: true });
        return id;
      },
      cancelIdleCallback(id) {
        cancelledTimerIds.push(id);
        scheduledTimers.delete(id);
      },
    };

    await import(`../src/main.js?fase4mock=${tag}`);
    // Esperar que terminen Oleada 1 + Oleada 2 + import dinámico de Inicio.js
    for (let i = 0; i < 8; i += 1) {
      await new Promise((r) => setTimeout(r, 15));
    }

  const queriedTables = queryCalls.map((c) => c.table);
    assert.ok(queriedTables.includes('background_colors'), 'Wave 2 debe incluir listBackgroundColors()');
    assert.ok(queriedTables.includes('user_kpis'));

    // Diferimiento en #inicio: NO debe consultar audit_logs, quotes, tickets, documents, user_emails ni trashedProjects
    assert.equal(queriedTables.includes('audit_logs'), false, '#inicio no debe consultar audit_logs');
    assert.equal(queriedTables.includes('quotes'), false, '#inicio sin KPI quotes_conversion no debe consultar quotes');
    assert.equal(queriedTables.includes('tickets'), false, '#inicio no debe consultar tickets');
    assert.equal(queriedTables.includes('documents'), false, '#inicio no debe consultar documents');
    assert.equal(queriedTables.includes('user_emails'), false, '#inicio no debe consultar user_emails');
    const trashedProjQuery = queryCalls.find((c) => c.table === 'projects' && c.filters.some((f) => f.fn === 'not' && f.col === 'deleted_at'));
    assert.equal(Boolean(trashedProjQuery), false, '#inicio no debe consultar trashedProjects');

    // time_entries inicial en #inicio debe estar acotado por ventana temporal (.gte('started_at', ...))
    const initialTimeEntriesQuery = queryCalls.find((c) => c.table === 'time_entries' && c.limitCount !== 1);
    assert.ok(initialTimeEntriesQuery?.filters.some((f) => f.fn === 'gte' && f.col === 'started_at'), 'time_entries inicial debe acotarse con gte(started_at)');

    // Idle prefetch programado
    assert.equal(idlePrefetchIds.length, 1, 'Debe programarse una única tarea idle post-#inicio');

    // Evento Realtime sobre tickets / ticket_comments mientras !ticketsLoaded no debe disparar getTicketById
    realtimeChangeCallback?.tickets?.({ eventType: 'INSERT', new: { id: 'tk-rt-1', ticket_code: 'TIQ-0999' }, old: {} });
    realtimeChangeCallback?.ticket_comments?.({ eventType: 'INSERT', new: { id: 'cm-rt-1', ticket_id: 'tk-rt-1' }, old: {} });
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(queryCalls.filter((c) => c.table === 'tickets').length, 0, 'Realtime no debe consultar tickets si !ticketsLoaded');

    // Prefetch onRouteIntent hacia #configuracion siendo designer: NO debe consultar audit_logs
    const configLink = createMockElement('', { tagName: 'A', dataset: { route: 'configuracion' }, parentElement: sidebarEl });
    await sidebarEl.dispatch('mouseover', { target: configLink });
    for (let i = 0; i < 4; i += 1) await new Promise((r) => setTimeout(r, 10));
    assert.equal(queryCalls.some((c) => c.table === 'audit_logs'), false, 'prefetchRoute debe respetar canQueryAuditLogs(profile)');
    assert.equal(queryCalls.filter((c) => c.table === 'quotes').length, 1, 'prefetchRoute(configuracion) precarga quotes');

    // Navegación hashchange a #presupuestos reutiliza quotesLoaded (0 queries extra de quotes)
    const quotesBeforeNav = queryCalls.filter((c) => c.table === 'quotes').length;
    mockLocation.hash = '#presupuestos';
    for (const fn of windowListeners.hashchange || []) await fn();
    assert.equal(queryCalls.filter((c) => c.table === 'quotes').length, quotesBeforeNav, 'handleHashChange debe respetar quotesLoaded');

    // Reconexión Realtime: solo refresca dominios ya cargados (quotes=true, tickets=false, facturacion=false)
    const ticketsBeforeReconnect = queryCalls.filter((c) => c.table === 'tickets').length;
    const docsBeforeReconnect = queryCalls.filter((c) => c.table === 'documents').length;
    const quotesBeforeReconnect = queryCalls.filter((c) => c.table === 'quotes').length;
    assert.equal(typeof realtimeStatusCallback, 'function');
    realtimeStatusCallback('CHANNEL_ERROR');
    realtimeStatusCallback('SUBSCRIBED');
    for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 10));
    assert.ok(queryCalls.filter((c) => c.table === 'quotes').length > quotesBeforeReconnect, 'Reconexión refresca quotesLoaded');
    assert.equal(queryCalls.filter((c) => c.table === 'tickets').length, ticketsBeforeReconnect, 'Reconexión NO carga tickets si !ticketsLoaded');
    assert.equal(queryCalls.filter((c) => c.table === 'documents').length, docsBeforeReconnect, 'Reconexión NO carga documents si !facturacionDataLoaded');

    // Navegar a #ticketera por primera vez -> 1 query de tickets
    mockLocation.hash = '#ticketera';
    for (const fn of windowListeners.hashchange || []) await fn();
    for (let i = 0; i < 4; i += 1) await new Promise((r) => setTimeout(r, 10));
    assert.equal(queryCalls.filter((c) => c.table === 'tickets').length, 1);
  } finally {
    cleanup();
    Object.assign(globalThis, prevGlobals);
  }
});

test('Workstream B: src/main.js runtime — KPI period=all dispara full time_entries post-Wave-2 y sessionEpoch descarta promesas viejas tras resetShellSession', async () => {
  const tag = 'main-runtime-2';
  const prevGlobals = {
    window: globalThis.window,
    document: globalThis.document,
    localStorage: globalThis.localStorage,
    sessionStorage: globalThis.sessionStorage,
    CSS: globalThis.CSS,
    requestAnimationFrame: globalThis.requestAnimationFrame,
  };

  const queryCalls = [];
  let authListener = null;
  let resolveSlowTickets = null;
  let idleCancelled = false;

  const appEl = createMockElement('app');
  const pageContentEl = createMockElement('page-content');
  const sidebarEl = createMockElement('app-sidebar', { tagName: 'ASIDE' });
  const feedbackEl = createMockElement('app-feedback');
  const onboardingHostEl = createMockElement('onboarding-host');
  const mockLocation = { hash: '#inicio' };
  const windowListeners = {};
  const nativeSetTimeout = globalThis.setTimeout;
  const nativeClearTimeout = globalThis.clearTimeout;

  const cleanup = setSupabaseMock(tag, {
    isSupabaseConfigured: () => true,
    supabase: {
      auth: {
        async getSession() {
          return {
            data: {
              session: {
                user: { id: 'u-adm', email: 'roman@estudiovune.com', email_confirmed_at: '2026-01-01T00:00:00Z' },
                access_token: 'tok-adm',
              },
            },
          };
        },
        onAuthStateChange(cb) {
          authListener = cb;
          return { data: { subscription: { unsubscribe() {} } } };
        },
        async signOut() {},
      },
      realtime: { setAuth() {} },
      channel() {
        const ch = { on() { return ch; }, subscribe() { return ch; } };
        return ch;
      },
      async removeChannel() {},
      from(table) {
        return createQueryChain(async (q) => {
          queryCalls.push({ table, ...q });
          if (table === 'profiles') {
            if (q.singleMode) {
              return {
                data: {
                  id: 'u-adm',
                  full_name: 'Román',
                  role: 'admin',
                  timezone: 'America/Argentina/Buenos_Aires',
                  onboarding_completed_at: '2026-12-01T00:00:00Z',
                },
                error: null,
              };
            }
            return { data: [{ id: 'u-adm', full_name: 'Román', role: 'admin' }], error: null };
          }
          if (table === 'user_kpis') {
            return {
              data: [{ id: 'kpi-all', metric_key: 'hours_total', is_active: true, filters_json: { period: 'all' } }],
              error: null,
            };
          }
          if (table === 'time_entries' && q.limitCount === 1) {
            return { data: null, error: null };
          }
          if (table === 'tickets') {
            return await new Promise((resolve) => {
              resolveSlowTickets = () => resolve({ data: [{ id: 'tk-stale', ticket_code: 'TIQ-9999' }], error: null });
            });
          }
          return { data: [], error: null };
        });
      },
    },
  });

  try {
    globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
    globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
    globalThis.CSS = { escape: (s) => String(s) };
    globalThis.requestAnimationFrame = () => 1;
    globalThis.document = {
      activeElement: null,
      title: '',
      documentElement: { style: { setProperty() {} } },
      querySelector: (sel) => ({
        '#app': appEl,
        '#page-content': pageContentEl,
        '#app-sidebar': sidebarEl,
        '#app-feedback': feedbackEl,
        '#onboarding-host': onboardingHostEl,
      }[sel] || null),
      querySelectorAll: () => [],
      createElement: (tag) => createMockElement('', { tagName: String(tag).toUpperCase() }),
      addEventListener() {},
      removeEventListener() {},
    };
    globalThis.window = {
      location: mockLocation,
      history: { replaceState(_s, _t, url) { mockLocation.hash = url; } },
      scrollX: 0,
      scrollY: 0,
      scrollTo() {},
      addEventListener(type, fn) { (windowListeners[type] ||= []).push(fn); },
      removeEventListener() {},
      setTimeout: (fn, ms) => nativeSetTimeout(fn, ms),
      clearTimeout: (id) => nativeClearTimeout(id),
      setInterval: () => 9999,
      clearInterval() {},
      requestIdleCallback: () => 4242,
      cancelIdleCallback(id) {
        if (id === 4242) idleCancelled = true;
      },
    };

    await import(`../src/main.js?fase4mock=${tag}`);
    for (let i = 0; i < 8; i += 1) {
      await new Promise((r) => nativeSetTimeout(r, 15));
    }

    // Con KPI period='all', debe disparar una segunda consulta a time_entries sin .gte('started_at') pero con .lt('started_at', windowStart)
    const timeEntriesQueries = queryCalls.filter((c) => c.table === 'time_entries' && c.limitCount !== 1);
    assert.ok(timeEntriesQueries.length >= 2, 'KPI period=all debe disparar carga histórica completa de time_entries');
    const backfillQuery = timeEntriesQueries[1];
    assert.equal(backfillQuery.filters.some((f) => f.fn === 'gte'), false, 'Backfill full no debe enviar gte');
    assert.equal(backfillQuery.filters.some((f) => f.fn === 'lt' && f.col === 'started_at'), true, 'Backfill full acota to=windowStart');

    // Disparar carga lenta de ticketera via hashchange y luego SIGNED_OUT antes de resolver
    mockLocation.hash = '#ticketera';
    const navPromise = Promise.all((windowListeners.hashchange || []).map((fn) => fn()));
    for (let i = 0; i < 3; i += 1) await new Promise((r) => nativeSetTimeout(r, 10));
    assert.equal(typeof resolveSlowTickets, 'function', 'tickets query debe estar en vuelo');

    // SIGNED_OUT ejecuta resetShellSession() (incrementa sessionEpoch y cancela idle prefetch)
    authListener('SIGNED_OUT', null);
    await new Promise((r) => nativeSetTimeout(r, 10));
    assert.equal(idleCancelled, true, 'resetShellSession() debe cancelar el idlePrefetchHandle');

    // Resolver la promesa obsoleta después de SIGNED_OUT: no debe lanzar ni volver a montar el shell
    resolveSlowTickets();
    await navPromise;
    await new Promise((r) => nativeSetTimeout(r, 10));
    assert.equal(mockLocation.hash, '#login', 'La sesión cerrada permanece en #login sin re-renderizar con datos viejos');
  } finally {
    cleanup();
    Object.assign(globalThis, prevGlobals);
  }
});

test('Workstream B: src/main.js regresión — establishSession -> SIGNED_OUT -> establishSession mismo usuario no se bloquea ni pisa sessionLoadingEpoch', async () => {
  const tag = 'main-runtime-race';
  const prevGlobals = {
    window: globalThis.window,
    document: globalThis.document,
    localStorage: globalThis.localStorage,
    sessionStorage: globalThis.sessionStorage,
    CSS: globalThis.CSS,
    requestAnimationFrame: globalThis.requestAnimationFrame,
  };

  let authListener = null;
  let profileCallCount = 0;
  let resolveStaleProfile = null;
  const appEl = createMockElement('app');
  const pageContentEl = createMockElement('page-content');
  const sidebarEl = createMockElement('app-sidebar', { tagName: 'ASIDE' });
  const feedbackEl = createMockElement('app-feedback');
  const onboardingHostEl = createMockElement('onboarding-host');
  const mockLocation = { hash: '#inicio' };
  const nativeSetTimeout = globalThis.setTimeout;
  const nativeClearTimeout = globalThis.clearTimeout;

  const sameUserSession = (token) => ({
    user: { id: 'u-race', email: 'roman@estudiovune.com', email_confirmed_at: '2026-01-01T00:00:00Z' },
    access_token: token,
  });

  const cleanup = setSupabaseMock(tag, {
    isSupabaseConfigured: () => true,
    supabase: {
      auth: {
        async getSession() {
          return { data: { session: sameUserSession('tok-1') } };
        },
        onAuthStateChange(cb) {
          authListener = cb;
          return { data: { subscription: { unsubscribe() {} } } };
        },
        async signOut() {},
      },
      realtime: { setAuth() {} },
      channel() {
        const ch = { on() { return ch; }, subscribe() { return ch; } };
        return ch;
      },
      async removeChannel() {},
      from(table) {
        return createQueryChain(async (q) => {
          if (table === 'profiles') {
            if (q.singleMode) {
              profileCallCount += 1;
              if (profileCallCount === 1) {
                return await new Promise((resolve) => {
                  resolveStaleProfile = () => resolve({
                    data: {
                      id: 'u-race',
                      full_name: 'Usuario Obsoleto',
                      role: 'admin',
                      timezone: 'America/Argentina/Buenos_Aires',
                      onboarding_completed_at: '2026-12-01T00:00:00Z',
                    },
                    error: null,
                  });
                });
              }
              return {
                data: {
                  id: 'u-race',
                  full_name: 'Usuario Vigente',
                  role: 'admin',
                  timezone: 'America/Argentina/Buenos_Aires',
                  onboarding_completed_at: '2026-12-01T00:00:00Z',
                },
                error: null,
              };
            }
            return { data: [{ id: 'u-race', full_name: 'Usuario Vigente', role: 'admin' }], error: null };
          }
          if (table === 'time_entries' && q.limitCount === 1) return { data: null, error: null };
          return { data: [], error: null };
        });
      },
    },
  });

  try {
    globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
    globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
    globalThis.CSS = { escape: (s) => String(s) };
    globalThis.requestAnimationFrame = () => 1;
    globalThis.document = {
      activeElement: null,
      title: '',
      documentElement: { style: { setProperty() {} } },
      querySelector: (sel) => ({
        '#app': appEl,
        '#page-content': pageContentEl,
        '#app-sidebar': sidebarEl,
        '#app-feedback': feedbackEl,
        '#onboarding-host': onboardingHostEl,
      }[sel] || null),
      querySelectorAll: () => [],
      createElement: (tagName) => createMockElement('', { tagName: String(tagName).toUpperCase() }),
      addEventListener() {},
      removeEventListener() {},
    };
    globalThis.window = {
      location: mockLocation,
      history: { replaceState(_s, _t, url) { mockLocation.hash = url; } },
      scrollX: 0,
      scrollY: 0,
      scrollTo() {},
      addEventListener() {},
      removeEventListener() {},
      setTimeout: (fn, ms) => nativeSetTimeout(fn, ms),
      clearTimeout: (id) => nativeClearTimeout(id),
      setInterval: () => 9999,
      clearInterval() {},
      requestIdleCallback: () => 9998,
      cancelIdleCallback() {},
    };

    await import(`../src/main.js?fase4mock=${tag}`);
    for (let i = 0; i < 3; i += 1) await new Promise((r) => nativeSetTimeout(r, 10));
    assert.equal(profileCallCount, 1);
    assert.equal(typeof resolveStaleProfile, 'function', 'La primera llamada getInternalProfile debe estar en vuelo');

    // SIGNED_OUT limpia sessionLoadingFor / sessionLoadingEpoch mientras la llamada #1 sigue pendiente
    authListener('SIGNED_OUT', null);
    await new Promise((r) => nativeSetTimeout(r, 15));

    // Re-login inmediato del MISMO usuario no debe quedar bloqueado por sessionLoadingFor
    authListener('SIGNED_IN', sameUserSession('tok-2'));
    for (let i = 0; i < 8; i += 1) await new Promise((r) => nativeSetTimeout(r, 15));
    assert.equal(profileCallCount, 2, 'El re-login del mismo usuario tras SIGNED_OUT debe iniciar nueva carga');
    assert.match(appEl.innerHTML, /Usuario Vigente/, 'La sesión vigente debe montarse con su perfil');

    // Resolver la promesa obsoleta #1: no debe pisar la sesión vigente ni lanzar
    resolveStaleProfile();
    await new Promise((r) => nativeSetTimeout(r, 20));
    assert.match(appEl.innerHTML, /Usuario Vigente/);
    assert.doesNotMatch(appEl.innerHTML, /Usuario Obsoleto/);
  } finally {
    cleanup();
    Object.assign(globalThis, prevGlobals);
  }
});

test('Workstream B: guardas estructurales de src/main.js (Wave 2, onCreateProject batch, Realtime y showNotifications)', async () => {
  const mainSrc = await readFile(path.join(ROOT_DIR, 'src/main.js'), 'utf8');

  // Wave 2 incluye listBackgroundColors y defaults antes de Wave 2
  const estFn = mainSrc.match(/async function establishSession\([\s\S]*?\n\}/)?.[0] || '';
  assert.ok(estFn.length > 0);
  assert.match(estFn, /backgroundColors\s*=\s*\[\.\.\.DEFAULT_BACKGROUND_COLORS\]/);
  assert.match(estFn, /listBackgroundColors\(\)\.catch/);
  assert.match(estFn, /fullHistoryOnInit\s*=\s*\['proyectos',\s*'clientes',\s*'configuracion'\]\.includes\(initialRoute\)/);
  assert.match(estFn, /!kpi\.filters_json\?\.period\s*\|\|\s*kpi\.filters_json\.period\s*===\s*'all'/);

  // Realtime guards para quotesLoaded y ticketsLoaded
  const rtFn = mainSrc.match(/function handleRealtimeTableChange\(change\)[\s\S]*?\n\}/)?.[0] || '';
  assert.ok(rtFn.length > 0);
  assert.match(rtFn, /table === 'quotes'[\s\S]*?if \(quotesLoaded\)/);
  assert.match(rtFn, /table === 'tickets'[\s\S]*?if \(ticketsLoaded\)/);
  assert.match(rtFn, /table === 'ticket_comments'[\s\S]*?if \(ticketsLoaded\)/);
  assert.match(rtFn, /table === 'documents'[\s\S]*?if \(facturacionDataLoaded\)/);

  // onCreateProject usa createTasksBatch (2 llamadas max) emparejando por sort_order
  const createProjBlock = mainSrc.match(/onCreateProject:\s*async\s*\(input\)\s*=>\s*\{[\s\S]*?\n\s{6}\},/)?.[0] || '';
  assert.ok(createProjBlock.length > 0);
  assert.equal((createProjBlock.match(/createTasksBatch\(/g) || []).length, 2);
  assert.match(createProjBlock, /motherBySortOrder\.set\(Number\(mother\.sort_order\),\s*mother\)/);
  assert.doesNotMatch(createProjBlock, /await createTask\(/);

  // showNotifications usa ensureTicketsLoaded()
  const notifFn = mainSrc.match(/async function showNotifications\(panel\)[\s\S]*?\n\}/)?.[0] || '';
  assert.match(notifFn, /Promise\.all\(\[\s*listNotifications\(\{\s*unreadOnly:\s*false\s*\}\),\s*ensureTicketsLoaded\(\)/);
});

// ============================================================================
// 3. Workstream C — Servicios, Facturación, Batch, Migración 029 y Edge Function
// ============================================================================

test('Workstream C: loadFacturacionProfitabilities hace 1 RPC p_project_id:null, filtra activos y retorna {} si activeProjects=0 sin llamar rpc', async () => {
  const tag = 'fact-rpc';
  const rpcCalls = [];
  let configured = true;
  let nextRpcResult = {
    data: [
      { project_id: 'p-act-1', total_hours: 10 },
      { project_id: 'p-trash', total_hours: 99 },
      { project_id: 'p-other', total_hours: 5 },
    ],
    error: null,
  };

  const cleanup = setSupabaseMock(tag, {
    isSupabaseConfigured: () => configured,
    supabase: {
      async rpc(fnName, params) {
        rpcCalls.push({ fnName, params });
        if (nextRpcResult instanceof Error) throw nextRpcResult;
        return nextRpcResult;
      },
    },
  });

  try {
    const { loadFacturacionProfitabilities } = await import(`../src/pages/FacturacionReportes.js?fase4mock=${tag}`);

    // 1. Lista vacía o solo en papelera -> {} sin RPC
    assert.deepEqual(await loadFacturacionProfitabilities([]), {});
    assert.deepEqual(
      await loadFacturacionProfitabilities([{ id: 'p-trash', deleted_at: '2026-12-01T00:00:00Z' }]),
      {}
    );
    assert.equal(rpcCalls.length, 0);

    // 2. Desconectado -> {} sin RPC
    configured = false;
    assert.deepEqual(
      await loadFacturacionProfitabilities([{ id: 'p-act-1', deleted_at: null }]),
      {}
    );
    assert.equal(rpcCalls.length, 0);

    // 3. Con proyectos activos -> 1 sola RPC { p_project_id: null } filtrada a activos
    configured = true;
    const result = await loadFacturacionProfitabilities([
      { id: 'p-act-1', deleted_at: null },
      { id: 'p-trash', deleted_at: '2026-12-01T00:00:00Z' },
    ]);
    assert.equal(rpcCalls.length, 1);
    assert.deepEqual(rpcCalls[0], { fnName: 'get_project_profitability', params: { p_project_id: null } });
    assert.deepEqual(result, { 'p-act-1': { project_id: 'p-act-1', total_hours: 10 } });

    // 4. Error RPC -> fallback {} seguro
    nextRpcResult = new Error('boom');
    assert.deepEqual(await loadFacturacionProfitabilities([{ id: 'p-act-1', deleted_at: null }]), {});
  } finally {
    cleanup();
  }
});

test('Workstream C: projects.js, tasks.js y timeEntries.js omiten joins redundantes y remueven la clave auxiliar project', async () => {
  const tag = 'svc-selects';
  const recorded = [];
  const cleanup = setSupabaseMock(tag, {
    supabase: {
      from(table) {
        return createQueryChain(async (q) => {
          recorded.push({ table, ...q });
          if (table === 'projects') {
            return { data: [{ id: 'p1', name: 'Proyecto', deleted_at: null }], error: null };
          }
          if (table === 'tasks') {
            return {
              data: [{ id: 't1', project_id: 'p1', name: 'Tarea', project: { deleted_at: null } }],
              error: null,
            };
          }
          if (table === 'time_entries') {
            return {
              data: [{ id: 'e1', project_id: 'p1', started_at: '2026-12-29T10:00:00Z', project: { deleted_at: null } }],
              error: null,
            };
          }
          return { data: [], error: null };
        });
      },
    },
  });

  try {
    const [projectsMod, tasksMod, entriesMod] = await Promise.all([
      import(`../src/services/projects.js?fase4mock=${tag}`),
      import(`../src/services/tasks.js?fase4mock=${tag}`),
      import(`../src/services/timeEntries.js?fase4mock=${tag}`),
    ]);

    await projectsMod.listProjects();
    const projCall = recorded.at(-1);
    assert.doesNotMatch(projCall.selectClause, /client:clients|tasks\(/);

    await projectsMod.listTrashedProjects();
    const trashCall = recorded.at(-1);
    assert.doesNotMatch(trashCall.selectClause, /client:clients/);
    assert.match(trashCall.selectClause, /tasks\(id,\s*status,\s*is_stage\)/);

    const tasks = await tasksMod.listTasks();
    const taskCall = recorded.at(-1);
    assert.match(taskCall.selectClause, /project:projects!inner\(deleted_at\)/);
    assert.doesNotMatch(taskCall.selectClause, /client:clients/);
    assert.equal('project' in tasks[0], false, 'listTasks debe remover la clave auxiliar project');

    await tasksMod.listTasks({ includeDeletedProjects: true });
    assert.doesNotMatch(recorded.at(-1).selectClause, /project:projects/);

    const entries = await entriesMod.listTimeEntries({ from: '2026-10-01T00:00:00Z', to: '2026-12-30T00:00:00Z' });
    const entryCall = recorded.at(-1);
    assert.match(entryCall.selectClause, /project:projects!inner\(deleted_at\)/);
    assert.doesNotMatch(entryCall.selectClause, /task:tasks|client:clients|profile:profiles/);
    assert.equal('project' in entries[0], false, 'listTimeEntries debe remover la clave auxiliar project');
    assert.equal(entryCall.filters.some((f) => f.fn === 'gte' && f.col === 'started_at' && f.val === '2026-10-01T00:00:00Z'), true);
    assert.equal(entryCall.filters.some((f) => f.fn === 'lt' && f.col === 'started_at' && f.val === '2026-12-30T00:00:00Z'), true);

    await entriesMod.listTimeEntries({ includeDeletedProjects: true });
    assert.doesNotMatch(recorded.at(-1).selectClause, /project:projects/);
  } finally {
    cleanup();
  }
});

test('Workstream C: createTasksBatch y uploadTicketAttachments ejecutan 1 batch insert y limpian Storage ante fallos parciales', async () => {
  const tag = 'batch-ops';
  const taskInserts = [];
  const ticketInserts = [];
  const uploadedPaths = [];
  const removedPaths = [];
  let failSecondUpload = false;
  let failTicketInsert = false;

  const cleanup = setSupabaseMock(tag, {
    supabase: {
      storage: {
        from(bucket) {
          assert.equal(bucket, 'erp-documents');
          return {
            async upload(storagePath) {
              if (failSecondUpload && storagePath.includes('bad.png')) {
                throw new Error('Fallo upload simulado');
              }
              uploadedPaths.push(storagePath);
              return { data: { path: storagePath }, error: null };
            },
            async remove(paths) {
              removedPaths.push(...paths);
              return { data: paths, error: null };
            },
          };
        },
      },
      from(table) {
        return createQueryChain(async (q) => {
          if (table === 'tasks' && q.op === 'insert') {
            taskInserts.push(q.payload);
            return { data: q.payload.map((p, i) => ({ id: `t-${i}`, ...p })), error: null };
          }
          if (table === 'ticket_attachments' && q.op === 'insert') {
            ticketInserts.push(q.payload);
            if (failTicketInsert) return { data: null, error: new Error('DB insert error') };
            return { data: q.payload.map((p, i) => ({ id: `att-${i}`, ...p })), error: null };
          }
          return { data: [], error: null };
        });
      },
    },
  });

  try {
    const [tasksMod, ticketsMod] = await Promise.all([
      import(`../src/services/tasks.js?fase4mock=${tag}`),
      import(`../src/services/tickets.js?fase4mock=${tag}`),
    ]);

    // 1. createTasksBatch vacío -> [] sin query
    assert.deepEqual(await tasksMod.createTasksBatch([]), []);
    assert.equal(taskInserts.length, 0);

    // 2. createTasksBatch con 2 tareas -> 1 solo .insert([...])
    const created = await tasksMod.createTasksBatch([
      { project_id: 'p1', name: 'Etapa 1', is_stage: true, sort_order: 0 },
      { project_id: 'p1', name: 'Etapa 2', is_stage: true, sort_order: 1 },
    ]);
    assert.equal(taskInserts.length, 1);
    assert.equal(taskInserts[0].length, 2);
    assert.equal(created.length, 2);

    // 3. uploadTicketAttachments exitoso -> 1 batch insert
    const f1 = { name: 'ok1.png', type: 'image/png', size: 1200 };
    const f2 = { name: 'ok2.png', type: 'image/png', size: 2400 };
    const resOk = await ticketsMod.uploadTicketAttachments('tk-1', [f1, f2], { commentId: 'cm-1' });
    assert.equal(ticketInserts.length, 1);
    assert.equal(ticketInserts[0].length, 2);
    assert.equal(resOk.length, 2);
    assert.equal(uploadedPaths.length, 2);
    assert.equal(removedPaths.length, 0);

    // 4. Fallo parcial en Storage -> Promise.allSettled espera el otro, limpia el exitoso y no llama insert
    uploadedPaths.length = 0;
    removedPaths.length = 0;
    ticketInserts.length = 0;
    failSecondUpload = true;
    await assert.rejects(
      () => ticketsMod.uploadTicketAttachments('tk-1', [
        { name: 'ok.png', type: 'image/png', size: 500 },
        { name: 'bad.png', type: 'image/png', size: 500 },
      ]),
      /Fallo upload simulado/
    );
    assert.equal(uploadedPaths.length, 1);
    assert.deepEqual(removedPaths, uploadedPaths, 'Debe limpiar en Storage el archivo que sí alcanzó a subir');
    assert.equal(ticketInserts.length, 0);

    // 5. Fallo en batch .insert -> limpia todos los archivos subidos en Storage
    failSecondUpload = false;
    failTicketInsert = true;
    uploadedPaths.length = 0;
    removedPaths.length = 0;
    await assert.rejects(
      () => ticketsMod.uploadTicketAttachments('tk-1', [f1, f2])
    );
    assert.equal(uploadedPaths.length, 2);
    assert.deepEqual(removedPaths, uploadedPaths, 'Si falla insert en ticket_attachments debe limpiar Storage');

    // 6. Contrato fuente de uploadTicketAttachments (Promise.allSettled + línea literal security.test.mjs:606)
    const ticketsSrc = await readFile(path.join(ROOT_DIR, 'src/services/tickets.js'), 'utf8');
    assert.match(ticketsSrc, /Promise\.allSettled\(/);
    assert.match(ticketsSrc, /const\s+cleanName\s*=\s*String\(file\.name\s*\|\|\s*'captura\.png'\)\.trim\(\)\.replace\(/);
  } finally {
    cleanup();
  }
});

test('Workstream C: notifications.js listEndOfDayPopups y listClientLimitAlerts filtran por type y dismissed_at en SQL', async () => {
  const tag = 'notif-sql';
  const queries = [];
  const cleanup = setSupabaseMock(tag, {
    supabase: {
      from(table) {
        assert.equal(table, 'notifications');
        return createQueryChain(async (q) => {
          queries.push(q);
          return { data: [], error: null };
        });
      },
    },
  });

  try {
    const notifMod = await import(`../src/services/notifications.js?fase4mock=${tag}`);

    await notifMod.listEndOfDayPopups();
    const eodQ = queries.at(-1);
    assert.equal(eodQ.filters.some((f) => f.fn === 'eq' && f.col === 'type' && f.val === 'eod_report'), true);
    assert.equal(eodQ.filters.some((f) => f.fn === 'is' && f.col === 'dismissed_at' && f.val === null), true);
    assert.equal(eodQ.filters.some((f) => f.fn === 'in' && f.col === 'display_mode' && JSON.stringify(f.val) === '["popup","both"]'), true);
    assert.equal(eodQ.filters.some((f) => f.fn === 'eq' && f.col === 'is_read'), false);

    await notifMod.listClientLimitAlerts();
    const limitQ = queries.at(-1);
    assert.equal(limitQ.filters.some((f) => f.fn === 'in' && f.col === 'type' && JSON.stringify(f.val) === '["client_limit_50","client_limit_75"]'), true);
    assert.equal(limitQ.filters.some((f) => f.fn === 'is' && f.col === 'dismissed_at' && f.val === null), true);
    assert.equal(limitQ.filters.some((f) => f.fn === 'eq' && f.col === 'is_read' && f.val === false), true);
  } finally {
    cleanup();
  }
});

test('Workstream C: 029_fase4_performance_and_indexes.sql define 7 índices, endurece get_project_profitability y bloquea anon', async () => {
  const sql = await readFile(
    path.join(ROOT_DIR, 'supabase/migrations/029_fase4_performance_and_indexes.sql'),
    'utf8'
  );

  // Función get_project_profitability endurecida
  assert.match(sql, /create or replace function public\.get_project_profitability\(p_project_id uuid default null\)/i);
  assert.match(sql, /language sql\s+security invoker\s+stable\s+set search_path = public, private/i);
  const internalTeamGuards = sql.match(/public\.is_internal_team\(\)/gi) || [];
  assert.ok(internalTeamGuards.length >= 2, 'get_project_profitability debe exigir public.is_internal_team() en CTE y SELECT final');
  assert.match(sql, /revoke all on function public\.get_project_profitability\(uuid\) from public,\s*anon;/i);
  assert.match(sql, /grant execute on function public\.get_project_profitability\(uuid\) to authenticated,\s*service_role;/i);

  // Los 7 índices exactos
  const expectedIndexes = [
    /create index if not exists idx_ticket_activities_actor_id\s+on public\.ticket_activities\(actor_id\)\s+where actor_id is not null;/i,
    /create index if not exists idx_time_entries_started_at_desc\s+on public\.time_entries\(started_at desc\);/i,
    /create index if not exists idx_time_entries_user_started\s+on public\.time_entries\(user_id,\s*started_at desc\);/i,
    /create index if not exists idx_notifications_user_created\s+on public\.notifications\(user_id,\s*created_at desc\);/i,
    /create index if not exists idx_notifications_user_type_created\s+on public\.notifications\(user_id,\s*type,\s*created_at desc\);/i,
    /create index if not exists idx_tasks_project_sort\s+on public\.tasks\(project_id,\s*sort_order asc,\s*created_at desc\);/i,
    /create index if not exists idx_projects_active_created\s+on public\.projects\(created_at desc\)\s+where deleted_at is null;/i,
  ];
  for (const rx of expectedIndexes) {
    assert.match(sql, rx);
  }
  assert.doesNotMatch(sql, /grant\s+.*\s+to\s+anon\b/i);
});

test('Workstream C: daily-workday-alerts timezone.js e index.ts calculan corte horario local (UTC-3, DST, fallback) y preservan seguridad', async () => {
  // 1. Corte UTC-3 en Argentina
  assert.deepEqual(
    localDayUtcBounds('2026-12-29', 'America/Argentina/Buenos_Aires'),
    {
      startUtcIso: '2026-12-29T03:00:00.000Z',
      endUtcIso: '2026-12-30T03:00:00.000Z',
    }
  );

  // 2. Transiciones DST reales (23h spring-forward y 25h fall-back en America/New_York, + Europe/Madrid)
  assert.deepEqual(
    localDayUtcBounds('2026-03-08', 'America/New_York'),
    {
      startUtcIso: '2026-03-08T05:00:00.000Z',
      endUtcIso: '2026-03-09T04:00:00.000Z',
    }
  );
  assert.deepEqual(
    localDayUtcBounds('2026-11-01', 'America/New_York'),
    {
      startUtcIso: '2026-11-01T04:00:00.000Z',
      endUtcIso: '2026-11-02T05:00:00.000Z',
    }
  );
  assert.deepEqual(
    localDayUtcBounds('2026-03-29', 'Europe/Madrid'),
    {
      startUtcIso: '2026-03-28T23:00:00.000Z',
      endUtcIso: '2026-03-29T22:00:00.000Z',
    }
  );

  // 3. Helpers puros y fallback seguro ante timezone inválido
  assert.equal(nextCalendarDate('2026-12-31'), '2027-01-01');
  assert.equal(zonedMidnightToUtcIso('2026-12-29', 'America/Argentina/Buenos_Aires'), '2026-12-29T03:00:00.000Z');
  assert.equal(localDateISO('Invalid/Timezone_XYZ', new Date('2026-12-29T02:30:00.000Z')), '2026-12-28');
  assert.deepEqual(
    localDayUtcBounds('2026-12-29', 'Invalid/Timezone_XYZ'),
    {
      startUtcIso: '2026-12-29T03:00:00.000Z',
      endUtcIso: '2026-12-30T03:00:00.000Z',
    }
  );

  // 4. index.ts usa localDayUtcBounds + rango cerrado/semiabierto y preserva CORS/auth guards
  const indexTs = await readFile(
    path.join(ROOT_DIR, 'supabase/functions/daily-workday-alerts/index.ts'),
    'utf8'
  );
  assert.match(indexTs, /import\s*\{\s*localDateISO,\s*localDayUtcBounds\s*\}\s*from\s*["']\.\/timezone\.js["']/);
  assert.match(indexTs, /const\s*\{\s*startUtcIso,\s*endUtcIso\s*\}\s*=\s*localDayUtcBounds\(today,\s*tz\)/);
  assert.match(indexTs, /\.gte\(["']started_at["'],\s*startUtcIso\)[\s\S]*?\.lt\(["']started_at["'],\s*endUtcIso\)/);
  assert.doesNotMatch(indexTs, /\.\.\/_shared\//);
  assert.doesNotMatch(indexTs, /["']Access-Control-Allow-Origin["']\s*:\s*["']\*["']/);
  assert.match(indexTs, /x-cron-secret/);
  assert.match(indexTs, /email_confirmed_at/);
  assert.match(indexTs, /\["admin",\s*"designer"\]/);
});

test('Changelog: la entrada de Fase 4 figura en changelog[0], mantiene orden descendente y no expone secretos ni nombres internos', () => {
  const entry = changelog[0];
  assert.ok(entry, 'Debe existir changelog[0]');
  assert.equal(entry.id, 'optimizacion-carga-precarga-corte-horario-fase4-2026-12-29');
  assert.equal(entry.date, '2026-12-29');
  assert.ok(Array.isArray(entry.changes?.mejoras) && entry.changes.mejoras.length >= 3);
  assert.ok(Array.isArray(entry.changes?.arreglos) && entry.changes.arreglos.length >= 1);

  assert.equal(
    changelog.every((item, idx) => idx === 0 || changelog[idx - 1].date >= item.date),
    true,
    'changelog debe mantener orden cronológico descendente'
  );

  const serialized = JSON.stringify(entry);
  for (const forbidden of [
    /xdqaupivnwqifdhrppeu/i,
    /ukzgeocagnanjlwzkger/i,
    /service_role/i,
    /CRON_SHARED_SECRET/i,
    /RESEND_API_KEY/i,
    /get_project_profitability/i,
    /time_entries/i,
    /audit_logs/i,
    /user_emails/i,
    /ticket_attachments/i,
    /daily-workday-alerts/i,
  ]) {
    assert.doesNotMatch(serialized, forbidden, `Changelog público no debe exponer ${forbidden}`);
  }
});
