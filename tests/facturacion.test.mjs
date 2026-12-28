import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import * as documentsService from '../src/services/documents.js';
import {
  bindFacturacionReportes,
  renderFacturacionReportes,
} from '../src/pages/FacturacionReportes.js';

function createClassList(initial = []) {
  const classes = new Set(initial);
  return {
    add(...items) { items.forEach((c) => classes.add(c)); },
    remove(...items) { items.forEach((c) => classes.delete(c)); },
    contains(name) { return classes.has(name); },
    toString() { return Array.from(classes).join(' '); },
  };
}

function createMockElement(id = '', { classes = [], value = '', dataset = {} } = {}) {
  const listeners = {};
  return {
    id,
    value,
    disabled: false,
    open: false,
    innerHTML: '',
    textContent: '',
    dataset: { ...dataset },
    elements: {},
    listeners,
    classList: createClassList(classes),
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    async dispatch(type, event = {}) {
      const ev = { preventDefault() {}, target: this, ...event };
      for (const fn of listeners[type] || []) {
        await fn(ev);
      }
    },
    showModal() { this.open = true; },
    close() { this.open = false; },
    reset() { this.value = ''; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
  };
}

// ============================================================================
// 1. Service payload & validation (src/services/documents.js)
// ============================================================================

test('buildCreateDocumentPayload mapea esquema real de public.documents y descarta columnas inexistentes', () => {
  assert.equal(typeof documentsService.buildCreateDocumentPayload, 'function');

  const payload = documentsService.buildCreateDocumentPayload({
    title: '  Factura Marzo 2026.pdf  ',
    file_url: '  doc-1/factura-marzo.pdf  ',
    doc_type: 'invoice',
    client_id: 'cli-1',
    project_id: '   ',
    quote_id: '',
    uploaded_by: 'usr-1',
    file_name: 'ignorar-alias-si-hay-title.pdf',
    file_path: 'ignorar/path.pdf',
    mime_type: 'application/pdf',
    file_size: 42000,
    storage_path: 'ignorar/storage.pdf',
  });

  assert.deepEqual(payload, {
    title: 'Factura Marzo 2026.pdf',
    file_url: 'doc-1/factura-marzo.pdf',
    doc_type: 'invoice',
    client_id: 'cli-1',
    project_id: null,
    quote_id: null,
    uploaded_by: 'usr-1',
  });
  assert.equal('file_name' in payload, false);
  assert.equal('file_path' in payload, false);
  assert.equal('mime_type' in payload, false);
  assert.equal('file_size' in payload, false);
  assert.equal('storage_path' in payload, false);

  // Alias de compatibilidad en entrada cuando no vienen title / file_url y omisión de uploaded_by vacío
  const aliasPayload = documentsService.buildCreateDocumentPayload({
    file_name: '  presupuesto.pdf ',
    file_path: ' quotes/presupuesto.pdf ',
    doc_type: 'quote_pdf',
    uploaded_by: '  ',
  });

  assert.deepEqual(aliasPayload, {
    title: 'presupuesto.pdf',
    file_url: 'quotes/presupuesto.pdf',
    doc_type: 'quote_pdf',
    client_id: null,
    project_id: null,
    quote_id: null,
  });
  assert.equal('uploaded_by' in aliasPayload, false);

  for (const validType of ['invoice', 'receipt', 'contract', 'quote_pdf', 'brief', 'other']) {
    const out = documentsService.buildCreateDocumentPayload({
      title: `Doc ${validType}`,
      file_url: `docs/${validType}.pdf`,
      doc_type: validType,
    });
    assert.equal(out.doc_type, validType);
  }
});

test('buildCreateDocumentPayload rechaza title faltante, file_url faltante o doc_type inválido', () => {
  assert.equal(typeof documentsService.buildCreateDocumentPayload, 'function');

  assert.throws(
    () => documentsService.buildCreateDocumentPayload({}),
    { message: 'Falta el título del documento.' }
  );
  assert.throws(
    () => documentsService.buildCreateDocumentPayload({ title: '   ', file_url: 'a/b.pdf', doc_type: 'invoice' }),
    { message: 'Falta el título del documento.' }
  );
  assert.throws(
    () => documentsService.buildCreateDocumentPayload({ title: 'Factura.pdf', file_url: '   ', doc_type: 'invoice' }),
    { message: 'Falta la ruta del archivo del documento.' }
  );
  assert.throws(
    () => documentsService.buildCreateDocumentPayload({ title: 'Factura.pdf', file_url: 'a/b.pdf', doc_type: 'invalid_type' }),
    { message: 'Tipo de documento inválido.' }
  );
  assert.throws(
    () => documentsService.buildCreateDocumentPayload({ title: 'Factura.pdf', file_url: 'a/b.pdf' }),
    { message: 'Tipo de documento inválido.' }
  );
});

test('createDocumentSignedUrl rechaza path vacío o en blanco antes de consultar Storage', async () => {
  for (const invalidPath of ['', '   ', null, undefined]) {
    await assert.rejects(
      () => documentsService.createDocumentSignedUrl(invalidPath),
      { message: 'El documento no tiene una ruta de archivo válida.' }
    );
  }
});

// ============================================================================
// 2. FacturacionReportes UI & bindings (src/pages/FacturacionReportes.js)
// ============================================================================

test('renderFacturacionReportes renderiza doc.file_url en data-path y doc.title en título y data-name', () => {
  const html = renderFacturacionReportes({
    clients: [{ id: 'cli-1', name: 'Estudio Sur' }],
    projects: [{ id: 'prj-1', client_id: 'cli-1', name: 'Branding', billing_type: 'fixed', fixed_amount: 1000 }],
    quotes: [{ id: 'quo-1', client_id: 'cli-1', quote_number: 'PRES-2026-0001' }],
    documents: [
      {
        id: 'doc-quote',
        title: 'PRES-2026-0001 <script>alert(1)</script>.pdf',
        file_url: 'quotes/quo-1/presupuesto"xss.pdf',
        doc_type: 'quote_pdf',
        client_id: 'cli-1',
        project_id: 'prj-1',
        quote_id: 'quo-1',
        created_at: '2026-12-28T12:00:00.000Z',
      },
      {
        id: 'doc-legacy-fallback',
        file_name: 'legado.pdf',
        file_path: 'legacy/legado.pdf',
        doc_type: 'receipt',
        client_id: 'cli-1',
        created_at: '2026-12-27T12:00:00.000Z',
      },
    ],
  });

  // Prioriza title y file_url del esquema real y escapa HTML
  assert.match(
    html,
    /title="PRES-2026-0001 &lt;script&gt;alert\(1\)&lt;\/script&gt;\.pdf"[^>]*>PRES-2026-0001 &lt;script&gt;alert\(1\)&lt;\/script&gt;\.pdf<\/strong>/
  );
  assert.match(
    html,
    /class="document-open[^"]*"[^>]*data-path="quotes\/quo-1\/presupuesto&quot;xss\.pdf"[^>]*data-name="PRES-2026-0001 &lt;script&gt;alert\(1\)&lt;\/script&gt;\.pdf"/
  );
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);

  // Fallback seguro si un objeto legacy no trae title/file_url
  assert.match(html, /title="legado\.pdf"[^>]*>legado\.pdf<\/strong>/);
  assert.match(html, /data-path="legacy\/legado\.pdf"[^>]*data-name="legado\.pdf"/);
});

