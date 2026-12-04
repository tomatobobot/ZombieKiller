import { ASSET_MANIFEST } from '../assets/manifest.js';
import { SKILL_VISUALS } from '../data/skill-visuals.js';

function setSkillArt(node,id) {
  const spec=Object.hasOwn(SKILL_VISUALS,id) ? SKILL_VISUALS[id] : SKILL_VISUALS.marksman;
  if(node.dataset.skillArt===id) return;
  const {columns,rows}=ASSET_MANIFEST.skill_icons_v1.grid;
  node.dataset.skillArt=id;
  node.classList.add('skill-art');
  node.style.backgroundImage=`url("${ASSET_MANIFEST.skill_icons_v1.url}")`;
  node.style.backgroundSize=`${columns*100}% ${rows*100}%`;
  node.style.backgroundPosition=`${spec.cell%columns/(columns-1)*100}% ${Math.floor(spec.cell/columns)/(rows-1)*100}%`;
  node.style.setProperty('--skill-color',spec.color);
  node.ariaHidden='true';
}

export { setSkillArt };
