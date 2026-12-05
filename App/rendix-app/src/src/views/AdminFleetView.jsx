/*
  Nombre del archivo: AdminFleetView.jsx
  Propósito: Vista maestra unificada para Administrador de Flota B2B.
  Consolida en una sola pantalla el control operativo/financiero (odómetro, bencina,
  gastos operativos, costo/km) y la auditoría documental desplegable por unidad.
*/

import React, { useState, useMemo } from 'react';
import {
  Building2,
  Car,
  Fuel,
  Wrench,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Search,
  UserCheck,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Calendar,
  FileCheck2
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import { getDaysUntilExpiration, formatDateCL } from '../utils/dateHelper';
import { getManualEfficiency } from '../utils/efficiencyHelper';

const DOC_TYPES = [
  {
    key: 'soap',
    label: 'SOAP',
    expField: 'soap_expiration',
    fileField: 'soap_file'
  },
  {
    key: 'permiso',
    label: 'Permiso Circulación',
    expField: 'permiso_circulacion_expiration',
    fileField: 'permiso_file'
  },
  {
    key: 'revision',
    label: 'Revisión Técnica',
    expField: 'revision_tecnica_expiration',
    fileField: 'revision_file'
  },
  {
    key: 'seguro',
    label: 'Seguro Privado',
    expField: 'seguro_privado_expiration',
    fileField: 'seguro_file'
  },
  {
    key: 'licencia',
    label: 'Licencia Conducir',
    expField: 'licencia_conducir_expiration',
    fileField: 'licencia_file'
  }
];

export default function AdminFleetView({
  companyInfo,
  companyMembers = [],
  vehicles = [],
  fuelRecords = [],
  expenses = []
}) {
  const [selectedDriverId, setSelectedDriverId] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'alerts' | 'ok'
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedVehicleIds, setExpandedVehicleIds] = useState({});
  const [expandAllDocs, setExpandAllDocs] = useState(false);

  const memberByUserId = useMemo(() => {
    const map = {};
    companyMembers.forEach((m) => {
      map[m.user_id] = m;
    });
    return map;
  }, [companyMembers]);

  const resolveFileUrl = (rawValue) => {
    if (!rawValue) return '';
    if (
      rawValue.startsWith('http://') ||
      rawValue.startsWith('https://') ||
      rawValue.startsWith('data:')
    ) {
      return rawValue;
    }
    const { data } = supabase.storage.from('vehicle-documents').getPublicUrl(rawValue);
    return data?.publicUrl || rawValue;
  };

  // Consolidar métricas financieras + estado documental por vehículo
  const fleetRows = useMemo(() => {
    return vehicles.map((v) => {
      const vFuels = fuelRecords.filter((f) => (f.vehicle_id || f.vehicleId) === v.id);
      const vExpenses = expenses.filter((e) => (e.vehicle_id || e.vehicleId) === v.id);

      const fuelCost = vFuels.reduce((sum, f) => sum + Number(f.total || 0), 0);
      const opCost = vExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
      const totalCost = fuelCost + opCost;

      // Estimación de km recorridos para costo/km
      let estKm = 0;
      const manualEff = getManualEfficiency(v);
      vFuels.forEach((f) => {
        const liters = Number(f.liters || 0);
        if (manualEff > 0 && liters > 0) estKm += liters * manualEff;
      });
      if (estKm === 0 && vFuels.length >= 2) {
        const validOdos = vFuels
          .map((f) => Number(f.odometer || 0))
          .filter((o) => o > 0)
          .sort((a, b) => a - b);
        if (validOdos.length >= 2) {
          estKm = validOdos[validOdos.length - 1] - validOdos[0];
        }
      }
      const costPerKm = estKm > 0 ? Math.round(totalCost / estKm) : null;

      // Documentación
      let expired = 0;
      let warning = 0;
      let valid = 0;
      let attachedCount = 0;

      const docs = DOC_TYPES.map((col) => {
        const expDate = v[col.expField] || '';
        const fileUrl = resolveFileUrl(v[col.fileField] || '');
        if (fileUrl) attachedCount++;

        const daysLeft = getDaysUntilExpiration(expDate);
        let state = 'missing';
        let badgeText = 'Sin fecha';

        if (daysLeft !== null) {
          if (daysLeft < 0) {
            state = 'expired';
            expired++;
            badgeText = daysLeft < -365 ? 'Vencido' : `Vencido (${Math.abs(daysLeft)}d)`;
          } else if (daysLeft <= 30) {
            state = 'warning';
            warning++;
            badgeText = daysLeft === 0 ? 'Vence hoy' : `En ${daysLeft}d`;
          } else {
            state = 'ok';
            valid++;
            badgeText = 'Vigente';
          }
        }

        return { ...col, expDate, fileUrl, daysLeft, state, badgeText };
      });

      const owner = memberByUserId[v.user_id];
      const hasAlert = expired > 0 || warning > 0;

      return {
        ...v,
        ownerName: owner?.driver_name || 'Sin asignar',
        ownerEmail: owner?.driver_email || '',
        fuelCost,
        opCost,
        totalCost,
        costPerKm,
        docs,
        expired,
        warning,
        valid,
        attachedCount,
        hasAlert
      };
    });
  }, [vehicles, fuelRecords, expenses, memberByUserId]);

  const filteredRows = useMemo(() => {
    return fleetRows.filter((v) => {
      if (selectedDriverId !== 'all' && v.user_id !== selectedDriverId) return false;
      if (statusFilter === 'alerts' && !v.hasAlert) return false;
      if (statusFilter === 'ok' && v.hasAlert) return false;

      const q = searchTerm.trim().toLowerCase();
      if (!q) return true;

      return (
        (v.name || '').toLowerCase().includes(q) ||
        (v.plate || '').toLowerCase().includes(q) ||
        (v.brand || '').toLowerCase().includes(q) ||
        (v.model || '').toLowerCase().includes(q) ||
        v.ownerName.toLowerCase().includes(q)
      );
    });
  }, [fleetRows, selectedDriverId, statusFilter, searchTerm]);

  const totals = useMemo(() => {
    let km = 0;
    let fuel = 0;
    let op = 0;
    let docAlerts = 0;
    const activeDrivers = new Set();

    filteredRows.forEach((v) => {
      km += Number(v.currentKm || 0);
      fuel += v.fuelCost;
      op += v.opCost;
      docAlerts += v.expired + v.warning;
      if (v.user_id) activeDrivers.add(v.user_id);
    });

    return {
      km,
      fuel,
      op,
      consolidated: fuel + op,
      docAlerts,
      activeDriversCount: activeDrivers.size
    };
  }, [filteredRows]);

  const toggleVehicleDocs = (vehicleId) => {
    setExpandedVehicleIds((prev) => ({
      ...prev,
      [vehicleId]: !prev[vehicleId]
    }));
  };

  const handleToggleAllDocs = () => {
    const nextState = !expandAllDocs;
    setExpandAllDocs(nextState);
    const updated = {};
    filteredRows.forEach((v) => {
      updated[v.id] = nextState;
    });
    setExpandedVehicleIds(updated);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', width: '100%' }}>
      {/* CABECERA EMPRESARIAL */}
      <div
        style={{
          background: 'linear-gradient(135deg, var(--bg-card) 0%, var(--bg-card-inner) 100%)',
          border: '1px solid rgba(56, 189, 248, 0.32)',
          borderRadius: '18px',
          padding: '20px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
          boxShadow: 'var(--shadow-card)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, #2563eb, #0ea5e9)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: '0 6px 16px rgba(37, 99, 235, 0.35)'
            }}
          >
            <Building2 size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: '21px', fontWeight: '900', color: 'var(--text-primary)' }}>
                {companyInfo?.name || 'Gestión de Flota Empresarial'}
              </h2>
              <span
                style={{
                  background: 'rgba(56, 189, 248, 0.15)',
                  border: '1px solid rgba(56, 189, 248, 0.35)',
                  color: '#38bdf8',
                  fontSize: '10.5px',
                  fontWeight: '800',
                  padding: '3px 9px',
                  borderRadius: '999px'
                }}
              >
                MODO EMPRESA B2B
              </span>
            </div>
            <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
              {companyInfo?.rut ? `RUT ${companyInfo.rut} • ` : ''}
              Control consolidado de flota, costos TCO y documentación legal por unidad.
            </p>
          </div>
        </div>

        {/* FILTROS */}
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={filterBoxStyle}>
            <UserCheck size={15} color="#38bdf8" />
            <select
              value={selectedDriverId}
              onChange={(e) => setSelectedDriverId(e.target.value)}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-primary)',
                fontSize: '13px',
                fontWeight: '700',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="all" style={{ background: 'var(--bg-card)' }}>
                Todos los conductores ({companyMembers.length})
              </option>
              {companyMembers.map((m) => (
                <option key={m.user_id} value={m.user_id} style={{ background: 'var(--bg-card)' }}>
                  {m.driver_name}
                </option>
              ))}
            </select>
          </div>

          <div style={filterBoxStyle}>
            <Search size={15} color="var(--text-secondary)" />
            <input
              type="text"
              placeholder="Buscar patente, auto o chofer..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-primary)',
                fontSize: '13px',
                outline: 'none',
                width: '185px'
              }}
            />
          </div>
        </div>
      </div>

      {/* 4 KPIs EJECUTIVOS */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '14px'
        }}
      >
        <div style={kpiCardStyle}>
          <div style={kpiHeaderStyle}>
            <span>UNIDADES EN FLOTA</span>
            <Car size={16} color="#38bdf8" />
          </div>
          <div style={{ fontSize: '26px', fontWeight: '900', color: 'var(--text-primary)' }}>
            {filteredRows.length}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            {totals.activeDriversCount} conductor(es) • {totals.km.toLocaleString('es-CL')} km
          </div>
        </div>

        <div style={kpiCardStyle}>
          <div style={kpiHeaderStyle}>
            <span>GASTO COMBUSTIBLE</span>
            <Fuel size={16} color="#22c55e" />
          </div>
          <div style={{ fontSize: '26px', fontWeight: '900', color: '#22c55e' }}>
            ${totals.fuel.toLocaleString('es-CL')}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            Consumo acumulado de unidades
          </div>
        </div>

        <div style={kpiCardStyle}>
          <div style={kpiHeaderStyle}>
            <span>GASTOS OPERATIVOS</span>
            <Wrench size={16} color="#f43f5e" />
          </div>
          <div style={{ fontSize: '26px', fontWeight: '900', color: '#f43f5e' }}>
            ${totals.op.toLocaleString('es-CL')}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            Mantenciones, TAG, seguros y peajes
          </div>
        </div>

        <div style={kpiCardStyle}>
          <div style={kpiHeaderStyle}>
            <span>ALERTAS DOCUMENTALES</span>
            <AlertTriangle size={16} color="#f59e0b" />
          </div>
          <div style={{ fontSize: '26px', fontWeight: '900', color: totals.docAlerts > 0 ? '#f59e0b' : '#22c55e' }}>
            {totals.docAlerts > 0 ? `${totals.docAlerts} Alertas` : 'Todo al día'}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            SOAP, Permiso, PRT, Seguro y Licencia
          </div>
        </div>
      </div>

      {/* BARRA DE ACCIONES RÁPIDAS */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {[
            { id: 'all', label: `Todas (${fleetRows.length})` },
            { id: 'alerts', label: 'Con alertas docs' },
            { id: 'ok', label: 'Documentación al día' }
          ].map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                style={{
                  padding: '7px 14px',
                  borderRadius: '999px',
                  border: active
                    ? '1px solid rgba(56, 189, 248, 0.5)'
                    : '1px solid var(--border-color)',
                  background: active ? 'rgba(56, 189, 248, 0.16)' : 'var(--bg-card)',
                  color: active ? '#38bdf8' : 'var(--text-secondary)',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '13px', fontWeight: '800', color: 'var(--text-primary)' }}>
            Total Consolidado: ${totals.consolidated.toLocaleString('es-CL')}
          </span>
          <button
            type="button"
            onClick={handleToggleAllDocs}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 13px',
              borderRadius: '10px',
              border: '1px solid rgba(56, 189, 248, 0.4)',
              background: 'rgba(56, 189, 248, 0.12)',
              color: '#38bdf8',
              fontSize: '12px',
              fontWeight: '700',
              cursor: 'pointer'
            }}
          >
            <FileCheck2 size={14} />
            <span>{expandAllDocs ? 'Ocultar documentos' : 'Ver todos los documentos'}</span>
          </button>
        </div>
      </div>

      {/* TARJETAS UNIFICADAS POR VEHÍCULO */}
      {filteredRows.length === 0 ? (
        <div
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            padding: '36px',
            textAlign: 'center',
            color: 'var(--text-secondary)'
          }}
        >
          No se encontraron vehículos que coincidan con el filtro actual.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {filteredRows.map((v) => {
            const isExpanded = Boolean(expandedVehicleIds[v.id]);

            return (
              <div
                key={v.id}
                style={{
                  background: 'var(--bg-card)',
                  border:
                    v.expired > 0
                      ? '1px solid rgba(239, 68, 68, 0.35)'
                      : '1px solid var(--border-color)',
                  borderRadius: '16px',
                  overflow: 'hidden',
                  boxShadow: 'var(--shadow-card)'
                }}
              >
                {/* FILA PRINCIPAL DE LA UNIDAD */}
                <div
                  style={{
                    padding: '16px 20px',
                    display: 'grid',
                    gridTemplateColumns: 'minmax(240px, 1.4fr) repeat(4, minmax(105px, 0.8fr)) auto',
                    alignItems: 'center',
                    gap: '16px'
                  }}
                >
                  {/* FOTO + NOMBRE + PATENTE + CONDUCTOR */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0 }}>
                    <div
                      style={{
                        width: '74px',
                        height: '54px',
                        borderRadius: '11px',
                        background: 'var(--bg-card-inner)',
                        border: '1px solid var(--border-color)',
                        overflow: 'hidden',
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      {v.image_url ? (
                        <img
                          src={v.image_url}
                          alt={v.name}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <Car size={24} color="#64748b" />
                      )}
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: '15px',
                            fontWeight: '900',
                            color: 'var(--text-primary)'
                          }}
                        >
                          {v.name}
                        </span>
                        <span
                          style={{
                            background: 'rgba(56, 189, 248, 0.14)',
                            border: '1px solid rgba(56, 189, 248, 0.35)',
                            color: '#38bdf8',
                            fontSize: '11px',
                            fontWeight: '800',
                            padding: '2px 7px',
                            borderRadius: '6px'
                          }}
                        >
                          {v.plate}
                        </span>
                      </div>
                      <div
                        style={{
                          fontSize: '12px',
                          color: 'var(--text-secondary)',
                          marginTop: '2px'
                        }}
                      >
                        {v.brand} {v.model} • <strong style={{ color: 'var(--text-primary)' }}>{v.ownerName}</strong>
                      </div>
                    </div>
                  </div>

                  {/* ODÓMETRO */}
                  <div>
                    <div style={metricLabelStyle}>ODÓMETRO</div>
                    <div style={{ fontSize: '14px', fontWeight: '800', color: 'var(--text-primary)' }}>
                      {Number(v.currentKm || 0).toLocaleString('es-CL')} km
                    </div>
                  </div>

                  {/* BENCINA */}
                  <div>
                    <div style={metricLabelStyle}>BENCINA</div>
                    <div style={{ fontSize: '14px', fontWeight: '800', color: '#38bdf8' }}>
                      ${v.fuelCost.toLocaleString('es-CL')}
                    </div>
                  </div>

                  {/* OPERATIVOS */}
                  <div>
                    <div style={metricLabelStyle}>OPERATIVOS</div>
                    <div style={{ fontSize: '14px', fontWeight: '800', color: '#f43f5e' }}>
                      ${v.opCost.toLocaleString('es-CL')}
                    </div>
                  </div>

                  {/* COSTO / KM */}
                  <div>
                    <div style={metricLabelStyle}>COSTO / KM</div>
                    <div style={{ fontSize: '14px', fontWeight: '800', color: 'var(--text-primary)' }}>
                      {v.costPerKm ? `$${v.costPerKm} / km` : '—'}
                    </div>
                  </div>

                  {/* ESTADO DOCUMENTAL + BOTÓN DESPLEGABLE */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', justifyContent: 'flex-end' }}>
                    <span
                      style={{
                        padding: '5px 11px',
                        borderRadius: '999px',
                        fontSize: '11.5px',
                        fontWeight: '800',
                        background:
                          v.expired > 0
                            ? 'rgba(239, 68, 68, 0.14)'
                            : v.warning > 0
                            ? 'rgba(245, 158, 11, 0.14)'
                            : 'rgba(34, 197, 94, 0.14)',
                        color:
                          v.expired > 0
                            ? '#ef4444'
                            : v.warning > 0
                            ? '#f59e0b'
                            : '#22c55e',
                        border:
                          v.expired > 0
                            ? '1px solid rgba(239, 68, 68, 0.35)'
                            : v.warning > 0
                            ? '1px solid rgba(245, 158, 11, 0.35)'
                            : '1px solid rgba(34, 197, 94, 0.3)',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {v.expired > 0
                        ? `${v.expired} Vencido(s)`
                        : v.warning > 0
                        ? `${v.warning} Por vencer`
                        : 'Docs al día'}
                    </span>

                    <button
                      type="button"
                      onClick={() => toggleVehicleDocs(v.id)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '7px 11px',
                        borderRadius: '9px',
                        border: '1px solid var(--border-color)',
                        background: isExpanded ? 'rgba(56, 189, 248, 0.14)' : 'var(--bg-card-inner)',
                        color: isExpanded ? '#38bdf8' : 'var(--text-primary)',
                        fontSize: '12px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      <span>Docs ({v.attachedCount}/5)</span>
                      {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>
                  </div>
                </div>

                {/* PANEL DESPLEGABLE DE DOCUMENTOS LEGALES */}
                {isExpanded && (
                  <div
                    style={{
                      borderTop: '1px solid var(--border-color)',
                      background: 'var(--bg-card-inner)',
                      padding: '16px 20px',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
                      gap: '12px'
                    }}
                  >
                    {v.docs.map((doc) => {
                      const styleMap = {
                        expired: {
                          border: 'rgba(239, 68, 68, 0.38)',
                          badgeBg: 'rgba(239, 68, 68, 0.16)',
                          badgeColor: '#ef4444'
                        },
                        warning: {
                          border: 'rgba(245, 158, 11, 0.38)',
                          badgeBg: 'rgba(245, 158, 11, 0.16)',
                          badgeColor: '#f59e0b'
                        },
                        ok: {
                          border: 'rgba(34, 197, 94, 0.32)',
                          badgeBg: 'rgba(34, 197, 94, 0.15)',
                          badgeColor: '#22c55e'
                        },
                        missing: {
                          border: 'var(--border-color)',
                          badgeBg: 'rgba(148, 163, 184, 0.15)',
                          badgeColor: 'var(--text-secondary)'
                        }
                      }[doc.state];

                      return (
                        <div
                          key={doc.key}
                          style={{
                            background: 'var(--bg-card)',
                            border: `1px solid ${styleMap.border}`,
                            borderRadius: '12px',
                            padding: '12px',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: '10px'
                          }}
                        >
                          <div>
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: '6px'
                              }}
                            >
                              <span style={{ fontSize: '12.5px', fontWeight: '800', color: 'var(--text-primary)' }}>
                                {doc.label}
                              </span>
                            </div>

                            <div style={{ marginTop: '6px' }}>
                              <span
                                style={{
                                  display: 'inline-block',
                                  background: styleMap.badgeBg,
                                  color: styleMap.badgeColor,
                                  fontSize: '10.5px',
                                  fontWeight: '800',
                                  padding: '2px 8px',
                                  borderRadius: '999px'
                                }}
                              >
                                {doc.badgeText}
                              </span>
                            </div>

                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '5px',
                                fontSize: '11.5px',
                                color: 'var(--text-secondary)',
                                marginTop: '8px'
                              }}
                            >
                              <Calendar size={12} />
                              <span>{doc.expDate ? formatDateCL(doc.expDate) : 'Sin fecha'}</span>
                            </div>
                          </div>

                          {doc.fileUrl ? (
                            <a
                              href={doc.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '5px',
                                padding: '6px 10px',
                                borderRadius: '8px',
                                background: '#2563eb',
                                color: '#ffffff',
                                fontSize: '11.5px',
                                fontWeight: '700',
                                textDecoration: 'none'
                              }}
                            >
                              <span>Abrir respaldo</span>
                              <ExternalLink size={12} />
                            </a>
                          ) : (
                            <div
                              style={{
                                padding: '6px 10px',
                                borderRadius: '8px',
                                border: '1px dashed var(--border-color)',
                                color: 'var(--text-secondary)',
                                fontSize: '11px',
                                textAlign: 'center',
                                opacity: 0.7
                              }}
                            >
                              Sin respaldo
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const filterBoxStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  background: 'var(--bg-card)',
  border: '1px solid var(--border-color)',
  borderRadius: '11px',
  padding: '8px 13px'
};

const kpiCardStyle = {
  background: 'var(--bg-card)',
  border: '1px solid var(--border-color)',
  borderRadius: '15px',
  padding: '16px 18px',
  boxShadow: 'var(--shadow-card)',
  display: 'flex',
  flexDirection: 'column',
  gap: '6px'
};

const kpiHeaderStyle = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  fontSize: '11px',
  fontWeight: '800',
  color: 'var(--text-secondary)',
  letterSpacing: '0.4px'
};

const metricLabelStyle = {
  fontSize: '10px',
  fontWeight: '800',
  color: 'var(--text-secondary)',
  letterSpacing: '0.4px',
  marginBottom: '2px'
};