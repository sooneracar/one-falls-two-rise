// Game rules and symbol values for the info panel, written from the math (math-sdk/games/one_falls_two_rise,
// docs/GDD.md). Values follow the current bet. Social mode uses play / win wording only.

import { formatMoney } from './format.js';

// win per way, in hundredths of the bet, for 3 / 4 / 5 / 6 adjacent reels (game_config.py)
const PAYS = {
  H1: { file: 'h1_sword', pays: [2, 4, 8, 20] },
  H2: { file: 'h2_egg', pays: [1, 3, 6, 15] },
  H3: { file: 'h3_ruby', pays: [1, 2, 5, 12] },
  H4: { file: 'h4_chalice', pays: [1, 2, 4, 10] },
  L1: { file: 'l1_fang', pays: [1, 1, 3, 6] },
  L2: { file: 'l2_claw', pays: [1, 1, 2, 5] },
  L3: { file: 'l3_scale', pays: [1, 1, 2, 4] },
  L4: { file: 'l4_horn', pays: [1, 1, 1, 3] },
};
const RTP = '96.50%';

export function rulesHtml({ bet, currency, social }) {
  const B = social ? 'play' : 'bet';
  const money = (hundredths) => formatMoney(Math.round((bet * hundredths) / 100), currency);
  const rows = Object.values(PAYS)
    .map((s) => `<div class="pay"><img src="assets/img/symbols/${s.file}.webp" alt=""><div class="vals">${s.pays
      .map((p, i) => `<span><b>${i + 3}</b> ${money(p)}</span>`)
      .join('')}</div></div>`)
    .join('');
  const win = social ? 'wins' : 'pays';
  return `
  <h3>SYMBOL VALUES</h3>
  <p class="note">Values per way at the current ${B} of ${formatMoney(bet, currency)}, for 3, 4, 5 and 6 adjacent reels.</p>
  <div class="pays">${rows}</div>
  <div class="special"><img src="assets/img/symbols/wild.webp" alt=""><p><b>HEAD WILD</b> – substitutes for every symbol except the Scatter and carries a multiplier.</p></div>
  <div class="special"><img src="assets/img/symbols/scatter.webp" alt=""><p><b>SCATTER</b> – 4 Scatters start the Bonus, 5 or more the Super Bonus. Scatters do not win on their own and stay on the grid.</p></div>

  <h3>HOW TO WIN</h3>
  <p>6 reels × 5 rows, 15,625 ways. Symbols win on adjacent reels from the leftmost reel, at least 3 reels. A way ${win} the symbol value, and every way with that symbol adds up. Each symbol win is rounded up to the next 0.1x ${B}.</p>
  <p>Winning symbols burst and new symbols fall from above (tumble) as long as there are new wins.</p>

  <h3>ONE FALLS, TWO RISE</h3>
  <p>The creature lands its heads on the grid as Head Wilds, starting at x2. A way through heads is multiplied by the <b>sum</b> of their multipliers (x4 + x8 = x12). A way made only of heads does not win.</p>
  <p>A head that takes part in a win is cut. When the tumbles end, every cut head grows back as <b>two new heads</b> with <b>double</b> its multiplier (x2 cut → two x4). At most 3 heads at a time: at the limit a cut head grows back as one head, still with double the multiplier. The highest multiplier is x64.</p>
  <p>Heads do not fall during tumbles; they stay in their cells until they are cut.</p>

  <h3>BASE GAME</h3>
  <p>On any spin the creature may wake and land 1 or 2 heads. Regrown heads land at once on random cells; the spin ends when there is no new win. Everything resets after each spin.</p>

  <h3>BONUS</h3>
  <p>4 Scatters award 10 free spins. On the first free spin the creature always wakes and lands 1 or 2 heads. Heads and their multipliers stay between free spins: they wait in the creature and land again at the start of every free spin. 3 or more Scatters during free spins award +5 free spins.</p>
  <h3>SUPER BONUS</h3>
  <p>5 or more Scatters award 10 free spins with the same rules, but the creature starts with 3 heads, each x4.</p>

  <h3>GAME MODES</h3>
  <table>
    <tr><td>Base game</td><td>1x ${B}</td><td>RTP ${RTP}</td></tr>
    <tr><td>Ante – heads land more often in the base game</td><td>2x ${B}</td><td>RTP ${RTP}</td></tr>
    <tr><td>Bonus${social ? '' : ' (buy)'}</td><td>200x ${B}</td><td>RTP ${RTP}</td></tr>
    <tr><td>Super Bonus${social ? '' : ' (buy)'}</td><td>400x ${B}</td><td>RTP ${RTP}</td></tr>
  </table>

  <h3>MAX WIN</h3>
  <p>The maximum win is <b>50,000x</b> the ${B}. When a round reaches it, the round ends at once and remaining free spins are not played.</p>

  <h3>CONTROLS</h3>
  <p>Spin with the spin button or the Space bar. Turbo makes animations shorter. Autoplay plays 10 to 100 spins and stops at any time with the spin button. A tap during a win count or a feature card skips it.</p>

  <p class="note">The theoretical RTP is the long-term expected return. Malfunction voids all ${social ? 'wins' : 'pays'} and plays.</p>`;
}
