const openingArtworkOrder = [0, 5, 1, 2, 3, 4, 7, 6];

const carouselHandoff = 8.61;

function carouselPresentation(index, seconds, width, height) {
  const angle = index * Math.PI / 5 + seconds * .43;
  const side = Math.sin(angle);
  const front = Math.cos(angle);
  return {
    x:width * (.276 + side * .154),
    y:height * (.047 + front * .075 - side * .058),
    z:height * front * .28,
    rx:-.12,
    ry:side * 1.12 + front * .14,
    roll:-.105 + side * .09,
    size:Math.min(width * .083, height * .166) * (.87 + front * .22)
  };
}

function openingAperture(width, height) {
  return Math.min(width * .218, height * .232);
}

// Every pass travels straight through the same aperture. Stagger emission
// around the opening without changing a sheet's velocity when it becomes visible.
function openingFlight(index, seconds, width, height) {
  const group = Math.floor(index / 8);
  const slot = index % 8;
  const seed = Math.sin((index + 1) * 2.39996);
  const order = ((slot * 3 + group) * 7) % 24;
  const delay = .035 + order * .165 - .40 * (1 - Math.exp(-order * .22)) + seed * .012;
  const lap = 3.72;
  const elapsed = Math.max(0, seconds - delay);
  const age = elapsed % lap;
  const depth = age / lap;
  const aperture = openingAperture(width, height);
  const speed = Math.max(height * .25, width * .129) * (1 + seed * .08);
  const radius = aperture * .53 + age * speed * (1 + .18 * depth);
  const lane = slot * Math.PI / 4 + group * .32 - .58 + seed * .12;
  const angle = lane + Math.sin(age * 1.32 + seed * 3.1) * .035;
  const z = height * mix(-.16, .09, depth);
  const distance = 1 - z / (height * 1.7);
  // Point the paper's long dimension down its lane before it clears the mask.
  const roll = lane - Math.PI * .5 + seed * .16 + (group === 1 ? Math.PI : 0);
  const fade = phase(seconds, delay, delay + .09) * phase(age, 0, .07)
    * (1 - phase(age, lap - .38, lap));
  const lean = phase(age, .68, 3.2);
  return {
    x: Math.cos(angle) * radius * distance,
    y: Math.sin(angle) * radius * distance,
    angle, seed, z,
    reveal:radius / aperture + seed * .085 + (group - 1) * .024,
    rx: Math.sin(lane - .3) * .14 + lean * .20 * Math.sin(age * 1.35 + slot),
    ry: Math.cos(lane + .3) * .27 + lean * .37 * Math.sin(age * 1.48 + index),
    roll: Math.atan2(Math.sin(roll), Math.cos(roll)),
    scale: (.89 + depth * .12) * (1 + seed * .10) * distance,
    fringe: mix(.98, .14, phase(radius / aperture, 1.23, 3.08)) * (.96 + seed * .04),
    alpha: fade,
    fallbackAlpha: fade * phase(radius, aperture * .93, aperture * 1.46)
  };
}

const wakeDuration = .86;

// Short overlapping waves follow the cursor's path through the paper.
function pointerWake(x, y, pulses, now, radius) {
  let dx = 0, dy = 0, flexX = 0, flexY = 0;
  for (const pulse of pulses) {
    const age = (now - pulse.time) / 1000;
    const offsetX = x - pulse.x;
    const offsetY = y - pulse.y;
    const along = clamp(offsetX * pulse.tx + offsetY * pulse.ty, -pulse.halfLength, pulse.halfLength);
    const vx = offsetX - pulse.tx * along;
    const vy = offsetY - pulse.ty * along;
    const distance = Math.hypot(vx, vy);
    const crest = (distance / radius - age * 1.57 - .055) / .27;
    const front = Math.exp(-crest * crest);
    const trough = Math.exp(-Math.pow(crest + 1.13, 2)) * .49;
    const envelope = phase(age, 0, .052) * (1 - phase(age, .20, wakeDuration)) * pulse.strength;
    const pressure = (front - trough) * envelope / (distance + radius * .17);
    const flowX = vx * pressure;
    const flowY = vy * pressure;
    const drift = front * envelope * .10;
    dx += (flowX + pulse.tx * drift) * radius * .029;
    dy += (flowY + pulse.ty * drift) * radius * .029;
    flexX += flowX + pulse.tx * drift;
    flexY += flowY + pulse.ty * drift;
  }

  const scale = 1 / Math.sqrt(1 + Math.pow(Math.hypot(dx, dy) / (radius * .046), 2));
  return {x:dx * scale, y:dy * scale, flexX, flexY};
}

