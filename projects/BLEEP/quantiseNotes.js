// BLEEPS - optional per-bar 12-tone equal temperament pitch quantisation.
// Load after Tone.js and audioEngine.js. Does not alter students' code.
// The transport tracker follows the same sixteenth-note bar grid as audioEngine.js.
(() => {
  'use strict';
  const quantise = frequency => 440 * Math.pow(2, Math.round(12 * Math.log2(frequency / 440)) / 12);
  const saved = Array(8).fill(false);
  let tick = 0;
  let activeBar = 0;
  const bars = () => [...document.querySelectorAll('#sequencer .bar')];
  const tickLengths = () => bars().map(bar => {
    const [n,d] = (bar.querySelector('.time-signature')?.value || '4/4').split('/').map(Number);
    return n * 16 / d;
  });
  function barAtTick(currentTick) {
    const lengths = tickLengths();
    const total = lengths.reduce((a,b) => a+b, 0);
    if (!total) return 0;
    let position = currentTick % total;
    for (let i=0;i<lengths.length;i++) {
      if (position < lengths[i]) return i;
      position -= lengths[i];
    }
    return 0;
  }
  function ensureControls() {
    bars().forEach((bar,index) => {
      bar.dataset.quantise = String(saved[index]);
      if (bar.querySelector('.bar-quantise')) return;
      const modifiers = bar.querySelector('.bar-modifiers');
      if (!modifiers) return;
      const label = document.createElement('label');
      label.className = 'quantise-label';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.className = 'bar-quantise';
      input.checked = saved[index];
      input.setAttribute('aria-label', `Quantise bar ${index+1} to 12-tone equal temperament`);
      input.addEventListener('change', () => {
        saved[index] = input.checked;
        bar.dataset.quantise = String(input.checked);
      });
      const text = document.createElement('span');
      text.textContent = 'Quantise notes';
      label.append(input,text);
      modifiers.append(label);
    });
  }
  document.addEventListener('DOMContentLoaded', () => {
    if (typeof Tone === 'undefined' || !Tone.PolySynth) return;
    const sequencer = document.getElementById('sequencer');
    if (!sequencer) return;
    const style = document.createElement('style');
    style.textContent = `.quantise-label{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#ddd;cursor:pointer;white-space:nowrap}.quantise-label input{accent-color:#00d4ff}`;
    document.head.append(style);
    const observer = new MutationObserver(ensureControls);
    observer.observe(sequencer, {childList:true,subtree:true});
    ensureControls();

    // Register before the engine's playback callback is created on Play.
    // This advances the active bar on the same 16th-note clock as the engine.
    Tone.Transport.scheduleRepeat(() => {
      activeBar = barAtTick(tick);
      tick++;
    }, '16n', 0);
    document.getElementById('stop-sequence')?.addEventListener('click', () => {
      tick = 0; activeBar = 0;
    });
    document.getElementById('play-sequence')?.addEventListener('click', () => {
      if (Tone.Transport.state !== 'started') { tick = 0; activeBar = 0; }
    });

    const original = Tone.PolySynth.prototype.triggerAttackRelease;
    Tone.PolySynth.prototype.triggerAttackRelease = function (frequency, duration, time, velocity) {
      const bar = bars()[activeBar];
      if (bar?.dataset.quantise === 'true') {
        if (typeof frequency === 'number' && Number.isFinite(frequency) && frequency > 0) {
          frequency = quantise(frequency);
        } else if (Array.isArray(frequency)) {
          frequency = frequency.map(f => typeof f === 'number' && f > 0 ? quantise(f) : f);
        }
      }
      return original.call(this,frequency,duration,time,velocity);
    };
  });
})();
