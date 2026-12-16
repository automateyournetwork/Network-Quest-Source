// Copyright 2026 John Capobianco. Code: Apache-2.0. Original illustration and writing: CC BY 4.0.
import './canopy.css';

// One ungraded C09 transcript, from T056 and the linkLoss case of T057 at 37d2aaf5.
// The port log stays available on paper even when the reader has folded it shut.
const observations = [
  {
    name: 'Intact',
    title: 'A quiet cable',
    reading: 'Alder is the root of the spanning tree. All three cables have carrier, a physical signal. Birch and Cedar each reach Alder directly at cost 4.',
    proof: 'To keep frames from circling, Cedar’s C2 discards ordinary frames. It can still hear control reports from Birch’s B2.',
    ports: 'All spans have carrier. On the Alder–Cedar span, A2 is designated and C1 is Cedar’s root port. Both forward. Birch and Cedar each have cost 4 to Alder. On the Birch–Cedar span, C2 is alternate and discarding. It still receives B2’s reports.',
  },
  {
    name: 'Interrupted',
    title: 'A gap in the span',
    reading: 'A2 and C1 lose carrier. Cedar loses its direct path to Alder. The cable from Birch still has a signal, but C2 is still discarding ordinary frames.',
    proof: 'The last report at C2 predates the break. A lit lamp alone can’t tell us whether a frame will get through.',
    ports: 'A2 and C1 lose carrier. Neither forwards. The other cables stay up. C2 is still alternate and discarding. Its last report from B2 belongs to the intact tree.',
  },
  {
    name: 'Settled',
    title: 'The long way home',
    reading: 'A2–C1 stays down. C2 becomes Cedar’s root port and starts forwarding. Cedar adds 4 to Birch’s 4 for a cost of 8 to Alder. A probe reaches Alder, but the return path is still unconfirmed.',
    proof: 'A matching echo comes back through Birch to Cedar’s C3. Only now is this round trip confirmed.',
    ports: 'A2 and C1 still lack carrier. B2 and C2 now both forward. C2 is Cedar’s root port at cost 8 via Birch. Delivery is unconfirmed.',
  },
] as const;

// Original ironwork. The arrows mark spans open to ordinary frames in both
// directions. The gate belongs to C2 alone. It never covers the carrier lamp.
const trestle = `
  <path d="M0 6H270" stroke="#06161a" stroke-width="29"/>
  <path d="M0 0H270" stroke="#112c32" stroke-width="28"/>
  <path d="M0 -13H270M0 13H270" stroke="#d19a59" stroke-width="3"/>
  <path d="M0 -10H270M0 9H270" stroke="#8bada0" stroke-width="2"/>
  <path d="M0 0H270" stroke="#618584" stroke-width="17" stroke-dasharray="3 12"/>
  <path d="M0 -12H270M0 12H270" stroke="#ffe0a0" stroke-width="2" stroke-dasharray="4 26"/>`;

const arrow = `<path d="M-21 0l10-10v6h22v-6L21 0 11 10V4h-22v6Z"
  fill="#aff4e3" stroke="#082125" stroke-width="3" stroke-linejoin="round"/>`;

function port(label: string, x: number, y: number, dx: number, dy: number) {
  return `<g transform="translate(${x} ${y})">
    <circle r="15" fill="#102427" stroke="#bd8952" stroke-width="3"/>
    <g class="canopy-lit">
      <circle r="10" fill="#e89537" stroke="#62331f" stroke-width="2"/>
      <circle r="8" cy="-1" fill="#ffd974"/>
      <ellipse rx="4" ry="2.5" cx="-2" cy="-4" fill="#fff9ce"/>
    </g>
    <path class="canopy-lost" d="M-7 -7L7 7M7 -7L-7 7" stroke="#ffdec0" stroke-width="4"/>
    <rect x="${dx - 19}" y="${dy - 22}" width="38" height="26" rx="4" fill="#10262c"/>
    <text x="${dx}" y="${dy}" class="canopy-port">${label}</text>
  </g>`;
}

