import api from './api';

// The admin's own restaurant: details, plan, photos.
const getMine = () => api.get('/restaurant').then((r) => r.data.restaurant);
const updateMine = (payload) => api.patch('/restaurant', payload).then((r) => r.data.restaurant);
const addPhoto = (blob) => api.post('/photos', blob, { headers: { 'Content-Type': blob.type } }).then((r) => r.data.url);

export default { getMine, updateMine, addPhoto };
