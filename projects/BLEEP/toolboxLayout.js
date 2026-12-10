// BLEEPS editor toolbox: two collapsible groups in one scrollable panel.
// Load after codeToolbox.js and codeSnippets.js.
(() => {
  'use strict';
  document.addEventListener('DOMContentLoaded', () => {
    const toolbox = document.querySelector('#editor-panel .code-toolbox');
    const variables = document.getElementById('environment-variables');
    const snippets = document.getElementById('code-snippets');
    if (!toolbox || !variables || !snippets) {
      console.warn('BLEEPS toolbox: expected Code Snippets and Environment Variables were not found.');
      return;
    }
    if (toolbox.querySelector('.toolbox-scroll')) return;

    const style = document.createElement('style');
    style.textContent = `
      #editor-panel .code-toolbox { min-width:0; padding:12px; display:flex; flex-direction:column; height:min(48vh,420px); max-height:min(48vh,420px); overflow:hidden; box-sizing:border-box; }
      #editor-panel .code-toolbox > h3, #editor-panel .code-toolbox > p { display:none; }
      #editor-panel .toolbox-scroll { min-height:0; overflow-y:auto; overflow-x:hidden; overscroll-behavior:contain; scrollbar-width:thin; padding:2px 5px 2px 2px; }
      #editor-panel .toolbox-group { margin:0 0 10px; border:1px solid #555; border-radius:8px; background:#292929; overflow:hidden; }
      #editor-panel .toolbox-group > summary { padding:12px; cursor:pointer; color:#00d4ff; font-size:14px; font-weight:bold; }
      #editor-panel .toolbox-group > summary:hover { background:#363636; }
      #editor-panel .toolbox-group > summary:focus-visible { outline:2px solid #00d4ff; outline-offset:-3px; }
      #editor-panel .toolbox-group .snippet-buttons { padding:0 10px 10px; }
      #editor-panel .toolbox-group #environment-variables { padding:0 10px 10px; }
      #editor-panel .toolbox-group .constant-button { max-width:100%; }
      @media (max-width:750px) { #editor-panel .code-toolbox { max-height:300px; } }
    `;
    document.head.appendChild(style);

    const heading = document.createElement('h3');
    heading.textContent = 'Code Toolbox';
    heading.className = 'toolbox-title';
    heading.style.cssText = 'color:#00d4ff;margin:0 0 10px;flex:0 0 auto';
    const scroll = document.createElement('div');
    scroll.className = 'toolbox-scroll';

    // Reuse the existing snippets <details> so its buttons and listeners survive.
    snippets.classList.add('toolbox-group');
    snippets.open = false;
    const envGroup = document.createElement('details');
    envGroup.className = 'toolbox-group';
    envGroup.open = false;
    const envHeading = document.createElement('summary');
    envHeading.textContent = 'Environment Variables';
    envGroup.append(envHeading, variables);
    scroll.append(snippets, envGroup);
    toolbox.append(heading, scroll);

    // Match the toolbox outer height to the rendered CodeMirror window.
    // This keeps the right panel aligned even when the modal is resized.
    const editor = document.getElementById('editor-panel');
    function syncHeight() {
      if (!editor?.open) return;
      const codeWindow = editor.querySelector('.CodeMirror');
      if (!codeWindow) return;
      const height = Math.round(codeWindow.getBoundingClientRect().height);
      if (height > 0) {
        toolbox.style.height = `${height}px`;
        toolbox.style.maxHeight = `${height}px`;
      }
    }
    if (typeof ResizeObserver !== 'undefined') {
      const codeWindow = editor?.querySelector('.CodeMirror');
      if (codeWindow) new ResizeObserver(syncHeight).observe(codeWindow);
    }
    if (editor) new MutationObserver(syncHeight).observe(editor, {
      attributes: true, attributeFilter: ['open']
    });
    window.addEventListener('resize', syncHeight);
    syncHeight();
  });
})();
