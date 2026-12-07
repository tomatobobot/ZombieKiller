import { Audio } from './audio.js';
import { EventScope } from './event-scope.js';

class InputController {
  constructor(game) {
    this.game = game;
    this.events = new EventScope();
  }

  bind() {
    const shell = document.getElementById('game-shell');

    this.events.listen(shell, 'pointerdown', (e) => {
      if (e.target.closest('button') || e.target.closest('select') || e.target.closest('.start-bottom') || e.target.closest('.modal-box')) return;
      Audio.unlock();
      if (this.game.fsm.currentStateId === 'LOBBY') {
        this.game.startChapter(this.game.selectedChapterId);
        return;
      }
      if (this.game.fsm.currentStateId !== 'PLAYING') return;
      if(this.game.pointerActive) return;
      this.game.pointerActive = true;
      this.game.movePointerId=e.pointerId;
      this.game.pointerLastX = e.clientX;
    });

    this.events.listen(globalThis, 'pointermove', (e) => {
      if (!this.game.pointerActive || this.game.fsm.currentStateId !== 'PLAYING' || !this.game.player) return;
      if(this.game.movePointerId!==undefined && e.pointerId!==this.game.movePointerId) return;
      const dx = e.clientX - this.game.pointerLastX;
      this.game.pointerLastX = e.clientX;
      const sensitivity = (this.game.currentChapter.roadWidth / Math.max(320, globalThis.innerWidth * 0.56));
      // 相机从 -Z 看向 +Z，屏幕向右对应世界 -X
      this.game.player.targetX -= dx * sensitivity;
      this.game.dodge.setDirection(-Math.sign(dx));
    });

    const endPointer = e => {
      if(e && this.game.movePointerId!==undefined && e.pointerId!==this.game.movePointerId) return;
      this.game.pointerActive = false;
      this.game.movePointerId=undefined;
    };
    this.events.listen(globalThis, 'pointerup', endPointer);
    this.events.listen(globalThis, 'pointercancel', endPointer);

    this.events.listen(globalThis, 'keydown', (e) => {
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
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.game.keys.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.game.keys.right = true;
      if((e.code==='ShiftLeft' || e.code==='ShiftRight') && !e.repeat && this.game.fsm.currentStateId==='PLAYING') {
        e.preventDefault();this.game.dodge.trigger();
      }

      if ((e.code === 'Space' || e.code === 'KeyE') && !e.repeat && this.game.fsm.currentStateId === 'PLAYING') {
        e.preventDefault();
        this.game.combat.activateSkill();
      }
      if (e.code === 'KeyF' && this.game.fsm.currentStateId === 'PLAYING' && this.game.player) {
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
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.game.keys.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.game.keys.right = false;
    });

    this.events.listen(globalThis, 'blur', () => {
      this.game.keys.left = false;
      this.game.keys.right = false;
      endPointer();
      this.game._handleVisibility(true);
    });
    this.events.listen(globalThis,'focus',()=>{if(!document.hidden) this.game._handleVisibility(false);});

    this.events.listen(globalThis, 'resize', () => this.game._handleResize());
  }
}

export { InputController };
