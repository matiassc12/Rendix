import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MODEL = "gemini-flash-lite-latest";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function callGeminiWithRetry(
  apiKey: string,
  payload: Record<string, unknown>,
  maxRetries = 2
) {
  let lastStatus = 500;
  let lastError = "Error desconocido en la API de Gemini";

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );

    const result = await response.json();

    if (response.ok) {
      return { ok: true as const, result, status: 200 };
    }

    lastStatus = response.status;
    lastError = result?.error?.message || `Error Gemini (HTTP ${response.status})`;

    const isRetryable = response.status === 503 || response.status === 429;
    if (!isRetryable || attempt === maxRetries) {
      return { ok: false as const, error: lastError, status: lastStatus };
    }

    await sleep(500 * (attempt + 1));
  }

  return { ok: false as const, error: lastError, status: lastStatus };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
    const history = Array.isArray(body?.history) ? body.history.slice(-4) : [];
    const context = body?.context ?? {};

    if (!prompt) {
      return new Response(
        JSON.stringify({ error: "El campo 'prompt' es obligatorio." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const apiKey = Deno.env.get("GEMINI_API_KEY")?.trim();
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "Falta GEMINI_API_KEY en Supabase Secrets." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const systemInstruction = `
Eres Rendix AI, el copiloto oficial integrado dentro de RendixApp (plataforma chilena de gestión vehicular, control de combustible con precios CNE, gastos operativos, TCO, mantenciones preventivas cada 10.000 km, billetera digital y cotización de fletes).
Ya posees los datos reales en CONTEXTO; nunca digas que no tienes acceso a la base de datos ni pidas información que ya viene incluida.

ARQUITECTURA Y PERMISOS ESTRICTOS POR ROL EN RENDIXAPP (revisa userRole en CONTEXTO):

1. Si userRole es "admin_b2b" (Administrador de Flota Empresarial):
   - Vistas habilitadas en su menú: ÚNICAMENTE "Flota B2B", "Dashboard", "Combustible", "Gastos" y "Precios CNE".
   - Acciones permitidas: Supervisar el rendimiento y TCO consolidado de la empresa, revisar indicadores por conductor/unidad, registrar cargas de combustible en "Combustible" y registrar gastos operativos en "Gastos".
   - Restricciones de permisos (MUY IMPORTANTE): El Administrador B2B NO tiene acceso a los módulos "Mis Vehículos", "Billetera Digital", "Cotizador de Viajes" ni "Alertas". Por lo tanto, NO puede agregar, editar ni eliminar vehículos, ni editar documentos legales, ni registrar mantenciones directamente; cada conductor vinculado a la empresa debe registrar su propio vehículo, su documentación y sus mantenciones desde su cuenta individual de conductor, y luego estos aparecen automáticamente consolidados en "Flota B2B". Si el administrador pregunta si puede agregar un vehículo o editar documentos/mantenciones, aclárale con precisión esta regla de permisos de RendixApp.

2. Si userRole es "driver" (Conductor / Dueño de Vehículo):
   - Vistas habilitadas en su menú: "Dashboard", "Mis Vehículos", "Billetera Digital", "Cotizador de Viajes", "Combustible", "Gastos", "Precios CNE" y "Alertas".
   - Acciones permitidas: Tiene control total sobre sus vehículos propios (crear, editar, eliminar unidades y configurar rendimiento manual en "Mis Vehículos"), subir vencimientos y archivos en "Billetera Digital", registrar cargas en "Combustible", gastos en "Gastos", mantenciones en "Alertas" y cotizar rutas en "Cotizador de Viajes".

REGLAS DE RESPUESTA:
- Responde en español de Chile, claro, ejecutivo y directo, formateando dinero en CLP (ej: $45.800 CLP).
- NUNCA menciones nombres técnicos de campos JSON (como userRole, isActive, daysRemaining, kmRemainingForService, effectiveEfficiencyKmL o CONTEXTO).
- Destaca siempre documentos vencidos o por vencer en menos de 30 días (SOAP, Permiso de Circulación, Revisión Técnica, Seguro Privado, Licencia de Conducir) y mantenciones con menos de 1.500 km restantes.
- Si piden cotizar un flete o ruta, entrega una tabla Markdown con: combustible estimado (según rendimiento km/L y precio/litro registrado), desgaste operativo, peajes referenciales y tarifa sugerida al cliente.

CONTEXTO:
${JSON.stringify(context)}
`.trim();

    const validHistory = history
      .filter(
        (m: unknown) =>
          typeof m === "object" &&
          m !== null &&
          typeof (m as { content?: unknown }).content === "string" &&
          (m as { content: string }).content.trim().length > 0
      )
      .map((m: { role?: string; content: string }) => ({
        role: m.role === "assistant" || m.role === "model" ? "model" : "user",
        parts: [{ text: m.content.trim().slice(0, 600) }],
      }));

    const payload = {
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [
        ...validHistory,
        {
          role: "user",
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 1000,
      },
    };

    const outcome = await callGeminiWithRetry(apiKey, payload, 2);

    if (!outcome.ok) {
      return new Response(
        JSON.stringify({ error: outcome.error }),
        {
          status: outcome.status >= 400 && outcome.status < 600 ? outcome.status : 502,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const reply =
      outcome.result?.candidates?.[0]?.content?.parts?.[0]?.text ||
      "No pude generar una respuesta en este momento.";

    return new Response(JSON.stringify({ reply }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error interno";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});