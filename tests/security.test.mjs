import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import * as authService from '../src/services/auth.js';
import * as documentsService from '../src/services/documents.js';
import { validateTicketAttachment } from '../src/services/tickets.js';
import * as formatters from '../src/utils/formatters.js';
import { renderShell } from '../src/components/Shell.js';
import { bindConfiguracion, renderConfiguracion } from '../src/pages/PerfilConfig.js';
import { renderPresupuestos } from '../src/pages/Presupuestos.js';

// ============================================================================
// 1. vercel.json — Security headers & Content-Security-Policy
// ============================================================================

test('vercel.json define headers de seguridad obligatorios y CSP sin relajaciones inseguras', async () => {
  const raw = await readFile(new URL('../vercel.json', import.meta.url), 'utf8');
  const config = JSON.parse(raw);

  assert.ok(Array.isArray(config.headers), 'vercel.json debe definir el array headers');
  const rootRule = config.headers.find((rule) => rule.source === '/(.*)');
  assert.ok(rootRule && Array.isArray(rootRule.headers), 'Debe existir una regla de headers para "/(.*)"');

  const headerMap = new Map(rootRule.headers.map((h) => [h.key.toLowerCase(), h.value]));

  assert.equal(headerMap.get('x-frame-options'), 'DENY');
  assert.equal(headerMap.get('x-content-type-options'), 'nosniff');
  assert.equal(headerMap.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.match(headerMap.get('permissions-policy') || '', /camera=\(\)/);
  assert.match(headerMap.get('permissions-policy') || '', /microphone=\(\)/);
  assert.match(headerMap.get('permissions-policy') || '', /geolocation=\(\)/);
  assert.match(headerMap.get('strict-transport-security') || '', /max-age=31536000/);
  assert.match(headerMap.get('strict-transport-security') || '', /includeSubDomains/);

  const csp = headerMap.get('content-security-policy') || '';
  const directives = new Map(
    csp
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [name, ...rest] = part.split(/\s+/);
        return [name.toLowerCase(), rest.join(' ')];
      })
  );

  assert.equal(directives.get('default-src'), "'self'");
  assert.equal(directives.get('script-src'), "'self'");
  assert.doesNotMatch(directives.get('script-src') || '', /unsafe-inline|unsafe-eval/);
  assert.match(directives.get('style-src') || '', /'self'/);
  assert.match(directives.get('style-src') || '', /'unsafe-inline'/);
  assert.match(directives.get('style-src') || '', /https:\/\/fonts\.googleapis\.com/);
  assert.match(directives.get('font-src') || '', /'self'/);
  assert.match(directives.get('font-src') || '', /https:\/\/fonts\.gstatic\.com/);
  assert.match(directives.get('img-src') || '', /'self'/);
  assert.match(directives.get('img-src') || '', /data:/);
  assert.match(directives.get('img-src') || '', /blob:/);
  assert.match(directives.get('img-src') || '', /https:\/\/\*\.supabase\.co/);
  assert.match(directives.get('connect-src') || '', /'self'/);
  assert.match(directives.get('connect-src') || '', /https:\/\/\*\.supabase\.co/);
  assert.match(directives.get('connect-src') || '', /wss:\/\/\*\.supabase\.co/);
  assert.equal(directives.get('frame-ancestors'), "'none'");
  assert.equal(directives.get('object-src'), "'none'");
  assert.equal(directives.get('base-uri'), "'self'");
  assert.equal(directives.get('form-action'), "'self'");
});

// ============================================================================
// 2. supabase/config.toml & Edge Functions guards
// ============================================================================

test('supabase/config.toml define project_id y verify_jwt por función', async () => {
  const toml = await readFile(new URL('../supabase/config.toml', import.meta.url), 'utf8');

  assert.match(toml, /project_id\s*=\s*"xdqaupivnwqifdhrppeu"/);
  assert.match(toml, /\[functions\.daily-workday-alerts\][\s\S]*?verify_jwt\s*=\s*false/);
  assert.match(toml, /\[functions\.generate-quote-pdf\][\s\S]*?verify_jwt\s*=\s*true/);
  assert.match(toml, /\[functions\.manage-user-emails\][\s\S]*?verify_jwt\s*=\s*false/);
});

