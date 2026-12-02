import React, { useState, useEffect, useRef } from 'react';
import {
  fetchUserChatSessions,
  createUserChatSession,
  fetchSessionMessages,
  persistChatMessage,
  removeChatSession,
  sendMessageToRendixAI
} from '../services/aiService';

const QUICK_PROMPTS = [
  '¿Cómo está el estado legal y mantenciones de mi flota?',
  'Analiza mi gasto de combustible y rendimiento real km/L',
  'Cotiza un flete de 120 km ida y vuelta con mi vehículo activo',
  '¿En qué categoría estoy gastando más dinero este mes?'
];

function renderInlineFormatting(text) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} style={{ fontWeight: 700, color: '#ffffff' }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={i}
          style={{
            backgroundColor: 'rgba(15, 23, 42, 0.85)',
            padding: '1px 5px',
            borderRadius: '4px',
            fontSize: '12px',
            color: '#38bdf8'
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function FormattedMessage({ content }) {
  const lines = String(content || '').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (trimmed === '---') {
      blocks.push(
        <hr
          key={`hr-${i}`}
          style={{ border: 'none', borderTop: '1px solid #334155', margin: '10px 0' }}
        />
      );
      i++;
      continue;
    }

    if (trimmed.startsWith('|') && i + 1 < lines.length && lines[i + 1].trim().startsWith('|')) {
      const tableLines = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i].trim());
        i++;
      }

      const parsedRows = tableLines
        .filter((row) => !/^\|[\s:-|]+\|$/.test(row))
        .map((row) =>
          row
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((cell) => cell.trim())
        );

      if (parsedRows.length > 0) {
        const [headers, ...bodyRows] = parsedRows;
        blocks.push(
          <div key={`tbl-${i}`} style={{ overflowX: 'auto', margin: '8px 0' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '12.5px',
                backgroundColor: '#0f172a',
                borderRadius: '8px',
                overflow: 'hidden'
              }}
            >
              <thead>
                <tr>
                  {headers.map((h, idx) => (
                    <th
                      key={idx}
                      style={{
                        textAlign: 'left',
                        padding: '8px 10px',
                        borderBottom: '1px solid #334155',
                        color: '#38bdf8',
                        fontWeight: 700
                      }}
                    >
                      {renderInlineFormatting(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bodyRows.map((row, rIdx) => (
                  <tr key={rIdx}>
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        style={{
                          padding: '7px 10px',
                          borderBottom: '1px solid #1e293b',
                          color: '#e2e8f0'
                        }}
                      >
                        {renderInlineFormatting(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      continue;
    }

    if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
      const titleText = trimmed.replace(/^#{2,3}\s+/, '');
      blocks.push(
        <div
          key={`h-${i}`}
          style={{
            fontWeight: 700,
            fontSize: '14.5px',
            color: '#93c5fd',
            marginTop: '8px',
            marginBottom: '4px'
          }}
        >
          {renderInlineFormatting(titleText)}
        </div>
      );
      i++;
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} style={{ margin: '4px 0', paddingLeft: '18px' }}>
          {items.map((item, idx) => (
            <li key={idx} style={{ marginBottom: '4px' }}>
              {renderInlineFormatting(item)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} style={{ margin: '4px 0', paddingLeft: '20px' }}>
          {items.map((item, idx) => (
            <li key={idx} style={{ marginBottom: '4px' }}>
              {renderInlineFormatting(item)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    blocks.push(
      <p key={`p-${i}`} style={{ margin: '4px 0' }}>
        {renderInlineFormatting(trimmed)}
      </p>
    );
    i++;
  }

  return <div>{blocks}</div>;
}

export default function AiChatDrawer({ user, selectedVehicle }) {
  const [isOpen, setIsOpen] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const messagesEndRef = useRef(null);

  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;
  const isReadOnlySession = Boolean(activeSession && activeSession.isOwnSession === false);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, isOpen]);

  useEffect(() => {
    if (!user?.id || !isOpen) return;
    const initSessions = async () => {
      try {
        setLoadingHistory(true);
        const userSessions = await fetchUserChatSessions(user.id);
        setSessions(userSessions);
        if (userSessions.length > 0 && !activeSessionId) {
          setActiveSessionId(userSessions[0].id);
          const msgs = await fetchSessionMessages(userSessions[0].id);
          setMessages(msgs);
        }
      } catch (err) {
        console.error('Error cargando historial de chat:', err);
      } finally {
        setLoadingHistory(false);
      }
    };
    initSessions();
  }, [user?.id, isOpen]);

  const handleSelectSession = async (sessionId) => {
    if (sessionId === activeSessionId) return;
    setActiveSessionId(sessionId);
    try {
      const msgs = await fetchSessionMessages(sessionId);
      setMessages(msgs);
    } catch (err) {
      console.error('Error cargando mensajes:', err);
    }
  };

  const handleNewChat = () => {
    setActiveSessionId(null);
    setMessages([]);
  };

  const handleDeleteSession = async (e, sessionId) => {
    e.stopPropagation();
    try {
      await removeChatSession(sessionId);
      const updated = sessions.filter((s) => s.id !== sessionId);
      setSessions(updated);
      if (activeSessionId === sessionId) {
        if (updated.length > 0) {
          setActiveSessionId(updated[0].id);
          const msgs = await fetchSessionMessages(updated[0].id);
          setMessages(msgs);
        } else {
          setActiveSessionId(null);
          setMessages([]);
        }
      }
    } catch (err) {
      console.error('Error eliminando sesión:', err);
    }
  };

  const handleSend = async (customPrompt = null) => {
    const textToSend = (customPrompt || input).trim();
    if (!textToSend || loading || !user?.id || isReadOnlySession) return;

    setInput('');
    setLoading(true);

    try {
      let currentSessionId = activeSessionId;

      if (!currentSessionId) {
        const newSession = await createUserChatSession(user.id, textToSend);
        currentSessionId = newSession.id;
        setActiveSessionId(currentSessionId);
        setSessions((prev) => [newSession, ...prev]);
      }

      const optimisticUserMsg = {
        id: `temp-${Date.now()}`,
        role: 'user',
        content: textToSend
      };
      setMessages((prev) => [...prev, optimisticUserMsg]);

      const savedUserMsg = await persistChatMessage({
        sessionId: currentSessionId,
        userId: user.id,
        role: 'user',
        content: textToSend
      });

      const aiReply = await sendMessageToRendixAI({
        userId: user.id,
        activeVehicleId: selectedVehicle?.id || null,
        prompt: textToSend,
        history: messages
      });

      const savedAiMsg = await persistChatMessage({
        sessionId: currentSessionId,
        userId: user.id,
        role: 'assistant',
        content: aiReply
      });

      setMessages((prev) =>
        prev.map((m) => (m.id === optimisticUserMsg.id ? savedUserMsg : m)).concat(savedAiMsg)
      );

      setSessions((prev) => {
        const current = prev.find((s) => s.id === currentSessionId);
        const others = prev.filter((s) => s.id !== currentSessionId);
        return current ? [{ ...current, updated_at: new Date().toISOString() }, ...others] : prev;
      });
    } catch (err) {
      console.error('Error en Rendix AI:', err);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `⚠️ Ocurrió un error al procesar tu consulta: ${err.message}`
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 9990,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '12px 18px',
            borderRadius: '999px',
            border: '1px solid rgba(56, 189, 248, 0.35)',
            background: 'linear-gradient(135deg, #4f46e5 0%, #0284c7 100%)',
            color: '#ffffff',
            fontWeight: 700,
            fontSize: '14px',
            cursor: 'pointer',
            boxShadow: '0 10px 25px rgba(15, 23, 42, 0.55)'
          }}
        >
          <span>✨ Rendix AI</span>
        </button>
      )}

      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(2, 6, 23, 0.75)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            justifyContent: 'flex-end'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '880px',
              height: '100vh',
              backgroundColor: '#0b1120',
              color: '#f8fafc',
              borderLeft: '1px solid #1e293b',
              display: 'flex',
              overflow: 'hidden',
              boxShadow: '-12px 0 40px rgba(0, 0, 0, 0.6)'
            }}
          >
            {/* Panel lateral de historial */}
            <aside
              style={{
                width: '240px',
                borderRight: '1px solid #1e293b',
                backgroundColor: '#070b14',
                display: 'flex',
                flexDirection: 'column',
                flexShrink: 0
              }}
            >
              <div style={{ padding: '16px', borderBottom: '1px solid #1e293b' }}>
                <button
                  type="button"
                  onClick={handleNewChat}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    backgroundColor: '#4f46e5',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '10px',
                    fontWeight: 600,
                    fontSize: '13px',
                    cursor: 'pointer'
                  }}
                >
                  + Nueva consulta
                </button>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: '#64748b',
                    marginBottom: '10px',
                    paddingLeft: '6px'
                  }}
                >
                  Historial de consultas
                </div>

                {loadingHistory ? (
                  <p style={{ fontSize: '12px', color: '#94a3b8', textAlign: 'center', padding: '16px' }}>
                    Cargando...
                  </p>
                ) : sessions.length === 0 ? (
                  <p style={{ fontSize: '12px', color: '#64748b', textAlign: 'center', padding: '16px 8px' }}>
                    Aún no tienes consultas guardadas.
                  </p>
                ) : (
                  sessions.map((s) => {
                    const isActive = activeSessionId === s.id;
                    return (
                      <div
                        key={s.id}
                        onClick={() => handleSelectSession(s.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          padding: '9px 10px',
                          borderRadius: '8px',
                          marginBottom: '4px',
                          cursor: 'pointer',
                          fontSize: '13px',
                          backgroundColor: isActive ? 'rgba(79, 70, 229, 0.2)' : 'transparent',
                          color: isActive ? '#a5b4fc' : '#cbd5e1'
                        }}
                      >
                        <div style={{ overflow: 'hidden', flex: 1 }}>
                          <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            💬 {s.title}
                          </div>
                          {s.ownerName && (
                            <div
                              style={{
                                fontSize: '10.5px',
                                color: s.isOwnSession ? '#38bdf8' : '#94a3b8',
                                marginTop: '2px',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap'
                              }}
                            >
                              👤 {s.ownerName}
                            </div>
                          )}
                        </div>
                        {s.isOwnSession !== false && (
                          <button
                            type="button"
                            onClick={(e) => handleDeleteSession(e, s.id)}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: '#94a3b8',
                              cursor: 'pointer',
                              padding: '2px',
                              fontSize: '12px'
                            }}
                            title="Eliminar"
                          >
                            🗑️
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Área principal de conversación */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <div
                style={{
                  padding: '14px 20px',
                  borderBottom: '1px solid #1e293b',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: '#0f172a'
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '15px', color: '#f8fafc' }}>
                    ✨ Rendix AI — Copiloto de Flota
                  </div>
                  <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                    Conectado a tu flota, cargas CNE, gastos y documentación legal
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  style={{
                    background: '#1e293b',
                    border: 'none',
                    color: '#cbd5e1',
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    fontWeight: 700
                  }}
                  title="Cerrar"
                >
                  ✕
                </button>
              </div>

              <div
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px'
                }}
              >
                {messages.length === 0 ? (
                  <div style={{ margin: 'auto', maxWidth: '500px', textAlign: 'center', padding: '20px' }}>
                    <div style={{ fontSize: '32px', marginBottom: '10px' }}>🤖</div>
                    <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '8px' }}>
                      ¿Qué analizamos hoy en tu flota?
                    </h3>
                    <p style={{ fontSize: '13px', color: '#94a3b8', marginBottom: '20px', lineHeight: 1.5 }}>
                      Tengo acceso completo a tus vehículos, rendimiento real de combustible, gastos históricos, vencimientos legales y precios CNE.
                    </p>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                        gap: '10px'
                      }}
                    >
                      {QUICK_PROMPTS.map((q, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleSend(q)}
                          style={{
                            textAlign: 'left',
                            padding: '12px',
                            fontSize: '12.5px',
                            lineHeight: 1.4,
                            borderRadius: '10px',
                            border: '1px solid #1e293b',
                            backgroundColor: '#111827',
                            color: '#e2e8f0',
                            cursor: 'pointer'
                          }}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    return (
                      <div
                        key={msg.id}
                        style={{
                          display: 'flex',
                          gap: '10px',
                          justifyContent: isUser ? 'flex-end' : 'flex-start',
                          alignItems: 'flex-start'
                        }}
                      >
                        <div
                          style={{
                            maxWidth: '82%',
                            padding: '12px 15px',
                            borderRadius: '14px',
                            fontSize: '13.5px',
                            lineHeight: 1.55,
                            backgroundColor: isUser ? '#4f46e5' : '#1e293b',
                            color: '#f8fafc'
                          }}
                        >
                          {isUser ? msg.content : <FormattedMessage content={msg.content} />}
                        </div>
                      </div>
                    );
                  })
                )}

                {loading && (
                  <div style={{ color: '#94a3b8', fontSize: '13px' }}>
                    ⏳ Analizando flota, costos y documentación...
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {isReadOnlySession ? (
                <div
                  style={{
                    padding: '12px 20px',
                    borderTop: '1px solid #1e293b',
                    backgroundColor: '#0f172a',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    fontSize: '12.5px',
                    color: '#94a3b8'
                  }}
                >
                  <span>
                    👁️ Viendo historial de <strong>{activeSession?.ownerName}</strong> (solo lectura).
                  </span>
                  <button
                    type="button"
                    onClick={handleNewChat}
                    style={{
                      padding: '7px 12px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: '#4f46e5',
                      color: '#fff',
                      fontWeight: 600,
                      fontSize: '12px',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    + Mi nueva consulta
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSend();
                  }}
                  style={{
                    padding: '14px 20px',
                    borderTop: '1px solid #1e293b',
                    backgroundColor: '#0f172a',
                    display: 'flex',
                    gap: '10px'
                  }}
                >
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Pregunta sobre TCO, rendimiento km/L, vencimientos o cotiza un flete..."
                    style={{
                      flex: 1,
                      padding: '11px 14px',
                      borderRadius: '10px',
                      border: '1px solid #334155',
                      backgroundColor: '#1e293b',
                      color: '#f8fafc',
                      fontSize: '13.5px',
                      outline: 'none'
                    }}
                  />
                  <button
                    type="submit"
                    disabled={!input.trim() || loading}
                    style={{
                      padding: '0 18px',
                      borderRadius: '10px',
                      border: 'none',
                      backgroundColor: !input.trim() || loading ? '#334155' : '#4f46e5',
                      color: '#ffffff',
                      fontWeight: 600,
                      fontSize: '13.5px',
                      cursor: !input.trim() || loading ? 'not-allowed' : 'pointer'
                    }}
                  >
                    Enviar
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}