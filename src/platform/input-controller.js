import { Audio } from './audio.js';
import { EventScope } from './event-scope.js';

const MOVE_KEYS = new Map([
  ['ArrowLeft', 'left'], ['KeyA', 'left'],
  ['ArrowRight', 'right'], ['KeyD', 'right']
]);

class InputController {
  constructor(game) {
    this.game = game;
    this.events = new EventScope();
    this.heldKeys = new Set();
  }

  endPointer() {
    const pointerId = this.game.movePointerId;
    this.game.pointerActive = false;
    this.game.movePointerId = undefined;
    if (Number.isFinite(pointerId) && this.shell?.hasPointerCapture?.(pointerId)) this.shell.releasePointerCapture(pointerId);
  }

  stopSteering() {
    const { player, dodge } = this.game;
    if (player) player.targetX = player.x;
    dodge.resetDirection();
  }

  resetMovement() {
    this.heldKeys.clear();
    this.game.keys.left = this.game.keys.right = false;
    this.endPointer();
    this.stopSteering();
  }

  bind() {
    const shell = this.shell = document.getElementById('game-shell');

    this.events.listen(shell, 'pointerdown', (e) => {
      if (e.button > 0) return;
      if (e.target.closest('button') || e.target.closest('select') || e.target.closest('.start-bottom') || e.target.closest('.modal-box')) return;
      Audio.unlock();
      if (this.game.fsm.currentStateId === 'LOBBY') {
        this.game.startChapter(this.game.selectedChapterId);
        return;
      }
      if (this.game.fsm.currentStateId !== 'PLAYING') return;
      if (this.game.pointerActive) return;
      this.game.pointerActive = true;
      this.game.movePointerId = e.pointerId;
      this.game.pointerLastX = e.clientX;
      if (Number.isFinite(e.pointerId) && e.isTrusted !== false) shell.setPointerCapture?.(e.pointerId);
    });

    this.events.listen(globalThis, 'pointermove', (e) => {
      const { player, currentChapter, dodge } = this.game;
      if (!this.game.pointerActive || e.pointerId !== this.game.movePointerId || this.game.fsm.currentStateId !== 'PLAYING' || !player) return;
      const dx = e.clientX - this.game.pointerLastX;
      this.game.pointerLastX = e.clientX;
      const width = shell.clientWidth || globalThis.innerWidth;
      const sensitivity = currentChapter.roadWidth / Math.max(320, width * 0.56);
      // 相机从 -Z 看向 +Z，屏幕向右对应世界 -X
      player.setSteeringTarget(player.targetX - dx * sensitivity, currentChapter.roadWidth / 2);
      if (Math.abs(dx) >= 1) {
        dodge.setDirection(-Math.sign(dx));
        this.game.hud.dragHintShown = true;
      }
    });

    const finishDrag = (e, cancelled) => {
      if (!this.game.pointerActive || e.pointerId !== this.game.movePointerId) return;
      this.endPointer();
      if (cancelled) this.stopSteering();
    };
    this.events.listen(globalThis, 'pointerup', e => finishDrag(e, false));
    this.events.listen(globalThis, 'pointercancel', e => finishDrag(e, true));
    this.events.listen(shell, 'lostpointercapture', e => {
      if (e.target === shell) finishDrag(e, true);
    });

    this.events.listen(globalThis, 'keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (this.game.fsm.currentStateId === 'CHOOSING') {
        this.game.ui.upgradePicker.handleKey(e);
        return;
      }
      if(this.game.ui.interface.handleKey(e)) return;
      if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && this.game.fsm.currentStateId === 'LOBBY') {
        e.preventDefault();
        Audio.unlock();
        this.game.startChapter(this.game.selectedChapterId);
        return;
      }
      const side = MOVE_KEYS.get(e.code);
      if (side && this.game.fsm.currentStateId === 'PLAYING') {
        e.preventDefault();
        if (!e.repeat) {
          this.heldKeys.add(e.code);
          this.game.keys[side] = true;
          this.game.hud.dragHintShown = true;
        }
        return;
      }
      if((e.code==='ShiftLeft' || e.code==='ShiftRight') && !e.repeat && this.game.fsm.currentStateId==='PLAYING') {
        e.preventDefault();this.game.dodge.trigger();
      }

      if ((e.code === 'Space' || e.code === 'KeyE') && !e.repeat && this.game.fsm.currentStateId === 'PLAYING') {
        e.preventDefault();
        this.game.combat.activateSkill();
      }
      if (e.code === 'KeyF' && !e.repeat && this.game.fsm.currentStateId === 'PLAYING' && this.game.player) {
        const mode = this.game.player.toggleFormation();
        this.game.ui.dom.btnFormation.textContent = mode === 'circle' ? '阵形: 圆形' : '阵形: 三角';
      }
      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        if (this.game.fsm.currentStateId === 'PLAYING') this.game.fsm.changeState('PAUSED');
        else if (this.game.fsm.currentStateId === 'PAUSED') this.game.fsm.changeState('PLAYING');
      }
      if (e.code === 'KeyR' && !e.repeat && (this.game.fsm.currentStateId === 'PLAYING' || this.game.fsm.currentStateId === 'DEFEAT' || this.game.fsm.currentStateId === 'VICTORY')) {
        this.game.startChapter(this.game.currentChapter.id);
      }
      if (e.code === 'KeyM' && !e.repeat) {
        const m = Audio.toggleMute();
        this.game.ui.dom.btnMute.textContent = m ? '🔇' : '🔊';
        this.game.ui.dom.btnLobbyMute.textContent = m ? '🔇' : '🔊';
      }
    });

    this.events.listen(globalThis, 'keyup', (e) => {
      if (!this.heldKeys.delete(e.code)) return;
      const side = MOVE_KEYS.get(e.code);
      this.game.keys[side] = [...this.heldKeys].some(code => MOVE_KEYS.get(code) === side);
    });

    this.events.listen(globalThis, 'blur', () => {
      this.game._handleVisibility(true);
    });
    this.events.listen(globalThis,'focus',()=>{if(!document.hidden) this.game._handleVisibility(false);});

    this.events.listen(globalThis, 'resize', () => this.game._handleResize());
  }
}

export { InputController };
