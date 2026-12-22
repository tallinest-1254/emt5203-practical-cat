/*
 * plots.js - draws the pictures. It never does stress or strain formulas:
 * every number it draws comes from an object returned by calc.js, so the
 * pictures cannot disagree with the tables.
 *
 *   drawMohr()    Mohr's circle (Plotly)
 *   drawElement() rotated stress element (SVG)
 *   drawRosette() strain gauge layout (SVG)
 */

'use strict';

// One colour per kind of quantity, used in every picture.
const COLOR = {
  normal: '#1f5fbf',   // normal stress or strain
  shear:  '#b3261e',   // shear stress or strain
  plane:  '#c98a00',   // the selected plane
  ink:    '#1c2a22',
  muted:  '#5d6b62',
  grid:   '#dfe7dc',
  fill:   'rgba(63, 122, 84, 0.07)'
};

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

// ---------------------------------------------------------------------------
// Mohr's circle
// ---------------------------------------------------------------------------

/**
 * Position on the circle of the plane at angle theta (degrees).
 * The radius starts at 2*tp1 from the axis (point X) and turns by -2*theta.
 * Because the shear axis points DOWN, that appears as a counterclockwise turn,
 * the same sense as the real rotation of the plane.
 */
function pointOnCircle(m, theta) {
  const phi = 2 * (m.tp1 - theta) * Calc.RAD;
  return [m.C + m.R * Math.cos(phi), m.R * Math.sin(phi)];
}

/**
 * Draw Mohr's circle in "div".
 * m = { C, R, tp1, theta (or null), x:[n,t], y:[n,t], names, unit, viewKey, onPick }
 */
