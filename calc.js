/*
 * calc.js - all the mathematics of the app, and nothing else.
 *
 * Every function here is pure: numbers in, numbers out. Nothing in this file
 * touches the web page, so it can be tested on its own with:   node calc.js
 *
 * Equation numbers (Eq. 1 to Eq. 23) match the Theory tab and README.
 *
 * Units:        stress MPa, Young's modulus GPa, strain microstrain, angle degrees
 * Signs:        tension positive; angles counterclockwise from +x;
 *               positive txy acts upward on the +x face
 */

'use strict';

// ---------------------------------------------------------------------------
// 1. Small helpers
// ---------------------------------------------------------------------------

const RAD = Math.PI / 180;      // multiply degrees by this to get radians
const ZERO_RADIUS = 1e-9;       // a Mohr's circle smaller than this is a point
const MAX_INPUT = 1e6;          // anything bigger is almost certainly a unit mistake

/** Bring a plane angle into (-90, 90]. A plane repeats every 180 degrees. */
function normalizeAngle90(deg) {
  let a = deg % 180;
  if (a > 90) a -= 180;
  if (a <= -90) a += 180;
  return a;
}

/** Bring a typed angle into (-180, 180]. */
function normalizeAngle180(deg) {
  let a = deg % 360;
  if (a > 180) a -= 360;
  if (a <= -180) a += 360;
  return a;
}

/** Round for display only. Avoids showing "-0.00". Calculations never use this. */
function format(value, decimals = 2) {
  const text = value.toFixed(decimals);
  const isZero = Number(text) === 0;
  return isZero ? (0).toFixed(decimals) : text.replace('-', '\u2212');
}

// ---------------------------------------------------------------------------
// 2. Two-dimensional stress (Eqs. 1 to 9)
// ---------------------------------------------------------------------------

/** Normal and shear stress on the plane whose normal is at thetaDeg (Eqs. 6-8). */
function stressOnPlane(sx, sy, txy, thetaDeg) {
  const twoTheta = 2 * thetaDeg * RAD;
  const average = (sx + sy) / 2;
  const halfDiff = (sx - sy) / 2;
  const cos = Math.cos(twoTheta);
  const sin = Math.sin(twoTheta);
  return {
    sTheta:   average + halfDiff * cos + txy * sin,   // Eq. 6
    sTheta90: average - halfDiff * cos - txy * sin,   // Eq. 7
    tTheta:  -halfDiff * sin + txy * cos              // Eq. 8
  };
}

/** Principal and maximum-shear plane angles, or null when every plane is principal. */
function principalAngles(shearTerm, normalTerm, radius) {
  if (radius < ZERO_RADIUS) {
    return { tp1: null, tp2: null, ts1: null, ts2: null };
  }
  // atan2 keeps the signs of both terms, so the angle always belongs to the
  // LARGER principal value. It also copes with normalTerm = 0.
  const tp1 = 0.5 * Math.atan2(shearTerm, normalTerm) / RAD;   // Eq. 3 or 15
  return {
    tp1: normalizeAngle90(tp1),
    tp2: normalizeAngle90(tp1 + 90),
    ts1: normalizeAngle90(tp1 - 45),    // shear = +R here (Eq. 4)
    ts2: normalizeAngle90(tp1 + 45)     // shear = -R here (Eq. 4)
  };
}

/** Half the largest difference between the three principal stresses (Eq. 5). */
function absoluteMaxShear(s1, s2) {
  const s3 = 0;                         // plane stress: the free surface carries none
  return (Math.max(s1, s2, s3) - Math.min(s1, s2, s3)) / 2;
}

/** Complete solution of a plane-stress state. */
function solveStress(sx, sy, txy, thetaDeg) {
  const C = (sx + sy) / 2;                              // Eq. 1, centre
  const R = Math.hypot((sx - sy) / 2, txy);             // Eq. 1, radius
  const s1 = C + R;                                     // Eq. 2
  const s2 = C - R;                                     // Eq. 2
  return {
    sx, sy, txy, theta: thetaDeg,
    C, R, s1, s2, s3: 0,
    tmax: R,                                            // maximum in-plane shear
    tabs: absoluteMaxShear(s1, s2),                     // absolute maximum shear
    ...principalAngles(2 * txy, sx - sy, R),
    ...stressOnPlane(sx, sy, txy, thetaDeg)
  };
}

