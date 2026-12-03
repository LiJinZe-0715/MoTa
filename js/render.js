/* js/render.js —— 地图画布。
 * 分层：区域主题的地面与墙（缓存）→ 墙上装饰（火把 / 烛台 / 齿轮）→ 楼梯、怪物、主角（js/sprites.js）
 *      → 战斗特效 → 灯光遮罩 → 预计损失 → 飘字 → 转场。
 * 动作动画：走路补间、撞墙回弹、攻击突进 + 斩击 + 怪物闪白碎裂 + 金币迸出、升级光柱、换层淡入与层名横幅、屏幕震动。 */
(function () {
  'use strict';

  var D = window.MT_DATA;
  var Game = window.Game;
  var S = window.Sprites;
  var U = S.util;
  var Species = window.MapGen.species;
  var N = D.size;
  var TAU = Math.PI * 2;
  var DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

  var canvas = null, ctx = null;
  var cell = 40, dpr = 1, size = 520;
  var raf = 0, last = 0;
  var infos = null, hpNow = 0;

  /* 缓存层 */
  var bg = null, bgKey = '', deco = [];
  var light = null, lctx = null;
  var off = null, octx = null;

  /* 动画状态 */
  var heroAnim = null;   /* { kind: move / attack / bump, fx, fy, tx, ty, t0, dur } */
  var parity = 0;        /* 左右脚交替 */
  var fx = [];           /* 特效 */
  var floats = [];       /* 飘字 */
  var shake = null;      /* { t0, dur, amp } */
  var lastFloor = -1;

  function now() { return S.now(); }

  /* ---------- 初始化 ---------- */

  function init(el) {
    canvas = el;
    ctx = canvas.getContext('2d');
    light = document.createElement('canvas');
    lctx = light.getContext('2d');
    off = document.createElement('canvas');
    octx = off.getContext('2d');
    resize();
    startLoop();
  }

  function resize() {
    if (!canvas) return;
    var rect = canvas.getBoundingClientRect();
    size = Math.max(130, Math.floor(rect.width));
    dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    light.width = canvas.width;
    light.height = canvas.height;
    cell = size / N;
    off.width = Math.ceil(cell * 2 * dpr);
    off.height = Math.ceil(cell * 2 * dpr);
    bgKey = '';
    paint();
  }

  /* ---------- 确定性随机 ---------- */

  var hashFloor = 0;
  function hash(x, y, k) {
    var h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 7, 668265263) ^ Math.imul(k + 13 + hashFloor * 31, 1103515245);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function pick(arr, r) { return arr[Math.min(arr.length - 1, Math.floor(r * arr.length))]; }

  /* ---------- 区域主题 ---------- */

  var THEMES = [
    { /* 塔基 / 入口：石板地、粗石墙、火把 */
      floor: ['#4c443a', '#473f36', '#51483d', '#443c33'], seam: '#231d17',
      top: '#241e19', top2: '#211b16', front: '#2e2620', brick: '#5e5043', deco: 'torch'
    },
    { /* 禁书库：木地板、书架墙、烛台 */
      floor: ['#5c4129', '#573d26', '#62462d', '#513a24'], seam: '#24170c',
      top: '#26190f', top2: '#22160d', front: '#2a1a0e', brick: '#3a2614', deco: 'candle',
      books: ['#9a3434', '#34608a', '#4a7434', '#9a7424', '#643a7a', '#b08a4a', '#7a3a22', '#347474']
    },
    { /* 钟楼：石砖地镶铜钉、红砖墙 + 铜管、齿轮 */
      floor: ['#43474d', '#3f434a', '#484c52', '#3b3f45'], seam: '#17191c',
      top: '#22222a', top2: '#1f1f26', front: '#3a2420', brick: '#74402f', deco: 'gear'
    }
  ];

  function themeOf(f) {
    var info = Game.floorInfo(f);
    return info.index === 0 ? 0 : info.region;
  }

  function isWall(x, y) { return Game.tile(x, y) === '#'; }

  /* ---------- 地面与墙（画进缓存） ---------- */

  function floorTile(g, th, ti, px, py, c, x, y) {
    var r1 = hash(x, y, 1), r2 = hash(x, y, 2), r3 = hash(x, y, 3);
    var T = THEMES[th];
    g.fillStyle = pick(T.floor, r1);
    g.fillRect(px, py, c, c);
    if (ti === 1) {
      /* 木地板：三条横板，接缝错开 */
      var ph = c / 3;
      for (var i = 0; i < 3; i++) {
        var yy = py + i * ph;
        g.fillStyle = pick(T.floor, hash(x, y, 10 + i));
        g.fillRect(px, yy, c, ph);
        g.fillStyle = 'rgba(255,220,170,0.05)';
        g.fillRect(px, yy + ph * 0.35, c, Math.max(1, ph * 0.08));
        g.fillStyle = T.seam;
        g.fillRect(px, yy + ph - Math.max(1, c * 0.025), c, Math.max(1, c * 0.025));
        var sx = px + c * (0.2 + 0.6 * hash(x, y, 20 + i));
        g.fillRect(sx, yy, Math.max(1, c * 0.025), ph);
        g.fillStyle = 'rgba(0,0,0,0.35)';
        g.fillRect(sx + c * 0.06, yy + ph * 0.45, Math.max(1, c * 0.03), Math.max(1, c * 0.03));
      }
      if (r3 < 0.05) {
        g.save(); g.translate(px + c * 0.5, py + c * 0.5); g.rotate(r2 * 2 - 1);
        g.fillStyle = 'rgba(230,215,180,0.55)'; g.fillRect(-c * 0.16, -c * 0.12, c * 0.32, c * 0.24);
        g.fillStyle = 'rgba(80,60,40,0.4)';
        for (var l = 0; l < 3; l++) g.fillRect(-c * 0.12, -c * 0.07 + l * c * 0.06, c * 0.22, Math.max(1, c * 0.015));
        g.restore();
      }
      return;
    }
    /* 石板（塔基）/ 石砖（钟楼） */
    var lw = Math.max(1, c * 0.03);
    if (ti === 0 && r2 < 0.5) {
      g.fillStyle = pick(T.floor, hash(x, y, 4));
      if (r2 < 0.25) g.fillRect(px, py, c * 0.5, c); else g.fillRect(px, py, c, c * 0.5);
      g.fillStyle = T.seam;
      if (r2 < 0.25) g.fillRect(px + c * 0.5 - lw / 2, py, lw, c); else g.fillRect(px, py + c * 0.5 - lw / 2, c, lw);
    }
    g.fillStyle = 'rgba(255,240,220,0.05)';
    g.fillRect(px, py, c, lw); g.fillRect(px, py, lw, c);
    g.fillStyle = T.seam;
    g.fillRect(px, py + c - lw, c, lw); g.fillRect(px + c - lw, py, lw, c);
    if (ti === 2) {
      g.strokeStyle = 'rgba(170,130,60,0.18)'; g.lineWidth = Math.max(1, c * 0.02);
      g.strokeRect(px + c * 0.12, py + c * 0.12, c * 0.76, c * 0.76);
      g.fillStyle = 'rgba(190,150,70,0.5)';
      [[0.12, 0.12], [0.88, 0.12], [0.12, 0.88], [0.88, 0.88]].forEach(function (p) {
        g.beginPath(); g.arc(px + c * p[0], py + c * p[1], Math.max(0.8, c * 0.025), 0, TAU); g.fill();
      });
      if (r3 < 0.1) {
        g.strokeStyle = 'rgba(190,150,70,0.2)';
        g.beginPath(); g.arc(px + c / 2, py + c / 2, c * 0.22, 0, TAU); g.stroke();
        g.beginPath(); g.arc(px + c / 2, py + c / 2, c * 0.08, 0, TAU); g.stroke();
      }
      return;
    }
    if (r3 < 0.14) {
      g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = Math.max(1, c * 0.02);
      g.beginPath();
      g.moveTo(px + c * (0.2 + r1 * 0.3), py + c * 0.2);
      g.lineTo(px + c * (0.4 + r2 * 0.2), py + c * 0.45);
      g.lineTo(px + c * (0.3 + r3 * 2), py + c * 0.7);
      g.stroke();
    }
    if (r1 > 0.9) {
      g.fillStyle = 'rgba(90,130,60,0.35)';
      g.beginPath(); g.ellipse(px + c * (0.2 + r2 * 0.6), py + c * 0.85, c * 0.14, c * 0.06, 0, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(px + c * (0.15 + r2 * 0.6), py + c * 0.8, c * 0.07, c * 0.04, 0, 0, TAU); g.fill();
    }
    if (r2 > 0.82) {
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.beginPath(); g.arc(px + c * (0.3 + r3 * 0.4), py + c * (0.3 + r1 * 0.4), Math.max(1, c * 0.035), 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,240,220,0.08)';
      g.beginPath(); g.arc(px + c * (0.3 + r3 * 0.4) - 1, py + c * (0.3 + r1 * 0.4) - 1, Math.max(0.6, c * 0.02), 0, TAU); g.fill();
    }
  }

  function wallTile(g, th, ti, px, py, c, x, y) {
    var T = THEMES[th];
    var below = !isWall(x, y + 1) && y + 1 < N;
    var fh = below ? c * 0.46 : 0;
    var th2 = c - fh;
    var lw = Math.max(1, c * 0.03);
    /* 顶面 */
    g.fillStyle = hash(x, y, 5) < 0.5 ? T.top : T.top2;
    g.fillRect(px, py, c, th2);
    if (ti === 1) {
      g.fillStyle = 'rgba(0,0,0,0.25)';
      for (var gl = 0; gl < 3; gl++) g.fillRect(px, py + th2 * (0.2 + gl * 0.3), c, Math.max(1, c * 0.02));
    } else {
      g.fillStyle = 'rgba(0,0,0,0.3)';
      var sx = px + c * (0.3 + hash(x, y, 6) * 0.4);
      g.fillRect(sx, py, lw, th2 * 0.5);
      g.fillRect(px, py + th2 * 0.5, c, lw);
      g.fillRect(px + c * (0.15 + hash(x, y, 7) * 0.3), py + th2 * 0.5, lw, th2 * 0.5);
      g.fillStyle = 'rgba(255,240,220,0.06)';
      g.fillRect(px, py, c, lw);
    }
    if (ti === 2) {
      g.fillStyle = 'rgba(170,130,60,0.4)';
      if (below) g.fillRect(px, py + th2 - lw * 1.5, c, lw * 1.5);
    }
    /* 顶面与地面相邻的边：亮边 */
    g.fillStyle = 'rgba(255,235,200,0.12)';
    if (y > 0 && !isWall(x, y - 1)) g.fillRect(px, py, c, lw);
    if (x > 0 && !isWall(x - 1, y)) g.fillRect(px, py, lw, th2);
    if (x < N - 1 && !isWall(x + 1, y)) g.fillRect(px + c - lw, py, lw, th2);
    if (!below) return;
    /* 正面 */
    var fy = py + th2;
    g.fillStyle = T.front;
    g.fillRect(px, fy, c, fh);
    if (ti === 1) {
      /* 书架：两层书 */
      var shelfH = fh / 2;
      for (var s = 0; s < 2; s++) {
        var sy = fy + s * shelfH;
        var bx = px + c * 0.04;
        var k = 0;
        while (bx < px + c * 0.94) {
          var bw = c * (0.07 + hash(x, y, 30 + s * 10 + k) * 0.07);
          var bh = shelfH * (0.62 + hash(x, y, 50 + s * 10 + k) * 0.3);
          if (bx + bw > px + c * 0.96) bw = px + c * 0.96 - bx;
          var lean = hash(x, y, 70 + k) < 0.08;
          g.fillStyle = pick(T.books, hash(x, y, 90 + s * 10 + k));
          if (lean) {
            g.save(); g.translate(bx, sy + shelfH - c * 0.04); g.rotate(-0.25);
            g.fillRect(0, -bh, bw, bh);
            g.restore();
          } else {
            g.fillRect(bx, sy + shelfH - c * 0.04 - bh, bw, bh);
            g.fillStyle = 'rgba(255,220,140,0.35)';
            g.fillRect(bx, sy + shelfH - c * 0.04 - bh * 0.8, bw, Math.max(1, c * 0.015));
            g.fillStyle = 'rgba(0,0,0,0.25)';
            g.fillRect(bx + bw - Math.max(1, bw * 0.25), sy + shelfH - c * 0.04 - bh, Math.max(1, bw * 0.25), bh);
          }
          bx += bw + Math.max(0.5, c * 0.006);
          k++;
        }
        g.fillStyle = '#5a3a22';
        g.fillRect(px, sy + shelfH - c * 0.045, c, c * 0.045);
        g.fillStyle = 'rgba(255,220,170,0.15)';
        g.fillRect(px, sy + shelfH - c * 0.045, c, Math.max(1, c * 0.012));
      }
      g.fillStyle = '#4a3020';
      g.fillRect(px, fy, Math.max(1, c * 0.04), fh);
      g.fillRect(px + c - Math.max(1, c * 0.04), fy, Math.max(1, c * 0.04), fh);
    } else {
      /* 砖：三行，错缝 */
      var rows = 3, rh = fh / rows;
      for (var r = 0; r < rows; r++) {
        var ry = fy + r * rh;
        var off2 = (r + x) % 2 ? 0 : 0.5;
        for (var b = -1; b < 2; b++) {
          var bx0 = px + (b + off2) * c * 0.5;
          var bx1 = Math.max(px, bx0), bx2 = Math.min(px + c, bx0 + c * 0.5);
          if (bx2 <= bx1) continue;
          g.fillStyle = U.shade(T.brick, (hash(x * 3 + b, y * 5 + r, 8) - 0.5) * 0.3);
          g.fillRect(bx1 + lw * 0.5, ry + lw * 0.5, bx2 - bx1 - lw, rh - lw);
          g.fillStyle = 'rgba(255,230,200,0.07)';
          g.fillRect(bx1 + lw * 0.5, ry + lw * 0.5, bx2 - bx1 - lw, Math.max(1, lw * 0.6));
        }
      }
      if (ti === 2) {
        var pyy = fy + fh * 0.55;
        g.fillStyle = '#6a4a20'; g.fillRect(px, pyy - c * 0.05, c, c * 0.1);
        g.fillStyle = '#c09040'; g.fillRect(px, pyy - c * 0.05, c, c * 0.035);
        if (hash(x, y, 9) < 0.5) {
          g.fillStyle = '#8a6a2a'; g.fillRect(px + c * 0.4, pyy - c * 0.07, c * 0.1, c * 0.14);
        }
      }
      if (ti === 0 && hash(x, y, 11) < 0.3) {
        g.fillStyle = 'rgba(90,140,60,0.75)';
        var mx = px + c * hash(x, y, 12) * 0.6;
        g.beginPath(); g.ellipse(mx + c * 0.15, fy, c * 0.16, c * 0.05, 0, 0, TAU); g.fill();
        g.fillRect(mx + c * 0.1, fy, Math.max(1, c * 0.03), fh * 0.4);
      }
    }
    /* 正面底部：阴影 + 与地面的分界线 */
    var gr = g.createLinearGradient(0, fy, 0, fy + fh);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.fillStyle = gr; g.fillRect(px, fy, c, fh);
    g.fillStyle = 'rgba(0,0,0,0.6)';
    g.fillRect(px, py + c - lw, c, lw);
    if (ti !== 1 && th2 > 0) { g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(px, fy, c, lw); }
  }

  function buildBg() {
    var st = Game.state();
    var key = st.floor + ':' + canvas.width;
    if (key === bgKey && bg) return;
    bgKey = key;
    hashFloor = st.floor;
    if (!bg) bg = document.createElement('canvas');
    bg.width = canvas.width;
    bg.height = canvas.height;
    var g = bg.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var th = themeOf(st.floor);
    deco = [];
    var x, y;
    for (y = 0; y < N; y++) {
      for (x = 0; x < N; x++) {
        if (!isWall(x, y)) floorTile(g, th, th, x * cell, y * cell, cell, x, y);
      }
    }
    /* 墙在地面上投下的阴影 */
    for (y = 0; y < N; y++) {
      for (x = 0; x < N; x++) {
        if (isWall(x, y)) continue;
        var px = x * cell, py = y * cell, gr;
        if (y > 0 && isWall(x, y - 1)) {
          gr = g.createLinearGradient(0, py, 0, py + cell * 0.4);
          gr.addColorStop(0, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = gr; g.fillRect(px, py, cell, cell * 0.4);
        }
        if (x > 0 && isWall(x - 1, y)) {
          gr = g.createLinearGradient(px, 0, px + cell * 0.2, 0);
          gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = gr; g.fillRect(px, py, cell * 0.2, cell);
        }
        if (x < N - 1 && isWall(x + 1, y)) {
          gr = g.createLinearGradient(px + cell, 0, px + cell * 0.8, 0);
          gr.addColorStop(0, 'rgba(0,0,0,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = gr; g.fillRect(px + cell * 0.8, py, cell * 0.2, cell);
        }
      }
    }
    for (y = 0; y < N; y++) {
      for (x = 0; x < N; x++) {
        if (!isWall(x, y)) continue;
        wallTile(g, th, th, x * cell, y * cell, cell, x, y);
        var front = y + 1 < N && !isWall(x, y + 1);
        if (front && hash(x, y, 40) < 0.14) {
          var near = deco.some(function (d) { return Math.abs(d.x - x) + Math.abs(d.y - y) < 3; });
          if (!near) deco.push({ x: x, y: y, kind: THEMES[th].deco, ph: hash(x, y, 41) * 5 });
        }
      }
    }
  }

  /* ---------- 墙上装饰（每帧） ---------- */

  function drawDeco(t) {
    var c = cell;
    deco.forEach(function (d) {
      var cx = d.x * c + c / 2, fy = d.y * c + c * 0.54 + c * 0.23;
      if (d.kind === 'torch' || d.kind === 'candle') {
        var fl = Math.sin((t + d.ph) * 13) * 0.5 + Math.sin((t + d.ph) * 7.7) * 0.5;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        U.glow(ctx, cx, fy - c * 0.12, c * (1.1 + 0.08 * fl), '#ff9a3a', 0.22);
        ctx.restore();
        if (d.kind === 'torch') {
          ctx.fillStyle = '#2a201a';
          ctx.fillRect(cx - c * 0.05, fy - c * 0.05, c * 0.1, c * 0.2);
          ctx.fillStyle = '#5a4030';
          ctx.fillRect(cx - c * 0.09, fy - c * 0.08, c * 0.18, c * 0.06);
        } else {
          ctx.fillStyle = '#c8a050';
          ctx.fillRect(cx - c * 0.1, fy + c * 0.1, c * 0.2, c * 0.03);
          ctx.fillStyle = '#efe4cc';
          ctx.fillRect(cx - c * 0.035, fy - c * 0.04, c * 0.07, c * 0.14);
        }
        var fx0 = cx + fl * c * 0.015, top = fy - c * (0.26 + 0.03 * fl);
        ctx.fillStyle = '#ff7a1a';
        ctx.beginPath();
        ctx.moveTo(cx - c * 0.07, fy - c * 0.06);
        ctx.quadraticCurveTo(cx - c * 0.07, fy - c * 0.18, fx0, top);
        ctx.quadraticCurveTo(cx + c * 0.07, fy - c * 0.18, cx + c * 0.07, fy - c * 0.06);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffe070';
        ctx.beginPath();
        ctx.moveTo(cx - c * 0.035, fy - c * 0.06);
        ctx.quadraticCurveTo(cx - c * 0.035, fy - c * 0.14, fx0, top + c * 0.07);
        ctx.quadraticCurveTo(cx + c * 0.035, fy - c * 0.14, cx + c * 0.035, fy - c * 0.06);
        ctx.closePath(); ctx.fill();
      } else if (d.kind === 'gear') {
        ctx.save();
        ctx.translate(cx, d.y * c + c * 0.72);
        ctx.rotate((t + d.ph) * (d.x % 2 ? 0.8 : -0.8));
        ctx.fillStyle = '#a07a34';
        ctx.beginPath();
        var teeth = 8, r1 = c * 0.11, r2 = c * 0.15;
        for (var i = 0; i < teeth; i++) {
          var a = i * TAU / teeth, dd = TAU / teeth;
          ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
          ctx.lineTo(Math.cos(a + dd * 0.2) * r2, Math.sin(a + dd * 0.2) * r2);
          ctx.lineTo(Math.cos(a + dd * 0.5) * r2, Math.sin(a + dd * 0.5) * r2);
          ctx.lineTo(Math.cos(a + dd * 0.7) * r1, Math.sin(a + dd * 0.7) * r1);
        }
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#140d09'; ctx.lineWidth = Math.max(1, c * 0.025); ctx.stroke();
        ctx.fillStyle = '#3a2810';
        ctx.beginPath(); ctx.arc(0, 0, c * 0.04, 0, TAU); ctx.fill();
        ctx.restore();
      }
    });
  }

  /* ---------- 主角位置（补间） ---------- */

  function ease(p) { return 1 - (1 - p) * (1 - p); }
  function easeInOut(p) { return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; }

  function heroPos(t, st) {
    var h = st.hero;
    if (!heroAnim) return { x: h.x, y: h.y, walk: null };
    var a = heroAnim;
    var p = (t - a.t0) / a.dur;
    if (p >= 1) { heroAnim = null; return { x: h.x, y: h.y, walk: null }; }
    if (p < 0) p = 0;
    var k;
    if (a.kind === 'move') k = ease(p);
    else if (a.kind === 'attack') {
      if (p < 0.35) k = 0.45 * ease(p / 0.35);
      else if (p < 0.6) k = 0.45 - 0.1 * Math.sin((p - 0.35) / 0.25 * Math.PI);
      else k = 0.45 + 0.55 * easeInOut((p - 0.6) / 0.4);
    } else k = 0.22 * Math.sin(p * Math.PI);
    return {
      x: a.fx + (a.tx - a.fx) * k,
      y: a.fy + (a.ty - a.fy) * k,
      walk: a.kind === 'bump' ? null : (parity * 0.5 + p * 0.5) % 1
    };
  }

  /* ---------- 怪物（含受击闪白） ---------- */

  function lookAt(mx, my, hp) {
    var dx = hp.x - mx, dy = hp.y - my;
    var l = Math.sqrt(dx * dx + dy * dy) || 1;
    return { x: dx / l, y: dy / l };
  }

  /* 把怪物画到离屏画布，叠一层白色闪光，再贴回主画布（可抖动、压扁、淡出） */
  function drawMonsterFx(id, x, y, t, ph, flash, dx, squash, alpha, look) {
    var c = cell;
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.clearRect(0, 0, off.width, off.height);
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    S.monster(octx, id, c * 0.5, c * 0.75, c, t, ph, Species[id].color, { elite: D.types[Species[id].type].rank === 'elite', look: look });
    if (flash > 0) {
      octx.globalCompositeOperation = 'source-atop';
      octx.fillStyle = 'rgba(255,255,255,' + Math.min(1, flash) + ')';
      octx.fillRect(0, 0, c * 2, c * 2);
      octx.globalCompositeOperation = 'source-over';
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    var bx = x * c + c / 2 + dx, by = y * c + c * 0.92;
    ctx.translate(bx, by);
    ctx.scale(1 + squash * 0.5, 1 - squash);
    ctx.drawImage(off, 0, 0, off.width, off.height, -c, -c * 1.67, c * 2, c * 2);
    ctx.restore();
  }

  /* ---------- 特效 ---------- */

  function rand(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

  function makeShards(col, n, seed) {
    var r = rand(seed || 7);
    var out = [];
    for (var i = 0; i < n; i++) {
      var a = -Math.PI * (0.1 + 0.8 * r());
      out.push({
        vx: Math.cos(a) * (1.2 + r() * 1.8), vy: Math.sin(a) * (1.4 + r() * 2.2),
        rot: r() * TAU, vr: (r() - 0.5) * 18, s: 0.05 + r() * 0.07,
        col: i % 3 === 0 ? U.shade(col, 0.35) : i % 3 === 1 ? col : U.shade(col, -0.35)
      });
    }
    return out;
  }

  /* layer：'under' 只画将死的怪物本体（在主角之下），'over' 画其余特效 */
  function drawFx(t, hp, layer) {
    var c = cell;
    if (layer === 'under') fx = fx.filter(function (f) { return t - f.t0 < f.dur; });
    fx.forEach(function (f) {
      var e = t - f.t0;
      if (e < 0) return;
      var cx = f.x * c + c / 2, cy = f.y * c + c / 2;
      var p = e / f.dur;
      if (layer === 'under') {
        if (f.kind !== 'kill') return;
        var h0 = e - f.impact;
        if (h0 < 0.16) {
          var fl = h0 > 0 ? 1 - h0 / 0.16 : 0;
          var dx = h0 > 0 ? Math.sin(h0 * 120) * c * 0.06 * fl : 0;
          var al = h0 > 0.08 ? 1 - (h0 - 0.08) / 0.08 : 1;
          drawMonsterFx(f.id, f.x, f.y, t, f.ph, fl * 0.9, dx, h0 > 0 ? 0.18 * fl : 0, al, lookAt(f.x, f.y, hp));
        }
        return;
      }
      if (f.kind === 'kill') {
        var hit = e - f.impact;
        if (hit > 0) {
          var q = hit;
          /* 冲击环 */
          if (q < 0.3) {
            ctx.strokeStyle = 'rgba(255,240,200,' + (1 - q / 0.3) + ')';
            ctx.lineWidth = c * 0.07 * (1 - q / 0.3);
            ctx.beginPath(); ctx.arc(cx, cy, c * (0.2 + q * 2.2), 0, TAU); ctx.stroke();
          }
          /* 碎片 */
          f.shards.forEach(function (s) {
            var a = 1 - q / 0.7;
            if (a <= 0) return;
            var sx = cx + s.vx * q * c, sy = cy + (s.vy * q + 4.5 * q * q) * c;
            ctx.save();
            ctx.globalAlpha = a;
            ctx.translate(sx, sy); ctx.rotate(s.rot + s.vr * q);
            ctx.fillStyle = s.col;
            ctx.strokeStyle = '#140d09'; ctx.lineWidth = Math.max(1, c * 0.025);
            ctx.beginPath();
            ctx.moveTo(0, -s.s * c); ctx.lineTo(s.s * c * 0.8, s.s * c * 0.6); ctx.lineTo(-s.s * c * 0.7, s.s * c * 0.5);
            ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.restore();
          });
          /* 魂火上升 */
          if (q < 0.8) {
            var sa = 1 - q / 0.8;
            U.glow(ctx, cx + Math.sin(q * 9) * c * 0.06, cy - q * c * 0.9, c * 0.28, f.boss ? '#ffb040' : '#c8d8ff', 0.6 * sa);
          }
        }
      } else if (f.kind === 'slash') {
        var base = Math.atan2(f.dy, f.dx);
        var sp = Math.min(1, p * 1.6);
        var a0 = base - Math.PI / 2 - 0.6, a1 = a0 + (Math.PI + 1.2) * ease(sp);
        var alpha = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4;
        ctx.save();
        ctx.translate(cx - f.dx * c * 0.15, cy - f.dy * c * 0.15);
        ctx.lineCap = 'round';
        ctx.shadowColor = '#fff0c0'; ctx.shadowBlur = c * 0.3;
        ctx.strokeStyle = 'rgba(255,250,235,' + alpha + ')';
        ctx.lineWidth = c * 0.12;
        ctx.beginPath(); ctx.arc(0, 0, c * 0.42, Math.max(a0, a1 - 1.6), a1); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,' + alpha + ')';
        ctx.lineWidth = c * 0.04;
        ctx.beginPath(); ctx.arc(0, 0, c * 0.42, Math.max(a0, a1 - 1.2), a1); ctx.stroke();
        ctx.restore();
        if (p > 0.15 && p < 0.7) {
          var k = (p - 0.15) / 0.55;
          for (var r = 0; r < 8; r++) {
            var ra = r * TAU / 8 + 0.3;
            ctx.strokeStyle = 'rgba(255,230,150,' + (1 - k) + ')';
            ctx.lineWidth = Math.max(1, c * 0.04 * (1 - k));
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(ra) * c * (0.1 + k * 0.3), cy + Math.sin(ra) * c * (0.1 + k * 0.3));
            ctx.lineTo(cx + Math.cos(ra) * c * (0.18 + k * 0.55), cy + Math.sin(ra) * c * (0.18 + k * 0.55));
            ctx.stroke();
          }
        }
      } else if (f.kind === 'coins') {
        f.coins.forEach(function (o) {
          var ox = cx + o.vx * e * c, oy = cy + (o.vy * e + 5 * e * e) * c;
          var aa = e < 0.5 ? 1 : 1 - (e - 0.5) / (f.dur - 0.5);
          var w = Math.abs(Math.cos(e * 14 + o.ph));
          ctx.save();
          ctx.globalAlpha = Math.max(0, aa);
          ctx.fillStyle = '#a8761e';
          ctx.beginPath(); ctx.ellipse(ox, oy, c * 0.09 * Math.max(0.2, w), c * 0.09, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#f6cf6a';
          ctx.beginPath(); ctx.ellipse(ox, oy, c * 0.065 * Math.max(0.15, w), c * 0.065, 0, 0, TAU); ctx.fill();
          ctx.restore();
        });
      } else if (f.kind === 'level') {
        var la = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85;
        var bigk = f.big ? 1.6 : 1;
        var gr = ctx.createLinearGradient(0, cy - c * 3 * bigk, 0, cy + c * 0.4);
        gr.addColorStop(0, 'rgba(255,230,140,0)');
        gr.addColorStop(0.7, 'rgba(255,230,140,' + 0.45 * la + ')');
        gr.addColorStop(1, 'rgba(255,250,220,' + 0.7 * la + ')');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = gr;
        var cw = c * 0.7 * bigk * (0.7 + 0.3 * Math.sin(p * Math.PI));
        ctx.fillRect(cx - cw / 2, cy - c * 3 * bigk, cw, c * 3.4 * bigk);
        ctx.restore();
        for (var i = 0; i < 2; i++) {
          var rp = (p * 1.6 - i * 0.25);
          if (rp < 0 || rp > 1) continue;
          ctx.strokeStyle = 'rgba(255,220,120,' + (1 - rp) + ')';
          ctx.lineWidth = c * 0.06 * (1 - rp);
          ctx.beginPath(); ctx.ellipse(cx, cy + c * 0.38, c * (0.2 + rp * 0.9) * bigk, c * (0.07 + rp * 0.3) * bigk, 0, 0, TAU); ctx.stroke();
        }
        for (var s2 = 0; s2 < (f.big ? 16 : 9); s2++) {
          var sq = (p * 1.4 + s2 / 9) % 1;
          U.spark(ctx, cx + Math.sin(s2 * 2.4) * c * 0.45 * bigk, cy + c * 0.3 - sq * c * 1.8 * bigk, c * 0.07, '#fff0b0', la * (1 - sq));
        }
      } else if (f.kind === 'warn') {
        var wa = 1 - p;
        ctx.strokeStyle = 'rgba(255,70,50,' + wa + ')';
        ctx.lineWidth = c * 0.06;
        ctx.beginPath(); ctx.arc(cx, cy, c * (0.35 + 0.15 * Math.sin(p * Math.PI * 3)), 0, TAU); ctx.stroke();
        ctx.font = 'bold ' + Math.round(c * 0.5) + 'px sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = c * 0.08; ctx.strokeStyle = 'rgba(0,0,0,' + wa + ')';
        var wy = cy - c * 0.62 - Math.sin(Math.min(1, p * 4) * Math.PI) * c * 0.1;
        ctx.strokeText('!', cx, wy);
        ctx.fillStyle = 'rgba(255,90,70,' + wa + ')';
        ctx.fillText('!', cx, wy);
      } else if (f.kind === 'sparkle') {
        for (var j = 0; j < 8; j++) {
          var ja = j * TAU / 8 + p * 2;
          U.spark(ctx, cx + Math.cos(ja) * c * (0.25 + p * 0.3), cy + Math.sin(ja) * c * (0.25 + p * 0.3), c * 0.08 * (1 - p), '#fff3c0', 1 - p);
        }
      }
    });
  }

  /* ---------- 灯光 ---------- */

  function drawLight(t, hp, st) {
    var c = cell;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, light.width, light.height);
    lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lctx.fillStyle = 'rgba(6,4,10,0.38)';
    lctx.fillRect(0, 0, size, size);
    lctx.globalCompositeOperation = 'destination-out';
    var hole = function (x, y, r, a) {
      var gr = lctx.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(0,0,0,' + a + ')');
      gr.addColorStop(0.5, 'rgba(0,0,0,' + a * 0.75 + ')');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = gr;
      lctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    var fl = 1 + 0.03 * Math.sin(t * 11) * Math.sin(t * 6.3);
    var hx = hp.x * c + c * 0.5, hy = hp.y * c + c * 0.55;
    hole(hx, hy, c * 7 * fl, 1);
    deco.forEach(function (d) {
      if (d.kind !== 'gear') hole(d.x * c + c / 2, d.y * c + c * 0.7, c * 2.4, 0.85);
    });
    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        var ch = Game.tile(x, y);
        if (ch === '>' || ch === '*') hole(x * c + c / 2, y * c + c / 2, c * (ch === '*' ? 3 : 1.8), 0.9);
        else if (ch === 'G') hole(x * c + c / 2, y * c + c / 2, c * 1.6, 0.8);
      }
    }
    ctx.drawImage(light, 0, 0, light.width, light.height, 0, 0, size, size);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    U.glow(ctx, hx + c * 0.2, hy, c * 2.6 * fl, '#ff9a40', 0.1);
    ctx.restore();
    /* 光里飘的灰尘 */
    for (var i = 0; i < 16; i++) {
      var r1 = hash(i, 3, 99), r2 = hash(i, 5, 98);
      var px = ((r1 * size + t * c * (0.1 + r2 * 0.15)) % size);
      var py = ((r2 * size + Math.sin(t * 0.5 + i) * c * 0.5 - t * c * 0.05 + size * 4) % size);
      var d = Math.sqrt((px - hx) * (px - hx) + (py - hy) * (py - hy)) / (c * 4);
      var a = Math.max(0, 1 - d) * (0.35 + 0.25 * Math.sin(t * 2 + i));
      if (a <= 0.02) continue;
      ctx.fillStyle = 'rgba(255,225,170,' + a + ')';
      ctx.beginPath(); ctx.arc(px, py, Math.max(0.7, c * 0.02), 0, TAU); ctx.fill();
    }
  }

  /* ---------- 预计损失（无底框的描边数字） ---------- */

  function damageLabel(info, hp) {
    if (!info.canHit) return { text: '打不动', color: '#9a8f80' };
    if (!info.canWin) return { text: '-' + info.damage, color: '#ff5a4e' };
    if (info.damage === 0) return { text: '0', color: '#74d17a' };
    return { text: '-' + info.damage, color: info.damage * 3 >= hp ? '#f0a94b' : '#f3e6d0' };
  }

  function drawLabel(px, py, info) {
    var lab = damageLabel(info, hpNow);
    var fs = Math.max(8, Math.round(cell * (lab.text.length > 5 ? 0.2 : 0.23)));
    ctx.font = 'bold ' + fs + 'px ui-monospace,Consolas,monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2.5, fs * 0.32);
    ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.strokeText(lab.text, px + cell / 2, py + cell * 0.99);
    ctx.fillStyle = lab.color;
    ctx.fillText(lab.text, px + cell / 2, py + cell * 0.99);
  }

  /* 头顶等级：普通怪浅色、精英金色、首领红色；首领画得更大，标签也再往上一点 */
  function drawLevel(px, py, info) {
    var text = 'Lv' + info.lv;
    var fs = Math.max(7, Math.round(cell * 0.2));
    var y = py + (info.boss ? -cell * 0.04 : cell * 0.1);
    ctx.font = 'bold ' + fs + 'px ui-monospace,Consolas,monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2.4, fs * 0.34);
    ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.strokeText(text, px + cell / 2, y);
    ctx.fillStyle = info.boss ? '#ff7a6a' : info.elite ? '#ffd36a' : '#cfd8e6';
    ctx.fillText(text, px + cell / 2, y);
  }

  /* ---------- 飘字 ---------- */

  function drawFloats(t) {
    floats = floats.filter(function (f) { return t - f.t0 < f.dur; });
    floats.forEach(function (f) {
      var e = t - f.t0;
      if (e < 0) return;
      var p = e / f.dur;
      var pop = e < 0.12 ? 0.6 + 0.6 * (e / 0.12) : e < 0.22 ? 1.2 - 0.2 * ((e - 0.12) / 0.1) : 1;
      var alpha = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4;
      var fs = Math.round(cell * (f.size || 0.34) * pop);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 ' + fs + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      var fx0 = (f.x + f.dx) * cell + cell / 2;
      var fy0 = f.y * cell + cell * 0.25 - ease(Math.min(1, p * 1.3)) * cell * 0.75 - f.row * cell * 0.34;
      ctx.lineWidth = Math.max(3, fs * 0.28);
      ctx.strokeStyle = 'rgba(10,6,4,0.9)';
      ctx.strokeText(f.text, fx0, fy0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, fx0, fy0);
      ctx.restore();
    });
  }

  /* ---------- 转场：淡入 + 层名横幅 ---------- */

  var banner = null;   /* { text, sub, t0 } */

  function drawTransition(t) {
    fx.forEach(function (f) {
      if (f.kind !== 'fade') return;
      var e = t - f.t0;
      if (e < 0 || e > f.dur) return;
      ctx.fillStyle = 'rgba(4,3,2,' + (1 - ease(e / f.dur)) + ')';
      ctx.fillRect(0, 0, size, size);
    });
    if (!banner) return;
    var e2 = t - banner.t0, dur = 1.8;
    if (e2 > dur) { banner = null; return; }
    if (e2 < 0) return;
    var a = e2 < 0.3 ? e2 / 0.3 : e2 > dur - 0.5 ? (dur - e2) / 0.5 : 1;
    var y = size * 0.42 - (1 - Math.min(1, e2 / 0.3)) * cell * 0.3;
    ctx.save();
    ctx.globalAlpha = a;
    var gr = ctx.createLinearGradient(0, 0, size, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(0.2, 'rgba(0,0,0,0.6)');
    gr.addColorStop(0.8, 'rgba(0,0,0,0.6)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(0, y - cell * 0.85, size, cell * 1.7);
    ctx.fillStyle = 'rgba(240,190,100,0.8)';
    var lw = size * 0.3 * Math.min(1, e2 / 0.4);
    ctx.fillRect(size / 2 - lw, y - cell * 0.85, lw * 2, Math.max(1, cell * 0.03));
    ctx.fillRect(size / 2 - lw, y + cell * 0.82, lw * 2, Math.max(1, cell * 0.03));
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 ' + Math.round(cell * 0.55) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.lineWidth = cell * 0.1; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText(banner.text, size / 2, y - cell * 0.12);
    ctx.fillStyle = '#ffe2a8';
    ctx.fillText(banner.text, size / 2, y - cell * 0.12);
    if (banner.sub) {
      ctx.font = 'bold ' + Math.round(cell * 0.28) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillStyle = 'rgba(240,220,190,0.8)';
      ctx.fillText(banner.sub, size / 2, y + cell * 0.48);
    }
    ctx.restore();
  }

  /* ---------- 一帧 ---------- */

  function computeInfos() {
    infos = {};
    var st = Game.state();
    hpNow = st.hero.hp;
    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        var ch = Game.tile(x, y);
        if (Species[ch] && !infos[ch]) infos[ch] = Game.battle(ch);
      }
    }
  }

  function paint() {
    if (!ctx) return;
    var st = Game.state();
    if (st.floor !== lastFloor) {
      lastFloor = st.floor;
      heroAnim = null;
      fx = fx.filter(function (f) { return f.kind === 'fade' || f.kind === 'level'; });
      infos = null;
    }
    if (!infos) computeInfos();
    buildBg();
    var t = now();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0d0b09';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (shake) {
      var se = t - shake.t0;
      if (se > shake.dur) shake = null;
      else {
        var sa = shake.amp * cell * (1 - se / shake.dur);
        ctx.translate(Math.sin(se * 70) * sa, Math.cos(se * 53) * sa);
      }
    }
    ctx.drawImage(bg, 0, 0, bg.width, bg.height, 0, 0, size, size);
    drawDeco(t);

    var hp = heroPos(t, st);
    var labels = [];
    var x, y, px, py, ch;
    for (y = 0; y < N; y++) {
      for (x = 0; x < N; x++) {
        px = x * cell; py = y * cell;
        ch = Game.tile(x, y);
        if (ch === '>' || ch === '<') S.stairs(ctx, px, py, cell, t, ch === '>');
        else if (ch === '*') S.goal(ctx, px, py, cell, t);
        else if (ch === 'G') S.guide(ctx, px, py, cell, t);
        else if (Species[ch]) {
          var info = infos[ch] || (infos[ch] = Game.battle(ch));
          S.monster(ctx, ch, px, py, cell, t, (x * 7 + y * 13) % 10 * 0.37, Species[ch].color, { elite: info.elite, look: lookAt(x, y, hp) });
          labels.push([px, py, info]);
        }
      }
    }
    drawFx(t, hp, 'under');
    S.hero(ctx, hp.x * cell, hp.y * cell, cell, t, st.hero.dir, { walk: hp.walk, gear: st.hero.gear });
    drawFx(t, hp, 'over');
    drawLight(t, hp, st);
    labels.forEach(function (l) { drawLevel(l[0], l[1], l[2]); drawLabel(l[0], l[1], l[2]); });
    drawFloats(t);
    drawTransition(t);
  }

  function busy(t) {
    return !!(heroAnim || shake || banner || fx.length || floats.length);
  }

  /* 状态变了（走了一步、买了东西……）：重算预估并立即重画 */
  function draw() {
    infos = null;
    paint();
  }

  function startLoop() {
    if (raf) return;
    var step = function () {
      raf = window.requestAnimationFrame(step);
      var t = now();
      if (t - last < (busy(t) ? 1 / 60 : 1 / 30) - 0.002) return;
      last = t;
      paint();
    };
    raf = window.requestAnimationFrame(step);
  }

  /* ---------- 对外：事件 → 动画 ---------- */

  function floatText(x, y, text, color, opt) {
    opt = opt || {};
    var t0 = now() + (opt.delay || 0);
    var row = opt.dx !== undefined ? 0 : floats.filter(function (f) { return f.x === x && f.y === y && Math.abs(f.t0 - t0) < 0.3; }).length;
    floats.push({ x: x, y: y, dx: opt.dx || 0, text: text, color: color || '#fff', t0: t0, dur: opt.dur || 1.1, row: row, size: opt.size });
  }

  function flash(x, y) {
    fx.push({ kind: 'sparkle', x: x, y: y, t0: now(), dur: 0.5 });
  }

  /* events：Game.move / lampStep 返回的事件；before：行动前的 { x, y, floor } */
  function play(events, before) {
    var t = now();
    var st = Game.state();
    var get = function (type) {
      for (var i = 0; i < events.length; i++) if (events[i].type === type) return events[i];
      return null;
    };
    var bat = get('battle'), mv = get('move'), stairs = get('stairs'), blk = get('blocked'), lv = get('levelup'), win = get('win'), talk = get('talk');
    var h = st.hero;
    if (stairs) {
      lastFloor = st.floor;
      heroAnim = null;
      fx = [{ kind: 'fade', t0: t, dur: 0.5 }];
      floats = [];
      var info = Game.floorInfo(st.floor);
      banner = { text: info.n === 0 ? info.name : '第 ' + info.n + ' 层', sub: info.n === 0 ? '' : info.name + (info.boss ? ' · 首领层' : ''), t0: t + 0.1 };
    } else if (bat) {
      var bx = bat.x, by = bat.y;
      var boss = S.isBoss(bat.id);
      var col = Species[bat.id].color;
      heroAnim = { kind: 'attack', fx: before.x, fy: before.y, tx: bx, ty: by, t0: t, dur: 0.36 };
      parity ^= 1;
      fx.push({ kind: 'kill', id: bat.id, x: bx, y: by, t0: t, dur: 1.0, impact: 0.13, ph: (bx * 7 + by * 13) % 10 * 0.37, boss: boss, shards: makeShards(col, boss ? 22 : 12, bx * 31 + by * 17 + 3) });
      fx.push({ kind: 'slash', x: bx, y: by, dx: bx - before.x, dy: by - before.y, t0: t + 0.07, dur: 0.26 });
      var coins = [];
      var r = rand(bx * 13 + by * 7 + 1);
      for (var i = 0; i < (boss ? 9 : 4); i++) coins.push({ vx: (r() - 0.5) * 2.4, vy: -2.2 - r() * 1.6, ph: r() * 6 });
      fx.push({ kind: 'coins', x: bx, y: by, t0: t + 0.2, dur: 0.9, coins: coins });
      if (bat.damage > 0) floatText(bx, by, '-' + bat.damage, '#ff6b5e', { delay: 0.14, size: 0.4, dx: -0.3 });
      if (bat.regen > 0) floatText(bx, by, '+' + bat.regen, '#74d17a', { delay: 0.55, size: 0.32, dx: -0.3 });
      floatText(bx, by, '+' + bat.gold + ' 金', '#ffd36a', { delay: 0.26, size: 0.28, dx: 0.35 });
      floatText(bx, by, '+' + bat.exp + ' 经验', '#8fc4ff', { delay: 0.56, size: 0.24, dx: 0.35 });
      if (boss || bat.damage * 4 >= h.hpMax) shake = { t0: t + 0.13, dur: boss ? 0.45 : 0.25, amp: boss ? 0.12 : 0.06 };
    } else if (mv) {
      heroAnim = { kind: 'move', fx: before.x, fy: before.y, tx: mv.x, ty: mv.y, t0: t, dur: 0.13 };
      parity ^= 1;
    }
    if ((blk || talk) && !stairs && !bat) {
      var d = DIRS[h.dir] || [0, 1];
      heroAnim = { kind: 'bump', fx: h.x, fy: h.y, tx: h.x + d[0], ty: h.y + d[1], t0: t, dur: 0.18 };
      if (blk && blk.x !== undefined) fx.push({ kind: 'warn', x: blk.x, y: blk.y, t0: t + 0.05, dur: 0.6 });
    }
    if (lv) {
      fx.push({ kind: 'level', x: h.x, y: h.y, t0: t + (bat ? 0.35 : 0), dur: 1.3 });
      floatText(h.x, h.y, 'Lv ' + lv.lv + '！', '#ffe08a', { delay: bat ? 0.5 : 0.1, size: 0.42, dur: 1.4 });
    }
    if (win) {
      fx.push({ kind: 'level', big: true, x: h.x, y: h.y, t0: t + 0.1, dur: 2.2 });
      shake = { t0: t, dur: 0.5, amp: 0.08 };
    }
    infos = null;
  }

  function cellAt(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    var sz = rect.width / N;
    var x = Math.floor((clientX - rect.left) / sz);
    var y = Math.floor((clientY - rect.top) / sz);
    if (x < 0 || y < 0 || x >= N || y >= N) return null;
    return { x: x, y: y, size: sz, left: rect.left, top: rect.top };
  }

  window.Render = { init: init, resize: resize, draw: draw, play: play, floatText: floatText, flash: flash, cellAt: cellAt };
})();
