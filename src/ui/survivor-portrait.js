import { survivorArt } from '../data/survivors.js';

function setSurvivorPortrait(element, role) {
  const art = survivorArt(role);
  element.dataset.role = role;
  element.dataset.atlas = art.asset;
  element.style.backgroundSize = `${art.columns * 100}% ${art.rows * 100}%`;
  element.style.backgroundPosition = `${art.column * 100 / (art.columns - 1)}% ${art.row * 100 / (art.rows - 1)}%`;
}

export { setSurvivorPortrait };