test('bindFacturacionReportes protege .document-open ante data-path vacío, valida #document-form y envía title/file_url', async () => {
  const prevDoc = globalThis.document;
  const prevFormData = globalThis.FormData;

  const openEmptyBtn = createMockElement('', { dataset: { path: '   ', name: 'sin-ruta.pdf' } });
  const openValidBtn = createMockElement('', { dataset: { path: 'doc-1/factura.pdf', name: 'factura.pdf' } });
  const submitBtn = createMockElement('');
  const docForm = createMockElement('document-form');
  docForm.querySelector = (sel) => (sel === '[type="submit"]' ? submitBtn : null);
  const docError = createMockElement('document-error');

  const errors = [];

  try {
    globalThis.document = {
      querySelector: (sel) => ({
        '#document-form': docForm,
        '#document-error': docError,
      }[sel] || null),
      querySelectorAll: (sel) => ({
        '.document-open': [openEmptyBtn, openValidBtn],
      }[sel] || []),
    };

    globalThis.FormData = class FakeFormData {
      get(key) {
        return key === 'file' ? { size: 0, name: '' } : '';
      }
    };

    bindFacturacionReportes({
      onError: (msg) => errors.push(msg),
    });

    // 1. Guarda defensiva en .document-open con data-path vacío
    await openEmptyBtn.dispatch('click');
    assert.deepEqual(errors, ['El documento no tiene una ruta de archivo válida.']);

    // 2. Botón con data-path válido supera la guarda y llega al chequeo de conexión Supabase
    await openValidBtn.dispatch('click');
    assert.deepEqual(errors, [
      'El documento no tiene una ruta de archivo válida.',
      'La descarga de archivos está disponible cuando se conecta Supabase.',
    ]);

    // 3. Submit sin archivo muestra error de validación en #document-error
    await docForm.dispatch('submit');
    assert.equal(docError.textContent, 'Seleccioná un archivo válido.');
    assert.equal(submitBtn.disabled, false);
  } finally {
    globalThis.document = prevDoc;
    globalThis.FormData = prevFormData;
  }

  // Contrato fuente de #document-form: envía title y file_url, sin columnas inexistentes
  const pageSource = await readFile(new URL('../src/pages/FacturacionReportes.js', import.meta.url), 'utf8');
  const createCallMatch = pageSource.match(/await createDocument\(\{[\s\S]*?\}\);/);
  assert.ok(createCallMatch, 'FacturacionReportes.js debe invocar await createDocument({ ... })');
  const createCall = createCallMatch[0];
  assert.match(createCall, /\btitle:\s*file\.name\b/);
  assert.match(createCall, /\bfile_url:\s*path\b/);
  assert.match(createCall, /\bdoc_type:\s*data\.get\('doc_type'\)/);
  assert.doesNotMatch(createCall, /\b(file_name|file_path|mime_type|file_size)\s*:/);
});

