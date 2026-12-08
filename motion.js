const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const artworks = ["vertigo", "fold", "konstr", "afterlight", "form", "mineral", "nivo", "air"];
const presets = ["Carousels", "Rings", "Grids", "Rolls", "Fields", "Reveals", "Trails"];
const source = name => "assets/" + name + ".webp";
const illustrations = artworks.map(name => {
  const image = new Image();
  image.src = source(name);
  return image;
});
const select = selector => document.querySelector(selector);
const all = selector => Array.from(document.querySelectorAll(selector));
const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => {
  const p = clamp(t);
  return p * p * (3 - 2 * p);
};
const phase = (p, start, end) => ease((p - start) / (end - start));
const turn = Math.PI * 2;
const artworkOrder = [0, 4, 2, 5, 7, 1, 6, 3];

function art(index, alt = "") {
  const image = document.createElement("img");
  image.src = source(artworks[artworkOrder[index % artworks.length]]);
  image.alt = alt;
  image.decoding = "async";
  return image;
}

all("[data-wall]").forEach(wall => {
  const count = wall.classList.contains("wall") ? 63 : 15;
  wall.append(...Array.from({ length: count }, (_, i) => art(i * 3 + Math.floor(i / 7))));
});

function cardsFor(field, count) {
  const container = select('[data-field="' + field + '"]');
  return Array.from({ length: count }, (_, i) => {
    const card = document.createElement("figure");
    card.className = "poster";
    const order = field === "category" ? openingArtworkOrder : artworkOrder;
    card.style.setProperty("--art", "url(" + source(artworks[order[i % 8]]) + ")");
    container.append(card);
    return card;
  });
}

const openingCards = cardsFor("opening", 24);
const openingVisual = select(".opening-visual");
const renderOpening = makeOpeningRenderer(openingVisual, illustrations, select(".opening-stage"));
const contactCards = cardsFor("contact", 23);
const categoryCards = cardsFor("category", 16);
const fanCards = cardsFor("fan", 8);

function paint(card, x, y, z, rx, ry, rz, scale, alpha = 1, fringe = 0) {
  card.style.transform = "translate(-50%,-50%) translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px," + z.toFixed(1) + "px) rotateZ(" + rz.toFixed(1) + "deg) rotateX(" + rx.toFixed(1) + "deg) rotateY(" + ry.toFixed(1) + "deg) scale(" + scale.toFixed(3) + ")";
  card.style.opacity = alpha.toFixed(3);
  card.style.zIndex = String(Math.round(z) + 500);
  card.style.setProperty("--fringe", fringe.toFixed(2));
}

function paintProjectedCarousel(card, pose, roll, viewportCenterOffset, focus, carouselWeight) {
  const [x, y, z, pitch, yaw, , scale, alpha] = pose;
  const depth = z * carouselWeight;
  const distance = 1 - depth / focus;
  const projectedX = (x - viewportCenterOffset) * distance;
  const projectedY = y * distance;
  // Perspective is centered on the viewport, just like the WebGL camera.
  card.style.transform = `translate(-50%, -50%) translateX(${viewportCenterOffset}px)
    perspective(${focus}px) translate3d(${projectedX}px, ${projectedY}px, ${depth}px)
    rotateZ(${roll}deg) rotateX(${pitch * (1 - carouselWeight)}deg)
    rotateY(${yaw}deg) rotateX(${pitch * carouselWeight}deg) scale(${scale * distance})`;
  card.style.opacity = alpha.toFixed(3);
  card.style.zIndex = String(Math.round(z * 1000) + 500000);
}

function orbit(cards, progress, seconds, width, height, closing = false, flightTime = seconds) {
  const gather = phase(progress, .1, .49);
  const flatten = phase(progress, .65, .98);
  const mobile = width < 650;
  cards.forEach((card, i) => {
    const inner = i >= 14;
    const idx = inner ? i - 14 : i;
    const theta = idx / (inner ? cards.length - 14 : 14) * turn + seconds * (inner ? -.33 : .28) + (inner ? .26 : -.55);
    const wobble = Math.sin(i * 4.34 + seconds * .56);
    const radiusX = width * (inner ? .175 : .445);
    const radiusY = height * (inner ? .31 : .52);
    const flight = closing ? null : openingFlight(i, flightTime, width, height);
    const x = flight?.x ?? Math.cos(theta) * (radiusX + wobble * 25);
    const y = flight?.y ?? Math.sin(theta) * (radiusY + wobble * 32);
    const z = flight?.z ?? Math.cos(theta * 2 + i) * 72 + wobble * 43;
    const angle = i / cards.length * turn + seconds * .46 + progress * 7.2;
    const radius = Math.min(width * .34, height * .64);
    const ringX = Math.sin(angle) * radius;
    const ringY = Math.cos(angle) * Math.min(height * .16, width * .18) + (inner ? -height * .12 : height * .065);
    const ringZ = Math.cos(angle) * Math.min(230, width * .22);
    const gridSize = Math.min(width * .127, height * .265);
    const gridX = (i % 6 - 2.5) * gridSize - (mobile ? 0 : width * .09);
    const gridY = (Math.floor(i / 6) - 1.6) * gridSize * .92;
    const gx = gridX * .93 + gridY * .41;
    const gy = -gridX * .32 + gridY * .65;
    const scale = flight?.scale ?? (inner ? .72 : 1.02) + .18 * wobble;
    const fragment = Math.max(0, Math.sin(theta * 2.7 + i * 2.1)) * (inner ? .90 : .76);
    const ghost = closing ? fragment : fragment * (1 - gather);
    paint(card, mix(mix(x, ringX, gather), gx, flatten),
      mix(mix(y, ringY, gather), gy, flatten),
      mix(mix(z, ringZ, gather), 0, flatten),
      mix(mix(flight ? flight.rx * 57.296 : wobble * 40, -13, gather), 29, flatten),
      mix(mix(flight ? flight.ry * 57.296 : Math.sin(theta * 2) * 48, Math.asin(Math.cos(angle)) * 57.296, gather), 0, flatten),
      mix(mix(flight ? flight.roll * 57.296 : wobble * 39 + theta * 8, Math.sin(angle) * 9, gather), -23, flatten),
      mix(mix(scale, mobile ? 1 : 1.28, gather), mobile ? .67 : 1.19, flatten), flight ? mix(flight.fallbackAlpha, 1, gather) : 1 - ghost * .62, ghost);
  });
}

