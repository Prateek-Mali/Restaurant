// A dish photo only as big as it is shown: photos are two thirds of what a guest's phone downloads.
// 330 for a card, 250 for a small square, 500 for the open dish (sizes Wikimedia keeps ready). Other hosts stay as they are.
export function thumb(url, width = 330) {
  if (url?.includes('Special:FilePath') && !url.includes('?')) return `${url}?width=${width}`;
  if (!url?.startsWith('https://images.unsplash.com/') || !/[?&]w=\d/.test(url)) return url;
  const u = new URL(url);
  u.searchParams.set('w', width);
  if (u.searchParams.has('h')) u.searchParams.set('h', width);
  u.searchParams.delete('fm');
  u.searchParams.set('auto', 'format'); // the newest format this browser knows, about a third of a JPG
  return u.href;
}
