/** An explicit lifetime for browser listeners, independent of the game state. */
class EventScope {
  constructor() {
    this.cleanups = [];
  }

  listen(target, event, listener, options) {
    target.addEventListener(event, listener, options);
    this.cleanups.push(() => target.removeEventListener(event, listener, options));
  }

  dispose() {
    for (const cleanup of this.cleanups.splice(0)) cleanup();
  }
}

export { EventScope };