function pose(mode, i, count, time) {
  const theta = i / count * turn + time;
  const loop = ((i / count + time * .18) % 1 + 1) % 1;
  const idx = i - (count - 1) / 2;
  switch (mode) {
    case 0: return [Math.sin(theta) * .59, Math.sin(theta * 2) * .13, Math.cos(theta), Math.sin(theta) * 61, Math.sin(theta) * 6, .68 + Math.cos(theta) * .29, 1];
    case 1: return [Math.cos(theta) * .60, Math.sin(theta) * .52, Math.sin(theta + .6), Math.sin(theta) * 33, theta * 180 / Math.PI + 90, .43, 1];
    case 2: return [((i % 3) - 1) * .37, (Math.floor(i / 3) - 1.4) * .37, 0, -10, -12, .46, 1];
    case 3: return [Math.cos(theta) * .24, (loop - .5) * 1.66, Math.sin(theta) * .6, 28, Math.sin(theta) * 24, .69, phase(loop, 0, .13) * (1 - phase(loop, .87, 1))];
    case 4: return [Math.sin(i * 2.4) * (.47 + .1 * Math.sin(time + i)), Math.cos(i * 2.1 + time * .7) * .53, Math.sin(i + time), Math.sin(i + time) * 48, Math.cos(i + time) * 48, .38 + (i % 3) * .13, 1];
    case 5: return [Math.sin(theta + .7) * .18, (1 - ease(loop)) * .66 - .24, loop, Math.cos(theta) * 16, Math.sin(theta) * 16, .54 + loop * .41, phase(loop, 0, .12) * (1 - phase(loop, .75, 1))];
    default: return [(loop - .5) * 1.47, Math.sin(theta) * .22, Math.sin(theta + 1), idx * 8, idx * 6, .32 + loop * .45, phase(loop, 0, .12) * (1 - phase(loop, .8, 1))];
  }
}

function categoryPose(mode, index, time, width, height, cardWidth, center) {
  const degrees = 180 / Math.PI;
  const lane = (index + time * .39) / 16;
  const angle = lane * turn;
  switch (mode) {
    case 0: {
      const card = carouselPresentation(index, time, width, height);
      const scale = 1 / (1 - card.z / (height * 1.7));
      return [(card.x * scale + width * .5 - center) * (width > 690 ? 1 : .66),
        card.y * scale, card.z, card.rx * degrees, card.ry * degrees, card.roll * degrees,
        scale * card.size / Math.min(width * .083, height * .166), index < 10 ? 1 : 0];
    }
    case 1: {
      const inner = index >= 11;
      const orbit = (inner ? (index - 11) / 5 : index / 11) * turn + time * (inner ? -.26 : .20);
      const radius = cardWidth * (inner ? .87 : 1.83);
      const roll = Math.atan2(Math.sin(orbit + Math.PI / 2), Math.cos(orbit + Math.PI / 2));
      return [Math.cos(orbit) * radius, Math.sin(orbit) * radius, inner ? 18 : 0, 0, 0, roll * degrees, .75, 1];
    }
    case 2: {
      const column = index % 4 - 1;
      const shift = Math.floor(index / 4) - time * .31 + (column & 1) * .58;
      const row = (shift % 4 + 4) % 4 - 1.5;
      return [column * cardWidth * 3.65, row * cardWidth * 4.87, 0, 0, 0, 0, 3.57, 1];
    }
    case 3: {
      const roll = ((index * .25 + time * .115) % 1 - .5) * turn;
      return [0, Math.sin(roll) * cardWidth * 3, Math.cos(roll) * 144,
        roll * degrees, 0, 0, 3.5, index < 4 ? phase(Math.cos(roll), 0, .13) : 0];
    }
    case 4: {
      const column = index % 4;
      const row = Math.floor(index / 4);
      return [(column - 1.54) * cardWidth * .58 + Math.sin(angle * 2) * cardWidth * .21,
        (row - 1.5) * cardWidth * 1.48 + column * cardWidth * .27,
        (4 - row) * 12 + Math.cos(angle * 2) * 15, 0, 0, 0, 1.12, 1];
    }
    case 5: {
      const drift = lane % 1;
      return [Math.sin(angle) * cardWidth * .66, (drift - .5) * height * .80,
        drift * 25, 0, 0, 0, .7 + drift * .73, phase(drift, 0, .18) * (1 - phase(drift, .76, 1))];
    }
    default: {
      const drift = lane % 1;
      return [(drift - .5) * cardWidth * 5.2, Math.sin(angle) * cardWidth * .64, drift * 64,
        0, -18, -8, .74 + drift * .60, phase(drift, 0, .18) * (1 - phase(drift, .73, 1))];
    }
  }
}