function station(name: string, x: number, y: number, roof: string) {
  return `<g transform="translate(${x} ${y})" stroke-linejoin="round">
    <path d="M-45 26l9-8v-38h72v38l9 8v10h-90Z" fill="#3a6061" stroke="#071b20" stroke-width="5"/>
    ${roof}
    <path d="M-36 -11h72v39h-72Z" fill="#0d282b"/>
    <path d="M-31 22v-29m62 0v29M-15 20V4a15 15 0 0 1 30 0v16" fill="none" stroke="#c48044" stroke-width="4"/>
    <path d="M-26 -7v25m52 0V-7M-18 19V4a18 18 0 0 1 36 0v15" fill="none" stroke="#7fa399" stroke-width="2"/>
    <path d="M-11 20V4a11 11 0 0 1 22 0v16Z" fill="#ffca66"/>
    <path d="M-10 2h20M0 -7v27M-10 14h20" stroke="#6a4126" stroke-width="3"/>
    <path d="M-68 33l10-10H58l10 10v28l-9 9H-59l-9-9Z" stroke="#05191e" stroke-width="5" fill="#734325"/>
    <path d="M-68 29l10-10H58l10 10v28l-9 9H-59l-9-9Z" stroke="#efb66e" stroke-width="3" fill="#0d282b"/>
    <path d="M-60 31l5-5H55l5 5M-60 54l5 5H55l5-5" stroke="#aa804e" stroke-width="2" fill="none"/>
    <path d="M-59 43h1m116 0h1" stroke="#ffdc92" stroke-width="6" stroke-linecap="round"/>
    <text y="52" class="canopy-name">${name}</text>
  </g>`;
}

const illustration = `<svg class="canopy-plate" viewBox="0 0 620 360" aria-hidden="true" focusable="false" text-anchor="middle">
  <defs>
    <radialGradient id="canopy-dusk" cx=".5" cy=".34" r=".71">
      <stop stop-color="#658582"/><stop offset=".56" stop-color="#295153"/><stop offset="1" stop-color="#0b242a"/>
    </radialGradient>
  </defs>
  <rect width="620" height="360" fill="url(#canopy-dusk)"/>
  <g fill="none" stroke="#b2c4a7" stroke-width="1.4" opacity=".48">
    <path d="M97 25Q310 210 523 25M47 23Q310 240 573 23M41 24q33 64 36 162M579 24q-33 64-36 162"/>
    <path d="M47 52h56m420 0h54M175 53h40m-112 30h73m234-8h57m-83-25h42M61 73h23M506 91h50"/>
    <circle cx="310" cy="90" r="70"/><circle cx="310" cy="90" r="65" stroke-dasharray="1 5" stroke-width="6"/>
  </g>
  <path fill="#153637" opacity=".7" d="M0 200h46v-27h7v-43l8-16 8 16v28h15v39h26v25h114v-20h27v-14l9-7 9 7v20h15v-40h18v23h30v23h19v-35h8v-19h9v19h7v46h123v-32h20v-32h8v-38h12v38h4v25h26v-51h23v46h29v176H0Z"/>
  <path fill="#091f24" d="M0 181h21v-77h14v89h8v46h163v-23l18-12v20l17-13v32h42v-22h10v-31h8v-10h8v10h8v31h14v-18l17 10v-16l20 13v28h208v-81h19v-44h10v91h15v156H0Z"/>
  <path d="M25 119h6m-6 8h6m265 75h18m-18 8h18m-18 8h18m274-47h-10m10 8h-10m10 8h-10" stroke="#e6ad60" stroke-width="4" stroke-dasharray="4 3" opacity=".7"/>
  <path d="M0 312h620M10 324h600M160 345q22-52 44 0m0 0q29-72 58 0m108 0q29-72 58 0m-166 0q54-116 108 0" stroke="#254547" stroke-width="8" fill="none"/>
  <g transform="translate(100 254) rotate(-38.66)">
    ${trestle}
    <g transform="translate(121 0)">${arrow}</g>
  </g>
  <g class="canopy-ac">
    <g transform="translate(310 86) rotate(38.66)">
      ${trestle}
      <g transform="translate(148 0)">
        <g class="canopy-lit">${arrow}</g>
        <g class="canopy-lost" transform="rotate(-38.66)">
          <path d="M-17 -17l7 8-8 10 8 8-6 14h32l6-9-10-10 8-10-5-11Z" fill="#153337"/>
          <path d="M-12 -18L12 18M12 -18L-12 18" stroke="#55241e" stroke-width="12"/>
          <path d="M-12 -18L12 18M12 -18L-12 18" stroke="#ffac77" stroke-width="6"/>
        </g>
      </g>
    </g>
    ${port('A2', 397, 155.6, 14, -22)}
    ${port('C1', 455, 202, 16, -22)}
  </g>
  ${port('A1', 223, 155.6, -14, -22)}
  ${port('B1', 165, 202, -16, -22)}
  <g transform="translate(100 254) scale(1.556 1)">${trestle}</g>
  <g class="canopy-open" transform="translate(310 254) scale(1.4 1)">${arrow}</g>
  <g class="canopy-gate" transform="translate(390 254)">
    <path d="M-13 -19H13V19H-13Z" fill="#421f17" stroke="#061619" stroke-width="4"/>
    <path d="M-6 -18v36M6 -18v36" stroke="#ffb776" stroke-width="7"/>
  </g>
  ${port('B2', 199, 254, 0, 43)}
  ${port('C2', 421, 254, 0, 43)}
  ${station('Alder', 310, 86, `
    <path d="M-44 -10l7-9c0-19 14-32 29-33l8-15 8 15c15 1 29 14 29 33l7 9Z" fill="#235452" stroke="#071b20" stroke-width="4"/>
    <path d="M-40 -13h80M-36 -20h72M-28 -20Q-22-43 0-52q22 9 28 32M-12 -20L0-52l12 32" fill="none" stroke="#eba65e" stroke-width="4"/>
    <path d="M0 -65l7 9-7 8-7-8Z" fill="#ffdc88"/>`)}
  ${station('Birch', 100, 254, `
    <path d="M-42 -13v-35h15v11h11v-11h12v14H7v-14h12v11h10v-11h13v35Z" fill="#446865" stroke="#06191e" stroke-width="4"/>
    <path d="M-45 -11h90m-88-6h86" stroke="#e4a258" stroke-width="4"/>
    <path d="M-34 -30h67" stroke="#08242a" stroke-width="9" stroke-dasharray="6 9"/>`)}
  ${station('Cedar', 520, 254, `
    <path d="M-44 -12L-16 -45V-52H16v7l28 33Z" fill="#965638" stroke="#06191e" stroke-width="4"/>
    <path d="M-45 -11h90M-34 -21h68M-24 -32h48M-12 -44h24M0 -52v-10" stroke="#efb66e" stroke-width="4"/>
    <circle cy="-34" r="11" stroke="#08242a" stroke-width="3" fill="#f7d69a"/>
    <path d="M0 -41v7l5 3" stroke="#103335" stroke-width="3" fill="none"/>`)}
  <path d="M23 11H597l12 12V337l-12 12H23L11 337V23Z" stroke="#d8a868" stroke-width="2" fill="none"/>
  <path d="M26 18h41m-49 8v41m535-49h41m8 8v41M26 342h41m-49-8v-41m535 49h41m8-8v-41" stroke="#91603a" stroke-width="4"/>
  <path d="M27 27h1m564 0h1M27 333h1m564 0h1" stroke="#f4c887" stroke-width="9" stroke-linecap="round"/>
</svg>`;

