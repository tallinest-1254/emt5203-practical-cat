/*
 * app.js - connects the page to the mathematics.
 *
 * The flow is always the same:
 *   read the input boxes  ->  validate  ->  solve (calc.js)  ->  show numbers and pictures
 */

'use strict';

const $ = (id) => document.getElementById(id);
const ANGLES = ['tp1', 'tp2', 'ts1', 'ts2'];

// Last valid results, reused by the export buttons and when a tab is reopened.
const current = { stress: null, rosette: null };

// ---------------------------------------------------------------------------
// Shared by the two calculator tabs
// ---------------------------------------------------------------------------

/** Show the message under each box, or clear it. */
function showErrors(names, errors) {
  for (const name of names) {
    $(`${name}-error`).textContent = errors[name] || '';
    $(name).setAttribute('aria-invalid', errors[name] ? 'true' : 'false');
    $(name).setAttribute('aria-describedby', `${name}-error`);
  }
}

/** Show warnings, dim the pictures when an input is invalid. */
function showStatus(tab, check) {
  $(`${tab}-invalid`).hidden = check.ok;
  $(`${tab}-output`).classList.toggle('stale', !check.ok);
  $(`${tab}-warnings`).hidden = check.warnings.length === 0;
  $(`${tab}-warnings`).textContent = check.warnings.join(' ');
}

/** Write every value into the cell marked data-out="name". No result: show a dash. */
function showValues(tab, result) {
  for (const cell of document.querySelectorAll(`#${tab} [data-out]`)) {
    const value = result ? result[cell.dataset.out] : undefined;
    const undefinedAngle = value === null;
    cell.classList.toggle('undefined', undefinedAngle);
    if (value === undefined) cell.textContent = '\u2013';
    else if (undefinedAngle) cell.textContent = 'Undefined (all planes are principal)';
    else cell.textContent = Calc.format(value);
  }
}

function showSteps(id, steps) {
  $(id).querySelector('ol').innerHTML = steps.map((step) => `<li>${step}</li>`).join('');
}

// ---------------------------------------------------------------------------
// Tab 1: stress
// ---------------------------------------------------------------------------

function updateStress() {
  const names = ['sx', 'sy', 'txy', 'theta'];
  const raw = Object.fromEntries(names.map((name) => [name, $(name).value]));
  const check = Calc.validateStress(raw);
  showErrors(names, check.errors);
  showStatus('stress', check);
  if (!check.ok) {
    current.stress = null;
    showValues('stress', null);
    $('stress-check').textContent = '';
    showSteps('stress-steps', []);
    return;
  }

  const { sx, sy, txy, theta } = check.values;
  const r = Calc.solveStress(sx, sy, txy, theta);
  current.stress = r;

  showValues('stress', r);
  const residual = Calc.stressInvariantResidual(r);
  $('stress-check').textContent = residual < 1e-6
    ? 'Self-check passed: the stress invariants are the same on the rotated plane.'
    : 'Self-check failed: the stress invariants changed on rotation. Do not use these results.';
  drawStressPictures(r);
  showSteps('stress-steps', stressSteps(r));
}

function drawStressPictures(r) {
  if ($('stress').hidden) return;              // Plotly cannot measure a hidden box
  drawStressCircle($('stress-circle'), r, r.theta, setTheta);

  // Both elements use one arrow scale, so their arrow lengths can be compared.
  const scale = Math.max(Math.abs(r.s1), Math.abs(r.s2), 1e-9);
  drawElement($('stress-element'), {
    theta: r.theta, sn: r.sTheta, sn90: r.sTheta90, t: r.tTheta, scale, showValues: true,
    names: { angle: '\u03B8', sn: '\u03C3_\u03B8', sn90: '\u03C3_\u03B8+90\u00B0', t: '\u03C4_\u03B8' },
    title: `Stress element rotated ${Calc.format(r.theta)} degrees`
  });
  drawElement($('principal-element'), {
    theta: r.tp1 === null ? 0 : r.tp1, sn: r.s1, sn90: r.s2, t: 0, scale, showValues: true,
    names: { angle: '\u03B8_p1', sn: '\u03C3_1', sn90: '\u03C3_2', t: '\u03C4' },
    title: 'Principal stress element'
  });
}

/** Move the plane to an angle, from the slider, a preset or a click on the circle. */
function setTheta(angle) {
  const rounded = Math.round(angle * 100) / 100;
  $('theta').value = rounded;
  $('theta-slider').value = rounded;
  updateStress();
}

