import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE, headless: true });
const artifacts = new URL('../dist/operational-map/', import.meta.url); await mkdir(artifacts, { recursive: true });
const owner = '11111111-1111-4111-8111-111111111111', host = 'jfqutuptbrgtwbofpawp.supabase.co';
const live = process.env.MAP_LIVE_TILES === '1';
const user = { id: owner, email: 'map@example.invalid', aud: 'authenticated', role: 'authenticated',
  app_metadata: { provider: 'google', providers: ['google'] },
  user_metadata: { app_audience: 'tecnico', full_name: 'Prueba de mapa', phone: '00000000', business_name: 'UrbanFix QA', city: 'Buenos Aires' } };
const exp = Math.floor(Date.now() / 1000) + 3600;
const token = [Buffer.from('{"alg":"HS256"}').toString('base64url'), Buffer.from(JSON.stringify({ sub: owner, aud: 'authenticated', exp })).toString('base64url'), 'fixture'].join('.');
const ids = ['public', 'assigned', 'missing', 'zero', 'completed', 'direct'].reduce((acc, key, index) => {
  acc[key] = '22222222-2222-4222-8222-22222222222' + index;
  return acc;
}, {});
const row = (key, title, extra = {}) => ({ id: ids[key], title, status: 'published', mode: 'marketplace',
  city: 'Buenos Aires', category: 'Electricidad', public_lat: -34.6, public_lng: -58.38, ...extra });
