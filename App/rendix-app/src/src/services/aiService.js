import { supabase } from '../supabaseClient';

export async function buildRendixFullContext(userId, activeVehicleId = null) {
  if (!userId) return { userRole: 'driver', vehicles: [], fleetOverview: {} };

  const { data: adminMembership } = await supabase
    .from('company_members')
    .select('company_id, role')
    .eq('user_id', userId)
    .eq('role', 'admin')
    .maybeSingle();

  const isCompanyAdmin = Boolean(adminMembership?.company_id);
  let companyContext = null;
  let targetUserIds = [userId];
  let membersByUserId = {};

  if (isCompanyAdmin) {
    const [{ data: compData }, { data: membersData }] = await Promise.all([
      supabase
        .from('companies')
        .select('id, name, rut')
        .eq('id', adminMembership.company_id)
        .maybeSingle(),
      supabase
        .from('company_members')
        .select('*')
        .eq('company_id', adminMembership.company_id)
    ]);

    const membersList = membersData || [];
    const memberIds = [...new Set(membersList.map((m) => m.user_id).filter(Boolean))];
    if (memberIds.length > 0) {
      targetUserIds = memberIds;
    }

    membersList.forEach((m) => {
      if (!m.user_id) return;
      membersByUserId[m.user_id] = {
        name:
          m.full_name ||
          m.driver_name ||
          m.name ||
          m.email ||
          `Conductor (${m.user_id.slice(0, 6)})`,
        email: m.email || null,
        role: m.role || 'driver'
      };
    });

    const driversList = membersList.filter((m) => m.role !== 'admin');

    companyContext = {
      companyName: compData?.name || 'Empresa B2B',
      companyRut: compData?.rut || null,
      totalMembers: membersList.length,
      totalDrivers: driversList.length,
      members: membersList.map((m) => ({
        userId: m.user_id,
        name:
          m.full_name ||
          m.driver_name ||
          m.name ||
          m.email ||
          'Miembro sin nombre',
        email: m.email || null,
        role: m.role || 'driver'
      }))
    };
  }

  const vehiclesQuery = supabase
    .from('user_vehicles')
    .select(`
      id,
      user_id,
      custom_name,
      brand,
      model,
      year,
      plate,
      current_km,
      manual_efficiency,
      last_service_km,
      last_service_date,
      soap_expiration,
      permiso_circulacion_expiration,
      revision_tecnica_expiration,
      seguro_privado_expiration,
      licencia_conducir_expiration
    `)
    .order('created_at', { ascending: false });

  const fuelQuery = supabase
    .from('fuel_records')
    .select('id, user_id, vehicle_id, date, liters, total, odometer, fuel_type')
    .order('date', { ascending: false })
    .limit(60);

  const expensesQuery = supabase
    .from('expenses')
    .select('id, user_id, vehicle_id, date, category, amount, description')
    .order('date', { ascending: false })
    .limit(60);

  if (isCompanyAdmin) {
    vehiclesQuery.in('user_id', targetUserIds);
    fuelQuery.in('user_id', targetUserIds);
    expensesQuery.in('user_id', targetUserIds);
  } else {
    vehiclesQuery.eq('user_id', userId);
    fuelQuery.eq('user_id', userId);
    expensesQuery.eq('user_id', userId);
  }

  const [
    { data: vehicles, error: vErr },
    { data: fuelRecords, error: fErr },
    { data: expenses, error: eErr }
  ] = await Promise.all([vehiclesQuery, fuelQuery, expensesQuery]);

  if (vErr) console.error('Error cargando vehículos para IA:', vErr);
  if (fErr) console.error('Error cargando cargas para IA:', fErr);
  if (eErr) console.error('Error cargando gastos para IA:', eErr);

  const safeVehicles = vehicles || [];
  const safeFuel = fuelRecords || [];
  const safeExpenses = expenses || [];

  const totalFuelSpend = safeFuel.reduce((acc, r) => acc + Number(r.total || 0), 0);
  const totalLiters = safeFuel.reduce((acc, r) => acc + Number(r.liters || 0), 0);
  const totalExpensesSpend = safeExpenses.reduce((acc, e) => acc + Number(e.amount || 0), 0);

  const expensesByCategory = safeExpenses.reduce((acc, item) => {
    const cat = item.category || 'Otros';
    acc[cat] = (acc[cat] || 0) + Number(item.amount || 0);
    return acc;
  }, {});

  const today = new Date();
  const daysUntil = (dateStr) => {
    if (!dateStr) return null;
    const diff = new Date(`${dateStr}T00:00:00`) - today;
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  const vehiclesSummary = safeVehicles.map((v) => {
    const vFuels = safeFuel
      .filter((f) => f.vehicle_id === v.id)
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    const vExpenses = safeExpenses.filter((e) => e.vehicle_id === v.id);

    let calculatedKmL = null;
    const validOdometers = vFuels.filter((f) => Number(f.odometer) > 0);
    if (validOdometers.length >= 2) {
      const firstOdo = Number(validOdometers[0].odometer);
      const lastOdo = Number(validOdometers[validOdometers.length - 1].odometer);
      const litersAfterFirst = validOdometers
        .slice(1)
        .reduce((sum, f) => sum + Number(f.liters || 0), 0);

      if (lastOdo > firstOdo && litersAfterFirst > 0) {
        calculatedKmL = Number(((lastOdo - firstOdo) / litersAfterFirst).toFixed(2));
      }
    }

    const vFuelTotal = vFuels.reduce((s, f) => s + Number(f.total || 0), 0);
    const vExpTotal = vExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const nextServiceKm = v.last_service_km ? Number(v.last_service_km) + 10000 : null;
    const kmToNextService =
      nextServiceKm && v.current_km ? nextServiceKm - Number(v.current_km) : null;

    const ownerInfo = isCompanyAdmin ? membersByUserId[v.user_id] || null : null;

    return {
      id: v.id,
      isActive: v.id === activeVehicleId,
      name: v.custom_name || `${v.brand || ''} ${v.model || ''}`.trim(),
      brand: v.brand || null,
      model: v.model || null,
      year: v.year || null,
      plate: v.plate,
      currentKm: v.current_km,
      assignedDriver: ownerInfo ? ownerInfo.name : null,
      assignedDriverEmail: ownerInfo ? ownerInfo.email : null,
      effectiveEfficiencyKmL: calculatedKmL || v.manual_efficiency || null,
      maintenance: {
        lastServiceKm: v.last_service_km,
        nextServiceKm,
        kmRemainingForService: kmToNextService
      },
      legalDocuments: {
        soap: { date: v.soap_expiration, daysRemaining: daysUntil(v.soap_expiration) },
        permisoCirculacion: {
          date: v.permiso_circulacion_expiration,
          daysRemaining: daysUntil(v.permiso_circulacion_expiration)
        },
        revisionTecnica: {
          date: v.revision_tecnica_expiration,
          daysRemaining: daysUntil(v.revision_tecnica_expiration)
        },
        seguroPrivado: {
          date: v.seguro_privado_expiration,
          daysRemaining: daysUntil(v.seguro_privado_expiration)
        },
        licenciaConducir: {
          date: v.licencia_conducir_expiration,
          daysRemaining: daysUntil(v.licencia_conducir_expiration)
        }
      },
      financials: {
        fuelTotalCLP: vFuelTotal,
        expensesTotalCLP: vExpTotal,
        tcoCLP: vFuelTotal + vExpTotal,
        fuelChargesCount: vFuels.length,
        expensesCount: vExpenses.length
      }
    };
  });

  return {
    country: 'Chile',
    currency: 'CLP',
    userRole: isCompanyAdmin ? 'admin_b2b' : 'driver',
    company: companyContext,
    fleetOverview: {
      totalVehicles: safeVehicles.length,
      totalFuelCharges: safeFuel.length,
      totalExpenseRecords: safeExpenses.length,
      totalTCO_CLP: totalFuelSpend + totalExpensesSpend,
      totalFuelSpend_CLP: totalFuelSpend,
      averagePricePerLiter_CLP:
        totalLiters > 0 ? Math.round(totalFuelSpend / totalLiters) : null,
      totalOperatingExpenses_CLP: totalExpensesSpend,
      expensesByCategory_CLP: expensesByCategory
    },
    vehicles: vehiclesSummary
  };
}

export async function fetchUserChatSessions(userId) {
  const { data: adminMembership } = await supabase
    .from('company_members')
    .select('company_id')
    .eq('user_id', userId)
    .eq('role', 'admin')
    .maybeSingle();

  if (!adminMembership?.company_id) {
    const { data, error } = await supabase
      .from('ai_chat_sessions')
      .select('id, user_id, title, created_at, updated_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });

    if (error) throw error;
    return (data || []).map((s) => ({
      ...s,
      isOwnSession: true,
      ownerName: null
    }));
  }

  const { data: membersData } = await supabase
    .from('company_members')
    .select('*')
    .eq('company_id', adminMembership.company_id);

  const membersList = membersData || [];
  const memberIds = [...new Set(membersList.map((m) => m.user_id).filter(Boolean))];
  const namesById = {};

  membersList.forEach((m) => {
    if (!m.user_id) return;
    namesById[m.user_id] =
      m.full_name || m.driver_name || m.name || m.email || 'Conductor';
  });

  const targetIds = memberIds.length > 0 ? memberIds : [userId];

  const { data, error } = await supabase
    .from('ai_chat_sessions')
    .select('id, user_id, title, created_at, updated_at')
    .in('user_id', targetIds)
    .order('updated_at', { ascending: false });

  if (error) throw error;

  return (data || []).map((s) => ({
    ...s,
    isOwnSession: s.user_id === userId,
    ownerName: s.user_id === userId ? 'Tú (Admin)' : namesById[s.user_id] || 'Conductor'
  }));
}

export async function createUserChatSession(userId, firstPrompt) {
  const cleanTitle =
    firstPrompt.length > 48 ? `${firstPrompt.slice(0, 48).trim()}...` : firstPrompt.trim();

  const { data, error } = await supabase
    .from('ai_chat_sessions')
    .insert({
      user_id: userId,
      title: cleanTitle || 'Nueva consulta'
    })
    .select()
    .single();

  if (error) throw error;
  return {
    ...data,
    isOwnSession: true,
    ownerName: 'Tú (Admin)'
  };
}

export async function fetchSessionMessages(sessionId) {
  const { data, error } = await supabase
    .from('ai_chat_messages')
    .select('id, role, content, created_at')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function persistChatMessage({ sessionId, userId, role, content }) {
  const { data, error } = await supabase
    .from('ai_chat_messages')
    .insert({
      session_id: sessionId,
      user_id: userId,
      role,
      content
    })
    .select()
    .single();

  if (error) throw error;

  await supabase
    .from('ai_chat_sessions')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', sessionId);

  return data;
}

export async function removeChatSession(sessionId) {
  const { error } = await supabase.from('ai_chat_sessions').delete().eq('id', sessionId);
  if (error) throw error;
}

export async function sendMessageToRendixAI({
  userId,
  activeVehicleId = null,
  prompt,
  history = []
}) {
  const rendixContext = await buildRendixFullContext(userId, activeVehicleId);

  const formattedHistory = history.slice(-4).map((msg) => ({
    role: msg.role,
    content: msg.content
  }));

  const { data, error } = await supabase.functions.invoke('ai-assistant', {
    body: {
      prompt,
      history: formattedHistory,
      context: rendixContext
    }
  });

  if (error) {
    throw new Error(error.message || 'Error al comunicarse con Rendix AI');
  }

  return data?.reply || 'No se recibió respuesta del asistente.';
}