// ============================================================================
// 3. Runtime & CSS token regression guards (src/main.js, vune-tokens.css)
// ============================================================================

test('src/main.js califica loadFacturacionProfitabilities y aplica inset-auto en #app-feedback', async () => {
  const mainSource = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');

  // Ninguna llamada sin calificar a loadFacturacionProfitabilities(...)
  const unqualifiedCalls = mainSource.match(/(?<![.\w])loadFacturacionProfitabilities\s*\(/g) || [];
  assert.deepEqual(
    unqualifiedCalls,
    [],
    'src/main.js no debe llamar loadFacturacionProfitabilities(...) sin calificar (mod./routeMod.)'
  );

  // onRefresh de facturacion-reportes usa routeMod.loadFacturacionProfitabilities cuando la ruta cambió
  assert.match(
    mainSource,
    /onRefresh:\s*async\s*\(\)\s*=>\s*\{[\s\S]*?await refreshWorkspace\(\);[\s\S]*?if\s*\(getRoute\(\)\s*!==\s*'facturacion-reportes'\)[\s\S]*?routeMod\.loadFacturacionProfitabilities\(/
  );

  // #app-feedback incluye inset-auto tanto en markup inicial como en showFeedback
  assert.match(
    mainSource,
    /<div id="app-feedback" popover="manual" class="[^"]*\binset-auto\b[^"]*"/
  );
  assert.match(
    mainSource,
    /feedback\.className\s*=\s*`[^`]*\binset-auto\b[^`]*bottom-5 right-5/
  );
});

test('src/styles/vune-tokens.css define --status-info-bg y --status-info-fg en :root y los usa en clases de estado', async () => {
  const cssSource = await readFile(new URL('../src/styles/vune-tokens.css', import.meta.url), 'utf8');
  const rootBlock = cssSource.match(/:root\s*\{[\s\S]*?\n\}/)?.[0] || '';
  assert.ok(rootBlock.length > 0, 'Debe existir el bloque :root en vune-tokens.css');

  assert.match(rootBlock, /--status-info-bg:\s*rgba\(50,\s*200,\s*225,\s*0\.16\)\s*;/);
  assert.match(rootBlock, /--status-info-fg:\s*#0e6b7c\s*;/);

  assert.match(cssSource, /\.status-info\s*\{[^}]*color:\s*var\(--status-info-fg\)[^}]*background:\s*var\(--status-info-bg\)/);
  assert.match(cssSource, /\.time-entry-row\.is-running\s*\{[^}]*background:\s*var\(--status-info-bg\)/);
});