// ---------------------------------------------------------------------------
// 3. Strain rosettes (Eqs. 10 to 21)
// ---------------------------------------------------------------------------

/** Gauge directions, degrees counterclockwise from +x. */
const GAUGE_ANGLES = {
  rectangular: { a: 0, b: 45, c: 90 },
  delta:       { a: 0, b: 60, c: 120 }
};

/** Three gauge readings to ex, ey and ENGINEERING shear strain gxy. */
function rosetteToStrain(type, ea, eb, ec) {
  if (type === 'rectangular') {                         // Eq. 12
    return { ex: ea, ey: ec, gxy: 2 * eb - (ea + ec) };
  }
  return {                                              // Eq. 13, delta
    ex: ea,
    ey: (2 * eb + 2 * ec - ea) / 3,
    gxy: 2 * (eb - ec) / Math.sqrt(3)
  };
}

/** Principal strains straight from the readings, used only as a cross-check. */
function directPrincipalStrains(type, ea, eb, ec) {
  let mean, radius;
  if (type === 'rectangular') {                         // Eq. 16
    mean = (ea + ec) / 2;
    radius = Math.hypot(ea - ec, 2 * eb - ea - ec) / 2;
  } else {                                              // Eq. 17
    mean = (ea + eb + ec) / 3;
    radius = Math.SQRT2 / 3 * Math.hypot(ea - eb, eb - ec, ec - ea);
  }
  return { e1: mean + radius, e2: mean - radius };
}

/** Complete solution of a rosette on an isotropic, linear-elastic free surface. */
function solveRosette(type, ea, eb, ec, E, nu) {
  const { ex, ey, gxy } = rosetteToStrain(type, ea, eb, ec);

  // Mohr's circle of strain. Its vertical axis is gamma/2, hence gxy / 2.
  const eAvg = (ex + ey) / 2;                           // Eq. 14
  const eR = Math.hypot((ex - ey) / 2, gxy / 2);        // Eq. 14
  const e1 = eAvg + eR;                                 // Eq. 15
  const e2 = eAvg - eR;                                 // Eq. 15

  // Hooke's law for plane stress. 1 GPa x 1 microstrain = 0.001 MPa.
  const G = E / (2 * (1 + nu));                         // Eq. 18, GPa
  const k = E * 1e-3 / (1 - nu * nu);                   // MPa per microstrain
  const sx = k * (ex + nu * ey);                        // Eq. 19
  const sy = k * (ey + nu * ex);                        // Eq. 19
  const txy = G * 1e-3 * gxy;                           // Eq. 18
  const s1 = k * (e1 + nu * e2);                        // Eq. 20
  const s2 = k * (e2 + nu * e1);                        // Eq. 20

  return {
    type, ea, eb, ec, E, nu,
    ex, ey, gxy, eAvg, eR, e1, e2,
    gmax: 2 * eR,                                       // Eq. 15
    ez: -nu / (1 - nu) * (ex + ey),                     // Eq. 21
    ...principalAngles(gxy, ex - ey, eR),
    G, k, sx, sy, txy, s1, s2, s3: 0,
    tmax: (s1 - s2) / 2,                                // Eq. 21
    tabs: absoluteMaxShear(s1, s2)                      // Eq. 5
  };
}

// ---------------------------------------------------------------------------
// 4. Self-checks: things that must be true for ANY input (Eqs. 9, 22, 23)
// ---------------------------------------------------------------------------

/** Largest residual of the stress invariants, relative to the size of the stresses. */
function stressInvariantResidual(r) {
  const size = Math.max(1, Math.abs(r.sx), Math.abs(r.sy), Math.abs(r.txy));
  const i1 = (r.sTheta + r.sTheta90) - (r.sx + r.sy);
  const i2 = (r.sTheta * r.sTheta90 - r.tTheta ** 2) - (r.sx * r.sy - r.txy ** 2);
  const onCircle = (r.sTheta - r.C) ** 2 + r.tTheta ** 2 - r.R ** 2;
  return Math.max(Math.abs(i1) / size, Math.abs(i2) / size ** 2, Math.abs(onCircle) / size ** 2);
}

