/*
  Nombre del archivo: Sidebar.jsx
  Propósito: Barra lateral autocontenida de RendixApp.
  Mantiene la estética nativa con posicionamiento fijo y segrega el menú
  según el rol (Administrador de Flota B2B vs Conductor).
*/

import React from 'react';
import {
  LayoutDashboard,
  Building2,
  Car,
  FileText,
  Calculator,
  Fuel,
  Receipt,
  MapPin,
  Bell,
  Sun,
  Moon,
  LogOut
} from 'lucide-react';

export default function Sidebar({
  activeTab,
  setActiveTab,
  alertCount = 0,
  theme = 'dark',
  toggleTheme,
  isOpen = false,
  onCloseMobile = () => {},
  userEmail = '',
  onLogout,
  isCompanyAdmin = false
}) {
  // Menú ejecutivamente limpio para Administrador de Flota (sin vistas duplicadas)
  const adminNavItems = [
    {
      id: 'admin_fleet',
      label: 'Mi Flota (Admin)',
      subtitle: 'Unidades, costos y docs',
      icon: Building2,
      badge: alertCount > 0 ? alertCount : null
    },
    {
      id: 'dashboard',
      label: 'Panel Principal',
      subtitle: 'Resumen y métricas TCO',
      icon: LayoutDashboard
    },
    {
      id: 'fuel',
      label: 'Cargas Bencina',
      subtitle: 'Historial de combustible',
      icon: Fuel
    },
    {
      id: 'expenses',
      label: 'Gastos Operativos',
      subtitle: 'Mantención, TAG y seguros',
      icon: Receipt
    },
    {
      id: 'cne',
      label: 'Bencineras CNE',
      subtitle: 'Precios en tiempo real',
      icon: MapPin
    }
  ];

  // Menú completo para Conductor
  const driverNavItems = [
    {
      id: 'dashboard',
      label: 'Panel Principal',
      subtitle: 'Resumen y métricas TCO',
      icon: LayoutDashboard
    },
    {
      id: 'vehicles',
      label: 'Mis Vehículos',
      subtitle: 'Gestión de unidades',
      icon: Car
    },
    {
      id: 'documents',
      label: 'Billetera Digital',
      subtitle: 'SOAP, PRT y Permiso',
      icon: FileText
    },
    {
      id: 'trip',
      label: 'Cotizador Fletes',
      subtitle: 'Tarifas y rentabilidad',
      icon: Calculator
    },
    {
      id: 'fuel',
      label: 'Cargas Bencina',
      subtitle: 'Consumo y eficiencia',
      icon: Fuel
    },
    {
      id: 'expenses',
      label: 'Gastos Operativos',
      subtitle: 'Mantención, TAG y seguros',
      icon: Receipt
    },
    {
      id: 'cne',
      label: 'Bencineras CNE',
      subtitle: 'Precios en tiempo real',
      icon: MapPin
    },
    {
      id: 'alerts',
      label: 'Alertas y Mantención',
      subtitle: 'Vencimientos y servicio',
      icon: Bell,
      badge: alertCount > 0 ? alertCount : null
    }
  ];

  const navItems = isCompanyAdmin ? adminNavItems : driverNavItems;

  const handleSelect = (id) => {
    setActiveTab(id);
    onCloseMobile();
  };

  return (
    <>
      {isOpen && (
        <div
          onClick={onCloseMobile}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.65)',
            zIndex: 998
          }}
        />
      )}

      <aside
        className={`sidebar ${isOpen ? 'open' : ''}`}
        style={{
          width: '264px',
          minWidth: '264px',
          maxWidth: '264px',
          height: '100vh',
          position: 'fixed',
          top: 0,
          left: 0,
          background: 'var(--bg-card)',
          borderRight: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '20px 14px',
          boxSizing: 'border-box',
          overflowY: 'auto',
          zIndex: 999
        }}
      >
        {/* CABECERA + NAVEGACIÓN */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* LOGO */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '4px 8px 16px 8px',
              borderBottom: '1px solid var(--border-color)'
            }}
          >
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '11px',
                background: 'linear-gradient(135deg, #2563eb 0%, #38bdf8 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ffffff',
                flexShrink: 0,
                boxShadow: '0 4px 12px rgba(37, 99, 235, 0.35)'
              }}
            >
              <Car size={20} />
            </div>
            <div>
              <div
                style={{
                  fontSize: '18px',
                  fontWeight: '900',
                  color: 'var(--text-primary)',
                  lineHeight: 1.1
                }}
              >
                Rendix<span style={{ color: '#38bdf8' }}>App</span>
              </div>
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: '700',
                  color: '#38bdf8',
                  marginTop: '3px'
                }}
              >
                {isCompanyAdmin ? 'Gestión de Flota B2B' : 'Gestión Vehicular & TCO'}
              </div>
            </div>
          </div>

          {/* ITEMS DE MENÚ */}
          <nav style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: '12px',
                    border: isActive
                      ? '1px solid rgba(56, 189, 248, 0.45)'
                      : '1px solid transparent',
                    background: isActive
                      ? 'linear-gradient(135deg, rgba(37, 99, 235, 0.18), rgba(56, 189, 248, 0.12))'
                      : 'transparent',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '9px',
                        background: isActive ? '#2563eb' : 'var(--bg-card-inner)',
                        color: isActive ? '#ffffff' : 'var(--text-secondary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                    >
                      <Icon size={16} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '13px',
                          fontWeight: isActive ? '800' : '700',
                          color: 'var(--text-primary)',
                          lineHeight: 1.2,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                      >
                        {item.label}
                      </div>
                      <div
                        style={{
                          fontSize: '10.5px',
                          color: 'var(--text-secondary)',
                          marginTop: '2px',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                      >
                        {item.subtitle}
                      </div>
                    </div>
                  </div>

                  {item.badge && (
                    <span
                      style={{
                        background: '#ef4444',
                        color: '#ffffff',
                        fontSize: '10.5px',
                        fontWeight: '800',
                        padding: '2px 7px',
                        borderRadius: '999px',
                        flexShrink: 0
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* PIE DEL SIDEBAR: USUARIO + TEMA + SALIR */}
        <div
          style={{
            borderTop: '1px solid var(--border-color)',
            paddingTop: '14px',
            marginTop: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}
        >
          <div
            style={{
              background: 'var(--bg-card-inner)',
              border: '1px solid var(--border-color)',
              borderRadius: '11px',
              padding: '9px 11px'
            }}
          >
            <div
              style={{
                fontSize: '10px',
                fontWeight: '800',
                color: isCompanyAdmin ? '#38bdf8' : 'var(--text-secondary)',
                letterSpacing: '0.4px'
              }}
            >
              {isCompanyAdmin ? 'ADMINISTRADOR FLOTA' : 'SESIÓN ACTIVA'}
            </div>
            <div
              style={{
                fontSize: '12px',
                fontWeight: '700',
                color: 'var(--text-primary)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                marginTop: '2px'
              }}
              title={userEmail}
            >
              {userEmail}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={toggleTheme}
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '8px 10px',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-card-inner)',
                color: 'var(--text-primary)',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              {theme === 'dark' ? <Sun size={14} color="#f59e0b" /> : <Moon size={14} color="#2563eb" />}
              <span>{theme === 'dark' ? 'Claro' : 'Oscuro'}</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '8px 10px',
                borderRadius: '10px',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                background: 'rgba(239, 68, 68, 0.1)',
                color: '#ef4444',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              <LogOut size={14} />
              <span>Salir</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}