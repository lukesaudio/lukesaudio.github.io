// BLEEPS Visualise workspace: square artwork on the left, patcher on the right.
// Load AFTER visualLab.js. No changes to the sequencer or audio engine.
(() => {
  'use strict';
  document.addEventListener('DOMContentLoaded', () => {
    // visualLab.js creates its patcher during DOMContentLoaded. Run after it.
    setTimeout(() => {
      const panel = document.getElementById('visual-lab');
      const host = document.getElementById('visual-canvas');
      const visualPanel = document.getElementById('visual-panel');
      const toggle = document.querySelector('.visual-toggle-control');
      const patcherDetails = panel?.querySelector('.patcher-details');
      const patcher = panel?.querySelector('.visual-patcher');
      const controls = panel?.querySelector('.visual-controls');
      if (!panel || !host || !visualPanel || !patcher) {
        console.error('BLEEPS Visual Workspace: visual canvas or patcher not found.');
        return;
      }
      if (panel.querySelector('.visual-workspace-grid')) return;

      const grid = document.createElement('div');
      grid.className = 'visual-workspace-grid';
      const art = document.createElement('section');
      art.className = 'visual-art-panel';
      art.setAttribute('aria-label', 'Visual artwork');
      const settings = document.createElement('section');
      settings.className = 'visual-settings-panel';
      settings.setAttribute('aria-label', 'Visual mapping patcher');

      const artHeading = document.createElement('h3');
      artHeading.textContent = 'Canvas';
      art.appendChild(artHeading);
      if (toggle) art.appendChild(toggle);
      const blendControl = panel.querySelector('.visual-blend-control');
      if (blendControl) art.appendChild(blendControl);
      const baseColourControl = panel.querySelector('.visual-base-colour-control');
      if (baseColourControl) art.appendChild(baseColourControl);
      const rotationControl = panel.querySelector('.visual-canvas-rotation-control');
      if (rotationControl) art.appendChild(rotationControl);
      const modeControl = panel.querySelector('.visual-3d-mode');
      if (modeControl) art.appendChild(modeControl);
      const tiltControls = panel.querySelector('.visual-3d-controls');
      if (tiltControls) art.appendChild(tiltControls);
      art.appendChild(host);

      const settingsHeading = document.createElement('h3');
      settingsHeading.textContent = 'Visual Patcher';
      settings.appendChild(settingsHeading);
      // Existing <details> is retained but kept open and its summary hidden.
      if (patcherDetails) {
        patcherDetails.open = true;
        patcherDetails.classList.add('visual-patcher-always-open');
        settings.appendChild(patcherDetails);
      } else {
        settings.appendChild(patcher);
      }
      // If the current visualLab version keeps its controls outside the patcher,
      // place them above the cables in the settings panel.
      if (controls && !patcher.contains(controls)) settings.insertBefore(controls, settings.firstChild.nextSibling);
      grid.append(art, settings);
      panel.appendChild(grid);

      function resizeArtwork() {
        if (host.hidden) return;
        const size = Math.floor(Math.min(host.clientWidth || 600, 600));
        if (size < 100) return;
        // Find the p5 instance that owns this specific canvas.
        const instance = (window.p5?._instances || []).find(p =>
          p.canvas && host.contains(p.canvas));
        if (instance) {
          if (instance.width !== size || instance.height !== size) {
            instance.resizeCanvas(size, size);
          }
          // Existing visualLab windowResized used a 260px height. Override it
          // for this canvas so tab switching and window resizing remain square.
          instance.windowResized = () => resizeArtwork();
        } else {
          // Temporary layout until p5 has initialised.
          const canvas = host.querySelector('canvas');
          if (canvas) {
            canvas.style.width = `${size}px`;
            canvas.style.height = `${size}px`;
          }
        }
      }
      const observer = typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => requestAnimationFrame(resizeArtwork)) : null;
      if (observer) observer.observe(host);
      window.addEventListener('resize', resizeArtwork);
      const workspace = document.getElementById('workspace-visualise');
      if (workspace) new MutationObserver(() => {
        if (!workspace.hidden) requestAnimationFrame(resizeArtwork);
      }).observe(workspace, {attributes:true, attributeFilter:['hidden']});
      document.getElementById('visual-toggle')?.addEventListener('change', () => {
        requestAnimationFrame(resizeArtwork);
      });
      requestAnimationFrame(() => requestAnimationFrame(() => {
        resizeArtwork();
        window.dispatchEvent(new Event('resize'));
      }));
    }, 0);
  });
})();