/** Largest disagreement between independent routes through the rosette solution. */
function rosetteResidual(r) {
  const direct = directPrincipalStrains(r.type, r.ea, r.eb, r.ec);
  const viaStress = solveStress(r.sx, r.sy, r.txy, 0);  // principals from sx, sy, txy
  const strainSize = Math.max(1, Math.abs(r.ea), Math.abs(r.eb), Math.abs(r.ec));
  const stressSize = Math.max(1, Math.abs(r.sx), Math.abs(r.sy), Math.abs(r.txy));
  return Math.max(
    Math.abs(direct.e1 - r.e1) / strainSize,            // Eq. 16/17 against Eq. 15
    Math.abs(direct.e2 - r.e2) / strainSize,
    Math.abs(viaStress.s1 - r.s1) / stressSize,         // Eq. 2 against Eq. 20
    Math.abs(viaStress.s2 - r.s2) / stressSize,
    Math.abs(r.tmax - r.G * 1e-3 * r.gmax) / stressSize // Eq. 23
  );
}

// ---------------------------------------------------------------------------
// 5. Input checking
// ---------------------------------------------------------------------------

/** Turn the text of one input box into a number, or explain why it cannot be. */
function readNumber(text) {
  const trimmed = String(text ?? '').trim();
  // Number('') is 0 in JavaScript, so a blank box must be caught explicitly.
  if (trimmed === '') return { error: 'Enter a number.' };
  const value = Number(trimmed);
  if (!Number.isFinite(value)) return { error: 'Enter a valid number, for example \u221240 or 12.5.' };
  if (Math.abs(value) > MAX_INPUT) return { error: 'Too large. Check the units.' };
  return { value };
}

/** Read several boxes at once. Returns { values, errors }. */
function readAll(raw, names) {
  const values = {};
  const errors = {};
  for (const name of names) {
    const result = readNumber(raw[name]);
    if (result.error) errors[name] = result.error;
    else values[name] = result.value;
  }
  return { values, errors };
}

function validateStress(raw) {
  const { values, errors } = readAll(raw, ['sx', 'sy', 'txy', 'theta']);
  const warnings = [];
  if (!errors.theta) values.theta = normalizeAngle180(values.theta);
  if (['sx', 'sy', 'txy'].some((name) => Math.abs(values[name]) > 2000)) {
    warnings.push('A stress above 2000 MPa is unusually high. Check that the values are in MPa.');
  }
  return { ok: Object.keys(errors).length === 0, values, errors, warnings };
}

function validateRosette(raw) {
  const { values, errors } = readAll(raw, ['ea', 'eb', 'ec', 'E', 'nu']);
  const warnings = [];
  if (!errors.E && values.E <= 0) {
    errors.E = "Young's modulus E must be strictly greater than 0 GPa.";
  }
  if (!errors.nu && (values.nu <= -1 || values.nu >= 0.5)) {
    errors.nu = 'Enter \u22121 < \u03BD < 0.5.';
  }
  if (!errors.nu && values.nu < 0) {
    warnings.push("Negative Poisson's ratio: possible (auxetic materials) but unusual for metals.");
  }
  if (['ea', 'eb', 'ec'].some((name) => Math.abs(values[name]) > 5000)) {
    warnings.push("A reading exceeds 5000 \u03BC\u03B5, a typical elastic limit for metals. Hooke's law may not hold.");
  }
  return { ok: Object.keys(errors).length === 0, values, errors, warnings };
}

// ---------------------------------------------------------------------------
// 6. Validation cases
//
// The "expected" numbers are the results of the hand calculations written out on
// the Validation tab and in the README. They are typed-in constants: nothing in
// this file calculates or updates them.
// ---------------------------------------------------------------------------

const TOLERANCE = { value: 0.01, angle: 0.05 };   // MPa, GPa or microstrain; degrees

