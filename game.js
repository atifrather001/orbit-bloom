'use strict';

const get = id => document.getElementById(id);
const canvas = get('field');
const ctx = canvas.getContext('2d');
const width = canvas.width;
const height = canvas.height;
const center = { x: 450, y: 299 };
const diameter = 26;
const radius = 13;
const palette = [
  ['#ff8d9b', '#ed4769', '#7b1c49', '●'],
  ['#8dffe8', '#30cdb2', '#12675f', '◆'],
  ['#ffe19b', '#e9a741', '#83511d', '✦'],
  ['#bcbbff', '#8b75ee', '#48308c', '▲'],
  ['#9ce2ff', '#4da0ee', '#214c96', '■']
];
const layouts = [
  [[-50,113],[110,102],[290,51],[569,55],[774,106],[831,253],[785,453],[642,521],[392,538],[161,500],[85,362],[135,233],[280,177],[533,173],[650,240],[635,352],[542,393]],
  [[955,470],[787,476],[648,545],[373,554],[125,508],[67,326],[97,143],[248,78],[460,61],[727,95],[828,206],[780,370],[600,444],[414,419],[290,352],[275,247],[366,182]],
  [[-60,450],[92,448],[177,500],[391,547],[662,531],[795,456],[834,306],[784,144],[645,73],[372,72],[146,96],[85,222],[118,354],[238,394],[335,365],[303,256],[359,192],[503,187],[635,251]],
  [[950,110],[814,105],[663,48],[427,54],[174,70],[78,200],[82,373],[192,504],[420,549],[700,514],[816,395],[769,241],[636,174],[442,158],[274,189],[220,306],[293,408],[490,444],[630,387]],
  [[-70,293],[35,285],[100,160],[245,68],[560,49],[773,105],[837,257],[819,407],[697,510],[453,552],[218,511],[116,408],[161,282],[304,176],[517,165],[673,205],[706,305],[650,403],[526,414],[371,416],[315,341]]
];

function makeTrack(points) {
  const samples = [];
  let distance = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(offset => points[Math.max(0, Math.min(points.length - 1, i + offset))]);
    for (let j = 0; j <= 24; j++) {
      if (i && !j) continue;
      const t = j / 24;
      const [x,y] = [0,1].map(k => (2*b[k] + (-a[k]+c[k])*t + (2*a[k]-5*b[k]+4*c[k]-d[k])*t*t + (-a[k]+3*b[k]-3*c[k]+d[k])*t*t*t)/2);
      const prev = samples.at(-1);
      if (prev) distance += Math.hypot(x - prev.x, y - prev.y);
      samples.push({ x, y, distance });
    }
  }
  return samples;
}

let track = makeTrack(layouts[0]);
function point(distance) {
  let lo = 0;
  let hi = track.length - 1;
  if (distance < 0) {
    const [a,b] = track;
    return { x:a.x+(b.x-a.x)*distance/b.distance, y:a.y+(b.y-a.y)*distance/b.distance };
  }
  if (distance >= track[hi].distance) return track[hi];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (track[mid].distance <= distance) lo = mid;
    else hi = mid;
  }
  const a = track[lo];
  const b = track[hi];
  const t = (distance - a.distance) / (b.distance - a.distance);
  return { x: a.x + (b.x - a.x)*t, y: a.y + (b.y - a.y)*t };
}

const stars = Array.from({length: 270}, (_,i) => ({
  x: (Math.sin(i*516.73+2)*.5+.5)*width,
  y: (Math.sin(i*292.61+8)*.5+.5)*height,
  r: i%13 === 0 ? 1.7 : .7,
  alpha: .16 + (i%11)*.056
}));
const backdrop = document.createElement('canvas');
backdrop.width = width;
backdrop.height = height;
const bg = backdrop.getContext('2d');
const nebula = bg.createLinearGradient(0,0,width,height);
nebula.addColorStop(0,'#101529');
nebula.addColorStop(.55,'#20203d');
nebula.addColorStop(1,'#101a2e');
bg.fillStyle = nebula;
bg.fillRect(0,0,width,height);
for (const [x,y,r,color] of [[140,385,350,'#22577760'],[690,172,340,'#65498b58'],[715,520,230,'#1a77704c']]) {
  const halo = bg.createRadialGradient(x,y,0,x,y,r);
  halo.addColorStop(0,color);
  halo.addColorStop(1,'transparent');
  bg.fillStyle = halo;
  bg.fillRect(0,0,width,height);
}
for (const star of stars) {
  bg.fillStyle = `rgba(211,224,255,${star.alpha})`;
  bg.beginPath();
  bg.arc(star.x,star.y,star.r,0,Math.PI*2);
  bg.fill();
}
bg.strokeStyle = '#a1bad414';
for (let x = 0; x <= width; x += 30) {
  bg.beginPath(); bg.moveTo(x,0); bg.lineTo(x,height); bg.stroke();
}
for (let y = 0; y <= height; y += 30) {
  bg.beginPath(); bg.moveTo(0,y); bg.lineTo(width,y); bg.stroke();
}

