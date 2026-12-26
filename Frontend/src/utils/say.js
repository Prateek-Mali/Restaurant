// "It worked" for a few seconds at the bottom of any screen, also after the page changes. Errors stay on the page itself (Problem).
let box;
let timer;
export function say(text) {
  if (!box?.isConnected) {
    box = document.createElement('div');
    box.setAttribute('role', 'status');
    box.className = 'no-print';
    Object.assign(box.style, { position: 'fixed', left: '50%', transform: 'translateX(-50%)', zIndex: 90, boxSizing: 'border-box', width: 'max-content', maxWidth: 'calc(100vw - 32px)', padding: '14px 20px', borderRadius: '14px', background: '#1E6B41', color: '#FFFFFF', font: "600 17px/1.35 var(--font, Inter), system-ui, sans-serif", boxShadow: '0 8px 24px rgba(0,0,0,0.25)', pointerEvents: 'none' });
    document.body.append(box);
  }
  box.style.bottom = window.innerWidth < 700 ? '84px' : '24px'; // above the menu at the bottom of a phone
  box.textContent = `✓ ${text}`;
  box.style.display = 'block';
  clearTimeout(timer);
  timer = setTimeout(() => { box.style.display = 'none'; }, 4000);
}
