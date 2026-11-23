function bindFundiesControls({ forward, previous, pause, reset, closeMenu, isMenuOpen }) {
  const back = presentation.backPress(previous, presentation.home);
  document.addEventListener('click', back.cancel);
  document.addEventListener('presentationleave', () => {
    back.cancel();
    reset();
  });

  document.addEventListener('keydown', event => {
    if (!presentation.isCommand(event) || event.defaultPrevented) return;
    if (isMenuOpen()) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu();
      }
      return;
    }
    if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(event.key)) {
      event.preventDefault();
      if (!event.repeat) back.press(event.key);
    } else if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(event.key)) {
      event.preventDefault();
      back.cancel();
      if (!event.repeat) forward();
    } else if (event.key === ' ' &&
      (presentation.active() || !event.target?.closest?.('button, a[href]'))) {
      event.preventDefault();
      back.cancel();
      if (!event.repeat) pause();
    } else if (presentation.isSelect(event)) {
      event.preventDefault();
      back.cancel();
      if (!event.repeat) forward();
    } else if (event.key.toLowerCase() === 'r') {
      event.preventDefault();
      back.cancel();
      if (!event.repeat) reset();
    }
  });

  presentation.bind(document.getElementById('fullscreen'), [...document.querySelectorAll('header a[href="./index.html"]')]);
}
