function setupProgressions(drills, bottom) {
  const get = id => document.getElementById(id);
  const menu = get('menu');
  const slide = get('slide');
  const intro = get('intro');
  let index = -1;
  let side = 0;
  let selected = 0;

  function makeStep(text, number) {
    const card = document.createElement('div');
    card.className = 'step';
    const heading = document.createElement('div');
    heading.className = 'step-top';
    const badge = document.createElement('span');
    badge.className = 'bubble';
    badge.textContent = number;
    heading.append(badge, 'STEP ' + number);
    const body = document.createElement('div');
    body.className = 'step-text';
    body.textContent = text;
    card.append(heading, body);
    return card;
  }

  function highlight(focus = false) {
    buttons.forEach((button, i) => {
      button.classList.toggle('remote-active', i === selected);
    });
    if (focus) {
      buttons[selected].focus({ preventScroll: true });
      buttons[selected].scrollIntoView({ block: 'nearest' });
    }
  }

  function render() {
    const inMenu = index < 0;
    menu.classList.toggle('hidden', !inMenu);
    intro.classList.toggle('hide', !inMenu);
    slide.classList.toggle('active', !inMenu);
    get('prev').disabled = inMenu;
    get('next').disabled = inMenu ||
      (index === drills.length - 1 && (!bottom || side === drills[index].sides.length - 1));
    const counter = get('counter');
    if (inMenu) {
      counter.textContent = 'Arrows select · Enter opens · Double Up from menu returns home';
      highlight();
      return;
    }

    const drill = drills[index];
    const notice = get('notice');
    const number = String(index + 1).padStart(2, '0');
    get('eyebrow').textContent = (bottom ? 'Bottom' : 'Offensive') + ' Progressions · ' +
      number + ' / ' + String(drills.length).padStart(2, '0');
    get('drillTitle').textContent = drill.name;
    const currentSide = bottom ? drill.sides[side] : null;
    const steps = currentSide ? currentSide.steps : drill.steps;
    const finalRep = !bottom && /shot finishes/i.test(steps.at(-1));
    get('steps').replaceChildren(...steps.slice(0, finalRep ? -1 : undefined).map((step, i) => makeStep(step, i + 1)));
    notice.classList.toggle('hide', !finalRep);
    if (finalRep) notice.textContent = 'FINAL REP · ' + steps.at(-1);
    get('drillDetail').textContent = bottom ? drill.detail + ' · ' + currentSide.side :
      drill.name.includes('Both Sides') ? 'Both sides' : '';
    counter.textContent = bottom ? drill.name + ' · ' + currentSide.side + ' · ' + (index + 1) + ' / ' + drills.length :
      'Progression ' + (index + 1) + ' of ' + drills.length;
  }

  function open(indexToOpen, sideToOpen = 0) {
    index = selected = indexToOpen;
    side = sideToOpen;
    render();
    slide.focus({ preventScroll: true });
  }

  function showMenu() {
    index = -1;
    side = 0;
    render();
    highlight(true);
  }

  function move(delta) {
    if (index < 0) {
      selected = (selected + delta + drills.length) % drills.length;
      highlight(true);
      return;
    }
    if (bottom && drills[index].sides[side + delta]) {
      open(index, side + delta);
    } else if (drills[index + delta]) {
      const precedingSide = bottom && delta < 0 ? drills[index - 1].sides.length - 1 : 0;
      open(index + delta, precedingSide);
    } else if (delta < 0) {
      showMenu();
    }
  }

  const buttons = drills.map((drill, i) => {
    const button = document.createElement('button');
    const number = document.createElement('div');
    number.className = 'num';
    number.textContent = String(i + 1).padStart(2, '0');
    const title = document.createElement('div');
    title.className = 'menu-title';
    title.textContent = drill.name;
    const subtitle = document.createElement('div');
    subtitle.className = 'menu-sub';
    if (bottom) subtitle.textContent = 'Right and left sides';
    button.append(number, title, subtitle);
    button.addEventListener('focus', () => {
      selected = i;
      highlight();
    });
    button.addEventListener('click', () => open(i));
    menu.append(button);
    return button;
  });

  slide.tabIndex = -1;
  const back = presentation.backPress(() => move(-1), () => {
    if (index < 0) presentation.home();
    else showMenu();
  });
  document.addEventListener('click', back.cancel);
  document.addEventListener('presentationleave', () => {
    back.cancel();
    whistle.cancel();
  });

  get('next').onclick = () => move(1);
  get('prev').onclick = () => move(-1);
  get('whistleBtn').onclick = whistle.play;
  get('menuBtn').onclick = showMenu;
  presentation.bind(get('fullBtn'), [...document.querySelectorAll('header a[href="./index.html"]')]);

  document.addEventListener('keydown', event => {
    if (!presentation.isCommand(event) || event.defaultPrevented) return;
    if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(event.key)) {
      event.preventDefault();
      back.cancel();
      if (!event.repeat) move(1);
    } else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(event.key)) {
      event.preventDefault();
      if (!event.repeat) back.press(event.key);
    } else if (presentation.isSelect(event)) {
      event.preventDefault();
      if (!event.repeat) {
        back.cancel();
        if (index < 0) open(selected);
        else whistle.play();
      }
    }
  });
  render();
}
