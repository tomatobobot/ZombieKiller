(function (global) {
  'use strict';

  const DLY = (global.DLY = global.DLY || {});

  /**
   * 轻量事件总线 (PostalService / EasyEventDefine)
   */
  class EventBus {
    constructor() {
      this._listeners = new Map();
    }

    on(eventName, fn) {
      if (!this._listeners.has(eventName)) {
        this._listeners.set(eventName, new Set());
      }
      this._listeners.get(eventName).add(fn);
      return () => this.off(eventName, fn);
    }

    off(eventName, fn) {
      const set = this._listeners.get(eventName);
      if (set) set.delete(fn);
    }

    emit(eventName, payload) {
      const set = this._listeners.get(eventName);
      if (!set) return;
      for (const fn of set) {
        try {
          fn(payload);
        } catch (err) {
          console.error('[EventBus]', eventName, err);
        }
      }
    }

    clear() {
      this._listeners.clear();
    }
  }

  /**
   * 有限状态机 (FSMKit: IState.Enter / Update / Exit)
   */
  class FSM {
    constructor() {
      this._states = new Map();
      this.currentStateId = null;
      this.previousStateId = null;
      this.secondsInState = 0;
    }

    addState(id, handlers) {
      this._states.set(id, handlers || {});
      return this;
    }

    changeState(id, payload) {
      if (this.currentStateId === id) return;
      const prev = this._states.get(this.currentStateId);
      if (prev && typeof prev.onExit === 'function') {
        prev.onExit(payload);
      }
      this.previousStateId = this.currentStateId;
      this.currentStateId = id;
      this.secondsInState = 0;
      const next = this._states.get(id);
      if (next && typeof next.onEnter === 'function') {
        next.onEnter(payload);
      }
    }

    update(dt) {
      this.secondsInState += dt;
      const cur = this._states.get(this.currentStateId);
      if (cur && typeof cur.onUpdate === 'function') {
        cur.onUpdate(dt, this.secondsInState);
      }
    }
  }

  /**
   * 通用对象池 (ResourceObjectPool)
   */
  class ObjectPool {
    constructor(factoryFn, resetFn) {
      this._factory = factoryFn;
      this._reset = resetFn;
      this._free = [];
      this.active = [];
    }

    acquire() {
      const item = this._free.length > 0 ? this._free.pop() : this._factory();
      this.active.push(item);
      return item;
    }

    releaseAt(index) {
      const item = this.active[index];
      const last = this.active.length - 1;
      if (index !== last) {
        this.active[index] = this.active[last];
      }
      this.active.pop();
      if (this._reset) this._reset(item);
      this._free.push(item);
    }

    clear() {
      while (this.active.length > 0) {
        this.releaseAt(this.active.length - 1);
      }
    }
  }

  DLY.EventBus = EventBus;
  DLY.FSM = FSM;
  DLY.ObjectPool = ObjectPool;
})(window);