const payload = { ok: true, supabase_user_id: owner, matches: [
  { request_id: ids.direct, technician_id: owner, quote_status: 'submitted', response_type: 'application' },
], requests: [
  row('public', 'Reparar una pérdida de agua', { category: 'Plomería', urgency: 'alta', city: 'Palermo', description: 'Pierde agua debajo de la pileta de la cocina.',
    public_lat: -34.5828, public_lng: -58.4279, address: 'Domicilio privado QA', location_lat: -34.57, location_lng: -58.42 }),
  row('assigned', 'Revisar el tablero eléctrico', { mode: 'direct', status: 'scheduled',
    assigned_technician_id: owner, location_lat: -34.615, location_lng: -58.414, version: 1 }),
  row('direct', 'Pintar el frente de la casa', { category: 'Pintura', mode: 'direct', status: 'direct_sent',
    target_technician_id: owner, public_lat: -34.58, public_lng: -58.405 }),
  row('missing', 'Sin coordenadas', { public_lat: null, public_lng: '' }),
  row('zero', 'Coordenadas antiguas', { public_lat: 0, public_lng: 0 }),
  row('completed', 'Trabajo terminado', { status: 'completed' }),
] };
const tile = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3ioAAAAASUVORK5CYII=', 'base64');
try {
 for (const width of (process.env.MAP_TEST_WIDTHS || '320,390,1440').split(',').map(Number)) {
  const context = await browser.newContext({ viewport: { width, height: width === 320 ? 680 : 850 } });
  const errors = [], urls = []; let badHtml = false, badTiles = !live, calls = 0;
  await context.addInitScript(({ host, user, token, exp }) => localStorage.setItem(`sb-${host.split('.')[0]}-auth-token`, JSON.stringify({ access_token: token, refresh_token: 'fixture', expires_at: exp, token_type: 'bearer', user })), { host, user, token, exp });
  await context.route('**/*', async (route) => {
    const request = route.request(), url = new URL(request.url());
    const json = (value) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(value) });
    if (url.pathname === '/api/functions/supabase-technician-data') {
      assert.equal(request.method(), 'POST');
      const input = request.postDataJSON();
      const scoped = { ok: true, supabase_user_id: owner, request_id: input.request_id };
      if (input.op === 'home') return json({ ...scoped, day: input.day, profile: { id: owner }, as_of: new Date().toISOString(),
        summary: { pending: 0, overdue: 0, today: 0, active_jobs: 1, unscheduled: 0, quotes: 0, upcoming: 0,
          notifications: 0, unread: 0, receivable: null, collected: null, quote_totals_complete: false },
        tasks: [], jobs: [], quotes: [], appointments: [], notifications: [], opportunities: [] });
      if (input.op === 'opportunity_detail') {
        const opportunity = payload.requests.find(entry => entry.id === input.request_id);
        return json({ ...scoped, request: { ...opportunity, version: 1, photo_count: 0, proposal: null, files_allowed: false, can_offer: true } });
      }
      if (input.op === 'job_detail') {
        assert.equal(input.request_id, ids.assigned);
        return json({ ...scoped, job: payload.requests.find(entry => entry.id === input.request_id), quote: null, appointment: null });
      }
      if (input.op === 'job_history') return json({ ...scoped, page: input.page, page_size: 20, total: 0, events: [] });
      assert.deepEqual(input, { op: 'dashboard' }); calls++;
      if (badHtml) return route.fulfill({ contentType: 'text/html', body: '<html>Old web route</html>' });
      return json(payload);
    }
    assert.ok(!url.pathname.includes('/api/tecnico/requests/nearby'), 'No obsolete API request');
    if (['127.0.0.1', 'localhost'].includes(url.hostname)) return route.continue();
    if (url.hostname === host) {
      if (url.pathname.startsWith('/auth/')) return json(user);
      if (url.pathname.endsWith('/profiles')) return json({ id: owner, full_name: 'Prueba', email: user.email, phone: '00000000', city: 'Pilar', business_name: 'Prueba', access_granted: true, profile_published: true, service_lat: -34.45, service_lng: -58.9, service_radius_km: 20 });
      return json([]);
    }
    if (url.hostname === 'tile.openstreetmap.org') {
      urls.push(request.url());
      if (live) return route.continue();
      return badTiles ? route.fulfill({ status: 503, body: '' }) : route.fulfill({ contentType: 'image/png', body: tile });
    }
    return route.abort();
  });
  const page = await context.newPage(); page.setDefaultTimeout(60000);
  await page.routeWebSocket('**/realtime/**', (socket) => socket.close());
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await page.goto(process.env.MOBILE_TEST_URL || 'http://127.0.0.1:8082/', { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor({ timeout: 180000 });
    await page.getByRole('tab', { name: 'Mapa operativo', exact: true }).click();
    const map = page.getByRole('region', { name: 'Mapa geográfico de solicitudes', exact: true });
    const marker = title => map.getByLabel('Ver en mapa: ' + title, { exact: true });
    const markerCount = () => map.locator('.leaflet-marker-icon').count();
    const search = page.getByRole('textbox', { name: 'Buscar solicitudes' });
    const preview = page.getByTestId('selected-operational-request');
    const publicTitle = payload.requests[0].title, assignedTitle = payload.requests[1].title, directTitle = payload.requests[2].title;
    const screenshot = name => page.screenshot({ path: fileURLToPath(new URL(name + '-' + width + '.png', artifacts)) });
    const waitForTiles = () => page.waitForFunction(() => [...document.querySelectorAll('.leaflet-tile-loaded')]
      .some(tile => tile.naturalWidth >= 256 && getComputedStyle(tile).opacity === '1'));
    const selectFilter = async (from, to) => {
      await page.getByRole('button', { name: 'Filtrar solicitudes: ' + from, exact: true }).click();
      await page.getByRole('radio', { name: to, exact: true }).click();
    };

    await page.getByRole('tab', { name: 'Mapa, 3', exact: true }).waitFor();
    await marker(publicTitle).waitFor();
    assert.equal(await markerCount(), 3);
    assert.equal(await page.getByTestId('operational-request-' + ids.completed).count(), 0);
    await map.getByRole('link', { name: 'OpenStreetMap', exact: true }).waitFor();
    if (live) {
      await waitForTiles();
      await screenshot('mapa-operativo');
    } else {
      await page.getByText('No se pudo cargar la cartografia.', { exact: true }).waitFor();
      badTiles = false;
      await page.getByRole('button', { name: 'Reintentar cartografia' }).click();
      await page.getByText('No se pudo cargar la cartografia.', { exact: true }).waitFor({ state: 'hidden' });
    }
    await marker(publicTitle).click();
    await preview.getByRole('heading', { name: publicTitle, exact: true }).waitFor();
    await preview.getByText(/Palermo · Ubicación aproximada/).waitFor();
    await preview.getByText('Urgente', { exact: true }).waitFor();
    assert.equal(await preview.getByText(/Domicilio privado QA/).count(), 0);
    if (live) {
      await waitForTiles();
      await screenshot('mapa-operativo-solicitud');
    }
    await preview.getByRole('button', { name: 'Ver solicitud ' + publicTitle, exact: true }).click();
    await page.getByRole('heading', { name: 'Pedido y respuesta profesional' }).waitFor();
    await page.getByText(publicTitle, { exact: true }).last().waitFor();
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await marker(publicTitle).waitFor();

    await search.fill('plomeria palermo');
    await page.getByRole('tab', { name: 'Mapa, 1', exact: true }).waitFor();
    await marker(assignedTitle).waitFor({ state: 'hidden' });
    assert.equal(await markerCount(), 1);
    await page.getByRole('button', { name: 'Limpiar búsqueda' }).click();
    await selectFilter('Todas', 'Urgentes');
    await page.getByRole('tab', { name: 'Lista, 1', exact: true }).waitFor();
    assert.equal(await markerCount(), 1);
    await selectFilter('Urgentes', 'Directas');
    await marker(directTitle).waitFor();
    assert.equal(await markerCount(), 2);
    await selectFilter('Directas', 'Respondidas');
    await page.getByRole('tab', { name: 'Mapa, 1', exact: true }).waitFor();
    await marker(assignedTitle).waitFor({ state: 'hidden' });
    await selectFilter('Respondidas', 'Todas');
    await page.getByRole('button', { name: 'Ver lista completa, incluye solicitudes sin ubicación' }).click();
    await page.getByRole('tab', { name: 'Lista, 5', exact: true }).waitFor();
    const missing = page.getByTestId('operational-request-' + ids.missing);
    await missing.getByText('Buenos Aires · Sin ubicación en el mapa', { exact: true }).waitFor();
    assert.equal(await missing.getByRole('button', { name: /^Ubicar/ }).count(), 0);
    assert.equal(await page.getByTestId('operational-request-' + ids.completed).count(), 0);
    if (live) await screenshot('mapa-operativo-lista');
    await page.getByRole('button', { name: 'Ubicar ' + assignedTitle, exact: true }).click();
    await preview.getByText('Asignada a vos', { exact: true }).waitFor();
    await marker(assignedTitle).waitFor();
    await preview.getByRole('button', { name: 'Ver trabajo ' + assignedTitle, exact: true }).click();
    await page.getByRole('heading', { name: 'Detalle del trabajo', exact: true }).waitFor();
    await page.getByText(assignedTitle, { exact: true }).last().waitFor();
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();

    badHtml = true;
    const refresh = page.getByRole('button', { name: 'Actualizar solicitudes', exact: true });
    await refresh.click();
    await page.getByText(/No se pudo actualizar\. Se conserva/).waitFor();
    assert.equal(await markerCount(), 3);
    badHtml = false;
    await refresh.click();
    await page.getByText(/No se pudo actualizar\. Se conserva/).waitFor({ state: 'hidden' });
    await search.fill('Sin coordenadas');
    await page.getByText('Estas solicitudes no tienen ubicación en el mapa.').waitFor();
    assert.equal(await map.count(), 0);
    await page.getByRole('button', { name: 'Ver lista de solicitudes' }).click();
    await missing.getByRole('button', { name: /^Ver solicitud/ }).waitFor();
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    console.log(JSON.stringify({ width, requests: 5, markers: 3, liveCartography: live, tileRequests: urls.length, apiCalls: calls, passed: true }));
  } catch (error) {
    await page.screenshot({ path: fileURLToPath(new URL(`failure-${width}.png`, artifacts)), timeout: 10000 }).catch(() => {});
    console.error(errors); throw error;
  } finally { await context.close(); }
 }
} finally { await browser.close(); }
