// Boat-local +Z is always the bow. Dimensions and livery are independent of the camera.
const VESSELS = {
  cargo: { name: '沿海集装箱货船', length: 24, beam: 6.8, lane: 34, freeboard: 1.15, draft: 0.85, paint: '#244C65', stripe: '#A14E37', hull: 'cargo' },
  tug: { name: '港口作业拖轮', length: 10, beam: 4.1, lane: 25, freeboard: 0.9, draft: 0.65, paint: '#8D3D34', stripe: '#242D31', hull: 'round' },
  ferry: { name: '双层客运渡轮', length: 18, beam: 5, lane: 29, freeboard: 0.85, draft: 0.65, paint: '#244C66', stripe: '#CFDDD9', hull: 'fast' },
  fishing: { name: '远海拖网渔船', length: 14, beam: 4.8, lane: 31, freeboard: 0.95, draft: 0.7, paint: '#356F79', stripe: '#D09549', hull: 'round' },
  rescue: { name: '海事救援艇', length: 12, beam: 3.8, lane: 25, freeboard: 0.65, draft: 0.5, paint: '#E27731', stripe: '#E6E6D6', hull: 'fast' },
  sail: { name: '远航帆船', length: 15, beam: 4.2, lane: 33, freeboard: 0.65, draft: 1.1, paint: '#D4D9CD', stripe: '#294F67', hull: 'fast' },
  tanker: { name: '沿岸液货油轮', length: 25, beam: 6.6, lane: 41, freeboard: 1.1, draft: 0.95, paint: '#406C5C', stripe: '#964F3F', hull: 'cargo' },
  yacht: { name: '滨海休闲游艇', length: 16, beam: 4.7, lane: 30, freeboard: 0.75, draft: 0.6, paint: '#E0DED0', stripe: '#345469', hull: 'fast' }
};

export { VESSELS };
