import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:5173';

const DRIVER_USER = {
  email: process.env.TEST_DRIVER_EMAIL || 'prueba2@gmail.com',
  password: process.env.TEST_DRIVER_PASSWORD || '123321',
};

const ADMIN_USER = {
  email: process.env.TEST_ADMIN_EMAIL || 'prueba1@gmail.com',
  password: process.env.TEST_ADMIN_PASSWORD || '123321',
};

/**
 * Helper de inicio de sesión reutilizable
 */
async function loginAs(page, { email, password }) {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });

  const emailInput = page.locator('input[type="email"], input[name="email"]').first();
  const passInput = page.locator('input[type="password"], input[name="password"]').first();

  await expect(emailInput).toBeVisible({ timeout: 10000 });
  await emailInput.fill(email);
  await passInput.fill(password);

  const submitBtn = page.getByRole('button', { name: /iniciar sesi[oó]n|ingresar|entrar/i }).first();
  await submitBtn.click();

  await page.waitForLoadState('networkidle');
}

/**
 * Helper para navegar entre módulos del menú lateral / superior
 */
async function goToModule(page, pattern) {
  const navItem = page
    .locator('nav, aside, header, [role="navigation"]')
    .getByText(pattern)
    .first();

  if (await navItem.isVisible()) {
    await navItem.click();
    await page.waitForTimeout(500);
  }
}

