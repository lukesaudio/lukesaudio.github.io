    // Words to Sounds: click-to-insert environment constants for CodeMirror 5.
// Load after sketch.js. Requires #environment-variables inside #editor-panel.
(() => {
    'use strict';

    const DEFINITIONS = [
        ['numberOfBeatsInBar', 'Number of beats shown by this bar\'s time signature'],
        ['durationOfOneBeat', 'Length of one notated beat in quarter-note units'],
        ['barDurationInBeats', 'Total length of this bar in quarter-note units'],
        ['currentBarNumber', 'Position of this bar, starting at 1'],
        ['totalNumberOfBars', 'Number of visible bars'],
        ['tempoInBeatsPerMinute', 'Current tempo (BPM)']
    ];

    const $ = id => document.getElementById(id);
    let lastCursor = null;

    function valuesForEditedBlock() {
        if (typeof editingBlock === 'undefined' || !editingBlock || !editingBlock.isConnected) {
            return null;
        }
        const bar = editingBlock.closest('.bar');
        if (!bar) return null;
        const signature = bar.querySelector('.time-signature')?.value || '4/4';
        const [numerator, denominator] = signature.split('/').map(Number);
        const bars = [...document.querySelectorAll('#sequencer .bar')];
        const barNumber = bars.indexOf(bar) + 1;
        if (barNumber < 1 || !numerator || !denominator) return null;
        return {
            numberOfBeatsInBar: numerator,
            durationOfOneBeat: 4 / denominator,
            barDurationInBeats: numerator * 4 / denominator,
            currentBarNumber: barNumber,
            totalNumberOfBars: bars.length,
            tempoInBeatsPerMinute: Number($('tempo')?.value) || 120
        };
    }

    function updateValues() {
        const values = valuesForEditedBlock();
        const panel = $('environment-variables');
        if (!panel) return;
        for (const button of panel.querySelectorAll('[data-constant]')) {
            const name = button.dataset.constant;
            const output = button.querySelector('.constant-value');
            if (output) output.textContent = values ? String(values[name]) : '–';
            button.disabled = !values;
        }
    }

    function insertConstant(name) {
        if (typeof codeMirror === 'undefined' || !codeMirror || !valuesForEditedBlock()) return;
        // The toolbox prevents mouse focus stealing; keyboard activation uses
        // the last editor cursor remembered by the cursorActivity listener.
        const selection = codeMirror.getSelection();
        const cursor = lastCursor || codeMirror.getCursor();
        codeMirror.focus();
        if (selection) {
            codeMirror.replaceSelection(name, 'around');
        } else {
            codeMirror.replaceRange(name, cursor, cursor, '+input');
        }
        const end = selection ? codeMirror.getCursor() : {
            line: cursor.line,
            ch: cursor.ch + name.length
        };
        codeMirror.setCursor(end);
        lastCursor = end;
    }

    document.addEventListener('DOMContentLoaded', () => {
        const panel = $('environment-variables');
        const editorPanel = $('editor-panel');
        if (!panel || !editorPanel) {
            console.warn('Code Toolbox: add #environment-variables inside #editor-panel.');
            return;
        }
        for (const [name, description] of DEFINITIONS) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'constant-button';
            button.dataset.constant = name;
            button.title = `${description}. Click to insert.`;
            const label = document.createElement('span');
            label.className = 'constant-name';
            label.textContent = name;
            const value = document.createElement('span');
            value.className = 'constant-value';
            value.textContent = '–';
            button.append(label, value);
            button.addEventListener('mousedown', event => event.preventDefault());
            button.addEventListener('click', () => insertConstant(name));
            panel.appendChild(button);
        }

        // The existing sketch.js creates CodeMirror in DOMContentLoaded.
        if (typeof codeMirror !== 'undefined' && codeMirror) {
            codeMirror.on('cursorActivity', () => {
                lastCursor = codeMirror.getCursor();
            });
        }
        const observer = new MutationObserver(() => {
            if (!editorPanel.classList.contains('hidden')) {
                lastCursor = codeMirror?.getCursor() || null;
                updateValues();
            }
        });
        observer.observe(editorPanel, { attributes: true, attributeFilter: ['class'] });
        $('tempo')?.addEventListener('input', updateValues);
        $('segment-count')?.addEventListener('change', updateValues);
        $('sequencer')?.addEventListener('change', updateValues);
        updateValues();
    });
})();
