// True when the link itself is wrong, not the internet or a busy server.
export const wrongLink = (err) => {
  const status = err.response?.status;
  return status >= 400 && status < 500 && status !== 429;
};

// The server's own reason when it gave one, else our words.
// "Table not found" alone helps nobody: say what to do. Words meant for a programmer are never shown.
export const apiMessage = (err, fallback) => {
  const said = err.response?.data?.message;
  if (!said || /^Bad |^Invalid status|must be one of|must be a list/.test(said)) return fallback;
  return /^[A-Z][a-z ]+ not found$/.test(said) ? `${said}. Someone may have removed it. Refresh the page and try again.` : said;
};
