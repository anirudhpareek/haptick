import { attachTap, hapticEngine, isMuted } from '../src';
import { session, profile } from './model';
const $ = (id) => document.getElementById(id);
const view = $('screen');
const engine = isMuted() ? 'none' : hapticEngine();
$('route').textContent = {
  none: 'Audio preview',
  switch: 'Native switch',
  vibrate: 'Vibration API',
}[engine];
let audio,
  pairs = session(),
  answers = [],
  clean = [],
  armed = false;
const dispose = () => {
  clean.splice(0).forEach((fn) => fn());
};
const labels = ['Light', 'Medium', 'Heavy'];
function sound({ hz, decay, body }) {
  const start = audio.currentTime;
  function hit(f, peak, ms) {
    const osc = audio.createOscillator(),
      gain = audio.createGain();
    osc.frequency.setValueAtTime(f, start);
    osc.frequency.exponentialRampToValueAtTime(f * 0.58, start + ms / 1000);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.001);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + ms / 1000);
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start + ms / 1000 + 0.003);
    osc.onended = () => {
      gain.disconnect();
      osc.disconnect();
    };
  }
  hit(hz, 0.16, decay);
  if (body) hit(315, body, 37);
}
function top(title) {
  const n = answers.length;
  return (
    '<div class="line"><span>' +
    title +
    '</span><span>' +
    (n === 12 ? '12' : String(n + 1).padStart(2, '0')) +
    ' / 12</span></div><div class="track">' +
    pairs
      .map(
        (_, i) =>
          '<i class="' + (i < n ? 'done' : i === n ? 'current' : '') + '"></i>',
      )
      .join('') +
    '</div>'
  );
}
function check() {
  dispose();
  view.innerHTML =
    top('Sound check') +
    `
  <h1>Can you hear the click?</h1>
  <p>The next six pairs use sound. Set a comfortable volume and use your phone speaker to keep the click close to the tap.</p>
  <button class="wide" id="listen">Play test click</button>
  <button class="wide" hidden id="go">I heard it · Continue</button>
  <button class="wide alt" id="skip">Show silent results</button>
  <p id="hint" role="status"></p>`;
  $('listen').onclick = async () => {
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)({
        latencyHint: 'interactive',
      });
      await audio.resume();
      if (!$('go')) return;
      sound(profile(engine, 'audio', 1).sound);
      $('go').hidden = false;
      $('hint').textContent = 'No click? Check silent mode and media volume.';
    } catch {
      if ($('hint'))
        $('hint').textContent =
          'Audio unavailable. You can still review your silent results.';
    }
  };
  $('go').onclick = () => {
    armed = true;
    render();
  };
  $('skip').onclick = results;
}
function render() {
  window.scrollTo(0, 0);
  dispose();
  const n = answers.length;
  if (n === 12) return results();
  if (n === 6 && !armed) return check();
  const pair = pairs[n],
    heard = new Set();
  view.innerHTML =
    top(n < 6 ? 'Silent taps' : 'Sound on') +
    `
    <h1>Which feels heavier?</h1>
    <p>${engine === 'none' ? 'No haptics detected. Open on your phone or use the audio preview.' : 'Tap both pads with the same finger. Replay as often as you like.'}</p>
    <div class="pads"><button class="pad" id="A">A</button><button class="pad" id="B">B</button></div>
    <div class="status" role="status" id="status">Tap A and B</div>
    <div class="votes"><button disabled>A heavier</button><button disabled>Same</button><button disabled>B heavier</button></div>
    ${engine === 'none' && n === 0 ? '<button id="preview" class="wide alt">Skip to audio preview</button>' : ''}`;
  if ($('preview'))
    $('preview').onclick = () => {
      answers = Array(6).fill(null);
      render();
    };
  const votes = [...view.querySelectorAll('.votes button')];
  votes.forEach(
    (button, i) =>
      (button.onclick = () => {
        if (heard.size !== 2 || n !== answers.length) return;
        answers.push(['A', 'Same', 'B'][i]);
        render();
      }),
  );
  for (const [i, id] of ['A', 'B'].entries()) {
    const pad = $(id),
      spec = profile(engine, pair.method, pair.weights[i]);
    if (engine !== 'none')
      clean.push(attachTap(pad, { haptic: { vibrate: spec.ms } }));
    const input = pad.querySelector('input');
    if (input) input.checked = spec.checked;
    pad.onpointerdown = () => {
      if (spec.sound && audio.state !== 'running')
        audio.resume().catch(() => {});
      pad.classList.add('down');
      setTimeout(() => pad.classList.remove('down'), 110);
    };
    pad.onclick = (event) => {
      if (input && event.target !== input) {
        $('status').textContent = 'Touch the pad directly';
        return;
      }
      if (input)
        requestAnimationFrame(() => {
          input.checked = spec.checked;
        });
      if (spec.sound) {
        if (audio.state !== 'running') {
          $('status').textContent = 'Audio paused · tap again';
          return;
        }
        sound(spec.sound);
      }
      heard.add(id);
      pad.classList.add('played');
      $('status').textContent =
        heard.size === 2
          ? 'Choose below or replay'
          : 'Now tap ' + (i ? 'A' : 'B');
      votes.forEach((b) => (b.disabled = heard.size !== 2));
    };
  }
}
function results() {
  window.scrollTo(0, 0);
  dispose();
  const rows = answers.flatMap((vote, i) => {
    if (!vote) return [];
    const {
      method,
      weights: [a, b],
    } = pairs[i];
    const target = a === b ? 'Same' : a > b ? 'A' : 'B';
    const desc = (w) =>
      engine === 'switch' && i < 6 ? (w ? 'On' : 'Off') : labels[w];
    return [
      {
        method,
        vote,
        match: vote === target,
        line: i + 1 + '. ' + desc(a) + ' / ' + desc(b) + ' → ' + vote,
      },
    ];
  });
  const group = (key, title, info) => {
    const sub = rows.filter((r) => r.method === key);
    if (!sub.length) return '';
    if (key === 'native') {
      const same = sub.filter((r) => r.vote === 'Same').length;
      const reverse = sub.filter((r) => r.vote !== 'Same' && !r.match).length;
      info =
        (engine === 'switch' ? 'Off' : 'Shorter') +
        ' felt heavier · ' +
        reverse +
        ' / 4. Same · ' +
        same +
        ' / 4.';
    }
    return (
      '<div class="row"><span>' +
      title +
      '</span><span>' +
      sub.filter((r) => r.match).length +
      ' / ' +
      sub.length +
      '</span></div><small>' +
      info +
      '</small>'
    );
  };
  const summary =
    engine === 'switch'
      ? 'On means off to on. Off means on to off.'
      : engine === 'none'
        ? 'No physical haptics detected. Audio results only.'
        : 'Light, medium and heavy use 15, 35 and 60 ms.';
  view.innerHTML = `<div class="line">Results · ${rows.length} pairs</div><h1 style="margin-top:14px">What you felt</h1>
    <p>${summary} Counts show how often your answer matched the test target. A short run can’t prove a change in motor strength.</p>
    ${engine === 'none' ? '' : group('native', engine === 'switch' ? 'On felt heavier' : 'Longer felt heavier', '') + group('control', 'Identical felt the same', 'Both pads used the same setting.')}
    ${group('audio', 'Sound only varied', 'The physical setting stayed fixed. Lower clicks represented heavier taps.')}
    ${group('adaptive', 'Device presets', engine === 'switch' ? 'Light switched off. Medium and heavy switched on with deeper audio layers.' : engine === 'vibrate' ? 'Different vibration lengths with a fixed click.' : 'Audio fallback only.')}
    <details><summary>Reveal all pairs</summary><p>A / B → your choice</p>${rows.map((r) => r.line + ' · ' + r.method).join('<br>')}</details>
    <button class="wide" id="copy">Copy results</button><button class="wide alt" id="again">Run again</button>`;
  $('again').onclick = restart;
  $('copy').onclick = async () => {
    const report = [
      'Tap Lab · ' + engine,
      ...rows.map((r) => r.method + ' ' + r.line),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(report);
      $('copy').textContent = 'Copied';
    } catch {
      prompt('Copy results', report);
    }
  };
}
function restart() {
  answers = [];
  pairs = session();
  armed = false;
  render();
}
$('reset').onclick = () => {
  if (!answers.length || $('again') || confirm('Discard this run and restart?'))
    restart();
};
render();
