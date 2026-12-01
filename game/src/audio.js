// Emberhollow — every sound is synthesized with the Web Audio API, so the game ships
// no audio files at all: a thock for the hatchet, a blip for a pickup, a low howl for
// the hounds, a crackle loop for the campfire. Nothing here loads over the network.
let ctx = null;
let muted = false;
let crackleTimer = null;

export function setMuted(value) {
  muted = value;
  if (muted && ctx) void ctx.suspend();
  else if (ctx) void ctx.resume();
}
export function isMuted() {
  return muted;
}

/** Build the audio context on the first sound (browsers need a user gesture first). */
function audio() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    return ctx;
  } catch {
    return null;
  }
}

/** One short oscillator note with a quick fade. */
function tone(freq, dur, type, vol, slideTo) {
  const ac = audio();
  if (!ac || muted) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  gain.gain.setValueAtTime(vol, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur + 0.02);
}

/** One burst of filtered noise: a thock, a crunch, a footstep. */
function noise(dur, vol, freq) {
  const ac = audio();
  if (!ac || muted) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = freq;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(vol, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start();
}

/** Play a named game event. Unknown names are silent, never an error. */
export function playSound(name) {
  if (muted) return;
  switch (name) {
    case 'swing': noise(0.09, 0.10, 2400); break;
    case 'chop': noise(0.12, 0.22, 900); tone(140, 0.08, 'triangle', 0.12, 90); break;
    case 'mine': noise(0.10, 0.20, 1600); tone(220, 0.07, 'square', 0.06, 160); break;
    case 'fell-tree': noise(0.35, 0.25, 500); tone(90, 0.3, 'sine', 0.18, 45); break;
    case 'broke-rock': noise(0.25, 0.22, 2000); break;
    case 'pick-berry': tone(660, 0.10, 'sine', 0.14, 880); break;
    case 'pickup-wood': tone(330, 0.09, 'triangle', 0.12, 440); break;
    case 'pickup-stone': tone(240, 0.09, 'triangle', 0.12, 300); break;
    case 'pickup-berry': tone(660, 0.10, 'sine', 0.12, 880); break;
    case 'pickup-fang': tone(520, 0.12, 'triangle', 0.14, 780); break;
    case 'eat': tone(440, 0.08, 'sine', 0.14, 330); tone(520, 0.08, 'sine', 0.12, 390); break;
    case 'built-fire': tone(180, 0.25, 'triangle', 0.16, 360); noise(0.3, 0.10, 1200); break;
    case 'built-fence': noise(0.15, 0.20, 700); tone(200, 0.12, 'triangle', 0.12, 140); break;
    case 'hit-hound': noise(0.12, 0.24, 1100); tone(180, 0.12, 'sawtooth', 0.10, 90); break;
    case 'hound-down': tone(320, 0.3, 'sawtooth', 0.12, 70); noise(0.25, 0.18, 600); break;
    case 'hound-bite': noise(0.15, 0.26, 800); tone(110, 0.2, 'sawtooth', 0.16, 60); break;
    case 'hound-howl': tone(420, 0.9, 'sine', 0.05, 640); tone(630, 0.9, 'sine', 0.03, 500); break;
    case 'need-more': tone(220, 0.12, 'square', 0.08, 180); break;
    case 'no-room': tone(180, 0.12, 'square', 0.08, 150); break;
    case 'bush-bare': tone(300, 0.08, 'sine', 0.08, 260); break;
    case 'no-berry': tone(260, 0.10, 'square', 0.07, 220); break;
    case 'starving': tone(196, 0.3, 'sine', 0.12, 147); break;
    case 'dawn': tone(392, 0.4, 'sine', 0.10, 523); tone(523, 0.5, 'sine', 0.08, 659); break;
    case 'nightfall': tone(330, 0.5, 'sine', 0.10, 220); tone(220, 0.6, 'sine', 0.08, 165); break;
    case 'click': tone(600, 0.05, 'sine', 0.10, 700); break;
    case 'gameover': tone(220, 0.8, 'sawtooth', 0.10, 110); tone(165, 1.0, 'sawtooth', 0.08, 82); break;
    case 'win': tone(523, 0.25, 'sine', 0.12, 523); tone(659, 0.25, 'sine', 0.12, 659); tone(784, 0.5, 'sine', 0.12, 784); break;
    default: break;
  }
}

/** The campfire's soft crackle, a few pops a second while a fire burns nearby. */
export function startCrackle() {
  if (crackleTimer) return;
  crackleTimer = window.setInterval(() => {
    if (!muted && Math.random() < 0.6) noise(0.05, 0.05, 3000);
  }, 260);
}
export function stopCrackle() {
  if (crackleTimer) window.clearInterval(crackleTimer);
  crackleTimer = null;
}
