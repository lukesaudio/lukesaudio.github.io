// BLEEPS: modal editor with editable block names and unsaved-change protection.
// Load after sketch.js. Keeps existing CodeMirror, Save and Save as New handlers.
(() => {
  'use strict';
  if (typeof openEditor !== 'function' || typeof closeEditor !== 'function') {
    console.error('BLEEPS: editorModal.js must load after sketch.js.');
    return;
  }
  const originalOpen = openEditor;
  const originalClose = closeEditor;
  let editor = null;
  let warning = null;
  let nameInput = null;
  let lastTrigger = null;
  let bypass = false;
  let saveAsNew = false;

  const currentBlock = () => typeof editingBlock !== 'undefined' ? editingBlock : null;
  const savedName = block => block?.querySelector('h3')?.textContent || '';
  const savedCode = block => block?.dataset.code ?? block?.querySelector('pre')?.textContent ?? '';
  const dirty = () => {
    const block = currentBlock();
    return !!block && (
      block.dataset.pendingNew === 'true' ||
      codeMirror.getValue() !== savedCode(block) ||
      nameInput.value.trim() !== savedName(block)
    );
  };

  function discardPendingBlock() {
    const block = currentBlock();
    if (block?.dataset.pendingNew !== 'true') return;
    const slot = block.closest('.block-slot');
    block.remove();
    if (slot && typeof restorePlaceholder === 'function') restorePlaceholder(slot);
    if (slot) {
      const bar = slot.closest('.bar');
      if (bar && typeof syncWaveformButtons === 'function') syncWaveformButtons(bar);
    }
  }

  function finishClose({discard = false} = {}) {
    if (discard || saveAsNew) discardPendingBlock();
    bypass = true;
    if (warning?.open) warning.close();
    if (editor?.open) editor.close();
    originalClose();
    bypass = false;
    saveAsNew = false;
    if (lastTrigger?.isConnected) lastTrigger.focus();
  }

  closeEditor = function () {
    if (!bypass && !saveAsNew && dirty()) {
      if (warning && !warning.open) warning.showModal();
      return;
    }
    finishClose();
  };

  openEditor = function (block) {
    if (!block) return;
    lastTrigger = block.querySelector('.edit-block');
    // The original editor scrolls into view, which is unnecessary for a modal.
    const originalScroll = editor?.scrollIntoView;
    if (editor) editor.scrollIntoView = () => {};
    try { originalOpen(block); }
    finally { if (editor) editor.scrollIntoView = originalScroll; }
    nameInput.value = savedName(block);
    if (editor && !editor.open) editor.showModal();
    requestAnimationFrame(() => { codeMirror.refresh(); codeMirror.focus(); });
  };

  document.addEventListener('DOMContentLoaded', () => {
    editor = document.getElementById('editor-panel');
    if (!(editor instanceof HTMLDialogElement)) {
      console.error('BLEEPS: #editor-panel must be a dialog.');
      return;
    }
    // Keep modal outside the tabpanel so native showModal works in either workspace.
    document.body.appendChild(editor);
    nameInput = document.getElementById('block-name');
    if (!nameInput) {
      console.error('BLEEPS: missing #block-name field.');
      return;
    }

    warning = document.createElement('dialog');
    warning.className = 'unsaved-dialog';
    warning.setAttribute('aria-labelledby', 'unsaved-title');
    const title = document.createElement('h2');
    title.id = 'unsaved-title';
    title.textContent = 'Save your changes?';
    const text = document.createElement('p');
    text.textContent = 'The block name or code has changed. What would you like to do?';
    const actions = document.createElement('div');
    actions.className = 'unsaved-actions';
    const button = (label, fn) => {
      const element = document.createElement('button');
      element.type = 'button';
      element.textContent = label;
      element.addEventListener('click', fn);
      actions.appendChild(element);
    };
    button('Save Changes', () => {
      warning.close();
      document.getElementById('save-code').click();
    });
    button('Discard Changes', () => finishClose({discard: true}));
    button('Keep Editing', () => {
      warning.close();
      requestAnimationFrame(() => codeMirror.focus());
    });
    warning.append(title, text, actions);
    document.body.appendChild(warning);

    // Capture occurs before sketch.js's existing Save Changes listener.
    document.getElementById('save-code').addEventListener('click', event => {
      const block = currentBlock();
      if (!block) return;
      const name = nameInput.value.trim();
      if (!name) {
        event.stopImmediatePropagation();
        nameInput.setCustomValidity('Please name your block.');
        nameInput.reportValidity();
        nameInput.focus();
        return;
      }
      nameInput.setCustomValidity('');
      block.querySelector('h3').textContent = name;
      block.dataset.pendingNew = 'false';
    }, {capture: true});
    nameInput.addEventListener('input', () => nameInput.setCustomValidity(''));

    // Save as New Block already asks for a library name in sketch.js.
    // When its prompt is accepted, its closeEditor call should not warn.
    document.getElementById('save-new-block').addEventListener('click', () => {
      saveAsNew = true;
      queueMicrotask(() => { saveAsNew = false; });
    }, {capture: true});

    editor.addEventListener('cancel', event => {
      event.preventDefault();
      closeEditor();
    });
    warning.addEventListener('cancel', event => {
      event.preventDefault();
      warning.close();
      requestAnimationFrame(() => codeMirror.focus());
    });
    // Outside clicks intentionally do not dismiss the modal.
  });
})();
