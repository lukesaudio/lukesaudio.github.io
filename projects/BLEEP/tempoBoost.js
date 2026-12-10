// BLEEPS fast-tempo option (40-600 BPM).
// Load after audioEngine.js. The existing engine caps its own tempo to 200;
// this enhancement reapplies the user's chosen BPM after that handler.
(() => {
  'use strict';
  document.addEventListener('DOMContentLoaded', () => {
    const slider=document.getElementById('tempo');
    const readout=document.getElementById('tempo-value');
    const play=document.getElementById('play-sequence');
    if (!slider || !play || typeof Tone === 'undefined') return;
    slider.min='40';slider.max='600';slider.step='1';
    slider.title='Tempo from 40 to 600 BPM';
    function applyTempo(){
      const bpm=Math.max(40,Math.min(600,Number(slider.value)||120));
      if(readout)readout.textContent=String(bpm);
      if(Tone.Transport.state==='started') Tone.Transport.bpm.value=bpm;
    }
    // Runs after the audio engine's existing input listener.
    slider.addEventListener('input',applyTempo);
    // Audio engine sets BPM to <=200 inside its async Play function.
    // A short retry during startup restores the requested fast BPM.
    let pending=null;
    play.addEventListener('click',()=>{
      if(pending)clearInterval(pending);
      let attempts=0;
      pending=setInterval(()=>{
        attempts++;
        if(Tone.Transport.state==='started'){
          applyTempo();clearInterval(pending);pending=null;
        } else if(attempts>=30){clearInterval(pending);pending=null;}
      },40);
    });
    applyTempo();
  });
})();
