import { Component } from 'react';

// If a page crashes, show this instead of a white screen. Only a class can catch a crash in React.
export class ErrorBoundary extends Component {
  state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <div role="alert" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, boxSizing: 'border-box', textAlign: 'center', background: 'var(--bg, #F7F7F7)', color: 'var(--text, #1F2937)', fontFamily: 'var(--font, Inter), system-ui, sans-serif' }}>
        <h1 style={{ margin: 0, fontSize: 24 }}>Something went wrong</h1>
        <p style={{ margin: 0, fontSize: 16, color: 'var(--muted, #6B7280)' }}>Reload the page. If it happens again, tell the restaurant or your admin.</p>
        <button type="button" onClick={() => window.location.reload()} style={{ font: 'inherit', fontWeight: 700, minHeight: 48, padding: '0 24px', border: 0, borderRadius: 12, background: 'var(--accent, #DC2626)', color: '#FFFFFF', cursor: 'pointer' }}>Reload</button>
      </div>
    );
  }
}
