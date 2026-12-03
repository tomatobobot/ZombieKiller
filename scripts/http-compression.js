import { realpath, stat } from 'node:fs/promises';

function preferredEncodings(header = '') {
  const preferences = new Map();
  for (const entry of header.toLowerCase().split(',')) {
    const [coding, ...parameters] = entry.trim().split(';');
    const value = parameters.find(parameter => parameter.trim().startsWith('q='));
    const quality = value ? Number(value.trim().slice(2)) : 1;
    preferences.set(coding, Number.isFinite(quality) && quality >= 0 && quality <= 1 ? quality : 0);
  }
  return ['br', 'gzip']
    .map(coding => ({ coding, quality: preferences.get(coding) ?? preferences.get('*') ?? 0 }))
    .filter(entry => entry.quality > 0)
    .sort((a, b) => b.quality - a.quality)
    .map(entry => entry.coding);
}

async function selectRepresentation(filename, header, inside) {
  for (const encoding of preferredEncodings(header)) {
    try {
      const compressed = await realpath(filename + (encoding === 'br' ? '.br' : '.gz'));
      if (!inside(compressed)) continue;
      const info = await stat(compressed);
      if (info.isFile()) return { filename: compressed, size: info.size, encoding };
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  return { filename, size: (await stat(filename)).size };
}

export { preferredEncodings, selectRepresentation };
