# 🚗 RendixApp — Gestión Integral de Vehículos, Flotas & TCO

![React](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Backend-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-Deployed-000000?style=for-the-badge&logo=vercel&logoColor=white)

> 🌐 **Aplicación en Producción (100% Operativa):** [https://rendix-app-nine.vercel.app/](https://rendix-app-nine.vercel.app/)

**RendixApp** es una plataforma web moderna diseñada principalmente para administradores de flotas empresariales en Chile, pero también para trabajadores independientes y conductores particulares. Permite centralizar el control financiero (TCO — *Total Cost of Ownership*), gestionar documentos legales obligatorios, cotizar viajes y fletes con rutas reales y monitorear precios de combustibles en tiempo real.

---

## ✨ Características Principales

### 🏢 Modo Administrador de Flotas (B2B — Business-to-Business)
- **Panel Maestro Consolidado:** Vista multi-conductor y multi-vehículo con métricas globales de gasto, kilometraje, costo por kilómetro ($\$/\text{km}$) y alertas críticas de toda la empresa.
- **Auditoría Documental y Operativa:** Inspección directa del estado legal de cada unidad, descarga de documentos adjuntos por conductor y revisión del historial de consultas realizadas al copiloto IA.

### 👤 Modo Conductor (B2C — Business-to-Consumer)
- **Dashboard Ejecutivo & Indicadores Económicos:** Visualización en tiempo real de gastos acumulados en **CLP**, indexados automáticamente en **UF** y **Dólar Observado** (vía API Findic.cl). Incluye gráficos interactivos de evolución mensual y distribución de costos.
- **Control de Combustible y Rendimiento:** Registro de cargas con cálculo automático de consumo real ($\text{km/L}$ y $\text{L/100km}$), actualización automática de odómetro y referencia en vivo de la estación más económica según octanaje.
- **Mapa y Comparador CNE en Tiempo Real:** Búsqueda de estaciones de servicio en la Región Metropolitana con filtros por tipo de combustible (`93`, `95`, `97`, `Diésel`, `Kerosene`), comuna, precio máximo y vista dual (**Lista + Mapa interactivo Leaflet**).
- **Billetera Documental & Alertas Preventivas:** Gestión digital de vencimientos y respaldos en la nube (PDF/Imágenes) para **SOAP, Permiso de Circulación, Revisión Técnica, Seguro Privado y Licencia de Conducir**. Incluye validación automática de patentes chilenas y predicción del mes de Planta de Revisión Técnica (PRT).
- **Cotizador Inteligente de Viajes y Fletes:** Integración con **Google Maps Routes API v2** y **Places API (New)** para calcular distancias reales, tiempos con tráfico, consumo estimado de combustible, peajes, reserva por desgaste ($\$/\text{km}$) y tarifa sugerida según margen comercial.
- **Reportes Ejecutivos en PDF:** Generación instantánea de informes financieros y documentales listos para exportar o imprimir.

### 🤖 Rendix AI (Copiloto Inteligente)
- Asistente conversacional integrado impulsado por **Google Gemini** (`gemini-flash-lite-latest`) a través de Supabase Edge Functions.
- Analiza en tiempo real el inventario de vehículos, historial de cargas, gastos operativos y vencimientos legales del usuario o de toda la flota B2B para entregar recomendaciones financieras y mecánicas personalizadas.

---

## 🛠️ Stack Tecnológico

- **Frontend:** React 19, Vite 8, CSS Variables (Soporte nativo **Dark / Light Mode**), Lucide Icons.
- **Visualización y Mapas:** Recharts, Leaflet / React-Leaflet, Google Maps JavaScript SDK (Places & Routes API).
- **Backend & Base de Datos:** Supabase (PostgreSQL, Auth, Storage, Row Level Security).
- **Serverless & IA:** Supabase Edge Functions (Deno / TypeScript) + Google Gemini API.
- **APIs Externas:** Comisión Nacional de Energía (CNE), Findic.cl (UF / USD), Google Maps Platform.
- **Despliegue & Testing:** Vercel (CI/CD), Playwright (Pruebas End-to-End).

---

## 📂 Estructura del Proyecto

```text
rendix-app/
├── src/
│   ├── components/       # Sidebar, Auth, Toast, AiChatDrawer, EfficiencyInputCard
│   ├── modals/           # Modales CRUD (Vehículos, Cargas, Gastos, Servicios, Analítica)
│   ├── services/         # Integraciones (aiService, cneService, googleMapsService)
│   ├── utils/            # Helpers de patentes chilenas, fechas, eficiencia y PDF
│   ├── views/            # Vistas principales (Dashboard, AdminFleet, Trips, CNE, Docs, etc.)
│   ├── App.jsx           # Orquestador principal, rutas internas y control de roles
│   └── supabaseClient.js # Configuración del cliente Supabase
├── supabase/
│   └── functions/
│       ├── ai-assistant/ # Edge Function del copiloto financiero/mecánico
│       └── cne-proxy/    # Proxy y caché para precios de combustibles CNE
├── tests/                # Suite de pruebas E2E con Playwright
├── package.json
└── vite.config.js