// BLEEPS: beginner-friendly code templates for the existing CodeMirror toolbox.
// Load after sketch.js and codeToolbox.js. No HTML or audio engine changes needed.
// Templates deliberately use syntax supported by the current BLEEPS interpreter.
(() => {
  'use strict';
  const snippets = [
    {
      title: 'Play a Note',
      hint: 'Change the pitch or length of a sound.',
      code: `let frequency = 440;
let durationInBeats = 1;
playNote(frequency, durationInBeats);`,
      highlight: '440'
    },
    {
      title: 'Fill a Bar',
      hint: 'Make a sound fit any time signature.',
      code: `let frequency = 440;
let durationInBeats = barDurationInBeats;
playNote(frequency, durationInBeats);`,
      highlight: '440'
    },
    {
      title: 'Repeat a Note',
      hint: 'Repeat once per beat in the current bar.',
      code: `let frequency = 440;
let durationInBeats = durationOfOneBeat;
for (let i = 0; i < numberOfBeatsInBar; i++) {
    playNote(frequency, durationInBeats);
}`, 
      highlight: '440'
    },
    {
      title: 'Create a Pattern',
      hint: 'Use a loop counter to change each pitch.',
      code: `let startingFrequency = 220;
let frequencyIncrease = 50;
let durationInBeats = durationOfOneBeat;
for (let i = 0; i < numberOfBeatsInBar; i++) {
    playNote(startingFrequency + i * frequencyIncrease, durationInBeats);
}`,
      highlight: '220'
    },
    {
      title: 'Random Sounds',
      hint: 'Choose a different pitch on each beat.',
      code: `let minimumFrequency = 220;
let maximumFrequency = 880;
let durationInBeats = durationOfOneBeat;
for (let i = 0; i < numberOfBeatsInBar; i++) {
    playNote(random(minimumFrequency, maximumFrequency), durationInBeats);
}`,
      highlight: '220'
    },
    {
      title: 'Change the Rhythm',
      hint: 'Experiment with short and long notes.',
      code: `let frequency = 440;
let shortDuration = barDurationInBeats / 8;
let longDuration = barDurationInBeats / 4;
playNote(frequency, shortDuration);
playNote(frequency, shortDuration);
playNote(frequency, longDuration);
playNote(frequency, longDuration);
playNote(frequency, longDuration);`,
      highlight: '440'
    }
  ];

  document.addEventListener('DOMContentLoaded', () => {
    const env = document.getElementById('environment-variables');
    if (!env || typeof codeMirror === 'undefined' || !codeMirror) {
      console.warn('BLEEPS snippets: CodeMirror or environment toolbox unavailable.');
      return;
    }
    if (document.getElementById('code-snippets')) return;

    const css = document.createElement('style');
    css.textContent = `
      #code-snippets { margin-bottom: 14px; border: 1px solid #5b5b5b; border-radius: 8px; }
      #code-snippets summary { padding: 11px; color: #00d4ff; font-weight: bold; cursor: pointer; }
      .snippet-buttons { display: grid; gap: 7px; padding: 0 9px 10px; }
      .snippet-button { width: 100%; display: grid; gap: 4px; text-align: left; padding: 9px;
        border: 1px solid #606060; border-radius: 6px; background: #202020; color: white; cursor: pointer; }
      .snippet-button:hover, .snippet-button:focus-visible { border-color: #00d4ff; }
      .snippet-button strong { color: #00d4ff; font-size: 13px; }
      .snippet-button small { color: #d2d2d2; line-height: 1.35; }
    `;
    document.head.appendChild(css);

    const details = document.createElement('details');
    details.id = 'code-snippets';
    details.open = true;
    const summary = document.createElement('summary');
    summary.textContent = 'Code Snippets';
    const list = document.createElement('div');
    list.className = 'snippet-buttons';
    details.append(summary, list);
    env.before(details);

    // Keep track of the editor selection while students click a toolbox button.
    let lastFrom = codeMirror.getCursor('from');
    let lastTo = codeMirror.getCursor('to');
    codeMirror.on('cursorActivity', () => {
      lastFrom = codeMirror.getCursor('from');
      lastTo = codeMirror.getCursor('to');
    });

    for (const snippet of snippets) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'snippet-button';
      button.title = 'Insert this editable template into the code editor';
      const title = document.createElement('strong');
      title.textContent = snippet.title;
      const hint = document.createElement('small');
      hint.textContent = snippet.hint;
      button.append(title, hint);
      // Prevent pointer activation from moving focus out of CodeMirror.
      button.addEventListener('mousedown', event => event.preventDefault());
      button.addEventListener('click', () => {
        const from = lastFrom || codeMirror.getCursor('from');
        const to = lastTo || codeMirror.getCursor('to');
        const existing = codeMirror.getValue();
        const atEnd = from.line === codeMirror.lastLine() &&
          from.ch === codeMirror.getLine(from.line).length;
        const prefix = !codeMirror.somethingSelected() && atEnd && existing.trim() ? '\n\n' : '';
        const inserted = prefix + snippet.code;
        codeMirror.replaceRange(inserted, from, to, '+input');
        const startIndex = codeMirror.indexFromPos(from) + prefix.length;
        const highlightIndex = snippet.code.indexOf(snippet.highlight);
        if (highlightIndex >= 0) {
          const begin = codeMirror.posFromIndex(startIndex + highlightIndex);
          const end = codeMirror.posFromIndex(startIndex + highlightIndex + snippet.highlight.length);
          codeMirror.setSelection(begin, end);
        } else {
          codeMirror.setCursor(codeMirror.posFromIndex(startIndex + snippet.code.length));
        }
        codeMirror.focus();
      });
      list.appendChild(button);
    }
  });
})();
