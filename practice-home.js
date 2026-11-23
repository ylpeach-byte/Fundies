(() => {
  const cards = [...document.querySelectorAll('.card')];
  const launcher = document.getElementById('launcher');
  const screen = document.getElementById('tool-screen');
  const root = document.documentElement;
  let selected = 0;
  let frame;
  let currentTool;
  let returning = false;

  function select(index, reveal = false, focus = false) {
    selected = index;
    cards.forEach((card, i) => {
      card.classList.toggle('remote-active', i === index);
      if (i === index) card.setAttribute('aria-current', 'true');
      else card.removeAttribute('aria-current');
    });
    if (focus) cards[index].focus({ preventScroll: true });
    if (reveal) cards[index].scrollIntoView({ block: 'nearest' });
  }

  function refreshTool() {
    const child = frame?.contentWindow;
    if (child) child.staleyTool?.sync(presentation.active(), presentation.label());
  }

  function showRoute(focus = true) {
    returning = false;
    const index = cards.findIndex(card => '#' + card.dataset.tool === location.hash);
    const tool = cards[index];
    if (currentTool === tool) return;
    if (frame) {
      const child = frame.contentWindow;
      if (child?.staleyTool) child.document.dispatchEvent(new child.Event('presentationleave'));
      frame.remove();
      frame = undefined;
    }
    currentTool = tool;
    if (tool) {
      select(index);
      const nextFrame = document.createElement('iframe');
      nextFrame.title = tool.querySelector('h2').textContent;
      nextFrame.src = tool.href;
      nextFrame.addEventListener('load', () => {
        if (frame !== nextFrame) return;
        refreshTool();
        nextFrame.contentWindow?.staleyTool?.focus();
      });
      frame = nextFrame;
      launcher.hidden = true;
      screen.hidden = false;
      root.classList.add('tool-open');
      screen.append(frame);
    } else {
      screen.hidden = true;
      launcher.hidden = false;
      root.classList.remove('tool-open');
      select(selected, focus, focus);
    }
  }

  function open(index) {
    history.pushState({ staleyTool: true }, '', '#' + cards[index].dataset.tool);
    showRoute();
  }

  function home() {
    if (!currentTool || returning) return;
    if (history.state?.staleyTool) {
      returning = true;
      history.back();
    } else {
      history.replaceState(null, '', location.pathname + location.search);
      showRoute();
    }
  }

  window.staleyShell = {
    home,
    toggle: presentation.toggle,
    refreshTool,
    isFallback: () => root.classList.contains('presentation-view'),
  };
  presentation.bind(document.getElementById('homeFullscreen'));
  window.addEventListener('popstate', () => showRoute());
  cards.forEach((card, i) => {
    card.addEventListener('focus', () => select(i));
    card.addEventListener('click', event => {
      if (!presentation.isCommand(event) || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      open(i);
    });
  });

  document.addEventListener('keydown', event => {
    if (currentTool || event.defaultPrevented || !presentation.isCommand(event)) return;
    const previous = ['ArrowLeft', 'PageUp', 'ArrowUp'];
    const next = ['ArrowRight', 'PageDown', 'ArrowDown'];
    if (previous.includes(event.key) || next.includes(event.key)) {
      event.preventDefault();
      if (!event.repeat) {
        const step = previous.includes(event.key) ? -1 : 1;
        select((selected + step + cards.length) % cards.length, true, true);
      }
    } else if (presentation.isSelect(event)) {
      event.preventDefault();
      if (!event.repeat) open(selected);
    }
  });

  select(selected);
  showRoute(false);
})();
