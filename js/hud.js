(function (global) {
  'use strict';

  const DLY = (global.DLY = global.DLY || {});

  class HudCanvas {
    constructor(canvasEl) {
      this.canvas = canvasEl;
      this.ctx = canvasEl.getContext('2d');
      this.width = 0;
      this.height = 0;
      this.dpr = 1;
      this.floaters = [];
      this.bossTrailHp = 0;
      this.comboCount = 0;
      this.comboTimer = 0;
      this._projVec = new THREE.Vector3();
      this.resize();
    }

    resize() {
      this.dpr = Math.min(2, global.devicePixelRatio || 1);
      this.width = this.canvas.clientWidth || global.innerWidth;
      this.height = this.canvas.clientHeight || global.innerHeight;
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
    }

    clear() {
      this.floaters.length = 0;
      this.bossTrailHp = 0;
      this.comboCount = 0;
      this.comboTimer = 0;
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ctx.clearRect(0, 0, this.width, this.height);
    }

    addCombo() {
      this.comboCount += 1;
      this.comboTimer = 2.0;
    }

    spawnFloater(x, y, z, text, color = '#FFFFFF', size = 18, life = 0.85) {
      if (this.floaters.length > 75) {
        this.floaters.shift();
      }
      this.floaters.push({
        x,
        y,
        z,
        text,
        color,
        size,
        life,
        maxLife: life,
        driftX: (Math.random() - 0.5) * 26
      });
    }

    projectToScreen(wx, wy, wz, camera) {
      this._projVec.set(wx, wy, wz);
      this._projVec.project(camera);
      if (this._projVec.z > 1) return null;
      return {
        x: (this._projVec.x * 0.5 + 0.5) * this.width,
        y: (-this._projVec.y * 0.5 + 0.5) * this.height
      };
    }

    render(dt, state) {
      const ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.width, this.height);

      if (!state || !state.active) return;

      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.comboCount = 0;
      }

      // 1. 屏幕空间小队人数气泡
      if (state.camera && state.player) {
        const pt = this.projectToScreen(state.player.x, state.player.y + 1.95, state.player.z, state.camera);
        if (pt) {
          this._drawSquadPill(ctx, pt.x, pt.y, state.player.count);
        }
      }

      // 2. 飘字伤害 & 增益反馈
      for (let i = this.floaters.length - 1; i >= 0; i--) {
        const f = this.floaters[i];
        f.life -= dt;
        if (f.life <= 0) {
          this.floaters.splice(i, 1);
          continue;
        }
        const pt = this.projectToScreen(f.x, f.y, f.z, state.camera);
        if (!pt) continue;
        const p = 1 - f.life / f.maxLife;
        const sy = pt.y - p * 44;
        const sx = pt.x + f.driftX * p;
        const alpha = f.life < 0.25 ? f.life / 0.25 : 1;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.font = `900 ${f.size}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(7, 12, 24, 0.9)';
        ctx.strokeText(f.text, sx, sy);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, sx, sy);
        ctx.restore();
      }

      // 3. 顶部桥梁进度条
      this._drawBridgeProgress(ctx, state);

      // 4. BOSS 血条
      if (state.boss && !state.boss.dead && state.bossVisible) {
        this._drawBossBar(ctx, dt, state.boss, Math.max(108, (state.hudTopInset || 62) + 46));
      }

      // 5. 连击徽章
      if (this.comboCount >= 3) {
        this._drawCombo(ctx, this.comboCount, this.comboTimer / 2.0);
      }

      // 6. 开局拖动提示
      if (state.elapsed < 3.6) {
        this._drawDragHint(ctx, state.elapsed, state.radioActive);
      }
    }

    _drawSquadPill(ctx, x, y, count) {
      const text = `×${count}`;
      ctx.save();
      ctx.font = '900 16px -apple-system, BlinkMacSystemFont, sans-serif';
      const w = Math.max(46, ctx.measureText(text).width + 20);
      const h = 26;
      ctx.fillStyle = 'rgba(13, 27, 56, 0.86)';
      ctx.strokeStyle = '#2D91FF';
      ctx.lineWidth = 2;
      this._roundRect(ctx, x - w / 2, y - h / 2, w, h, 13);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y + 1);
      ctx.restore();
    }

    _drawBridgeProgress(ctx, state) {
      const barW = Math.min(340, this.width * 0.54);
      const barH = 12;
      const x = (this.width - barW) / 2;
      const y = state.hudTopInset || 62;
      const ratio = Math.max(0, Math.min(1, state.progress || 0));

      ctx.save();
      this._roundRect(ctx, x - 10, y - 10, barW + 20, 32, 16);
      ctx.fillStyle = 'rgba(9, 16, 33, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();

      this._roundRect(ctx, x, y, barW, barH, 6);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.fill();

      if (ratio > 0.01) {
        const grad = ctx.createLinearGradient(x, 0, x + barW, 0);
        grad.addColorStop(0, '#2D91FF');
        grad.addColorStop(1, '#0BF8FE');
        this._roundRect(ctx, x, y, Math.max(10, barW * ratio), barH, 6);
        ctx.fillStyle = grad;
        ctx.fill();
      }

      // 玩家游标 & 终点骷髅图标
      const px = x + barW * ratio;
      ctx.beginPath();
      ctx.arc(px, y + barH / 2, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#0BF8FE';
      ctx.stroke();

      ctx.font = '16px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('💀', x + barW + 2, y + barH / 2);

      if (state.phaseLabel) {
        ctx.font = 'bold 12px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        ctx.fillStyle = '#0BF8FE';
        ctx.fillText(`状态: ${state.phaseLabel}`, this.width / 2, y + 26);
      }
      ctx.restore();
    }

    _drawBossBar(ctx, dt, boss, top = 108) {
      if (this.bossTrailHp < boss.hp) this.bossTrailHp = boss.hp;
      else this.bossTrailHp += (boss.hp - this.bossTrailHp) * Math.min(1, dt * 5);

      const barW = Math.min(400, this.width * 0.68);
      const barH = 18;
      const x = (this.width - barW) / 2;
      const y = top;
      const hpRatio = Math.max(0, Math.min(1, boss.hp / boss.maxHp));
      const trailRatio = Math.max(hpRatio, Math.min(1, this.bossTrailHp / boss.maxHp));

      ctx.save();
      ctx.font = '900 14px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFD23F';
      ctx.fillText(`⚠️ 大桥巨擘 BOSS  ${Math.ceil(boss.hp)} / ${boss.maxHp}`, this.width / 2, y - 10);

      this._roundRect(ctx, x, y, barW, barH, 9);
      ctx.fillStyle = 'rgba(15, 10, 22, 0.85)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 78, 78, 0.7)';
      ctx.lineWidth = 2;
      ctx.stroke();

      if (trailRatio > 0.01) {
        this._roundRect(ctx, x + 2, y + 2, (barW - 4) * trailRatio, barH - 4, 7);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.fill();
      }
      if (hpRatio > 0.01) {
        const g = ctx.createLinearGradient(x, 0, x + barW, 0);
        g.addColorStop(0, '#FF2A55');
        g.addColorStop(1, '#FF8A2B');
        this._roundRect(ctx, x + 2, y + 2, Math.max(8, (barW - 4) * hpRatio), barH - 4, 7);
        ctx.fillStyle = g;
        ctx.fill();
      }

      // 左侧绘制生成的 BOSS 头像徽章
      const bossImg = DLY.Assets && DLY.Assets.bossImg;
      if (bossImg && bossImg.complete && bossImg.naturalWidth > 0) {
        const ax = x - 18;
        const ay = y + barH / 2;
        const ar = 21;
        ctx.beginPath();
        ctx.arc(ax, ay, ar, 0, Math.PI * 2);
        ctx.fillStyle = '#190E22';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#FF2A55';
        ctx.stroke();

        ctx.save();
        ctx.beginPath();
        ctx.arc(ax, ay, ar - 2, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(bossImg, ax - ar, ay - ar + 2, ar * 2, ar * 2 * 1.15);
        ctx.restore();
      }
      ctx.restore();
    }

    _drawCombo(ctx, count, ratio) {
      const x = this.width - 28;
      const y = 152;
      ctx.save();
      ctx.globalAlpha = Math.min(1, ratio * 1.5);
      ctx.textAlign = 'right';
      ctx.font = '900 28px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillStyle = '#FFD23F';
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.lineWidth = 5;
      const text = `${count} 连杀!`;
      ctx.strokeText(text, x, y);
      ctx.fillText(text, x, y);
      ctx.restore();
    }

    _drawDragHint(ctx, elapsed, radioActive) {
      const alpha = elapsed > 2.8 ? (3.6 - elapsed) / 0.8 : 1;
      const cx = this.width / 2;
      const cy = this.height * (radioActive ? 0.60 : 0.78);
      const wave = Math.sin(elapsed * 5) * 24;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      this._roundRect(ctx, cx - 150, cy - 22, 300, 44, 22);
      ctx.fillStyle = 'rgba(9, 16, 33, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(11, 248, 254, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 14px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('← 左右拖动 / A D 控制小队移动 →', cx, cy);

      ctx.beginPath();
      ctx.arc(cx + wave, cy + 36, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#0BF8FE';
      ctx.fill();
      ctx.restore();
    }

    _roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
  }

  DLY.HudCanvas = HudCanvas;
})(window);