/** The working for the current inputs, with numbers substituted. */
function stressSteps(r) {
  const f = (v) => Calc.format(v);
  const b = (v) => (v < 0 ? `(${f(v)})` : f(v));     // brackets round negative numbers
  const half = (r.sx - r.sy) / 2;
  const steps = [
    `C = (${f(r.sx)} + ${b(r.sy)}) / 2 = ${f(r.C)} MPa (Eq. 1)`,
    `(σ<sub>x</sub> − σ<sub>y</sub>) / 2 = (${f(r.sx)} − ${b(r.sy)}) / 2 = ${f(half)} MPa`,
    `R = √(${b(half)}² + ${b(r.txy)}²) = ${f(r.R)} MPa (Eq. 1)`,
    `σ₁ = ${f(r.C)} + ${f(r.R)} = ${f(r.s1)} MPa, σ₂ = ${f(r.C)} − ${f(r.R)} = ${f(r.s2)} MPa (Eq. 2)`
  ];
  if (r.tp1 === null) {
    steps.push('R = 0, so every plane is principal and no direction is calculated.');
  } else {
    steps.push(
      `θ<sub>p1</sub> = ½ atan2(2 × ${b(r.txy)}, ${f(r.sx - r.sy)}) = ${f(r.tp1)}°, ` +
      `θ<sub>p2</sub> = ${f(r.tp2)}° (Eq. 3)`,
      `θ<sub>s1</sub> = ${f(r.ts1)}°, θ<sub>s2</sub> = ${f(r.ts2)}° (Eq. 4)`
    );
  }
  steps.push(
    `τ<sub>max</sub> = R = ${f(r.tmax)} MPa in the plane. With σ₃ = 0, τ<sub>abs</sub> = ` +
      `(${f(Math.max(r.s1, r.s2, 0))} − ${b(Math.min(r.s1, r.s2, 0))}) / 2 = ${f(r.tabs)} MPa (Eq. 5)`,
    `2θ = ${f(2 * r.theta)}°, cos 2θ = ${Calc.format(Math.cos(2 * r.theta * Calc.RAD), 5)}, ` +
      `sin 2θ = ${Calc.format(Math.sin(2 * r.theta * Calc.RAD), 5)}`,
    `σ<sub>θ</sub> = ${f(r.C)} + ${b(half)} cos 2θ + ${b(r.txy)} sin 2θ = ${f(r.sTheta)} MPa (Eq. 6)`,
    `σ<sub>θ+90°</sub> = ${f(r.C)} − ${b(half)} cos 2θ − ${b(r.txy)} sin 2θ = ${f(r.sTheta90)} MPa (Eq. 7)`,
    `τ<sub>θ</sub> = −${b(half)} sin 2θ + ${b(r.txy)} cos 2θ = ${f(r.tTheta)} MPa (Eq. 8)`
  );
  return steps;
}

// ---------------------------------------------------------------------------
// Tab 2: strain rosette
// ---------------------------------------------------------------------------

const rosetteType = () => document.querySelector('input[name="type"]:checked').value;

function updateRosette() {
  const type = rosetteType();
  const angles = Calc.GAUGE_ANGLES[type];
  for (const tag of document.querySelectorAll('[data-angle]')) {
    tag.textContent = `${angles[tag.dataset.angle]}\u00B0`;
  }
  $('delta-note').hidden = type !== 'delta';

  const names = ['ea', 'eb', 'ec', 'E', 'nu'];
  const raw = Object.fromEntries(names.map((name) => [name, $(name).value]));
  const check = Calc.validateRosette(raw);
  showErrors(names, check.errors);
  showStatus('rosette', check);
  if (!check.ok) {
    current.rosette = null;
    showValues('rosette', null);
    $('rosette-check').textContent = '';
    showSteps('rosette-steps', []);
    return;
  }

  const { ea, eb, ec, E, nu } = check.values;
  const r = Calc.solveRosette(type, ea, eb, ec, E, nu);
  current.rosette = r;

  showValues('rosette', r);
  const residual = Calc.rosetteResidual(r);
  $('rosette-check').textContent = residual < 1e-6
    ? 'Self-check passed: the direct formulas (Eq. 16 or 17) and G \u03B3max give the same results.'
    : 'Self-check failed: two routes to the same answer disagree. Do not use these results.';
  drawRosettePictures(r);
  showSteps('rosette-steps', rosetteSteps(r));
}