function advanceOpeningSheet(sheet, target, dt) {
  const frequency = 10.8;
  const decay = Math.exp(-frequency * dt);
  const deltaX = sheet.x - target.x;
  const deltaY = sheet.y - target.y;
  const nextX = (sheet.vx + frequency * deltaX) * dt;
  const nextY = (sheet.vy + frequency * deltaY) * dt;
  sheet.vx = (sheet.vx - frequency * nextX) * decay;
  sheet.vy = (sheet.vy - frequency * nextY) * decay;
  sheet.x = target.x + (deltaX + nextX) * decay;
  sheet.y = target.y + (deltaY + nextY) * decay;
  return sheet;
}

// The opening scene uses its own textured, curved meshes. The CSS posters
// remain available if the browser cannot create a WebGL context.
function makeOpeningRenderer(container, images, pointerSurface) {
  const canvas = document.createElement("canvas");
  canvas.className = "opening-render";
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl", {alpha:true, antialias:true, depth:true, premultipliedAlpha:true});
  if (!gl) return null;
  const vertex = `
    attribute vec2 aPlane;
    uniform vec2 uViewport;
    uniform vec3 uPosition;
    uniform vec3 uAngle;
    uniform vec2 uSize;
    uniform float uBend;
    uniform vec3 uWind;
    uniform vec2 uWake;
    varying vec2 vUV;
    varying float vLight;

    void main() {
      vUV = aPlane + .5;
      vec2 sheet = clamp(aPlane, vec2(-.5), vec2(.5));
      float edge = sheet.x * 2.;
      float lift = .24 + .76 * pow(max(abs(sheet.x), abs(sheet.y)) * 2., 1.55);
      float gust = sheet.x * 5.0 + sheet.y * 6.2 - uWind.y;
      float flutter = sheet.x * 9.1 - sheet.y * 4.4 + uWind.z;
      float ripple = (sin(gust) + .30 * sin(flutter)) * uWind.x * lift;
      float wake = dot(sin(sheet * 4.8), uWake) * lift;
      vec3 plane = vec3(aPlane * uSize, -edge * edge * uBend + ripple + wake);
      plane.x += sin(gust + .8) * uWind.x * .15 * sheet.y;
      plane.y += cos(flutter) * uWind.x * .12 * sheet.x;
      float movingPaper = smoothstep(0., .04 * uSize.x, uWind.x);
      vLight = clamp((cos(gust) + .36 * cos(flutter)) * lift * .20, -.22, .22) * movingPaper;
      float sx = sin(uAngle.x), cx = cos(uAngle.x);
      float sy = sin(uAngle.y), cy = cos(uAngle.y);
      float sz = sin(uAngle.z), cz = cos(uAngle.z);
      plane = vec3(plane.x, plane.y * cx - plane.z * sx, plane.y * sx + plane.z * cx);
      plane = vec3(plane.x * cy + plane.z * sy, plane.y, -plane.x * sy + plane.z * cy);
      plane.xy = vec2(plane.x * cz - plane.y * sz, plane.x * sz + plane.y * cz);
      plane += uPosition;

      float distance = 1. - plane.z / (uViewport.y * 1.7);
      // Use perspective for the silhouette, and mostly sheet-level depth for
      // compositing. Full geometric depth makes neighboring prints slice
      // through one another when their wind-driven edges overlap.
      float layer = mix(uPosition.z, plane.z, .045);
      gl_Position = vec4(plane.x * 2. / uViewport.x, -plane.y * 2. / uViewport.y,
        -layer * distance / (uViewport.y * 2.), distance);
    }
  `;
  const fragment = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform sampler2D uArt;
    uniform vec2 uTrail;
    uniform float uFringe;
    uniform float uAlpha;
    uniform float uRound;
    uniform bool uDepthOnly;
    uniform vec4 uAperture;
    uniform float uReveal;
    uniform float uPerimeter;
    uniform float uClipX;
    varying vec2 vUV;
    varying float vLight;

    float paper(vec2 uv, float feather) {
      vec2 point = abs(uv - .5) - (.5 - uRound);
      float d = length(max(point, 0.)) + min(max(point.x, point.y), 0.) - uRound;
      return 1. - smoothstep(-feather, feather, d);
    }

    vec4 flyingPrint(vec2 uv, vec2 axis, float solid, float radial, float rim) {
      float inner = 1. - smoothstep(1.13, 1.98, radial);
      float strength = max(inner, rim * .86);
      vec3 artwork = texture2D(uArt, uv, inner * 1.85).rgb;
      if (strength < .012) return vec4(artwork * solid, solid);

      // The trailing part of the art stays stretched while the leading
      // part has already cleared the optical boundary.
      vec2 direction = axis * (inner >= rim ? 1. : -1.);
      vec2 crossAxis = vec2(-direction.y, direction.x);
      float across = clamp(dot(uv - .5, crossAxis) * 2., -1., 1.);
      vec2 drag = direction * (mix(.025, .40, strength) - .095 * inner - .045 * rim);
      vec2 split = (direction * .027 + crossAxis * across * .020) * strength * (1. - .14 * inner);
      vec2 redUV = uv - drag * .85 - split;
      vec2 greenUV = uv - drag * .65;
      vec2 blueUV = uv - drag * .47 + split;
      vec2 nearRed = mix(uv, redUV, .37);
      vec2 nearGreen = mix(uv, greenUV, .37);
      vec2 nearBlue = mix(uv, blueUV, .37);
      float soft = mix(.009, .080, strength);
      vec3 farMask = vec3(paper(redUV, soft), paper(greenUV, soft), paper(blueUV, soft));
      vec3 nearMask = vec3(paper(nearRed, soft), paper(nearGreen, soft), paper(nearBlue, soft));
      float farSoftness = strength * 2.6 + inner * 1.65;
      float nearSoftness = strength * 1.4 + inner * 1.75;
      vec3 farInk = vec3(texture2D(uArt, redUV, farSoftness).r,
        texture2D(uArt, greenUV, farSoftness).g, texture2D(uArt, blueUV, farSoftness).b);
      vec3 nearInk = vec3(texture2D(uArt, nearRed, nearSoftness).r,
        texture2D(uArt, nearGreen, nearSoftness).g, texture2D(uArt, nearBlue, nearSoftness).b);
      vec3 mask = mix(nearMask, farMask, .61);
      float coverage = max(mask.r, max(mask.g, mask.b));
      vec3 ink = mix(nearInk * nearMask, farInk * farMask, .61)
        + vec3(.961, .961, .969) * (coverage - mask);
      if (inner > .012) {
        // The inner edge feathers through pale gold; lilac and cyan stay
        // farther from the aperture and are strongest on the side edges.
        float coolBand = smoothstep(1.21, 1.46, radial);
        float blueEdge = smoothstep(.73, .98, abs(across));
        vec3 refraction = mix(vec3(.998, .865, .51), vec3(.77, .60, .88), coolBand);
        refraction = mix(refraction, vec3(.24, .67, .99),
          coolBand * mix(.54, .94, blueEdge));
        float colorBand = smoothstep(.99, 1.16, radial) * (1. - smoothstep(1.22, 1.63, radial));
        float light = dot(ink, vec3(.2126, .7152, .0722));
        // Hold on to the print's shading while smoothing competing hues.
        ink = mix(ink, vec3(light), colorBand * .26);
        ink = mix(ink, refraction * coverage, colorBand * mix(.51, .62, blueEdge));
        float goldLight = colorBand * (1. - coolBand) * .20;
        ink += (coverage - ink) * vec3(1., .79, .28) * goldLight;

        // Preserve thin print details across the direction of travel,
        // while stretching them along it into short chromatic streaks.
        float streakWeight = smoothstep(1.06, 1.21, radial) * (1. - smoothstep(1.38, 1.73, radial));
        if (streakWeight > .018) {
          float along = dot(uv - .5, direction);
          vec2 stripeUV = uv - direction * (along * .62 + .23 * inner);
          vec2 colorOffset = (crossAxis * .009 + direction * .022) * inner;
          vec3 stripes = vec3(texture2D(uArt, stripeUV - colorOffset, .52).r,
            texture2D(uArt, stripeUV, .52).g,
            texture2D(uArt, stripeUV + colorOffset, .52).b);
          vec3 diffuse = texture2D(uArt, stripeUV, 3.35).rgb;
          float stripeMask = paper(stripeUV, .032) * streakWeight * .78;
          vec3 detail = clamp(stripes - diffuse, vec3(-.41), vec3(.30));
          ink = clamp(ink + detail * coverage * stripeMask, vec3(0.), vec3(coverage));
        }
      }
      float blend = smoothstep(0., .82, strength);
      vec4 print = mix(vec4(artwork * solid, solid), vec4(ink, coverage), blend);
      // Keep the central refraction close to the sheet while allowing
      // the texture underneath to soften independently of its outline.
      if (inner > .012) {
        float outline = paper(uv - direction * (.058 * inner), mix(.005, .041, inner));
        float limit = mix(1., outline, smoothstep(.012, .30, inner));
        print *= min(1., limit / max(print.a, .001));
      }
      return print;
    }

    void main() {
      if (gl_FragCoord.x > uClipX) discard;
      vec2 uv = vUV;
      float solid = paper(uv, .005);
      vec2 axis = normalize(uTrail + vec2(.0001, 0.));
      float side = dot(uv - .5, axis) / (.5 * (abs(axis.x) + abs(axis.y)));
      float radial = 3.;
      float aperture = 1.;
      if (uAperture.w > .005) {
        float screenRadius = length((gl_FragCoord.xy - uAperture.xy) / uAperture.z);
        // The fade follows each sheet's own long axis. Keep a broad
        // central gap without clipping each print to the same circle.
        float printRadius = uReveal - side * .37;
        radial = mix(screenRadius, printRadius, .88);
        aperture = mix(1., smoothstep(.90, 1.23, radial), uAperture.w);
      }
      if (uDepthOnly) {
        if (solid * aperture < .99 || uAlpha < .90) discard;
        gl_FragColor = vec4(0.);
        return;
      }
      // Sample opposite sides of a print at the two screen boundaries:
      // inward at the opening, outward at the viewport crop.
      vec2 screenPoint = (gl_FragCoord.xy - uAperture.xy) / uAperture.xy;
      float rim = smoothstep(.765, 1.025, max(abs(screenPoint.x), abs(screenPoint.y))) * uPerimeter;
      if (uAperture.w >= .999) {
        vec4 print = flyingPrint(uv, axis, solid, radial, rim);
        if (print.a * aperture < .007) discard;
        gl_FragColor = vec4(clamp(print.rgb * (1. + vLight * .33), 0., 1.), print.a) * (uAlpha * aperture);
        return;
      }
      float edge = smoothstep(-.11, 1.04, side);
      float outsideEdge = smoothstep(-.22, 1.03, -side);
      float centerBlur = uAperture.w * (1. - smoothstep(1.17, 1.62, radial));
      float insideBend = max(edge, centerBlur * .88) * uFringe * (1. - rim * .88);
      float outsideBend = outsideEdge * rim * .94;
      float bend = min(1., insideBend + outsideBend);
      float towardOutside = outsideBend / max(.001, insideBend + outsideBend);
      float opticalSide = mix(side, -side, towardOutside);
      float opticalEdge = mix(edge, outsideEdge, towardOutside);
      float dispersion = max(uFringe, rim * .96);
      vec2 rayAxis = axis * (1. - 2. * towardOutside);
      float glowFoot = smoothstep(1.04, 1.20, radial)
        * (1. - smoothstep(1.25, 1.48, radial)) * uAperture.w;
      float body = solid * (1. - bend * mix(.87, .75, towardOutside));
      vec3 color = texture2D(uArt, uv).rgb * body;
      float alpha = body;

      if (bend > .014) {
        // Refract each channel at a different offset and let its own
        // silhouette supply coverage. This makes color at the paper edge,
        // including on white artwork, without drawing duplicate outlines.
        vec2 streak = rayAxis * bend * mix(.30, .34, towardOutside);
        vec2 foot = uv - streak;
        vec2 sampleRadius = rayAxis * (.033 + .125 * max(opticalEdge, centerBlur)) * dispersion;
        vec2 redUV = foot - sampleRadius;
        vec2 blueUV = foot + sampleRadius;
        float feather = .024 + .065 * bend + rim * .022;
        vec3 channel = vec3(paper(redUV, feather), paper(foot, feather), paper(blueUV, feather));
        float softness = 1.1 + 3.1 * bend + rim * .53;
        vec3 throughGlass = mix(vec3(.961, .961, .969), vec3(
          texture2D(uArt, redUV, softness).r,
          texture2D(uArt, foot, softness).g,
          texture2D(uArt, blueUV, softness).b
        ), channel);
        float rayCoverage = max(channel.r, max(channel.g, channel.b));
        float band = mix(smoothstep(.12, 1.36, opticalSide),
          1. - smoothstep(1.06, 1.46, radial), centerBlur * (1. - towardOutside));
        vec3 glass = mix(vec3(.035, .44, 1.), vec3(.75, .20, .78), smoothstep(.05, .53, band));
        glass = mix(glass, vec3(1., .61, .11), smoothstep(.45, .83, band));
        glass = mix(glass, vec3(1., .91, .61), smoothstep(.75, 1., band));
        float tint = (.34 + .19 * opticalEdge + rim * .08 + centerBlur * .26) * pow(dispersion, 1.55);
        vec3 refracted = mix(throughGlass, glass, tint);
        float warmLip = glowFoot * smoothstep(.34, .83, side) * uFringe;
        refracted = mix(refracted, vec3(.998, .820, .51), warmLip * .40);
        float ray = rayCoverage * bend;
        color += refracted * ray;
        alpha += ray;
      }
      float coolerEdge = solid * (1. - smoothstep(-1., -.82, opticalSide)) * dispersion * .34;
      color = mix(color, vec3(.09, .53, 1.) * alpha, coolerEdge);
      if (alpha < .007 && uAperture.w <= .005) discard;
      color /= max(alpha, .001);

      float bleach = (1. - smoothstep(1.02, 1.23, radial)) * uAperture.w;
      color = mix(color, vec3(.961, .961, .969), bleach * .30);
      float transparency = 1. - smoothstep(.7, 1.52, opticalSide) * dispersion * .69;
      float coverage = min(1., alpha) * uAlpha * aperture * transparency;
      vec4 paperColor = vec4(clamp(color * (1. + vLight * .33), 0., 1.) * coverage, coverage);
      if (uAperture.w > .005) {
        vec4 flightColor = flyingPrint(uv, axis, solid, radial, rim);
        flightColor.rgb *= 1. + vLight * .33;
        paperColor = mix(paperColor, flightColor * (uAlpha * aperture), uAperture.w);
      }
      gl_FragColor = paperColor;
    }
  `;

  function compile(type, sourceCode) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, sourceCode);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    gl.deleteShader(shader);
    return null;
  }

  const vertexShader = compile(gl.VERTEX_SHADER, vertex);
  const fragmentShader = compile(gl.FRAGMENT_SHADER, fragment);
  if (!vertexShader || !fragmentShader) return null;
  const program = gl.createProgram();
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const uniforms = Object.fromEntries(["Viewport", "Position", "Angle", "Size", "Bend", "Wind", "Wake", "Art", "Trail", "Fringe", "Alpha", "Round", "DepthOnly", "Aperture", "Reveal", "Perimeter", "ClipX"].map(name => [name, gl.getUniformLocation(program, "u" + name)]));

  // Extra mesh space at the edges lets the optical trail leave the print.
  const mesh = [];
  const columns = 22;
  const rows = 7;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const x = col / columns * 1.64 - .82;
      const y = row / rows * 1.64 - .82;
      const nextX = x + 1.64 / columns;
      const nextY = y + 1.64 / rows;
      mesh.push(x, y, nextX, y, x, nextY, nextX, y, nextX, nextY, x, nextY);
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW);
  const plane = gl.getAttribLocation(program, "aPlane");
  gl.enableVertexAttribArray(plane);
  gl.vertexAttribPointer(plane, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(uniforms.Art, 0);
  gl.clearColor(0, 0, 0, 0);
  gl.depthFunc(gl.LEQUAL);

  let textures;
  let sizedWidth = 0;
  let sizedHeight = 0;
  let lost = false;
  canvas.addEventListener("webglcontextlost", () => {
    lost = true;
    canvas.hidden = true;
    container.classList.remove("has-opening-render");
  });
  pointerSurface.prepend(canvas);

  function upload() {
    if (!images.every(image => image.complete && image.naturalWidth)) return false;
    try {
      // A power-of-two backing texture allows a softer mip level at the
      // colored edge while the center of each print stays sharp.
      const backing = document.createElement("canvas");
      backing.width = 512;
      backing.height = 512;
      const paint = backing.getContext("2d", {alpha:false});
      paint.imageSmoothingQuality = "high";
      textures = images.map(image => {
        paint.drawImage(image, 0, 0, 512, 512);
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, backing);
        gl.generateMipmap(gl.TEXTURE_2D);
        return texture;
      });
      container.classList.add("has-opening-render");
      return true;
    } catch {
      lost = true;
      canvas.hidden = true;
      return false;
    }
  }

  let lastWakeSample = null;
  let interactive = false;
  const pulses = [];
  let previousFrame = 0;
  const sheetMotion = Array.from({length:24}, () => ({x:0,y:0,vx:0,vy:0,flexX:0,flexY:0}));
  const atRest = {x:0,y:0,flexX:0,flexY:0};
  pointerSurface.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse" || !interactive) return;
    const {clientX:x, clientY:y} = event;
    const time = performance.now();
    const last = lastWakeSample;
    if (last && time - last.time < 175) {
      const dx = x - last.x;
      const dy = y - last.y;
      const distance = Math.hypot(dx, dy);
      const elapsed = time - last.time;
      if (distance < 4 || (elapsed < 29 && distance < 20)) return;
      pulses.push({
        x:(last.x + x) * .5,
        y:(last.y + y) * .5,
        tx:dx / distance,
        ty:dy / distance,
        halfLength:Math.min(distance * .5, 30),
        time:(last.time + time) * .5,
        strength:mix(.18, .68, phase(distance / Math.max(elapsed, 8), .055, .98))
      });
      if (pulses.length > 18) pulses.shift();
    }
    lastWakeSample = {x, y, time};
  }, {passive:true});
  pointerSurface.addEventListener("pointerleave", () => {
    lastWakeSample = null;
  }, {passive:true});

  const fullTurn = Math.PI * 2;
  const remainingSlots = Array.from({length:117}, (_, index) => {
    const column = index % 13 - 5;
    const row = Math.floor(index / 13) - 4;
    return {column, row, artwork:(column + row * 3 + 24) % 8};
  }).sort((a, b) => Math.abs(a.column) + Math.abs(a.row) * .87 - Math.abs(b.column) - Math.abs(b.row) * .87);
  const heroSlots = Array.from({length:24}, (_, i) => {
    const index = remainingSlots.findIndex(slot => slot.artwork === i % 8);
    return remainingSlots.splice(index, 1)[0];
  });
  const gridSlots = heroSlots.concat(remainingSlots);

  function layout(i, story, time, flightTime, w, h, presentationTime) {
    const extra = i >= 24;
    const seed = Math.sin((i + 1) * 2.39996);
    const stagger = ((i * 7) % 24) / 23;
    const flight = extra ? null : openingFlight(i, flightTime, w, h);
    const gather = phase(story, .09 + .30 * stagger, 1.16 + .38 * stagger);
    const releaseStart = 2.05;
    // Brake the whole ring before releasing its right-hand seam.
    const brakeStart = 1.40;
    const brakeDuration = releaseStart - brakeStart;
    const braking = clamp((story - brakeStart) / brakeDuration);
    const travel = Math.min(story, brakeStart)
      + brakeDuration * (braking - braking ** 3 + .5 * braking ** 4);
    const seamAngle = 1.72;
    const lap = i * fullTurn / 24 + seamAngle + (travel - (brakeStart + brakeDuration * .5)) * 1.48;
    const releaseOrder = (24 - i % 24) % 24;
    const release = clamp((story - releaseStart - releaseOrder * .035) / 1.12);
    const lift = phase(release, 0, .38);
    const unfold = phase(release, .49, 1);
    const exit = phase(story, 6.98 + i % 10 * .035, 7.98 + i % 10 * .048);
    const side = Math.sin(lap);
    const front = Math.cos(lap);
    const ringHeight = Math.min(h, w * .72);
    const radius = mix(.246, .146, phase(story, .83, 1.45))
      + .031 * phase(story, 1.58, releaseStart);
    const ringX = (side * radius + .015) * w;
    const ringY = (front * .082 + .029 + seed * .018) * ringHeight
      + (front * .37 - .22) * ringHeight * phase(story, .27, .73) * (1 - phase(story, .81, 1.51));
    const ringZ = front * ringHeight * .328;
    const ringYaw = Math.atan2(front, Math.sqrt(side * side * .78 + .008));
    const gridWidth = Math.min(w * .109, h * .218);
    const {column, row, artwork} = gridSlots[i];
    // Shift each settled row along its own axis in the plane of the library.
    const rowDirection = row % 2 === 0 ? -1 : 1;
    const rowSlide = phase(story, 4.02, 6.8);
    const across = (column + rowDirection * rowSlide * .92) * gridWidth * 1.082;
    const along = row * gridWidth * 1.444;
    const gridX = -w * .242 + across * .819 + along * .566;
    const gridY = -h * .014 - across * .276 + along * .521;
    const gridZ = -h * .08 - across * .501 + along * .633;
    const baseWidth = Math.max(w < 690 ? 62 : 0, 123 * Math.min(w / 1280, h / 690));
    const freeAlpha = flight?.alpha ?? 0;
    // The deck opens from one seam. Each print follows the same upper arc
    // before joining its own row in the mosaic.
    const ribbon = phase(release, .06, .68);
    const ribbonX = w * mix(.185, -.058, ribbon * ribbon);
    const ribbonY = -h * mix(.095, .397, ribbon);
    const ribbonZ = h * mix(.16, -.26, ribbon);
    const revealRow = phase(story, 2.97 + (row + 4) * .093, 3.32 + (row + 4) * .093);
    const flatten = extra ? 1 : phase(release, .33, .87);
    const firmPaper = phase(story, .43, 1.26);
    const ringLiftX = mix(ringX, ribbonX, lift);
    const ringLiftY = mix(ringY, ribbonY, lift);
    const ringLiftZ = mix(ringZ, ribbonZ, lift);
    const x = extra ? gridX - (1 - revealRow) * w * .19 :
      mix(mix(flight.x, ringLiftX, gather), gridX, unfold);
    const y = extra ? gridY - (1 - revealRow) * h * .18 :
      mix(mix(flight.y, ringLiftY, gather), gridY, unfold);
    const z = extra ? gridZ : mix(mix(flight.z, ringLiftZ, gather), gridZ, unfold);
    const pitchOver = phase(release, .06, .57);
    const tilt = extra ? .83 : mix(mix(flight.rx, mix(-.085 + front * .035, 1.06, pitchOver), gather), .83, unfold);
    const yaw = extra ? .525 : mix(mix(flight.ry, mix(ringYaw, .27, pitchOver), gather), .525, unfold);
    const roll = extra ? -.325 : mix(mix(flight.roll, mix(side * .048, -.24, pitchOver), gather), -.325, unfold);
    const size = extra ? gridWidth : mix(baseWidth * mix(flight.scale, 1.11, gather), gridWidth, unfold);

    const next = carouselPresentation(i, presentationTime, w, h);
    const stays = i < 10;
    const peel = extra ? phase(story, 6.90, 7.86) : exit;
    const fadeOut = stays ? 0 : phase(story, 7.05 + (row + 4) * .045, 7.54 + (row + 4) * .070);
    const alpha = (extra ? revealRow : mix(freeAlpha, 1, gather)) * (1 - fadeOut);
    return {
      index:openingArtworkOrder[artwork],
      x:mix(x, stays ? next.x : x + w * .24, peel),
      y:mix(y, stays ? next.y : y - h * .38, peel),
      z:mix(z, stays ? next.z : z, peel),
      rx:mix(tilt, next.rx, stays ? peel : 0),
      ry:mix(yaw, next.ry, stays ? peel : 0),
      roll:mix(roll, next.roll, stays ? peel : 0),
      size:mix(size, next.size, stays ? peel : 0),
      bend:baseWidth * mix(.045, .017, firmPaper) * (1 - flatten),
      wind:mix(.074 + .022 * Math.sin(time * 1.35 + i * .72), .008, firmPaper)
        * (1 - flatten) * (1 - phase(story, brakeStart, releaseStart)),
      wave:time * 3.1 + seed * 3.8,
      flutter:time * 2.5 + i * 1.43,
      fringe:mix(mix(flight?.fringe ?? 0, .10 + .32 * Math.pow(Math.abs(front), 3), gather), .045, flatten) * (1 - phase(story, 8.20, carouselHandoff)),
      trailX:mix(-Math.cos((flight?.angle ?? 0) - (flight?.roll ?? 0)), front * .94, gather),
      trailY:mix(-Math.sin((flight?.angle ?? 0) - (flight?.roll ?? 0)) * .83, -.10, gather),
      alpha,
      reveal:mix(flight?.reveal ?? 3, 3, gather),
      round:mix(.01, .038, gather)
    };
  }

  return (story, seconds, flightTime, width, height, now, allowPointer, presentationTime) => {
    if (lost || (!textures && !upload())) return false;
    // While the headline is visible it blends with the posters in the same layer.
    const canvasHost = story < .47 ? pointerSurface : container;
    if (canvas.parentElement !== canvasHost) canvasHost.prepend(canvas);
    if (width !== sizedWidth || height !== sizedHeight) {
      const dpr = Math.min(devicePixelRatio, 1.22, 1670 / width);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      sizedWidth = width;
      sizedHeight = height;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uniforms.Viewport, width, height);
    }
    const aperture = openingAperture(width, height) * canvas.width / width;
    const apertureStrength = 1 - phase(story, .12, .43);
    gl.uniform4f(uniforms.Aperture, canvas.width * .5, canvas.height * .5, aperture, apertureStrength);
    const wallClip = phase(story, 3.42, 4.21) * (1 - phase(story, 6.43, 7.75));
    gl.uniform1f(uniforms.ClipX, canvas.width * mix(1.01, .493, wallClip));
    const outsideBlur = Math.max(
      phase(flightTime, .24, 1.32) * (1 - phase(story, .21, .68)),
      phase(story, 2.51, 3.58) * .82 * (1 - phase(story, 8.20, carouselHandoff))
    );
    gl.uniform1f(uniforms.Perimeter, outsideBlur);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const frameStep = previousFrame ? Math.min(.035, (now - previousFrame) / 1000) : 0;
    previousFrame = now;
    interactive = allowPointer && story < .66;
    const response = interactive ? 1 - phase(story, .25, .66) : 0;
    if (!interactive) {
      lastWakeSample = null;
      pulses.length = 0;
    }
    while (pulses.length && now - pulses[0].time > wakeDuration * 1000) pulses.shift();

    const radius = Math.min(Math.max(width * .17, 130), height * .31);
    const followWave = 1 - Math.exp(-frameStep * 19);
    const count = story > 8.11 ? 10 : story > 2.86 ? gridSlots.length : 24;
    const cards = Array.from({length:count}, (_, i) => {
      const card = layout(i, story, seconds, flightTime, width, height, presentationTime);
      const motion = sheetMotion[i];
      if (!motion) return card;
      const distance = 1 - card.z / (height * 1.7);
      const target = response && pulses.length
        ? pointerWake(card.x / distance + width * .5, card.y / distance + height * .5, pulses, now, radius)
        : atRest;
      if (!response && Math.abs(motion.x) + Math.abs(motion.y) < .01) {
        motion.flexX = motion.flexY = 0;
        return card;
      }
      const movement = advanceOpeningSheet(motion, target, frameStep);
      card.x += movement.x * distance * response;
      card.y += movement.y * distance * response;
      motion.flexX = mix(motion.flexX, target.flexX, followWave);
      motion.flexY = mix(motion.flexY, target.flexY, followWave);
      const cos = Math.cos(card.roll);
      const sin = Math.sin(card.roll);
      const flex = card.size * response * .024;
      card.wakeX = clamp(motion.flexX * cos + motion.flexY * sin, -1, 1) * flex;
      card.wakeY = clamp(motion.flexY * cos - motion.flexX * sin, -1, 1) * flex;
      card.ry += motion.flexX * response * .065;
      card.rx -= motion.flexY * response * .065;
      return card;
    })
      .filter(card => {
        if (card.alpha <= .012) return false;
        const perspective = 1 - card.z / (height * 1.7);
        const margin = card.size * 1.4;
        return Math.abs(card.x) < width * .5 * perspective + margin
          && Math.abs(card.y) < height * .5 * perspective + margin;
      })
      .sort((a, b) => a.z - b.z);

    function draw(card) {
      gl.bindTexture(gl.TEXTURE_2D, textures[card.index]);
      gl.uniform3f(uniforms.Position, card.x, card.y, card.z);
      gl.uniform3f(uniforms.Angle, card.rx, card.ry, card.roll);
      gl.uniform2f(uniforms.Size, card.size, card.size * 4 / 3);
      gl.uniform1f(uniforms.Bend, card.bend);
      gl.uniform3f(uniforms.Wind, card.size * card.wind, card.wave, card.flutter);
      gl.uniform2f(uniforms.Wake, card.wakeX ?? 0, card.wakeY ?? 0);
      gl.uniform2f(uniforms.Trail, card.trailX, card.trailY);
      gl.uniform1f(uniforms.Fringe, card.fringe);
      gl.uniform1f(uniforms.Alpha, card.alpha);
      gl.uniform1f(uniforms.Reveal, card.reveal);
      gl.uniform1f(uniforms.Round, card.round);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 2);
    }

    // In the crowded ring, resolve opaque paper intersections per pixel so
    // neighboring cards don't switch whole layers when they cross.
    if (story >= .26 && story < 4.15) {
      gl.enable(gl.DEPTH_TEST);
      gl.uniform1i(uniforms.DepthOnly, 1);
      gl.colorMask(false, false, false, false);
      for (const card of cards) if (card.alpha >= .9) draw(card);
      gl.colorMask(true, true, true, true);
    } else {
      gl.disable(gl.DEPTH_TEST);
    }
    gl.uniform1i(uniforms.DepthOnly, 0);
    gl.depthMask(false);
    for (const card of cards) draw(card);
    return true;
  };
}