const scene = Object.fromEntries(["opening", "library", "presets", "how-it-works", "distortion", "mcp", "devices", "export", "contact", "pricing", "app"].map(id => [id, document.getElementById(id)]));
scene.shortcut = select(".shortcut");
const categoryButtons = all(".category-list button");
const categoriesStage = select(".categories-stage");
const stepButtons = all(".steps button");
const craftStage = select(".craft-stage");
const formatButtons = all(".format-buttons button");
let selection = 0;
let categoryOverride = null;
let categoryBlend = [{index:0, weight:1}];
let craftChoice = null;
let activeStep = 0;
const markChoice = (buttons, selected) => buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(index === selected)));

function selectCategory(index) {
  if (selection === index) return;
  selection = index;
  markChoice(categoryButtons, index);
}

categoryButtons.forEach((button, i) => button.addEventListener("click", () => {
  categoryOverride = {index:i, y:scrollY, start:performance.now() / 1000, from:categoryBlend};
  selectCategory(i);
  wake();
}));
stepButtons.forEach((button, i) => button.addEventListener("click", () => {
  craftChoice = {i, y:scrollY};
  activeStep = i;
  markChoice(stepButtons, i);
  wake();
}));
formatButtons.forEach((button, i) => button.addEventListener("click", () => {
  select(".format-visual").style.setProperty("--ratio", button.dataset.ratio);
  markChoice(formatButtons, i);
}));

const miniTemplate = name => '<div class="mini-editor" aria-hidden="true"><div class="mini-top"><strong><img src="assets/mark.svg" alt=""> premotio</strong><span>Untitled loop</span><span>3:4 &nbsp; 4:5 &nbsp; 9:16 &nbsp; 1:1 &nbsp; 16:9</span><span>24 &nbsp; 30 &nbsp; 60 FPS</span><b>↓ Export</b></div><div class="mini-left"><p>Library &nbsp; Media &nbsp; Projects</p><h3>Library</h3><p>Search presets</p><div class="mini-thumbs"></div></div><div class="mini-stage"><canvas class="mini-canvas" width="300" height="400"></canvas></div><div class="mini-settings"><h3>' + name + '</h3><p>LAYOUT</p><p>Axis <span>Horizontal</span></p><p>Lanes <span>3</span></p><p>Count <span>5</span></p><p>Gap <span>10%</span></p><p>MOTION</p><p>Direction <span>Forward</span></p><p>EASING</p><p>DISTORTION</p><p>MEDIA</p><p>BACKGROUND</p></div><div class="mini-track">◂ &nbsp; ▶ &nbsp; 0:06.00 &nbsp; ▸<div class="mini-strip"></div></div></div>';
const minis = Object.fromEntries(all("[data-mini]").map(container => {
  container.innerHTML = miniTemplate(container.dataset.mini === "desktop" ? "Ring" : "Marquee");
  container.querySelector(".mini-thumbs").append(...Array.from({length:8}, (_,i) => art(i)));
  container.querySelector(".mini-strip").append(...Array.from({length:10}, (_,i) => art(i)));
  return [container.dataset.mini, container.querySelector("canvas")];
}));

function cover(ctx, image, x, y, width, height) {
  if (!image || !image.complete || !image.naturalWidth) return;
  const ratio = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const cropWidth = width / ratio;
  const cropHeight = height / ratio;
  ctx.drawImage(image, (image.naturalWidth - cropWidth) / 2, (image.naturalHeight - cropHeight) / 2, cropWidth, cropHeight, x, y, width, height);
}

function drawLoop(canvas, time, mode, background = "#141415", title = "", media = illustrations) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, w, h);
  if (mode === 2) {
    const width = w / 3;
    const height = width * 1.34;
    for (let lane = 0; lane < 3; lane++) {
      const shift = time * (14 + lane * 8) * (lane === 1 ? -1 : 1);
      const travelledRows = Math.floor(shift / height);
      const offset = shift - travelledRows * height;
      for (let row = -1; row <= Math.ceil(h / height); row++) {
        const i = ((row - travelledRows + lane * 3) % media.length + media.length) % media.length;
        cover(ctx, media[i], lane * width + 3, row * height + offset, width - 6, height - 6);
      }
    }
  } else {
    const cards = Array.from({length:10}, (_, i) => ({i, p:pose(mode, i, 10, time)})).sort((a,b) => a.p[2] - b.p[2]);
    cards.forEach(({i, p}) => {
      ctx.save();
      ctx.globalAlpha = p[6];
      ctx.translate(w * .5 + p[0] * w * .63, h * .5 + p[1] * h * .54);
      ctx.rotate(p[4] * Math.PI / 180);
      const pw = w * .73 * p[5];
      const ph = pw * 1.333;
      ctx.scale(.22 + Math.abs(Math.cos(p[3] * Math.PI / 180)) * .78, 1);
      cover(ctx, media[i % media.length], -pw / 2, -ph / 2, pw, ph);
      ctx.restore();
    });
  }
  if (title) {
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "#000a";
    ctx.shadowBlur = 9;
    ctx.textAlign = "center";
    ctx.font = "600 " + Math.round(w * .104) + 'px "Inter Tight", Arial';
    ctx.fillText(title, w / 2, h * .54, w * .93);
    ctx.shadowBlur = 0;
  }
}

const craftFrame = document.createElement("canvas");
craftFrame.width = minis.craft.width;
craftFrame.height = minis.craft.height;
const craftFrameContext = craftFrame.getContext("2d");
const craftContext = minis.craft.getContext("2d");
let craftChanged = -1;
let displayedStep = 0;
let hasCraftFrame = false;

const warpCanvas = select("#warp");
const warpCtx = warpCanvas.getContext("2d", {alpha:false});
const distortionStage = warpCanvas.parentElement;
let pointer = .5;
let warpPointer = .5;
warpCanvas.parentElement.addEventListener("pointermove", event => {
  pointer = event.clientX / innerWidth;
  wake();
}, {passive:true});
distortionStage.addEventListener("pointerleave", () => { pointer = .5; });

