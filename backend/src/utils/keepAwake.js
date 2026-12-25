// Render's free server sleeps after 15 minutes without a visitor, and the next one waits about 50 seconds.
// So the server visits its own public address every 10 minutes. From 2 to 6 at night (India) it may sleep,
// to stay well inside the 750 free hours a month. After a night, the first visitor wakes it.
// RENDER_EXTERNAL_URL is set by Render itself, so nothing happens on other computers.
const restTime = (at) => { const hour = (at.getTime() / 3600000 + 5.5) % 24; return hour >= 2 && hour < 6; };

function keepAwake(url = process.env.RENDER_EXTERNAL_URL, every = 10 * 60 * 1000) {
  if (!url) return undefined;
  return setInterval(() => { if (!restTime(new Date())) fetch(`${url}/api/health`).catch(() => {}); }, every).unref();
}

module.exports = { keepAwake, restTime };
