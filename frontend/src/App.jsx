import { useState, useEffect, useRef } from 'react';
import './App.css';

// Dynamic Data Table Component
function DataTable({ data }) {
  if (!Array.isArray(data) || data.length === 0) {
    return <div style={{ fontSize: '12px', color: 'var(--outline)', padding: '12px' }}>No records found.</div>;
  }
  const sample = data[0];
  const keys = Object.keys(sample).filter(key => typeof sample[key] !== 'object' && key !== 'id');
  const formatHeader = (key) => key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase());

  return (
    <div className="data-table-container">
      <table className="data-table">
        <thead>
          <tr>{keys.map((key) => <th key={key}>{formatHeader(key)}</th>)}</tr>
        </thead>
        <tbody>
          {data.map((row, idx) => (
            <tr key={idx}>
              {keys.map((key) => {
                const val = row[key];
                return (
                  <td key={key}>
                    {typeof val === 'number' && key.toLowerCase().includes('price') ? `$${val.toFixed(2)}` : String(val)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Dynamic Data Card Component
function DataCard({ data }) {
  if (!data || typeof data !== 'object') return null;
  const isProduct = 'title' in data;
  
  if (isProduct) {
    const { title, price, description, category, brand, stock, rating } = data;
    return (
      <div className="data-card">
        <div className="data-card-header">
          <div>
            <div className="data-card-title">{title}</div>
            {brand && <div className="data-card-subtitle">Brand: {brand}</div>}
          </div>
          {category && <span className="data-card-badge">{category}</span>}
        </div>
        <div className="data-card-grid">
          {price !== undefined && (
            <div className="data-card-field">
              <span className="data-card-label">Price</span>
              <span className="data-card-value price">${Number(price).toFixed(2)}</span>
            </div>
          )}
          {rating !== undefined && (
            <div className="data-card-field">
              <span className="data-card-label">Rating</span>
              <span className="data-card-value mono">{rating} / 5</span>
            </div>
          )}
          {stock !== undefined && (
            <div className="data-card-field">
              <span className="data-card-label">In Stock</span>
              <span className="data-card-value mono">{stock} units</span>
            </div>
          )}
          {description && (
            <div className="data-card-field full-width">
              <span className="data-card-label">Description</span>
              <span className="data-card-value">{description}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  const fields = Object.entries(data).filter(([k, v]) => typeof v !== 'object' && k !== 'id');
  return (
    <div className="data-card">
      <div className="data-card-header">
        <div className="data-card-title">Item Details</div>
      </div>
      <div className="data-card-grid">
        {fields.map(([key, val]) => (
          <div key={key} className="data-card-field">
            <span className="data-card-label">
              {key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())}
            </span>
            <span className="data-card-value mono">{String(val)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function App() {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('gemini_api_key') || '');
  const [provider, setProvider] = useState(() => localStorage.getItem('llm_provider') || 'ollama');
  const [projects, setProjects] = useState([]);
  const [activeProject, setActiveProject] = useState(null);
  const [specs, setSpecs] = useState([]);
  
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  
  const [newProjectName, setNewProjectName] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [uploadSpecContent, setUploadSpecContent] = useState('');
  const [uploadSpecName, setUploadSpecName] = useState('');
  
  const chatEndRef = useRef(null);

  useEffect(() => {
    fetchProjects();
  }, []);

  useEffect(() => {
    if (activeProject) {
      fetchSpecs(activeProject.id);
      setMessages([]);
    }
  }, [activeProject]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const fetchProjects = async () => {
    try {
      const res = await fetch('http://localhost:5001/api/projects');
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to fetch projects');
      }
      const data = await res.json();
      setProjects(Array.isArray(data) ? data : []);
      if (Array.isArray(data) && data.length > 0 && !activeProject) {
        setActiveProject(data[0]);
      }
    } catch (err) {
      console.error('Error fetching projects:', err);
      setErrorMsg(err.message);
    }
  };

  const fetchSpecs = async (projectId) => {
    if (!projectId) return;
    try {
      const res = await fetch(`http://localhost:5001/api/projects/${projectId}/swagger`);
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to fetch specs');
      }
      const data = await res.json();
      setSpecs(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error fetching specs:', err);
      setErrorMsg(err.message);
      setSpecs([]);
    }
  };

  const handleCreateProject = async () => {
    if (!newProjectName.trim()) return;
    try {
      const res = await fetch('http://localhost:5001/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newProjectName, description: '' })
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to create project');
      }
      const data = await res.json();
      setProjects(prev => [data, ...prev]);
      setActiveProject(data);
      setNewProjectName('');
    } catch (err) {
      console.error(err);
      alert(err.message);
    }
  };

  const handleUploadSpec = async () => {
    if (!uploadSpecContent || !uploadSpecName || !activeProject) return;
    try {
      let parsed = null;
      try {
        parsed = JSON.parse(uploadSpecContent);
      } catch (e) {
        alert("Invalid JSON format");
        return;
      }
      const res = await fetch(`http://localhost:5001/api/projects/${activeProject.id}/swagger`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: uploadSpecName, spec_content: parsed })
      });
      if (res.ok) {
        setUploadSpecName('');
        setUploadSpecContent('');
        fetchSpecs(activeProject.id);
      } else {
        const err = await res.json();
        alert(err.error);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const saveApiKey = (key) => {
    setApiKey(key);
    localStorage.setItem('gemini_api_key', key);
  };

  const handleSend = async (textToSend) => {
    const promptText = textToSend || input;
    if (!promptText.trim()) return;
    if (!textToSend) setInput('');
    setErrorMsg('');

    const userMsg = { id: Date.now().toString(), sender: 'user', text: promptText, timestamp: new Date().toLocaleTimeString() };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    try {
      const response = await fetch('http://localhost:5001/api/chat', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json', 
          'x-gemini-key': apiKey,
          'x-llm-provider': provider
        },
        body: JSON.stringify({ 
          prompt: promptText, 
          projectId: activeProject?.id,
          provider: provider
        })
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || 'Failed to process request');
      }

      const result = await response.json();

      if (result.toolCalls && result.toolCalls.length > 0) {
        result.toolCalls.forEach((call, index) => {
          const toolMsg = {
            id: `tool-${Date.now()}-${index}`,
            sender: 'tool',
            toolCall: {
              name: call.name, method: call.method, url: call.url, status: call.status,
              durationMs: call.durationMs, args: call.args, success: call.success, data: call.data || call.error
            },
            timestamp: new Date().toLocaleTimeString()
          };
          setMessages(prev => [...prev, toolMsg]);
        });
      }

      const aiMsg = {
        id: `ai-${Date.now()}`, sender: 'ai', text: result.message,
        ui_type: result.ui_type || 'text', ui_data: result.ui_data || null,
        timestamp: new Date().toLocaleTimeString()
      };
      setMessages(prev => [...prev, aiMsg]);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to contact the agent.');
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') handleSend();
  };

  return (
    <div className="app-container">
      {/* Project Sidebar */}
      <aside className="sidebar" style={{ width: '250px' }}>
        <div className="sidebar-header">
          <div className="sidebar-title">Workspaces</div>
        </div>
        <div className="sidebar-content" style={{ padding: '10px' }}>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
            <input 
              style={{ flex: 1, padding: '6px', fontSize: '12px', background: 'var(--surface-container-high)', border: '1px solid var(--outline-variant)', color: '#fff' }} 
              placeholder="New Project..." 
              value={newProjectName} 
              onChange={e => setNewProjectName(e.target.value)} 
            />
            <button onClick={handleCreateProject} style={{ padding: '6px 12px', background: 'var(--primary)', color: '#000', border: 'none', cursor: 'pointer', fontWeight: 'bold' }}>+</button>
          </div>
          {projects.length === 0 ? (
            <div style={{ color: 'var(--outline)', fontSize: '12px' }}>No projects found.</div>
          ) : (
            projects.map(p => (
              <div 
                key={p.id} 
                onClick={() => setActiveProject(p)}
                style={{
                  padding: '10px', marginBottom: '8px', cursor: 'pointer', borderRadius: '4px',
                  background: activeProject?.id === p.id ? 'var(--primary-container)' : 'var(--surface-container)',
                  color: activeProject?.id === p.id ? 'var(--on-primary-container)' : 'var(--on-surface)'
                }}
              >
                {p.name}
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main workspace */}
      <main className="main-workspace">
        <header className="workspace-header">
          <div className="workspace-title">
            {activeProject ? `Project: ${activeProject.name}` : 'CRM AI Gateway'}
          </div>
          <div className="settings-panel">
            {activeProject && (
              <button 
                onClick={() => setShowSettings(!showSettings)} 
                style={{ marginRight: '16px', background: 'transparent', border: '1px solid var(--outline)', color: 'var(--primary)', cursor: 'pointer', padding: '6px 12px' }}
              >
                {showSettings ? 'Chat' : 'Settings / API Specs'}
              </button>
            )}
            <select
              value={provider}
              onChange={(e) => {
                const val = e.target.value;
                setProvider(val);
                localStorage.setItem('llm_provider', val);
              }}
              style={{
                marginRight: '12px',
                padding: '6px 12px',
                background: 'var(--surface-container-high)',
                border: '1px solid var(--outline-variant)',
                color: '#fff',
                cursor: 'pointer',
                borderRadius: '4px'
              }}
            >
              <option value="ollama">Ollama (Local)</option>
              <option value="gemini">Gemini (Cloud)</option>
            </select>
            {provider === 'gemini' && (
              <input
                type="password"
                placeholder="Paste Gemini API Key..."
                className="key-input"
                value={apiKey}
                onChange={(e) => saveApiKey(e.target.value)}
              />
            )}
          </div>
        </header>

        {showSettings && activeProject ? (
          <div style={{ padding: '20px', color: '#fff', overflowY: 'auto' }}>
            <h2>API Specifications for {activeProject.name}</h2>
            
            <div style={{ background: 'var(--surface-container)', padding: '20px', borderRadius: '8px', marginTop: '20px' }}>
              <h3>Upload Swagger (JSON)</h3>
              <input 
                type="text" 
                placeholder="Spec Name (e.g. Orders API)" 
                value={uploadSpecName} 
                onChange={e => setUploadSpecName(e.target.value)} 
                style={{ width: '100%', padding: '10px', marginBottom: '10px', background: 'var(--surface)', color: '#fff', border: '1px solid var(--outline)' }}
              />
              <textarea 
                placeholder="Paste Swagger JSON here..." 
                value={uploadSpecContent} 
                onChange={e => setUploadSpecContent(e.target.value)} 
                style={{ width: '100%', height: '200px', padding: '10px', marginBottom: '10px', background: 'var(--surface)', color: '#fff', border: '1px solid var(--outline)', fontFamily: 'monospace' }}
              />
              <button onClick={handleUploadSpec} style={{ padding: '10px 20px', background: 'var(--primary)', color: '#000', border: 'none', cursor: 'pointer', fontWeight: 'bold' }}>
                Save Spec
              </button>
            </div>

            <div style={{ marginTop: '30px' }}>
              <h3>Uploaded Specs</h3>
              {specs.length === 0 ? <p>No specs uploaded yet.</p> : (
                <div style={{ display: 'grid', gap: '10px' }}>
                  {specs.map(s => (
                    <div key={s.id} style={{ background: 'var(--surface-container)', padding: '15px', borderRadius: '4px' }}>
                      <strong>{s.name}</strong>
                      <div style={{ fontSize: '12px', color: 'var(--outline)', marginTop: '4px' }}>Loaded {Object.keys(s.spec_content.paths || {}).length} endpoints</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="chat-area" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <div style={{ flex: 1, overflowY: 'auto', paddingBottom: '20px' }}>
              {errorMsg && (
                <div style={{ backgroundColor: 'rgba(255, 180, 171, 0.1)', border: '1px solid var(--error)', color: 'var(--error)', borderRadius: '4px', padding: '12px', fontSize: '13px', marginBottom: '16px' }}>
                  ERROR: {errorMsg}
                </div>
              )}
              {messages.length === 0 ? (
                <div className="empty-state" style={{ marginTop: '50px' }}>
                  <div className="empty-state-title">Agent Ready</div>
                  <p className="empty-state-subtitle">
                    {specs.length > 0 ? `I'm ready! I have access to ${specs.length} API specifications.` : "Please upload an API specification in the Settings tab first."}
                  </p>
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
                        <div className="terminal">
                          <div className="terminal-header">
                            <span className={`terminal-indicator ${call.method.toLowerCase()}`} />
                            <span>HTTP {call.method} REQUEST</span>
                          </div>
                          <div className="terminal-line"><strong style={{ color: 'var(--primary)' }}>URI:</strong> {call.url}</div>
                          <div className="terminal-line"><strong style={{ color: 'var(--primary)' }}>ARGS:</strong> {JSON.stringify(call.args)}</div>
                          <div className="terminal-line">
                            <strong style={{ color: 'var(--primary)' }}>STATUS:</strong>{' '}
                            <span className={call.success ? 'terminal-success' : 'terminal-error'}>{call.status} ({call.durationMs}ms)</span>
                          </div>
                        </div>
                        <pre className="code-pre">{JSON.stringify(call.data, null, 2)}</pre>
                      </div>
                    );
                  }
                  const isUser = msg.sender === 'user';
                  return (
                    <div key={msg.id} className={`log-card ${isUser ? 'user' : 'ai'}`}>
                      <div className="card-header">
                        <span className={`sender-tag ${isUser ? 'user' : 'ai'}`}>{isUser ? 'USER PROMPT' : 'AI RESPONSE'}</span>
                        <span className="timestamp">{msg.timestamp}</span>
                      </div>
                      <div className="card-content">
                        {msg.text}
                        {!isUser && msg.ui_type === 'table' && msg.ui_data && <DataTable data={msg.ui_data} />}
                        {!isUser && msg.ui_type === 'card' && msg.ui_data && <DataCard data={msg.ui_data} />}
                      </div>
                    </div>
                  );
                })
              )}
              {loading && <div className="thinking-container"><span>Agent is thinking...</span></div>}
              <div ref={chatEndRef} />
            </div>
            <div className="input-panel" style={{ position: 'sticky', bottom: 0, padding: '16px 0', background: 'var(--surface)' }}>
              <div className="input-container">
                <input
                  type="text"
                  className="chat-input"
                  placeholder="Ask a question..."
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyPress}
                  disabled={loading || (!activeProject && projects.length > 0)}
                />
                <button className="send-button" onClick={() => handleSend()} disabled={loading || !input.trim()}>
                  Execute
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