function drawWarp(progress, time, width, height) {
  const resolution = Math.min(1, 1240 / width);
  const w = Math.round(width * resolution);
  const h = Math.round(height * resolution);
  if (warpCanvas.width !== w || warpCanvas.height !== h) {
    warpCanvas.width = w;
    warpCanvas.height = h;
  }
  const amount = Math.sin(ease(progress) * Math.PI);
  const gutter = Math.round(w * .014);
  const tileW = w * mix(.248, .45, amount);
  const tileH = tileW * 4 / 3;
  const centerY = (h - tileH) * .5;
  warpCtx.fillStyle = "#f5f5f7";
  warpCtx.fillRect(0, 0, w, h);
  const strips = 24;
  const step = tileW / strips;
  const amplitude = h * (.03 + amount * .17);
  const wave = time * .9 + progress * 14;
  for (let col = -2; col <= 2; col++) {
    const x = w * .5 + col * (tileW + gutter) - tileW * .5;
    if (x >= w || x + tileW <= 0) continue;
    const visible = [];
    for (let strip = 0; strip < strips; strip++) {
      const sx = x + strip * step;
      if (sx > w || sx + step < 0) continue;
      const fraction = strip / strips;
      const angle = (sx / w - warpPointer) * 5.8 + wave;
      const bend = Math.cos(angle) * amplitude;
      const nextBend = Math.cos(angle + step / w * 5.8) * amplitude;
      visible.push({
        sx, fraction, bend, slope:(nextBend - bend) / step,
        tall: tileH * (1 + Math.sin(fraction * Math.PI + progress * 3) * amount * .2)
      });
    }
    for (let row = -2; row <= 2; row++) {
      const y = centerY + row * (tileH + gutter) - (progress - .5) * tileH * 1.6;
      if (y - amplitude >= h || y + amplitude + tileH * 1.2 <= 0) continue;
      const image = illustrations[(23 + row * 3 + col) % 8];
      if (!image.complete || !image.naturalWidth) continue;
      const sourceWidth = image.naturalWidth / strips;
      for (const strip of visible) {
        warpCtx.setTransform(1, strip.slope, 0, 1, strip.sx, y + strip.bend);
        warpCtx.drawImage(image, strip.fraction * image.naturalWidth, 0, sourceWidth, image.naturalHeight,
          0, 0, step + .75, strip.tall);
      }
    }
  }
  warpCtx.resetTransform();
  setMotion(distortionStage, "--warp-title", (1 - phase(progress, .16, .36) * (1 - phase(progress, .9, 1))).toFixed(3));
}

const studio = select("#studio-canvas");
const studioPreset = select("#studio-preset");
presets.forEach((name, i) => studioPreset.add(new Option(name, i)));
studioPreset.value = "1";
const mediaPicker = select("#media");
const titleInput = select("#overlay");
const backgroundInput = select("#background");
const speedInput = select("#speed");
const playButton = select("#play");
const scrub = select("#scrub");
const clock = select("#clock");
let localImages = illustrations;
let mediaURLs = [];
let isPlaying = !reduced.matches;
playButton.textContent = isPlaying ? "Pause" : "Play";
playButton.setAttribute("aria-pressed", String(isPlaying));
let playhead = 0;
let mediaRevision = 0;

function drawStudio() {
  drawLoop(studio, playhead * .85, Number(studioPreset.value), backgroundInput.value, titleInput.value, localImages);
  scrub.value = String(playhead);
  clock.value = "0:" + playhead.toFixed(2).padStart(5,"0");
}
playButton.addEventListener("click", () => {
  isPlaying = !isPlaying;
  playButton.textContent = isPlaying ? "Pause" : "Play";
  playButton.setAttribute("aria-pressed", String(isPlaying));
  wake();
});
scrub.addEventListener("input", () => {
  playhead = Number(scrub.value);
  drawStudio();
});
[studioPreset, titleInput, backgroundInput, speedInput].forEach(control => control.addEventListener("input", drawStudio));
mediaPicker.addEventListener("change", async () => {
  const files = Array.from(mediaPicker.files || []);
  if (!files.length) return;
  const revision = ++mediaRevision;
  const pending = await Promise.all(files.map(async file => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
      return {image, url};
    } catch {
      URL.revokeObjectURL(url);
      return null;
    }
  }));
  const valid = pending.filter(Boolean);
  if (revision !== mediaRevision || !valid.length) {
    valid.forEach(item => URL.revokeObjectURL(item.url));
    if (revision === mediaRevision) select("#media-status").textContent = "These images could not be opened.";
    return;
  }
  mediaURLs.forEach(url => URL.revokeObjectURL(url));
  mediaURLs = valid.map(item => item.url);
  localImages = valid.map(item => item.image);
  select("#media-status").textContent = valid.length + (valid.length === 1 ? " image loaded" : " images loaded") + (valid.length < files.length ? " · Some files could not be opened." : ".");
  drawStudio();
});
select("#download").addEventListener("click", () => {
  drawStudio();
  studio.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "premotio-frame.png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });
});

let agentPreset = 2;
select(".prompt-box").addEventListener("submit", event => {
  event.preventDefault();
  const prompt = select("#prompt").value.trim().toLowerCase();
  if (!prompt) return;
  const requested = presets.findIndex(name => prompt.includes(name.toLowerCase().slice(0, -1)));
  agentPreset = requested >= 0 ? requested : (agentPreset + 1) % presets.length;
  select("#prompt-status").textContent = "Local preview updated to " + presets[agentPreset] + ".";
  drawLoop(minis.agent, 1.2, agentPreset);
  wake();
});
all('input[name="billing"]').forEach(input => input.addEventListener("change", () => {
  const yearly = input.value === "yearly";
  select("#price").textContent = yearly ? "$10" : "$15";
  select("#period").textContent = yearly ? "$120 billed yearly" : "Billed monthly";
  select("#upgrade").href = "https://app.premotio.com/?upgrade=" + (yearly ? "year" : "month");
}));