function drawMohr(div, m) {
  if (typeof Plotly === 'undefined') {
    div.innerHTML = '<p class="plot-missing">The plotting library did not load, so the circle ' +
      'cannot be drawn. Check the internet connection and reload. All numbers are still correct.</p>';
    return;
  }

  const isPoint = m.tp1 === null;              // zero radius: every plane is principal
  const small = div.clientWidth < 430;
  const height = small ? 340 : 440;
  const margin = { l: 58, r: 12, t: 12, b: 48 };

  // Choose axis ranges so that 1 unit is the same number of pixels both ways.
  const plotW = Math.max(120, div.clientWidth - margin.l - margin.r);
  const plotH = height - margin.t - margin.b;
  const halfRange = isPoint ? Math.max(1, Math.abs(m.C) * 0.25) : m.R * 1.45;
  const pxPerUnit = Math.min(plotW, plotH) / (2 * halfRange);
  const halfX = plotW / 2 / pxPerUnit;
  const halfY = plotH / 2 / pxPerUnit;

  const n = m.names;
  const hover = (label) => `<b>${label}</b><br>${n.normal} = %{x:.2f} ${m.unit}` +
    `<br>${n.shear} = %{y:.2f} ${m.unit}<extra></extra>`;

  const traces = [];
  const labels = [];      // { text, short, at:[n,t], color } placed around the circle below

  if (!isPoint) {
    // The circle itself, one point per degree of plane angle.
    const xs = [], ys = [], angles = [];
    for (let theta = -90; theta <= 90; theta += 1) {
      const [px, py] = pointOnCircle(m, theta);
      xs.push(px); ys.push(py); angles.push(theta);
    }
    traces.push({
      x: xs, y: ys, customdata: angles, mode: 'lines', fill: 'toself', fillcolor: COLOR.fill,
      line: { color: COLOR.ink, width: 2 }, hoveron: 'points',
      hovertemplate: `Plane at \u03B8 = %{customdata}\u00B0<br>${n.normal} = %{x:.2f} ${m.unit}` +
        `<br>${n.shear} = %{y:.2f} ${m.unit}<extra></extra>`
    });

    // Diameter X-Y: the two faces of the original element.
    traces.push({
      x: [m.x[0], m.y[0]], y: [m.x[1], m.y[1]], mode: 'lines',
      line: { color: COLOR.muted, width: 1.5 }, hoverinfo: 'skip'
    });

    // Radius to the selected plane, and the arc showing 2*theta.
    if (m.theta !== null) {
      const p = pointOnCircle(m, m.theta);
      traces.push({
        x: [m.C, p[0]], y: [0, p[1]], mode: 'lines',
        line: { color: COLOR.plane, width: 2.5 }, hoverinfo: 'skip'
      });
      if (Math.abs(m.theta) >= 1) {
        const arc = { C: m.C, R: m.R * 0.3, tp1: m.tp1 };
        const ax = [], ay = [];
        for (let i = 0; i <= 60; i += 1) {
          const [px, py] = pointOnCircle(arc, m.theta * i / 60);
          ax.push(px); ay.push(py);
        }
        traces.push({
          x: ax, y: ay, mode: 'lines', hoverinfo: 'skip',
          line: { color: COLOR.plane, width: 2, dash: 'dot' }
        });
      }
    }

    // Marked points. Each entry: name, label text, position, colour, symbol, plane angle.
    const v = (value) => Calc.format(value, Math.abs(value) >= 1000 ? 0 : 1);
    const points = [
      [n.p1, `${n.p1}<br>${v(m.C + m.R)}`, [m.C + m.R, 0], COLOR.normal, 'diamond', m.tp1],
      [n.p2, `${n.p2}<br>${v(m.C - m.R)}`, [m.C - m.R, 0], COLOR.normal, 'diamond', m.tp1 + 90],
      ['X (x face)', small ? 'X' : `X (${v(m.x[0])}, ${v(m.x[1])})`, m.x, COLOR.ink, 'circle', 0],
      ['Y (y face)', small ? 'Y' : `Y (${v(m.y[0])}, ${v(m.y[1])})`, m.y, COLOR.ink, 'circle', 90],
      [`+${n.smax}`, `+${n.smax}`, [m.C, m.R], COLOR.shear, 'square', m.tp1 - 45],
      [`\u2212${n.smax}`, `\u2212${n.smax}`, [m.C, -m.R], COLOR.shear, 'square', m.tp1 + 45]
    ];
    if (m.theta !== null) {
      const at = pointOnCircle(m, m.theta);
      points.push(['Selected plane', `\u03B8<br>${v(m.theta)}\u00B0`, at, COLOR.plane, 'circle', m.theta]);
    }
    for (const [name, text, at, color, symbol, angle] of points) {
      const selected = name === 'Selected plane';
      traces.push({
        x: [at[0]], y: [at[1]], customdata: [Calc.normalizeAngle90(angle)], mode: 'markers',
        marker: { color, symbol, size: selected ? 14 : 10, line: { color: '#ffffff', width: 2 } },
        hovertemplate: hover(name)
      });
      const short = text.split(/<br>| \(/)[0];   // "X (100, 80)" becomes "X" if space is tight
      labels.push({ text, short, at, color: selected ? '#7a5400' : color, bold: selected });
    }
  }

  // Centre
  traces.push({
    x: [m.C], y: [0], customdata: [null], mode: 'markers',
    marker: { color: COLOR.ink, size: 8, line: { color: '#ffffff', width: 1.5 } },
    hovertemplate: hover('Centre C')
  });

  const annotations = isPoint
    ? [{
        x: m.C, y: 0, yshift: 34, showarrow: false, font: { size: 13, color: COLOR.ink },
        text: 'Radius is zero: the circle is a point<br>and every plane is principal.'
      }]
    : placeLabels(labels, m, pxPerUnit, plotW, plotH);

  const axis = {
    gridcolor: COLOR.grid, zerolinecolor: COLOR.muted, zerolinewidth: 1.5,
    linecolor: COLOR.muted, ticks: 'outside', tickcolor: COLOR.muted, nticks: small ? 6 : 9
  };
  const layout = {
    height, margin, annotations, showlegend: false, hovermode: 'closest',
    paper_bgcolor: '#ffffff', plot_bgcolor: '#ffffff',
    font: { family: FONT, size: 12, color: COLOR.ink },
    // Touch screens: no drag-to-zoom, otherwise the plot would trap page scrolling.
    dragmode: window.matchMedia('(pointer: coarse)').matches ? false : 'zoom',
    uirevision: m.viewKey,                     // keeps the user's zoom while theta moves
    xaxis: { ...axis, title: { text: small ? m.xTitle.split(',')[0] : m.xTitle }, range: [m.C - halfX, m.C + halfX] },
    yaxis: {
      ...axis, title: { text: m.yTitle },
      range: [halfY, -halfY],                  // reversed range: positive shear downward
      scaleanchor: 'x', scaleratio: 1          // equal scales, so the circle stays round
    }
  };
  const config = {
    responsive: true, displaylogo: false, displayModeBar: small ? false : 'hover',
    modeBarButtonsToRemove: ['select2d', 'lasso2d', 'autoScale2d']
  };

  Plotly.react(div, traces, layout, config);

  // Clicking the circle selects that plane. Attach the listener once only.
  div.pickHandler = m.onPick;
  if (!div.hasPickListener) {
    div.hasPickListener = true;
    div.on('plotly_click', (event) => {
      const angle = event.points[0].customdata;
      if (div.pickHandler && typeof angle === 'number') div.pickHandler(angle);
    });
  }
}

/**
 * Put each label just outside the circle beside its point, moving it further
 * along or around when it would cover a label that is already placed.
 */
function placeLabels(labels, m, pxPerUnit, plotW, plotH) {
  const placed = [];
  const overlaps = (a, b) =>
    Math.abs(a.cx - b.cx) < (a.w + b.w) / 2 + 3 && Math.abs(a.cy - b.cy) < (a.h + b.h) / 2 + 1;

  // The selected plane is placed first so that it stays next to its point.
  const order = [...labels].sort((a, b) => (b.bold ? 1 : 0) - (a.bold ? 1 : 0));

  for (const label of order) {
    // Pixel position of the point relative to the centre (y up).
    const px = (label.at[0] - m.C) * pxPerUnit;
    const py = -label.at[1] * pxPerUnit;
    const angle = Math.atan2(py, px);

    // Every position to try, best first: full text before short, near before far.
    const options = [];
    for (const text of [label.text, label.short]) {
      const lines = text.split('<br>');
      const w = Math.max(...lines.map((line) => line.length)) * 6.9 + 4;
      const h = 16 * lines.length;
      for (const gap of [11, 24, 38]) {
        for (const turn of [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45]) {
          const r = m.R * pxPerUnit + gap;
          const ux = Math.cos(angle + turn), uy = Math.sin(angle + turn);
          options.push({ text, w, h, cx: r * ux + ux * w / 2, cy: r * uy + uy * h / 2 });
        }
      }
    }
    const best = options.find((box) =>
      Math.abs(box.cx) + box.w / 2 < plotW / 2 && Math.abs(box.cy) + box.h / 2 < plotH / 2 &&
      !placed.some((other) => overlaps(box, other)));
    if (best) placed.push({ ...best, px, py, label });
  }

  // Each label is tied to its own point, so it follows the point when zooming.
  return placed.map(({ cx, cy, px, py, text, label }) => ({
    x: label.at[0], y: label.at[1], xshift: cx - px, yshift: cy - py, showarrow: false,
    text: label.bold ? `<b>${text}</b>` : text, bgcolor: 'rgba(255, 255, 255, 0.85)', borderpad: 0,
    font: { size: 12.5, color: label.color }
  }));
}

/** Circle of stress for a result from solveStress() or solveRosette(). */
function drawStressCircle(div, r, theta, onPick) {
  drawMohr(div, {
    C: (r.s1 + r.s2) / 2, R: r.tmax, tp1: r.tp1, theta, onPick,
    x: [r.sx, r.txy], y: [r.sy, -r.txy], unit: 'MPa',
    names: { normal: '\u03C3', shear: '\u03C4', p1: '\u03C3\u2081', p2: '\u03C3\u2082', smax: '\u03C4 max' },
    xTitle: 'Normal stress \u03C3 (MPa), tension to the right',
    yTitle: 'Shear stress \u03C4 (MPa), positive downward',
    viewKey: `${r.sx}|${r.sy}|${r.txy}`
  });
}

/** Circle of strain. The vertical axis is gamma/2, not gamma. */
function drawStrainCircle(div, r) {
  drawMohr(div, {
    C: r.eAvg, R: r.eR, tp1: r.tp1, theta: null, onPick: null,
    x: [r.ex, r.gxy / 2], y: [r.ey, -r.gxy / 2], unit: '\u03BC\u03B5',
    names: { normal: '\u03B5', shear: '\u03B3/2', p1: '\u03B5\u2081', p2: '\u03B5\u2082', smax: '\u03B3/2 max' },
    xTitle: 'Normal strain \u03B5 (\u03BC\u03B5), extension to the right',
    yTitle: 'Half shear strain \u03B3/2 (\u03BC\u03B5), positive downward',
    viewKey: `${r.ex}|${r.ey}|${r.gxy}`
  });
}

// ---------------------------------------------------------------------------
// SVG helpers. Angles are counterclockwise; SVG's y axis points down, so the
// sine term is subtracted.
// ---------------------------------------------------------------------------

const polar = (cx, cy, r, deg) =>
  [cx + r * Math.cos(deg * Calc.RAD), cy - r * Math.sin(deg * Calc.RAD)];

const num = (v) => v.toFixed(1);

function svgLine([x1, y1], [x2, y2], color, width = 2, dash = '') {
  return `<line x1="${num(x1)}" y1="${num(y1)}" x2="${num(x2)}" y2="${num(y2)}" stroke="${color}" ` +
    `stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
}

/** A line from "from" to "to" with a solid head at "to". */
function svgArrow(from, to, color, width = 3, head = 10) {
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const back = [to[0] - head * Math.cos(angle), to[1] - head * Math.sin(angle)];
  const side = head * 0.5;
  const left = [back[0] - side * Math.sin(angle), back[1] + side * Math.cos(angle)];
  const right = [back[0] + side * Math.sin(angle), back[1] - side * Math.cos(angle)];
  const corners = [to, left, right].map((p) => p.map(num).join(',')).join(' ');
  return svgLine(from, back, color, width) + `<polygon points="${corners}" fill="${color}"/>`;
}

/** Text centred on a point. "_" starts a subscript: "sigma_x". Second line optional. */
function svgText([x, y], text, color, size = 15, secondLine = '') {
  const [main, sub] = text.split('_');
  const subscript = sub ? `<tspan dy="4" font-size="${size - 4}">${sub}</tspan>` : '';
  const second = secondLine
    ? `<text x="${num(x)}" y="${num(y + size + 2)}" fill="${color}" font-size="${size - 1}" ` +
      `text-anchor="middle">${secondLine}</text>` : '';
  return `<text x="${num(x)}" y="${num(y)}" fill="${color}" font-size="${size}" font-weight="600" ` +
    `text-anchor="middle">${main}${subscript}</text>${second}`;
}

/** Counterclockwise arc from one angle to another. */
function svgArc(cx, cy, r, from, to, color, dash = '') {
  const steps = 40;
  const points = [];
  for (let i = 0; i <= steps; i += 1) {
    points.push(polar(cx, cy, r, from + (to - from) * i / steps).map(num).join(','));
  }
  return `<polyline points="${points.join(' ')}" fill="none" stroke="${color}" stroke-width="2"` +
    `${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
}

const svgWrap = (viewBox, title, body) =>
  `<svg viewBox="${viewBox}" role="img" aria-label="${title}" font-family='${FONT}'>${body}</svg>`;

// ---------------------------------------------------------------------------
// Stress element
// ---------------------------------------------------------------------------

/**
 * Draw a square element turned counterclockwise by e.theta.
 * e = { theta, sn, sn90, t, scale, names:{angle,sn,sn90,t}, showValues, title }
 *   sn    normal stress on the x' faces       sn90  normal stress on the y' faces
 *   t     shear stress on the x' face, positive along +y'
 *   scale stress that gets the longest arrow
 */
function drawElement(container, e) {
  const cx = 210, cy = 210, half = 74;
  const gap = 17, longest = 58, shortest = 16;
  const th = e.theta;
  const at = (r, deg) => polar(cx, cy, r, deg);
  // Point given in the element's own axes: u along x', v along y'.
  const local = (u, v) => {
    const [x1, y1] = polar(0, 0, u, th);
    const [x2, y2] = polar(0, 0, v, th + 90);
    return [cx + x1 + x2, cy + y1 + y2];
  };
  const isZero = (s) => Math.abs(s) < 0.005;   // would print as 0.00
  const length = (s) => Math.max(shortest, longest * Math.abs(s) / e.scale);
  const value = (s) => (e.showValues ? Calc.format(s) : '');

  let body = '';

  // The square
  const corners = [[half, half], [-half, half], [-half, -half], [half, -half]]
    .map(([u, v]) => local(u, v).map(num).join(',')).join(' ');
  body += `<polygon points="${corners}" fill="#f1f6ee" stroke="${COLOR.ink}" stroke-width="2.5"/>`;

  // Reference axes x, y and the normal x' of the selected plane
  body += svgArrow([cx, cy], at(46, 0), COLOR.muted, 1.5, 7);
  body += svgArrow([cx, cy], at(46, 90), COLOR.muted, 1.5, 7);
  body += svgText([cx + 44, cy + (th < 0 ? -7 : 15)], 'x', COLOR.muted, 13);
  body += svgText([cx - 9, cy - 38], 'y', COLOR.muted, 13);
  if (Math.abs(th) >= 0.5) {
    body += svgLine([cx, cy], at(half, th), COLOR.plane, 2.5, '5 4');
    body += svgArc(cx, cy, 24, 0, th, COLOR.plane);
    if (Math.abs(th) >= 12) body += svgText(polar(cx, cy + 4, 36, th / 2), e.names.angle, '#7a5400', 13);
  }

  // Normal stress on opposite faces: arrows point away for tension, in for compression.
  const normalPair = (s, direction, name) => {
    // The label sits beyond the arrow tip, further out sideways because text is wide.
    const sideways = Math.abs(Math.cos(direction * Calc.RAD));
    const labelRadius = half + gap + (isZero(s) ? 0 : length(s)) + 16 + 16 * sideways +
      10 * Math.abs(Math.sin(2 * direction * Calc.RAD));
    const [lx, ly] = at(labelRadius, direction);
    body += svgText([lx, ly - (e.showValues ? 2 : -5)], name, COLOR.normal, 15, value(s));
    if (isZero(s)) return;
    for (const d of [direction, direction + 180]) {
      const inner = at(half + gap, d);
      const outer = at(half + gap + length(s), d);
      body += s > 0 ? svgArrow(inner, outer, COLOR.normal) : svgArrow(outer, inner, COLOR.normal);
    }
  };
  normalPair(e.sn, th, e.names.sn);
  normalPair(e.sn90, th + 90, e.names.sn90);

  // Shear stress. Positive: +y' on the x' face, +x' on the y' face, reversed opposite.
  const sign = e.t >= 0 ? 1 : -1;
  if (!isZero(e.t)) {
    const reach = sign * Math.max(16, 62 * Math.abs(e.t) / e.scale);
    const off = half + 9;
    body += svgArrow(local(off, -reach), local(off, reach), COLOR.shear);
    body += svgArrow(local(-off, reach), local(-off, -reach), COLOR.shear);
    body += svgArrow(local(-reach, off), local(reach, off), COLOR.shear);
    body += svgArrow(local(reach, -off), local(-reach, -off), COLOR.shear);
  }
  // The arrow heads meet at this corner, so the shear label goes there.
  const [tx, ty] = at(half * Math.SQRT2 + 32, th + 45 * sign);
  body += svgText([tx, ty - 2], e.names.t, COLOR.shear, 15, value(e.t));

  container.innerHTML = svgWrap('0 14 420 392', e.title, body);
}

// ---------------------------------------------------------------------------
// Strain rosette layout
// ---------------------------------------------------------------------------

/** Where the label of a gauge at each angle goes, chosen to clear the gauge and the axes. */
const GAUGE_LABEL_AT = {
  0: [315, 246], 45: [345, 116], 60: [322, 92], 90: [155, 120], 120: [98, 92]
};

/** Draw the three gauges at their true angles. "r" (optional) adds readings and principal directions. */
function drawRosette(container, type, r) {
  const cx = 210, cy = 215;
  const angles = Calc.GAUGE_ANGLES[type];
  let body = '';

  // Axes
  body += svgArrow([cx - 165, cy], [cx + 185, cy], COLOR.muted, 1, 8);
  body += svgArrow([cx, cy + 165], [cx, 14], COLOR.muted, 1, 8);
  body += svgText([cx + 192, cy + 18], 'x', COLOR.muted, 14);
  body += svgText([cx + 13, 22], 'y', COLOR.muted, 14);

  // Principal strain directions, drawn on the side with no gauges
  if (r && r.tp1 !== null) {
    for (const [angle, name] of [[r.tp1, '\u03B5\u2081'], [r.tp2, '\u03B5\u2082']]) {
      const direction = angle < 0 && angle > -20 ? angle + 180 : (angle >= 0 ? angle + 180 : angle);
      body += svgLine([cx, cy], polar(cx, cy, 120, direction), COLOR.normal, 2, '6 5');
      const [lx, ly] = polar(cx, cy, 142, direction);
      body += svgText([lx, ly], name, COLOR.normal, 15, `${Calc.format(angle, 1)}\u00B0`);
    }
  }

  // Angle arcs for b and c
  body += svgArc(cx, cy, 30, 0, angles.b, COLOR.plane);
  body += svgArc(cx, cy, 42, 0, angles.c, COLOR.plane, '3 3');

  // Gauges: a foil backing with three grid lines along the measuring direction
  for (const name of ['a', 'b', 'c']) {
    const deg = angles[name];
    const at = (along, across) => {
      const [x1, y1] = polar(cx, cy, along, deg);
      const [x2, y2] = polar(0, 0, across, deg + 90);
      return [x1 + x2, y1 + y2];
    };
    const corners = [[52, 13], [128, 13], [128, -13], [52, -13]]
      .map(([u, v]) => at(u, v).map(num).join(',')).join(' ');
    body += `<polygon points="${corners}" fill="#fbf0d3" stroke="${COLOR.ink}" stroke-width="2"/>`;
    for (const across of [-6, 0, 6]) {
      body += svgLine(at(60, across), at(120, across), COLOR.plane, 2);
    }
    const reading = r ? `${Calc.format(r['e' + name], 0)} \u03BC\u03B5` : '';
    body += svgText(GAUGE_LABEL_AT[deg], `${name} at ${deg}\u00B0`, COLOR.ink, 14, reading);
  }
  body += `<circle cx="${cx}" cy="${cy}" r="4" fill="${COLOR.ink}"/>`;

  const title = `${type} rosette: gauge a at ${angles.a} degrees, b at ${angles.b}, c at ${angles.c}`;
  container.innerHTML = svgWrap('0 0 420 395', title, body);
}