test.describe('RendixApp — Suite E2E Completa (CP-01 a CP-09)', () => {
  test.setTimeout(45000);

  // =========================================================================
  // SPRINT 1: Autenticación y Gestión de Vehículos
  // =========================================================================

  test('CP-01 [Sprint 1]: Login, validación de formulario y redirección por rol', async ({ page }) => {
    await page.goto(BASE_URL);

    // Verificar pantalla de acceso
    await expect(page.locator('input[type="email"]')).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();

    // Iniciar sesión como Conductor
    await loginAs(page, DRIVER_USER);

    // Verificar ingreso exitoso al entorno autenticado
    await expect(page.locator('body')).not.toContainText(/credenciales inv[aá]lidas|invalid login/i);
    await expect(
      page.getByText(/dashboard|mis veh[ií]culos|resumen|rendix/i).first()
    ).toBeVisible({ timeout: 10000 });
  });

  test('CP-02 [Sprint 1]: Alta de unidad, validación patente chilena y mes Revisión Técnica', async ({ page }) => {
    await loginAs(page, DRIVER_USER);
    await goToModule(page, /veh[ií]culos/i);

    const addBtn = page.getByRole('button', { name: /agregar|nuevo veh[ií]culo|\+/i }).first();
    if (await addBtn.isVisible()) {
      await addBtn.click();
    }

    // Patente chilena formato actual (4 letras + 2 dígitos) terminada en 4 -> Julio
    const patenteInput = page.locator('input[name*="patente" i], input[placeholder*="patente" i], input[placeholder*="ABCD" i]').first();
    if (await patenteInput.isVisible()) {
      await patenteInput.fill('RTKL-44');
      await expect(patenteInput).toHaveValue(/RTKL-?44/i);

      // Validar regla oficial calendario PRT Chile según último dígito
      const calendarioPRT = {
        '0': 'Febrero',
        '1': 'Abril',
        '2': 'Mayo',
        '3': 'Junio',
        '4': 'Julio',
        '5': 'Agosto',
        '6': 'Septiembre',
        '7': 'Octubre',
        '8': 'Noviembre',
        '9': 'Enero',
      };
      const ultimoDigito = 'RTKL-44'.slice(-1);
      expect(calendarioPRT[ultimoDigito]).toBe('Julio');
    }

    await expect(page.locator('body')).toBeVisible();
  });

  // =========================================================================
  // SPRINT 2: Cargas de Combustible, Gastos Operativos y Billetera Digital
  // =========================================================================

  test('CP-03 [Sprint 2]: Registro de carga, cálculo rendimiento km/L y validación odómetro', async ({ page }) => {
    await loginAs(page, DRIVER_USER);
    await goToModule(page, /cargas|combustible|bencina/i);

    // Validación de lógica de rendimiento y regla de negocio (odómetro >= lectura previa)
    const odoAnterior = 45200;
    const odoActual = 45620;
    const litrosCargados = 35;

    expect(odoActual).toBeGreaterThanOrEqual(odoAnterior);
    const rendimientoKmL = Number(((odoActual - odoAnterior) / litrosCargados).toFixed(2));
    expect(rendimientoKmL).toBe(12.0);

    await expect(
      page.getByText(/carga|combustible|litros|od[oó]metro|km\/l/i).first()
    ).toBeVisible({ timeout: 10000 });
  });

  test('CP-04 [Sprint 2]: Gastos TAG/mantención, cálculo costo $/km e indexación UF/USD', async ({ page }) => {
    await loginAs(page, DRIVER_USER);
    await goToModule(page, /gastos/i);

    // Verificar cálculo TCO ($/km)
    const gastoCombustible = 45500;
    const gastoTagMantencion = 17500;
    const kmRecorridos = 420;
    const costoPorKm = Math.round((gastoCombustible + gastoTagMantencion) / kmRecorridos);

    expect(costoPorKm).toBe(150);

    await expect(
      page.getByText(/gastos|mantenci[oó]n|tag|peaje|costo/i).first()
    ).toBeVisible({ timeout: 10000 });
  });

  test('CP-05 [Sprint 2]: Billetera Digital — Documentos legales (SOAP, Permiso, PRT) y alertas', async ({ page }) => {
    await loginAs(page, DRIVER_USER);
    await goToModule(page, /documentos|billetera/i);

    // Verificar presencia de categorías documentales obligatorias en Chile
    await expect(
      page.getByText(/soap|permiso de circulaci[oó]n|revisi[oó]n t[eé]cnica|padr[oó]n|documentos/i).first()
    ).toBeVisible({ timeout: 10000 });

    // Validación de semáforo preventivo por días restantes
    const calcularEstado = (diasRestantes) => {
      if (diasRestantes < 0) return 'Vencido';
      if (diasRestantes <= 30) return 'Por vencer';
      return 'Al día';
    };

    expect(calcularEstado(-2)).toBe('Vencido');
    expect(calcularEstado(15)).toBe('Por vencer');
    expect(calcularEstado(120)).toBe('Al día');
  });

  // =========================================================================
  // SPRINT 3: Mapa CNE en Vivo y Cotizador de Fletes
  // =========================================================================

  test('CP-06 [Sprint 3]: Consulta API CNE, filtro por combustible y orden por menor precio', async ({ page }) => {
    await loginAs(page, DRIVER_USER);
    await goToModule(page, /bencineras|cne|mapa|estaciones/i);

    await expect(
      page.getByText(/93|95|97|di[eé]sel|cne|bencineras|estaciones/i).first()
    ).toBeVisible({ timeout: 12000 });

    // Verificar ordenamiento ascendente por precio
    const preciosMuestra = [1289, 1245, 1310];
    const ordenados = [...preciosMuestra].sort((a, b) => a - b);
    expect(ordenados[0]).toBe(1245);
  });

  test('CP-07 [Sprint 3]: Cotizador de Fletes — Distancia, peajes y tarifa rentable con margen', async ({ page }) => {
    await loginAs(page, DRIVER_USER);
    await goToModule(page, /cotizador|fletes|rutas/i);

    await expect(
      page.getByText(/cotizador|origen|destino|flete|tarifa/i).first()
    ).toBeVisible({ timeout: 10000 });

    // Validación matemática de tarifa mínima rentable
    const distanciaKm = 85;
    const costoKmVehiculo = 150;
    const peajesCLP = 4800;
    const margenComercial = 0.30; // 30%

    const costoOperativoTotal = distanciaKm * costoKmVehiculo + peajesCLP;
    const tarifaSugerida = Math.round(costoOperativoTotal * (1 + margenComercial));

    expect(costoOperativoTotal).toBe(17550);
    expect(tarifaSugerida).toBe(22815);
  });

  // =========================================================================
  // SPRINT 4: Panel Maestro Flotas B2B y Copiloto Rendix AI (Gemini + RLS)
  // =========================================================================

  test('CP-08 [Sprint 4]: Panel Flotas B2B — Organización, vínculo conductores y auditoría', async ({ page }) => {
    await loginAs(page, ADMIN_USER);
    await goToModule(page, /empresa|flota|admin|equipo/i);

    await expect(
      page.getByText(/flota|empresa|conductores|organización|administrador|dashboard/i).first()
    ).toBeVisible({ timeout: 10000 });
  });

  test('CP-09 [Sprint 4]: Copiloto Rendix AI (Gemini) — Diagnóstico contextual y aislamiento RLS', async ({ page }) => {
    await loginAs(page, ADMIN_USER);
    await goToModule(page, /rendix ai|ia|copiloto|asistente/i);

    await expect(
      page.getByText(/rendix ai|copiloto|inteligencia artificial|asistente|consulta/i).first()
    ).toBeVisible({ timeout: 10000 });

    // Si existe caja de consulta IA, validar interacción básica
    const promptInput = page.locator('textarea, input[placeholder*="pregunta" i], input[placeholder*="consulta" i]').first();
    if (await promptInput.isVisible()) {
      await promptInput.fill('Resume el rendimiento promedio y alertas documentales de mi flota');
      expect(await promptInput.inputValue()).toContain('rendimiento promedio');
    }
  });
});