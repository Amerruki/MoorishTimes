/*!
 * MoorishStar v1.0: the magazine's star as an object, turned with a finger, the
 * mouse or the arrow keys. An iPhone or an iPad can also set it down in the
 * room through its camera. native.js loads this file on the page that shows it.
 */
(function () {
  'use strict';

  var VERTEX = 'attribute vec3 p,n;uniform mat3 r;uniform vec3 k;varying vec3 N,P;' +
    'void main(){N=r*n;P=r*p*k.x;gl_Position=vec4(P.x*k.y,P.y*k.z,-P.z*.2,1.-P.z*.22);}';
  /* A room to reflect: a bright window above, a soft wall, a warm floor. */
  var PIXEL = 'precision highp float;varying vec3 N,P;uniform vec3 c;uniform float m;' +
    'float box(vec3 d,vec3 a,float w,float e){return smoothstep(w-e,w+e,dot(d,normalize(a)));}' +
    'vec3 room(vec3 d){vec3 s=mix(vec3(.3,.25,.2),vec3(1.15,1.14,1.12),smoothstep(-.9,.75,d.y))+vec3(.42,.4,.36)*smoothstep(.55,1.,d.z);' +
    's+=vec3(2.6,2.5,2.3)*box(d,vec3(-.5,.75,.6),.86,.1);s+=vec3(.9,1.,1.15)*box(d,vec3(.9,.15,.5),.88,.09);' +
    's+=vec3(.55,.42,.28)*box(d,vec3(.1,-.8,.5),.75,.22);return s;}' +
    'void main(){vec3 n=normalize(N),v=normalize(vec3(0,0,4.5)-P),d=normalize(reflect(-v,n)+P*vec3(.16,.3,0));' +
    'float f=pow(1.-max(dot(n,v),0.),5.);vec3 l=room(d)*.7+room(normalize(d+n*.6))*.3;' +
    'vec3 diffuse=c*(.35+.75*max(dot(n,normalize(vec3(-.4,.7,.7))),0.));' +
    'vec3 o=mix(diffuse+l*.12,l*mix(c,vec3(1),f),m);o=o/(1.+o*.22)*1.1;gl_FragColor=vec4(pow(o,vec3(.4545)),1.);}';

  function turnable(canvas, data) {
    var gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true });
    if (!gl) return false;
    var program = gl.createProgram();
    [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, PIXEL]].forEach(function (s) {
      var shader = gl.createShader(s[0]);
      gl.shaderSource(shader, s[1]);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    });
    gl.bindAttribLocation(program, 0, 'p');
    gl.bindAttribLocation(program, 1, 'n');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    var at = {};
    ['r', 'k', 'c', 'm'].forEach(function (name) { at[name] = gl.getUniformLocation(program, name); });

    var head = new Uint32Array(data, 0, 4);
    var offset = 16;
    var parts = [[head[0], head[1], [0.76, 0.515, 0.145], 1], [head[2], head[3], [0.012, 0.198, 0.503], 0.35]].map(function (part) {
      var points = gl.createBuffer();
      var faces = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, points);
      gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(data, offset, part[0] * 10), gl.STATIC_DRAW);
      offset += part[0] * 10;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, faces);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(data, offset, part[1] * 2), gl.STATIC_DRAW);
      offset += part[1] * 2 + (part[1] % 2) * 2;
      return { points: points, faces: faces, count: part[1], colour: part[2], metal: part[3] };
    });
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);

    var still = matchMedia('(prefers-reduced-motion:reduce)');
    var turn = -0.5;
    var tilt = 0.18;
    var speed = 0;
    var held = null;
    var frame = 0;
    var last = 0;

    function draw() {
      var ratio = Math.min(devicePixelRatio || 1, 2);
      var width = Math.round(canvas.clientWidth * ratio);
      var height = Math.round(canvas.clientHeight * ratio);
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      var a = Math.cos(turn), b = Math.sin(turn), c = Math.cos(tilt), d = Math.sin(tilt);
      gl.uniformMatrix3fv(at.r, false, [a, b * d, -b * c, 0, c, d, b, -a * d, a * c]);
      var small = Math.min(width, height);
      gl.uniform3f(at.k, 1 / 12000, 0.86 * small / width, 0.86 * small / height);
      parts.forEach(function (part) {
        gl.bindBuffer(gl.ARRAY_BUFFER, part.points);
        gl.vertexAttribPointer(0, 3, gl.SHORT, false, 10, 0);
        gl.vertexAttribPointer(1, 3, gl.BYTE, true, 10, 6);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, part.faces);
        gl.uniform3fv(at.c, part.colour);
        gl.uniform1f(at.m, part.metal);
        gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_SHORT, 0);
      });
    }
    function step(now) {
      var passed = Math.min((now - last) / 16.7, 3);
      last = now;
      frame = 0;
      turn += speed * passed;
      speed *= Math.pow(0.955, passed);
      draw();
      if (!held && Math.abs(speed) > 0.0004) ask();
    }
    function ask() {
      if (frame) return;
      frame = requestAnimationFrame(step);
    }
    function start() { last = performance.now(); ask(); }

    canvas.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      held = { x: e.clientX, y: e.clientY, at: e.timeStamp };
      speed = 0;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!held) return;
      var across = (e.clientX - held.x) * 3.4 / canvas.clientWidth;
      turn += across;
      tilt = Math.max(-1.2, Math.min(1.2, tilt + (e.clientY - held.y) * 2.4 / canvas.clientHeight));
      speed = across * 16.7 / Math.max(e.timeStamp - held.at, 8);
      held = { x: e.clientX, y: e.clientY, at: e.timeStamp };
      draw();
    });
    function release(e) {
      if (!held) return;
      if (still.matches || e.timeStamp - held.at > 80) speed = 0;
      held = null;
      start();
    }
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('keydown', function (e) {
      var move = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] }[e.key];
      if (!move) return;
      e.preventDefault();
      turn += move[0];
      tilt = Math.max(-1.2, Math.min(1.2, tilt + move[1]));
      draw();
    });
    canvas.addEventListener('webglcontextlost', function () { cancelAnimationFrame(frame); canvas.parentNode.classList.remove('on'); });
    new ResizeObserver(draw).observe(canvas);
    draw();
    if (!still.matches) { turn = -1.6; speed = 0.05; start(); }
    return true;
  }

  var d = document;
  var EN = /^en/i.test(d.documentElement.lang);
  var place = d.querySelector('#projet :is(.static-section-body,.page-section-text)');
  if (!place || d.querySelector('.mt-star')) return;

  var css = d.createElement('style');
  css.textContent = '.mt-star{position:relative;box-sizing:border-box;width:min(100%,420px);margin:28px auto 0;text-align:center}' +
    '.mt-star div{position:relative;aspect-ratio:1}.mt-star div>*{position:absolute;inset:0;width:100%;height:100%}' +
    '.mt-star img.still{object-fit:contain}.mt-star canvas{opacity:0;cursor:grab;touch-action:pan-y;border-radius:4px}.mt-star canvas:active{cursor:grabbing}' +
    '.mt-star canvas:focus-visible{outline:2px solid #1d7bbc;outline-offset:2px}.mt-star .on canvas{opacity:1}.mt-star .on .still{visibility:hidden}' +
    '.mt-star a{display:inline-block;margin-top:8px}.mt-star a img{display:block;width:204px;height:44px}@media print{.mt-star canvas,.mt-star a{display:none}}';
  d.head.appendChild(css);

  var figure = d.createElement('figure');
  figure.className = 'mt-star';
  var stage = d.createElement('div');
  var picture = d.createElement('img');
  picture.className = 'still';
  picture.alt = EN ? 'The star of The Moorish Times, in gold set on blue.' : 'L’étoile du Moorish Times, en or sur fond bleu.';
  picture.src = '/pwa/native/star.webp';
  var canvas = d.createElement('canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', picture.alt + (EN ? ' The arrow keys turn it.' : ' Les flèches la font tourner.'));
  stage.appendChild(picture);
  stage.appendChild(canvas);
  figure.appendChild(stage);

  /* The system opens the camera at once only when the link holds a picture and nothing else. */
  var link = d.createElement('a');
  if (link.relList && link.relList.supports && link.relList.supports('ar')) {
    var words = EN ? 'See it in your room' : 'La poser chez vous';
    link.rel = 'ar';
    link.href = '/pwa/native/star.usdz';
    var label = d.createElement('img');
    label.alt = words;
    label.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="204" height="44" viewBox="0 0 204 44"><rect width="204" height="44" rx="3" fill="#1d7bbc"/><g fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"><path d="M27 13l8 4.500v9L27 31l-8-4.500v-9z"/><path d="M19 17.500l8 4.500 8-4.500M27 22v9"/></g><text x="46" y="27.500" fill="#fff" font-family="-apple-system,system-ui,sans-serif" font-size="15" font-weight="600">' + words + '</text></svg>');
    link.appendChild(label);
    figure.appendChild(link);
  }
  place.appendChild(figure);

  function bring() {
    fetch('/pwa/native/star.bin').then(function (r) {
      if (!r.ok) throw new Error('star ' + r.status);
      return r.arrayBuffer();
    }).then(function (data) {
      if (turnable(canvas, data)) stage.className = 'on';
      else canvas.remove();
    }).catch(function () { canvas.remove(); });
  }
  if (!('IntersectionObserver' in window)) return bring();
  new IntersectionObserver(function (seen, watcher) {
    if (!seen.some(function (s) { return s.isIntersecting; })) return;
    watcher.disconnect();
    bring();
  }, { threshold: 0.35 }).observe(stage);
})();
