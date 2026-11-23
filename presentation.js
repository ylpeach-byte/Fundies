const presentation = (() => {
  const root = document.documentElement;
  let fullscreenButton;
  let toggling = false;

  function shell() {
    if (window.parent === window) return null;
    try { return window.parent.staleyShell || null; }
    catch { return null; }
  }

  function active() {
    return Boolean(document.fullscreenElement || root.classList.contains('presentation-view'));
  }

  function sync(isActive, label) {
    if (shell()) root.classList.toggle('presentation-view', isActive);
    if (fullscreenButton) fullscreenButton.textContent = '⛶ ' + label;
  }

  function label() {
    if (document.fullscreenElement) return 'Exit Full Screen';
    if (active()) return 'Exit Presentation View';
    return document.fullscreenEnabled ? 'Full Screen' : 'Presentation View';
  }

  function refresh() {
    const parent = shell();
    if (parent) parent.refreshTool();
    else {
      sync(active(), label());
      window.staleyShell?.refreshTool();
    }
  }

  async function toggle() {
    const parent = shell();
    if (parent) return parent.toggle();
    if (toggling) return;
    toggling = true;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (root.classList.contains('presentation-view')) {
        root.classList.remove('presentation-view');
      } else {
        try {
          if (!document.fullscreenEnabled || !root.requestFullscreen) throw new Error();
          await root.requestFullscreen();
        } catch {
          root.classList.add('presentation-view');
        }
      }
    } finally {
      toggling = false;
      refresh();
    }
  }

  function home() {
    const parent = shell();
    if (parent) parent.home();
    else window.location.assign('./index.html');
  }

  function isCommand(event) {
    return !event.altKey && !event.ctrlKey && !event.metaKey && !event.isComposing &&
      !event.target?.closest?.('input, textarea, select, [contenteditable="true"]');
  }

  function isSelect(event) {
    if (event.key === 'Tab') return active() && !event.shiftKey;
    return ['Enter', ' '].includes(event.key) &&
      !event.target?.closest?.('button, a[href]');
  }

  function bind(button, homeLinks = []) {
    fullscreenButton = button;
    button.hidden = false;
    button.setAttribute('aria-keyshortcuts', 'F');
    button.addEventListener('click', toggle);
    document.addEventListener('fullscreenchange', refresh);
    document.addEventListener('keydown', event => {
      if (!isCommand(event) || event.defaultPrevented) return;
      if (event.key.toLowerCase() === 'f') {
        event.preventDefault();
        if (!event.repeat) toggle();
      } else if (event.key === 'Escape' && !event.repeat) {
        const parent = shell();
        if (parent ? parent.isFallback() : root.classList.contains('presentation-view')) {
          event.preventDefault();
          toggle();
        }
      } else if (event.key === 'Home' && homeLinks.length && !event.repeat) {
        event.preventDefault();
        home();
      }
    });
    for (const link of homeLinks) {
      link.addEventListener('click', event => {
        if (!shell() || !isCommand(event) || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        home();
      });
    }
    refresh();
  }

  // Wait briefly before a single backward action so a double press does
  // not change drills or cancel a round before its return action runs.
  function backPress(single, double) {
    let pending;
    let lastKey;
    function cancel() {
      clearTimeout(pending);
      pending = undefined;
    }
    function press(key) {
      if (pending !== undefined && lastKey === key) {
        cancel();
        double();
        return;
      }
      if (pending !== undefined) {
        cancel();
        single();
      }
      lastKey = key;
      pending = setTimeout(() => {
        pending = undefined;
        single();
      }, 430);
    }
    return { press, cancel };
  }

  if (shell()) {
    window.staleyTool = {
      sync,
      focus() {
        document.body.tabIndex = -1;
        document.body.focus({ preventScroll: true });
      },
    };
  }

  window.addEventListener('pagehide', () => {
    document.dispatchEvent(new Event('presentationleave'));
  });

  return { active, sync, label, toggle, home, bind, backPress, isCommand, isSelect };
})();
