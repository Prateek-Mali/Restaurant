// The server's own reason when it gave one, else our words.
export const apiMessage = (err, fallback) => err.response?.data?.message || fallback;
