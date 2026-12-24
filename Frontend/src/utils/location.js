// Get the phone's location, waiting for a GOOD reading. The first reading is often
// a rough one from mobile towers (±1–2 km); real GPS needs a few seconds to lock on.
// Indoors GPS may never answer, so the phone's quick Wi-Fi/tower location is asked for at the same time.
// Resolves { lat, lng, accuracy } with the best reading seen; rejects with the
// browser's error only if no reading came at all.
export function getBestLocation({ goodEnough = 50, maxWait = 10000 } = {}) {
  return new Promise((resolve, reject) => {
    const geo = navigator.geolocation;
    if (!geo) return reject({ code: 0 });
    let best = null;
    let ended = false;
    let timer;
    const ids = [];
    const end = (err = { code: 3 }) => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      ids.forEach((id) => geo.clearWatch(id));
      if (best) resolve(best);
      else reject(err);
    };
    const startTimer = (ms) => {
      clearTimeout(timer);
      if (!ended) timer = setTimeout(end, ms);
    };
    startTimer(maxWait);
    // While the phone is still asking "Allow location?", give the person a minute to answer.
    navigator.permissions?.query({ name: 'geolocation' }).then((p) => {
      if (p.state !== 'prompt' || best) return;
      startTimer(60000);
      p.onchange = () => startTimer(maxWait);
    }).catch(() => {});

    const seen = (p) => {
      const r = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
      if (!best) startTimer(maxWait);
      if (!best || r.accuracy < best.accuracy) best = r;
      if (best.accuracy <= goodEnough) end();
    };
    // Only "refused" is final. Other errors are often gone a second later, so keep waiting.
    const failed = (err) => err.code === 1 && end(err);
    for (const options of [{ enableHighAccuracy: true, maximumAge: 0 }, { enableHighAccuracy: false, maximumAge: 60000 }]) {
      const id = geo.watchPosition(seen, failed, options);
      if (ended) geo.clearWatch(id);
      else ids.push(id);
    }
  });
}

// What to tell a customer whose location did not come.
export const locationHelp = (err) =>
  ({
    0: 'This browser cannot share location. Open this page in Chrome or Safari, or ask a waiter to take your order.',
    1: "Location is blocked for this page. Tap the icon next to the web address, allow Location, then try again. Or ask a waiter to take your order.",
  })[err?.code] || "Your phone did not give its location. Turn on Location in your phone's settings and try again, or ask a waiter to take your order.";