const cookies = select(".cookie-bar");
const cookieDialog = select("#cookie-dialog");
let consent;
try { consent = localStorage.getItem("premotio-replica-consent"); } catch {}
setTimeout(() => { cookies.hidden = Boolean(consent); }, 1250);
all("[data-cookie]").forEach(button => button.addEventListener("click", () => {
  if (button.dataset.cookie === "manage") {
    cookieDialog.showModal();
    return;
  }
  consent = button.dataset.cookie;
  try { localStorage.setItem("premotio-replica-consent", consent); } catch {}
  cookies.hidden = true;
}));

const sampler = new IntersectionObserver(entries => {
  entries.forEach(entry => entry.target.classList.toggle("shown", entry.isIntersecting));
}, {threshold:.17});
all("[data-reveal]").forEach(item => sampler.observe(item));

let request = 0;
let last = 0;
let scrollPosition = scrollY;
let lastScroll = scrollY;
const loader = select(".loader");
const loaderValue = loader.querySelector("span");
const loaderMark = loader.querySelector(".loader-mark");
const loadingPages = loaderMark.querySelector("canvas").getContext("2d");
const logoMark = select(".topbar .brand img");
const root = document.documentElement;
let loading = true;
let imagesSettled = false;
let docking = false;
let shownProgress = 0;
let openingTime = 0;
let flightTime = 0;
const start = performance.now();
const openingCopy = select(".opening-copy");
const topbar = select(".topbar");
const ruler = select(".ruler");
const rulerThumb = ruler.querySelector("i");
let rulerDrag = null;
let rulerTarget = null;
let rulerTop = 0;
let rulerThumbHeight = 0;
let rulerTravel = 1;
let rulerValue = 0;
const wall = select(".wall");
const libraryCopy = all(".library-copy > *");
const shortcut = select(".shortcut-stage");
const format = select(".formats");
const deviceSet = select(".device-set");
const wordVisibility = new IntersectionObserver(entries => {
  for (const entry of entries) entry.target.classList.toggle("word-visible", entry.isIntersecting);
});
all(".word").forEach(word => wordVisibility.observe(word));
const studioSection = scene.app;
const launcher = studioSection.querySelector(".app-launch");
const positioned = Object.entries(scene);
const sceneEntrances = Object.entries({
  library: ".library-stage",
  presets: ".categories-stage",
  shortcut: ".shortcut-stage",
  "how-it-works": ".craft-stage",
  mcp: ".agents-stage",
  devices: ".devices-stage",
  export: ".export-stage"
}).map(([name, selector]) => [name, select(selector)]);
const previousStyles = new WeakMap();
let layoutDirty = true;
let width = 0;
let height = 0;
let pageLength = 1;
let bounds = [];

function setMotion(element, property, value) {
  let written = previousStyles.get(element);
  if (!written) {
    written = new Map();
    previousStyles.set(element, written);
  }
  if (written.get(property) === value) return;
  written.set(property, value);
  element.style.setProperty(property, value);
}

function measure() {
  width = innerWidth;
  height = innerHeight;
  pageLength = Math.max(1, document.documentElement.scrollHeight - height);
  const track = ruler.getBoundingClientRect();
  rulerTop = track.top;
  rulerThumbHeight = rulerThumb.offsetHeight;
  rulerTravel = Math.max(1, track.height - rulerThumbHeight);
  const y = scrollY;
  bounds = positioned.map(([name, element]) => {
    const {top, height: extent} = element.getBoundingClientRect();
    return {name, top:top + y, bottom:top + y + extent, run:Math.max(1, extent - height)};
  });
  layoutDirty = false;
}

function invalidateLayout() {
  layoutDirty = true;
  wake();
}

function moveRuler(clientY) {
  const value = clamp((clientY - rulerTop - rulerDrag.offset) / rulerTravel);
  rulerTarget = value * pageLength;
  wake();
}

ruler.addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.button !== 0 || rulerDrag) return;
  if (layoutDirty) measure();
  const thumbStart = rulerTop + clamp(scrollY / pageLength) * rulerTravel;
  const offset = event.clientY - thumbStart;
  rulerDrag = {
    id:event.pointerId,
    offset:offset >= 0 && offset <= rulerThumbHeight ? offset : rulerThumbHeight * .5
  };
  ruler.setPointerCapture(event.pointerId);
  root.classList.add("ruler-dragging");
  if (ruler.matches(":focus-visible")) ruler.blur();
  event.preventDefault();
  moveRuler(event.clientY);
});

ruler.addEventListener("pointermove", event => {
  if (rulerDrag?.id === event.pointerId) moveRuler(event.clientY);
});

function endRulerDrag(event) {
  if (rulerDrag?.id !== event.pointerId) return;
  if (event.type === "pointerup") moveRuler(event.clientY);
  rulerDrag = null;
  root.classList.remove("ruler-dragging");
}

for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
  ruler.addEventListener(event, endRulerDrag);
}

ruler.addEventListener("keydown", event => {
  if (layoutDirty) measure();
  const position = rulerTarget ?? scrollY;
  const positions = {
    ArrowUp:position - 48,
    ArrowDown:position + 48,
    PageUp:position - height * .9,
    PageDown:position + height * .9,
    Home:0,
    End:pageLength
  };
  if (!Object.hasOwn(positions, event.key)) return;
  event.preventDefault();
  rulerTarget = clamp(positions[event.key], 0, pageLength);
  wake();
});