test('Edge Functions eliminan CORS wildcard, evitan imports _shared y refuerzan auth/redirect/approved', async () => {
  const [manageEmails, quotePdf, workdayAlerts] = await Promise.all([
    readFile(new URL('../supabase/functions/manage-user-emails/index.ts', import.meta.url), 'utf8'),
    readFile(new URL('../supabase/functions/generate-quote-pdf/index.ts', import.meta.url), 'utf8'),
    readFile(new URL('../supabase/functions/daily-workday-alerts/index.ts', import.meta.url), 'utf8'),
  ]);

  for (const [name, src] of [
    ['manage-user-emails', manageEmails],
    ['generate-quote-pdf', quotePdf],
    ['daily-workday-alerts', workdayAlerts],
  ]) {
    assert.doesNotMatch(
      src,
      /["']Access-Control-Allow-Origin["']\s*:\s*["']\*["']/i,
      `${name} no debe usar Access-Control-Allow-Origin: "*"`
    );
    assert.doesNotMatch(
      src,
      /\.\.\/_shared\//,
      `${name} debe ser autocontenido sin importar ../_shared/`
    );
    assert.match(src, /https:\/\/sistema\.estudiovune\.com/, `${name} debe incluir sistema.estudiovune.com en allowlist CORS`);
    assert.match(src, /https:\/\/erp-vune\.vercel\.app/, `${name} debe incluir erp-vune.vercel.app en allowlist CORS`);
    assert.match(src, /Vary["']?\s*:\s*["']Origin["']/, `${name} debe incluir Vary: Origin`);
  }

  // manage-user-emails: sin body.redirectTo y con check de email_confirmed_at
  assert.doesNotMatch(
    manageEmails,
    /body\.redirectTo/,
    'manage-user-emails no debe aceptar body.redirectTo controlado por el cliente'
  );
  assert.match(manageEmails, /redirectTo:\s*appOrigin/);
  assert.match(manageEmails, /email_confirmed_at/);

  // generate-quote-pdf: impide regeneración de presupuestos approved por no-admin
  assert.match(
    quotePdf,
    /quote\.status\s*===\s*["']approved["'][\s\S]{0,120}role\s*!==\s*["']admin["']|role\s*!==\s*["']admin["'][\s\S]{0,120}quote\.status\s*===\s*["']approved["']/
  );
  assert.match(quotePdf, /status:\s*403/);
});

// ============================================================================
// 3. Migración 026_fase1_security_rls_storage.sql — Guardas estructurales
// ============================================================================

test('026_fase1_security_rls_storage.sql endurece handle_new_user, qa, audit_logs, quotes, app_settings, private y storage', async () => {
  const sql = await readFile(
    new URL('../supabase/migrations/026_fase1_security_rls_storage.sql', import.meta.url),
    'utf8'
  );

  // Rol qa en profiles_role_check + whitelist privada + handle_new_user sin raw_user_meta_data
  assert.match(sql, /profiles_role_check/i);
  assert.match(sql, /'qa'/);
  assert.match(sql, /create table if not exists private\.approved_team_emails/i);
  assert.match(sql, /revoke all on table private\.approved_team_emails from public,\s*anon,\s*authenticated/i);

  const handleNewUserMatch = sql.match(/create or replace function public\.handle_new_user\(\)[\s\S]*?\$\$;/i);
  assert.ok(handleNewUserMatch, 'Debe redefinirse public.handle_new_user()');
  assert.doesNotMatch(
    handleNewUserMatch[0],
    /raw_user_meta_data\s*->>?\s*'role'/i,
    'handle_new_user() nunca debe leer raw_user_meta_data para asignar role'
  );
  assert.match(handleNewUserMatch[0], /private\.approved_team_emails/i);
  assert.match(handleNewUserMatch[0], /'qa'/i);

  // audit_logs solo admin
  assert.match(sql, /drop policy if exists "Internal team can read audit_logs" on public\.audit_logs/i);
  assert.match(sql, /create policy "Admin can read audit_logs" on public\.audit_logs[\s\S]*?public\.is_admin\(\)/i);

  // record_audit_log calcula v_changed antes de redactar user_emails y sanea histórico
  const recordAuditMatch = sql.match(/create or replace function private\.record_audit_log\(\)[\s\S]*?\$\$;/i);
  assert.ok(recordAuditMatch, 'Debe redefinirse private.record_audit_log()');
  const recordAuditFn = recordAuditMatch[0];
  const redactScope = sql.match(/create or replace function private\.redact_user_email_audit_data[\s\S]*?\$\$;/i)?.[0] || recordAuditFn;
  assert.match(redactScope, /'verification_token_hash'/i);
  assert.match(redactScope, /'verification_expires_at'/i);
  assert.match(redactScope, /'email'/i);
  assert.match(redactScope, /\[REDACTED\]/);

  const idxChanged = recordAuditFn.search(/v_changed\s*:=/i);
  const idxRedact = recordAuditFn.search(/redact_user_email_audit_data|verification_token_hash/i);
  assert.ok(idxChanged > -1 && idxRedact > -1 && idxChanged < idxRedact, 'v_changed debe calcularse antes de redactar');
  assert.match(sql, /update public\.audit_logs[\s\S]*?where table_name = 'user_emails'/i);

  // quotes INSERT & UPDATE WITH CHECK + inmutabilidad quote_number
  assert.match(
    sql,
    /create policy "Internal team can create quotes" on public\.quotes[\s\S]*?for insert to authenticated[\s\S]*?with check\s*\([\s\S]*?public\.is_admin\(\)\s+or\s+status\s*<>\s*'approved'/i
  );
  assert.match(
    sql,
    /create policy "Designer can update non-approved quotes" on public\.quotes[\s\S]*?with check\s*\([\s\S]*?public\.is_admin\(\)\s+or\s+status\s*<>\s*'approved'/i
  );
  assert.match(sql, /trg_immutable_quote_code[\s\S]*?on public\.quotes[\s\S]*?private\.prevent_code_mutation\('quote_number'\)/i);

  // app_settings escritura solo admin
  assert.match(sql, /create policy "Admin can insert app_settings" on public\.app_settings[\s\S]*?public\.is_admin\(\)/i);
  assert.match(sql, /create policy "Admin can update app_settings" on public\.app_settings[\s\S]*?public\.is_admin\(\)/i);
  assert.match(sql, /create policy "Admin can delete app_settings" on public\.app_settings[\s\S]*?public\.is_admin\(\)/i);

  // private.* revokes & default privileges
  assert.match(sql, /revoke all on schema private from public,\s*anon,\s*authenticated/i);
  assert.match(sql, /revoke execute on all functions in schema private from public,\s*anon,\s*authenticated/i);
  assert.match(sql, /alter default privileges[\s\S]*?in schema private[\s\S]*?revoke execute on functions from public,\s*anon,\s*authenticated/i);

  // erp-documents & user-avatars storage hardening
  assert.match(sql, /file_size_limit\s*=\s*10485760/i);
  assert.match(sql, /name not like 'quotes\/%'/i);
  assert.match(sql, /regexp_match\s*\(\s*lower\(name\)/i);
  assert.match(sql, /update storage\.buckets[\s\S]*?set\s+public\s*=\s*false[\s\S]*?id\s*=\s*'user-avatars'/i);
  assert.match(sql, /drop policy if exists "Public can view user avatars" on storage\.objects/i);
  assert.match(
    sql,
    /create policy "Internal team can view user avatars"[\s\S]*?on storage\.objects for select to authenticated[\s\S]*?bucket_id\s*=\s*'user-avatars'[\s\S]*?public\.is_internal_team\(\)/i
  );
});

// ============================================================================
// 4. sanitizeCsvCell (src/utils/formatters.js) & FacturacionReportes.js
// ============================================================================

test('sanitizeCsvCell neutraliza CSV formula injection, preserva negativos y retorna string sin comillas', () => {
  assert.equal(typeof formatters.sanitizeCsvCell, 'function');
  const { sanitizeCsvCell } = formatters;

  // Prefijos peligrosos
  assert.equal(sanitizeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(sanitizeCsvCell('+cmd|calc'), "'+cmd|calc");
  assert.equal(sanitizeCsvCell('-2+3'), "'-2+3");
  assert.equal(sanitizeCsvCell('@SUM(1,1)'), "'@SUM(1,1)");
  assert.equal(sanitizeCsvCell('\t=1+1'), "'\t=1+1");
  assert.equal(sanitizeCsvCell('\r+1+1'), "'\r+1+1");

  // Espacios iniciales seguidos de prefijo peligroso
  assert.equal(sanitizeCsvCell('  =HYPERLINK("https://evil.test")'), "'  =HYPERLINK(\"https://evil.test\")");
  assert.equal(sanitizeCsvCell('   +123'), "'   +123");

  // Números negativos finitos simples preservados
  assert.equal(sanitizeCsvCell('-123.45'), '-123.45');
  assert.equal(sanitizeCsvCell('-0.5'), '-0.5');
  assert.equal(sanitizeCsvCell('-100'), '-100');
  assert.equal(sanitizeCsvCell(-42.5), '-42.5');

  // Valores normales sin comillas exteriores ni doble escape
  assert.equal(sanitizeCsvCell('Estudio "Vuné"'), 'Estudio "Vuné"');
  assert.equal(sanitizeCsvCell(''), '');
  assert.equal(sanitizeCsvCell(null), '');
  assert.equal(sanitizeCsvCell(undefined), '');
  assert.equal(sanitizeCsvCell(1500), '1500');
});

test('FacturacionReportes.js usa sanitizeCsvCell al exportar CSV y validateDocumentFile al subir documentos', async () => {
  const src = await readFile(new URL('../src/pages/FacturacionReportes.js', import.meta.url), 'utf8');

  assert.match(src, /import\s*\{[^}]*\bsanitizeCsvCell\b[^}]*\}\s*from\s*'\.\.\/utils\/formatters\.js'/);
  assert.match(src, /sanitizeCsvCell\(cell\)/);
  assert.match(src, /import\s*\{[^}]*\bvalidateDocumentFile\b[^}]*\}\s*from\s*'\.\.\/services\/documents\.js'/);
  assert.match(src, /validateDocumentFile\(file\)/);
});

// ============================================================================
// 5. validateDocumentFile (documents.js) & extractAvatarPath / resetPassword (auth.js)
// ============================================================================

test('validateDocumentFile valida tamaño, MIME y extensión con punto explícito sin SVG ni HTML', () => {
  assert.equal(typeof documentsService.validateDocumentFile, 'function');
  const { validateDocumentFile } = documentsService;

  assert.equal(validateDocumentFile({ name: 'factura.pdf', type: 'application/pdf', size: 1024 }), true);
  assert.equal(validateDocumentFile({ name: 'captura.png', type: 'image/png', size: 2048 }), true);
  assert.equal(validateDocumentFile({ name: 'resumen.csv', type: 'text/csv', size: 512 }), true);
  assert.equal(
    validateDocumentFile({
      name: 'contrato.docx',
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      size: 4096,
    }),
    true
  );

  assert.throws(() => validateDocumentFile(null), /archivo válido/i);
  for (const invalidSize of [0, -1, undefined, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(
      () => validateDocumentFile({ name: 'factura.pdf', type: 'application/pdf', size: invalidSize }),
      { message: 'Seleccioná un archivo válido.' }
    );
    assert.throws(
      () => validateTicketAttachment({ name: 'captura.png', type: 'image/png', size: invalidSize }),
      { message: 'Seleccioná un archivo válido.' }
    );
  }
  assert.throws(
    () => validateDocumentFile({ name: 'pesado.pdf', type: 'application/pdf', size: 10 * 1024 * 1024 + 1 }),
    /10 MB/
  );
  assert.throws(
    () => validateDocumentFile({ name: 'vector.svg', type: 'image/svg+xml', size: 512 }),
    /formato no admitido/i
  );
  assert.throws(
    () => validateDocumentFile({ name: 'pagina.html', type: 'text/html', size: 512 }),
    /formato no admitido/i
  );
  assert.throws(
    () => validateDocumentFile({ name: 'png', type: 'image/png', size: 512 }),
    /formato no admitido/i
  );
  assert.throws(
    () => validateDocumentFile({ name: '.png', type: 'image/png', size: 512 }),
    /formato no admitido/i
  );
  assert.throws(
    () => validateDocumentFile({ name: 'malware.exe', type: 'image/png', size: 512 }),
    /formato no admitido/i
  );
  assert.throws(
    () => validateDocumentFile({ name: 'captura.png', type: 'application/x-msdownload', size: 512 }),
    /formato no admitido/i
  );
});

test('extractAvatarPath extrae storage paths relativos/URLs Supabase y resetPassword no envía redirectTo', async () => {
  assert.equal(typeof authService.extractAvatarPath, 'function');
  assert.equal(typeof authService.clearAvatarUrlCache, 'function');
  assert.equal(typeof authService.resolveAvatarUrls, 'function');

  const { extractAvatarPath, clearAvatarUrlCache, resolveAvatarUrls } = authService;

  assert.equal(extractAvatarPath(null), null);
  assert.equal(extractAvatarPath(undefined), null);
  assert.equal(extractAvatarPath(''), null);
  assert.equal(extractAvatarPath('   '), null);
  assert.equal(extractAvatarPath('uid-1/avatar-123.png'), 'uid-1/avatar-123.png');
  assert.equal(
    extractAvatarPath('https://xdqaupivnwqifdhrppeu.supabase.co/storage/v1/object/public/user-avatars/uid-1/avatar-123.png'),
    'uid-1/avatar-123.png'
  );
  assert.equal(
    extractAvatarPath('https://xdqaupivnwqifdhrppeu.supabase.co/storage/v1/object/sign/user-avatars/uid-1/avatar-123.png?token=abc'),
    'uid-1/avatar-123.png'
  );
  assert.equal(extractAvatarPath('https://cdn.example.com/external/avatar.png'), null);

  clearAvatarUrlCache();
  const emptyResolved = await resolveAvatarUrls([]);
  assert.ok(emptyResolved && typeof emptyResolved === 'object');

  const authSrc = await readFile(new URL('../src/services/auth.js', import.meta.url), 'utf8');
  const resetInvokeMatch = authSrc.match(/invoke\('manage-user-emails',\s*\{[\s\S]*?\}\)/);
  assert.ok(resetInvokeMatch, 'auth.js debe invocar manage-user-emails en resetPassword');
  assert.doesNotMatch(resetInvokeMatch[0], /redirectTo/, 'resetPassword no debe enviar redirectTo a manage-user-emails');
});

// ============================================================================
// 6. Shell.js — Orden del pie del sidebar y etiqueta de rol
// ============================================================================

test('Shell.js ordena el pie del sidebar: Ticketera -> Usuario (con rol) -> Configuración -> Cerrar sesión', () => {
  const adminHtml = renderShell('<p>Contenido</p>', {
    route: 'inicio',
    profile: { id: 'u1', full_name: 'Román Perger', role: 'admin' },
    realRole: 'admin',
    effectiveRole: 'admin',
  });

  const idxTicketera = adminHtml.indexOf('href="#ticketera"');
  const idxUser = adminHtml.indexOf('class="sidebar-avatar-card');
  const idxConfig = adminHtml.indexOf('href="#configuracion"');
  const idxSignOut = adminHtml.indexOf('id="sidebar-sign-out"');

  assert.ok(idxTicketera > -1, 'Debe existir enlace #ticketera');
  assert.ok(idxUser > idxTicketera, 'El bloque de usuario debe ir después de Ticketera');
  assert.ok(idxConfig > idxUser, 'Configuración debe ir después del bloque de usuario');
  assert.ok(idxSignOut > idxConfig, 'Cerrar sesión (#sidebar-sign-out) debe ir al final después de Configuración');

  const userCardSlice = adminHtml.slice(idxUser, idxConfig);
  assert.match(userCardSlice, /sidebar-avatar-meta/);
  assert.match(userCardSlice, /Román Perger/);
  assert.match(userCardSlice, /Administrador/);

  const designerPreviewHtml = renderShell('<p>Contenido</p>', {
    route: 'inicio',
    profile: { id: 'u1', full_name: 'Román Perger', role: 'admin' },
    realRole: 'admin',
    effectiveRole: 'designer',
  });
  const previewCard = designerPreviewHtml.slice(
    designerPreviewHtml.indexOf('class="sidebar-avatar-card'),
    designerPreviewHtml.indexOf('href="#configuracion"')
  );
  assert.match(previewCard, /Diseño/);

  const designerHtml = renderShell('<p>Contenido</p>', {
    route: 'inicio',
    profile: { id: 'u2', full_name: 'Luana', role: 'designer' },
    realRole: 'designer',
    effectiveRole: 'designer',
  });
  const designerCard = designerHtml.slice(
    designerHtml.indexOf('class="sidebar-avatar-card'),
    designerHtml.indexOf('href="#configuracion"')
  );
  assert.match(designerCard, /Diseño/);
});

// ============================================================================
// 7. PerfilConfig.js — Toggle admin-only y gating de auditoría / tipo de cambio
// ============================================================================

test('PerfilConfig.js restringe "Modo de vista en interfaz" a realRole === admin y auditoría/cotización a effectiveRole === admin', () => {
  const adminHtml = renderConfiguracion({
    profile: { id: 'u1', role: 'admin' },
    realRole: 'admin',
    effectiveRole: 'admin',
    exchangeRate: 1200,
    auditLogs: [],
  });
  assert.match(adminHtml, /Modo de vista en interfaz/);
  assert.match(adminHtml, /Historial de cambios \(Auditoría\)/);
  assert.match(adminHtml, /id="exchange-rate-form"/);
  assert.match(adminHtml, /id="exchange-rate-input"/);

  // Admin simulando vista designer: conserva toggle para volver, pero oculta auditoría y edición de cotización
  const adminAsDesignerHtml = renderConfiguracion({
    profile: { id: 'u1', role: 'admin' },
    realRole: 'admin',
    effectiveRole: 'designer',
    exchangeRate: 1200,
    auditLogs: [],
  });
  assert.match(adminAsDesignerHtml, /Modo de vista en interfaz/);
  assert.doesNotMatch(adminAsDesignerHtml, /Historial de cambios \(Auditoría\)/);
  assert.doesNotMatch(adminAsDesignerHtml, /id="exchange-rate-form"/);
  assert.doesNotMatch(adminAsDesignerHtml, /id="exchange-rate-input"/);
  assert.match(adminAsDesignerHtml, /Solo un administrador puede modificar la cotización\./);

  // Designer real: sin toggle, sin auditoría, cotización solo lectura
  const designerHtml = renderConfiguracion({
    profile: { id: 'u2', role: 'designer' },
    realRole: 'designer',
    effectiveRole: 'designer',
    exchangeRate: 1200,
    auditLogs: [],
  });
  assert.doesNotMatch(designerHtml, /Modo de vista en interfaz/);
  assert.doesNotMatch(designerHtml, /Historial de cambios \(Auditoría\)/);
  assert.doesNotMatch(designerHtml, /id="exchange-rate-form"/);
  assert.doesNotMatch(designerHtml, /id="exchange-rate-input"/);
  assert.match(designerHtml, /Solo un administrador puede modificar la cotización\./);

  // Escalación bloqueada: aunque el llamador pase effectiveRole: 'admin' con realRole: 'designer', se fuerza a 'designer'
  const clampedHtml = renderConfiguracion({
    profile: { id: 'u2', role: 'designer' },
    realRole: 'designer',
    effectiveRole: 'admin',
    exchangeRate: 1200,
    auditLogs: [{ id: 'a1', table_name: 'quotes', action: 'UPDATE' }],
  });
  assert.doesNotMatch(clampedHtml, /Modo de vista en interfaz/);
  assert.doesNotMatch(clampedHtml, /Historial de cambios \(Auditoría\)/);
  assert.doesNotMatch(clampedHtml, /id="exchange-rate-form"/);
  assert.match(clampedHtml, /Solo un administrador puede modificar la cotización\./);
});

test('bindConfiguracion bloquea handlers de modo vista y cotización cuando realRole !== admin incluso con effectiveRole: admin', async () => {
  const prevDoc = globalThis.document;
  const makeEl = (extra = {}) => {
    const listeners = {};
    return {
      disabled: false,
      value: '',
      textContent: '',
      className: '',
      dataset: {},
      classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
      addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
      async dispatch(type, ev = {}) {
        for (const fn of listeners[type] || []) {
          await fn({ preventDefault() {}, currentTarget: this, target: this, ...ev });
        }
      },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      ...extra,
    };
  };

  const roleBtn = makeEl({ dataset: { roleMode: 'admin' } });
  const rateForm = makeEl();
  const rateInput = makeEl({ value: '1500' });
  const roleCalls = [];
  const rateCalls = [];

  try {
    globalThis.document = {
      querySelector: (sel) => ({
        '#exchange-rate-form': rateForm,
        '#exchange-rate-input': rateInput,
      }[sel] || null),
      querySelectorAll: (sel) => (sel === '.ui-role-mode-btn' ? [roleBtn] : []),
    };

    bindConfiguracion({
      profile: { id: 'u2', role: 'designer' },
      realRole: 'designer',
      effectiveRole: 'admin',
      onRoleModeChange: async (mode) => { roleCalls.push(mode); },
      onSaveExchangeRate: async (rate) => { rateCalls.push(rate); },
    });

    await roleBtn.dispatch('click');
    await rateForm.dispatch('submit');
    assert.deepEqual(roleCalls, []);
    assert.deepEqual(rateCalls, []);
  } finally {
    globalThis.document = prevDoc;
  }
});

// ============================================================================
// 8. Presupuestos.js — Gating no-admin y seguridad en window.open
// ============================================================================

test('Presupuestos.js deshabilita opción approved y .quote-pdf sin pdf_url para no-admin, y protege window.open', async () => {
  const quotes = [
    {
      id: 'q-draft',
      quote_number: 'PRES-2026-0001',
      status: 'draft',
      total_amount: 1000,
      currency: 'ARS',
      pdf_url: null,
      client_id: 'c1',
      created_at: '2026-12-20T12:00:00.000Z',
    },
    {
      id: 'q-approved-nopdf',
      quote_number: 'PRES-2026-0002',
      status: 'approved',
      total_amount: 2000,
      currency: 'ARS',
      pdf_url: null,
      client_id: 'c1',
      created_at: '2026-12-21T12:00:00.000Z',
    },
    {
      id: 'q-approved-withpdf',
      quote_number: 'PRES-2026-0003',
      status: 'approved',
      total_amount: 3000,
      currency: 'ARS',
      pdf_url: 'quotes/PRES-2026-0003.html',
      client_id: 'c1',
      created_at: '2026-12-22T12:00:00.000Z',
    },
  ];
  const clients = [{ id: 'c1', name: 'Cliente Test' }];

  const designerHtml = renderPresupuestos({ quotes, clients, prospects: [], role: 'designer' });

  const hasDisabledAttr = (tag) => /\sdisabled(?=\s|>|=)/.test(tag.replace(/\sclass="[^"]*"/g, ''));

  // Draft row: select habilitado, pero <option value="approved"> deshabilitada
  const draftRow = designerHtml.match(/<tr[^>]*data-id="q-draft"[\s\S]*?<\/tr>/)?.[0] || '';
  assert.ok(draftRow.length > 0);
  const designerApprovedOption = draftRow.match(/<option value="approved"[^>]*>/)?.[0] || '';
  assert.equal(hasDisabledAttr(designerApprovedOption), true);

  // Approved sin pdf_url: botón .quote-pdf deshabilitado con title explicativo
  const approvedNoPdfRow = designerHtml.match(/<tr[^>]*data-id="q-approved-nopdf"[\s\S]*?<\/tr>/)?.[0] || '';
  assert.ok(approvedNoPdfRow.length > 0);
  const noPdfBtn = approvedNoPdfRow.match(/<button[^>]*class="[^"]*\bquote-pdf\b[^"]*"[^>]*>/)?.[0] || '';
  assert.equal(hasDisabledAttr(noPdfBtn), true);
  assert.match(noPdfBtn, /title="Solo un administrador puede generar el PDF de un presupuesto aprobado"/);

  // Approved con pdf_url: botón .quote-pdf habilitado ("Ver PDF")
  const approvedWithPdfRow = designerHtml.match(/<tr[^>]*data-id="q-approved-withpdf"[\s\S]*?<\/tr>/)?.[0] || '';
  assert.ok(approvedWithPdfRow.length > 0);
  const withPdfBtn = approvedWithPdfRow.match(/<button[^>]*class="[^"]*\bquote-pdf\b[^"]*"[^>]*>/)?.[0] || '';
  assert.equal(hasDisabledAttr(withPdfBtn), false);

  // Admin: <option value="approved"> y .quote-pdf sin pdf_url habilitados
  const adminHtml = renderPresupuestos({ quotes, clients, prospects: [], role: 'admin' });
  const adminDraftRow = adminHtml.match(/<tr[^>]*data-id="q-draft"[\s\S]*?<\/tr>/)?.[0] || '';
  const adminApprovedOption = adminDraftRow.match(/<option value="approved"[^>]*>/)?.[0] || '';
  assert.equal(hasDisabledAttr(adminApprovedOption), false);

  const adminApprovedNoPdfRow = adminHtml.match(/<tr[^>]*data-id="q-approved-nopdf"[\s\S]*?<\/tr>/)?.[0] || '';
  const adminNoPdfBtn = adminApprovedNoPdfRow.match(/<button[^>]*class="[^"]*\bquote-pdf\b[^"]*"[^>]*>/)?.[0] || '';
  assert.equal(hasDisabledAttr(adminNoPdfBtn), false);

  // Contratos fuente en Presupuestos.js: sin imports de Supabase y con window.open endurecido
  const src = await readFile(new URL('../src/pages/Presupuestos.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /from\s+['"]\.\.\/lib\/supabase\.js['"]/);
  assert.match(src, /window\.open\(\s*result\.signed_url\s*,\s*'_blank'\s*,\s*'noopener,noreferrer'\s*\)/);
  assert.match(src, /const\s+win\s*=\s*window\.open\(\s*''\s*,\s*'_blank'\s*\)/);
  assert.match(src, /win\.opener\s*=\s*null/);
});

// ============================================================================
// 9. Regresiones Gate 2 — bindConfiguracion roles en main.js y trim previo a Storage
// ============================================================================

test('src/main.js pasa realRole y effectiveRole en bindConfiguracion, y Storage paths aplican trim() antes de sanitizar file.name', async () => {
  const mainSrc = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  const bindConfigCall = mainSrc.match(/routeMod\.bindConfiguracion\(\{[\s\S]*?\n\s{4}\}\);/)?.[0] || '';
  assert.ok(bindConfigCall.length > 0, 'src/main.js debe invocar routeMod.bindConfiguracion({ ... })');
  assert.match(bindConfigCall, /^\s*realRole\s*(?:,|:)/m);
  assert.match(bindConfigCall, /^\s*effectiveRole\s*(?:,|:)/m);

  const facturacionSrc = await readFile(new URL('../src/pages/FacturacionReportes.js', import.meta.url), 'utf8');
  assert.match(
    facturacionSrc,
    /const\s+safeName\s*=\s*String\(file\.name\s*\|\|\s*''\)\.trim\(\)\.replace\(/
  );

  const ticketsSrc = await readFile(new URL('../src/services/tickets.js', import.meta.url), 'utf8');
  assert.match(
    ticketsSrc,
    /const\s+cleanName\s*=\s*String\(file\.name\s*\|\|\s*'captura\.png'\)\.trim\(\)\.replace\(/
  );
});

// ============================================================================
// 10. Migración 027_decouple_eod_cron_url.sql — Desacoplamiento de URL cron EOD
// ============================================================================

test('027_decouple_eod_cron_url.sql crea private.runtime_config, desacopla URL y endurece trigger EOD', async () => {
  const sql = await readFile(
    new URL('../supabase/migrations/027_decouple_eod_cron_url.sql', import.meta.url),
    'utf8'
  );

  // Tabla private.runtime_config sin acceso para public, anon, authenticated
  assert.match(sql, /create schema if not exists private/i);
  assert.match(sql, /create table if not exists private\.runtime_config\s*\(/i);
  assert.match(sql, /revoke all on table private\.runtime_config from public,\s*anon,\s*authenticated/i);

  // Sin referencia hardcodeada al proyecto origen
  assert.doesNotMatch(
    sql,
    /ukzgeocagnanjlwzkger/i,
    '027_decouple_eod_cron_url.sql no debe hardcodear ukzgeocagnanjlwzkger'
  );

  // Definición segura de private.trigger_eod_email_edge_function()
  const fnMatch = sql.match(
    /create or replace function private\.trigger_eod_email_edge_function\(\)[\s\S]*?\$\$;/i
  );
  assert.ok(fnMatch, 'Debe redefinirse private.trigger_eod_email_edge_function()');
  const fnBody = fnMatch[0];

  assert.match(fnBody, /security definer/i);
  assert.match(fnBody, /set search_path\s*=\s*public,\s*private,\s*extensions,\s*vault/i);

  // Early return cuando v_secret o v_base_url faltan o están vacíos
  assert.match(
    fnBody,
    /if\s+v_secret\s+is\s+null\s+or\s+length\(trim\(v_secret\)\)\s*=\s*0\s+then\s+return;/i
  );
  assert.match(
    fnBody,
    /if\s+v_base_url\s+is\s+null\s+or\s+length\(trim\(v_base_url\)\)\s*=\s*0\s+then\s+return;/i
  );

  // Revoke execute en la función privada
  assert.match(
    sql,
    /revoke execute on function private\.trigger_eod_email_edge_function\(\) from public,\s*anon,\s*authenticated/i
  );
});
