// Get the phone's location, waiting for a GOOD reading. The first reading is often
// a rough one from mobile towers (±1–2 km); real GPS needs a few seconds to lock on.
// Resolves { lat, lng, accuracy } with the best reading seen; rejects with the
// browser's error only if no reading came at all.
export function getBestLocation({ goodEnough = 50, maxWait = 10000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject({ code: 0 });
    let best = null;
    let id = null;
    const done = () => {
      if (id !== null) navigator.geolocation.clearWatch(id);
      clearTimeout(timer);
      if (best) resolve(best);
    };
    const timer = setTimeout(() => (best ? done() : (navigator.geolocation.clearWatch(id), reject({ code: 3 }))), maxWait);
    id = navigator.geolocation.watchPosition(
      (p) => {
        const r = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
        if (!best || r.accuracy < best.accuracy) best = r;
        if (best.accuracy <= goodEnough) done();
      },
      (err) => {
        if (err.code === 1 || !best) {
          navigator.geolocation.clearWatch(id);
          clearTimeout(timer);
          if (best) resolve(best);
          else reject(err);
        }
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: maxWait }
    );
  });
}