function loadingSheetsAt(seconds) {
  const count = 24;
  return Array.from({length:count}, (_, index) => {
    // The front half of this page carousel moves from left to right.
    const turn = index * Math.PI * 2 / count + seconds * 1.71;
    const dx = Math.sin(turn);
    const dz = Math.cos(turn);
    const corners = [[9.1,-12],[22.1,-12],[22.1,12],[9.1,12]].map(([radius, y]) => {
      const z = dz * radius;
      const perspective = 1 / (1 - z / 123);
      return [32 + dx * radius * perspective, 30 + (y + z * .22) * perspective];
    });
    const shade = Math.round(99 + 154 * Math.pow((dz + 1) * .5, .65));
    return {corners, shade, z:dz};
  }).sort((a, b) => a.z - b.z);
}

function drawLoadingPages(seconds) {
  if (!loadingPages) return;
  loadingPages.setTransform(2, 0, 0, 2, 0, 0);
  loadingPages.clearRect(0, 0, 64, 64);
  loadingPages.lineWidth = .53;
  loadingPages.lineJoin = "round";
  loadingPages.strokeStyle = "#0c0c0c";

  for (const {corners, shade} of loadingSheetsAt(seconds)) {
    loadingPages.beginPath();
    loadingPages.moveTo(...corners[0]);
    for (const corner of corners.slice(1)) loadingPages.lineTo(...corner);
    loadingPages.closePath();
    loadingPages.fillStyle = "rgb(" + shade + "," + shade + "," + shade + ")";
    loadingPages.fill();
    loadingPages.stroke();
  }
  loaderMark.classList.add("has-loading-pages");
}

function finishOpeningLoad() {
  loading = false;
  loader.hidden = true;
  root.classList.remove("intro-dock");
  root.classList.add("ready");
  wake();
}

function updateOpeningLoad(now, y, height, lowMotion) {
  if (docking) return;
  if (lowMotion) {
    finishOpeningLoad();
    return;
  }
  const seconds = (now - start) / 1000;
  const count = imagesSettled
    ? Math.min(100, Math.round(100 * ease(seconds / 1.78)))
    : Math.min(84, Math.round(100 * ease(seconds / 1.78)));
  if (count !== shownProgress) {
    shownProgress = count;
    loaderValue.textContent = String(count);
    loader.setAttribute("aria-valuenow", count);
  }
  if (seconds < 1.78 || (!imagesSettled && seconds < 4.25)) return;

  if (y > height * .23) {
    finishOpeningLoad();
    return;
  }

  docking = true;
  loader.setAttribute("aria-valuenow", 100);
  const digits = Array.from("100", value => {
    const digit = document.createElement("span");
    digit.textContent = value;
    return digit;
  });
  loaderValue.replaceChildren(...digits);
  const exits = digits.map((digit, index) => digit.animate([
    {transform:"translateY(0) scaleY(1)"},
    {transform:"translateY(-1.29em) scaleY(1.3)"}
  ],{delay:42 + index * 24,duration:250,easing:"cubic-bezier(.2,.7,.21,1)",fill:"forwards"}));
  const lastExit = exits.at(-1);
  lastExit.finished.then(dockOpeningMark, finishOpeningLoad);
}

function dockOpeningMark() {
  if (reduced.matches || scrollY > innerHeight * .23) {
    finishOpeningLoad();
    return;
  }
  const startMark = loaderMark.getBoundingClientRect();
  const endMark = logoMark.getBoundingClientRect();
  const x = endMark.left + endMark.width * .5 - startMark.left - startMark.width * .5;
  const lift = endMark.top + endMark.height * .5 - startMark.top - startMark.height * .5;
  const scale = endMark.width / startMark.width;
  root.classList.add("intro-dock");
  loader.classList.add("docking");
  const transferDuration = 660;
  const transfer = loaderMark.animate([
    {transform:"translate(-50%, -50%) translate3d(0, 0, 0) scale(1)", offset:0},
    {transform:"translate(-50%, -50%) translate3d(" + x * .66 + "px, " + lift * .55 + "px, 0) scale(.64)", offset:.55},
    {transform:"translate(-50%, -50%) translate3d(" + x + "px, " + lift + "px, 0) scale(" + scale + ")", offset:1}
  ], {duration:transferDuration,easing:"cubic-bezier(.37,.06,.28,1)",fill:"forwards"});
  transfer.finished.then(finishOpeningLoad, finishOpeningLoad);
}

