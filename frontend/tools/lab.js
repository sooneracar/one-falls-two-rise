// Animation lab (dev tool, not part of the game build): plays one demo book in the real scene and UI.
//   tools/lab.html?mode=base&book=213        a book of demo/books_base.json.gz (index in "random")
//   &special=bonus                           take the book from a forced list instead (bonus, super, bigwin, maxwin)
//   &turbo=1                                 turbo speed;  &slow=4  everything 4x slower (for frame-by-frame review)
//   &auto=0                                  wait for window.lab.play()
// window.lab.done becomes true when the round is over; window.lab.log lists [seconds, event type].

import { Scene } from '../js/scene.js';
import { UI } from '../js/ui.js';
import { Player } from '../js/player.js';
import { MODE_COST } from '../js/demo.js';
import { MICRO } from '../js/format.js';
import { sound } from '../js/sound.js';

const params = new URLSearchParams(location.search);
const mode = params.get('mode') || 'base';
const index = Number(params.get('book') || 0);
const special = params.get('special');
const slow = Number(params.get('slow') || 1);

async function loadBooks() {
  const response = await fetch(`demo/books_${mode}.json.gz`);
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(stream).text());
}

const scene = new Scene();
const ui = new UI({ spin: () => scene.hurry(), betDown() {}, betUp() {}, toggleTurbo() {}, toggleAnte() {}, buy() {}, autoplay() {}, stopAuto() {}, toggleSound() { sound.setEnabled(!sound.enabled); ui.setSound(sound.enabled); } });
const lab = { done: false, log: [], scene, sound };
sound.log = []; // every sound played: [ms, name]
window.lab = lab;

async function main() {
  sound.prepare();
  ui.loading('LOADING');
  scene.onLayout = (layout) => ui.fit(layout);
  await scene.init(document.getElementById('game'));
  ui.loaded();
  await sound.init();
  const data = await loadBooks();
  const book = special ? data.special[special][index] : data.random[index];
  const bet = MICRO;
  ui.setBalance(1000 * MICRO);
  ui.setBet(bet * MODE_COST[mode]);
  scene.speed = (params.get('turbo') === '1' ? 0.4 : 1) * slow;
  const t0 = performance.now();
  lab.t0 = t0;
  const player = new Player(scene, ui, { onEvent: (i) => lab.log.push([((performance.now() - t0) / 1000).toFixed(2), book.events[i] && book.events[i].type]) });
  lab.play = async () => {
    lab.done = false;
    ui.lock(true);
    await player.play(book.events, { bet, mode });
    ui.lock(false);
    lab.done = true;
    lab.seconds = (performance.now() - t0) / 1000;
  };
  if (params.get('auto') !== '0') setTimeout(() => lab.play(), 1500 * slow);
}

main();
