// Words to Sounds: dynamic sequencer, draggable blocks, and CodeMirror editing.
// Requires the existing HTML IDs: sequencer, segment-count, block-library,
// editor-panel, code-editor, editing-block-name, save-code,
// save-new-block, cancel-code. Requires p5.js and CodeMirror loaded first.

function setup() {
    noCanvas();
}

let draggedBlock = null;
let sourceSlot = null;
let codeMirror = null;
let editingBlock = null;

function restorePlaceholder(slot) {
    if (slot && !slot.querySelector('.code-block')) {
        slot.innerHTML = '<span>Drop code here</span>';
    }
}

function closeEditor() {
    editingBlock = null;
    document.getElementById('editor-panel').classList.add('hidden');
}

function openEditor(block) {
    if (!block || !codeMirror) return;
    editingBlock = block;
    document.getElementById('editing-block-name').textContent =
        block.querySelector('h3').textContent;
    codeMirror.setValue(block.dataset.code ?? block.querySelector('pre').textContent);
    const panel = document.getElementById('editor-panel');
    panel.classList.remove('hidden');
    requestAnimationFrame(() => {
        codeMirror.refresh();
        codeMirror.focus();
    });
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}


// Waveform buttons use small inline SVG icons, with accessible text labels.
const WAVE_PATHS = {
    sine: 'M2 14 C8 2 14 2 20 14 S32 26 38 14 S50 2 56 14',
    square: 'M2 24 V5 H20 V24 H38 V5 H56',
    triangle: 'M2 24 L15 5 L29 24 L43 5 L56 24',
    sawtooth: 'M2 24 L20 5 V24 L38 5 V24 L56 5'
};