let state = 'ready';
let sector = 0;
let score = 0;
let best = 0;
let muted = false;
try {
  best = Number(localStorage.getItem('orbit-bloom-best')) || 0;
  muted = localStorage.getItem('orbit-bloom-muted') === 'true';
} catch {}
let audio;
let chain = [];
let shots = [];
let particles = [];
let current = 0;
let next = 1;
let angle = -Math.PI/2;
let cleared = 0;
let total = 0;
let cooldown = 0;
const keys = new Set();

function tone(frequency, duration = .12, volume = .08) {
  if (muted || !audio || audio.state !== 'running') return;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(frequency, audio.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(frequency*.73, audio.currentTime + duration);
  gain.gain.setValueAtTime(volume, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + duration);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + duration);
}

function unlockSound() {
  if (muted || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume().catch(() => {});
}

function stats() {
  const percent = total ? Math.round(cleared / total * 100) : 0;
  get('sector').textContent = `0${sector + 1} / 05`;
  get('score').textContent = score.toLocaleString();
  get('best').textContent = best.toLocaleString();
  get('percent').textContent = `${percent}%`;
  get('progress').value = percent;
}

function show(mode, title, message, action) {
  state = mode;
  const playing = mode === 'playing';
  get('overlay').hidden = playing;
  get('pause').disabled = !playing && mode !== 'paused';
  get('pause').textContent = mode === 'paused' ? 'Resume' : 'Pause';
  get('swap').disabled = !playing;
  keys.clear();
  if (playing) {
    document.activeElement?.blur();
  } else {
    get('title').textContent = title;
    get('message').textContent = message;
    get('play').firstChild.textContent = action + ' ';
    get('play').focus({preventScroll:true});
  }
}

function pickColor() {
  const visible = chain.filter(ball => ball.distance >= 55 && ball.distance <= track.at(-1).distance);
  const colors = [...new Set((visible.length ? visible : chain).map(ball => ball.color))];
  return colors[Math.floor(Math.random()*colors.length)] ?? 0;
}

function start() {
  track = makeTrack(layouts[sector]);
  chain = [];
  shots = [];
  particles = [];
  cleared = 0;
  total = 23 + sector * 7;
  cooldown = 0;
  angle = -Math.PI/2;
  const colors = sector < 2 ? 4 : 5;
  let color = Math.floor(Math.random()*colors);
  for (let i = 0; i < total; i++) {
    if (i % 2 === 0) color = (color + 1 + Math.floor(Math.random()*(colors-1))) % colors;
    chain.push({ color, distance: 535 - i*diameter, original: true });
  }
  current = pickColor();
  next = pickColor();
  stats();
  show('playing');
}

function togglePause() {
  if (state === 'playing') show('paused','Orbit paused','Take a breather. The chain will wait.','Resume game');
  else if (state === 'paused') show('playing');
}

function swap() {
  if (state !== 'playing') return;
  [current,next] = [next,current];
  tone(420,.09,.045);
}

function fire() {
  if (state !== 'playing' || cooldown > 0) return;
  unlockSound();
  const x = Math.cos(angle);
  const y = Math.sin(angle);
  shots.push({ x:center.x+x*34, y:center.y+y*34, vx:x*740, vy:y*740, color:current });
  current = next;
  next = pickColor();
  cooldown = .19;
  tone(240,.1,.055);
}

function match(index, combo = 1) {
  const color = chain[index].color;
  let from = index;
  let to = index;
  while (from > 0 && chain[from-1].color === color && chain[from-1].distance-chain[from].distance <= diameter+1) from--;
  while (to < chain.length-1 && chain[to+1].color === color && chain[to].distance-chain[to+1].distance <= diameter+1) to++;
  if (to - from < 2) return;
  const removed = chain.splice(from,to-from+1);
  if (chain[from]) chain[from].combo = combo + 1;
  for (const ball of removed) {
    const p = point(ball.distance);
    for (let i = 0; i < 8; i++) {
      const direction = i*Math.PI/4 + Math.random()*.4;
      const speed = 37+Math.random()*115;
      particles.push({ ...p, vx:Math.cos(direction)*speed, vy:Math.sin(direction)*speed, life:.28+Math.random()*.3, color });
    }
    if (ball.original) cleared++;
  }
  score += removed.length*100*combo;
  if (score > best) {
    best = score;
    try { localStorage.setItem('orbit-bloom-best', String(best)); } catch {}
  }
  stats();
  tone(500 + Math.min(combo,6)*135,.22);
  if (chain.length) {
    if (!chain.some(ball => ball.color === current)) current = pickColor();
    if (!chain.some(ball => ball.color === next)) next = pickColor();
    return;
  }
  if (sector === layouts.length-1) {
    show('won','Orbit restored',`All five sectors are clear. Final score: ${score.toLocaleString()}.`,'Play again');
  } else {
    show('clear','Sector cleared',`Score: ${score.toLocaleString()}. The next sector is ready.`,'Next sector');
  }
}

function insert(shot, i) {
  const ball = chain[i];
  const p = point(ball.distance);
  const ahead = point(ball.distance + 5);
  const front = (shot.x-p.x)*(ahead.x-p.x)+(shot.y-p.y)*(ahead.y-p.y) > 0;
  const index = front ? i : i+1;
  const distance = front ? ball.distance+diameter : ball.distance-diameter;
  chain.splice(index,0,{ color:shot.color,distance,original:false });
  for (let j = index-1; j >= 0; j--) {
    chain[j].distance = Math.max(chain[j].distance,chain[j+1].distance+diameter);
  }
  for (let j = index+1; j < chain.length; j++) {
    chain[j].distance = Math.min(chain[j].distance,chain[j-1].distance-diameter);
  }
  tone(310,.07,.045);
  match(index);
}

function step(dt) {
  if (state === 'paused') return;
  for (const p of particles) {
    p.x += p.vx*dt;
    p.y += p.vy*dt;
    p.life -= dt;
  }
  particles = particles.filter(p => p.life > 0);
  if (state !== 'playing') return;

  angle += ((keys.has('ArrowRight') ? 1 : 0)-(keys.has('ArrowLeft') ? 1 : 0))*dt*2.7;
  cooldown = Math.max(0,cooldown-dt);
  const pace = 34 + sector*6;
  chain[0].distance += pace*dt;
  for (let i = 1; i < chain.length; i++) {
    const prev = chain[i-1];
    const ball = chain[i];
    const gap = prev.distance - ball.distance - diameter;
    ball.distance += Math.min(pace*dt + Math.max(0,gap)*dt*4,Math.max(0,gap));
    if (gap > 1 && prev.distance-ball.distance <= diameter+1) {
      const size = chain.length;
      match(i, ball.combo);
      if (chain.length !== size) break;
      ball.combo = 1;
    }
  }

  for (let i = shots.length-1; i >= 0 && state === 'playing'; i--) {
    const shot = shots[i];
    shot.x += shot.vx*dt;
    shot.y += shot.vy*dt;
    let closest = (radius+8)**2;
    let hit = -1;
    for (let j = 0; j < chain.length; j++) {
      const p = point(chain[j].distance);
      const distance = (p.x-shot.x)**2 + (p.y-shot.y)**2;
      if (distance < closest) {
        closest = distance;
        hit = j;
      }
    }
    if (hit >= 0) insert(shot,hit);
    if (hit >= 0 || shot.x < -15 || shot.y < -15 || shot.x > width+15 || shot.y > height+15) shots.splice(i,1);
  }

  if (state === 'playing' && chain[0].distance >= track.at(-1).distance) {
    tone(140,.45);
    show('lost','The rift opened',`Score: ${score.toLocaleString()}. Give it another shot.`,'Try again');
  }
}

function disc(x,y,r,fill) {
  ctx.beginPath();
  ctx.arc(x,y,r,0,Math.PI*2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function marble(x,y,r,color) {
  const [light,mid,dark,symbol] = palette[color];
  const gradient = ctx.createRadialGradient(x-r*.3,y-r*.42,r*.08,x,y,r);
  gradient.addColorStop(0,light);
  gradient.addColorStop(.62,mid);
  gradient.addColorStop(1,dark);
  disc(x,y,r,gradient);
  ctx.strokeStyle = light;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#091126bf';
  ctx.font = `bold ${r*.93}px system-ui`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol,x,y+.4);
}

function ring(x,y,r,stroke,size = 1) {
  ctx.beginPath();
  ctx.arc(x,y,r,0,Math.PI*2);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = size;
  ctx.stroke();
}

function draw(time) {
  ctx.drawImage(backdrop,0,0);
  ctx.beginPath();
  for (const [i,p] of track.entries()) i ? ctx.lineTo(p.x,p.y) : ctx.moveTo(p.x,p.y);
  ctx.lineJoin = 'round';
  for (const [size,color] of [[39,'#9aabd32d'],[36,'#11182b'],[26,'#252f4d'],[1,'#657092']]) {
    ctx.lineWidth = size;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  const end = track.at(-1);
  const pulse = Math.sin(time/380)*2;
  disc(end.x,end.y,31,'#332448');
  ring(end.x,end.y,30,'#dc83c875',2);
  ring(end.x,end.y,23+pulse,'#fd9bc5',2);
  disc(end.x,end.y,17,'#0a0a1b');
  ring(end.x,end.y,11-pulse,'#945bd9b0',2);

  for (const ball of chain) {
    const p = point(ball.distance);
    if (p.x >= -radius && p.x <= width+radius) marble(p.x,p.y,radius,ball.color);
  }
  if (state === 'playing') {
    for (let i = 0; i < 13; i++) {
      const length = 49+i*11;
      disc(center.x+Math.cos(angle)*length,center.y+Math.sin(angle)*length,2,`rgba(176,249,227,${.76-i*.046})`);
    }
  }
  for (const shot of shots) marble(shot.x,shot.y,9,shot.color);
  for (const p of particles) {
    ctx.globalAlpha = Math.min(1,p.life*3);
    disc(p.x,p.y,2.6,palette[p.color][0]);
  }
  ctx.globalAlpha = 1;
  ring(center.x,center.y,54,'#a4f4df40');
  ring(center.x,center.y,44,'#7189a660');
  ctx.save();
  ctx.translate(center.x,center.y);
  ctx.rotate(angle);
  ctx.fillStyle = '#71b8b4';
  ctx.beginPath();
  ctx.moveTo(53,0);ctx.lineTo(24,-15);ctx.lineTo(24,15);ctx.closePath();ctx.fill();
  ctx.restore();
  disc(center.x,center.y,34,'#131d30');
  ring(center.x,center.y,34,'#a9ecda',2);
  ring(center.x,center.y,27,'#567f86',2);
  marble(center.x,center.y,16,current);
  disc(center.x+33,center.y+34,15,'#101627');
  ring(center.x+33,center.y+34,15,'#6b7894');
  marble(center.x+33,center.y+34,10,next);
}

function aim(event) {
  const bounds = canvas.getBoundingClientRect();
  const x = (event.clientX-bounds.left)*width/bounds.width;
  const y = (event.clientY-bounds.top)*height/bounds.height;
  angle = Math.atan2(y-center.y,x-center.x);
}
canvas.addEventListener('pointermove', aim);
canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  aim(event);
  fire();
});
get('play').addEventListener('click', () => {
  unlockSound();
  if (state === 'paused') return togglePause();
  if (state === 'clear') sector++;
  else { sector = 0; score = 0; }
  start();
});
get('pause').addEventListener('click', togglePause);
get('swap').addEventListener('click', swap);

function soundLabel() {
  get('sound').textContent = muted ? 'Sound off' : 'Sound on';
  get('sound').setAttribute('aria-pressed', String(!muted));
}
get('sound').addEventListener('click', () => {
  muted = !muted;
  try { localStorage.setItem('orbit-bloom-muted',String(muted)); } catch {}
  soundLabel();
  unlockSound();
  tone(490);
});
window.addEventListener('keydown', event => {
  if (event.code === 'Escape' && (state === 'playing' || state === 'paused')) {
    event.preventDefault();
    if (!event.repeat) togglePause();
  }
  if (state !== 'playing' || (event.target.tagName === 'BUTTON' && ['Enter','Space'].includes(event.code))) return;
  if (!['Space','Enter','ArrowLeft','ArrowRight'].includes(event.code)) return;
  event.preventDefault();
  keys.add(event.code);
  if (event.repeat) return;
  if (event.code === 'Space') swap();
  if (event.code === 'Enter') fire();
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'playing') togglePause();
});

let previous = performance.now();
function frame(now) {
  step(Math.min(.025,(now-previous)/1000));
  previous = now;
  draw(now);
  requestAnimationFrame(frame);
}
soundLabel();
stats();
requestAnimationFrame(frame);
