import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE).href);
const root = pathToFileURL(process.env.URBANFIX_ROOT + '/');
const outputs = new URL('../dist/commercial-workspace/', import.meta.url);
await mkdir(outputs, { recursive: true });
const owner = '11111111-1111-4111-8111-111111111111';
const id = suffix => '22222222-2222-4222-8222-22222222222' + suffix;
const host = 'jfqutuptbrgtwbofpawp.supabase.co';
const today = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
const timestamp = today + 'T12:00:00Z';
const contact = { id: id(1), technician_user_id: owner, name: 'Lucía Benítez', email: 'lucia@example.invalid',
  phone: '011 1234 5678', address: 'Domicilio de ejemplo', notes: '', updated_at: timestamp };
const contacts = [contact, { ...contact, id: id(2), name: 'Martín Gutiérrez', phone: '011 8765 4321', email: '', address: '' }];
const quote = { id: id(3), user_id: owner, client_contact_id: contact.id, title: 'Instalación sanitaria',
  client_name: contact.name, quote_number: 'UF-QA-01', status: 'approved', created_at: timestamp, archived_at: null,
  deleted_at: null, total_amount: 180000, paid_amount: 60000 };
const receipts = [{ id: id(4), quote_id: quote.id, user_id: owner, amount: 50000, total_paid: 60000,
  received_on: today, baseline_amount: null, revision: 0, voided: false }];
const user = { id: owner, email: 'commercial@example.invalid', aud: 'authenticated', role: 'authenticated',
  app_metadata: { provider: 'google', providers: ['google'] },
  user_metadata: { app_audience: 'tecnico', full_name: 'Perfil de prueba', phone: '00000000', business_name: 'UrbanFix QA', city: 'Buenos Aires' } };
const exp = Math.floor(Date.now() / 1000) + 3600;
const token = [Buffer.from('{"alg":"HS256"}').toString('base64url'), Buffer.from(JSON.stringify({ sub: owner, aud: 'authenticated', exp })).toString('base64url'), 'fixture'].join('.');
const db = new PGlite();
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE, headless: true });

