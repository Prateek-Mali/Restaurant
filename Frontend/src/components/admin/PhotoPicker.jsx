import { useEffect, useRef, useState } from 'react';
import restaurantService from '../../services/restaurantService';
import { apiMessage } from '../../utils/apiMessage';
import { Btn, ErrorText } from '../../pages/super/ui';

export const isUploaded = (url) => Boolean(url?.startsWith('/api/photos/'));

// Makes the picture small enough for a phone menu (longest side 1000 px, about 100 KB).
async function shrink(file) {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 1000 / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#FFFFFF'; // see-through logos get a white background, not black
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise((done) => { canvas.toBlob(done, 'image/jpeg', 0.82); });
}

// "Choose photo" button: from the phone's camera or gallery, or a file on the computer.
// onPick gets the link to save. onBusy(true/false) lets the form hold its Save button meanwhile.
export function PhotoPicker({ value, onPick, onBusy, word = 'photo' }) {
  const input = useRef(null);
  const open = useRef(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);

  async function pick(e) {
    const file = e.target.files[0];
    e.target.value = ''; // the same file can be picked again
    if (!file) return;
    setError('');
    setBusy(true);
    onBusy?.(true);
    try {
      const small = await shrink(file).catch(() => null);
      if (!small) setError('Could not open this picture. Please pick a JPG or PNG photo.');
      else {
        const url = await restaurantService.addPhoto(small);
        if (open.current) onPick(url); // the form may be closed by now
      }
    } catch (err) {
      setError(apiMessage(err, `Could not upload the ${word}. Check the internet and try again.`));
    }
    setBusy(false);
    onBusy?.(false);
  }

  return (
    <div>
      <input ref={input} type="file" accept="image/*" onChange={pick} aria-label={`Choose ${word}`} style={{ display: 'none' }} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Btn kind="dark" disabled={busy} onClick={() => input.current.click()} style={{ minHeight: 44 }}>{busy ? 'Uploading…' : value ? `Change ${word}` : `Choose ${word}`}</Btn>
        {value && !busy && <Btn onClick={() => onPick('')} style={{ minHeight: 44 }}>Remove</Btn>}
      </div>
      {error && <div role="alert" style={{ marginTop: 8 }}><ErrorText>{error}</ErrorText></div>}
    </div>
  );
}
