'use strict';
/* The export canvas uses the editor's 16:9 coordinate system. No DOM controls,
   selection outlines, microphone streams or private image URLs enter the pixels. */
window.makeStudioPainter = async function makeStudioPainter({
  scenes, video, getPicture, getStickerCrop, still, isAudio
}) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const picture = getPicture || still;
  const rigs = ['R', 'G', 'V', 'M'].map(id => 'media/' + id + '.webp');
  const frameIds = [3, 1, 4, 0, 2, 6, 5, 7];
  const fxIds = [0, 2, 12, 17, 1];
  const colors = ['#ff4da6', '#ffa500', '#ffd600', '#22c55e', '#00b4e6', '#8b5cf6'];
  const images = new Map(), loading = [], used = new Set();
  function load(src) {
    if (!images.has(src)) {
      const img = new Image();
      images.set(src, img);
      loading.push(new Promise((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('לא הצלחנו לטעון תמונה לקליפ. נסו לבחור תמונה אחרת.'));
        img.src = src;
      }));
    }
    return images.get(src);
  }

  // Decode only the chosen media, once, before the recording clock starts.
  const layers = scenes.map(scene => {
    const id = scene.photo ?? (isAudio ? scene.thumb : null);
    const cutout = scene.bg >= 0 && id === 31;
    const world = scene.bg >= 0 ? load('media/worlds.png') : null;
    const skin = frameIds[scene.frame];
    const border = skin == null ? null : load(skin < 4 ? 'media/frames.png' : 'media/frames2.png');
    const subjects = cutout ? rigs.map(load) : null;
    const photo = !cutout && id != null ? load(picture(id)) : null;
    for (const piece of scene.stickers) used.add(piece.n);
    if (fxIds[scene.fx] != null) used.add(fxIds[scene.fx]);
    return {scene, photo, world, subjects, border, skin, live: !photo && !cutout};
  });
  function sheet(n) {
    return n >= 24 ? rigs[n - 24] : n < 12 ? 'media/fun.png' : 'media/go.png';
  }
  for (const n of used) load(sheet(n));
  await Promise.all(loading);

  function layer(w, h) {
    const surface = document.createElement('canvas');
    surface.width = w;
    surface.height = h;
    const c = surface.getContext('2d');
    if (!c) throw new Error('אין מספיק זיכרון ליצירת הקליפ. סגרו חלונות אחרים ונסו שוב.');
    c.imageSmoothingQuality = 'high';
    return c;
  }
  function contain(c, image, x, y, w, h, alignY = .5) {
    const iw = image.videoWidth || image.naturalWidth || image.width;
    const ih = image.videoHeight || image.naturalHeight || image.height;
    if (!iw || !ih) throw new Error('הסרטון עדיין לא מוכן. נסו שוב בעוד רגע.');
    const scale = Math.min(w / iw, h / ih);
    c.drawImage(image, x + (w - iw * scale) / 2, y + (h - ih * scale) * alignY, iw * scale, ih * scale);
  }

  // Cache each die-cut once. CSS inset() and polygon() are shared with the
  // interactive pieces, including the non-rectangular gaps between adjacent toys.
  const sprites = new Map();
  for (const n of used) {
    const img = images.get(sheet(n));
    if (n >= 24) {
      sprites.set(n, img);
      continue;
    }
    const {x, y, size, clip} = getStickerCrop(n);
    const tile = layer(size, size);
    if (clip) {
      const values = clip.match(/[-+\d.]+/g).map(value => Number(value) * size / 100);
      tile.beginPath();
      if (clip.startsWith('polygon')) {
        for (let j = 0; j < values.length; j += 2) tile.lineTo(values[j], values[j + 1]);
        tile.closePath();
      } else {
        const [top, right = top, bottom = top, left = right] = values;
        tile.rect(left, top, size - left - right, size - top - bottom);
      }
      tile.clip();
    }
    tile.drawImage(img, -x, -y);
    sprites.set(n, tile.canvas);
  }
  images.clear();

  // Same background-size and background-position percentages as .world and .glass.
  function region(c, img, w, h, sx, sy, px, py) {
    const sw = img.naturalWidth / sx, sh = img.naturalHeight / sy;
    c.drawImage(img, (img.naturalWidth - sw) * px, (img.naturalHeight - sh) * py, sw, sh, 0, 0, w, h);
  }
  function rounded(c, x, y, w, h, r) {
    c.beginPath();
    if (c.roundRect) c.roundRect(x, y, w, h, r);
    else {
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.closePath();
    }
  }
  function shadow(c, dy, blur, color) {
    c.shadowColor = color;
    c.shadowOffsetY = dy;
    c.shadowBlur = blur;
  }
  function backdrop(c, l, w, h) {
    const bg = l.scene.bg;
    c.fillStyle = '#100d2d';
    c.fillRect(0, 0, w, h);
    if (l.world) {
      region(c, l.world, w, h, 2.0065, 2.009, bg % 2 ? .999 : .001, bg > 1 ? .999 : .001);
    }
    if (l.subjects) {
      // The dinosaur in glass1 occupies the lower right of the stage.
      const left = w * (l.skin === 1 ? .10 : .04);
      const space = w * (l.skin === 1 ? .69 : .92);
      const item = space * .235, gap = (space - 4 * item) / 5;
      const base = h - w * .06, height = base * .83;
      c.save();
      shadow(c, w * .009, w * .007, '#08103242');
      l.subjects.forEach((img, i) => contain(c, img, left + gap + i * (item + gap), base - height, item, height, 1));
      c.restore();
    } else if (l.world) {
      // .inset scales the picture and its white keyline together to 75%.
      c.save();
      const line = .0045 * w;
      rounded(c, .125 * w - line, .125 * h - line, .75 * w + 2 * line, .75 * h + 2 * line, .018 * w + line);
      c.fillStyle = 'white';
      shadow(c, w * .0075, w * .0225, '#120d3866');
      c.fill();
      c.restore();
    }
  }
  function subject(c, image, inset, w, h) {
    if (!inset) return contain(c, image, 0, 0, w, h);
    c.save();
    rounded(c, w * .125, h * .125, w * .75, h * .75, w * .018);
    c.clip();
    c.fillStyle = '#100d2d';
    c.fillRect(0, 0, w, h);
    contain(c, image, w * .125, h * .125, w * .75, h * .75);
    c.restore();
  }
  function frame(c, l, w, h) {
    if (!l.border) return;
    const k = l.skin % 4, second = l.skin > 3;
    const horizontal = [.019, .987, .0145, .985][k];
    const vertical = k < 2 ? (second ? .028 : .031) : (second ? .97 : .962);
    c.save();
    rounded(c, 0, 0, w, h, w * .02);
    c.clip();
    shadow(c, w * .0045, w * .004, '#140d4238');
    region(c, l.border, w, h, second ? 2.055 : 2.06, second ? 2.11 : 2.13, horizontal, vertical);
    c.restore();
  }
  function decorations(c, scene, w, h) {
    c.save();
    shadow(c, w * .0055, w * .005, '#120c3755');
    for (const {n, x, y, s} of scene.stickers) {
      const d = s * w / 100;
      contain(c, sprites.get(n), x * w / 100 - d / 2, y * h / 100 - d / 2, d, d);
    }
    c.restore();
  }

  // Invert the time coordinate of the CSS timing functions. Use media time,
  // rather than wall-clock time, so seeking and dropped frames stay in sync.
  function ease(t, x1 = .42, x2 = .58) {
    let low = 0, high = 1;
    for (let i = 0; i < 12; i++) {
      const m = (low + high) / 2, n = 1 - m;
      if (m * (3 * n * (x1 * n + x2 * m) + m * m) < t) low = m;
      else high = m;
    }
    const m = (low + high) / 2;
    return m * m * (3 - 2 * m);
  }
  function effects(c, fx, seconds, w, h) {
    const count = [7, 6, 1, 1, 5, 24][fx];
    for (let i = 0; i < count; i++) {
      let x = (4 + i * 17.7 % 91) * w / 100, y = (5 + i * 13 % 75) * h / 100;
      const d = w * (reduced ? (fx === 5 ? .013 : .06) : [.065, .065, .14, .13, .065, .0115][fx]);
      const height = fx === 5 ? d / 1.9 : d;
      let scale = 1, angle = 0, opacity = 1;
      if (fx === 2) x = 0;
      if (fx === 3) x = .11 * w;
      if (!reduced) {
        const period = fx === 2 ? 4.3 : fx === 3 ? 2.1 : 2.65 + i % 5 * .54;
        const t = ((seconds + .57 * (i + 1)) / period) % 1;
        if (fx === 0) {
          opacity = ease(1 - Math.abs(2 * t - 1));
          scale = .2 + .9 * opacity;
          angle = -50 + 64 * opacity;
        } else if (fx === 1 || fx === 4) {
          const p = ease(t, .42, 1);
          x -= d * .5 * p;
          y = h - d * 10.1 * p;
          angle = -14 + 54 * p;
        } else if (fx === 2) {
          const p = Math.min(1, t / .75);
          x = d * (-1.1 + 8.7 * p);
          y = h * .72 + d * (1.1 - 5.7 * p);
        } else if (fx === 3) {
          const p = ease(1 - Math.abs(2 * t - 1));
          y = h * .72 - d * 2.68 * p;
          angle = 90 * p;
        } else {
          y = -h * .05 + height * 105 * t;
          angle = 800 * t;
        }
      }
      if (y > h || y + height < 0 || x > w || x + d < 0 || opacity < .002) continue;
      c.save();
      c.translate(x + d / 2, y + height / 2);
      c.rotate(angle * Math.PI / 180);
      c.scale(scale, scale);
      c.globalAlpha = opacity;
      if (fx === 5) {
        c.fillStyle = colors[i % colors.length];
        c.fillRect(-d / 2, -height / 2, d, height);
      } else {
        shadow(c, .0035 * w, .005 * w, '#160f3a44');
        c.drawImage(sprites.get(fxIds[fx]), -d / 2, -d / 2, d, d);
      }
      c.restore();
    }
  }

  // Reuse at most three full-size layers, independent of clip duration.
  let previous = -1, base, rim, top;
  return function draw(ctx, sceneIndex, secondsInScene = 0) {
    const {width: w, height: h} = ctx.canvas;
    const l = layers[sceneIndex];
    if (!base || base.canvas.width !== w || base.canvas.height !== h) {
      base = layer(w, h);
      rim = top = null;
      previous = -1;
    }
    if (previous !== sceneIndex) {
      backdrop(base, l, w, h);
      if (l.photo) subject(base, l.photo, !!l.world, w, h);
      if (!l.live) frame(base, l, w, h);
      else if (l.border) {
        rim = rim || layer(w, h);
        rim.clearRect(0, 0, w, h);
        frame(rim, l, w, h);
      }
      if (l.scene.stickers.length) {
        top = top || layer(w, h);
        top.clearRect(0, 0, w, h);
        decorations(top, l.scene, w, h);
      }
      previous = sceneIndex;
    }
    ctx.drawImage(base.canvas, 0, 0);
    if (l.live) {
      subject(ctx, video, !!l.world, w, h);
      if (l.border) ctx.drawImage(rim.canvas, 0, 0);
    }
    if (l.scene.fx >= 0) effects(ctx, l.scene.fx, secondsInScene, w, h);
    if (l.scene.stickers.length) ctx.drawImage(top.canvas, 0, 0);
  };
};
