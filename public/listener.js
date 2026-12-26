// Decides when camera recognition starts and stops.
//
// Two things go wrong if detection drives it directly. A new start drops the
// result of the request before it, and a missed end leaves a request open.

const FPS = 15;

export function createListener({ start, stop, preroll = 30, maxPreroll = 60, longest = 12_000, patience = 4_000, now = Date.now, later = setTimeout, clear = clearTimeout }) {
  let phase = 'idle'; // idle, open (recognising) or waiting (stopped, result not here yet)
  let signing = false; let since = 0; let timer = null;

  const open = () => {
    const missed = Math.round(((now() - since) / 1000) * FPS);
    phase = 'open'; start(Math.min(preroll + missed, maxPreroll));
    clear(timer); timer = later(close, longest);
  };
  const settle = () => { clear(timer); phase = 'idle'; if (signing) open(); };
  function close() {
    if (phase !== 'open') return;
    phase = 'waiting'; since = now(); stop();
    clear(timer); timer = later(settle, patience);
  }

  return {
    /** Detection says signing began or ended. */
    activity(yes) {
      signing = yes;
      if (!yes) { close(); return; }
      if (phase === 'idle') { since = now(); open(); } else if (phase === 'waiting') since = now();
    },
    /** The final text arrived. */
    result() { if (phase === 'waiting') settle(); },
    end() { clear(timer); phase = 'idle'; signing = false; },
  };
}
