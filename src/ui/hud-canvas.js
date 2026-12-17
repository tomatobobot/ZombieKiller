import { Assets } from '../assets/asset-store.js';
import { THREE } from '../engine/three.js';
import { roundRect } from '../rendering/canvas-utils.js';
import { floaterLabel } from './combat-feedback.js';

const UI_FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';

class HudCanvas {
  constructor(canvasEl) {
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d');
    this.width = 0; this.height = 0; this.dpr = 1;
    this.floaters = [];
    this.bossTrailHp = 0; this.comboCount = 0; this.comboTimer = 0;
    this.dragHintShown = false;
    this._projVec = new THREE.Vector3();
    this.resize();
  }

  resize(pixelRatio = 2) {
    this.dpr = Math.min(pixelRatio, globalThis.devicePixelRatio || 1);
    this.width = this.canvas.clientWidth || globalThis.innerWidth;
    this.height = this.canvas.clientHeight || globalThis.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
  }

  clear() {
    this.floaters.length = 0; this.bossTrailHp = 0; this.comboCount = 0; this.comboTimer = 0;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.clearRect(0, 0, this.width, this.height);
  }


  spawnFloater(x, y, z, text, color = '#FFFFFF', size = 18, life = 0.85) {
    const label = floaterLabel(text);
    if (!label) return;
    const damage = /^\d+$/.test(label);
    if (damage) {
      const recent = this.floaters.find(f => f.damage && f.life > .25 && Math.abs(f.x - x) < .75 && Math.abs(f.z - z) < 1.5);
      if (recent) { recent.text = String(Number(recent.text) + Number(label)); return; }
      if (this.floaters.filter(f => f.damage).length >= 6) return;
    } else if (this.floaters.some(f => !f.damage && f.text === label && f.life > .35 && Math.abs(f.z - z) < 2)) return;
    if (this.floaters.length >= 14) {
      const disposable = this.floaters.findIndex(f => f.damage);
      this.floaters.splice(disposable >= 0 ? disposable : 0, 1);
    }
    life = Math.min(life, .8); size = Math.min(size, damage ? 16 : 20);
    const floater={ x, y, z, text: label, damage, color, size, life, maxLife: life, driftX: (Math.random() - 0.5) * 26 };
    this.floaters.push(floater);
    return floater;
  }

  // Refresh a single tally so rapid hits neither overlap nor disappear
  // through the normal duplicate-label filter.
  showRailLoss(x,y,z,lost) {
    let f=this.floaters.find(item=>item.railHits);
    if(!f) {
      f=this.spawnFloater(x,y,z,'高铁持续伤害','#ff9c48',18,.8);
      f.railHits=0;f.railLoss=0;
    }
    f.x=x;f.y=y;f.z=z;f.life=f.maxLife;
    f.railHits++;f.railLoss+=lost;
    f.text=`高铁持续伤害 ×${f.railHits}  −${f.railLoss}人`;
  }

  projectToScreen(wx, wy, wz, camera) {
    this._projVec.set(wx, wy, wz).project(camera);
    if (this._projVec.z > 1) return null;
    return { x: (this._projVec.x * 0.5 + 0.5) * this.width, y: (-this._projVec.y * 0.5 + 0.5) * this.height };
  }

  render(dt, state) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    if (!state || !state.active) return;

