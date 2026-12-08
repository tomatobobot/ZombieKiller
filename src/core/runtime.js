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
    const prevId = this.currentStateId;
    const prev = this._states.get(prevId);
    this.previousStateId = prevId;
    this.currentStateId = id;
    this.secondsInState = 0;
    if (prev && typeof prev.onExit === 'function') {
      prev.onExit(payload);
      if (this.currentStateId !== id) return;
    }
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
    if (!Number.isInteger(index) || index < 0 || index >= this.active.length) return;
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

export { FSM, ObjectPool };
