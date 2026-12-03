/* js/sprites.js —— 全部元素的动画精灵：怪物、首领、主角、引路人、楼梯、灯芯、界面物品与符文。
 * 全部用 Canvas 矢量现场绘制，不依赖图片。
 * 每个精灵都画在 100×100 的本地坐标里（地面线约 y=88），统一：深色描边、体积渐变、高光、接地阴影。
 * 怪物绘制函数签名：fn(g, t, ph, col, o)
 *   g 画布上下文（已变换到本地坐标），t 秒，ph 相位（同种怪不同步），col 名录颜色，
 *   o = { look: {x, y} 看向主角的单位向量 } */
(function () {
  'use strict';

  var TAU = Math.PI * 2;
  var OUT = '#140d09';     /* 描边色 */
  var OW = 3.2;            /* 描边宽（本地坐标） */

  /* ---------- 颜色 ---------- */

  function rgb(c) {
    if (c.charAt(0) === '#') {
      c = c.slice(1);
      return [parseInt(c.substr(0, 2), 16), parseInt(c.substr(2, 2), 16), parseInt(c.substr(4, 2), 16)];
    }
    var m = c.match(/[\d.]+/g);
    return [+m[0], +m[1], +m[2]];
  }
  function hex(v) {
    return '#' + v.map(function (n) {
      n = Math.max(0, Math.min(255, Math.round(n)));
      return (n < 16 ? '0' : '') + n.toString(16);
    }).join('');
  }
  /* k > 0 变亮，k < 0 变暗 */
  function shade(c, k) {
    return hex(rgb(c).map(function (n) { return k < 0 ? n * (1 + k) : n + (255 - n) * k; }));
  }
  function mix(a, b, k) {
    var x = rgb(a), y = rgb(b);
    return hex([0, 1, 2].map(function (i) { return x[i] + (y[i] - x[i]) * k; }));
  }
  function rgba(c, a) { var v = rgb(c); return 'rgba(' + v[0] + ',' + v[1] + ',' + v[2] + ',' + a + ')'; }

  /* ---------- 路径与填充 ---------- */

  function ink(g, w, col) { g.lineWidth = w || OW; g.strokeStyle = col || OUT; g.stroke(); }
  function paint(g, fill, w) { g.fillStyle = fill; g.fill(); if (w !== 0) ink(g, w); }
  function circ(g, x, y, r) { g.beginPath(); g.arc(x, y, Math.max(0.01, r), 0, TAU); }
  function oval(g, x, y, rx, ry, rot) { g.beginPath(); g.ellipse(x, y, Math.max(0.01, Math.abs(rx)), Math.max(0.01, Math.abs(ry)), rot || 0, 0, TAU); }
  function poly(g, p) {
    g.beginPath(); g.moveTo(p[0], p[1]);
    for (var i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.closePath();
  }
  function rrect(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  function seg(g, x1, y1, x2, y2, w, col) {
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2);
    g.lineWidth = w; g.strokeStyle = col; g.stroke();
  }
  /* 带描边的粗线（腿、杆、手臂） */
  function limb(g, pts, w, col) {
    g.beginPath(); g.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.lineWidth = w + OW * 1.6; g.strokeStyle = OUT; g.stroke();
    g.lineWidth = w; g.strokeStyle = col; g.stroke();
  }

  /* ---------- 渐变与光 ---------- */

  /* 球体光照：左上亮、右下暗 */
  function sph(g, cx, cy, r, col) {
    var gr = g.createRadialGradient(cx - r * 0.35, cy - r * 0.45, r * 0.05, cx, cy, r * 1.15);
    gr.addColorStop(0, shade(col, 0.5));
    gr.addColorStop(0.45, col);
    gr.addColorStop(1, shade(col, -0.5));
    return gr;
  }
  function vg(g, y1, y2, c1, c2, c3) {
    var gr = g.createLinearGradient(0, y1, 0, y2);
    gr.addColorStop(0, c1);
    if (c3) { gr.addColorStop(0.5, c2); gr.addColorStop(1, c3); } else gr.addColorStop(1, c2);
    return gr;
  }
  function hg(g, x1, x2, c1, c2, c3) {
    var gr = g.createLinearGradient(x1, 0, x2, 0);
    gr.addColorStop(0, c1);
    if (c3) { gr.addColorStop(0.5, c2); gr.addColorStop(1, c3); } else gr.addColorStop(1, c2);
    return gr;
  }
  /* 金属：竖向条纹高光 */
  function metal(g, x1, x2, col) {
    var gr = g.createLinearGradient(x1, 0, x2, 0);
    gr.addColorStop(0, shade(col, -0.45));
    gr.addColorStop(0.3, shade(col, 0.45));
    gr.addColorStop(0.42, shade(col, 0.75));
    gr.addColorStop(0.6, col);
    gr.addColorStop(1, shade(col, -0.55));
    return gr;
  }
  function hl(g, x, y, rx, ry, rot, a) { oval(g, x, y, rx, ry, rot); g.fillStyle = 'rgba(255,255,255,' + (a || 0.55) + ')'; g.fill(); }
  function glow(g, x, y, r, col, a) {
    var gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rgba(col, a));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  function shadow(g, cx, y, rx, a) { oval(g, cx, y, rx, rx * 0.28); g.fillStyle = 'rgba(0,0,0,' + (a || 0.4) + ')'; g.fill(); }
  function spark(g, x, y, r, col, a) {
    g.save(); g.globalAlpha *= a;
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r, y); g.quadraticCurveTo(x, y, x, y + r);
    g.quadraticCurveTo(x, y, x - r, y); g.quadraticCurveTo(x, y, x, y - r);
    g.fill(); g.restore();
  }
  function wave(t, f, ph) { return Math.sin((t + (ph || 0)) * f); }

  /* ---------- 眼睛 ---------- */

  function looking(o) { return (o && o.look) || { x: 0, y: 0.3 }; }
  function blinking(t, ph) { return ((t + ph * 1.73) % 4.1) < 0.12; }

  /* 卡通眼：白眼球 + 跟随主角的瞳孔 + 高光；brow = -1 / 1 画左 / 右怒眉 */
  function eye(g, x, y, r, t, ph, o, iris, brow) {
    var lk = looking(o);
    if (blinking(t, ph)) {
      g.beginPath(); g.moveTo(x - r, y); g.quadraticCurveTo(x, y + r * 0.55, x + r, y);
      ink(g, Math.max(2, r * 0.38));
    } else {
      circ(g, x, y, r); paint(g, '#fffaf0', OW * 0.75);
      var px = x + lk.x * r * 0.38, py = y + lk.y * r * 0.38;
      circ(g, px, py, r * 0.6); g.fillStyle = iris || '#2a1a10'; g.fill();
      if (iris) { circ(g, px, py, r * 0.3); g.fillStyle = '#0a0604'; g.fill(); }
      circ(g, px - r * 0.22, py - r * 0.24, r * 0.2); g.fillStyle = '#fff'; g.fill();
    }
    if (brow) {
      g.beginPath();
      g.moveTo(x + brow * r * 1.2, y - r * 1.35);
      g.lineTo(x - brow * r * 1.0, y - r * 0.8);
      ink(g, Math.max(2.4, r * 0.42));
    }
  }
  /* 发光眼：光晕 + 亮核，略微跟随主角 */
  function glowEye(g, x, y, r, col, t, ph, o) {
    var lk = looking(o);
    x += lk.x * r * 0.5; y += lk.y * r * 0.4;
    var a = 0.6 + 0.4 * Math.sin((t + ph) * 4);
    glow(g, x, y, r * 3.6, col, 0.6 * a);
    circ(g, x, y, r); g.fillStyle = col; g.fill();
    circ(g, x - r * 0.15, y - r * 0.15, r * 0.5); g.fillStyle = '#fffbe8'; g.fill();
  }

  /* ---------- 怪物：塔基 ---------- */

  /* 史莱姆：苔团（苔藓 + 小蘑菇）、泥浆怪（滴落 + 泥洼） */
  function slime(g, t, ph, col, o, kind) {
    var k = wave(t, 3.4, ph);
    var w = 35 * (1 + 0.07 * k), h = 52 * (1 - 0.08 * k);
    var top = 88 - h;
    if (kind === 'mud') { oval(g, 50, 88, w * 1.25, 7); g.fillStyle = rgba(shade(col, -0.35), 0.75); g.fill(); }
    shadow(g, 50, 89, w * 1.05);
    var body = function () {
      g.beginPath();
      g.moveTo(50 - w, 88);
      g.bezierCurveTo(50 - w * 1.1, 88 - h * 0.55, 50 - w * 0.62, top, 50, top);
      g.bezierCurveTo(50 + w * 0.62, top, 50 + w * 1.1, 88 - h * 0.55, 50 + w, 88);
      g.quadraticCurveTo(50, 93, 50 - w, 88);
      g.closePath();
    };
    body(); g.fillStyle = sph(g, 50, 88 - h * 0.55, w * 1.1, col); g.fill();
    g.save(); body(); g.clip();
    oval(g, 50, 86, w * 0.85, h * 0.25); g.fillStyle = rgba(shade(col, -0.5), 0.35); g.fill();
    for (var i = 0; i < 4; i++) {
      var q = ((t + ph) * 0.35 + i * 0.27) % 1;
      circ(g, 50 + Math.sin(i * 2.1 + t * 0.7) * w * 0.55, 86 - q * h * 0.85, 2.2 + (i % 2) * 1.4);
      g.fillStyle = 'rgba(255,255,255,' + (0.4 * (1 - q)) + ')'; g.fill();
    }
    g.restore();
    body(); ink(g);
    hl(g, 50 - w * 0.46, top + h * 0.26, w * 0.17, h * 0.11, -0.7, 0.75);
    hl(g, 50 - w * 0.2, top + h * 0.12, 2.4, 2.4, 0, 0.7);
    if (kind === 'moss') {
      var sw = wave(t, 2.2, ph) * 0.15;
      [[-14, -0.7], [-4, -0.15], [8, 0.4], [17, 0.9]].forEach(function (l, j) {
        g.save(); g.translate(50 + l[0] * w / 35, top + 3 + Math.abs(l[0]) * 0.12); g.rotate(l[1] + sw);
        oval(g, 0, -5, 4, 7.5); paint(g, j % 2 ? '#4f8f3c' : '#3c7530', 2);
        g.restore();
      });
      g.save(); g.translate(50 + w * 0.42, top + h * 0.2); g.rotate(0.25 + sw);
      rrect(g, -2.5, -9, 5, 10, 2); paint(g, '#f2e8d4', 2);
      g.beginPath(); g.arc(0, -9, 8, Math.PI, 0); g.closePath(); paint(g, '#d64a3a', 2.2);
      circ(g, -3, -12, 1.5); g.fillStyle = '#fff'; g.fill();
      circ(g, 3, -11, 1.2); g.fill();
      g.restore();
    }
    if (kind === 'mud') {
      for (var d = 0; d < 3; d++) {
        var dp = ((t + ph + d * 0.63) % 1.9) / 1.9;
        var dx = 50 + (d - 1) * w * 0.62;
        var dy = 88 - h * 0.35 + dp * 14;
        oval(g, dx, dy, 3.2 * (1 - dp * 0.4), 4.6 * (1 - dp * 0.3));
        g.fillStyle = rgba(shade(col, -0.2), 1 - dp); g.fill();
      }
      oval(g, 50 + w * 0.3, top + 9, 5, 3); g.fillStyle = rgba(shade(col, -0.3), 0.6); g.fill();
    }
    eye(g, 50 - w * 0.34, 88 - h * 0.5, 7.5, t, ph, o);
    eye(g, 50 + w * 0.34, 88 - h * 0.5, 7.5, t, ph, o);
    g.beginPath();
    g.moveTo(50 - 7, 88 - h * 0.24);
    g.quadraticCurveTo(50, 88 - h * 0.24 + 6 + 2 * k, 50 + 7, 88 - h * 0.24);
    ink(g, 2.8);
    oval(g, 50 - w * 0.6, 88 - h * 0.32, 4, 2.4); g.fillStyle = 'rgba(255,120,120,0.35)'; g.fill();
    oval(g, 50 + w * 0.6, 88 - h * 0.32, 4, 2.4); g.fill();
  }

  /* 蝙蝠：灰蝠 */
  function bat(g, t, ph, col, o) {
    var hov = wave(t, 3, ph) * 5;
    var cy = 44 + hov;
    var flap = wave(t, 11, ph);
    shadow(g, 50, 90, 16 - hov * 0.6, 0.3);
    var wing = function (dir) {
      g.save();
      g.translate(50 + dir * 9, cy - 2);
      g.scale(dir, 1);
      g.rotate(-0.15 + flap * 0.55);
      g.beginPath();
      g.moveTo(0, -2);
      g.quadraticCurveTo(14, -24, 42, -16);
      g.lineTo(38, -6);
      g.quadraticCurveTo(31, -3, 33, 8);
      g.quadraticCurveTo(24, 2, 21, 13);
      g.quadraticCurveTo(11, 4, 0, 11);
      g.closePath();
      g.fillStyle = hg(g, 0, 42, shade(col, -0.45), shade(col, -0.15));
      g.fill();
      seg(g, 0, 0, 42, -16, 1.8, shade(col, -0.65));
      seg(g, 2, 1, 33, 8, 1.4, shade(col, -0.65));
      seg(g, 2, 2, 21, 13, 1.4, shade(col, -0.65));
      g.beginPath();
      g.moveTo(0, -2); g.quadraticCurveTo(14, -24, 42, -16); g.lineTo(38, -6);
      g.quadraticCurveTo(31, -3, 33, 8); g.quadraticCurveTo(24, 2, 21, 13); g.quadraticCurveTo(11, 4, 0, 11);
      ink(g, 2.6);
      g.restore();
    };
    wing(1); wing(-1);
    [-1, 1].forEach(function (d) {
      poly(g, [50 + d * 5, cy - 14, 50 + d * 13, cy - 32, 50 + d * 15, cy - 10]); paint(g, col, 2.6);
      poly(g, [50 + d * 8, cy - 14, 50 + d * 12.5, cy - 26, 50 + d * 13, cy - 13]); g.fillStyle = '#c98a8a'; g.fill();
    });
    oval(g, 50, cy, 16, 17); paint(g, sph(g, 50, cy, 17, col));
    oval(g, 50, cy + 7, 9, 7); g.fillStyle = rgba(shade(col, 0.35), 0.8); g.fill();
    seg(g, 45, cy + 16, 44, cy + 21, 2.4, OUT);
    seg(g, 55, cy + 16, 56, cy + 21, 2.4, OUT);
    glowEye(g, 44, cy - 3, 3.6, '#ff4a36', t, ph, o);
    glowEye(g, 56, cy - 3, 3.6, '#ff4a36', t, ph, o);
    g.beginPath(); g.moveTo(44, cy + 5); g.quadraticCurveTo(50, cy + 9, 56, cy + 5); ink(g, 2.2);
    poly(g, [45.5, cy + 5.6, 47, cy + 10, 48.5, cy + 6.4]); paint(g, '#fff', 1.2);
    poly(g, [51.5, cy + 6.4, 53, cy + 10, 54.5, cy + 5.6]); paint(g, '#fff', 1.2);
  }

  /* 甲虫：石甲虫 */
  function beetle(g, t, ph, col, o) {
    var br = wave(t, 2.4, ph) * 1.5;
    shadow(g, 50, 89, 32);
    for (var i = 0; i < 3; i++) {
      var ly = 48 + i * 12;
      var gait = wave(t, 9, ph + i * 0.35 + (i % 2) * 1.7) * 3;
      limb(g, [36, ly, 22, ly - 2 + gait, 14, ly + 10 + gait], 3.4, shade(col, -0.55));
      limb(g, [64, ly, 78, ly - 2 - gait, 86, ly + 10 - gait], 3.4, shade(col, -0.55));
    }
    var ant = wave(t, 4, ph) * 3;
    g.beginPath(); g.moveTo(45, 24); g.quadraticCurveTo(38, 10, 28, 8 + ant); ink(g, 2.4);
    g.beginPath(); g.moveTo(55, 24); g.quadraticCurveTo(62, 10, 72, 8 - ant); ink(g, 2.4);
    var m = 0.25 + 0.25 * Math.max(0, wave(t, 6, ph));
    [-1, 1].forEach(function (d) {
      g.save(); g.translate(50 + d * 6, 22); g.scale(d, 1); g.rotate(-m);
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(10, -4, 6, -13); g.quadraticCurveTo(4, -6, -2, -4); g.closePath();
      paint(g, shade(col, -0.35), 2.2);
      g.restore();
    });
    oval(g, 50, 27, 13, 10); paint(g, sph(g, 50, 27, 13, shade(col, -0.35)));
    eye(g, 44, 26, 3.6, t, ph, o, '#e0a030');
    eye(g, 56, 26, 3.6, t, ph, o, '#e0a030');
    var open = 1 + br * 0.4;
    [-1, 1].forEach(function (d) {
      g.beginPath();
      g.moveTo(50 + d * open, 33);
      g.bezierCurveTo(50 + d * 26, 32, 50 + d * 32, 58, 50 + d * 22, 76);
      g.quadraticCurveTo(50 + d * 12, 86, 50 + d * open, 86);
      g.closePath();
      g.fillStyle = sph(g, 50 + d * 14, 52, 30, col);
      g.fill();
      ink(g);
    });
    [[40, 52], [58, 62], [44, 72], [60, 46]].forEach(function (p) {
      oval(g, p[0], p[1], 3.2, 2.4); g.fillStyle = rgba(shade(col, -0.5), 0.55); g.fill();
    });
    hl(g, 38, 46, 4, 10, 0.35, 0.45);
    hl(g, 61, 44, 2.6, 6, -0.3, 0.3);
  }

  /* 石像：裂石像（熔岩裂纹）、苔石人（苔藓藤蔓）、钟摆石像（胸口钟面） */
  function golem(g, t, ph, col, o, kind) {
    var br = wave(t, 2, ph) * 1.6;
    var sway = wave(t, 2, ph + 0.5) * 2.2;
    var stone = function (c) { return vg(g, 10, 90, shade(c, 0.25), shade(c, -0.35)); };
    shadow(g, 50, 90, 36);
    rrect(g, 32, 72, 14, 17, 4); paint(g, stone(shade(col, -0.15)));
    rrect(g, 54, 72, 14, 17, 4); paint(g, stone(shade(col, -0.15)));
    limb(g, [28, 42 - br, 21, 58 + sway], 9, shade(col, -0.1));
    limb(g, [72, 42 - br, 79, 58 - sway], 9, shade(col, -0.1));
    poly(g, [29, 38 - br, 71, 36 - br, 76, 58, 67, 79, 33, 79, 24, 59]); paint(g, stone(col));
    oval(g, 26, 38 - br, 10, 8); paint(g, sph(g, 26, 38 - br, 10, col));
    oval(g, 74, 38 - br, 10, 8); paint(g, sph(g, 74, 38 - br, 10, col));
    circ(g, 19, 64 + sway, 11); paint(g, sph(g, 19, 64 + sway, 11, col));
    circ(g, 81, 64 - sway, 11); paint(g, sph(g, 81, 64 - sway, 11, col));
    seg(g, 14, 62 + sway, 22, 61 + sway, 1.8, rgba(OUT, 0.6));
    seg(g, 78, 61 - sway, 86, 62 - sway, 1.8, rgba(OUT, 0.6));
    poly(g, [37, 14 - br, 63, 13 - br, 66, 33 - br, 34, 34 - br]); paint(g, stone(shade(col, 0.1)));
    rrect(g, 38, 21 - br, 24, 7, 2); g.fillStyle = '#120c0a'; g.fill();
    seg(g, 36, 48, 44, 46, 1.8, rgba(OUT, 0.55));
    seg(g, 58, 64, 66, 66, 1.8, rgba(OUT, 0.55));
    hl(g, 34, 45, 3, 7, 0.3, 0.25);
    hl(g, 41, 17 - br, 4, 1.6, 0, 0.35);
    if (kind === 'crack') {
      var a = 0.55 + 0.45 * wave(t, 3, ph);
      g.save();
      g.shadowColor = '#ff7a20'; g.shadowBlur = 6;
      g.lineJoin = 'miter';
      [[[48, 38], [54, 50], [46, 58], [55, 72]], [[61, 42], [66, 52]], [[42, 15], [46, 21]], [[30, 50], [37, 60], [34, 70]]].forEach(function (c) {
        g.beginPath(); g.moveTo(c[0][0], c[0][1] - (c[0][1] < 30 ? br : 0));
        for (var i = 1; i < c.length; i++) g.lineTo(c[i][0], c[i][1] - (c[i][1] < 30 ? br : 0));
        g.lineWidth = 3.6; g.strokeStyle = 'rgba(255,120,30,' + a + ')'; g.stroke();
        g.lineWidth = 1.4; g.strokeStyle = 'rgba(255,230,150,' + a + ')'; g.stroke();
      });
      g.restore();
      for (var e = 0; e < 3; e++) {
        var q = ((t + ph) * 0.6 + e / 3) % 1;
        circ(g, 44 + e * 7 + Math.sin(q * 6 + e) * 3, 60 - q * 50, 1.4);
        g.fillStyle = 'rgba(255,170,60,' + (1 - q) + ')'; g.fill();
      }
      glowEye(g, 44, 24.5 - br, 2.8, '#ff9a3c', t, ph, o);
      glowEye(g, 56, 24.5 - br, 2.8, '#ff9a3c', t, ph, o);
      return;
    }
    if (kind === 'moss') {
      var mossC = function (x, y, rx, ry) { oval(g, x, y, rx, ry); paint(g, sph(g, x, y, rx, '#5c9a45'), 2.2); };
      mossC(44, 15 - br, 11, 4.5);
      mossC(57, 14 - br, 8, 4);
      mossC(25, 32 - br, 9, 4);
      mossC(73, 31 - br, 7, 3.5);
      mossC(62, 75, 7, 3);
      var vsw = wave(t, 1.8, ph) * 2;
      [[30, 40, 18], [68, 40, 22], [52, 16, 12]].forEach(function (v) {
        g.beginPath(); g.moveTo(v[0], v[1] - br);
        g.quadraticCurveTo(v[0] + vsw, v[1] + v[2] * 0.5, v[0] + vsw * 1.5, v[1] + v[2]);
        ink(g, 2.4, '#3c6a2c');
        oval(g, v[0] + vsw * 1.5 + 2, v[1] + v[2], 2.6, 1.6, 0.6); g.fillStyle = '#7ac25a'; g.fill();
      });
      g.save(); g.translate(48, 11 - br); g.rotate(wave(t, 2.5, ph) * 0.2);
      seg(g, 0, 0, 0, -8, 1.6, '#3c6a2c');
      oval(g, -3, -8, 3.2, 1.8, -0.5); paint(g, '#8ad06a', 1.4);
      oval(g, 3, -9, 3.2, 1.8, 0.5); paint(g, '#8ad06a', 1.4);
      g.restore();
      glowEye(g, 44, 24.5 - br, 2.8, '#a8ff7a', t, ph, o);
      glowEye(g, 56, 24.5 - br, 2.8, '#a8ff7a', t, ph, o);
      return;
    }
    if (kind === 'clock') {
      var fx = 50, fy = 55;
      circ(g, fx, fy, 14); paint(g, metal(g, fx - 14, fx + 14, '#c8a050'));
      circ(g, fx, fy, 11); paint(g, '#efe4c8', 1.6);
      for (var i2 = 0; i2 < 12; i2++) {
        var aa = i2 * TAU / 12;
        seg(g, fx + Math.cos(aa) * 8.5, fy + Math.sin(aa) * 8.5, fx + Math.cos(aa) * 10.4, fy + Math.sin(aa) * 10.4, i2 % 3 ? 1 : 2, '#3a2a18');
      }
      var mh = (t + ph) * 1.5, hh = (t + ph) * 0.13;
      seg(g, fx, fy, fx + Math.sin(mh) * 8.5, fy - Math.cos(mh) * 8.5, 1.4, '#2a1a10');
      seg(g, fx, fy, fx + Math.sin(hh) * 5.5, fy - Math.cos(hh) * 5.5, 2.4, '#2a1a10');
      circ(g, fx, fy, 1.8); g.fillStyle = '#c8a050'; g.fill();
      var pa = wave(t, 3, ph) * 0.5;
      rrect(g, 42, 69, 16, 9, 2); paint(g, '#1a120c', 2);
      g.save(); g.beginPath(); g.rect(42, 69, 16, 9); g.clip();
      seg(g, 50, 69, 50 + Math.sin(pa) * 6, 75, 1.2, '#c8a050');
      circ(g, 50 + Math.sin(pa) * 6.5, 75.5, 2.2); g.fillStyle = '#f0c860'; g.fill();
      g.restore();
      glowEye(g, 44, 24.5 - br, 2.8, '#7ad0ff', t, ph, o);
      glowEye(g, 56, 24.5 - br, 2.8, '#7ad0ff', t, ph, o);
      return;
    }
    glowEye(g, 44, 24.5 - br, 2.8, '#ffd060', t, ph, o);
    glowEye(g, 56, 24.5 - br, 2.8, '#ffd060', t, ph, o);
  }

  /* 蜘蛛：巨蛛 */
  function spider(g, t, ph, col, o) {
    var bob = wave(t, 2.6, ph) * 1.6;
    var cy = 50 + bob;
    shadow(g, 50, 90, 36);
    var legC = shade(col, -0.45);
    for (var i = 0; i < 4; i++) {
      var lift = Math.max(0, wave(t, 8, ph + i * 0.4 + (i % 2) * 1.6)) * 5;
      [-1, 1].forEach(function (d) {
        var kx = 50 + d * (26 + i * 2), ky = cy - 18 + i * 8 - lift;
        var fx = 50 + d * (38 + i * 2.5), fy = 74 + i * 4.5 - lift * 0.5;
        if (i === 0) { fy = cy + 8; fx = 50 + d * 40; }
        limb(g, [50 + d * 8, cy + i * 3 - 4, kx, ky, fx, fy], 3.6, legC);
      });
    }
    oval(g, 50, cy + 15, 23, 20); paint(g, sph(g, 50, cy + 15, 23, shade(col, -0.2)));
    poly(g, [44, cy + 7, 56, cy + 7, 51, cy + 15, 56, cy + 24, 44, cy + 24, 49, cy + 15]);
    paint(g, '#c8382a', 1.8);
    [[30, cy + 8], [70, cy + 10], [34, cy + 26], [66, cy + 27]].forEach(function (p) {
      seg(g, p[0], p[1], p[0] + (p[0] < 50 ? -3 : 3), p[1] - 3, 1.4, OUT);
    });
    hl(g, 41, cy + 6, 5, 3, -0.4, 0.3);
    oval(g, 50, cy - 7, 15, 12); paint(g, sph(g, 50, cy - 7, 15, col));
    var tw = Math.max(0, wave(t, 5, ph)) * 0.35;
    [-1, 1].forEach(function (d) {
      g.save(); g.translate(50 + d * 4, cy + 3); g.scale(d, 1); g.rotate(tw);
      g.beginPath(); g.moveTo(-2, 0); g.quadraticCurveTo(4, 2, 2, 9); g.quadraticCurveTo(0, 4, -3, 3); g.closePath();
      paint(g, '#e8dcc8', 1.6);
      g.restore();
    });
    glowEye(g, 45, cy - 9, 3.2, '#ff3020', t, ph, o);
    glowEye(g, 55, cy - 9, 3.2, '#ff3020', t, ph + 0.3, o);
    glowEye(g, 40, cy - 13, 1.8, '#ff3020', t, ph + 0.6, o);
    glowEye(g, 60, cy - 13, 1.8, '#ff3020', t, ph + 0.9, o);
    glowEye(g, 46, cy - 15, 1.6, '#ff3020', t, ph + 1.2, o);
    glowEye(g, 54, cy - 15, 1.6, '#ff3020', t, ph + 1.5, o);
  }

  /* ---------- 怪物：禁书库 ---------- */

  /* 幽灵：墨灵（墨滴）、尘仆（小扫帚）、钟鸣魅影（声波 + 小铃） */
  function ghost(g, t, ph, col, o, kind) {
    var cy = 40 + wave(t, 2.2, ph) * 5;
    var alpha = kind === 'phantom' ? 0.78 + 0.18 * wave(t, 3, ph) : 1;
    shadow(g, 50, 90, 20, 0.3);
    if (kind === 'phantom') {
      for (var w = 0; w < 3; w++) {
        var p = ((t + ph) * 0.7 + w / 3) % 1;
        circ(g, 50, cy + 8, 22 + p * 26);
        ink(g, 2.4 * (1 - p), 'rgba(255,220,120,' + (0.7 * (1 - p)) + ')');
      }
    }
    var bottom = cy + 34;
    var body = function () {
      g.beginPath();
      g.arc(50, cy, 26, Math.PI, 0);
      g.bezierCurveTo(76, cy + 12, 78, cy + 24, 77, bottom);
      for (var i = 0; i <= 6; i++) {
        var xx = 77 - i * 9;
        var yy = bottom + wave(t, 6, ph + i * 0.4) * 3 + (i % 2 ? -6 : 0);
        g.quadraticCurveTo(xx + 4.5, yy + (i % 2 ? 0 : 5), xx, yy);
      }
      g.bezierCurveTo(22, cy + 24, 24, cy + 12, 24, cy);
      g.closePath();
    };
    var armSw = wave(t, 3, ph) * 0.4;
    [-1, 1].forEach(function (d) {
      g.save(); g.translate(50 + d * 24, cy + 14); g.rotate(d * (0.6 + armSw * d));
      oval(g, d * 6, 0, 8, 5);
      g.globalAlpha = alpha; paint(g, shade(col, 0.1)); g.globalAlpha = 1;
      g.restore();
    });
    g.globalAlpha = alpha;
    body();
    g.fillStyle = vg(g, cy - 26, bottom + 4, shade(col, 0.45), col, shade(col, -0.35));
    g.fill();
    ink(g, OW, kind === 'phantom' ? '#5a3a10' : OUT);
    g.globalAlpha = 1;
    hl(g, 38, cy - 14, 6, 9, -0.5, 0.35);
    if (kind === 'ink') {
      g.save(); body(); g.clip();
      for (var s = 0; s < 3; s++) {
        var a = (t + ph) * 1.2 + s * 2.1;
        g.beginPath(); g.arc(50 + Math.cos(a) * 12, cy + 14 + Math.sin(a) * 6, 6 + s * 2, a, a + 2.2);
        ink(g, 2.2, 'rgba(10,12,40,0.55)');
      }
      g.restore();
      for (var d2 = 0; d2 < 3; d2++) {
        var dp = ((t + ph + d2 * 0.62) % 1.9) / 1.9;
        oval(g, 32 + d2 * 18, bottom + 2 + dp * 14, 2.8 * (1 - dp * 0.3), 4 * (1 - dp * 0.2));
        g.fillStyle = 'rgba(20,22,58,' + (1 - dp) + ')'; g.fill();
      }
      oval(g, 50, 88, 18, 4); g.fillStyle = 'rgba(20,22,58,0.55)'; g.fill();
    }
    if (kind === 'dust') {
      rrect(g, 58, cy + 2, 9, 8, 1.5); paint(g, shade(col, -0.2), 1.6);
      seg(g, 60, cy + 4, 65, cy + 8, 1, OUT); seg(g, 65, cy + 4, 60, cy + 8, 1, OUT);
      var bs = wave(t, 4, ph) * 0.35;
      g.save(); g.translate(30, cy + 18); g.rotate(-0.5 + bs);
      limb(g, [0, -12, 0, 22], 2.6, '#8a6038');
      g.beginPath(); g.moveTo(-4, 20); g.lineTo(4, 20); g.lineTo(8, 34); g.lineTo(-8, 34); g.closePath();
      paint(g, '#d8b860', 2.2);
      seg(g, -3, 24, -5, 33, 1, '#a08030'); seg(g, 1, 24, 1, 33, 1, '#a08030'); seg(g, 4, 24, 6, 33, 1, '#a08030');
      g.restore();
      for (var k = 0; k < 5; k++) {
        var q = ((t + ph) * 0.55 + k * 0.2) % 1;
        circ(g, 26 + k * 6 + Math.sin(k * 2.3 + t) * 6, 86 - q * 30, 2.6 * (1 - q * 0.5));
        g.fillStyle = 'rgba(220,200,170,' + (0.6 * (1 - q)) + ')'; g.fill();
      }
    }
    if (kind === 'phantom') {
      var bsw = wave(t, 5, ph) * 0.3;
      g.save(); g.translate(50, cy + 18); g.rotate(bsw);
      glow(g, 0, 6, 14, '#ffd860', 0.5);
      g.beginPath(); g.moveTo(-6, 9); g.quadraticCurveTo(-6, -2, 0, -3); g.quadraticCurveTo(6, -2, 6, 9); g.closePath();
      paint(g, metal(g, -6, 6, '#e0b040'), 1.8);
      circ(g, 0, 10, 1.8); g.fillStyle = '#5a3a10'; g.fill();
      g.restore();
    }
    var dark = kind === 'phantom' ? '#5a3a10' : '#0e0e18';
    var lk = looking(o);
    oval(g, 41 + lk.x * 1.5, cy - 2, 5.5, 7.5); g.fillStyle = dark; g.fill();
    oval(g, 59 + lk.x * 1.5, cy - 2, 5.5, 7.5); g.fill();
    if (kind === 'dust') {
      circ(g, 41 + lk.x * 3, cy - 1 + lk.y * 2, 1.8); g.fillStyle = '#fff'; g.fill();
      circ(g, 59 + lk.x * 3, cy - 1 + lk.y * 2, 1.8); g.fill();
    } else {
      var ec = kind === 'phantom' ? '#fff3c0' : '#9ab8ff';
      glowEye(g, 41 + lk.x * 1.5, cy - 2, 2.2, ec, t, ph, o);
      glowEye(g, 59 + lk.x * 1.5, cy - 2, 2.2, ec, t, ph, o);
    }
    oval(g, 50, cy + 11, 4, 2.5 + Math.abs(wave(t, 3, ph)) * 3); g.fillStyle = dark; g.fill();
  }

  /* 蠹虫：戴圆眼镜的书虫，一拱一拱地爬，嘴里叼着纸片 */
  function worm(g, t, ph, col, o) {
    var p = (t + ph) * 2.4;
    var arch = (0.5 + 0.5 * Math.sin(p)) * 18;
    var shift = Math.cos(p) * 2;
    shadow(g, 50, 89, 34);
    var segs = [];
    for (var i = 0; i < 7; i++) {
      var x = 18 + i * 9.6 * (1 - 0.18 * arch / 18) + shift + arch * 0.25;
      var y = 77 - arch * Math.sin(Math.PI * i / 6.5);
      segs.push([x, y]);
    }
    for (var j = 0; j < 6; j++) {
      seg(g, segs[j][0], segs[j][1] + 7, segs[j][0] - 1, segs[j][1] + 11, 2.6, OUT);
      circ(g, segs[j][0], segs[j][1], 9.5);
      paint(g, sph(g, segs[j][0], segs[j][1], 9.5, j % 2 ? shade(col, -0.12) : col));
      seg(g, segs[j][0] - 4, segs[j][1] - 7, segs[j][0] + 4, segs[j][1] - 7, 1.6, rgba(shade(col, 0.5), 0.8));
    }
    var h = segs[6];
    var ant = wave(t, 5, ph) * 2;
    g.beginPath(); g.moveTo(h[0] - 2, h[1] - 10); g.quadraticCurveTo(h[0] - 4, h[1] - 20, h[0] - 9, h[1] - 21 + ant); ink(g, 2);
    g.beginPath(); g.moveTo(h[0] + 3, h[1] - 10); g.quadraticCurveTo(h[0] + 6, h[1] - 20, h[0] + 11, h[1] - 20 - ant); ink(g, 2);
    circ(g, h[0], h[1], 12.5); paint(g, sph(g, h[0], h[1], 12.5, shade(col, 0.08)));
    var chew = wave(t, 9, ph) * 1.5;
    g.save(); g.translate(h[0] + 10, h[1] + 7 + chew * 0.4); g.rotate(0.25 + chew * 0.05);
    rrect(g, -1, -4, 11, 9, 1); paint(g, '#f4ead4', 1.8);
    seg(g, 1.5, -1, 8, -1, 0.9, '#8a7a6a'); seg(g, 1.5, 2, 7, 2, 0.9, '#8a7a6a');
    g.restore();
    eye(g, h[0] - 4.5, h[1] - 2, 3.8, t, ph, o);
    eye(g, h[0] + 5, h[1] - 2, 3.8, t, ph, o);
    circ(g, h[0] - 4.5, h[1] - 2, 5.6); ink(g, 1.6, '#3a2a1a');
    circ(g, h[0] + 5, h[1] - 2, 5.6); ink(g, 1.6, '#3a2a1a');
    seg(g, h[0] - 0.4, h[1] - 3, h[0] + 0.4, h[1] - 3, 1.4, '#3a2a1a');
    g.beginPath(); g.arc(h[0] + 3, h[1] + 6, 3, 0.1, Math.PI - 0.3); ink(g, 1.8);
  }

  /* 纸刃：折纸核心 + 环绕的纸刃 */
  function blades(g, t, ph, col, o) {
    var cy = 46 + wave(t, 2.4, ph) * 3;
    shadow(g, 50, 89, 24, 0.3);
    var rot = (t + ph) * 3.2;
    for (var i = 0; i < 4; i++) {
      var a = rot + i * TAU / 4;
      g.beginPath(); g.arc(50, cy, 27, a - 0.9, a - 0.1);
      ink(g, 5, rgba(col, 0.25));
    }
    for (var j = 0; j < 4; j++) {
      var b = rot + j * TAU / 4;
      g.save();
      g.translate(50 + Math.cos(b) * 27, cy + Math.sin(b) * 27);
      g.rotate(b + Math.PI / 2);
      poly(g, [0, -15, 7, 8, 0, 4, -7, 7]);
      paint(g, vg(g, -15, 8, '#ffffff', col), 2.4);
      seg(g, 0, -12, 0, 4, 1, rgba(OUT, 0.35));
      seg(g, -3, 0, 2, 0, 1, '#7a7060');
      g.restore();
    }
    var spin = Math.cos((t + ph) * 2);
    g.save(); g.translate(50, cy); g.scale(0.75 + 0.25 * Math.abs(spin), 1);
    poly(g, [0, -15, 13, 0, 0, 15, -13, 0]);
    paint(g, vg(g, -15, 15, '#fffdf6', shade(col, -0.15)));
    seg(g, 0, -15, 0, 15, 1, rgba(OUT, 0.3));
    seg(g, -13, 0, 13, 0, 1, rgba(OUT, 0.3));
    g.restore();
    eye(g, 50, cy, 6, t, ph, o, '#c02020');
  }

  /* 硬皮书：会咬人的书 */
  function book(g, t, ph, col, o) {
    var c = Math.max(0, wave(t, 3.6, ph));
    var open = 0.08 + 0.55 * c * c;
    var hop = c * 3;
    shadow(g, 50, 89, 34);
    g.save(); g.translate(0, -hop);
    var rib = wave(t, 2.5, ph) * 0.2;
    g.save(); g.translate(58, 84); g.rotate(rib);
    poly(g, [0, 0, 6, 0, 6, 12, 3, 9, 0, 12]); paint(g, '#c83a3a', 1.8);
    g.restore();
    rrect(g, 14, 66, 72, 20, 4); paint(g, vg(g, 66, 86, shade(col, -0.1), shade(col, -0.5)));
    rrect(g, 19, 60, 63, 10, 2); paint(g, vg(g, 60, 70, '#fffaf0', '#d8c8a8'), 2.4);
    for (var i = 0; i < 3; i++) seg(g, 21, 63 + i * 2.5, 80, 63 + i * 2.5, 0.8, '#b8a888');
    for (var j = 0; j < 7; j++) {
      poly(g, [24 + j * 8, 61, 28 + j * 8, 53 + (j % 2) * 2, 32 + j * 8, 61]);
      paint(g, '#fff', 1.4);
    }
    g.save(); g.translate(14, 64); g.rotate(-open);
    oval(g, 38, 4, 18, 6); g.fillStyle = '#a02828'; g.fill();
    for (var k = 0; k < 7; k++) {
      poly(g, [10 + k * 8, 3, 14 + k * 8, 10 - (k % 2) * 2, 18 + k * 8, 3]);
      paint(g, '#fff', 1.4);
    }
    rrect(g, 0, -12, 72, 15, 4); paint(g, vg(g, -12, 3, shade(col, 0.3), shade(col, -0.2)));
    poly(g, [0, -12, 9, -12, 0, -3]); paint(g, '#d8b050', 1.6);
    poly(g, [72, -12, 63, -12, 72, -3]); paint(g, '#d8b050', 1.6);
    circ(g, 38, -4, 8); paint(g, '#d8b050', 2);
    eye(g, 38, -4, 5.4, t, ph, o, '#e0a020');
    hl(g, 14, -8, 8, 1.6, 0, 0.35);
    g.restore();
    g.restore();
  }

  /* 铁笔妖：会写字的羽毛笔，笔尖拖出墨迹 */
  function quill(g, t, ph, col, o) {
    var dip = Math.max(0, wave(t, 3, ph)) * 8;
    var tilt = 0.4 + wave(t, 3, ph + 0.4) * 0.12;
    shadow(g, 56, 89, 18, 0.3);
    var tp = ((t + ph) * 0.5) % 1;
    g.beginPath();
    for (var i = 0; i <= 20; i++) {
      var k = i / 20;
      if (k > tp) break;
      var x = 26 + k * 44, y = 86 + Math.sin(k * 18) * 2.6;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    ink(g, 2.2, 'rgba(25,25,60,' + (1 - tp * 0.6) + ')');
    g.save();
    g.translate(54, 50 + dip * 0.6);
    g.rotate(tilt);
    g.scale(0.92, 0.92);
    var vane = function () {
      g.beginPath();
      g.moveTo(0, -40);
      g.bezierCurveTo(22, -26, 16, 2, 5, 16);
      g.lineTo(-5, 16);
      g.bezierCurveTo(-18, 0, -18, -26, 0, -40);
      g.closePath();
    };
    vane(); g.fillStyle = hg(g, -16, 18, shade(col, -0.3), shade(col, 0.35), shade(col, -0.2)); g.fill();
    g.save(); vane(); g.clip();
    for (var b = 0; b < 9; b++) {
      var by = -34 + b * 5.6;
      seg(g, 0, by + 3, -18, by - 4, 1, rgba(shade(col, -0.55), 0.7));
      seg(g, 0, by + 3, 18, by - 4, 1, rgba(shade(col, -0.55), 0.7));
    }
    g.restore();
    vane(); ink(g);
    seg(g, 0, -38, 0, 18, 2, shade(col, 0.6));
    poly(g, [-5, 16, 5, 16, 3.5, 28, 0, 40, -3.5, 28]);
    paint(g, metal(g, -5, 5, '#a8b0bc'), 2.4);
    seg(g, 0, 26, 0, 38, 1, '#2a2e38');
    circ(g, 0, 24, 1.4); g.fillStyle = '#2a2e38'; g.fill();
    var dp = ((t + ph) % 1.3) / 1.3;
    oval(g, 0, 42 + dp * 6, 1.8, 2.6); g.fillStyle = 'rgba(20,20,60,' + (1 - dp) + ')'; g.fill();
    eye(g, -5, -14, 4.2, t, ph, o, '#5a3a8a', -1);
    eye(g, 6, -14, 4.2, t, ph, o, '#5a3a8a', 1);
    g.restore();
  }

  /* 烛影：会动的蜡烛，背后有它的影子 */
  function candle(g, t, ph, col, o) {
    var fl = wave(t, 13, ph) * 0.5 + wave(t, 7.3, ph) * 0.5;
    var sa = 0.4 + 0.2 * fl;
    g.save(); g.globalAlpha = sa;
    g.fillStyle = '#2a1238';
    g.beginPath();
    g.moveTo(62, 88);
    g.quadraticCurveTo(84 + fl * 3, 70, 80 + fl * 4, 34);
    g.lineTo(86 + fl * 4, 20); g.lineTo(78 + fl * 3, 28); g.lineTo(72 + fl * 3, 18); g.lineTo(70 + fl * 2, 32);
    g.quadraticCurveTo(64, 60, 56, 88);
    g.closePath(); g.fill();
    g.restore();
    shadow(g, 50, 89, 24);
    glow(g, 50, 26, 40, '#ffb040', 0.32 + 0.08 * fl);
    oval(g, 50, 84, 22, 6); paint(g, metal(g, 28, 72, '#b08a3a'));
    g.beginPath(); g.arc(74, 82, 5, -1.2, 1.6); ink(g, 4.6); g.beginPath(); g.arc(74, 82, 5, -1.2, 1.6); ink(g, 2.6, '#c8a050');
    var body = function () {
      g.beginPath();
      g.moveTo(36, 46);
      g.lineTo(36, 82); g.quadraticCurveTo(50, 86, 64, 82);
      g.lineTo(64, 46);
      g.quadraticCurveTo(50, 40, 36, 46);
      g.closePath();
    };
    body(); paint(g, hg(g, 36, 64, '#d8c8a4', '#fff6e0', '#c0ac88'));
    [[38, 46, 13], [48, 44, 7], [60, 46, 18]].forEach(function (d) {
      g.beginPath();
      g.moveTo(d[0] - 3, d[1]); g.lineTo(d[0] - 3, d[1] + d[2]); g.arc(d[0], d[1] + d[2], 3, Math.PI, 0, true); g.lineTo(d[0] + 3, d[1]);
      g.closePath(); paint(g, '#fff8e8', 2);
    });
    oval(g, 50, 45, 14, 3.5); paint(g, '#f6ecd4', 2);
    seg(g, 50, 45, 50, 38, 2, '#2a1a10');
    var fx = fl * 2.4;
    var flame = function (w, h, c) {
      g.beginPath();
      g.moveTo(50 - w, 40);
      g.bezierCurveTo(50 - w, 40 - h * 0.5, 50 + fx * 0.5, 40 - h * 0.7, 50 + fx, 40 - h);
      g.bezierCurveTo(50 + w * 0.6 + fx * 0.5, 40 - h * 0.6, 50 + w, 40 - h * 0.4, 50 + w, 40);
      g.quadraticCurveTo(50, 44, 50 - w, 40);
      g.closePath(); g.fillStyle = c; g.fill();
    };
    flame(9, 30, '#ff7a1a');
    g.beginPath(); g.moveTo(41, 40); g.bezierCurveTo(41, 25, 50 + fx * 0.5, 19, 50 + fx, 10); ink(g, 1.6, rgba('#7a2a08', 0.8));
    flame(6, 22, '#ffc040');
    flame(3, 12, '#fff6d0');
    for (var s = 0; s < 2; s++) {
      var q = ((t + ph) * 0.5 + s * 0.5) % 1;
      g.beginPath(); g.moveTo(50 + fx, 8 - q * 10);
      g.quadraticCurveTo(46 + Math.sin(q * 6) * 6, 2 - q * 14, 52, -4 - q * 14);
      ink(g, 2, 'rgba(120,110,100,' + (0.5 * (1 - q)) + ')');
    }
    poly(g, [40, 56, 47, 59, 40, 61]); g.fillStyle = '#2a1a10'; g.fill();
    poly(g, [60, 56, 53, 59, 60, 61]); g.fill();
    glow(g, 43, 59, 4, '#ff8a20', 0.6 + 0.3 * fl); glow(g, 57, 59, 4, '#ff8a20', 0.6 + 0.3 * fl);
    g.beginPath(); g.moveTo(42, 68); g.lineTo(45, 71); g.lineTo(48, 68); g.lineTo(52, 71); g.lineTo(55, 68); g.lineTo(58, 71);
    ink(g, 2.2, '#2a1a10');
  }

  /* 卷宗像：悬挂的卷轴，伸缩卷动，四周漂浮字符 */
  function scroll(g, t, ph, col, o) {
    var len = 18 + 6 * wave(t, 1.8, ph);
    var sw = wave(t, 1.4, ph) * 0.05;
    shadow(g, 50, 89, 26, 0.3);
    g.save(); g.translate(50, 20); g.rotate(sw);
    seg(g, -12, -10, 0, -16, 1.6, '#8a6a3a'); seg(g, 12, -10, 0, -16, 1.6, '#8a6a3a');
    var top = 0, bot = top + 6 + len * 2.4;
    rrect(g, -26, top, 52, bot - top, 1); paint(g, vg(g, top, bot, '#f4ead0', '#d8c8a0'), 2.6);
    g.save(); g.beginPath(); g.rect(-26, top, 52, bot - top); g.clip();
    for (var i = 0; i < 6; i++) {
      var ly = top + 10 + i * 7;
      seg(g, -18, ly, 6 - (i % 3) * 5, ly, 1.6, '#6a5a4a');
    }
    rrect(g, 9, top + 26, 11, 11, 2); paint(g, '#c83a2a', 1.4);
    seg(g, 12, top + 29, 17, top + 34, 1.2, '#f4d0c0'); seg(g, 17, top + 29, 12, top + 34, 1.2, '#f4d0c0');
    g.restore();
    glowEye(g, -9, top + 18, 2.8, '#c090ff', t, ph, o);
    glowEye(g, 5, top + 18, 2.8, '#c090ff', t, ph, o);
    [top - 2, bot + 2].forEach(function (ry) {
      rrect(g, -31, ry - 5, 62, 10, 5); paint(g, vg(g, ry - 5, ry + 5, shade(col, 0.2), shade(col, -0.4)));
      circ(g, -33, ry, 4.5); paint(g, sph(g, -33, ry, 4.5, '#d8b050'), 2);
      circ(g, 33, ry, 4.5); paint(g, sph(g, 33, ry, 4.5, '#d8b050'), 2);
    });
    g.restore();
    for (var k = 0; k < 4; k++) {
      var a = (t + ph) * 0.9 + k * TAU / 4;
      var gx = 50 + Math.cos(a) * 38, gy = 48 + Math.sin(a) * 12;
      var al = 0.5 + 0.5 * Math.sin(a);
      g.save(); g.translate(gx, gy); g.globalAlpha = 0.35 + 0.5 * al;
      glow(g, 0, 0, 7, '#c090ff', 0.6);
      g.beginPath();
      if (k % 2) { g.moveTo(-3, -4); g.lineTo(3, -4); g.lineTo(-3, 4); g.lineTo(3, 4); }
      else { g.moveTo(0, -4); g.lineTo(0, 4); g.moveTo(-3, -1); g.lineTo(3, -1); }
      ink(g, 1.6, '#f0e0ff');
      g.restore();
    }
  }

  /* ---------- 怪物：钟楼 ---------- */

  /* 铜钟妖：摇摆的铜钟，钟舌当舌头，摆到最高处震出声波 */
  function bell(g, t, ph, col, o) {
    var sw = wave(t, 3, ph) * 0.28;
    shadow(g, 50, 90, 28);
    var ring = Math.abs(wave(t, 3, ph));
    if (ring > 0.9) {
      var p = (ring - 0.9) * 10;
      g.beginPath(); g.arc(50, 52, 30 + p * 12, -0.6, 0.6); ink(g, 2.6, 'rgba(255,220,140,' + (1 - p) + ')');
      g.beginPath(); g.arc(50, 52, 30 + p * 12, Math.PI - 0.6, Math.PI + 0.6); ink(g, 2.6, 'rgba(255,220,140,' + (1 - p) + ')');
    }
    g.save(); g.translate(50, 10); g.rotate(sw);
    g.beginPath(); g.arc(0, 0, 6, Math.PI * 0.95, Math.PI * 2.05); ink(g, 7); g.beginPath(); g.arc(0, 0, 6, Math.PI * 0.95, Math.PI * 2.05); ink(g, 3.6, '#a07830');
    var shell = function () {
      g.beginPath();
      g.moveTo(-10, 4);
      g.bezierCurveTo(-26, 6, -26, 30, -28, 48);
      g.quadraticCurveTo(-30, 60, -40, 66);
      g.lineTo(40, 66);
      g.quadraticCurveTo(30, 60, 28, 48);
      g.bezierCurveTo(26, 30, 26, 6, 10, 4);
      g.closePath();
    };
    shell(); paint(g, metal(g, -38, 38, col));
    seg(g, -27, 22, 27, 22, 2, rgba(shade(col, -0.55), 0.7));
    seg(g, -30, 54, 30, 54, 2.4, rgba(shade(col, -0.55), 0.7));
    seg(g, -29, 58, 29, 58, 1.2, rgba(shade(col, 0.6), 0.7));
    oval(g, 0, 66, 40, 6); paint(g, '#1a1008', 2.4);
    var cl = -sw * 1.6;
    g.save(); g.translate(0, 62); g.rotate(cl);
    g.beginPath(); g.moveTo(-5, 0); g.quadraticCurveTo(-6, 12, 0, 14); g.quadraticCurveTo(6, 12, 5, 0); g.closePath();
    paint(g, '#c84a4a', 2);
    g.restore();
    eye(g, -10, 36, 5.6, t, ph, o, '#6a3a08');
    eye(g, 10, 36, 5.6, t, ph, o, '#6a3a08');
    hl(g, -15, 30, 2.6, 13, 0.1, 0.35);
    g.restore();
  }

  /* 摆锤：带残影的凶恶摆锤 */
  function pendulum(g, t, ph, col, o) {
    var px = 50, py = 6;
    var amp = 0.62;
    var a = wave(t, 2.6, ph) * amp;
    var L = 56;
    var bx = px + Math.sin(a) * L, by = py + Math.cos(a) * L;
    shadow(g, bx, 90, 18, 0.3);
    for (var k = 3; k >= 1; k--) {
      var a2 = wave(t - k * 0.04, 2.6, ph) * amp;
      circ(g, px + Math.sin(a2) * L, py + Math.cos(a2) * L, 17);
      g.fillStyle = rgba(col, 0.1 + 0.04 * (3 - k)); g.fill();
    }
    rrect(g, 38, 0, 24, 8, 2); paint(g, metal(g, 38, 62, '#8a7a5a'));
    limb(g, [px, py + 2, bx, by - 14], 4, '#c8a860');
    circ(g, px, py + 2, 4); paint(g, '#d8b860', 2);
    g.save(); g.translate(bx, by); g.rotate(-a * 0.6);
    poly(g, [-17, -4, -24, 0, -17, 4]); paint(g, '#d0d4dc', 2);
    poly(g, [17, -4, 24, 0, 17, 4]); paint(g, '#d0d4dc', 2);
    circ(g, 0, 0, 18); paint(g, sph(g, 0, 0, 18, col));
    circ(g, 0, 0, 13); ink(g, 1.4, rgba(shade(col, 0.6), 0.6));
    seg(g, -10, -7, -2, -3, 2.6, OUT);
    seg(g, 10, -7, 2, -3, 2.6, OUT);
    glowEye(g, -6, -1, 2.6, '#ffd040', t, ph, o);
    glowEye(g, 6, -1, 2.6, '#ffd040', t, ph, o);
    g.beginPath(); g.moveTo(-7, 8); g.lineTo(-3, 6); g.lineTo(0, 8); g.lineTo(3, 6); g.lineTo(7, 8); ink(g, 2);
    hl(g, -9, -10, 4, 2.4, -0.5, 0.5);
    g.restore();
  }

  function gearPath(g, r1, r2, teeth) {
    g.beginPath();
    for (var i = 0; i < teeth; i++) {
      var a = i * TAU / teeth, d = TAU / teeth;
      g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      g.lineTo(Math.cos(a + d * 0.15) * r2, Math.sin(a + d * 0.15) * r2);
      g.lineTo(Math.cos(a + d * 0.45) * r2, Math.sin(a + d * 0.45) * r2);
      g.lineTo(Math.cos(a + d * 0.6) * r1, Math.sin(a + d * 0.6) * r1);
    }
    g.closePath();
  }

  /* 齿轮卫：大齿轮 + 咬合小齿轮 + 机械眼，偶尔喷蒸汽 */
  function gear(g, t, ph, col, o) {
    var cx = 50, cy = 52;
    var r = (t + ph) * 1.1;
    shadow(g, 50, 90, 30);
    g.save(); g.translate(76, 24); g.rotate(-r * 2.2 + 0.2);
    gearPath(g, 9, 13, 8); paint(g, metal(g, -13, 13, '#c8a050'));
    circ(g, 0, 0, 3); paint(g, '#5a4020', 1.6);
    g.restore();
    g.save(); g.translate(cx, cy); g.rotate(r);
    gearPath(g, 28, 36, 12); paint(g, metal(g, -36, 36, col));
    for (var h = 0; h < 5; h++) {
      var ha = h * TAU / 5;
      circ(g, Math.cos(ha) * 19, Math.sin(ha) * 19, 4.4); paint(g, '#1a140e', 1.6);
    }
    circ(g, 0, 0, 25); ink(g, 1.4, rgba(shade(col, 0.6), 0.5));
    g.restore();
    circ(g, cx, cy, 13); paint(g, metal(g, cx - 13, cx + 13, '#d8d0c0'));
    var lk = looking(o);
    var iris = 6 + 1.5 * wave(t, 1.7, ph);
    circ(g, cx + lk.x * 3, cy + lk.y * 3, iris); g.fillStyle = '#b81c1c'; g.fill();
    for (var b = 0; b < 6; b++) {
      var ba = b * TAU / 6 + r * 0.3;
      seg(g, cx + lk.x * 3, cy + lk.y * 3, cx + lk.x * 3 + Math.cos(ba) * iris, cy + lk.y * 3 + Math.sin(ba) * iris, 0.8, '#6a0a0a');
    }
    circ(g, cx + lk.x * 3, cy + lk.y * 3, iris * 0.38); g.fillStyle = '#100'; g.fill();
    glow(g, cx + lk.x * 3, cy + lk.y * 3, 10, '#ff3020', 0.3);
    circ(g, cx - 4, cy - 5, 2); g.fillStyle = '#fff'; g.fill();
    var sp = ((t + ph) % 3.2) / 3.2;
    if (sp < 0.4) {
      var q = sp / 0.4;
      for (var s = 0; s < 3; s++) {
        circ(g, 18 - q * 10 - s * 4, 26 - q * 18 - s * 3, 4 + q * 5 + s);
        g.fillStyle = 'rgba(230,230,235,' + (0.55 * (1 - q)) + ')'; g.fill();
      }
    }
    rrect(g, 16, 28, 8, 10, 2); paint(g, metal(g, 16, 24, '#9a8a6a'), 2);
  }

  /* 发条骑士：插着发条钥匙、踏步前进的小骑士 */
  function knight(g, t, ph, col, o) {
    var stp = wave(t, 5, ph);
    var bob = Math.abs(stp) * 2;
    shadow(g, 50, 90, 26);
    g.save(); g.translate(50, 88 - bob); g.scale(1.08, 1.08); g.translate(0, -88);
    var kr = Math.cos((t + ph) * 3);
    g.save(); g.translate(0, 50); g.scale(kr, 1);
    seg(g, 0, 0, 20, 0, 3.4, OUT); seg(g, 0, 0, 20, 0, 2, '#d8b050');
    oval(g, 22, -5, 4, 5); paint(g, '#d8b050', 2);
    oval(g, 22, 5, 4, 5); paint(g, '#d8b050', 2);
    g.restore();
    rrect(g, -12, 70 + stp * 2, 9, 18 - stp * 2, 2); paint(g, metal(g, -12, -3, shade(col, -0.2)));
    rrect(g, 3, 70 - stp * 2, 9, 18 + stp * 2, 2); paint(g, metal(g, 3, 12, shade(col, -0.2)));
    rrect(g, -17, 40, 34, 33, 7); paint(g, metal(g, -17, 17, col));
    seg(g, 0, 44, 0, 70, 1.4, rgba(OUT, 0.4));
    circ(g, 0, 56, 4); paint(g, '#d8b050', 1.6);
    var sw = wave(t, 2, ph) * 0.3;
    g.save(); g.translate(17, 54); g.rotate(-0.5 + sw);
    limb(g, [0, 0, 0, -36], 3.6, '#e4e8ee');
    seg(g, -1, -34, -1, -6, 1, '#ffffff');
    limb(g, [-7, -2, 7, -2], 3, '#d8b050');
    limb(g, [0, 0, 0, 7], 3, '#6a4a2a');
    g.restore();
    oval(g, 14, 44, 7, 6); paint(g, sph(g, 14, 44, 7, col));
    g.save(); g.translate(-22, 56);
    g.beginPath(); g.moveTo(-10, -14); g.lineTo(10, -14); g.lineTo(10, 2); g.quadraticCurveTo(0, 16, -10, 2); g.closePath();
    paint(g, metal(g, -10, 10, '#7a4a2a'));
    g.save(); g.rotate((t + ph) * 1.5); gearPath(g, 4, 6, 6); paint(g, '#d8b050', 1.4); g.restore();
    g.restore();
    oval(g, -14, 44, 7, 6); paint(g, sph(g, -14, 44, 7, col));
    var plume = wave(t, 4, ph) * 3;
    g.beginPath(); g.moveTo(0, 14); g.quadraticCurveTo(10 + plume, 2, 22 + plume, 10); g.quadraticCurveTo(12 + plume, 8, 4, 18); g.closePath();
    paint(g, '#c83a3a', 2.2);
    rrect(g, -14, 14, 28, 28, 11); paint(g, metal(g, -14, 14, shade(col, 0.1)));
    rrect(g, -11, 25, 22, 6, 2); g.fillStyle = '#100c08'; g.fill();
    var a = 0.55 + 0.45 * wave(t, 5, ph);
    glow(g, -5, 28, 7, '#78dcff', 0.6 * a); glow(g, 5, 28, 7, '#78dcff', 0.6 * a);
    rrect(g, -9, 27, 7, 2.4, 1); g.fillStyle = 'rgba(160,235,255,' + a + ')'; g.fill();
    rrect(g, 2, 27, 7, 2.4, 1); g.fill();
    for (var i = 0; i < 3; i++) seg(g, -6 + i * 6, 34, -6 + i * 6, 39, 1.4, rgba(OUT, 0.6));
    g.restore();
  }

  /* ---------- 首领 ---------- */

  function bossAura(g, t, col) {
    var a = 0.4 + 0.2 * Math.sin(t * 3);
    var gr = g.createRadialGradient(50, 88, 0, 50, 88, 52);
    gr.addColorStop(0, rgba(col, a));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; oval(g, 50, 88, 52, 16); g.fill();
    for (var i = 0; i < 6; i++) {
      var q = (t * 0.45 + i / 6) % 1;
      var x = 50 + Math.sin(i * 2.4 + t * 0.6) * 38;
      spark(g, x, 88 - q * 80, 2.6 * (1 - q * 0.5), col, 1 - q);
    }
  }

  /* 塔基守卫：牛角重盔骑士，塔盾 + 巨剑 + 红披风 */
  function guardian(g, t, ph, col, o) {
    var br = wave(t, 2, ph) * 1.4;
    bossAura(g, t + ph, '#ff3a2e');
    shadow(g, 50, 90, 38);
    var cape = wave(t, 2.4, ph) * 3;
    g.beginPath(); g.moveTo(30, 32); g.lineTo(70, 32);
    g.quadraticCurveTo(80, 60, 84 + cape, 88); g.lineTo(16 + cape, 88); g.quadraticCurveTo(20, 60, 30, 32); g.closePath();
    paint(g, vg(g, 30, 88, '#a02a24', '#5a1210'));
    rrect(g, 34, 70, 13, 19, 3); paint(g, metal(g, 34, 47, shade(col, -0.2)));
    rrect(g, 53, 70, 13, 19, 3); paint(g, metal(g, 53, 66, shade(col, -0.2)));
    rrect(g, 28, 36 - br, 44, 40, 9); paint(g, metal(g, 28, 72, col));
    seg(g, 50, 40 - br, 50, 72, 1.6, rgba(OUT, 0.45));
    rrect(g, 30, 64, 40, 6, 2); paint(g, '#5a3a20', 2);
    rrect(g, 46, 63, 8, 8, 1.5); paint(g, '#d8b050', 1.6);
    var swing = wave(t, 1.6, ph) * 0.15;
    g.save(); g.translate(74, 54 - br); g.rotate(-0.25 + swing);
    poly(g, [-5, -6, 5, -6, 6, -46, 0, -54, -6, -46]); paint(g, metal(g, -6, 6, '#dfe4ec'));
    seg(g, 0, -8, 0, -48, 1.2, rgba(OUT, 0.5));
    limb(g, [-12, -4, 12, -4], 4.4, '#d8b050');
    limb(g, [0, -2, 0, 9], 4, '#5a3a20');
    circ(g, 0, 11, 3.4); paint(g, '#d8b050', 2);
    g.restore();
    [-1, 1].forEach(function (d) {
      oval(g, 50 + d * 23, 38 - br, 12, 9); paint(g, metal(g, 50 + d * 23 - 12, 50 + d * 23 + 12, col));
      poly(g, [50 + d * 26, 31 - br, 50 + d * 33, 20 - br, 50 + d * 32, 33 - br]); paint(g, '#e8dcc0', 2);
    });
    [-1, 1].forEach(function (d) {
      g.beginPath();
      g.moveTo(50 + d * 12, 18 - br);
      g.quadraticCurveTo(50 + d * 30, 12 - br, 50 + d * 28, -6 - br);
      g.quadraticCurveTo(50 + d * 22, 8 - br, 50 + d * 9, 10 - br);
      g.closePath(); paint(g, vg(g, -6, 18, '#fff6e0', '#b8a070'));
    });
    rrect(g, 36, 6 - br, 28, 30, 12); paint(g, metal(g, 36, 64, shade(col, 0.1)));
    seg(g, 50, 6 - br, 50, 18 - br, 2.2, rgba(OUT, 0.5));
    rrect(g, 39, 19 - br, 22, 6, 2); g.fillStyle = '#120c0a'; g.fill();
    glowEye(g, 44, 22 - br, 2.6, '#ff2a1a', t, ph, o);
    glowEye(g, 56, 22 - br, 2.6, '#ff2a1a', t, ph, o);
    for (var v = 0; v < 3; v++) seg(g, 44 + v * 6, 28 - br, 44 + v * 6, 33 - br, 1.4, rgba(OUT, 0.6));
    g.beginPath(); g.moveTo(10, 40); g.lineTo(38, 40); g.lineTo(38, 70); g.quadraticCurveTo(24, 86, 10, 70); g.closePath();
    paint(g, vg(g, 40, 82, '#c8b080', '#6a5030'));
    g.beginPath(); g.moveTo(14, 44); g.lineTo(34, 44); g.lineTo(34, 68); g.quadraticCurveTo(24, 80, 14, 68); g.closePath();
    ink(g, 1.6, '#d8b050');
    circ(g, 24, 58, 6); paint(g, '#9a2a24', 2);
    [[13, 43], [35, 43], [13, 66], [35, 66]].forEach(function (p) { circ(g, p[0], p[1], 1.6); g.fillStyle = '#ffe8a0'; g.fill(); });
  }

  /* 禁书馆长：兜帽法师，身前悬浮翻页的魔典，脚下法阵旋转，绕身飞书 */
  function librarian(g, t, ph, col, o) {
    var fl = wave(t, 2, ph) * 3;
    bossAura(g, t + ph, '#a050ff');
    g.save(); g.translate(50, 88); g.scale(1, 0.3); g.rotate((t + ph) * 0.6);
    circ(g, 0, 0, 40); ink(g, 2.4, 'rgba(200,150,255,0.7)');
    circ(g, 0, 0, 32); ink(g, 1.4, 'rgba(200,150,255,0.5)');
    for (var i = 0; i < 6; i++) {
      var a = i * TAU / 6;
      poly(g, [Math.cos(a) * 36 - 3, Math.sin(a) * 36, Math.cos(a) * 36, Math.sin(a) * 36 - 3, Math.cos(a) * 36 + 3, Math.sin(a) * 36, Math.cos(a) * 36, Math.sin(a) * 36 + 3]);
      g.fillStyle = 'rgba(220,180,255,0.9)'; g.fill();
    }
    g.restore();
    var orbit = function (front) {
      for (var b = 0; b < 2; b++) {
        var a = (t + ph) * 1.4 + b * Math.PI;
        var z = Math.sin(a);
        if ((z > 0) !== front) continue;
        var bx = 50 + Math.cos(a) * 40, by = 46 + z * 8 + fl;
        g.save(); g.translate(bx, by); g.rotate(Math.cos(a) * 0.3);
        rrect(g, -8, -6, 16, 12, 2); paint(g, b ? '#3a6a9a' : '#8a3a3a', 2);
        seg(g, -6, -6, -6, 6, 1.6, '#d8b050');
        g.restore();
      }
    };
    orbit(false);
    g.beginPath();
    g.moveTo(50, 2 + fl);
    g.quadraticCurveTo(74, 6 + fl, 70, 34 + fl);
    g.lineTo(80, 86);
    for (var k = 0; k <= 5; k++) g.lineTo(80 - k * 12, 86 + wave(t, 5, ph + k) * 2 - (k % 2) * 3);
    g.lineTo(30, 34 + fl);
    g.quadraticCurveTo(26, 6 + fl, 50, 2 + fl);
    g.closePath();
    paint(g, vg(g, 0, 88, shade(col, 0.25), col, shade(col, -0.5)));
    g.beginPath(); g.moveTo(42, 36 + fl); g.lineTo(36, 86); ink(g, 2.4, '#d8b050');
    g.beginPath(); g.moveTo(58, 36 + fl); g.lineTo(64, 86); ink(g, 2.4, '#d8b050');
    oval(g, 50, 22 + fl, 12, 11); g.fillStyle = '#0e0814'; g.fill();
    glowEye(g, 45, 22 + fl, 2.4, '#d8a8ff', t, ph, o);
    glowEye(g, 55, 22 + fl, 2.4, '#d8a8ff', t, ph, o);
    g.beginPath(); g.moveTo(36, 10 + fl); g.quadraticCurveTo(50, 4 + fl, 64, 10 + fl); ink(g, 2, rgba(shade(col, 0.5), 0.6));
    var bx2 = 50, by2 = 54 + fl * 1.3;
    glow(g, bx2, by2 - 4, 26, '#c090ff', 0.45 + 0.15 * wave(t, 3, ph));
    oval(g, 34, by2 + 6, 5, 4); paint(g, '#e8cfb0', 2);
    oval(g, 66, by2 + 6, 5, 4); paint(g, '#e8cfb0', 2);
    poly(g, [bx2 - 22, by2 - 2, bx2, by2 + 2, bx2 + 22, by2 - 2, bx2 + 22, by2 + 8, bx2, by2 + 12, bx2 - 22, by2 + 8]);
    paint(g, '#5a2a1a', 2.4);
    poly(g, [bx2 - 20, by2 - 6, bx2, by2 - 2, bx2, by2 + 8, bx2 - 20, by2 + 4]); paint(g, '#f6ecd4', 1.6);
    poly(g, [bx2 + 20, by2 - 6, bx2, by2 - 2, bx2, by2 + 8, bx2 + 20, by2 + 4]); paint(g, '#f6ecd4', 1.6);
    var fp = ((t + ph) * 0.8) % 1;
    var pw = Math.cos(fp * Math.PI) * 20;
    poly(g, [bx2, by2 - 2, bx2 + pw, by2 - 6 - Math.sin(fp * Math.PI) * 8, bx2 + pw, by2 + 4 - Math.sin(fp * Math.PI) * 8, bx2, by2 + 8]);
    paint(g, '#fffaf0', 1.4);
    for (var l = 0; l < 3; l++) seg(g, bx2 - 17, by2 - 2 + l * 2.6, bx2 - 4, by2 + l * 2.6, 0.9, '#8a6aa0');
    orbit(true);
  }

  /* 守钟人：身后巨大的钟面，扛着巨锤，周期性砸地 */
  function keeper(g, t, ph, col, o) {
    bossAura(g, t + ph, '#ffb030');
    var fx = 50, fy = 30;
    var rays = (t + ph) * 0.3;
    g.save(); g.translate(fx, fy); g.rotate(rays);
    for (var r = 0; r < 12; r++) {
      g.rotate(TAU / 12);
      poly(g, [-3, 34, 3, 34, 0, 46]); g.fillStyle = 'rgba(255,200,90,0.25)'; g.fill();
    }
    g.restore();
    circ(g, fx, fy, 34); paint(g, metal(g, fx - 34, fx + 34, '#b08a3a'));
    circ(g, fx, fy, 29); paint(g, vg(g, fy - 29, fy + 29, '#f4e8c8', '#cbb88a'), 2);
    for (var i = 0; i < 12; i++) {
      var a = i * TAU / 12;
      seg(g, fx + Math.cos(a) * 23, fy + Math.sin(a) * 23, fx + Math.cos(a) * 27, fy + Math.sin(a) * 27, i % 3 ? 1.4 : 3, '#3a2a18');
    }
    var ma = (t + ph) * 1.2, ha = (t + ph) * 0.1;
    limb(g, [fx, fy, fx + Math.sin(ma) * 22, fy - Math.cos(ma) * 22], 1.6, '#2a1a10');
    limb(g, [fx, fy, fx + Math.sin(ha) * 14, fy - Math.cos(ha) * 14], 3, '#2a1a10');
    /* 锤：静止斜靠右侧 → 慢慢举过头 → 猛砸回右侧，砸地时震出光环 */
    var cyc = ((t + ph) % 3) / 3;
    var lift;
    if (cyc < 0.6) lift = 1.0;
    else if (cyc < 0.88) lift = 1.0 - 1.35 * ((cyc - 0.6) / 0.28);
    else if (cyc < 0.94) lift = -0.35 + 1.35 * ((cyc - 0.88) / 0.06);
    else lift = 1.0;
    if (cyc > 0.94 || cyc < 0.12) {
      var ip = cyc > 0.94 ? (cyc - 0.94) / 0.18 : (cyc + 0.06) / 0.18;
      circ(g, 66 + Math.sin(1) * 36, 66 - Math.cos(1) * 36, 6 + ip * 16); ink(g, 3.4 * (1 - ip), 'rgba(255,210,120,' + (1 - ip) + ')');
    }
    g.beginPath();
    g.moveTo(50, 36);
    g.quadraticCurveTo(70, 38, 68, 54);
    g.lineTo(78, 88); g.lineTo(22, 88); g.lineTo(32, 54);
    g.quadraticCurveTo(30, 38, 50, 36);
    g.closePath();
    paint(g, vg(g, 36, 88, shade(col, 0.2), col, shade(col, -0.5)));
    var chain = wave(t, 2, ph) * 2;
    for (var c = 0; c < 4; c++) {
      oval(g, 32 + c * 3 + chain * 0.3, 62 + c * 6, 2.4, 3.4, 0.3); ink(g, 1.6, '#a8a8b0');
    }
    oval(g, 50, 50, 10, 9); g.fillStyle = '#140c06'; g.fill();
    glowEye(g, 46, 50, 2.2, '#ffc040', t, ph, o);
    glowEye(g, 54, 50, 2.2, '#ffc040', t, ph, o);
    g.save(); g.translate(66, 66); g.rotate(lift);
    limb(g, [0, 6, 0, -30], 4.4, '#6a4a2a');
    rrect(g, -11, -42, 22, 14, 3); paint(g, metal(g, -11, 11, '#9a9aa4'));
    rrect(g, -13, -39, 4, 8, 1); paint(g, '#d8b050', 1.4);
    rrect(g, 9, -39, 4, 8, 1); paint(g, '#d8b050', 1.4);
    g.restore();
    oval(g, 66, 62, 5, 4.5); paint(g, sph(g, 66, 62, 5, col));
  }

  /* ---------- 角色 ---------- */

  /* 主角：披斗篷、系红围巾的提灯人。dir 朝向；walk 0~1 为走路相位（不传为待机） */
  function hero(g, x, y, s, t, dir, o) {
    o = o || {};
    begin(g, x, y, s);
    var d = dir || 'down';
    if (d === 'left') { g.translate(100, 0); g.scale(-1, 1); }
    var walking = o.walk !== undefined && o.walk !== null;
    var wp = walking ? o.walk * TAU : 0;
    var bob = walking ? Math.abs(Math.sin(wp)) * 3 : wave(t, 2.4) * 1;
    var stepA = walking ? Math.sin(wp) * 4 : 0;
    var side = d === 'left' || d === 'right';
    shadow(g, 50, 90, 20);
    var lx = side ? 70 : 72, ly = 60 - bob + wave(t, 3) * 1.5 + (walking ? Math.sin(wp + 1) * 2 : 0);
    var fl = 0.82 + 0.18 * Math.sin(t * 13) * Math.sin(t * 7.3);
    var lantern = function () {
      glow(g, lx, ly + 4, 26, '#ffb040', 0.45 * fl);
      seg(g, lx, ly - 10, lx, ly - 4, 1.6, '#5a4a30');
      rrect(g, lx - 6, ly - 5, 12, 15, 3); paint(g, '#5a4a30', 2.4);
      rrect(g, lx - 4, ly - 2, 8, 9, 1.5); g.fillStyle = 'rgba(255,' + Math.round(200 + 40 * fl) + ',120,1)'; g.fill();
      seg(g, lx - 7, ly - 5, lx + 7, ly - 5, 2.4, '#3a2a1a');
      circ(g, lx, ly + 2.5, 2); g.fillStyle = '#fffbe0'; g.fill();
    };
    var scarfW = wave(t, 6) * 3 + (walking ? 3 : 0);
    if (d === 'up') lantern();
    if (d !== 'up') {
      g.beginPath();
      g.moveTo(side ? 42 : 58, 40 - bob);
      g.quadraticCurveTo(side ? 28 : 68, 44 - bob + scarfW, side ? 18 : 70, 52 - bob + scarfW * 1.4);
      g.lineTo(side ? 22 : 66, 56 - bob + scarfW);
      g.quadraticCurveTo(side ? 32 : 62, 48 - bob, side ? 46 : 54, 46 - bob);
      g.closePath(); paint(g, '#c83a34', 2.4);
    }
    rrect(g, 38, 78 - Math.max(0, stepA), 10, 10, 3); paint(g, '#3a2a1c', 2.4);
    rrect(g, 52, 78 - Math.max(0, -stepA), 10, 10, 3); paint(g, '#3a2a1c', 2.4);
    var hem = wave(t, 4) * 1.5;
    g.beginPath();
    g.moveTo(40, 38 - bob);
    g.lineTo(60, 38 - bob);
    g.quadraticCurveTo(68, 58 - bob, 70 + hem, 82 - bob * 0.5);
    g.quadraticCurveTo(50, 86 - bob * 0.5, 30 + hem, 82 - bob * 0.5);
    g.quadraticCurveTo(32, 58 - bob, 40, 38 - bob);
    g.closePath();
    paint(g, vg(g, 38, 86, '#5a5a8e', '#363866', '#22223e'));
    seg(g, 50, 46 - bob, 50, 80 - bob, 1.4, 'rgba(0,0,0,0.25)');
    rrect(g, 36, 62 - bob, 28, 5, 2); paint(g, '#6a4a2a', 2);
    rrect(g, 47, 61.5 - bob, 6, 6, 1.4); paint(g, '#d8b050', 1.4);
    if (o.gear) {
      g.save(); g.translate(d === 'up' ? 40 : 38, 40 - bob); g.rotate(-0.5);
      limb(g, [0, 0, 0, -16], 3, '#6a4a2a');
      limb(g, [-5, 0, 5, 0], 2.6, '#d8b050');
      g.restore();
    }
    var hy = 28 - bob;
    if (d === 'up') {
      circ(g, 50, hy, 16); paint(g, sph(g, 50, hy, 16, '#4a4a7e'));
      g.beginPath(); g.moveTo(50, hy - 16); g.quadraticCurveTo(54, hy - 2, 50, hy + 14); ink(g, 1.4, 'rgba(0,0,0,0.3)');
      g.beginPath(); g.moveTo(42, 40 - bob); g.quadraticCurveTo(50, 46 - bob, 58, 40 - bob); ink(g, 4.4); g.beginPath(); g.moveTo(42, 40 - bob); g.quadraticCurveTo(50, 46 - bob, 58, 40 - bob); ink(g, 2.6, '#c83a34');
    } else {
      g.beginPath();
      g.arc(50, hy, 17, Math.PI * 0.92, Math.PI * 2.08);
      g.quadraticCurveTo(70, hy + 14, 60, hy + 14);
      g.lineTo(40, hy + 14);
      g.quadraticCurveTo(30, hy + 14, 33, hy + 2);
      g.closePath();
      paint(g, sph(g, 48, hy, 17, '#4a4a7e'));
      var fxo = side ? 6 : 0;
      oval(g, 50 + fxo, hy + 3, 11, 10.5); paint(g, sph(g, 50 + fxo, hy + 3, 11, '#f0d2b0'), 2.4);
      g.beginPath(); g.moveTo(39 + fxo, hy - 1); g.quadraticCurveTo(46 + fxo, hy - 9, 50 + fxo, hy - 4); g.quadraticCurveTo(54 + fxo, hy - 10, 61 + fxo, hy - 2);
      g.lineTo(61 + fxo, hy - 8); g.quadraticCurveTo(50 + fxo, hy - 14, 39 + fxo, hy - 8); g.closePath();
      paint(g, '#5a3a24', 1.6);
      if (side) {
        eye(g, 56, hy + 3, 2.6, t, 0.3, { look: { x: 0.8, y: 0.1 } }, '#2a1e14');
        oval(g, 59, hy + 8, 2.4, 1.4); g.fillStyle = 'rgba(230,120,100,0.45)'; g.fill();
      } else {
        eye(g, 45.5, hy + 3, 2.6, t, 0.3, { look: { x: 0, y: 0.4 } }, '#2a1e14');
        eye(g, 54.5, hy + 3, 2.6, t, 0.3, { look: { x: 0, y: 0.4 } }, '#2a1e14');
        oval(g, 42, hy + 8, 2.4, 1.4); g.fillStyle = 'rgba(230,120,100,0.45)'; g.fill();
        oval(g, 58, hy + 8, 2.4, 1.4); g.fill();
      }
      g.beginPath(); g.moveTo(39, 41 - bob); g.quadraticCurveTo(50, 47 - bob, 61, 41 - bob); ink(g, 5.6); g.beginPath(); g.moveTo(39, 41 - bob); g.quadraticCurveTo(50, 47 - bob, 61, 41 - bob); ink(g, 3.6, '#c83a34');
    }
    var armA = walking ? Math.sin(wp) * 0.2 : 0;
    limb(g, [side ? 56 : 62, 44 - bob, lx + armA * 10, ly - 9], 4.4, '#3e4070');
    circ(g, lx, ly - 9, 3); paint(g, '#f0d2b0', 1.6);
    if (d !== 'up') lantern();
    end(g);
  }

  /* 引路人：戴尖帽、长胡子、拄挂灯手杖的老人 */
  function guide(g, x, y, s, t) {
    begin(g, x, y, s);
    var sway = wave(t, 1.5) * 0.08;
    var br = wave(t, 1.8) * 1.2;
    glow(g, 74, 30, 36, '#ffd890', 0.32 + 0.08 * Math.sin(t * 9));
    shadow(g, 50, 90, 24);
    limb(g, [76, 14, 72, 88], 3.6, '#7a5a34');
    g.beginPath(); g.arc(80, 14, 5, Math.PI, Math.PI * 2.2); ink(g, 5.8); g.beginPath(); g.arc(80, 14, 5, Math.PI, Math.PI * 2.2); ink(g, 3.6, '#7a5a34');
    g.save(); g.translate(85, 16); g.rotate(sway);
    seg(g, 0, 0, 0, 8, 1.4, '#8a7a5a');
    rrect(g, -6, 8, 12, 14, 3); paint(g, '#5a4a30', 2.2);
    rrect(g, -4, 10.5, 8, 9, 1.5); g.fillStyle = 'rgba(255,228,150,' + (0.8 + 0.2 * Math.sin(t * 11)) + ')'; g.fill();
    g.restore();
    g.beginPath();
    g.moveTo(40, 36 - br);
    g.lineTo(60, 36 - br);
    g.quadraticCurveTo(70, 58, 74, 87);
    g.quadraticCurveTo(50, 91, 26, 87);
    g.quadraticCurveTo(30, 58, 40, 36 - br);
    g.closePath();
    paint(g, vg(g, 36, 90, '#7a6a9a', '#4a3e6a', '#2e2648'));
    g.beginPath(); g.moveTo(34, 62); g.quadraticCurveTo(50, 66, 66, 62); ink(g, 4.6); g.beginPath(); g.moveTo(34, 62); g.quadraticCurveTo(50, 66, 66, 62); ink(g, 2.6, '#c8a860');
    oval(g, 50, 30 - br, 11, 10); paint(g, sph(g, 50, 30 - br, 11, '#ecd0b0'), 2.4);
    var bw = wave(t, 2) * 1.5;
    g.beginPath();
    g.moveTo(40, 32 - br);
    g.quadraticCurveTo(38, 48, 46 + bw, 60);
    g.quadraticCurveTo(50, 54, 54 + bw, 60);
    g.quadraticCurveTo(62, 48, 60, 32 - br);
    g.quadraticCurveTo(50, 40 - br, 40, 32 - br);
    g.closePath();
    paint(g, vg(g, 32, 60, '#ffffff', '#d8d4cc'), 2.4);
    seg(g, 46, 40, 47 + bw * 0.5, 52, 1, 'rgba(0,0,0,0.15)');
    seg(g, 54, 40, 53 + bw * 0.5, 52, 1, 'rgba(0,0,0,0.15)');
    g.beginPath(); g.arc(45, 28 - br, 2.4, Math.PI * 1.1, Math.PI * 1.9); ink(g, 1.8);
    g.beginPath(); g.arc(55, 28 - br, 2.4, Math.PI * 1.1, Math.PI * 1.9); ink(g, 1.8);
    oval(g, 50, 33 - br, 2.4, 2); paint(g, '#e0b090', 1.4);
    seg(g, 41, 24 - br, 47, 23 - br, 2.4, '#f0f0f0'); seg(g, 53, 23 - br, 59, 24 - br, 2.4, '#f0f0f0');
    var tip = wave(t, 1.3) * 3;
    oval(g, 50, 22 - br, 24, 5); paint(g, vg(g, 17, 27, '#6a5a8a', '#3a2e58'));
    g.beginPath();
    g.moveTo(37, 21 - br);
    g.quadraticCurveTo(44, 4 - br, 52 + tip, -6 - br);
    g.quadraticCurveTo(60 + tip, -4 - br, 62 + tip * 1.5, 2 - br);
    g.quadraticCurveTo(56, 4, 63, 21 - br);
    g.closePath();
    paint(g, vg(g, -6, 22, '#7a6a9a', '#4a3e6a'));
    seg(g, 38, 18 - br, 62, 18 - br, 2.6, '#c8a860');
    circ(g, 62 + tip * 1.5, 2 - br, 2.4); g.fillStyle = '#ffe080'; g.fill();
    oval(g, 66, 58, 5, 4.4); paint(g, '#ecd0b0', 2);
    end(g);
  }

  /* ---------- 地形物件 ---------- */

  /* 楼梯：上楼是透出暖光的石拱门，下楼是冒冷雾的地洞 */
  function stairs(g, x, y, s, t, up) {
    begin(g, x, y, s);
    if (up) {
      g.beginPath(); g.moveTo(14, 94); g.lineTo(14, 36); g.arc(50, 36, 36, Math.PI, 0); g.lineTo(86, 94); g.closePath();
      paint(g, vg(g, 0, 94, '#8a7a66', '#5a4c3e'));
      g.beginPath(); g.moveTo(24, 92); g.lineTo(24, 38); g.arc(50, 38, 26, Math.PI, 0); g.lineTo(76, 92); g.closePath();
      g.fillStyle = vg(g, 12, 92, '#fff0c0', '#f0b050', '#7a4a20'); g.fill();
      g.save(); g.clip();
      for (var i = 0; i < 5; i++) {
        var sy = 88 - i * 11, w = 52 - i * 6;
        rrect(g, 50 - w / 2, sy - 9, w, 10, 1); paint(g, vg(g, sy - 9, sy + 1, '#a8906a', '#6a5038'), 1.8);
        seg(g, 50 - w / 2 + 2, sy - 8, 50 + w / 2 - 2, sy - 8, 1.2, 'rgba(255,240,200,0.6)');
      }
      var ra = 0.25 + 0.15 * Math.sin(t * 2);
      for (var r = 0; r < 3; r++) {
        var rx = 34 + r * 16 + Math.sin(t * 0.7 + r) * 3;
        poly(g, [rx - 3, 10, rx + 3, 10, rx + 10, 92, rx - 10, 92]);
        g.fillStyle = 'rgba(255,240,200,' + (ra * (0.5 + 0.5 * Math.sin(t * 1.3 + r * 2))) + ')'; g.fill();
      }
      g.restore();
      g.beginPath(); g.moveTo(24, 92); g.lineTo(24, 38); g.arc(50, 38, 26, Math.PI, 0); g.lineTo(76, 92); ink(g, 2.6);
      [[18, 50], [18, 72], [82, 50], [82, 72], [26, 14], [74, 14], [50, 4]].forEach(function (p) {
        seg(g, p[0] - 3, p[1], p[0] + 3, p[1], 1.4, 'rgba(0,0,0,0.35)');
      });
      for (var c = 0; c < 2; c++) {
        var p = ((t * 0.8) + c * 0.5) % 1;
        var ay = 66 - p * 44;
        g.save(); g.globalAlpha = Math.sin(p * Math.PI);
        g.beginPath(); g.moveTo(41, ay + 7); g.lineTo(50, ay - 2); g.lineTo(59, ay + 7);
        ink(g, 6.4); g.beginPath(); g.moveTo(41, ay + 7); g.lineTo(50, ay - 2); g.lineTo(59, ay + 7); ink(g, 3.4, '#ffe9a8');
        g.restore();
      }
    } else {
      oval(g, 50, 56, 40, 34); paint(g, vg(g, 22, 90, '#6a6070', '#3a3440'));
      oval(g, 50, 58, 32, 27); g.fillStyle = '#07070d'; g.fill();
      g.save(); oval(g, 50, 58, 32, 27); g.clip();
      for (var j = 0; j < 4; j++) {
        var yy = 40 + j * 10, ww = 50 - j * 9;
        rrect(g, 50 - ww / 2, yy, ww, 8, 1); paint(g, 'rgb(' + (92 - j * 18) + ',' + (88 - j * 18) + ',' + (104 - j * 18) + ')', 1.6);
      }
      for (var m = 0; m < 3; m++) {
        var q = ((t * 0.35) + m / 3) % 1;
        oval(g, 50 + Math.sin(m * 2 + t) * 12, 80 - q * 30, 16 + q * 10, 5 + q * 3);
        g.fillStyle = 'rgba(140,180,255,' + (0.22 * Math.sin(q * Math.PI)) + ')'; g.fill();
      }
      g.restore();
      oval(g, 50, 58, 32, 27); ink(g, 2.6);
      for (var c2 = 0; c2 < 2; c2++) {
        var p2 = ((t * 0.8) + c2 * 0.5) % 1;
        var ay2 = 26 + p2 * 40;
        g.save(); g.globalAlpha = Math.sin(p2 * Math.PI);
        g.beginPath(); g.moveTo(41, ay2 - 7); g.lineTo(50, ay2 + 2); g.lineTo(59, ay2 - 7);
        ink(g, 6.4); g.beginPath(); g.moveTo(41, ay2 - 7); g.lineTo(50, ay2 + 2); g.lineTo(59, ay2 - 7); ink(g, 3.4, '#a8c8ff');
        g.restore();
      }
    }
    end(g);
  }

  /* 塔顶灯芯：石座上的铜盆，大火焰与旋转的光芒 */
  function goal(g, x, y, s, t) {
    begin(g, x, y, s);
    g.save(); g.translate(50, 40); g.rotate(t * 0.4);
    for (var r = 0; r < 10; r++) {
      g.rotate(TAU / 10);
      poly(g, [-4, 12, 4, 12, 0, 50]); g.fillStyle = 'rgba(255,210,110,' + (0.18 + 0.08 * Math.sin(t * 2 + r)) + ')'; g.fill();
    }
    g.restore();
    glow(g, 50, 40, 50, '#ffb040', 0.55 + 0.15 * Math.sin(t * 5));
    shadow(g, 50, 90, 26);
    poly(g, [32, 90, 68, 90, 62, 74, 38, 74]); paint(g, vg(g, 74, 90, '#8a7a66', '#4a3e32'));
    rrect(g, 44, 58, 12, 17, 2); paint(g, metal(g, 44, 56, '#b08a3a'));
    g.beginPath(); g.moveTo(26, 50); g.lineTo(74, 50); g.quadraticCurveTo(70, 64, 50, 64); g.quadraticCurveTo(30, 64, 26, 50); g.closePath();
    paint(g, metal(g, 26, 74, '#c8a050'));
    oval(g, 50, 50, 24, 4); paint(g, '#3a2010', 2);
    var f1 = Math.sin(t * 13) * 2.5, f2 = Math.sin(t * 9 + 1) * 2;
    var flame = function (w, h, c, dx) {
      g.beginPath();
      g.moveTo(50 - w, 50);
      g.bezierCurveTo(50 - w * 1.1, 50 - h * 0.5, 50 - w * 0.2 + dx, 50 - h * 0.7, 50 + dx, 50 - h);
      g.bezierCurveTo(50 + w * 0.5 + dx, 50 - h * 0.6, 50 + w * 1.1, 50 - h * 0.45, 50 + w, 50);
      g.closePath(); g.fillStyle = c; g.fill();
    };
    flame(20, 48, '#ff6a1a', f1);
    flame(14, 36, '#ffa030', f2);
    flame(8, 24, '#ffe070', f1 * 0.5);
    flame(4, 12, '#fffbe8', 0);
    for (var i = 0; i < 6; i++) {
      var q = (t * 0.7 + i / 6) % 1;
      spark(g, 50 + Math.sin(i * 2.3 + t * 2) * 16, 40 - q * 40, 2.4, '#ffd060', 1 - q);
    }
    end(g);
  }

  /* ---------- 界面物品 ---------- */

  var ITEMS = {
    hp: function (g, t) {
      var b = Math.max(0, Math.sin(t * 6)); b = b * b;
      var k = 1 + 0.08 * b;
      g.save(); g.translate(50, 54); g.scale(k, k);
      var heart = function () {
        g.beginPath();
        g.moveTo(0, 32);
        g.bezierCurveTo(-44, 4, -30, -36, 0, -14);
        g.bezierCurveTo(30, -36, 44, 4, 0, 32);
        g.closePath();
      };
      heart(); paint(g, sph(g, -6, -8, 40, '#e8443a'), 5);
      g.save(); heart(); g.clip();
      var sw = ((t * 0.6) % 1.6) - 0.3;
      poly(g, [-50 + sw * 100, -40, -36 + sw * 100, -40, -66 + sw * 100, 40, -80 + sw * 100, 40]);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fill();
      g.restore();
      hl(g, -16, -10, 6, 10, -0.6, 0.6);
      g.restore();
    },
    atk: function (g, t) {
      g.save(); g.translate(50, 50); g.rotate(-Math.PI / 4);
      var blade = function () { poly(g, [0, -46, 9, -34, 9, 14, -9, 14, -9, -34]); };
      blade(); paint(g, hg(g, -9, 9, '#c8ced8', '#ffffff', '#8a94a4'), 5);
      seg(g, 0, -40, 0, 12, 2, 'rgba(90,100,120,0.6)');
      g.save(); blade(); g.clip();
      var gl = ((t * 0.7) % 1.6) - 0.3;
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(-10, -48 + gl * 70, 20, 5);
      g.restore();
      rrect(g, -22, 14, 44, 8, 3); paint(g, metal(g, -22, 22, '#d8a840'), 5);
      rrect(g, -5, 22, 10, 20, 2); paint(g, '#6a4a2a', 5);
      circ(g, 0, 46, 6); paint(g, sph(g, 0, 46, 6, '#d8a840'), 4);
      g.restore();
    },
    armor: function (g, t) {
      var body = function () {
        g.beginPath();
        g.moveTo(50, 8); g.lineTo(86, 20);
        g.quadraticCurveTo(84, 70, 50, 94);
        g.quadraticCurveTo(16, 70, 14, 20);
        g.closePath();
      };
      body(); paint(g, vg(g, 8, 94, '#a8ccf4', '#4a74b0', '#2a4470'), 5);
      g.save(); body(); g.clip();
      var p = ((t * 0.5) % 1.8) - 0.4;
      poly(g, [p * 100, 0, p * 100 + 16, 0, p * 100 - 24, 100, p * 100 - 40, 100]);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fill();
      g.restore();
      g.beginPath(); g.moveTo(50, 18); g.lineTo(76, 26); g.quadraticCurveTo(74, 66, 50, 84); g.quadraticCurveTo(26, 66, 24, 26); g.closePath();
      ink(g, 3, 'rgba(255,255,255,0.45)');
      limb(g, [50, 30, 50, 70], 5, '#d8b050');
      limb(g, [36, 44, 64, 44], 5, '#d8b050');
    },
    gold: function (g, t) {
      var w = Math.cos(t * 2.5);
      var aw = Math.max(0.12, Math.abs(w));
      oval(g, 50, 52, 36 * aw, 36); paint(g, '#a8761e', 5);
      oval(g, 50 + (w > 0 ? -3 : 3) * aw, 52, 32 * aw, 32); g.fillStyle = sph(g, 50, 52, 32, '#f2c55c'); g.fill();
      if (aw > 0.4) {
        g.save(); g.translate(50, 52); g.scale(aw, 1);
        circ(g, 0, 0, 22); ink(g, 2.4, 'rgba(160,110,30,0.7)');
        g.fillStyle = '#a8761e';
        g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('¥', 0, 2);
        g.restore();
      }
      var sp = (t * 0.8) % 1.5;
      if (sp < 1) spark(g, 70, 26, 10 * Math.sin(sp * Math.PI), '#fffbe0', 1);
    },
    exp: function (g, t) {
      g.save(); g.translate(50, 50); g.rotate(Math.sin(t * 1.2) * 0.25);
      var star = function () {
        g.beginPath();
        for (var i = 0; i < 10; i++) { var r = i % 2 ? 18 : 42; var a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        g.closePath();
      };
      star(); paint(g, sph(g, 0, 0, 40, '#6aaef0'), 5);
      g.restore();
      glow(g, 50, 50, 20, '#e8f4ff', 0.6 + 0.3 * Math.sin(t * 3));
    },
    charm: function (g, t) {
      var a = Math.sin(t * 2) * 0.15;
      g.save(); g.translate(50, 10); g.rotate(a);
      g.beginPath(); g.moveTo(-22, 0); g.quadraticCurveTo(0, 34, 22, 0); ink(g, 7); g.beginPath(); g.moveTo(-22, 0); g.quadraticCurveTo(0, 34, 22, 0); ink(g, 3.6, '#d8a840');
      poly(g, [0, 24, 22, 50, 0, 82, -22, 50]); paint(g, metal(g, -22, 22, '#d8a840'), 5);
      glow(g, 0, 52, 26, '#74d17a', 0.5 + 0.3 * Math.sin(t * 3));
      poly(g, [0, 34, 12, 51, 0, 70, -12, 51]); paint(g, sph(g, -3, 46, 18, '#5ac86a'), 3);
      hl(g, -4, 44, 3, 5, -0.4, 0.7);
      g.restore();
    },
    potion: function (g, t, size) {
      var lv = [0.35, 0.62, 0.92][(size || 1) - 1];
      var r = 28;
      var cy = 60;
      circ(g, 50, cy, r); paint(g, 'rgba(220,235,245,0.25)', 0);
      g.save(); circ(g, 50, cy, r - 2); g.clip();
      var top = cy + r - 2 * r * lv;
      g.beginPath(); g.moveTo(50 - r, cy + r);
      for (var i = 0; i <= 8; i++) g.lineTo(50 - r + i * r / 4, top + Math.sin(t * 4 + i) * 2.4);
      g.lineTo(50 + r, cy + r); g.closePath();
      g.fillStyle = vg(g, top, cy + r, '#ff8a7a', '#a8201a'); g.fill();
      for (var b = 0; b < 3; b++) {
        var q = (t * 0.8 + b * 0.33) % 1;
        circ(g, 50 + (b - 1) * 10, cy + r - q * 2 * r * lv, 2.6);
        g.fillStyle = 'rgba(255,230,220,' + (0.8 - q * 0.6) + ')'; g.fill();
      }
      g.restore();
      rrect(g, 42, 18, 16, 18, 2); paint(g, 'rgba(220,235,245,0.4)', 0);
      circ(g, 50, cy, r); ink(g, 5);
      g.beginPath(); g.moveTo(42, 36); g.lineTo(42, 20); g.moveTo(58, 20); g.lineTo(58, 36); ink(g, 5);
      rrect(g, 39, 8, 22, 12, 3); paint(g, '#9a7050', 4.4);
      hl(g, 37, 50, 4, 9, 0.5, 0.6);
    }
  };
  ITEMS.weapon = ITEMS.atk;

  /* 符文：金框六边形宝石，刻面 + 效果记号 + 掠过的闪光。颜色按类别 */
  var RUNE_COL = { atk: '#e05a4a', def: '#4a8fe0', hp: '#4ab86a' };
  var RUNE_MARK = {
    atkPct: function (g) { poly(g, [0, -16, 12, 0, 4, 0, 4, 14, -4, 14, -4, 0, -12, 0]); },
    pen: function (g) { poly(g, [-16, -3, 6, -3, 6, -10, 18, 0, 6, 10, 6, 3, -16, 3]); },
    flatPen: function (g) { poly(g, [0, -18, 7, 12, 0, 7, -7, 12]); },
    trueDmg: function (g) { g.beginPath(); for (var i = 0; i < 8; i++) { var r = i % 2 ? 6 : 17; var a = i * Math.PI / 4; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); },
    armorPct: function (g) { g.beginPath(); g.moveTo(0, -15); g.lineTo(12, -8); g.quadraticCurveTo(11, 10, 0, 16); g.quadraticCurveTo(-11, 10, -12, -8); g.closePath(); },
    reduce: function (g) { poly(g, [0, 16, 12, 0, 4, 0, 4, -14, -4, -14, -4, 0, -12, 0]); },
    block: function (g) { g.beginPath(); for (var i = 0; i < 3; i++) g.rect(-14, -13 + i * 10, 28, 6); },
    hpPct: function (g) { g.beginPath(); g.moveTo(0, 14); g.bezierCurveTo(-20, 0, -12, -16, 0, -6); g.bezierCurveTo(12, -16, 20, 0, 0, 14); g.closePath(); },
    hpFlat: function (g) { poly(g, [-4, -15, 4, -15, 4, -4, 15, -4, 15, 4, 4, 4, 4, 15, -4, 15, -4, 4, -15, 4, -15, -4, -4, -4]); },
    regen: function (g) { g.beginPath(); g.ellipse(0, -2, 7, 15, 0.6, 0, TAU); g.rect(-1.5, 0, 3, 16); }
  };

  function hexPath(g, r) {
    g.beginPath();
    for (var i = 0; i < 6; i++) { var a = Math.PI / 6 + i * TAU / 6; g.lineTo(50 + Math.cos(a) * r, 50 + Math.sin(a) * r); }
    g.closePath();
  }

  function runeGem(g, t, ph, r) {
    var col = RUNE_COL[r.cat] || '#c8a050';
    glow(g, 50, 50, 50, col, 0.35 + 0.2 * Math.sin(t * 3 + ph));
    hexPath(g, 44); paint(g, metal(g, 6, 94, '#d8a840'), 5);
    hexPath(g, 34); g.fillStyle = shade(col, -0.3); g.fill();
    for (var i = 0; i < 6; i++) {
      var a1 = Math.PI / 6 + i * TAU / 6, a2 = a1 + TAU / 6;
      poly(g, [50, 50, 50 + Math.cos(a1) * 34, 50 + Math.sin(a1) * 34, 50 + Math.cos(a2) * 34, 50 + Math.sin(a2) * 34]);
      g.fillStyle = shade(col, [0.35, 0.15, -0.2, -0.4, -0.15, 0.2][i]); g.fill();
    }
    hexPath(g, 34); ink(g, 3);
    g.save(); g.translate(50, 50);
    (RUNE_MARK[r.stat] || RUNE_MARK.trueDmg)(g);
    g.lineWidth = 5; g.strokeStyle = shade(col, -0.6); g.stroke();
    g.fillStyle = 'rgba(255,250,235,' + (0.82 + 0.18 * Math.sin(t * 3 + ph)) + ')'; g.fill();
    g.restore();
    g.save(); hexPath(g, 34); g.clip();
    var sw = ((t * 0.5 + ph * 0.3) % 1.8) - 0.4;
    poly(g, [sw * 100, 0, sw * 100 + 12, 0, sw * 100 - 28, 100, sw * 100 - 40, 100]);
    g.fillStyle = 'rgba(255,255,255,0.4)'; g.fill();
    g.restore();
  }

  /* ---------- 怪物表 ---------- */

  function v(f, kind) { return function (g, t, ph, c, o) { f(g, t, ph, c, o, kind); }; }

  var MONSTERS = {
    a: v(slime, 'moss'), c: v(slime, 'mud'), e: bat, f: beetle,
    i: v(golem, 'crack'), j: spider, k: v(golem, 'moss'), m: guardian,
    n: worm, p: v(ghost, 'ink'), q: blades, s: book,
    t: quill, u: candle, v: scroll, w: librarian,
    x: v(ghost, 'dust'), z: bell, A: pendulum, C: gear,
    E: knight, F: v(ghost, 'phantom'), I: v(golem, 'clock'), J: keeper
  };
  var BOSSES = { m: 1, w: 1, J: 1 };

  /* 精英：脚下旋转的金色符环 + 上升的星光 */
  function eliteAura(g, t) {
    g.save(); g.translate(50, 87); g.scale(1, 0.3);
    g.rotate(t * 0.8);
    g.setLineDash([10, 7]);
    circ(g, 0, 0, 40); ink(g, 4, 'rgba(242,197,92,' + (0.55 + 0.25 * Math.sin(t * 4)) + ')');
    g.setLineDash([]);
    g.restore();
    oval(g, 50, 87, 36, 10); g.fillStyle = 'rgba(242,197,92,0.12)'; g.fill();
    for (var i = 0; i < 3; i++) {
      var q = (t * 0.6 + i / 3) % 1;
      spark(g, 20 + i * 30, 86 - q * 60, 3, '#ffe08a', 1 - q);
    }
  }

  function begin(g, x, y, s) {
    g.save();
    g.translate(x, y);
    g.scale(s / 100, s / 100);
    g.lineJoin = 'round';
    g.lineCap = 'round';
  }
  function end(g) { g.restore(); }

  /* 画一只怪：id 是名录编号；opts = { elite, look }；ph 相位 */
  function monster(g, id, x, y, s, t, ph, col, opts) {
    var f = MONSTERS[id];
    if (!f) return false;
    opts = opts || {};
    begin(g, x, y, s);
    if (BOSSES[id]) {
      var bs = opts.icon ? 0.84 : 1.12;
      g.translate(50, opts.icon ? 96 : 92); g.scale(bs, bs); g.translate(-50, -92);
    }
    if (opts.elite) eliteAura(g, t + (ph || 0));
    f(g, t, ph || 0, col, opts);
    end(g);
    return true;
  }

  function rune(g, x, y, s, t, ph, r) {
    begin(g, x, y, s);
    runeGem(g, t, ph || 0, r);
    end(g);
  }

  function item(g, kind, x, y, s, t, arg) {
    if (!ITEMS[kind]) return false;
    begin(g, x, y, s);
    ITEMS[kind](g, t, arg);
    end(g);
    return true;
  }

  /* ---------- 界面图标：会动的小画布 ---------- */

  var icons = [];
  var loop = 0;

  /* kind：怪物编号 / 'hero' / 'guide' / ITEMS 的键 / 'rune:<编号>' / 'potion:1-3' */
  function drawKind(g, kind, s, t, opt) {
    var M = window.MapGen && window.MapGen.species;
    var D = window.MT_DATA;
    if (M && M[kind]) {
      var type = D.types[M[kind].type];
      monster(g, kind, 0, 0, s, t, opt.ph || 0, M[kind].color, { elite: type.rank === 'elite', icon: true });
    } else if (kind === 'hero') hero(g, 0, 0, s, t, 'down', { gear: true });
    else if (kind === 'guide') guide(g, 0, 0, s, t);
    else if (kind.indexOf('rune:') === 0) rune(g, 0, 0, s, t, opt.ph || 0, D.runes[kind.slice(5)]);
    else if (kind.indexOf('potion:') === 0) item(g, 'potion', 0, 0, s, t, +kind.slice(7));
    else item(g, kind, 0, 0, s, t);
  }

  function icon(kind, size, opt) {
    opt = opt || {};
    var c = document.createElement('canvas');
    var dpr = Math.min(3, window.devicePixelRatio || 1);
    c.width = Math.round(size * dpr);
    c.height = Math.round(size * dpr);
    c.style.width = size + 'px';
    c.style.height = size + 'px';
    c.className = 'sprite-icon';
    var entry = { c: c, g: c.getContext('2d'), kind: kind, size: size, dpr: dpr, opt: opt };
    if (opt.ph === undefined) opt.ph = Math.random() * 3;
    paintIcon(entry, now());
    icons.push(entry);
    startLoop();
    return c;
  }

  function now() { return (window.performance ? performance.now() : Date.now()) / 1000; }

  function paintIcon(e, t) {
    e.g.setTransform(e.dpr, 0, 0, e.dpr, 0, 0);
    e.g.clearRect(0, 0, e.size, e.size);
    drawKind(e.g, e.kind, e.size, t, e.opt);
  }

  var lastIcon = 0;
  function startLoop() {
    if (loop) return;
    var step = function () {
      loop = 0;
      var t = now();
      if (t - lastIcon > 1 / 30) {
        lastIcon = t;
        icons = icons.filter(function (e) { return e.c.isConnected; });
        icons.forEach(function (e) { paintIcon(e, t); });
      }
      if (icons.length) loop = window.requestAnimationFrame(step);
    };
    loop = window.requestAnimationFrame(step);
  }

  window.Sprites = {
    monster: monster,
    isBoss: function (id) { return !!BOSSES[id]; },
    hero: hero,
    guide: guide,
    stairs: stairs,
    goal: goal,
    rune: rune,
    item: item,
    icon: icon,
    now: now,
    util: { shade: shade, mix: mix, rgba: rgba, glow: glow, spark: spark }
  };
})();
