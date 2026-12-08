export const formatTime = (seconds) => {
  const h = String(Math.floor(seconds / 3600)).padStart(2, '0');
  const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
  const s = String(seconds % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
};

export function createTimer({ initialSeconds = 0, onTick = () => {}, onStateChange = () => {}, onStart = () => {}, onStop = () => {} } = {}) {
  let totalSeconds = initialSeconds;
  let startedAt = null;
  let intervalId = null;
  let activeEntry = null;

  const getElapsed = () => totalSeconds + (startedAt === null ? 0 : Math.floor((Date.now() - startedAt) / 1000));
  const emitTick = () => onTick({ seconds: getElapsed(), label: formatTime(getElapsed()), entry: activeEntry });

  function start(entry = null) {
    if (startedAt !== null) return;
    const now = Date.now();
    const persistedStart = entry?.started_at ? new Date(entry.started_at).getTime() : now;
    totalSeconds = entry?.started_at ? Math.max(0, Math.floor((now - persistedStart) / 1000)) : 0;
    startedAt = now;
    activeEntry = entry ? { ...entry, started_at: entry.started_at ?? new Date(now).toISOString(), ended_at: null, status: 'running' } : null;
    intervalId = window.setInterval(emitTick, 1000);
    onStateChange({ running: true, entry: activeEntry });
    emitTick();
    if (activeEntry) onStart(activeEntry);
  }

  function stop() {
    if (startedAt === null) return;
    const seconds = getElapsed();
    const entry = activeEntry ? {
      ...activeEntry,
      started_at: activeEntry.started_at ?? new Date(startedAt).toISOString(),
      ended_at: new Date().toISOString(),
      duration_seconds: seconds,
    } : null;
    totalSeconds = seconds;
    startedAt = null;
    activeEntry = null;
    window.clearInterval(intervalId);
    intervalId = null;
    onStateChange({ running: false, entry: null });
    emitTick();
    if (entry) onStop(entry);
  }

  function toggle() {
    if (startedAt === null) start();
    else stop();
  }

  function setElapsed(seconds) {
    totalSeconds = Math.max(0, Math.floor(seconds));
    emitTick();
  }

  function setActiveEntry(entry) { activeEntry = entry; }

  function setCallbacks({ onTick: nextOnTick, onStateChange: nextOnStateChange, onStart: nextOnStart, onStop: nextOnStop } = {}) {
    if (nextOnTick) onTick = nextOnTick;
    if (nextOnStateChange) onStateChange = nextOnStateChange;
    if (nextOnStart) onStart = nextOnStart;
    if (nextOnStop) onStop = nextOnStop;
    emitTick();
  }

  return { start, stop, toggle, setElapsed, setActiveEntry, setCallbacks, getElapsed, getActiveEntry: () => activeEntry, isRunning: () => startedAt !== null };
}