const finance = async (name, body) => {
  const parameters = {
    finance_snapshot_v4: ['p_month', 'p_section', 'p_page'],
    finance_add_entry_v3: ['p_id', 'p_kind', 'p_amount_cents', 'p_occurred_on', 'p_description', 'p_category', 'p_plan_id', 'p_expense_type', 'p_fixed_cost_id', 'p_expected_income_id'],
    finance_save_plan: ['p_id', 'p_version', 'p_values'],
    finance_save_fixed_series: ['p_id', 'p_version', 'p_values'],
    finance_save_expected_income: ['p_id', 'p_version', 'p_values'],
    finance_void_entry: ['p_id'],
  }[name];
  assert.ok(parameters);
  const placeholders = parameters.map((_, index) => '$' + (index + 1)).join(',');
  return (await db.query('select to_jsonb(public.' + name + '(' + placeholders + ')) as value',
    parameters.map(key => body[key]))).rows[0].value;
};
const newEntry = (entryId, amount, kind, description) => finance('finance_add_entry_v3', {
  p_id: entryId, p_kind: kind, p_amount_cents: amount, p_occurred_on: today, p_description: description,
  p_category: kind === 'income' ? 'trabajos' : 'materiales', p_plan_id: null, p_expense_type: 'other',
  p_fixed_cost_id: null, p_expected_income_id: null,
});
try {
  await db.exec("create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);"
    + "create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;"
    + "grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;"
    + "insert into auth.users values ('" + owner + "');");
  for (const file of ['20261022022306_technician_finance.sql', '20261022134634_technician_finance_fixed_expenses.sql',
    '20261022155029_technician_finance_expected_income.sql', '20261022184957_technician_finance_cash_planning.sql']) {
    await db.exec(await readFile(new URL('supabase/migrations/' + file, root), 'utf8'));
  }
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [owner]);
  await newEntry(id(5), 15000000, 'income', 'Servicios del mes');
  await newEntry(id(6), 4500000, 'expense', 'Compra de materiales');
  await finance('finance_save_plan', { p_id: id(7), p_version: 0, p_values: {
    kind: 'debt', title: 'Proveedor de herramientas', target_cents: 4200000, monthly_cents: 1000000, target_date: null, target_month: null,
  } });
  const width = Number(process.env.MOBILE_WIDTH || 390);
  const context = await browser.newContext({ viewport: { width, height: 850 } });
  await context.addInitScript(({ host, user, token, exp }) => localStorage.setItem('sb-' + host.split('.')[0] + '-auth-token',
    JSON.stringify({ access_token: token, refresh_token: 'fixture', expires_at: exp, token_type: 'bearer', user })), { host, user, token, exp });
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    const json = (value, status = 200, headers = {}) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(value), headers });
    const list = rows => json(rows, 200, { 'Content-Range': rows.length ? '0-' + (rows.length - 1) + '/' + rows.length : '*/0',
      'Access-Control-Expose-Headers': 'Content-Range' });
    if (url.pathname === '/api/functions/quote-workflow') {
      const { action, data } = req.postDataJSON();
      if (action === 'list_cash') return json({ ok: true, owner_id: owner, quotes: [quote], receipts: receipts.filter(row => !row.voided) });
      if (action === 'record_receipt') {
        assert.equal(data.quote_id, quote.id);
        assert.equal(data.expected_paid_amount, quote.paid_amount);
        quote.paid_amount += data.amount;
        const saved = { id: data.request_id, quote_id: quote.id, user_id: owner, amount: data.amount, received_on: data.received_on,
          total_paid: quote.paid_amount, baseline_amount: null, revision: 0, voided: false };
        receipts.unshift(saved);
        return json({ ok: true, quote, receipt: saved });
      }
      if (action === 'adjust_receipt') {
        const entry = receipts.find(row => row.id === data.receipt_id);
        assert.equal(data.quote_id, quote.id);
        assert.equal(data.expected_revision, entry.revision);
        entry.revision++;
        quote.paid_amount += (data.amount || 0) - entry.amount;
        Object.assign(entry, { baseline_amount: 10000, total_paid: quote.paid_amount, voided: data.kind === 'void',
          ...(data.kind === 'correct' ? { amount: data.amount, received_on: data.received_on } : {}) });
        return json({ ok: true, adjustment: { id: data.request_id, quote_id: quote.id, receipt_id: entry.id,
          user_id: owner, revision: entry.revision, amount: data.amount ?? null, received_on: data.received_on } });
      }
      if (action === 'save_client') {
        const saved = { ...data, id: id(9), technician_user_id: owner, updated_at: timestamp };
        contacts.push(saved);
        return json({ ok: true, client: saved });
      }
      return json({ ok: true, quote });
    }
    if (url.pathname === '/api/functions/supabase-technician-data') {
      return json({ ok: true, supabase_user_id: owner, tasks: [], jobs: [], quotes: [], notifications: [], opportunities: [], appointments: [] });
    }
    if (['localhost', '127.0.0.1'].includes(url.hostname)) return route.continue();
    if (url.hostname !== host) return route.abort();
    if (url.pathname.startsWith('/auth/')) return json(user);
    if (url.pathname.endsWith('/profiles')) return json({ id: owner, ...user.user_metadata, access_granted: true, profile_published: true });
    if (url.pathname.endsWith('/technician_clients')) {
      assert.equal(url.searchParams.get('technician_user_id'), 'eq.' + owner);
      if (req.method() === 'PATCH') {
        const row = contacts.find(item => url.searchParams.get('id') === 'eq.' + item.id);
        assert.ok(row);
        assert.equal(url.searchParams.get('updated_at'), 'eq.' + row.updated_at);
        Object.assign(row, req.postDataJSON());
        return json(row);
      }
      return list(contacts);
    }
    if (url.pathname.endsWith('/quotes')) {
      const contactFilter = url.searchParams.get('client_contact_id');
      return list(!contactFilter || contactFilter === 'eq.' + contact.id ? [quote] : []);
    }
    if (url.pathname.endsWith('/professional_cash_effective_receipts')) {
      assert.equal(url.searchParams.get('quote_id'), 'eq.' + quote.id);
      return list(receipts);
    }
    if (url.pathname.startsWith('/rest/v1/rpc/finance_')) {
      try { return json(await finance(url.pathname.split('/').at(-1), req.postDataJSON())); }
      catch (error) { return json({ code: error.code, message: error.message }, 400); }
    }
    if (req.method() === 'DELETE' && url.pathname.endsWith('/technician_finance_plans')) {
      assert.equal(url.searchParams.get('owner_id'), 'eq.' + owner);
      const params = ['owner_id', 'id', 'version'].map(key => url.searchParams.get(key).slice(3));
      try {
        const deleted = await db.query('delete from public.technician_finance_plans where owner_id=$1 and id=$2 and version=$3 returning id', params);
        return json(deleted.rows[0] ?? null);
      } catch (error) {
        return json({ code: error.code, message: error.message }, 409);
      }
    }
    return list([]);
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  await page.routeWebSocket('**/realtime/**', socket => socket.close());
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const heading = name => page.getByRole('heading', { name, exact: true });
  const button = name => page.getByRole('button', { name, exact: true });
  const tab = name => page.getByRole('tab', { name, exact: true });
  const field = name => page.getByRole('textbox', { name, exact: true });
  const picture = name => page.screenshot({
    path: fileURLToPath(new URL(name + '-' + width + '.png', outputs)), animations: 'disabled', timeout: 60000,
  });
  try {
    await page.goto(process.env.MOBILE_TEST_URL || 'http://localhost:8084/', { waitUntil: 'domcontentloaded', timeout: 120000 });
    await heading('Dashboard').waitFor({ timeout: 120000 });
    await tab('Más').click();
    await heading('Gestión profesional').waitFor();
    await button('Caja').click();
    await heading('Caja').waitFor();
    await page.getByText('Cobrado en el mes').waitFor();
    await picture('caja');
    await button('Ver pendientes').click();
    await button('Registrar cobro').click();
    await field('Importe recibido').fill('7000');
    await button('Confirmar cobro').click();
    await page.getByText('Cobro registrado.', { exact: true }).waitFor();
    assert.equal(quote.paid_amount, 67000);
    await button('Historial del presupuesto').click();
    await heading('Historial de cobros').waitFor();
    await page.getByRole('button', { name: /^Corregir cobro/ }).first().click();
    await field('Importe corregido').fill('8000');
    await button('Guardar corrección').click();
    await page.getByText('Cobro corregido.', { exact: true }).waitFor();
    assert.equal(quote.paid_amount, 68000);
    await button('Cerrar').click();
    await button('Volver').click();

    await button('Clientes').click();
    await field('Buscar clientes').fill('lucia');
    await button('Ver cliente Lucía Benítez').click();
    await button('Abrir presupuesto Instalación sanitaria').waitFor();
    await picture('cliente');
    await button('Editar contacto').click();
    await field('Teléfono').fill('011 3333 4444');
    await button('Guardar contacto').click();
    await page.getByText('011 3333 4444', { exact: true }).last().waitFor();
    assert.equal(contact.phone, '011 3333 4444');
    await button('Nuevo proyecto con este cliente').click();
    await heading('Nuevo proyecto').waitFor();
    await page.waitForFunction(name => document.querySelector('input[aria-label="Cliente (opcional)"]')?.value === name, contact.name);
    page.once('dialog', dialog => dialog.accept());
    await button('Volver').click();
    await heading('Clientes').waitFor();
    await button('Nuevo cliente').click();
    await field('Nombre').fill('Sol Pérez');
    await button('Guardar contacto').click();
    await heading('Sol Pérez').waitFor();
    assert.ok(contacts.some(row => row.name === 'Sol Pérez'));
    await button('Cerrar').click();
    await button('Volver').click();

    await button('Finanzas').click();
    await page.getByText('Saldo del mes', { exact: true }).waitFor();
    await picture('finanzas');
    await tab('Movimientos').click();
    await button('Registrar gasto').click();
    await field('Concepto').fill('Movilidad de prueba');
    await field('Importe').fill('2500,50');
    await tab('Transporte').click();
    await button('Guardar').click();
    await page.getByText('Movimiento registrado.', { exact: true }).waitFor();
    const movement = page.getByText('Movilidad de prueba', { exact: true }).locator('xpath=../..');
    await movement.getByRole('button', { name: 'Anular movimiento' }).click();
    await button('Confirmar anulación').click();
    await page.getByText('Movimiento anulado.', { exact: true }).waitFor();
    await movement.getByText('Anulado', { exact: true }).waitFor();
    await tab('Deudas').click();
    await button('Registrar pago de deuda').click();
    await field('Importe').fill('10000');
    await button('Guardar').click();
    await page.getByText('Movimiento registrado.', { exact: true }).waitFor();
    const debts = await finance('finance_snapshot_v4', { p_month: today.slice(0, 7) + '-01', p_section: 'debts', p_page: 0 });
    assert.equal(debts.summary.debt_cents, '3200000');
    await tab('Metas').click();
    await button('Nueva meta').click();
    await field('Nombre').fill('Ahorro para herramientas');
    await field('Importe').fill('25000');
    await button('Guardar').click();
    await page.getByText('Ahorro para herramientas', { exact: true }).waitFor();
    await button('Eliminar meta').click();
    await button('Confirmar eliminación').click();
    await page.getByText('Registro eliminado.', { exact: true }).waitFor();
    assert.equal((await finance('finance_snapshot_v4', { p_month: today.slice(0, 7) + '-01', p_section: 'goals', p_page: 0 })).total, 0);
    await tab('Resumen').click();
    await button('Ver gastos fijos').click();
    await button('Programar gasto fijo').click();
    await field('Nombre').fill('Alquiler de taller');
    await field('Importe').fill('12000');
    await button('Guardar').click();
    await page.getByText('Alquiler de taller', { exact: true }).waitFor();
    assert.equal((await finance('finance_snapshot_v4', { p_month: today.slice(0, 7) + '-01', p_section: 'fixed', p_page: 0 })).summary.fixed_pending_cents, '1200000');
    assert.equal(quote.paid_amount, 68000);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ width, cashReceiptAndCorrection: true, contacts: true, financePostgres: true, passed: true }));
  } catch (error) {
    await picture('error').catch(() => {});
    console.error(errors);
    throw error;
  } finally {
    await context.close();
  }
} finally {
  await browser.close();
  await db.close();
}
