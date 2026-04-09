import React, { useState, useRef, useCallback } from 'react';
import axios from 'axios';

// ── CONFIG ── Change this to your backend URL when deployed ──────────────
// For local testing: 'http://localhost:4000'
// For production:    'https://your-app.railway.app'
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000';

// ── Hook: Toast ────────────────────────────────────────────────────────────
function useToast() {
  const [toast, setToast] = useState(null);
  const show = useCallback((msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  }, []);
  return { toast, show };
}

// ── Component: Toast ───────────────────────────────────────────────────────
function Toast({ toast }) {
  if (!toast) return null;
  return <div className={`toast ${toast.type === 'error' ? 'error' : ''}`}>{toast.msg}</div>;
}

// ── Tab: Upload ────────────────────────────────────────────────────────────
function UploadTab({ onRenderStart, onRenderDone, onLog }) {
  const [zipFile, setZipFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState('idle'); // idle | rendering | done | error
  const [progress, setProgress] = useState(0);
  const [progressMsg, setProgressMsg] = useState('Ready');
  const [videoUrl, setVideoUrl] = useState(null);
  const fileRef = useRef();
  const { toast, show } = useToast();

  const handleFile = (file) => {
    if (!file?.name.toLowerCase().endsWith('.zip')) {
      show('ZIP file hi select karo!', 'error');
      return;
    }
    setZipFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    handleFile(e.dataTransfer.files[0]);
  };

  const handleRender = async () => {
    if (!zipFile) { show('Pehle ZIP file select karo!', 'error'); return; }
    setStatus('rendering');
    setProgress(0);
    setVideoUrl(null);
    onRenderStart();

    try {
      const formData = new FormData();
      formData.append('zip', zipFile);

      // Upload ZIP to backend with progress
      onLog('ZIP upload ho raha hai...', 'info');
      const uploadRes = await axios.post(`${API_BASE}/render`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (e) => {
          const pct = Math.round((e.loaded / e.total) * 30);
          setProgress(pct);
          setProgressMsg('Uploading ZIP...');
        }
      });

      onLog('Server par render ho raha hai...', 'info');
      
      // Poll for render status
      const jobId = uploadRes.data.jobId;
      await pollStatus(jobId, onLog, (p, msg) => {
        setProgress(p);
        setProgressMsg(msg);
      });

      // Get video
      const videoSrc = `${API_BASE}/result/${jobId}`;
      setVideoUrl(videoSrc);
      setStatus('done');
      setProgress(100);
      setProgressMsg('Video ready! 🎬');
      onRenderDone({ videoUrl: videoSrc, jobId });
      onLog('Render complete!', 'success');
      show('Video ready hai! 🎉');
    } catch (err) {
      setStatus('error');
      setProgressMsg('Error aaya');
      const errorMsg = err.response?.data?.error || err.message;
      onLog(`Render failed: ${errorMsg}`, 'error');
      show('Render fail ho gaya', 'error');
    }
  };

  return (
    <div>
      <Toast toast={toast} />
      
      {/* Drop Zone */}
      <div className="card">
        <div className={`drop-zone ${dragging ? 'active' : ''} ${zipFile ? 'has-file' : ''}`}
          onClick={() => fileRef.current.click()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          <div className="drop-icon">{zipFile ? '📦' : '☁️'}</div>
          <div className="drop-text">{zipFile ? 'File Selected!' : 'ZIP Bundle Upload Karo'}</div>
          {zipFile
            ? <div className="drop-filename">✅ {zipFile.name}</div>
            : <div className="drop-sub">Tap karo ya file drag karo</div>
          }
          <input ref={fileRef} type="file" accept=".zip" style={{ display: 'none' }}
            onChange={(e) => handleFile(e.target.files[0])} />
        </div>
      </div>

      {/* Progress */}
      <div className="card">
        <div className="card-title">📊 Status</div>
        <div style={{ marginBottom: 12 }}>
          <span className={`status-pill ${status} ${status === 'rendering' ? 'pulse' : ''}`}>
            {status === 'idle' && '⚪ Ready'}
            {status === 'rendering' && '🔵 Rendering...'}
            {status === 'done' && '🟢 Done!'}
            {status === 'error' && '🔴 Error'}
          </span>
        </div>
        <div className="progress-wrap">
          <div className="progress-labels">
            <span>{progressMsg}</span>
            <span>{progress}%</span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
        </div>
      </div>

      {/* Video Preview */}
      {videoUrl && (
        <div className="card">
          <div className="card-title">🎬 Preview</div>
          <div className="video-wrap">
            <video src={videoUrl} controls playsInline />
          </div>
        </div>
      )}

      {/* Render Button */}
      <div style={{ margin: '12px 16px' }}>
        <button className="btn btn-primary" onClick={handleRender}
          disabled={status === 'rendering' || !zipFile}>
          {status === 'rendering'
            ? <><span className="pulse">⏳</span> Rendering...</>
            : '🚀 Render karo'}
        </button>
      </div>
    </div>
  );
}

// ── Tab: Publish ───────────────────────────────────────────────────────────
function PublishTab({ renderResult }) {
  const [clientId, setClientId] = useState(() => localStorage.getItem('yt_client_id') || '');
  const [clientSecret, setClientSecret] = useState(() => localStorage.getItem('yt_client_secret') || '');
  const [scheduleTime, setScheduleTime] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadDone, setUploadDone] = useState(false);
  const [uploadUrl, setUploadUrl] = useState('');
  const { toast, show } = useToast();

  const saveCredentials = () => {
    localStorage.setItem('yt_client_id', clientId);
    localStorage.setItem('yt_client_secret', clientSecret);
    show('Credentials save ho gaye! ✅');
  };

  const handleUpload = async () => {
    if (!renderResult?.jobId) { show('Pehle render karo!', 'error'); return; }
    if (!clientId || !clientSecret) { show('YouTube credentials missing!', 'error'); return; }

    setUploading(true);
    try {
      const payload = {
        jobId: renderResult.jobId,
        clientId,
        clientSecret,
        publishAt: scheduleTime ? new Date(scheduleTime).toISOString() : null
      };

      const res = await axios.post(`${API_BASE}/upload`, payload);
      setUploadUrl(res.data.url);
      setUploadDone(true);
      show(scheduleTime ? 'Video schedule ho gaya! 📅' : 'YouTube par live! 🚀');
    } catch (err) {
      show(err.response?.data?.error || 'Upload fail ho gaya', 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <Toast toast={toast} />

      {/* Credentials */}
      <div className="card">
        <div className="card-title">🔑 YouTube API Setup</div>
        <div className="input-group">
          <label className="input-label">Client ID</label>
          <input className="input" value={clientId} onChange={e => setClientId(e.target.value)}
            placeholder="Google Cloud Client ID..." />
        </div>
        <div className="input-group">
          <label className="input-label">Client Secret</label>
          <input className="input" type="password" value={clientSecret}
            onChange={e => setClientSecret(e.target.value)}
            placeholder="Client Secret..." />
        </div>
        <button className="btn btn-outline btn-small" onClick={saveCredentials}>
          💾 Save Credentials
        </button>
      </div>

      {/* Schedule */}
      <div className="card">
        <div className="card-title">📅 Publish Options</div>
        <div className="input-group">
          <label className="input-label">Schedule Time (Optional)</label>
          <input className="input" type="datetime-local"
            value={scheduleTime} onChange={e => setScheduleTime(e.target.value)} />
        </div>
        <p style={{ fontSize: 11, color: 'var(--muted)', marginTop: -4, marginBottom: 12 }}>
          Khali chhodo = turant publish. Time select karo = scheduled upload.
        </p>

        {!renderResult && (
          <div style={{ textAlign: 'center', padding: '20px 0', color: 'var(--muted)', fontSize: 13 }}>
            ⚠️ Pehle Upload tab se video render karo
          </div>
        )}

        {renderResult && !uploadDone && (
          <button className="btn btn-youtube" onClick={handleUpload} disabled={uploading}>
            {uploading
              ? <><span className="pulse">⏳</span> {scheduleTime ? 'Scheduling...' : 'Uploading...'}</>
              : scheduleTime ? '📅 Schedule karo' : '▶️ YouTube par Publish karo'}
          </button>
        )}

        {uploadDone && (
          <div>
            <button className="btn btn-success" disabled>✅ Published!</button>
            {uploadUrl && (
              <a href={uploadUrl} target="_blank" rel="noreferrer"
                style={{ display: 'block', textAlign: 'center', marginTop: 12,
                  color: 'var(--cyan)', fontSize: 13, textDecoration: 'none' }}>
                🎬 YouTube par dekhein →
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Tab: Logs ──────────────────────────────────────────────────────────────
function LogsTab({ logs }) {
  const ref = useRef();
  React.useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [logs]);

  return (
    <div className="card">
      <div className="card-title">📜 System Logs</div>
      <div className="log-box" ref={ref}>
        {logs.length === 0
          ? <div className="log-line">$ System ready...</div>
          : logs.map((l, i) => (
              <div key={i} className={`log-line ${l.type}`}>{'> '}{l.msg}</div>
            ))
        }
      </div>
    </div>
  );
}

// ── Poll Status Helper ─────────────────────────────────────────────────────
async function pollStatus(jobId, onLog, onProgress) {
  return new Promise((resolve, reject) => {
    let checks = 0;
    const interval = setInterval(async () => {
      try {
        const res = await axios.get(`${API_BASE}/status/${jobId}`);
        const { status, progress, message } = res.data;

        onProgress(30 + Math.round(progress * 0.6), message || 'Rendering...');
        if (message) onLog(message);

        if (status === 'done') {
          clearInterval(interval);
          resolve();
        } else if (status === 'error') {
          clearInterval(interval);
          reject(new Error(res.data.error || 'Render failed'));
        }

        checks++;
        if (checks > 300) { // 5 minute timeout
          clearInterval(interval);
          reject(new Error('Timeout: Render bahut zyada time le raha hai'));
        }
      } catch (e) {
        clearInterval(interval);
        reject(e);
      }
    }, 1000);
  });
}

// ── Main App ───────────────────────────────────────────────────────────────
export default function App() {
  const [tab, setTab] = useState('upload');
  const [logs, setLogs] = useState([]);
  const [renderResult, setRenderResult] = useState(null);

  const addLog = (msg, type = 'log') => {
    setLogs(prev => [...prev.slice(-100), { msg, type }]);
  };

  const tabs = [
    { id: 'upload', icon: '📤', label: 'Upload' },
    { id: 'publish', icon: '▶️', label: 'Publish' },
    { id: 'logs', icon: '📜', label: 'Logs' },
  ];

  return (
    <>
      {/* Header */}
      <div className="header">
        <h1>ZIP to Video Pro</h1>
        <p>AI-powered YouTube Shorts creator</p>
      </div>

      {/* Tab Content */}
      {tab === 'upload' && (
        <UploadTab
          onRenderStart={() => addLog('Render start hua...', 'info')}
          onRenderDone={(result) => {
            setRenderResult(result);
            addLog('Video ready hai!', 'success');
          }}
          onLog={addLog}
        />
      )}

      {tab === 'publish' && <PublishTab renderResult={renderResult} />}
      {tab === 'logs' && <LogsTab logs={logs} />}

      {/* Bottom Navigation */}
      <nav className="bottom-nav">
        {tabs.map(t => (
          <button key={t.id} className={`nav-item ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}>
            <span className="nav-icon">{t.icon}</span>
            <span className="nav-label">{t.label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}