function drawRosettePictures(r) {
  if ($('rosette').hidden) return;
  drawRosette($('rosette-drawing'), r.type, r);
  drawStrainCircle($('strain-circle'), r);
  drawStressCircle($('rosette-stress-circle'), r, null, null);
}

function rosetteSteps(r) {
  const f = (v) => Calc.format(v);
  const b = (v) => (v < 0 ? `(${f(v)})` : f(v));
  const k = Calc.format(r.k, 6);
  const nu = r.nu < 0 ? `(${Calc.format(r.nu, 3)})` : Calc.format(r.nu, 3);
  const steps = [`ε<sub>x</sub> = ε<sub>a</sub> = ${f(r.ex)} με`];
  if (r.type === 'rectangular') {
    steps.push(
      `ε<sub>y</sub> = ε<sub>c</sub> = ${f(r.ey)} με`,
      `γ<sub>xy</sub> = 2 × ${b(r.eb)} − (${f(r.ea)} + ${b(r.ec)}) = ${f(r.gxy)} με (Eq. 12)`
    );
  } else {
    steps.push(
      `ε<sub>y</sub> = (2 × ${b(r.eb)} + 2 × ${b(r.ec)} − ${b(r.ea)}) / 3 = ${f(r.ey)} με (Eq. 13)`,
      `γ<sub>xy</sub> = 2 (${f(r.eb)} − ${b(r.ec)}) / √3 = ${f(r.gxy)} με (Eq. 13)`
    );
  }
  steps.push(
    `Centre = (${f(r.ex)} + ${b(r.ey)}) / 2 = ${f(r.eAvg)} με, radius = ` +
      `√(${b((r.ex - r.ey) / 2)}² + ${b(r.gxy / 2)}²) = ${f(r.eR)} με (Eq. 14)`,
    `ε₁ = ${f(r.e1)} με, ε₂ = ${f(r.e2)} με, γ<sub>max</sub> = 2 × ${f(r.eR)} = ${f(r.gmax)} με (Eq. 15)`,
    r.tp1 === null
      ? 'The radius is 0, so every plane is principal and no direction is calculated.'
      : `θ<sub>p1</sub> = ½ atan2(${f(r.gxy)}, ${f(r.ex - r.ey)}) = ${f(r.tp1)}°, θ<sub>p2</sub> = ${f(r.tp2)}° (Eq. 15)`,
    `G = ${f(r.E)} / (2 (1 + ${nu})) = ${f(r.G)} GPa (Eq. 18)`,
    `10⁻³E / (1 − ν²) = ${k} MPa per με`,
    `σ<sub>x</sub> = ${k} (${f(r.ex)} + ${nu} × ${b(r.ey)}) = ${f(r.sx)} MPa, ` +
      `σ<sub>y</sub> = ${k} (${f(r.ey)} + ${nu} × ${b(r.ex)}) = ${f(r.sy)} MPa (Eq. 19)`,
    `τ<sub>xy</sub> = 10⁻³ × ${f(r.G)} × ${b(r.gxy)} = ${f(r.txy)} MPa (Eq. 18)`,
    `σ₁ = ${k} (${f(r.e1)} + ${nu} × ${b(r.e2)}) = ${f(r.s1)} MPa, ` +
      `σ₂ = ${k} (${f(r.e2)} + ${nu} × ${b(r.e1)}) = ${f(r.s2)} MPa (Eq. 20)`,
    `τ<sub>max</sub> = (${f(r.s1)} − ${b(r.s2)}) / 2 = ${f(r.tmax)} MPa, τ<sub>abs</sub> = ${f(r.tabs)} MPa with σ₃ = 0`,
    `ε<sub>z</sub> = −ν / (1 − ν) × (${f(r.ex)} + ${b(r.ey)}) = ${f(r.ez)} με (Eq. 21)`
  );
  return steps;
}

// ---------------------------------------------------------------------------
// Tab 3: validation
// ---------------------------------------------------------------------------