function makeWaveformButtons(bar) {
    const group = document.createElement('div');
    group.className = 'waveform-choices';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Waveform for this bar');
    for (const wave of Object.keys(WAVE_PATHS)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.draggable = false;
        button.className = 'waveform-button';
        button.dataset.wave = wave;
        button.title = wave === 'sawtooth' ? 'Sawtooth' : wave;
        button.setAttribute('aria-label', `${wave} waveform`);
        button.innerHTML = `<svg viewBox="0 0 58 30" width="42" height="24" aria-hidden="true" focusable="false"><path d="${WAVE_PATHS[wave]}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
        group.appendChild(button);
    }
    return group;
}

function syncWaveformButtons(bar) {
    if (!bar) return;
    const selected = bar.dataset.waveform || 'sine';
    bar.querySelectorAll('.waveform-button').forEach(button => {
        button.disabled = false;
        button.setAttribute('aria-pressed', String(button.dataset.wave === selected));
    });
}

document.addEventListener('DOMContentLoaded', () => {
    const sequencer = document.getElementById('sequencer');
    const segmentCount = document.getElementById('segment-count');
    const library = document.getElementById('block-library');
    const textarea = document.getElementById('code-editor');
    const required = [sequencer, segmentCount, library, textarea,
        document.getElementById('editor-panel'),
        document.getElementById('save-code'),
        document.getElementById('save-new-block'),
        document.getElementById('cancel-code')];
    if (required.some(element => !element) || typeof CodeMirror === 'undefined') {
        console.error('Words to Sounds: missing required HTML element or CodeMirror library.');
        return;
    }

    codeMirror = CodeMirror.fromTextArea(textarea, {
        mode: 'javascript', lineNumbers: true, indentUnit: 4,
        tabSize: 4, theme: 'default'
    });

    // Retain all eight positions in memory when the visible count is reduced.
    // This also preserves edited code when students change segment count.
    const savedBlocks = Array(8).fill(null);
    const savedSignatures = Array(8).fill('4/4');
    const savedWaveforms = Array(8).fill('sine');
    const savedSpeeds = Array(8).fill('1');
    const savedPitches = Array(8).fill('1');

    function createSegments(count) {
        const safeCount = Math.max(1, Math.min(8, Math.trunc(Number(count) || 4)));
        sequencer.querySelectorAll('.bar').forEach((bar, index) => {
            savedBlocks[index] = bar.querySelector('.block-slot .code-block');
            savedSignatures[index] = bar.querySelector('.time-signature')?.value || savedSignatures[index];
            savedWaveforms[index] = bar.dataset.waveform || savedWaveforms[index];
            savedSpeeds[index] = bar.dataset.speed || savedSpeeds[index];
            savedPitches[index] = bar.dataset.pitchMultiplier || savedPitches[index];
        });
        sequencer.replaceChildren();
        for (let index = 0; index < safeCount; index++) {
            const bar = document.createElement('div');
            bar.className = 'bar';
            bar.id = `bar${index + 1}`;
            bar.dataset.waveform = savedWaveforms[index];
            bar.dataset.speed = savedSpeeds[index];
            bar.dataset.pitchMultiplier = savedPitches[index];
            const title = document.createElement('h2');
            title.textContent = `Bar ${index + 1}`;
            const signature = document.createElement('select');
            signature.className = 'time-signature';
            signature.setAttribute('aria-label', `Time signature for bar ${index + 1}`);
            for (const value of ['3/4', '4/4', '5/4', '6/8', '7/8', '9/8', '11/8', '13/8']) {
                const option = document.createElement('option');
                option.value = option.textContent = value;
                signature.appendChild(option);
            }
            signature.value = savedSignatures[index];
            const slot = document.createElement('div');
            slot.className = 'block-slot';
            slot.dataset.index = String(index);
            if (savedBlocks[index]) slot.appendChild(savedBlocks[index]);
            else restorePlaceholder(slot);
            const modifiers = document.createElement('div');
            modifiers.className = 'bar-modifiers';
            modifiers.append(signature, makeWaveformButtons(bar));
            function makeModifier(labelText, className, options, current) {
                const label = document.createElement('label');
                label.className = 'transform-label';
                label.textContent = labelText + ': ';
                const select = document.createElement('select');
                select.className = className;
                select.setAttribute('aria-label', `${labelText} for bar ${index + 1}`);
                for (const [value, text] of options) {
                    const option = document.createElement('option');
                    option.value = value;
                    option.textContent = text;
                    select.appendChild(option);
                }
                select.value = current;
                label.appendChild(select);
                return label;
            }
            modifiers.append(
                makeModifier('Speed', 'bar-speed', [
                    ['0.5', 'Half Speed'], ['1', 'Normal'], ['2', 'Double Speed']
                ], bar.dataset.speed),
                makeModifier('Pitch', 'bar-pitch', [
                    ['0.5', 'Octave Down'], ['1', 'Original'], ['2', 'Octave Up']
                ], bar.dataset.pitchMultiplier)
            );
            bar.append(title, modifiers, slot);
            sequencer.appendChild(bar);
            // Older blocks may still contain the previous embedded controls.
            slot.querySelector('.waveform-choices')?.remove();
            syncWaveformButtons(bar);
        }
        segmentCount.value = String(safeCount);
    }

    sequencer.addEventListener('change', event => {
        if (!(event.target instanceof Element)) return;
        const bar = event.target.closest('.bar');
        if (!bar) return;
        const index = Number(bar.querySelector('.block-slot')?.dataset.index);
        if (event.target.matches('.bar-speed')) {
            bar.dataset.speed = event.target.value;
            savedSpeeds[index] = event.target.value;
        }
        if (event.target.matches('.bar-pitch')) {
            bar.dataset.pitchMultiplier = event.target.value;
            savedPitches[index] = event.target.value;
        }
    });

    document.addEventListener('dragstart', event => {
        if (!(event.target instanceof Element)) return;
        // Do not initiate a drag from buttons.
        if (event.target.closest('button')) {
            event.preventDefault();
            return;
        }
        const block = event.target.closest('.code-block');
        if (!block || !event.dataTransfer) return;
        draggedBlock = block;
        sourceSlot = block.closest('.block-slot');
        event.dataTransfer.effectAllowed = sourceSlot ? 'move' : 'copy';
        event.dataTransfer.setData('text/plain', block.dataset.block || 'code-block');
    });

    sequencer.addEventListener('dragover', event => {
        if (!(event.target instanceof Element)) return;
        const slot = event.target.closest('.block-slot');
        if (!slot || !draggedBlock) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = sourceSlot ? 'move' : 'copy';
        slot.classList.add('drag-over');
    });

    sequencer.addEventListener('dragleave', event => {
        if (!(event.target instanceof Element)) return;
        const slot = event.target.closest('.block-slot');
        if (slot && !slot.contains(event.relatedTarget)) {
            slot.classList.remove('drag-over');
        }
    });

    sequencer.addEventListener('drop', event => {
        if (!(event.target instanceof Element)) return;
        const slot = event.target.closest('.block-slot');
        if (!slot || !draggedBlock) return;
        event.preventDefault();
        slot.classList.remove('drag-over');
        if (sourceSlot === slot) return;

        const destinationIndex = Number(slot.dataset.index);
        const previousBlock = slot.querySelector('.code-block');
        if (previousBlock === editingBlock) closeEditor();

        let block;
        if (sourceSlot) {
            block = draggedBlock;
            const originIndex = Number(sourceSlot.dataset.index);
            savedBlocks[originIndex] = null;
            if (editingBlock === block) closeEditor();
        } else {
            block = draggedBlock.cloneNode(true);
            block.dataset.code = block.querySelector('pre').textContent;
            for (const [label, className] of [
                ['Edit', 'edit-block'], ['Remove', 'remove-block']
            ]) {
                const button = document.createElement('button');
                button.type = 'button';
                button.draggable = false;
                button.className = className;
                button.textContent = label;
                block.appendChild(button);
            }
        }
        // Waveform selection lives in the bar header, not inside code.
        block.querySelector('.waveform-choices')?.remove();
        slot.replaceChildren(block);
        savedBlocks[destinationIndex] = block;
        syncWaveformButtons(slot.closest('.bar'));
        if (sourceSlot) {
            restorePlaceholder(sourceSlot);
            syncWaveformButtons(sourceSlot.closest('.bar'));
        }
        draggedBlock = null;
        sourceSlot = null;
    });

    document.addEventListener('dragend', () => {
        draggedBlock = null;
        sourceSlot = null;
        sequencer.querySelectorAll('.block-slot').forEach(slot => {
            slot.classList.remove('drag-over');
        });
    });

    document.addEventListener('click', event => {
        if (!(event.target instanceof Element)) return;
        const waveButton = event.target.closest('.waveform-button');
        if (waveButton) {
            const bar = waveButton.closest('.bar');
            if (!bar) return;
            bar.dataset.waveform = waveButton.dataset.wave;
            savedWaveforms[Number(bar.querySelector('.block-slot').dataset.index)] = waveButton.dataset.wave;
            syncWaveformButtons(bar);
            return;
        }
        const editButton = event.target.closest('.edit-block');
        const removeButton = event.target.closest('.remove-block');
        if (editButton) {
            openEditor(editButton.closest('.code-block'));
        } else if (removeButton) {
            const block = removeButton.closest('.code-block');
            const slot = block.closest('.block-slot');
            if (!slot) return;
            if (editingBlock === block) closeEditor();
            savedBlocks[Number(slot.dataset.index)] = null;
            block.remove();
            restorePlaceholder(slot);
            syncWaveformButtons(slot.closest('.bar'));
        }
    });

    document.getElementById('save-code').addEventListener('click', () => {
        if (!editingBlock) return;
        const newCode = codeMirror.getValue();
        editingBlock.dataset.code = newCode;
        editingBlock.querySelector('pre').textContent = newCode;
        closeEditor();
    });

    document.getElementById('save-new-block').addEventListener('click', () => {
        if (!editingBlock) return;
        const newCode = codeMirror.getValue();
        const name = prompt('Give your new code block a name:', 'My New Sound');
        if (!name || !name.trim()) return;
        const block = document.createElement('div');
        block.className = 'code-block';
        block.draggable = true;
        block.dataset.waveform = editingBlock.dataset.waveform || 'sine';
        block.dataset.block = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const title = document.createElement('h3');
        title.textContent = name.trim();
        const preview = document.createElement('pre');
        preview.textContent = newCode;
        block.append(title, preview);
        library.appendChild(block);
        closeEditor();
    });

    document.getElementById('cancel-code').addEventListener('click', closeEditor);
    segmentCount.addEventListener('change', () => {
        createSegments(segmentCount.value);
    });
    createSegments(segmentCount.value);
});
