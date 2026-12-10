// BLEEPS: double-click an empty bar or click New Block to start from scratch.
// Load after sketch.js and editorModal.js.
(() => {
  'use strict';
  document.addEventListener('DOMContentLoaded', () => {
    const sequencer = document.getElementById('sequencer');
    if (!sequencer) return;

    function newBlock(slot) {
      if (!slot || slot.querySelector('.code-block')) return;
      const block = document.createElement('div');
      block.className = 'code-block';
      block.draggable = true;
      block.dataset.block = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      block.dataset.code = '';
      block.dataset.pendingNew = 'true';
      const heading = document.createElement('h3');
      heading.textContent = 'Untitled Block';
      const preview = document.createElement('pre');
      preview.textContent = '';
      const edit = document.createElement('button');
      edit.type = 'button'; edit.draggable = false;
      edit.className = 'edit-block'; edit.textContent = 'Edit';
      const remove = document.createElement('button');
      remove.type = 'button'; remove.draggable = false;
      remove.className = 'remove-block'; remove.textContent = 'Remove';
      block.append(heading, preview, edit, remove);
      slot.replaceChildren(block);
      if (typeof syncWaveformButtons === 'function') syncWaveformButtons(slot.closest('.bar'));
      openEditor(block);
    }

    function ensureButtons() {
      sequencer.querySelectorAll('.block-slot').forEach(slot => {
        if (slot.querySelector('.code-block') || slot.querySelector('.create-block-button')) return;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'create-block-button';
        button.textContent = '+ New Block';
        button.setAttribute('aria-label', 'Create a blank code block in this bar');
        slot.appendChild(button);
      });
    }
    sequencer.addEventListener('dblclick', event => {
      if (!(event.target instanceof Element)) return;
      const slot = event.target.closest('.block-slot');
      if (slot && !slot.querySelector('.code-block')) {
        event.preventDefault();
        newBlock(slot);
      }
    });
    sequencer.addEventListener('click', event => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest('.create-block-button');
      if (button) newBlock(button.closest('.block-slot'));
    });
    // sketch.js regenerates slots when the segment count changes.
    const observer = new MutationObserver(ensureButtons);
    observer.observe(sequencer, {childList: true, subtree: true});
    ensureButtons();
  });
})();