/** Name and unit of every compared quantity. */
const QUANTITY = {
  C: ['Centre C', 'MPa'], R: ['Radius R', 'MPa'],
  s1: ['σ<sub>1</sub>', 'MPa'], s2: ['σ<sub>2</sub>', 'MPa'],
  tmax: ['τ<sub>max</sub>', 'MPa'], tabs: ['τ<sub>abs</sub>', 'MPa'],
  tp1: ['θ<sub>p1</sub>', '°'], tp2: ['θ<sub>p2</sub>', '°'],
  ts1: ['θ<sub>s1</sub>', '°'], ts2: ['θ<sub>s2</sub>', '°'],
  sTheta: ['σ<sub>θ</sub>', 'MPa'], sTheta90: ['σ<sub>θ+90°</sub>', 'MPa'], tTheta: ['τ<sub>θ</sub>', 'MPa'],
  ex: ['ε<sub>x</sub>', 'με'], ey: ['ε<sub>y</sub>', 'με'], gxy: ['γ<sub>xy</sub>', 'με'],
  e1: ['ε<sub>1</sub>', 'με'], e2: ['ε<sub>2</sub>', 'με'],
  gmax: ['γ<sub>max</sub>', 'με'], ez: ['ε<sub>z</sub>', 'με'], G: ['G', 'GPa'],
  sx: ['σ<sub>x</sub>', 'MPa'], sy: ['σ<sub>y</sub>', 'MPa'], txy: ['τ<sub>xy</sub>', 'MPa']
};

function describeInputs(testCase) {
  const i = testCase.input;
  const f = (v) => String(v).replace('-', '\u2212');
  if (testCase.kind === 'stress') {
    return `σ<sub>x</sub> = ${f(i.sx)} MPa, σ<sub>y</sub> = ${f(i.sy)} MPa, ` +
      `τ<sub>xy</sub> = ${f(i.txy)} MPa, θ = ${f(i.theta)}°`;
  }
  const angles = Object.values(Calc.GAUGE_ANGLES[i.type]).join('°/');
  return `${i.type === 'delta' ? 'Delta' : 'Rectangular'} (${angles}°), ε<sub>a</sub> = ${f(i.ea)} με, ` +
    `ε<sub>b</sub> = ${f(i.eb)} με, ε<sub>c</sub> = ${f(i.ec)} με, E = ${i.E} GPa, ν = ${i.nu.toFixed(2)}`;
}

