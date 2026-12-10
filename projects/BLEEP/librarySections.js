// Words to Sounds: collapsible Code Block Library sections.
// Load after sketch.js and starterBlocks.js.
// No changes to existing drag-and-drop or Save as New Block code required.
(() => {
    'use strict';

    document.addEventListener('DOMContentLoaded', () => {
        const library = document.getElementById('block-library');
        if (!library) return;

        const categories = [
            { id: 'getting-started', label: 'Getting Started', open: true },
            { id: 'building-blocks', label: 'Building Blocks', open: false },
            { id: 'my-creations', label: 'My Creations', open: false }
        ];
        const starterIds = new Set(['note', 'melody', 'random']);
        const panels = new Map();

        // The existing library remains the parent of all three sections.
        // Moving DOM nodes retains their draggable behaviour and saved code.
        for (const category of categories) {
            const details = document.createElement('details');
            details.className = 'library-section';
            details.open = category.open;
            details.dataset.section = category.id;

            const summary = document.createElement('summary');
            summary.textContent = category.label;
            const contents = document.createElement('div');
            contents.className = 'library-section-content';
            details.append(summary, contents);
            library.appendChild(details);
            panels.set(category.id, { details, contents });
        }

        function categoryFor(block) {
            const id = block.dataset.block || '';
            if (id.startsWith('custom-')) return 'my-creations';
            if (starterIds.has(id)) return 'getting-started';
            return 'building-blocks';
        }

        function sortBlocks() {
            // Include blocks already inside a section, if an existing
            // block's category is changed by another part of the app.
            const blocks = [...library.querySelectorAll('.code-block')];
            for (const block of blocks) {
                const category = categoryFor(block);
                const panel = panels.get(category);
                if (block.parentElement !== panel.contents) {
                    panel.contents.appendChild(block);
                    if (category === 'my-creations') panel.details.open = true;
                }
            }
        }

        sortBlocks();

        // sketch.js appends student-created blocks directly to #block-library.
        // Watch for those additions and place them in My Creations.
        const observer = new MutationObserver(records => {
            if (records.some(record => [...record.addedNodes].some(node =>
                node.nodeType === 1 && node.classList.contains('code-block')))) {
                sortBlocks();
            }
        });
        observer.observe(library, { childList: true });
    });
})();