function frame(now) {
  request = 0;
  const seconds = now / 1000;
  const dt = last ? Math.min(.06, (now - last) / 1000) : 0;
  last = now;
  const lowMotion = reduced.matches;
  if (layoutDirty) measure();
  if (rulerTarget !== null) {
    window.scrollTo({top:rulerTarget, behavior:"instant"});
    rulerTarget = null;
  }
  const y = scrollY;
  const difference = y - scrollPosition;
  scrollPosition = lowMotion || Math.abs(difference) > height * 1.8 || Math.abs(difference) < .55
    ? y : mix(scrollPosition, y, 1 - Math.exp(-18 * dt));
  const stats = {};
  for (const bound of bounds) {
    stats[bound.name] = {
      top:bound.top - y,
      active:bound.bottom > y && bound.top < y + height,
      progress:clamp((scrollPosition - bound.top) / bound.run)
    };
  }
  let moving = false;
  const motionTime = lowMotion ? .5 : (now - start) / 1000;
  if (loading) {
    if (!lowMotion) drawLoadingPages(motionTime);
    updateOpeningLoad(now, y, height, lowMotion);
    moving = loading && !docking;
  }

  const p = lowMotion ? 0 : stats.opening.progress;
  const sharedLibrary = !lowMotion && width > 690;
  const distance = Math.max(0, (scrollPosition - y - stats.opening.top) / height);
  const introProgress = sharedLibrary ? distance / 3.2 : p;
  const story = lowMotion ? 0 : sharedLibrary ? distance : p * 3.54;
  const openingVisible = sharedLibrary ? distance < carouselHandoff : stats.opening.active;
  let hasSharedWall = false;
  if (openingVisible) {
    if (!loading && !lowMotion) {
      openingTime += dt;
      // Keep the first wave at full speed, then slow the same flight clock.
      const flightRate = mix(1, .38, phase(openingTime, 1.4, 3));
      // Freeze emission before gathering so a sheet cannot wrap into the ring.
      flightTime += dt * flightRate * (1 - phase(introProgress, .025, .08));
    }
    const still = 3.16;
    const wind = lowMotion ? still : openingTime;
    const flight = lowMotion ? still : flightTime;
    const usingWebGL = !!renderOpening?.(story, wind, flight, width, height, now, !lowMotion && !loading, motionTime);
    openingVisual.hidden = !usingWebGL;
    hasSharedWall = sharedLibrary && usingWebGL;
    if (!sharedLibrary) {
      setMotion(openingVisual, "opacity", (1 - phase(-stats.library.top / height, -.6, 0)).toFixed(3));
    } else {
      setMotion(openingVisual, "opacity", "1");
    }
    if (!usingWebGL && stats.opening.active) {
      orbit(openingCards, p, wind, width, height, false, flight);
    }
    setMotion(openingCopy, "--hero-opacity", (1 - phase(introProgress, .007, .122)).toFixed(3));
    setMotion(openingCopy, "--hero-shift", (-phase(introProgress, .012, .17) * height * .16).toFixed(1) + "px");
    moving = moving || story < 4.18 || (story > 6.95 && story < carouselHandoff);
  } else {
    openingVisual.hidden = true;
  }
  openingVisual.classList.toggle("shared-library", sharedLibrary && openingVisual.classList.contains("has-opening-render"));
  for (const [name, stage] of sceneEntrances) {
    const {active, top} = stats[name];
    if (!active) continue;
    const entry = lowMotion ? 1 : phase((y - scrollPosition + top) / height, .92, .07);
    setMotion(stage, "--scene-entry", entry.toFixed(3));
    setMotion(stage, "--scene-lift", ((1 - entry) * 36).toFixed(1) + "px");
  }
  if (stats.library.active) {
    const travel = lowMotion ? 0 : ease(stats.library.progress);
    if (hasSharedWall) {
      libraryCopy.forEach((element, i) => {
        const reveal = phase(story, 3.83 + i * .16, 4.74 + i * .18);
        const leave = phase(story, 6.28 + i * .11, 7.04 + i * .11);
        setMotion(element, "--library-alpha", (reveal * (1 - leave)).toFixed(3));
        setMotion(element, "--library-reveal", ((1 - reveal) * 100).toFixed(2) + "%");
        setMotion(element, "--library-rise", ((1 - reveal - leave) * 22).toFixed(1) + "px");
      });
    } else {
      setMotion(wall, "--wall-shift", mix(-32, -285, travel).toFixed(1) + "px");
    }
  }
  if (stats.presets.active) {
    if (categoryOverride && Math.abs(y - categoryOverride.y) > height * .3) categoryOverride = null;
    if (lowMotion) {
      categoryBlend = [{index:selection, weight:1}];
    } else if (categoryOverride) {
      const {from, index, start} = categoryOverride;
      const weight = phase(seconds - start, 0, .54);
      categoryBlend = weight === 1 ? [{index, weight:1}] : categoryButtons
        .map((_, i) => ({index:i, weight:(from.find(item => item.index === i)?.weight ?? 0)
          * (1 - weight) + (i === index ? weight : 0)}))
        .filter(item => item.weight > .001);
    } else {
      const lastCategory = categoryButtons.length - 1;
      const position = clamp(stats.presets.progress * categoryButtons.length - .5, 0, lastCategory);
      const index = Math.floor(position);
      const weight = phase(position - index, .15, .85);
      categoryBlend = weight === 0 ? [{index, weight:1}] : [
        {index, weight:1 - weight}, {index:index + 1, weight}
      ];
      selectCategory(Math.round(position));
    }
    const desktop = width > 690;
    const cardWidth = desktop ? Math.min(width * .083, height * .166) : Math.min(width * .17, height * .15);
    const center = width * (desktop ? .7825 : .70);
    setMotion(categoriesStage, "--preset-handoff", hasSharedWall ? "0" : "1");
    const carouselWeight = desktop ? categoryBlend.find(item => item.index === 0)?.weight ?? 0 : 0;
    setMotion(categoriesStage, "--category-index", selection);
    categoryCards.forEach((card, i) => {
      const p = [0, 0, 0, 0, 0, 0, 0, 0];
      let rollX = 0, rollY = 0;
      for (const {index, weight} of categoryBlend) {
        const shape = categoryPose(index, i, motionTime, width, height, cardWidth, center);
        const roll = shape[5] * Math.PI / 180;
        rollX += Math.cos(roll) * weight;
        rollY += Math.sin(roll) * weight;
        for (let key = 0; key < shape.length; key++) p[key] += shape[key] * weight;
      }
      const roll = Math.atan2(rollY, rollX) * 180 / Math.PI;
      if (carouselWeight > 0) {
        paintProjectedCarousel(card, p, roll, width * .5 - center, height * 1.7, carouselWeight);
      } else {
        paint(card, p[0], p[1], p[2], p[3], p[4], roll, p[6], p[7], 0);
      }
    });
    moving = true;
  }
  if (stats.shortcut.active) {
    const p = lowMotion ? .47 : stats.shortcut.progress;
    const sweep = phase(p, .04, .91);
    setMotion(shortcut, "--shortcut-left", mix(100,-73,sweep).toFixed(2) + "%");
    setMotion(shortcut, "--shortcut-right", mix(-100,73,sweep).toFixed(2) + "%");
    const spread = .36 + Math.sin(p * Math.PI) * .64;
    fanCards.forEach((card, i) => {
      const n = i - 3.5;
      paint(card,n * Math.min(width * .018, 28) * spread, Math.abs(n) * 5, i * 7, 0, 0, n * 6.7 * spread, 1 + .13 * Math.sin(p * Math.PI));
    });
  }
  if (stats["how-it-works"].active) {
    const p = stats["how-it-works"].progress;
    if (craftChoice && Math.abs(y - craftChoice.y) > height * .45) craftChoice = null;
    const step = craftChoice ? craftChoice.i : Math.min(3, Math.floor(p * 4.75));
    if (activeStep !== step) {
      activeStep = step;
      markChoice(stepButtons, step);
    }
    const outro = craftChoice || lowMotion ? 0 : phase(p, .84, .97);
    setMotion(craftStage, "--craft-outro", outro.toFixed(3));
    setMotion(craftStage, "--craft-outro-shift", (outro * 24).toFixed(1) + "px");
    if (step !== displayedStep) {
      if (hasCraftFrame && !lowMotion) {
        craftFrameContext.drawImage(minis.craft, 0, 0);
        craftChanged = seconds;
      }
      displayedStep = step;
    }
    drawLoop(minis.craft, motionTime * .84, [0,0,1,2][step], step === 2 ? "#553ac3" : "#141415", step === 1 ? "Motion study" : "");
    if (!lowMotion && seconds - craftChanged < .38) {
      craftContext.globalAlpha = 1 - phase(seconds - craftChanged, 0, .38);
      craftContext.drawImage(craftFrame, 0, 0);
      craftContext.globalAlpha = 1;
    }
    hasCraftFrame = true;
    moving = true;
  } else {
    hasCraftFrame = false;
    craftChanged = -1;
  }
  if (stats.distortion.active) {
    warpPointer = lowMotion ? .5 : mix(warpPointer, pointer, 1 - Math.exp(-7 * dt));
    drawWarp(lowMotion ? 0 : stats.distortion.progress, motionTime * .74, width, height);
    moving = true;
  }
  if (stats.mcp.active) {
    drawLoop(minis.agent,motionTime * .86,agentPreset);
    moving = true;
  }
  if (stats.devices.active) {
    setMotion(deviceSet, "--device-shift", (lowMotion ? 0 : mix(46, -46, ease(stats.devices.progress))).toFixed(1) + "px");
    setMotion(deviceSet, "--device-stack", (lowMotion ? 0 : (1 - phase(stats.devices.progress, .04, .42))).toFixed(3));
    setMotion(deviceSet, "--tile-shift", (lowMotion ? 0 : Math.sin(motionTime * .55) * 32 - 15).toFixed(1) + "px");
    drawLoop(minis.desktop,motionTime * .84,1);
    moving = true;
  }
  if (stats.export.active) {
    setMotion(format, "--format-tilt", (lowMotion ? 0 : mix(-13,8,ease(stats.export.progress))).toFixed(2) + "deg");
  }
  if (stats.contact.active) {
    orbit(contactCards, 0, motionTime * .92, width, height, true);
    moving = true;
  }
  if (stats.app.active) {
    const entry = lowMotion ? 1 : clamp(1 - stats.app.top / height);
    setMotion(launcher, "--launch-alpha", (phase(entry, .06, .28) * (1 - phase(entry,.65,.96))).toFixed(3));
    setMotion(launcher, "--launch-progress", Math.round(entry * 100) + "%");
    setMotion(studioSection, "--studio-scale", mix(.83, 1, ease(entry)).toFixed(3));
    setMotion(studioSection, "--studio-shift", mix(28, 0, ease(entry)).toFixed(1) + "px");
    if (isPlaying) playhead = (playhead + dt * Number(speedInput.value)) % 12;
    drawStudio();
    moving = moving || isPlaying;
  }

  const progress = clamp(y / pageLength);
  setMotion(ruler, "--ruler-position", (progress * rulerTravel + rulerThumbHeight * .5).toFixed(1) + "px");
  const value = Math.round(progress * 100);
  if (rulerValue !== value) {
    rulerValue = value;
    ruler.setAttribute("aria-valuenow", value);
  }
  const direction = y - lastScroll;
  if (y < height * .2 || (direction < -2 && stats.app.top > height)) topbar.classList.remove("away");
  else if (direction > 2) topbar.classList.add("away");
  lastScroll = y;

  if ((moving && !lowMotion) || (stats.app.active && isPlaying) || Math.abs(difference) > .45) wake();
}

function wake() {
  if (!request && !document.hidden) request = requestAnimationFrame(frame);
}

addEventListener("scroll", wake, {passive:true});
addEventListener("resize",invalidateLayout,{passive:true});
reduced.addEventListener("change",invalidateLayout);
document.fonts.ready.then(invalidateLayout);
new ResizeObserver(invalidateLayout).observe(document.documentElement);
document.addEventListener("visibilitychange", () => {
  last = 0;
  wake();
});
Promise.allSettled(illustrations.map(image => image.decode())).then(() => {
  imagesSettled = true;
  wake();
});
wake();