function caseTable(testCase, outcome) {
  const rows = outcome.rows.map((row) => {
    const [name, unit] = QUANTITY[row.key];
    const percent = row.hand === 0 ? '\u2013' : Calc.format(100 * row.error / Math.abs(row.hand), 3);
    return `<tr><td>${name}</td><td class="r">${Calc.format(row.hand)}</td>` +
      `<td class="r">${Calc.format(row.app, 4)}</td><td>${unit}</td>` +
      `<td class="r">${Calc.format(row.error, 4)}</td><td class="r hide-small">${percent}</td>` +
      `<td class="${row.pass ? 'pass' : 'fail'}">${row.pass ? 'Pass' : 'Fail'}</td></tr>`;
  }).join('');
  return `<div class="case-head"><h3>${testCase.title}</h3>` +
    `<button type="button" data-load="${testCase.id}">Open in the solver</button></div>` +
    `<p class="case-inputs">Inputs: ${describeInputs(testCase)}</p>` +
    '<div class="scroll"><table class="grid"><thead><tr><th>Quantity</th><th class="r">Hand</th>' +
    '<th class="r">App</th><th>Unit</th><th class="r">Error</th><th class="r hide-small">Error %</th>' +
    `<th>Result</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function runValidation() {
  const outcomes = Calc.SUBMITTED_CASES.map((testCase) => {
    const outcome = Calc.runCase(testCase);
    $(testCase.id).querySelector('.case-body').innerHTML = caseTable(testCase, outcome);
    return outcome;
  });

  const rows = outcomes.flatMap((outcome) => outcome.rows);
  const passedCases = outcomes.filter((outcome) => outcome.pass).length;
  const passedRows = rows.filter((row) => row.pass).length;
  const largest = Math.max(...rows.map((row) => row.error));
  $('validation-summary').textContent =
    `${passedCases} of ${outcomes.length} cases pass. ${passedRows} of ${rows.length} values agree ` +
    `with the hand calculation. Largest difference: ${largest.toFixed(4)}.`;
  $('validation-summary').classList.toggle('failed', passedCases < outcomes.length);

  $('regression-body').innerHTML = Calc.REGRESSION_CASES
    .map((testCase) => `<div class="case">${caseTable(testCase, Calc.runCase(testCase))}</div>`).join('');
}

/** Copy a case into the matching calculator and go there. */
function loadCase(id) {
  const testCase = [...Calc.SUBMITTED_CASES, ...Calc.REGRESSION_CASES].find((c) => c.id === id);
  const i = testCase.input;
  if (testCase.kind === 'stress') {
    loadStress(i.sx, i.sy, i.txy, i.theta);
    openTab('stress');
  } else {
    loadRosette(i.type, i.ea, i.eb, i.ec, i.E, i.nu);
    openTab('rosette');
  }
  window.scrollTo(0, 0);
}

function loadStress(sx, sy, txy, theta) {
  $('sx').value = sx;
  $('sy').value = sy;
  $('txy').value = txy;
  setTheta(theta);
}

function loadRosette(type, ea, eb, ec, E, nu) {
  document.querySelector(`input[name="type"][value="${type}"]`).checked = true;
  $('ea').value = ea;
  $('eb').value = eb;
  $('ec').value = ec;
  $('E').value = E;
  $('nu').value = nu;
  $('material').value = '';
  updateRosette();
}

// ---------------------------------------------------------------------------
// Tab 4: theory pictures (fixed)
// ---------------------------------------------------------------------------

function drawTheoryPictures() {
  drawElement($('theory-element'), {
    theta: 0, sn: 1, sn90: 1, t: 1, scale: 1, showValues: false,
    names: { angle: '', sn: '+\u03C3_x', sn90: '+\u03C3_y', t: '+\u03C4_xy' },
    title: 'Element with all stresses positive'
  });
  drawStressCircle($('theory-circle'), Calc.solveStress(100, -20, 80, 30), 30, null);
  drawRosette($('theory-rect'), 'rectangular', null);
  drawRosette($('theory-delta'), 'delta', null);
}

// ---------------------------------------------------------------------------
// Tabs. The open tab is kept in the address (#/rosette) so it can be linked to.
// The slash stops the browser from scrolling to the element with that id.
// ---------------------------------------------------------------------------

const TABS = ['stress', 'rosette', 'validation', 'theory'];

function openTab(name) {
  for (const tab of TABS) {
    const selected = tab === name;
    $(tab).hidden = !selected;
    $(`tab-${tab}`).setAttribute('aria-selected', String(selected));
    $(`tab-${tab}`).tabIndex = selected ? 0 : -1;
  }
  $(`tab-${name}`).scrollIntoView({ block: 'nearest', inline: 'nearest' });
  history.replaceState(null, '', `#/${name}`);
  // Pictures can only be sized once their tab is visible.
  if (name === 'stress' && current.stress) drawStressPictures(current.stress);
  if (name === 'rosette' && current.rosette) drawRosettePictures(current.rosette);
  if (name === 'theory') drawTheoryPictures();
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

function saveCsv(fileName, rows) {
  // The leading \uFEFF tells Excel that the file is UTF-8.
  const text = '\uFEFF' + rows.map((row) => row.map((cell) => `"${cell}"`).join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(link.href);
}

const plainName = (key) => QUANTITY[key][0].replace(/<[^>]+>/g, '');

function resultRows(result, inputs, outputs) {
  const rows = [['Quantity', 'Value', 'Unit'], ...inputs];
  for (const key of outputs) {
    rows.push([plainName(key), result[key] === null ? 'undefined' : result[key].toFixed(4), QUANTITY[key][1]]);
  }
  return rows;
}

function saveStressCsv() {
  const r = current.stress;
  if (!r) return;
  saveCsv('stress-results.csv', resultRows(r, [
    ['Input σx', r.sx, 'MPa'], ['Input σy', r.sy, 'MPa'], ['Input τxy', r.txy, 'MPa'], ['Input θ', r.theta, '°']
  ], ['C', 'R', 's1', 's2', 'tp1', 'tp2', 'tmax', 'ts1', 'ts2', 'tabs', 'sTheta', 'sTheta90', 'tTheta']));
}

function saveRosetteCsv() {
  const r = current.rosette;
  if (!r) return;
  saveCsv('rosette-results.csv', resultRows(r, [
    ['Rosette type', r.type, ''], ['Input εa', r.ea, 'με'], ['Input εb', r.eb, 'με'], ['Input εc', r.ec, 'με'],
    ['Input E', r.E, 'GPa'], ['Input ν', r.nu, '']
  ], ['ex', 'ey', 'gxy', 'ez', 'e1', 'e2', 'gmax', 'tp1', 'tp2', 'G', 'sx', 'sy', 'txy', 's1', 's2', 'tmax', 'tabs']));
}

function saveValidationCsv() {
  const rows = [['Case', 'Quantity', 'Hand', 'App', 'Unit', 'Error', 'Result']];
  for (const testCase of Calc.SUBMITTED_CASES) {
    for (const row of Calc.runCase(testCase).rows) {
      rows.push([testCase.title, plainName(row.key), row.hand.toFixed(2), row.app.toFixed(4),
        QUANTITY[row.key][1], row.error.toFixed(4), row.pass ? 'Pass' : 'Fail']);
    }
  }
  saveCsv('validation-results.csv', rows);
}

function savePng(plotId, fileName) {
  if (typeof Plotly === 'undefined') return;
  const plot = $(plotId);
  Plotly.downloadImage(plot, {
    format: 'png', scale: 3, width: plot.clientWidth, height: plot.clientHeight, filename: fileName
  });
}

// ---------------------------------------------------------------------------
// Start: connect the controls, then draw everything once
// ---------------------------------------------------------------------------

function start() {
  // Stress inputs. Slider and number box always show the same angle.
  $('stress-form').addEventListener('input', updateStress);
  $('stress-form').addEventListener('submit', (event) => event.preventDefault());
  $('theta-slider').addEventListener('input', () => {
    $('theta').value = $('theta-slider').value;
    updateStress();
  });
  $('theta').addEventListener('input', () => {
    updateStress();
    if (current.stress) $('theta-slider').value = current.stress.theta;
  });
  // On leaving the box, 390 becomes 30, the same plane inside the slider's range.
  $('theta').addEventListener('change', () => {
    if (current.stress) $('theta').value = current.stress.theta;
  });
  $('stress-presets').addEventListener('click', (event) => {
    const preset = event.target.dataset.preset;
    if (preset) loadStress(...preset.split(',').map(Number));
  });

  // Rosette inputs
  $('rosette-form').addEventListener('submit', (event) => event.preventDefault());
  $('rosette-form').addEventListener('input', (event) => {
    if (event.target.id === 'material') {
      if (!event.target.value) return;
      [$('E').value, $('nu').value] = event.target.value.split(',');
    } else if (event.target.id === 'E' || event.target.id === 'nu') {
      $('material').value = '';                // typed values are no longer the preset
    }
    updateRosette();
  });
  $('rosette-presets').addEventListener('click', (event) => {
    const preset = event.target.dataset.preset;
    if (!preset) return;
    const [type, ...numbers] = preset.split(',');
    loadRosette(type, ...numbers.map(Number));
  });

  // Validation
  $('run-checks').addEventListener('click', runValidation);
  $('validation').addEventListener('click', (event) => {
    if (event.target.dataset.load) loadCase(event.target.dataset.load);
  });

  // Export
  $('stress-csv').addEventListener('click', saveStressCsv);
  $('rosette-csv').addEventListener('click', saveRosetteCsv);
  $('validation-csv').addEventListener('click', saveValidationCsv);
  $('stress-png').addEventListener('click', () => savePng('stress-circle', 'mohr-circle-stress'));
  $('strain-png').addEventListener('click', () => savePng('strain-circle', 'mohr-circle-strain'));
  $('rosette-stress-png').addEventListener('click', () => savePng('rosette-stress-circle', 'mohr-circle-rosette-stress'));

  // Tabs: click, or left and right arrow keys
  TABS.forEach((name, index) => {
    $(`tab-${name}`).addEventListener('click', () => openTab(name));
    $(`tab-${name}`).addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      const next = TABS[(index + step + TABS.length) % TABS.length];
      openTab(next);
      $(`tab-${next}`).focus();
    });
  });

  // Label positions depend on the plot width, so redraw after a resize.
  let timer;
  let width = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === width) return;   // phones fire this when the address bar hides
    width = window.innerWidth;
    clearTimeout(timer);
    timer = setTimeout(() => openTab(TABS.find((name) => !$(name).hidden)), 150);
  });

  updateStress();
  updateRosette();
  runValidation();
  const requested = location.hash.slice(2);
  openTab(TABS.includes(requested) ? requested : 'stress');
}

document.addEventListener('DOMContentLoaded', start);