    this.comboCount=state.firepower?.chain || 0;
    this.comboTimer=Math.max(0,(state.firepower?.until || 0)-state.elapsed);
    if (state.camera && state.player) {
      if(state.gate || state.guide) this._drawLaneGuide(ctx,state);
      if(state.countdown>0) this._drawStartLights(ctx,state.countdown);
      const pt = this.projectToScreen(state.player.x, state.player.y + 1.95, state.player.z, state.camera);
      if (pt) this._drawSquadPill(ctx, pt.x, pt.y, state.player.count);
    }

    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt;
      if (f.life <= 0) { this.floaters.splice(i, 1); continue; }
      const pt = this.projectToScreen(f.x, f.y, f.z, state.camera);
      if (!pt) continue;
      const p = 1 - f.life / f.maxLife, sx = pt.x + f.driftX * p, sy = pt.y - p * 44;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life < 0.25 ? f.life / 0.25 : 1));
      ctx.font = `900 ${f.size}px ${UI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(7, 12, 24, 0.9)'; ctx.strokeText(f.text, sx, sy);
      ctx.fillStyle = f.color; ctx.fillText(f.text, sx, sy);
      ctx.restore();
    }

    if (!state.expeditionActive) this._drawBridgeProgress(ctx, state);
    if (state.boss && !state.boss.dead && state.bossVisible) this._drawBossBar(ctx, dt, state.boss, Math.max(94, (state.hudTopInset || 62) + 22));
    if (this.comboCount >= 3 && !state.bossVisible) this._drawCombo(ctx, this.comboCount, this.comboTimer / 2.0);
    if(state.firepower?.teaching) {
      ctx.save();ctx.font=`bold 17px ${UI_FONT}`;ctx.textAlign='center';
      ctx.fillStyle='#091a2de6';ctx.fillRect(this.width/2-108,this.height*.64-22,216,36);
      ctx.fillStyle='#a2f9ff';ctx.fillText('危险逼近，按闪避或 Shift',this.width/2,this.height*.64+2);
      ctx.restore();
    } else if (state.elapsed < 2 && !this.dragHintShown) this._drawDragHint(ctx, state.elapsed, state.radioActive);
    else this.dragHintShown = true;
  }

  _drawStartLights(ctx,remaining) {
    const cx=this.width/2,y=this.height*.67;
    ctx.save();
    roundRect(ctx,cx-48,y-15,96,30,15);
    ctx.fillStyle='#061627df';ctx.fill();
    for(let i=0;i<3;i++) {
      ctx.fillStyle=remaining<=2-i?'#344956':remaining<=1?'#88f6c8':'#ffcf78';
      ctx.beginPath();ctx.arc(cx+(1-i)*26,y,7,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }

  _drawLaneGuide(ctx,{gate,guide,camera,player,elapsed,countdown}) {
    ctx.save();
    ctx.lineJoin='round';ctx.lineCap='round';
    if(gate) {
      const left=this.projectToScreen(gate.x+gate.width/2,gate.y+gate.height,gate.z,camera);
      const right=this.projectToScreen(gate.x-gate.width/2,gate.y+gate.height,gate.z,camera);
      if(left && right) {
        const edge=Math.min(20,Math.abs(right.x-left.x)*.22);
        ctx.beginPath();
        for(const [point,sign] of [[left,1],[right,-1]]) {
          ctx.moveTo(point.x,point.y+edge);ctx.lineTo(point.x,point.y);ctx.lineTo(point.x+sign*edge,point.y);
        }
        ctx.lineWidth=6;ctx.strokeStyle='#071826b0';ctx.stroke();
        ctx.lineWidth=3;ctx.strokeStyle=gate.isPositive()?'#9affcc':'#ff7667';ctx.stroke();
      }
    }
    if(guide) {
      const phase=(elapsed-(countdown || 0))*5;
      for(let i=0;i<3;i++) {
        const z=guide.z-2-i*1.6;
        if(z<player.z+1.5) continue;
        const tip=this.projectToScreen(guide.x,.12,z,camera);
        const a=this.projectToScreen(guide.x-.55,.12,z-.85,camera);
        const b=this.projectToScreen(guide.x+.55,.12,z-.85,camera);
        if(!tip || !a || !b) continue;
        ctx.globalAlpha=.73+.25*Math.sin(phase+i*1.5);
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(tip.x,tip.y);ctx.lineTo(b.x,b.y);
        ctx.strokeStyle='#063133';ctx.lineWidth=6;ctx.stroke();
        ctx.strokeStyle='#91ffcf';ctx.lineWidth=3;ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawSquadPill(ctx, x, y, count) {
    const text = `×${count}`, h = 26;
    ctx.save();
    ctx.font = `900 16px ${UI_FONT}`;
    const w = Math.max(46, ctx.measureText(text).width + 20);
    ctx.fillStyle = 'rgba(13, 27, 56, 0.86)'; ctx.strokeStyle = '#2D91FF'; ctx.lineWidth = 2;
    roundRect(ctx, x - w / 2, y - h / 2, w, h, 13); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1);
    ctx.restore();
  }

  _drawBridgeProgress(ctx, state) {
    const barW = Math.min(340, this.width * 0.54), barH = 12, x = (this.width - barW) / 2, y = state.hudTopInset || 62;
    const ratio = Math.max(0, Math.min(1, state.progress || 0));
    ctx.save();
    roundRect(ctx, x - 10, y - 10, barW + 20, 32, 16);
    ctx.fillStyle = 'rgba(9, 16, 33, 0.72)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)'; ctx.lineWidth = 1; ctx.stroke();
    roundRect(ctx, x, y, barW, barH, 6); ctx.fillStyle = 'rgba(255, 255, 255, 0.15)'; ctx.fill();
    if (ratio > 0.01) {
      const grad = ctx.createLinearGradient(x, 0, x + barW, 0);
      grad.addColorStop(0, '#2D91FF'); grad.addColorStop(1, '#0BF8FE');
      roundRect(ctx, x, y, Math.max(10, barW * ratio), barH, 6); ctx.fillStyle = grad; ctx.fill();
    }
    ctx.beginPath(); ctx.arc(x + barW * ratio, y + barH / 2, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#0BF8FE'; ctx.stroke();
    ctx.font = '16px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('💀', x + barW + 2, y + barH / 2);
    if (state.phaseLabel) {
      ctx.font = `bold 12px ${UI_FONT}`; ctx.fillStyle = '#0BF8FE';
      ctx.fillText(`状态: ${state.phaseLabel}`, this.width / 2, y + 26);
    }
    ctx.restore();
  }

  _drawBossBar(ctx, dt, boss, top = 108) {
    this.bossTrailHp = this.bossTrailHp < boss.hp ? boss.hp : this.bossTrailHp + (boss.hp - this.bossTrailHp) * Math.min(1, dt * 5);
    const barW = Math.min(400, this.width * 0.68), barH = 18, x = (this.width - barW) / 2, y = top;
    const hpRatio = Math.max(0, Math.min(1, boss.hp / boss.maxHp));
    const trailRatio = Math.max(hpRatio, Math.min(1, this.bossTrailHp / boss.maxHp));
    ctx.save();
    ctx.font = `900 14px ${UI_FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#FFD23F';
    ctx.fillText(`⚠️ ${boss.displayName || '大桥巨擘'}  ${Math.ceil(boss.hp)} / ${boss.maxHp}`, this.width / 2, y - 10);
    if (boss.phaseLabel) { ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.fillStyle = '#CBF2FF'; ctx.fillText(boss.phaseLabel, this.width / 2, y + 38); }
    roundRect(ctx, x, y, barW, barH, 9);
    ctx.fillStyle = 'rgba(15, 10, 22, 0.85)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255, 78, 78, 0.7)'; ctx.lineWidth = 2; ctx.stroke();
    if (trailRatio > 0.01) { roundRect(ctx, x + 2, y + 2, (barW - 4) * trailRatio, barH - 4, 7); ctx.fillStyle = 'rgba(255, 255, 255, 0.55)'; ctx.fill(); }
    if (hpRatio > 0.01) {
      const g = ctx.createLinearGradient(x, 0, x + barW, 0);
      g.addColorStop(0, '#FF2A55'); g.addColorStop(1, '#FF8A2B');
      roundRect(ctx, x + 2, y + 2, Math.max(8, (barW - 4) * hpRatio), barH - 4, 7); ctx.fillStyle = g; ctx.fill();
    }
    if(boss.parts) {
      ctx.fillStyle='#fff6cd';ctx.font=`bold 11px ${UI_FONT}`;
      for(const fraction of [.7,.35]) ctx.fillRect(x+barW*fraction,y+2,2,barH-4);
      if(boss.parts.phase>1) {
        const names=['停火','减伤','核心 ×1.5'];
        boss.parts.parts.forEach((part,i)=>{
          ctx.fillStyle=part.color;ctx.strokeStyle='#101928';ctx.lineWidth=3;
          const label=part.remaining?part.name+' '+Math.ceil(part.remaining*100)+'%':names[i];
          ctx.strokeText(label,x+barW*(i+.5)/3,y+barH/2+4);
          ctx.fillText(label,x+barW*(i+.5)/3,y+barH/2+4);
        });
      } else ctx.fillText('70% 时瞄准亮点',this.width/2,y+barH/2+4);
    }
    if (boss.shoulder?.exposed) {
      const width = Math.min(92, barW / 3);
      const left = (this.width - width) / 2;
      ctx.fillStyle = '#142B3D';
      ctx.fillRect(left, y + barH + 5, width, 4);
      ctx.fillStyle = '#B8F7FF';
      ctx.fillRect(left, y + barH + 5, width * boss.shoulder.integrity / boss.shoulder.maxIntegrity, 4);
      ctx.fillStyle = '#EECD8C';
      ctx.fillRect(left, y + barH + 11, width * boss.shoulder.exposure, 2);
    }
    const bossImg = Assets && Assets.bossImg;
    if (bossImg && bossImg.complete && bossImg.naturalWidth > 0) {
      const ax = x - 18, ay = y + barH / 2, ar = 21;
      ctx.beginPath(); ctx.arc(ax, ay, ar, 0, Math.PI * 2);
      ctx.fillStyle = '#190E22'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#FF2A55'; ctx.stroke();
      ctx.save(); ctx.beginPath(); ctx.arc(ax, ay, ar - 2, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(bossImg, ax - ar, ay - ar + 2, ar * 2, ar * 2 * 1.15); ctx.restore();
    }
    ctx.restore();
  }

  _drawCombo(ctx, count, ratio) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, ratio * 1.5); ctx.textAlign = 'right';
    ctx.font = `900 18px ${UI_FONT}`; ctx.fillStyle = '#FFD23F'; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 5;
    const text = `${count} 连杀!`;
    ctx.strokeText(text, this.width - 28, 152); ctx.fillText(text, this.width - 28, 152);
    ctx.restore();
  }

  _drawDragHint(ctx, elapsed, radioActive) {
    const alpha = elapsed > 1.3 ? (2 - elapsed) / .7 : .75, cx = this.width / 2, cy = this.height * (radioActive ? 0.60 : 0.78);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.strokeStyle = '#b5eef4'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 48, cy); ctx.lineTo(cx + 48, cy);
    ctx.moveTo(cx - 40, cy - 6); ctx.lineTo(cx - 48, cy); ctx.lineTo(cx - 40, cy + 6);
    ctx.moveTo(cx + 40, cy - 6); ctx.lineTo(cx + 48, cy); ctx.lineTo(cx + 40, cy + 6); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + Math.sin(elapsed * 5) * 24, cy, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#0BF8FE'; ctx.fill();
    ctx.restore();
  }
}

export { HudCanvas };