export function renderCanopy(): HTMLElement {
  const page = document.createElement('div');
  page.className = 'canopy';
  page.innerHTML = `
    <p class="canopy-intro"><strong>The Canopy · VLAN 10</strong> Why does Cedar discard frames on a working cable?</p>
    <div class="canopy-study">
      <div class="canopy-steps" role="group" aria-label="Canopy observations"></div>
      <figure class="canopy-map">
        ${illustration}
        <figcaption>
          <span><i aria-hidden="true">●</i> Carrier</span>
          <span><i aria-hidden="true">×</i> Lost carrier</span>
          <span><i aria-hidden="true">↔</i> Forwarding span</span>
          <span><i aria-hidden="true">Ⅱ</i> Discarding port</span>
        </figcaption>
      </figure>
      <div class="canopy-reading" role="status" aria-atomic="true"></div>
    </div>
    <button class="canopy-toggle" type="button" aria-expanded="false" aria-controls="canopy-log">Port log and return test for all three readings</button>
    <div id="canopy-log">
      <p>In this fictional network, Alder stays the root at cost 0. The Alder–Birch span keeps forwarding. A1 is designated and B1 is Birch’s root port at cost 4. Birch’s B2 stays designated and forwarding.</p>
      <table>
        <caption>The Canopy · VLAN 10 port log</caption>
        <thead><tr><th scope="col">Reading</th><th scope="col">What changed</th></tr></thead>
        <tbody>
          ${observations.map(step => `<tr><th scope="row">${step.name}</th><td>${step.ports}</td></tr>`).join('')}
          <tr><th scope="row">Probe</th><td>Cedar sends probe AC-loss-1 through Birch to Alder. The probe arrives at A3. The return path is still unconfirmed.
            <span>C3 → C2 → B2 → B1 → A1 → A3</span></td></tr>
          <tr><th scope="row">Echo</th><td>Alder’s matching reply to AC-loss-1 arrives at C3. That fresh echo confirms this round trip.
            <span>A3 → A1 → B1 → B2 → C2 → C3</span></td></tr>
        </tbody>
      </table>
    </div>`;
  const steps = page.querySelector('.canopy-steps')!;
  const status = page.querySelector('.canopy-reading')!;
  function show(step: typeof observations[number]) {
    page.dataset['step'] = step.name;
    for (const button of steps.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.textContent === step.name));
    }
    status.innerHTML = `<strong>${step.name} · ${step.title}</strong><p>${step.reading}</p><p>${step.proof}</p>`;
  }
  for (const step of observations) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = step.name;
    button.addEventListener('click', () => show(step));
    steps.append(button);
  }
  show(observations[0]);
  const toggle = page.querySelector('.canopy-toggle')!;
  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
  });
  return page;
}
