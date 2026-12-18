(() => {
  const tournament = new URLSearchParams(location.search).get('format') === 'tournament';
  const format = tournament ? 'Long / Tournament Warm-Up' : 'Short / Dual Warm-Up';
  const restSeconds = 15;
  const instructionPauseMs = 5000;
  const readyCall = ['ready.mp3'];
  const refereeCalls = ['bottom-set.mp3', 'top-cover.mp3'];
  // Recorded competition warm-up cues; no browser-generated voice on the Dual.
  const dualAnnouncements = {
    'Dynamic Stretching': 'dynamic-stretching',
    '80/50 Movement': 'movement',
    'Easy In, Easy Finish': 'easy-in-easy-finish',
    'Easy In, Hard Finish': 'easy-in-hard-finish',
    'He Shoots, I Score · Go-Behinds, Re-Attacks': 'he-shoots-i-score',
    'Follow Drill': 'follow-drill',
    'Break Down to a Turn': 'break-down-to-a-turn',
    'Get 1!': 'get-one',
    'Mat Returns (80/50)': 'mat-returns',
    'Drink': 'drink',
    'Live Match · Neutral': 'live-neutral',
    'Live Match · Top': 'live-top',
    'Live Match · Bottom': 'live-bottom',
    'Sprints': 'sprints',
    'On Your Own': 'on-your-own',
  };

  function partnerRounds(title, detail, seconds, sets, calls = readyCall) {
    return Array.from({ length: sets * 2 }, (_, i) => {
      const wrestler = i % 2 ? 'B' : 'A';
      // Partner names are cut from the original narrated Fundies recordings.
      return {
        title,
        detail: `Wrestler ${wrestler} · Set ${Math.floor(i / 2) + 1} of ${sets} · ${detail}`,
        seconds,
        calls: [`warmup-audio/${wrestler.toLowerCase()}-man.mp3`, ...calls],
      };
    });
  }

  function neutral(title, seconds) {
    return { title, detail: 'Neutral sparring · Alternate every 2 reps', seconds };
  }

  const movementRounds = partnerRounds(
    '80/50 Movement',
    tournament ? 'Smart starts, find angles' : 'Smart starts and movement',
    tournament ? 30 : 20,
    2,
  );

  const drills = [
    { title: 'Dynamic Stretching' },
    ...movementRounds.map(round => ({ ...round, restBefore: 5 })),
    ...(tournament ? [neutral('Easy In, No Finish', 60)] : []),
    neutral('Easy In, Easy Finish', tournament ? 120 : 60),
    neutral('Easy In, Hard Finish', 60),
    ...(tournament ? [neutral('Takedown, Breakdown, Turn', 120)] : []),
    neutral('He Shoots, I Score · Go-Behinds, Re-Attacks', 120),
    ...partnerRounds('Follow Drill', 'Top/bottom sparring at 80/50', 30, tournament ? 2 : 1, refereeCalls),
    ...partnerRounds('Break Down to a Turn', 'Bottom: belly down, clear wrists, build base', 60, tournament ? 2 : 1, refereeCalls),
    ...partnerRounds('Get 1!', 'Inside stand-ups, outside stand-ups, quadpods, knee slides', 60, tournament ? 2 : 1, refereeCalls),
    {
      title: 'Mat Returns (80/50)',
      detail: '2 sets each. Lift, drop single, run front double. Bottom: clear wrists, build base, get to feet.',
      manualWhistle: true,
    },
    { title: 'Drink', detail: 'Water break. Advance when the team is ready.' },
    { title: 'Live Match · Neutral', detail: 'Period 1 of 3', seconds: 60 },
    { title: 'Live Match · Top', detail: 'Period 2 of 3 · Wrestler A on top', seconds: 60, calls: refereeCalls },
    { title: 'Live Match · Bottom', detail: 'Period 3 of 3 · Wrestler A on bottom', seconds: 60, calls: refereeCalls },
    { title: 'Sprints', detail: '2 groups · 3 × 20 yards each', manualWhistle: true },
    { title: 'On Your Own', detail: 'Get what you need.', seconds: 300 },
  ];

  const get = id => document.getElementById(id);
  const status = get('status');
  const clock = get('clock');
  const action = get('action');
  const advanceButton = get('advance');
  const resetButton = get('reset');
  const manualWhistle = get('manual-whistle');
  const sound = get('sound');
  const hint = get('hint');
  const voice = new Audio();
  voice.preload = 'auto';

  let index = 0;
  let phase = 'ready';
  let pausedPhase;
  let remaining = 0;
  let deadline;
  let interval;
  let voiceTimeout;
  let voiceGeneration = 0;
  let speechTimeout;
  let speaking = false;
  let soundOn = true;

  function currentDrill() {
    return drills[index];
  }

  function showTime() {
    const seconds = Math.max(0, Math.ceil(remaining));
    clock.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  function isResting() {
    return phase === 'rest' || (phase === 'paused' && pausedPhase === 'rest');
  }

  function render() {
    const drill = currentDrill();
    const complete = phase === 'complete';
    const manual = phase === 'manual';
    const labels = {
      manual: 'Coach-led',
      ready: 'Ready',
      preparing: 'Listen for the whistle',
      work: 'Drill in progress',
      rest: 'Rest · Up next',
      paused: isResting() ? 'Rest paused · Up next' : 'Paused',
      complete: 'Finished',
    };
    status.textContent = labels[phase];
    get('drill').textContent = complete ? 'Warm-Up Complete' : drill.title;
    const detail = get('detail');
    detail.textContent = complete ? '' : (drill.detail ?? '');
    detail.hidden = !detail.textContent;
    clock.hidden = complete || ((!drill.seconds) && !isResting());
    if (!clock.hidden) showTime();
    manualWhistle.hidden = !manual || !drill.manualWhistle;
    resetButton.hidden = complete || (phase === 'ready' && !drill.seconds);
    advanceButton.hidden = complete;
    advanceButton.classList.toggle('primary', manual);
    action.hidden = manual;
    action.textContent = {
      ready: 'Start', preparing: 'Cancel Start', work: 'Pause',
      rest: 'Pause Rest', paused: 'Resume', complete: 'Restart Warm-Up',
    }[phase] ?? '';
    const remoteHint = 'Remote Down / → advances · Double-press to reset the round';
    hint.hidden = complete;
    hint.textContent = remoteHint;
    if (!manualWhistle.hidden) hint.textContent += ' · Square / Tab in fullscreen sounds the whistle';
    if (phase === 'ready') hint.textContent += ' · Square / Tab in fullscreen starts the slide';
  }

  function cancelVoice() {
    voiceGeneration++;
    clearTimeout(voiceTimeout);
    voice.onended = null;
    voice.onerror = null;
    voice.pause();
    clearTimeout(speechTimeout);
    if (speaking) {
      speaking = false;
      window.speechSynthesis.cancel();
    }
  }

  function speakTitle(title, done) {
    const synth = window.speechSynthesis;
    if (!soundOn || !synth || !window.SpeechSynthesisUtterance) {
      done();
      return;
    }
    const generation = voiceGeneration;
    const cue = new SpeechSynthesisUtterance(title);
    cue.lang = 'en-US';

    function finish() {
      if (generation !== voiceGeneration || !speaking) return;
      speaking = false;
      clearTimeout(speechTimeout);
      synth.cancel();
      done();
    }

    cue.onend = cue.onerror = finish;
    speechTimeout = setTimeout(finish, 4500);
    speaking = true;
    try {
      synth.speak(cue);
    } catch {
      finish();
    }
  }

  function playCalls(calls, done = () => {}) {
    cancelVoice();
    if (!soundOn) {
      done();
      return;
    }
    const generation = voiceGeneration;
    let next = 0;

    function finish() {
      if (generation !== voiceGeneration) return;
      cancelVoice();
      done();
    }

    function playNext() {
      if (generation !== voiceGeneration) return;
      clearTimeout(voiceTimeout);
      if (next === calls.length) {
        finish();
        return;
      }
      const step = next++;
      const cue = calls[step];
      if (typeof cue === 'number') {
        voiceTimeout = setTimeout(playNext, cue);
        return;
      }
      function continueCalls() {
        if (next === step + 1) playNext();
      }
      voice.onended = continueCalls;
      voice.onerror = continueCalls;
      voice.src = './' + cue;
      voiceTimeout = setTimeout(continueCalls, 20000);
      voice.play()?.catch(continueCalls);
    }

    playNext();
  }

  function stopClock() {
    clearInterval(interval);
    cancelVoice();
  }

  function startClock(nextPhase) {
    phase = nextPhase;
    deadline = performance.now() + remaining * 1000;
    interval = setInterval(tick, 50);
    render();
  }

  function beginRound() {
    stopClock();
    if (soundOn) whistle.play();
    remaining = currentDrill().seconds;
    startClock('work');
  }

  function startDrill() {
    const drill = currentDrill();
    phase = drill.seconds ? 'preparing' : 'manual';
    render();

    const calls = [];
    if (drill.seconds) {
      for (const call of drill.calls ?? readyCall) {
        if (call === 'ready.mp3' || call === 'bottom-set.mp3') calls.push(instructionPauseMs);
        if (call === 'top-cover.mp3') calls.push(2000);
        calls.push(call);
      }
      if (calls.includes('top-cover.mp3')) calls.push(4000);
    }

    const done = drill.seconds ? beginRound : undefined;
    if (tournament) {
      const title = drill.title === '80/50 Movement' ? 'Stance and motion' : drill.title;
      speakTitle(title, () => playCalls(calls, done));
      return;
    }
    const clip = dualAnnouncements[drill.title];
    if (clip) calls.unshift(`warmup-audio/dual/${clip}.mp3?v=11`);
    playCalls(calls, done);
  }

  function showDrill() {
    remaining = currentDrill().seconds || 0;
    phase = 'ready';
    render();
  }

  function advance({ skipRest = false } = {}) {
    const resting = isResting();
    stopClock();
    // Rest screens already show the upcoming drill.
    if (!resting) {
      if (index === drills.length - 1) {
        phase = 'complete';
        render();
        return;
      }
      index++;
    }
    // Water breaks are untimed; do not show a duplicate rest countdown.
    if (skipRest || currentDrill().title === 'Drink') {
      showDrill();
      return;
    }
    remaining = currentDrill().restBefore ?? restSeconds;
    startClock('rest');
  }

  function advanceSlide() {
    whistle.cancel();
    advance({ skipRest: phase !== 'manual' || index === 0 });
  }

  function tick() {
    remaining = Math.max(0, (deadline - performance.now()) / 1000);
    if (remaining > 0) {
      showTime();
    } else if (phase === 'work') {
      if (soundOn) whistle.play();
      advance();
    } else {
      stopClock();
      showDrill();
    }
  }

  function resetRound() {
    if (phase === 'complete') return;
    stopClock();
    whistle.cancel();
    showDrill();
  }

  function useAction() {
    if (soundOn) whistle.unlock();
    switch (phase) {
      case 'manual':
        advanceSlide();
        break;
      case 'ready':
        startDrill();
        break;
      case 'preparing':
        resetRound();
        break;
      case 'rest':
      case 'work':
        remaining = Math.max(0, (deadline - performance.now()) / 1000);
        if (remaining === 0) {
          tick();
          break;
        }
        pausedPhase = phase;
        stopClock();
        whistle.cancel();
        phase = 'paused';
        render();
        break;
      case 'paused':
        startClock(pausedPhase);
        break;
      case 'complete':
        whistle.cancel();
        index = 0;
        showDrill();
        break;
    }
  }

  function blowManualWhistle() {
    if (!soundOn) return;
    whistle.unlock();
    whistle.play();
  }

  let pressedDuringRest = false;
  // Defer the single press so a double press never advances before resetting.
  const forward = presentation.backPress(() => {
    // A delayed remote press during rest may arrive after the next slide is ready.
    if (advanceButton.hidden || (pressedDuringRest && !isResting())) return;
    advanceSlide();
  }, resetRound);

  action.onclick = useAction;
  advanceButton.onclick = advanceSlide;
  resetButton.onclick = resetRound;
  manualWhistle.onclick = blowManualWhistle;
  sound.onclick = () => {
    soundOn = !soundOn;
    sound.textContent = soundOn ? 'Sound On' : 'Muted';
    sound.setAttribute('aria-pressed', String(soundOn));
    if (soundOn) {
      whistle.unlock();
    } else {
      cancelVoice();
      whistle.cancel();
      if (phase === 'preparing') beginRound();
    }
  };

  document.title = `${format} | Staley Wrestling`;
  get('format').textContent = format;
  presentation.bind(get('full'), [...document.querySelectorAll('header a')]);
  document.addEventListener('click', forward.cancel);
  document.addEventListener('presentationleave', () => {
    forward.cancel();
    stopClock();
    whistle.cancel();
  });
  document.addEventListener('keydown', event => {
    if (!presentation.isCommand(event) || event.defaultPrevented) return;
    if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(event.key)) {
      event.preventDefault();
      if (!event.repeat) {
        pressedDuringRest = isResting();
        forward.press('advance');
      }
    } else if (presentation.isSelect(event)) {
      event.preventDefault();
      if (event.repeat) return;
      forward.cancel();
      if (!manualWhistle.hidden) blowManualWhistle();
      else useAction();
    } else if (event.key.toLowerCase() === 'r') {
      event.preventDefault();
      if (!event.repeat) {
        forward.cancel();
        resetRound();
      }
    }
  });

  showDrill();
})();
