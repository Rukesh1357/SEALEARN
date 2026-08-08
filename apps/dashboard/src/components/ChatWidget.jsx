import React, { useEffect, useRef, useState } from 'react';
import { API_BASE, api } from '../api.js';

const SESSION_ID = `demo-${Math.random().toString(36).slice(2, 8)}`;

export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    { role: 'assistant', content: "Hi! Ask me about a known failure pattern, its SOP, or how incidents relate to each other. I only answer from the GraphRAG learning ledger." },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const bodyRef = useRef(null);
  const fileInputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
  }, [messages, open]);

  async function sendMessage(text) {
    if (!text || sending) return;
    setMessages((m) => [...m, { role: 'user', content: text }]);
    setSending(true);
    try {
      const res = await api.chatSend({ sessionId: SESSION_ID, message: text });
      setMessages((m) => [...m, { role: 'assistant', content: res.reply, sources: res.sources, sopDownload: res.sopDownload, intent: res.intent }]);
    } catch (err) {
      setMessages((m) => [...m, { role: 'assistant', content: `Sorry, I hit an error reaching the assistant model: ${err.message}` }]);
    } finally {
      setSending(false);
    }
  }

  async function send(e) {
    e?.preventDefault();
    const text = input.trim();
    if (!text) return;
    setInput('');
    await sendMessage(text);
  }

  async function handleUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      await api.chatUpload(fd);
      setMessages((m) => [...m, { role: 'user', content: `📎 Uploaded file: ${file.name}` }, { role: 'assistant', content: `Got it — "${file.name}" is indexed. Ask me anything about it, or tell me which incident it relates to.` }]);
    } catch (err) {
      setMessages((m) => [...m, { role: 'assistant', content: `Upload failed: ${err.message}` }]);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType || 'audio/webm' });
        setTranscribing(true);
        try {
          const fd = new FormData();
          fd.append('audio', blob, 'voice.webm');
          const res = await api.chatVoice(fd);
          if (res.text?.trim()) await sendMessage(res.text.trim());
        } catch (err) {
          setMessages((m) => [...m, { role: 'assistant', content: `Voice transcription failed: ${err.message}` }]);
        } finally {
          setTranscribing(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch (err) {
      setMessages((m) => [...m, { role: 'assistant', content: `Couldn't access the microphone: ${err.message}` }]);
    }
  }

  function stopRecording() {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  }

  if (!open) {
    return <button className="chat-fab" onClick={() => setOpen(true)} title="Open AI Assistant">💬</button>;
  }

  return (
    <div className="chat-panel">
      <div className="chat-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div className="brand-mark" style={{ width: 26, height: 26, fontSize: 12 }}>AI</div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700 }}>Platform Assistant</div>
            <div className="text-muted" style={{ fontSize: 10.5 }}>GraphRAG-grounded · voice enabled</div>
          </div>
        </div>
        <button className="drawer-close" onClick={() => setOpen(false)}>✕</button>
      </div>
      <div className="chat-body" ref={bodyRef}>
        {messages.map((m, i) => (
          <div key={i}>
            <div className={`chat-msg ${m.role}`}>{m.content}</div>
            {m.sopDownload && (
              <a className="btn btn-sm" style={{ marginTop: 6 }} href={`${API_BASE}/api/graphrag/nodes/${m.sopDownload.nodeId}/sop.pdf`} download>
                ⬇ Download SOP PDF — {m.sopDownload.title}
              </a>
            )}
            {m.sources?.graphragNodes?.length > 0 && (
              <div className="chat-sources">Sources: {m.sources.graphragNodes.map((s) => s.title).join(' · ')}</div>
            )}
            {m.sources?.documents?.length > 0 && (
              <div className="chat-sources">From document: {m.sources.documents.map((d) => d.filename).join(' · ')}</div>
            )}
          </div>
        ))}
        {sending && <div className="chat-msg assistant"><span className="spinner" /></div>}
        {transcribing && <div className="chat-msg user text-muted">🎙 Transcribing…</div>}
      </div>
      <form className="chat-input-row" onSubmit={send}>
        <label className="btn btn-sm" style={{ cursor: 'pointer' }} title="Attach a file">
          {uploading ? <span className="spinner" /> : '📎'}
          <input ref={fileInputRef} type="file" style={{ display: 'none' }} onChange={handleUpload} />
        </label>
        <button
          type="button"
          className="btn btn-sm"
          title={recording ? 'Stop recording' : 'Ask by voice'}
          onClick={recording ? stopRecording : startRecording}
          style={recording ? { background: 'var(--status-critical)', color: 'white' } : undefined}
          disabled={transcribing}
        >
          {recording ? '⏹' : '🎙'}
        </button>
        <input className="input" placeholder="Ask about a pattern, SOP, or incident…" value={input} onChange={(e) => setInput(e.target.value)} />
        <button className="btn btn-primary" type="submit" disabled={sending}>Send</button>
      </form>
    </div>
  );
}
