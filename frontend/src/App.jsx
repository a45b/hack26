import { useState, useEffect, useRef } from 'react';
import './App.css';

function App() {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('gemini_api_key') || '');
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [spec, setSpec] = useState({ apiName: 'DummyJSON API', endpoints: [] });
  const [errorMsg, setErrorMsg] = useState('');
  const chatEndRef = useRef(null);

  // Load Swagger Spec from backend
  useEffect(() => {
    fetch('http://localhost:5001/api/spec')
      .then(res => {
        if (!res.ok) throw new Error('Failed to fetch API specs');
        return res.json();
      })
      .then(data => {
        setSpec(data);
      })
      .catch(err => {
        console.error('Error fetching spec:', err);
        setErrorMsg('Could not connect to backend server. Make sure the backend is running on port 5001.');
      });
  }, []);

  // Scroll to bottom on new messages
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const saveApiKey = (key) => {
    setApiKey(key);
    localStorage.setItem('gemini_api_key', key);
  };

  const handleSend = async (textToSend) => {
    const promptText = textToSend || input;
    if (!promptText.trim()) return;

    if (!textToSend) setInput('');
    setErrorMsg('');

    // 1. Add User Message
    const userMsg = {
      id: Date.now().toString(),
      sender: 'user',
      text: promptText,
      timestamp: new Date().toLocaleTimeString()
    };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    try {
      const response = await fetch('http://localhost:5001/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-gemini-key': apiKey
        },
        body: JSON.stringify({ prompt: promptText })
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || 'Failed to process request');
      }

      const result = await response.json();

      // 2. Add Tool/API Execution Message if tools were called
      if (result.toolCalls && result.toolCalls.length > 0) {
        result.toolCalls.forEach((call, index) => {
          const toolMsg = {
            id: `tool-${Date.now()}-${index}`,
            sender: 'tool',
            toolCall: {
              name: call.name,
              method: call.method,
              url: call.url,
              status: call.status,
              durationMs: call.durationMs,
              args: call.args,
              success: call.success,
              data: call.data || call.error
            },
            timestamp: new Date().toLocaleTimeString()
          };
          setMessages(prev => [...prev, toolMsg]);
        });
      }

      // 3. Add AI conversational response message
      const aiMsg = {
        id: `ai-${Date.now()}`,
        sender: 'ai',
        text: result.message,
        timestamp: new Date().toLocaleTimeString()
      };
      setMessages(prev => [...prev, aiMsg]);

    } catch (err) {
      console.error('API Error:', err);
      setErrorMsg(err.message || 'Failed to contact the agent.');
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      handleSend();
    }
  };

  const suggestionChips = [
    { label: 'List 5 products', query: 'Show me 5 products' },
    { label: 'Search for iPhone', query: 'Find any iPhones' },
    { label: 'Smart Home category', query: 'Show me products in smart-home category' },
    { label: 'Add a Laptop', query: 'Create a new product with title "Quantum Book", price 1200, category "laptops", and description "Superfast quantum-computing laptop"' }
  ];

  return (
    <div className="app-container">
      {/* Sidebar: Fixed left panel showing active Swagger specs */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="sidebar-title">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
              <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
              <line x1="12" y1="22.08" x2="12" y2="12" />
            </svg>
            API Gateway Spec
          </div>
        </div>
        <div className="sidebar-content">
          <div className="sidebar-section-title">Target: DummyJSON API</div>
          {spec.endpoints.length === 0 ? (
            <div style={{ padding: '0 8px', fontSize: '12px', color: 'var(--outline)' }}>
              Loading specs...
            </div>
          ) : (
            spec.endpoints.map((ep, i) => {
              // Extract method and route from endpoint object
              const isPost = ep.name === 'addProduct';
              const path = isPost ? '/products/add' : 
                           ep.name === 'getProducts' ? '/products' :
                           ep.name === 'searchProducts' ? '/products/search' :
                           ep.name === 'getProductsByCategory' ? '/products/category/{category}' :
                           '/products/{id}';
              
              return (
                <div key={i} className="endpoint-item">
                  <div className="endpoint-header">
                    <span className={`method-badge ${isPost ? 'post' : 'get'}`}>
                      {isPost ? 'post' : 'get'}
                    </span>
                    <span className="endpoint-path">{path}</span>
                  </div>
                  <div className="endpoint-desc">{ep.description}</div>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main chat workspace */}
      <main className="main-workspace">
        <header className="workspace-header">
          <div className="workspace-title">CRM AI Gateway Chat</div>
          <div className="settings-panel">
            <span style={{ fontSize: '11px', fontFamily: 'JetBrains Mono', color: 'var(--on-surface-variant)' }}>
              GEMINI_API_KEY:
            </span>
            <input
              type="password"
              placeholder="Paste Gemini API Key..."
              className="key-input"
              value={apiKey}
              onChange={(e) => saveApiKey(e.target.value)}
            />
          </div>
        </header>

        {/* Chat message display stream */}
        <div className="chat-area">
          {errorMsg && (
            <div style={{
              backgroundColor: 'rgba(255, 180, 171, 0.1)',
              border: '1px solid var(--error)',
              color: 'var(--error)',
              borderRadius: 'var(--radius-sm)',
              padding: '12px',
              fontSize: '13px',
              fontFamily: 'JetBrains Mono',
              marginBottom: '16px'
            }}>
              ERROR: {errorMsg}
            </div>
          )}

          {messages.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-title">Natural Language API Client</div>
              <p className="empty-state-subtitle">
                Ask a natural query below. The AI will translate it into the appropriate Swagger API call, run it, and present the raw payload.
              </p>
              
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px', width: '100%', maxWidth: '600px', marginTop: '16px' }}>
                {suggestionChips.map((chip, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSend(chip.query)}
                    className="log-card"
                    style={{
                      cursor: 'pointer',
                      textAlign: 'left',
                      fontSize: '12px',
                      padding: '10px 14px',
                      backgroundColor: 'var(--surface-container-low)',
                      border: '1px solid var(--outline-variant)'
                    }}
                  >
                    <span style={{ fontFamily: 'JetBrains Mono', color: 'var(--primary)', fontWeight: '600', marginBottom: '4px', display: 'block' }}>
                      {chip.label}
                    </span>
                    <span style={{ color: 'var(--on-surface-variant)' }}>"{chip.query}"</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              if (msg.sender === 'tool') {
                const call = msg.toolCall;
                return (
                  <div key={msg.id} className="log-card tool">
                    <div className="card-header">
                      <span className="sender-tag tool">API CALL EXECUTION</span>
                      <span className="timestamp">{msg.timestamp}</span>
                    </div>
                    
                    {/* Console / Terminal view */}
                    <div className="terminal">
                      <div className="terminal-header">
                        <span className={`terminal-indicator ${call.method.toLowerCase()}`} />
                        <span>HTTP {call.method} REQUEST</span>
                      </div>
                      <div className="terminal-line">
                        <strong style={{ color: 'var(--primary)' }}>URI:</strong> {call.url}
                      </div>
                      <div className="terminal-line">
                        <strong style={{ color: 'var(--primary)' }}>ARGS:</strong> {JSON.stringify(call.args)}
                      </div>
                      <div className="terminal-line">
                        <strong style={{ color: 'var(--primary)' }}>STATUS:</strong>{' '}
                        <span className={call.success ? 'terminal-success' : 'terminal-error'}>
                          {call.status} ({call.durationMs}ms)
                        </span>
                      </div>
                    </div>

                    <div style={{ marginTop: '8px', fontSize: '12px', color: 'var(--on-surface-variant)', fontWeight: '600', fontFamily: 'JetBrains Mono' }}>
                      RAW JSON RESPONSE PAYLOAD:
                    </div>
                    <pre className="code-pre">
                      {JSON.stringify(call.data, null, 2)}
                    </pre>
                  </div>
                );
              }

              const isUser = msg.sender === 'user';
              return (
                <div key={msg.id} className={`log-card ${isUser ? 'user' : 'ai'}`}>
                  <div className="card-header">
                    <span className={`sender-tag ${isUser ? 'user' : 'ai'}`}>
                      {isUser ? 'USER PROMPT' : 'AI RESPONSE'}
                    </span>
                    <span className="timestamp">{msg.timestamp}</span>
                  </div>
                  <div className="card-content">{msg.text}</div>
                </div>
              );
            })
          )}

          {loading && (
            <div className="thinking-container">
              <span>Agent is thinking</span>
              <div className="dot-pulse">
                <div />
                <div />
                <div />
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Input panel */}
        <div className="input-panel">
          <div className="input-container">
            <input
              type="text"
              className="chat-input"
              placeholder={apiKey ? "Ask something (e.g. 'Show me 5 phones')" : "⚠️ Please enter your Gemini API Key in the top header first!"}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyPress}
              disabled={loading || !apiKey}
            />
            <button
              className="send-button"
              onClick={() => handleSend()}
              disabled={loading || !input.trim() || !apiKey}
            >
              Execute
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
