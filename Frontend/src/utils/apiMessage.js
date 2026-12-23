// True when the link itself is wrong, not the internet or a busy server.
export const wrongLink = (err) => {
  const status = err.response?.status;
  return status >= 400 && status < 500 && status !== 429;
};

// The server's own reason when it gave one, else our words.
export const apiMessage = (err, fallback) => err.response?.data?.message || fallback;
