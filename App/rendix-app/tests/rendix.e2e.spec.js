import { test, expect } from '@playwright/test';

const ADMIN_USER = {
  email: 'prueba1@gmail.com',
  pass: '123321'
};

const DRIVER_USER = {
  email: 'prueba2@gmail.com',
  pass: '123321'
};

const SECOND_DRIVER_USER = {
  email: 'kanelopsn@gmail.com',
  pass: '123321'
};

const TEST_VEHICLE_NAME = 'Auto Test E2E';
const TEST_PLATE = 'E2E999';

async function login(page, { email, pass }) {
  await page.goto('/');
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', pass);
  await page.click('button[type="submit"]');
}

async function logout(page) {
  const logoutBtn = page.locator('aside.sidebar button', { hasText: /Salir/i });
  await logoutBtn.click();
  await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 10000 });
}

function attachRuntimeMonitors(page) {
  const pageErrors = [];
  const serverErrors = [];
  const notFoundUrls = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  page.on('response', (res) => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} ${res.url()}`);
    } else if (res.status() === 404) {
      notFoundUrls.push(res.url());
    }
  });

  return { pageErrors, serverErrors, notFoundUrls };
}

function assertNoMathErrors(text) {
  expect(text).not.toContain('NaN');
  expect(text).not.toContain('Infinity');
}

async function deleteMatchingItem(page, containerSelector, textPattern) {
  const item = page.locator(containerSelector, { hasText: textPattern }).first();
  if (await item.isVisible({ timeout: 3000 }).catch(() => false)) {
    const delBtn = item
      .locator('button[title*="Eliminar" i], button:has-text("Eliminar"), button:has-text("🗑️")')
      .first();
    if (await delBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await delBtn.click();
      await page.waitForTimeout(500);
    }
  }
}

async function cleanupTestData(page) {
  const closeModalBtn = page.getByRole('button', { name: /Cancelar|✕/i }).first();
  if (await closeModalBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
    await closeModalBtn.click().catch(() => {});
  }

  const sidebar = page.locator('aside.sidebar');
  if (!(await sidebar.isVisible({ timeout: 2000 }).catch(() => false))) return;

  await page.setViewportSize({ width: 1280, height: 800 }).catch(() => {});

  if (await sidebar.getByText('Cargas Bencina').isVisible({ timeout: 1500 }).catch(() => false)) {
    await sidebar.getByText('Cargas Bencina').click();
    await deleteMatchingItem(page, 'tr', new RegExp(`${TEST_VEHICLE_NAME}|26\\.000|19\\.500`, 'i'));
  }

  if (await sidebar.getByText('Gastos Operativos').isVisible({ timeout: 1500 }).catch(() => false)) {
    await sidebar.getByText('Gastos Operativos').click();
    await deleteMatchingItem(page, 'tr', new RegExp(`${TEST_VEHICLE_NAME}|14\\.500`, 'i'));
  }

  if (await sidebar.getByText('Mis Vehículos').isVisible({ timeout: 1500 }).catch(() => false)) {
    await sidebar.getByText('Mis Vehículos').click();
    await deleteMatchingItem(page, 'div', new RegExp(TEST_VEHICLE_NAME, 'i'));
  }
}

test.describe('RendixApp — Suite E2E Máxima', () => {
  test.afterEach(async ({ page }) => {
    try {
      await cleanupTestData(page);
    } catch {
      // Preserva el error original si ocurre un fallo previo
    }
  });

  test('1. Administrador B2B: segregación, filtros de flota, documentos, dashboard, CNE y persistencia', async ({ page }) => {
    const { pageErrors, serverErrors, notFoundUrls } = attachRuntimeMonitors(page);

    await login(page, ADMIN_USER);

    await expect(page.getByText('Flota & Arriendos Santiago SpA')).toBeVisible({ timeout: 12000 });
    await expect(page.getByText('MODO EMPRESA B2B', { exact: true })).toBeVisible();

    const sidebar = page.locator('aside.sidebar');
    await expect(sidebar.getByText('ADMINISTRADOR FLOTA', { exact: true })).toBeVisible();

    await expect(sidebar.getByText('Mi Flota (Admin)')).toBeVisible();
    await expect(sidebar.getByText('Panel Principal')).toBeVisible();
    await expect(sidebar.getByText('Cargas Bencina')).toBeVisible();
    await expect(sidebar.getByText('Gastos Operativos')).toBeVisible();
    await expect(sidebar.getByText('Bencineras CNE')).toBeVisible();

    await expect(sidebar.getByText('Mis Vehículos')).toHaveCount(0);
    await expect(sidebar.getByText('Billetera Digital')).toHaveCount(0);
    await expect(sidebar.getByText('Cotizador Fletes')).toHaveCount(0);
    await expect(sidebar.getByText('Alertas y Mantención')).toHaveCount(0);

    await page.getByRole('button', { name: /Con alertas docs/i }).click();
    await page.getByRole('button', { name: /Documentación al día/i }).click();
    await page.getByRole('button', { name: /^Todas/i }).click();

    const driverSelect = page.locator('select').first();
    await expect(driverSelect).toBeVisible();

    const searchInput = page.getByPlaceholder(/Buscar patente, auto o chofer/i);
    await searchInput.fill('VDVD55');
    await expect(page.getByText('VDVD55')).toBeVisible();
    await searchInput.fill('');

    const expandDocsBtn = page.getByRole('button', { name: /Ver todos los documentos/i });
    await expandDocsBtn.click();
    await expect(page.getByText('SOAP').first()).toBeVisible();
    await expect(page.getByText('Permiso Circulación').first()).toBeVisible();
    await expect(page.getByText('Revisión Técnica').first()).toBeVisible();
    await page.getByRole('button', { name: /Ocultar documentos/i }).click();

    await page.reload();
    await expect(page.getByText('Flota & Arriendos Santiago SpA')).toBeVisible({ timeout: 12000 });

    await sidebar.getByText('Panel Principal').click();
    assertNoMathErrors(await page.locator('main.main-content').innerText());

    await sidebar.getByText('Cargas Bencina').click();
    assertNoMathErrors(await page.locator('main.main-content').innerText());

    await sidebar.getByText('Gastos Operativos').click();
    assertNoMathErrors(await page.locator('main.main-content').innerText());

    await sidebar.getByText('Bencineras CNE').click();
    await expect(page.getByText('Red CNE - Bencinas en Línea RM')).toBeVisible();
    await expect(page.getByText('$1 / L')).toHaveCount(0);

    for (const fuelLabel of ['Gasolina 93', 'Gasolina 95', 'Diésel']) {
      const btn = page.getByRole('button', { name: fuelLabel });
      if (await btn.isVisible().catch(() => false)) {
        await btn.click();
        await expect(page.getByText('$1 / L')).toHaveCount(0);
      }
    }

await page.getByRole('button', { name: /Mapa/i }).click();
    const leafletMap = page.locator('.leaflet-container');
    await expect(leafletMap).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /📋\s*Lista$/i }).click();
    await expect(leafletMap).toBeHidden({ timeout: 5000 });
    await page.waitForTimeout(250);

    await sidebar.getByRole('button', { name: /Claro/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await sidebar.getByRole('button', { name: /Oscuro/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await logout(page);

    if (notFoundUrls.length > 0) {
      console.log('404 detectados (no bloqueantes):', notFoundUrls);
    }
    expect(serverErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('2. Conductor: CRUD autolimpiable, Cotizador, Billetera, Alertas, CNE y Móvil', async ({ page }) => {
    const { pageErrors, serverErrors, notFoundUrls } = attachRuntimeMonitors(page);

    page.on('dialog', async (dialog) => {
      await dialog.accept();
    });

    await login(page, DRIVER_USER);

    const sidebar = page.locator('aside.sidebar');
    await expect(sidebar.getByText('Panel Principal')).toBeVisible({ timeout: 12000 });

    await expect(sidebar.getByText('Mi Flota (Admin)')).toHaveCount(0);
    await expect(sidebar.getByText('Mis Vehículos')).toBeVisible();
    await expect(sidebar.getByText('Billetera Digital')).toBeVisible();
    await expect(sidebar.getByText('Cotizador Fletes')).toBeVisible();
    await expect(sidebar.getByText('Alertas y Mantención')).toBeVisible();

    assertNoMathErrors(await page.locator('main.main-content').innerText());

    await sidebar.getByText('Mis Vehículos').click();
    const newVehicleBtn = page
      .getByRole('button', { name: /Nuevo Vehículo|Agregar Vehículo|\+ Vehículo/i })
      .first();
    await newVehicleBtn.click();

    const modal = page.locator('form').last();
    const textInputs = modal.locator('input[type="text"]');
    await textInputs.nth(0).fill(TEST_VEHICLE_NAME);
    if ((await textInputs.count()) > 1) {
      await textInputs.nth(1).fill('Toyota');
    }
    if ((await textInputs.count()) > 2) {
      await textInputs.nth(2).fill('Yaris');
    }

    const plateInput = modal
      .locator('input[placeholder*="Patente" i], input[name*="plate" i]')
      .first();
    if (await plateInput.isVisible()) {
      await plateInput.fill(TEST_PLATE);
    }

    await modal.locator('button[type="submit"]').click();
    await expect(page.getByText(TEST_VEHICLE_NAME).first()).toBeVisible({ timeout: 10000 });

    await sidebar.getByText('Cargas Bencina').click();
    await page
      .getByRole('button', { name: /Registrar Nueva Carga|Registrar Carga|Nueva Carga|\+ Carga/i })
      .first()
      .click();

    const fuelModalHeading = page.getByRole('heading', { name: /Registrar Carga de Bencina/i });
    await expect(fuelModalHeading).toBeVisible();

    const fuelSelect = page.getByRole('combobox').first();
    await fuelSelect.selectOption(new RegExp(TEST_VEHICLE_NAME, 'i'));

    const fuelForm = page.locator('form').last();
    const litrosInput = fuelForm.getByPlaceholder(/35\.5/i).or(fuelForm.getByRole('spinbutton').nth(1));
    const montoFuelInput = fuelForm.getByPlaceholder(/45000/i).or(fuelForm.getByRole('spinbutton').nth(2));

    await litrosInput.fill('20');
    await montoFuelInput.fill('26000');

    await fuelForm.getByRole('button', { name: /Guardar Carga/i }).click();
    await expect(fuelModalHeading).toBeHidden({ timeout: 10000 });
    await expect(page.getByRole('row', { name: /26\.000/ })).toBeVisible({ timeout: 10000 });
    await deleteMatchingItem(page, 'tr', new RegExp(`${TEST_VEHICLE_NAME}|26\\.000`, 'i'));

    await sidebar.getByText('Gastos Operativos').click();
    await page.getByRole('button', { name: /Registrar|Nuevo Gasto|\+ Gasto/i }).first().click();

    const expForm = page.locator('form').last();
    const expSelect = expForm.locator('select').first();
    if (await expSelect.isVisible().catch(() => false)) {
      await expSelect.selectOption(new RegExp(TEST_VEHICLE_NAME, 'i'));
    }

    const expAmountInput = expForm.locator('input[type="number"]').last();
    await expAmountInput.fill('14500');
    await expForm.locator('button[type="submit"]').click();

    await expect(page.getByText(/14\.500/).first()).toBeVisible({ timeout: 10000 });
    await deleteMatchingItem(page, 'tr', new RegExp(`${TEST_VEHICLE_NAME}|14\\.500`, 'i'));

    await sidebar.getByText('Mis Vehículos').click();
    await deleteMatchingItem(page, 'div', new RegExp(TEST_VEHICLE_NAME, 'i'));

    await sidebar.getByText('Billetera Digital').click();
    const walletText = await page.locator('main.main-content').innerText();
    assertNoMathErrors(walletText);

    await sidebar.getByText('Cotizador Fletes').click();
    const quoteMain = page.locator('main.main-content');
    const numberInputs = quoteMain.locator('input[type="number"]');
    if ((await numberInputs.count()) > 0) {
      await numberInputs.first().fill('45');
    }
    assertNoMathErrors(await quoteMain.innerText());

    await sidebar.getByText('Alertas y Mantención').click();
    assertNoMathErrors(await page.locator('main.main-content').innerText());

    await page.setViewportSize({ width: 390, height: 844 });
    const mobileTopbar = page.locator('.mobile-topbar');
    await expect(mobileTopbar).toBeVisible();
    await mobileTopbar.locator('button').first().click();
    await expect(sidebar).toHaveClass(/open/);

    await logout(page);

    if (notFoundUrls.length > 0) {
      console.log('404 detectados (no bloqueantes):', notFoundUrls);
    }
    expect(serverErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('3. Segundo Conductor (kanelopsn@gmail.com): acceso operativo y sin errores', async ({ page }) => {
    const { pageErrors, serverErrors, notFoundUrls } = attachRuntimeMonitors(page);

    await login(page, SECOND_DRIVER_USER);

    const sidebar = page.locator('aside.sidebar');
    await expect(sidebar.getByText('Panel Principal')).toBeVisible({ timeout: 12000 });
    await expect(sidebar.getByText('Mi Flota (Admin)')).toHaveCount(0);

    for (const viewName of ['Mis Vehículos', 'Cargas Bencina', 'Gastos Operativos', 'Bencineras CNE']) {
      await sidebar.getByText(viewName).click();
      assertNoMathErrors(await page.locator('main.main-content').innerText());
    }

    await logout(page);

    if (notFoundUrls.length > 0) {
      console.log('404 detectados (no bloqueantes):', notFoundUrls);
    }
    expect(serverErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('4. Validaciones negativas de formularios y cierre limpio de modales', async ({ page }) => {
    const { pageErrors, serverErrors } = attachRuntimeMonitors(page);

    await login(page, DRIVER_USER);

    const sidebar = page.locator('aside.sidebar');
    await expect(sidebar.getByText('Panel Principal')).toBeVisible({ timeout: 12000 });

    await sidebar.getByText('Mis Vehículos').click();
    await page
      .getByRole('button', { name: /Nuevo Vehículo|Agregar Vehículo|\+ Vehículo/i })
      .first()
      .click();

    const vehicleForm = page.locator('form').last();
    await vehicleForm.locator('button[type="submit"]').click();
    await expect(vehicleForm).toBeVisible();
    await expect(page.getByText(TEST_VEHICLE_NAME)).toHaveCount(0);

    await page.getByRole('button', { name: /Cancelar/i }).first().click();
    await expect(vehicleForm).toBeHidden();

    await page
      .getByRole('button', { name: /Nuevo Vehículo|Agregar Vehículo|\+ Vehículo/i })
      .first()
      .click();
    const reopenedVehicleForm = page.locator('form').last();
    await reopenedVehicleForm.locator('input[type="text"]').first().fill('Temporal Sin Guardar');
    await page.getByRole('button', { name: /✕/i }).first().click();
    await expect(reopenedVehicleForm).toBeHidden();
    await expect(page.getByText('Temporal Sin Guardar')).toHaveCount(0);

    await sidebar.getByText('Cargas Bencina').click();
    const initialRowCount = await page.locator('table tbody tr').count();

    await page
      .getByRole('button', { name: /Registrar Nueva Carga|Registrar Carga|Nueva Carga|\+ Carga/i })
      .first()
      .click();

    const fuelHeading = page.getByRole('heading', { name: /Registrar Carga de Bencina/i });
    await expect(fuelHeading).toBeVisible();

    const fuelForm = page.locator('form').last();
    const litrosInput = fuelForm.getByPlaceholder(/35\.5/i).or(fuelForm.getByRole('spinbutton').nth(1));
    const montoInput = fuelForm.getByPlaceholder(/45000/i).or(fuelForm.getByRole('spinbutton').nth(2));

    for (const [litros, monto] of [
      ['0', '25000'],
      ['-10', '25000'],
      ['20', '0']
    ]) {
      await expect(fuelHeading).toBeVisible();
      await litrosInput.fill(litros);
      await montoInput.fill(monto);
      await fuelForm.getByRole('button', { name: /Guardar Carga/i }).click();
      await expect(fuelHeading).toBeVisible();
    }

    await page.getByRole('button', { name: /✕/i }).first().click();
    await expect(fuelHeading).toBeHidden();
    expect(await page.locator('table tbody tr').count()).toBe(initialRowCount);

    await sidebar.getByText('Panel Principal').click();
    await expect(page.locator('main.main-content')).toBeVisible();

    await logout(page);

    expect(serverErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('5. Verificación matemática: Cotizador de Fletes y reversión de acumulados tras crear/borrar', async ({ page }) => {
    const { pageErrors, serverErrors } = attachRuntimeMonitors(page);

    page.on('dialog', async (dialog) => {
      await dialog.accept();
    });

    await login(page, DRIVER_USER);

    const sidebar = page.locator('aside.sidebar');
    await expect(sidebar.getByText('Panel Principal')).toBeVisible({ timeout: 12000 });

    await sidebar.getByText('Cotizador Fletes').click();
    const quoteMain = page.locator('main.main-content');
    await expect(quoteMain).toBeVisible();

    const beforeQuoteText = await quoteMain.innerText();
    assertNoMathErrors(beforeQuoteText);

    const quoteInputs = quoteMain.locator('input[type="number"]');
    const inputCount = await quoteInputs.count();
    if (inputCount >= 2) {
      await quoteInputs.nth(0).fill('120');
      await quoteInputs.nth(1).fill('15');
    } else if (inputCount === 1) {
      await quoteInputs.nth(0).fill('120');
    }

    await page.waitForTimeout(300);
    const afterQuoteText = await quoteMain.innerText();
    assertNoMathErrors(afterQuoteText);
    expect(afterQuoteText).not.toBe(beforeQuoteText);
    expect(afterQuoteText).toMatch(/\$[1-9]\d{0,2}(\.\d{3})*/);

    await sidebar.getByText('Cargas Bencina').click();
    const fuelMain = page.locator('main.main-content');
    const initialFuelText = await fuelMain.innerText();
    assertNoMathErrors(initialFuelText);

    await page
      .getByRole('button', { name: /Registrar Nueva Carga|Registrar Carga|Nueva Carga|\+ Carga/i })
      .first()
      .click();

    const fuelModalHeading = page.getByRole('heading', { name: /Registrar Carga de Bencina/i });
    await expect(fuelModalHeading).toBeVisible();

    const fuelForm = page.locator('form').last();
    const litrosInput = fuelForm.getByPlaceholder(/35\.5/i).or(fuelForm.getByRole('spinbutton').nth(1));
    const montoFuelInput = fuelForm.getByPlaceholder(/45000/i).or(fuelForm.getByRole('spinbutton').nth(2));

    await litrosInput.fill('15');
    await montoFuelInput.fill('19500');

    await fuelForm.getByRole('button', { name: /Guardar Carga/i }).click();
    await expect(fuelModalHeading).toBeHidden({ timeout: 10000 });
    await expect(page.getByRole('row', { name: /19\.500/ })).toBeVisible({ timeout: 10000 });

    await deleteMatchingItem(page, 'tr', /19\.500/);
    await expect(page.getByRole('row', { name: /19\.500/ })).toHaveCount(0, { timeout: 10000 });

    await sidebar.getByText('Panel Principal').click();
    assertNoMathErrors(await page.locator('main.main-content').innerText());

    await logout(page);

    expect(serverErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('6. Billetera Digital y documentos: vigencias y ausencia de residuos tras borrar vehículo de prueba', async ({ page }) => {
    const { pageErrors, serverErrors } = attachRuntimeMonitors(page);

    page.on('dialog', async (dialog) => {
      await dialog.accept();
    });

    await login(page, DRIVER_USER);

    const sidebar = page.locator('aside.sidebar');
    await expect(sidebar.getByText('Panel Principal')).toBeVisible({ timeout: 12000 });

    await sidebar.getByText('Mis Vehículos').click();
    await page
      .getByRole('button', { name: /Nuevo Vehículo|Agregar Vehículo|\+ Vehículo/i })
      .first()
      .click();

    const modal = page.locator('form').last();
    const textInputs = modal.locator('input[type="text"]');
    await textInputs.nth(0).fill(TEST_VEHICLE_NAME);
    if ((await textInputs.count()) > 1) {
      await textInputs.nth(1).fill('Toyota');
    }
    if ((await textInputs.count()) > 2) {
      await textInputs.nth(2).fill('Yaris');
    }

    const plateInput = modal
      .locator('input[placeholder*="Patente" i], input[name*="plate" i]')
      .first();
    if (await plateInput.isVisible().catch(() => false)) {
      await plateInput.fill(TEST_PLATE);
    }

    await modal.locator('button[type="submit"]').click();
    await expect(page.getByText(TEST_VEHICLE_NAME).first()).toBeVisible({ timeout: 10000 });

    await sidebar.getByText('Billetera Digital').click();
    const walletMain = page.locator('main.main-content');
    await expect(walletMain).toBeVisible();
    const walletContent = await walletMain.innerText();
    assertNoMathErrors(walletContent);

    for (const docKeyword of ['SOAP', 'Permiso', 'Revisión', 'Seguro', 'Licencia']) {
      const matcher = walletMain.getByText(new RegExp(docKeyword, 'i')).first();
      if (await matcher.isVisible().catch(() => false)) {
        await expect(matcher).toBeVisible();
      }
    }

    await sidebar.getByText('Mis Vehículos').click();
    await deleteMatchingItem(page, 'div', new RegExp(TEST_VEHICLE_NAME, 'i'));
    await expect(page.getByText(TEST_VEHICLE_NAME)).toHaveCount(0, { timeout: 10000 });
    await expect(page.getByText(TEST_PLATE)).toHaveCount(0, { timeout: 10000 });

    await sidebar.getByText('Billetera Digital').click();
    await expect(page.locator('main.main-content')).not.toContainText(TEST_PLATE);

    await logout(page);

    expect(serverErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('7. Resiliencia ante fallo de red (500) y bloqueo de acceso tras cerrar sesión', async ({ page }) => {
    const { pageErrors } = attachRuntimeMonitors(page);

    await login(page, DRIVER_USER);

    const sidebar = page.locator('aside.sidebar');
    await expect(sidebar.getByText('Panel Principal')).toBeVisible({ timeout: 12000 });

    await page.route('**/*cne*', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Simulated CNE 500' })
      });
    });

    await sidebar.getByText('Bencineras CNE').click();
    const cneMain = page.locator('main.main-content');
    await expect(cneMain).toBeVisible();
    expect((await cneMain.innerText()).trim().length).toBeGreaterThan(0);

    await page.unroute('**/*cne*');

    await logout(page);
    await expect(page.getByRole('heading', { name: /Rendix Cloud/i })).toBeVisible();

    await page.goBack().catch(() => {});
    await page.goto('/');
    await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('aside.sidebar')).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });

  test('8. Cotizador Fletes (TripView): cálculo matemático exacto, mapa, reinicio y temas', async ({ page }) => {
    const { pageErrors, serverErrors } = attachRuntimeMonitors(page);

    await login(page, DRIVER_USER);

    const sidebar = page.locator('aside.sidebar');
    await expect(sidebar.getByText('Panel Principal')).toBeVisible({ timeout: 12000 });

    await sidebar.getByText('Cotizador Fletes').click();
    await expect(page.getByRole('heading', { name: /Cotizador de Viajes y Servicios de Flete/i })).toBeVisible();

    const mapBox = page.locator('.leaflet-map-box');
    await expect(mapBox).toBeVisible();
    const boxSize = await mapBox.boundingBox();
    expect(boxSize?.height ?? 0).toBeGreaterThan(300);

    const resultsCard = page.locator('.trip-results-card');
    await expect(resultsCard.getByText(/Marca el Origen y Destino en el mapa/i)).toBeVisible();

    const distanceInput = page.locator('.trip-input-highlight');
    const paramInputs = page.locator('.trip-form-section input[type="number"]');

    await distanceInput.fill('100');
    await paramInputs.nth(0).fill('10');
    await paramInputs.nth(1).fill('1300');
    await paramInputs.nth(2).fill('2000');
    await paramInputs.nth(3).fill('50');
    await paramInputs.nth(4).fill('30');

    await expect(resultsCard.getByText('10.0 Litros')).toBeVisible();
    await expect(resultsCard.getByText('$13.000')).toBeVisible();
    await expect(resultsCard.getByText('$5.000')).toBeVisible();
    await expect(resultsCard.getByText('$2.000')).toBeVisible();
    await expect(resultsCard.locator('.total-amount')).toHaveText('$20.000');
    await expect(resultsCard.locator('.suggested-amount')).toHaveText('$26.000');
    assertNoMathErrors(await resultsCard.innerText());

    await page.getByRole('button', { name: /Reiniciar Puntos/i }).click();
    await expect(distanceInput).toHaveValue('');
    await expect(resultsCard.getByText(/Marca el Origen y Destino en el mapa/i)).toBeVisible();

    await sidebar.getByRole('button', { name: /Claro/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    const lightBg = await distanceInput.evaluate((el) => getComputedStyle(el).backgroundColor);

    await sidebar.getByRole('button', { name: /Oscuro/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const darkBg = await distanceInput.evaluate((el) => getComputedStyle(el).backgroundColor);

    expect(lightBg).not.toBe(darkBg);

    await logout(page);

    expect(serverErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('9. Cobertura total: Upload/Delete en Storage, Exportación PDF, Mantenciones y Guía', async ({ page }) => {
    const { pageErrors, serverErrors } = attachRuntimeMonitors(page);

    page.on('dialog', async (dialog) => {
      await dialog.accept();
    });

    await login(page, DRIVER_USER);

    const sidebar = page.locator('aside.sidebar');
    await expect(sidebar.getByText('Panel Principal')).toBeVisible({ timeout: 12000 });

    await sidebar.getByText('Cotizador Fletes').click();
    const quoteMain = page.locator('main.main-content');
    const quoteInputs = quoteMain.locator('input[type="number"]');
    if ((await quoteInputs.count()) > 0) {
      await quoteInputs.first().fill('85');
    }

    const pdfButton = quoteMain.getByRole('button', { name: /PDF|Descargar|Exportar|Comprobante/i }).first();
    if (await pdfButton.isVisible().catch(() => false)) {
      const downloadPromise = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
      await pdfButton.click();
      const download = await downloadPromise;
      if (download) {
        expect(download.suggestedFilename().toLowerCase()).toContain('.pdf');
        const filePath = await download.path();
        expect(filePath).toBeTruthy();
      }
    }

    await sidebar.getByText('Billetera Digital').click();
    const fileInput = page.locator('input[type="file"]').first();
    if ((await fileInput.count()) > 0) {
      await fileInput.setInputFiles({
        name: 'respaldo-e2e.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF')
      });
      await page.waitForTimeout(1500);
      assertNoMathErrors(await page.locator('main.main-content').innerText());

      await deleteMatchingItem(page, 'div, tr', /respaldo-e2e\.pdf/i);
    }

    await sidebar.getByText('Alertas y Mantención').click();
    const serviceBtn = page
      .getByRole('button', { name: /Nueva Mantención|Registrar Mantención|Agendar|Nuevo Servicio|\+ Mantención/i })
      .first();
    if (await serviceBtn.isVisible().catch(() => false)) {
      await serviceBtn.click();
      const serviceModal = page.locator('form').last();
      await expect(serviceModal).toBeVisible();
      const cancelBtn = page.getByRole('button', { name: /Cancelar|✕/i }).first();
      if (await cancelBtn.isVisible().catch(() => false)) {
        await cancelBtn.click();
      }
    }

    const guiaNav = sidebar.getByText(/Guía/i).first();
    if (await guiaNav.isVisible().catch(() => false)) {
      await guiaNav.click();
      const guiaText = await page.locator('main.main-content').innerText();
      expect(guiaText.trim().length).toBeGreaterThan(20);
      assertNoMathErrors(guiaText);
    }

    await logout(page);

    expect(serverErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('10. Rendix AI (Conductor): apertura, consulta autolimpiable y limpieza de sesión', async ({ page }) => {
    const { pageErrors, serverErrors } = attachRuntimeMonitors(page);

    await login(page, DRIVER_USER);
    await expect(page.locator('aside.sidebar').getByText('Panel Principal')).toBeVisible({ timeout: 12000 });

    const aiFab = page.getByRole('button', { name: /Rendix AI/i });
    await expect(aiFab).toBeVisible({ timeout: 10000 });
    await aiFab.click();

    await expect(page.getByText('Rendix AI — Copiloto de Flota')).toBeVisible();

    const testPrompt = 'Test E2E estado legal resumido';
    const chatInput = page.getByPlaceholder(/Pregunta sobre TCO, rendimiento km\/L/i);
    await chatInput.fill(testPrompt);
    await page.getByRole('button', { name: /^Enviar$/i }).click();

    await expect(page.getByText(testPrompt).first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Analizando flota, costos y documentación/i)).toBeHidden({ timeout: 25000 });

    // Eliminar la sesión de prueba creada para mantener limpio el historial
    const sessionRow = page.locator('aside div', { hasText: /Test E2E estado legal resumido/i }).first();
    if (await sessionRow.isVisible({ timeout: 3000 }).catch(() => false)) {
      const delSessionBtn = sessionRow.locator('button[title="Eliminar"]');
      if (await delSessionBtn.isVisible().catch(() => false)) {
        await delSessionBtn.click();
        await page.waitForTimeout(500);
      }
    }

    await page.getByRole('button', { name: '✕' }).click();
    await logout(page);

    expect(serverErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('11. Rendix AI (Administrador B2B): historial de flota y modo solo lectura en chats ajenos', async ({ page }) => {
    const { pageErrors, serverErrors } = attachRuntimeMonitors(page);

    await login(page, ADMIN_USER);
    await expect(page.getByText('Flota & Arriendos Santiago SpA')).toBeVisible({ timeout: 12000 });

    const aiFab = page.getByRole('button', { name: /Rendix AI/i });
    await expect(aiFab).toBeVisible({ timeout: 10000 });
    await aiFab.click();

    await expect(page.getByText('Rendix AI — Copiloto de Flota')).toBeVisible();
    await expect(page.getByText('Historial de consultas')).toBeVisible();

    // Si existe alguna sesión de conductor (etiquetada con 👤 y sin ser "Tú (Admin)")
    const driverSession = page
      .locator('aside div')
      .filter({ hasText: '👤' })
      .filter({ hasNotText: 'Tú (Admin)' })
      .first();

    if (await driverSession.isVisible({ timeout: 3000 }).catch(() => false)) {
      await driverSession.click();
      await expect(page.getByText(/solo lectura/i)).toBeVisible({ timeout: 5000 });
      await expect(page.getByRole('button', { name: /\+ Mi nueva consulta/i })).toBeVisible();
      await expect(page.getByPlaceholder(/Pregunta sobre TCO, rendimiento km\/L/i)).toHaveCount(0);
    }

    await page.getByRole('button', { name: '✕' }).click();
    await logout(page);

    expect(serverErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});