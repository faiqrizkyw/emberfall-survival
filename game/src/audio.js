// Every sound in Emberfall is synthesized with WebAudio: no audio files,
// no network, nothing to download. A small helper builds short envelopes
// out of oscillators and filtered noise, and the game calls one named sound
// per event. Audio starts only after the player's first gesture, as the
// browser requires.
export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let crackleTimer = null;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') void context.resume();
      return true;
    }
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function noiseBuffer(seconds) {
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function tone({ type = 'sine', from = 440, to = null, seconds = 0.15, gain = 0.2, delay = 0 }) {
    if (!ensure() || muted) return;
    const t0 = context.currentTime + delay;
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + seconds);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(amp);
    amp.connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  function noise({ seconds = 0.2, gain = 0.25, filterFreq = 1200, type = 'bandpass', delay = 0 }) {
    if (!ensure() || muted) return;
    const t0 = context.currentTime + delay;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer(seconds + 0.05);
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const amp = context.createGain();
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(master);
    source.start(t0);
    source.stop(t0 + seconds + 0.05);
  }

  const sounds = {
    /** The scrap rifle: a sharp crack with a metallic ring. */
    shoot() {
      noise({ seconds: 0.14, gain: 0.5, filterFreq: 2400, type: 'highpass' });
      tone({ type: 'square', from: 190, to: 55, seconds: 0.12, gain: 0.22 });
      tone({ type: 'triangle', from: 1400, to: 900, seconds: 0.05, gain: 0.08 });
    },
    /** A bolt hitting scrap: a hollow clank. */
    hit() {
      tone({ type: 'square', from: 320, to: 140, seconds: 0.09, gain: 0.16 });
      noise({ seconds: 0.08, gain: 0.14, filterFreq: 900 });
    },
    /** A Rustjack dying: servos winding down into a crunch. */
    jackDown() {
      tone({ type: 'sawtooth', from: 220, to: 38, seconds: 0.5, gain: 0.22 });
      noise({ seconds: 0.3, gain: 0.2, filterFreq: 500, delay: 0.1 });
    },
    /** A Rustjack growl: a low wobbling sawtooth, heard when one spots you. */
    growl() {
      tone({ type: 'sawtooth', from: 85, to: 55, seconds: 0.7, gain: 0.14 });
      tone({ type: 'sawtooth', from: 127, to: 82, seconds: 0.7, gain: 0.08, delay: 0.05 });
    },
    /** The player taking a bite: a dull thud. */
    hurt() {
      tone({ type: 'sine', from: 130, to: 60, seconds: 0.2, gain: 0.3 });
      noise({ seconds: 0.12, gain: 0.18, filterFreq: 300, type: 'lowpass' });
    },
    /** A node gathered: a bright two-note chime, wood on metal. */
    gather() {
      tone({ type: 'triangle', from: 660, to: 660, seconds: 0.09, gain: 0.16 });
      tone({ type: 'triangle', from: 990, to: 990, seconds: 0.14, gain: 0.16, delay: 0.08 });
    },
    /** Something built: a thunk, then a rising wooden knock. */
    build() {
      noise({ seconds: 0.1, gain: 0.3, filterFreq: 500, type: 'lowpass' });
      tone({ type: 'triangle', from: 220, to: 440, seconds: 0.16, gain: 0.18, delay: 0.08 });
    },
    /** A berry eaten: a soft pop. */
    eat() {
      tone({ type: 'sine', from: 500, to: 760, seconds: 0.1, gain: 0.16 });
    },
    /** Bolts crafted: three quick metallic ticks. */
    craft() {
      tone({ type: 'square', from: 1200, to: 1200, seconds: 0.04, gain: 0.1 });
      tone({ type: 'square', from: 1500, to: 1500, seconds: 0.04, gain: 0.1, delay: 0.07 });
      tone({ type: 'square', from: 1800, to: 1800, seconds: 0.05, gain: 0.1, delay: 0.14 });
    },
    /** A snare snapping shut. */
    snare() {
      noise({ seconds: 0.12, gain: 0.4, filterFreq: 3000, type: 'highpass' });
      tone({ type: 'square', from: 300, to: 90, seconds: 0.15, gain: 0.2, delay: 0.02 });
    },
    /** Dawn breaking: a warm rising fifth, the night is over. */
    dawn() {
      tone({ type: 'triangle', from: 392, to: 392, seconds: 0.5, gain: 0.14 });
      tone({ type: 'triangle', from: 587, to: 587, seconds: 0.7, gain: 0.14, delay: 0.25 });
    },
    /** Night falling: a low descending minor note. */
    dusk() {
      tone({ type: 'triangle', from: 330, to: 220, seconds: 0.8, gain: 0.14 });
      tone({ type: 'triangle', from: 247, to: 165, seconds: 0.9, gain: 0.1, delay: 0.15 });
    },
    /** The player dying: a long low fall. */
    death() {
      tone({ type: 'sawtooth', from: 160, to: 30, seconds: 1.2, gain: 0.22 });
    },
    /** Surviving all five nights: a small hopeful arpeggio. */
    win() {
      [523, 659, 784, 1047].forEach((freq, i) => {
        tone({ type: 'triangle', from: freq, to: freq, seconds: 0.35, gain: 0.14, delay: i * 0.16 });
      });
    },
    /** A UI click. */
    click() {
      tone({ type: 'sine', from: 800, to: 700, seconds: 0.05, gain: 0.08 });
    },
  };

  /** A soft looping campfire crackle, started when a fire is lit nearby. */
  function startCrackle() {
    if (!ensure() || muted || crackleTimer !== null) return;
    crackleTimer = window.setInterval(() => {
      if (muted) return;
      noise({ seconds: 0.06, gain: 0.05 + Math.random() * 0.08, filterFreq: 900 + Math.random() * 1200 });
    }, 140);
  }

  function stopCrackle() {
    if (crackleTimer !== null) {
      window.clearInterval(crackleTimer);
      crackleTimer = null;
    }
  }

  return {
    unlock: ensure,
    sounds,
    startCrackle,
    stopCrackle,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
