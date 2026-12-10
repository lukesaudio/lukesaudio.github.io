// BLEEPS: accessible two-workspace navigation without reinitialising the app.
(() => {
  'use strict';
  document.addEventListener('DOMContentLoaded', () => {
    const tabs = [document.getElementById('tab-compose'), document.getElementById('tab-visualise')];
    const pages = [document.getElementById('workspace-compose'), document.getElementById('workspace-visualise')];
    if (tabs.some(x => !x) || pages.some(x => !x)) return;

    function activate(index, focus = false) {
      tabs.forEach((tab, i) => {
        tab.setAttribute('aria-selected', String(i === index));
        tab.tabIndex = i === index ? 0 : -1;
        pages[i].hidden = i !== index;
      });
      if (focus) tabs[index].focus();
      // p5's windowResized callback recalculates its canvas width.
      // Patch cables also need fresh socket coordinates after revealing the panel.
      if (index === 1) {
        requestAnimationFrame(() => {
          window.dispatchEvent(new Event('resize'));
          requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
        });
      }
    }
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => activate(i));
      tab.addEventListener('keydown', event => {
        let target = null;
        if (event.key === 'ArrowRight') target = (i + 1) % tabs.length;
        if (event.key === 'ArrowLeft') target = (i + tabs.length - 1) % tabs.length;
        if (event.key === 'Home') target = 0;
        if (event.key === 'End') target = tabs.length - 1;
        if (target !== null) { event.preventDefault(); activate(target, true); }
      });
    });
    // The block library is permanently visible; its categories use native details.
    activate(0);
  });
})();