/** The four submitted scenarios. */
const SUBMITTED_CASES = [
  {
    id: 'case1', kind: 'stress',
    title: 'Case 1: tension, compression and positive shear',
    input: { sx: 100, sy: -20, txy: 80, theta: 30 },
    expected: {
      C: 40, R: 100, s1: 140, s2: -60, tmax: 100, tabs: 100,
      tp1: 26.57, tp2: -63.43, ts1: -18.43, ts2: 71.57,
      sTheta: 139.28, sTheta90: -59.28, tTheta: -11.96
    }
  },
  {
    id: 'case2', kind: 'stress',
    title: 'Case 2: biaxial compression and negative shear',
    input: { sx: -100, sy: -40, txy: -40, theta: 45 },
    expected: {
      C: -70, R: 50, s1: -20, s2: -120, tmax: 50, tabs: 60,
      tp1: -63.43, tp2: 26.57, ts1: 71.57, ts2: -18.43,
      sTheta: -110, sTheta90: -30, tTheta: 30
    }
  },
  {
    id: 'case3', kind: 'rosette',
    title: 'Case 3: rectangular rosette on steel',
    input: { type: 'rectangular', ea: 800, eb: 900, ec: 200, E: 200, nu: 0.3 },
    expected: {
      ex: 800, ey: 200, gxy: 800, e1: 1000, e2: 0, gmax: 1000, ez: -428.57,
      tp1: 26.57, tp2: -63.43, G: 76.92,
      sx: 189.01, sy: 96.70, txy: 61.54, s1: 219.78, s2: 65.93,
      tmax: 76.92, tabs: 109.89
    }
  },
  {
    id: 'case4', kind: 'rosette',
    title: 'Case 4: delta rosette on aluminium',
    input: { type: 'delta', ea: 400, eb: 100, ec: -200, E: 70, nu: 0.3 },
    expected: {
      ex: 400, ey: -200, gxy: 346.41, e1: 446.41, e2: -246.41, gmax: 692.82, ez: -85.71,
      tp1: 15, tp2: -75, G: 26.92,
      sx: 26.15, sy: -6.15, txy: 9.33, s1: 28.65, s2: -8.65,
      tmax: 18.65, tabs: 18.65
    }
  }
];

/** Course problems. Regression tests only: they are not submitted scenarios. */
const REGRESSION_CASES = [
  {
    id: 'q1', kind: 'stress', title: 'Q1, written CAT',
    input: { sx: 70, sy: 20, txy: 25, theta: 35 },
    expected: {
      C: 45, R: 35.36, s1: 80.36, s2: 9.64, tmax: 35.36, tabs: 40.18,
      tp1: 22.5, tp2: -67.5, ts1: -22.5, ts2: 67.5,
      sTheta: 77.04, sTheta90: 12.96, tTheta: -14.94
    }
  },
  {
    id: 'q2', kind: 'stress', title: 'Q2, written CAT',
    input: { sx: -10, sy: -50, txy: 25, theta: 65 },
    expected: {
      C: -30, R: 32.02, s1: 2.02, s2: -62.02, tmax: 32.02, tabs: 32.02,
      tp1: 25.67, tp2: -64.33, ts1: -19.33, ts2: 70.67,
      sTheta: -23.70, sTheta90: -36.30, tTheta: -31.39
    }
  },
  {
    id: 'q4', kind: 'rosette', title: 'Q4, written CAT',
    input: { type: 'rectangular', ea: 600, eb: 150, ec: -500, E: 70, nu: 0.33 },
    expected: {
      ex: 600, ey: -500, gxy: 200, e1: 609.02, e2: -509.02, gmax: 1118.03, ez: -49.25,
      tp1: 5.15, tp2: -84.85, G: 26.32,
      sx: 34.17, sy: -23.72, txy: 5.26, s1: 34.65, s2: -24.20,
      tmax: 29.42, tabs: 29.42
    }
  },
  {
    id: 'p84', kind: 'rosette', title: 'Problem 8.4, course textbook',
    input: { type: 'delta', ea: 800, eb: 400, ec: 0, E: 68, nu: 0.33 },
    expected: {
      ex: 800, ey: 0, gxy: 461.88, e1: 861.88, e2: -61.88, gmax: 923.76, ez: -394.03,
      tp1: 15, tp2: -75, G: 25.56,
      sx: 61.05, sy: 20.15, txy: 11.81, s1: 64.21, s2: 16.98,
      tmax: 23.61, tabs: 32.11
    }
  }
];

const ANGLE_KEYS = ['tp1', 'tp2', 'ts1', 'ts2'];

/** Solve one case and compare every value with its hand-worked number. */
function runCase(testCase) {
  const i = testCase.input;
  const result = testCase.kind === 'stress'
    ? solveStress(i.sx, i.sy, i.txy, i.theta)
    : solveRosette(i.type, i.ea, i.eb, i.ec, i.E, i.nu);

  const rows = Object.entries(testCase.expected).map(([key, hand]) => {
    const app = result[key];
    const error = Math.abs(app - hand);
    const limit = ANGLE_KEYS.includes(key) ? TOLERANCE.angle : TOLERANCE.value;
    return { key, hand, app, error, pass: error <= limit };
  });

  const residual = testCase.kind === 'stress'
    ? stressInvariantResidual(result)
    : rosetteResidual(result);

  return { rows, residual, pass: rows.every((row) => row.pass) && residual < 1e-6 };
}

