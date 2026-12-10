// Words to Sounds: additional beginner-friendly reusable code blocks.
// Load after sketch.js. Blocks are added to the existing library and
// automatically work with its delegated drag-and-drop handler.
(() => {
    'use strict';

    const examples = [
        {
            id: 'adaptive-pulse',
            title: 'Adaptive Pulse',
            concept: 'Loops + built-in variables',
            description: 'One note per notated beat, whatever the time signature.',
            code: `for (let i = 0; i < numberOfBeatsInBar; i++) {
    playNote(440, durationOfOneBeat);
}`
        },
        {
            id: 'rising-pattern',
            title: 'Rising Pattern',
            concept: 'Variables + arithmetic',
            description: 'Change the starting pitch or increase to reshape a pattern.',
            code: `let startingPitch = 220;
let pitchIncrease = 40;
for (let i = 0; i < numberOfBeatsInBar; i++) {
    playNote(startingPitch + i * pitchIncrease, durationOfOneBeat);
}`
        },
        {
            id: 'bar-position',
            title: 'Where Am I?',
            concept: 'Context-dependent behaviour',
            description: 'The same block changes pitch depending on its bar position.',
            code: `let pitch = 220 + currentBarNumber * 110;
playNote(pitch, barDurationInBeats);`
        },
        {
            id: 'whole-bar',
            title: 'One Long Sound',
            concept: 'Constants + adaptation',
            description: 'One note stretches to fill the entire bar.',
            code: `let pitch = 330;
playNote(pitch, barDurationInBeats);`
        },
        {
            id: 'surprise-pattern',
            title: 'Surprise Pattern',
            concept: 'Randomness + repetition',
            description: 'A new set of pitches on every repetition.',
            code: `let lowestPitch = 220;
let highestPitch = 660;
for (let i = 0; i < numberOfBeatsInBar; i++) {
    playNote(random(lowestPitch, highestPitch), durationOfOneBeat);
}`
        }
    ];

    document.addEventListener('DOMContentLoaded', () => {
        const library = document.getElementById('block-library');
        if (!library) {
            console.error('Starter blocks: #block-library not found.');
            return;
        }
        for (const example of examples) {
            if (library.querySelector(`[data-block="${example.id}"]`)) continue;
            const block = document.createElement('div');
            block.className = 'code-block';
            block.draggable = true;
            block.dataset.block = example.id;
            block.title = example.description;

            const heading = document.createElement('h3');
            heading.textContent = example.title;
            const preview = document.createElement('pre');
            preview.textContent = example.code;
            block.append(heading, preview);
            library.appendChild(block);
        }
    });
})();
