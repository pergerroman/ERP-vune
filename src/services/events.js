export function createEventBus() {
  const listenersByEvent = new Map();

  function off(eventName, listener) {
    if (!eventName || typeof listener !== 'function') return;
    const listeners = listenersByEvent.get(eventName);
    if (!listeners) return;
    listeners.delete(listener);
    if (listeners.size === 0) listenersByEvent.delete(eventName);
  }

  function on(eventName, listener) {
    if (!eventName || typeof listener !== 'function') return () => {};
    let listeners = listenersByEvent.get(eventName);
    if (!listeners) {
      listeners = new Set();
      listenersByEvent.set(eventName, listeners);
    }
    listeners.add(listener);
    return () => off(eventName, listener);
  }

  function emit(eventName, detail) {
    if (!eventName) return;
    const listeners = listenersByEvent.get(eventName);
    if (!listeners || listeners.size === 0) return;
    for (const listener of Array.from(listeners)) {
      listener(detail);
    }
  }

  function clear() {
    listenersByEvent.clear();
  }

  return { on, off, emit, clear };
}

export const workspaceEvents = createEventBus();