// ---------------------------------------------------------------------------
// 7. Export, and the command-line test runner
// ---------------------------------------------------------------------------

const Calc = {
  RAD, ZERO_RADIUS, GAUGE_ANGLES, TOLERANCE, SUBMITTED_CASES, REGRESSION_CASES,
  normalizeAngle90, normalizeAngle180, format,
  stressOnPlane, solveStress, rosetteToStrain, directPrincipalStrains, solveRosette,
  stressInvariantResidual, rosetteResidual,
  validateStress, validateRosette, runCase
};

// In the browser "Calc" is simply a global used by plots.js and app.js.
// The block below runs only in Node.
if (typeof module !== 'undefined') {
  module.exports = Calc;
  if (require.main === module) runTests();
}

function runTests() {
  let failures = 0;
  const check = (name, pass) => {
    if (!pass) failures += 1;
    console.log(`  ${pass ? 'pass' : 'FAIL'}  ${name}`);
  };

  for (const testCase of [...SUBMITTED_CASES, ...REGRESSION_CASES]) {
    const outcome = runCase(testCase);
    console.log(`\n${testCase.title}`);
    console.log('  quantity        hand           app      error');
    for (const row of outcome.rows) {
      if (!row.pass) failures += 1;
      console.log('  ' + row.key.padEnd(9) + row.hand.toFixed(2).padStart(11) +
        row.app.toFixed(4).padStart(14) + row.error.toFixed(4).padStart(11) +
        (row.pass ? '  pass' : '  FAIL'));
    }
    check(`invariant residual ${outcome.residual.toExponential(1)} is below 1e-6`, outcome.residual < 1e-6);
  }

  console.log('\nInput rules');
  const stress = { sx: '1', sy: '1', txy: '1', theta: '0' };
  const rosette = { ea: '1', eb: '1', ec: '1', E: '200', nu: '0.3' };
  check('blank stress input rejected', !validateStress({ ...stress, sx: ' ' }).ok);
  check('text input rejected', !validateStress({ ...stress, sy: 'abc' }).ok);
  check('Infinity rejected', !validateStress({ ...stress, txy: 'Infinity' }).ok);
  check('blank gauge reading rejected', !validateRosette({ ...rosette, eb: '' }).ok);
  check('E = 0 rejected', !validateRosette({ ...rosette, E: '0' }).ok);
  check('E = -5 rejected', !validateRosette({ ...rosette, E: '-5' }).ok);
  check('nu = 0.5 rejected', !validateRosette({ ...rosette, nu: '0.5' }).ok);
  check('nu = -1 rejected', !validateRosette({ ...rosette, nu: '-1' }).ok);
  check('nu = 0.499 accepted', validateRosette({ ...rosette, nu: '0.499' }).ok);
  check('nu = -0.2 accepted with a warning', validateRosette({ ...rosette, nu: '-0.2' }).warnings.length === 1);

  console.log('\nSpecial states');
  const point = solveStress(50, 50, 0, 20);
  check('equal biaxial stress: radius 0, no principal angle', point.R === 0 && point.tp1 === null);
  check('equal biaxial stress: same stress on every plane', Math.abs(point.sTheta - 50) < 1e-9);
  const pureShear = solveStress(0, 0, 40, 0);
  check('pure shear: sx = sy handled, principal plane at 45', Math.abs(pureShear.tp1 - 45) < 1e-9);
  const at = solveStress(100, -20, 80, 0);
  check('shear is +R on the ts1 plane', Math.abs(stressOnPlane(100, -20, 80, at.ts1).tTheta - 100) < 1e-9);
  check('shear is -R on the ts2 plane', Math.abs(stressOnPlane(100, -20, 80, at.ts2).tTheta + 100) < 1e-9);

  console.log(failures === 0 ? '\nALL TESTS PASSED' : `\n${failures} TEST(S) FAILED`);
  process.exitCode = failures === 0 ? 0 : 1;
}
