// Orthographic models are pre-rendered so tracking also works on devices without WebGL.
const canvas = document.getElementById('freight');
const ctx = canvas.getContext('2d');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const tau = Math.PI * 2;
const truck = new Image();
const ship = new Image();
truck.src = '/truck.webp?v=056de723389a';
ship.src = '/ship.webp?v=32cfe71746cb';

function path(commands, color, width, blur = 0) {
  ctx.save();
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  if (blur) {
    ctx.shadowColor = color;
    ctx.shadowBlur = blur * ctx.getTransform().a;
  }
  ctx.stroke(new Path2D(commands));
  ctx.restore();
}

function road(t) {
  // The straight part is parallel to the truck's axles in screen space.
  const lane = 'M-720 -80 Q-550 -28 -350 66 L390 303 Q635 382 660 680';
  ctx.save();
  ctx.translate(0, 18);
  path(lane, '#cbdbe3', 260, 18);
  ctx.restore();
  path(lane, '#ffffff', 266);
  path(lane, '#d4e1e7', 240);
  path(lane, '#e2ebf0', 229);
  path(lane, '#ffffff', 210);
  path(lane, '#e6eef2', 201);
  ctx.save();
  ctx.translate(0, 75);
  ctx.setLineDash([76, 84]);
  const distance = t * 960;
  const x = -34 * Math.cos(t * tau);
  ctx.lineDashOffset = distance;
  path(lane, '#fff', 15);
  ctx.restore();

  ctx.translate(x, .32 * x);
  ctx.lineCap = 'round';
  for (let layer = 1; layer <= 12; layer++) {
    path('M-328 41 L261 230', 'rgba(39,64,82,.055)', layer * 10);
  }
  ctx.drawImage(truck, -480, -270);
  // Wheel hub bolts, projected to the same plane as the side of the trailer.
  for (const [cx, cy] of [[-340, 12], [-278, 32], [40, 134], [103, 154], [226, 194]]) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.transform(.82, .263, 0, .89, 0, 0);
    // Five equal spokes: end the loop exactly 22 spoke intervals ahead.
    ctx.rotate(tau * 22 / 5 * (distance + x) / 960);
    ctx.fillStyle = '#657e89';
    for (let i = 0; i < 5; i++) {
      ctx.rotate(tau / 5);
      ctx.fillRect(12, -2.3, 5, 4.6);
    }
    ctx.restore();
  }
}

function sea(t) {
  // A low relief mesh whose vertices move together, with a soft edge toward the form.
  const phase = t * tau;
  const rows = [];
  for (let j = 0; j <= 18; j++) {
    const row = [];
    for (let i = 0; i <= 12; i++) {
      const x = (i - 6) * 150 + 46 * Math.sin(j * 4 + i * 7);
      const crest = Math.sin(i * 2 + j * 5 + phase * 2);
      const y = (j - 7) * 65 - .27 * x + 19 * Math.cos(i * 7 + j) + 11 * crest;
      const fade = Math.max(0, Math.min(1, (y + .38 * x + 345) / 450, (x + 805) / 580));
      row.push([x, y, fade]);
      if (!i || !j) continue;
      const [a, b, c, d] = [rows[j-1][i-1], rows[j-1][i], row[i], row[i-1]];
      for (const [u, v, w, color] of [[a, b, d, '255,255,255'], [b, c, d, '151,187,204']]) {
        ctx.beginPath();
        ctx.moveTo(u[0], u[1]);
        ctx.lineTo(v[0], v[1]);
        ctx.lineTo(w[0], w[1]);
        ctx.closePath();
        ctx.fillStyle = 'rgba(' + color + ',' + (u[2] * (.11 + .065 * crest)) + ')';
        ctx.fill();
      }
    }
    rows.push(row);
  }
  const x = 28 * Math.cos(phase);
  ctx.translate(x, -.32 * x + 6 * Math.sin(phase * 3));
  path('M-259 206 L291 30', 'rgba(76,129,146,.26)', 100, 30);
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.translate(i * 37, i * 23);
    ctx.setLineDash([155, 31, 64, 25]);
    ctx.lineDashOffset = -t * 550;
    path('M-297 228 Q-250 294 246 137 T980 -42', 'rgba(255,255,255,.86)', 12 - i*3);
    path('M194 -8 Q401 -135 964 -405', 'rgba(255,255,255,.75)', 13 - i*3);
    ctx.restore();
  }
  ctx.rotate(.009 * Math.sin(phase * 3));
  ctx.drawImage(ship, -480, -270);
}

let width, height, scale;
function draw(time) {
  const wide = width >= 1200;
  const side = wide ? Math.min(380, (width - 720) / 4) : width * .246;
  const size = wide ? Math.min(505, side * 2.02) : Math.min(304, width * .51);
  const y = wide ? height - size * .34 - 62 : height - size * .30 - 22;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);
  for (const [x, paint] of [[side, road], [width - side, sea]]) {
    ctx.save();
    ctx.translate(x, y);
    const unit = size / (paint === sea ? 875 : 960);
    ctx.scale(unit, unit);
    paint((time % 16000) / 16000);
    ctx.restore();
  }
}

let elapsed = 0;
let previous = 0;
let frame;
let visible = false;
function animate(now) {
  if (now - previous >= 32) {
    elapsed += previous ? Math.min(80, now - previous) : 0;
    previous = now;
    draw(elapsed);
  }
  frame = requestAnimationFrame(animate);
}

function refresh() {
  cancelAnimationFrame(frame);
  previous = 0;
  if (!visible || document.hidden) return;
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  scale = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  draw(motion.matches ? 0 : elapsed);
  if (!motion.matches) frame = requestAnimationFrame(animate);
}

if (ctx) {
  Promise.all([truck.decode(), ship.decode()]).then(() => {
    new ResizeObserver(refresh).observe(canvas);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    }).observe(canvas);
    document.addEventListener('visibilitychange', refresh);
    motion.addEventListener('change', refresh);
  }).catch(() => { canvas.hidden = true; });
}
