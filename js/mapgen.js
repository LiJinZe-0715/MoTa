/* js/mapgen.js —— 楼层规格、入口层、三种模板、校验与怪物数值（DESIGN 第 5、9 章）。纯函数，只读 MT_DATA。 */
(function () {
  'use strict';

  var D = window.MT_DATA;
  var N = D.size;
  var MAX_SALT = 200;
  var STEPS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  /* ---------- 基础 ---------- */

  /* 32 位 FNV-1a */
  function hash32(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function k(x, y) { return x + ',' + y; }

  /* 名录索引：编号 → 种类（带所属区域序号） */
  var SPECIES = {};
  D.regions.forEach(function (region, ri) {
    region.species.forEach(function (s) {
      SPECIES[s.id] = { id: s.id, name: s.name, glyph: s.glyph, color: s.color, type: s.type, region: ri };
    });
  });

  function rankOf(id) { return D.types[SPECIES[id].type].rank; }

  /* ---------- 怪物数值（5.1） ---------- */

  /* 5.1 标准玩家攻击：正常进度下，打 L 级怪时主角大约有这么多攻击。怪物的攻击、生命都按它定 */
  function standard(lv) {
    var t = D.monster.ref.table;
    return t[Math.max(1, Math.min(lv, t.length - 1))];
  }

  function monsterStats(id, n) {
    var sp = SPECIES[id];
    var type = D.types[sp.type];
    var M = D.monster;
    var rank = M.rank[type.rank];
    var bias = M.bias[type.bias];
    var lv = Math.ceil(n / 2) + (type.rank === 'boss' ? M.bossLvBonus : 0);
    var h = hash32(n + ':' + id);
    var v = M.vary.base + (h % M.vary.span) / 100;
    var va = M.atk.vary.base + (Math.floor(h / M.vary.span) % M.atk.vary.span) / 100;
    var S = standard(lv);
    var atk = S * M.atk.ratio;
    var armor = M.armorPerLv * lv;
    var hp = S * M.hp.ratio;
    var gold = M.gold.base * Math.pow(M.gold.growth, lv - 1);
    var exp = M.exp.base * Math.pow(M.exp.growth, lv - 1);
    /* 全部取整十（护甲可以是 0，其余至少 10） */
    var R = M.round || 1;
    var rd = function (x, min) { return Math.max(min, Math.round(x / R) * R); };
    /* 生命按「标准玩家要打几下」定：先扣掉怪物自己护甲的减伤，所以重甲怪也是同样的下数 */
    var armorV = rd(armor * v * bias.armor * rank.armor, 0);
    hp = Math.max(hp * (1 - armorV / (armorV + D.armorK)) * v * rank.hp, D.hero.hpMax * (M.hp.floorPct || 0) / 100);
    return {
      id: id, name: sp.name, glyph: sp.glyph, color: sp.color,
      typeName: type.name, elite: type.rank === 'elite', boss: type.rank === 'boss', drop: type.drop,
      lv: lv, v: v,
      atk: rd(atk * va * bias.atk * rank.atk, R),
      armor: armorV,
      hp: rd(hp, R),
      gold: rd(gold * rank.reward, R),
      exp: rd(exp * rank.reward, R)
    };
  }

  /* ---------- 楼层规格（9.3、9.7、9.8） ---------- */

  var TEMPLATE_NAME = { entry: '入口层', rooms: '九宫格', snake: '蛇形走廊', maze: '迷宫' };

  function templateOf(n) {
    if (n === 0) return 'entry';
    if (n % 10 === 0) return 'rooms';
    return ['rooms', 'snake', 'maze'][(n - 1) % 3];
  }

  function regionOf(n) {
    if (n === 0) return 0;
    for (var i = 0; i < D.regions.length; i++) {
      if (n >= D.regions[i].from && n <= D.regions[i].to) return i;
    }
    throw new Error('层号不属于任何区域：' + n);
  }

  function parseCounts(text) {
    var counts = {};
    text.split(/\s+/).forEach(function (part) {
      if (!part) return;
      var m = /^([A-Za-z])(\d+)$/.exec(part);
      if (!m || !SPECIES[m[1]]) throw new Error('认不出的怪物串：' + part);
      counts[m[1]] = (counts[m[1]] || 0) + parseInt(m[2], 10);
    });
    return counts;
  }

  function regionTypeId(ri, type) {
    var list = D.regions[ri].species;
    for (var i = 0; i < list.length; i++) if (list[i].type === type) return list[i].id;
    throw new Error(D.regions[ri].name + ' 没有「' + type + '」类怪物');
  }

  function floorSpec(n) {
    if (n === 0) {
      return {
        n: 0, name: D.entry.name, region: 0, lv: 0, template: 'entry',
        rawCounts: {}, counts: {}, pool: [], guardIds: {}, boss: null, top: false
      };
    }
    var row = D.floors[n - 1];
    var ri = regionOf(n);
    var region = D.regions[ri];
    var raw = parseCounts(row[1]);
    Object.keys(raw).forEach(function (id) {
      if (SPECIES[id].region !== ri || SPECIES[id].type === 'boss') throw new Error('F' + n + ' 怪物不属于本区域：' + id);
    });
    var pool = [];
    var elites = 0;
    var bossId = null;
    region.species.forEach(function (s) {
      if (s.type === 'boss') { bossId = s.id; return; }
      for (var i = 0; i < (raw[s.id] || 0); i++) {
        var id = s.id;
        if (D.types[s.type].rank === 'elite') {
          if (elites >= D.monster.elitePerFloor) id = regionTypeId(ri, D.types[s.type].plain);
          else elites++;
        }
        pool.push(id);
      }
    });
    var counts = {};
    pool.forEach(function (id) { counts[id] = (counts[id] || 0) + 1; });
    var guardIds = {};
    Object.keys(D.guardTypes).forEach(function (lvl) { guardIds[lvl] = regionTypeId(ri, D.guardTypes[lvl]); });
    return {
      n: n, name: row[0], region: ri, lv: Math.ceil(n / 2), template: templateOf(n),
      rawCounts: raw, counts: counts, pool: pool, guardIds: guardIds,
      boss: n % 10 === 0 ? { id: bossId } : null,
      top: n === D.floors.length
    };
  }

  /* ---------- 朝向与固定位置（奇数层朝向） ---------- */

  var ENTRY = [1, 11];
  var EXIT = { rooms: [11, 1], snake: [1, 1], maze: [11, 1] };
  var BOSS = [11, 2];
  var EXIT_WALL = [10, 1];
  var ROOM = [1, 5, 9];
  var ROOM_PATH = [
    [1, 10], [2, 10], [2, 9], [2, 7], [2, 6], [3, 6], [5, 6], [6, 6], [6, 5],
    [6, 3], [6, 2], [7, 2], [9, 2], [10, 2], [11, 2]
  ];
  var ROOM_MAIN_GATES = [[2, 8], [4, 6], [6, 4], [8, 2]];
  var SNAKE_FIRST_GATE = [11, 10];

  function rot(n, p) { return n % 2 === 0 ? [N - 1 - p[0], N - 1 - p[1]] : [p[0], p[1]]; }

  function findIn(rows, ch) {
    for (var y = 0; y < rows.length; y++) {
      var x = rows[y].indexOf(ch);
      if (x >= 0) return [x, y];
    }
    return null;
  }

  function positions(spec) {
    if (spec.template === 'entry') {
      return { entry: findIn(D.entry.map, '@'), exit: findIn(D.entry.map, '>'), guide: findIn(D.entry.map, 'G'), boss: null };
    }
    var n = spec.n;
    return {
      entry: rot(n, ENTRY),
      exit: rot(n, EXIT[spec.template]),
      boss: spec.boss ? rot(n, BOSS) : null
    };
  }

  /* ---------- 生成工具 ---------- */

  function blank() {
    var g = [];
    for (var y = 0; y < N; y++) {
      g.push([]);
      for (var x = 0; x < N; x++) g[y].push('#');
    }
    return g;
  }

  function hasher(spec, salt) {
    return function (tag) { return hash32(spec.n + '/' + salt + ':' + tag); };
  }

  function shuffled(list, H, tag) {
    return list.map(function (p, i) { return { p: p, h: H(tag + ':' + i) }; })
      .sort(function (a, b) { return a.h - b.h; })
      .map(function (o) { return o.p; });
  }

  /* 守卫：在格子上放对应等级的怪，并记下来供校验 */
  function guard(g, spec, guards, p, lvl) {
    g[p[1]][p[0]] = spec.guardIds[lvl];
    guards.push({ x: p[0], y: p[1], lvl: lvl, id: spec.guardIds[lvl] });
  }

  function placePool(g, cells, spec, H) {
    if (spec.pool.length > cells.length) throw new Error('F' + spec.n + ' 怪物多于候选格');
    shuffled(cells, H, 'slot').slice(0, spec.pool.length).forEach(function (p, i) {
      if (g[p[1]][p[0]] !== '.') throw new Error('F' + spec.n + ' 怪物落在非空格');
      g[p[1]][p[0]] = spec.pool[i];
    });
  }

  function setStairs(g, spec) {
    g[ENTRY[1]][ENTRY[0]] = '<';
    var ex = EXIT[spec.template];
    g[ex[1]][ex[0]] = spec.top ? '*' : '>';
  }

  /* ---------- 模板：九宫格（9.4） ---------- */

  function genRooms(spec, H) {
    var g = blank();
    var guards = [];
    ROOM.forEach(function (rx) {
      ROOM.forEach(function (ry) {
        for (var dy = 0; dy < 3; dy++) for (var dx = 0; dx < 3; dx++) g[ry + dy][rx + dx] = '.';
      });
    });
    g[EXIT_WALL[1]][EXIT_WALL[0]] = '#';   /* 护梯墙：出口只能从首领位进入 */
    var main = {};
    ROOM_MAIN_GATES.forEach(function (p) { main[k(p[0], p[1])] = true; });
    var gates = [];
    for (var ry = 0; ry < 3; ry++) for (var rx = 0; rx < 2; rx++) gates.push([ROOM[rx] + 3, ROOM[ry] + 1]);
    for (var cx = 0; cx < 3; cx++) for (var cy = 0; cy < 2; cy++) gates.push([ROOM[cx] + 1, ROOM[cy] + 3]);
    var others = gates.filter(function (p) {
      if (main[k(p[0], p[1])]) { guard(g, spec, guards, p, 1); return false; }
      return true;
    });
    var levels = [1, 1, 1, 1, 1, 2, 2, 3];
    shuffled(others, H, 'gate').forEach(function (p, i) { guard(g, spec, guards, p, levels[i]); });
    setStairs(g, spec);
    var path = {};
    ROOM_PATH.forEach(function (p) { path[k(p[0], p[1])] = true; });
    var cells = [];
    ROOM.forEach(function (ry2) {
      ROOM.forEach(function (rx2) {
        for (var dy = 0; dy < 3; dy++) {
          for (var dx = 0; dx < 3; dx++) {
            var x = rx2 + dx, y = ry2 + dy;
            if (g[y][x] === '.' && !path[k(x, y)]) cells.push([x, y]);
          }
        }
      });
    });
    placePool(g, cells, spec, H);
    if (spec.boss) g[BOSS[1]][BOSS[0]] = spec.boss.id;
    return { g: g, guards: guards };
  }

  /* ---------- 模板：蛇形走廊（9.5） ---------- */

  function snakePath() {
    var path = [];
    var rows = [11, 9, 7, 5, 3, 1];
    rows.forEach(function (y, i) {
      var ltr = i % 2 === 0;
      for (var s = 0; s < 11; s++) path.push({ x: ltr ? 1 + s : 11 - s, y: y, gap: false });
      if (i < rows.length - 1) path.push({ x: ltr ? 11 : 1, y: y - 1, gap: true });
    });
    return path;
  }

  function genSnake(spec, H) {
    var g = blank();
    var guards = [];
    var path = snakePath();
    path.forEach(function (c) { g[c.y][c.x] = '.'; });
    var gaps = path.filter(function (c) { return c.gap; });
    var second = 1 + H('snake2') % (gaps.length - 1);
    gaps.forEach(function (c, i) { guard(g, spec, guards, [c.x, c.y], i === second ? 2 : 1); });
    setStairs(g, spec);
    var cells = [];
    path.forEach(function (c, i) {
      if (i >= 4 && i < path.length - 2 && !c.gap) cells.push([c.x, c.y]);
    });
    placePool(g, cells, spec, H);
    return { g: g, guards: guards };
  }

  /* ---------- 模板：迷宫（9.6） ---------- */

  function genMaze(spec, H) {
    var g = blank();
    var guards = [];
    var x, y;
    for (y = 1; y < N; y += 2) for (x = 1; x < N; x += 2) g[y][x] = '.';
    var visited = {};
    var start = [ENTRY[0], ENTRY[1]];
    visited[k(start[0], start[1])] = true;
    var stack = [start];
    var count = 1;
    while (stack.length) {
      var cur = stack[stack.length - 1];
      var nbrs = STEPS4.map(function (d) { return [cur[0] + 2 * d[0], cur[1] + 2 * d[1]]; })
        .filter(function (p) { return p[0] >= 1 && p[1] >= 1 && p[0] < N - 1 && p[1] < N - 1 && !visited[k(p[0], p[1])]; });
      if (!nbrs.length) { stack.pop(); continue; }
      var nx = nbrs[H('maze:' + count) % nbrs.length];
      g[(cur[1] + nx[1]) / 2][(cur[0] + nx[0]) / 2] = '.';
      visited[k(nx[0], nx[1])] = true;
      count++;
      stack.push(nx);
    }
    var exit = EXIT.maze;
    var prev = {};
    prev[k(start[0], start[1])] = null;
    var q = [start];
    while (q.length) {
      var p = q.shift();
      STEPS4.forEach(function (d) {
        var px = p[0] + d[0], py = p[1] + d[1];
        if (g[py][px] !== '.' || k(px, py) in prev) return;
        prev[k(px, py)] = p;
        q.push([px, py]);
      });
    }
    var sol = {};
    var solList = [];
    for (var c = exit; c; c = prev[k(c[0], c[1])]) { sol[k(c[0], c[1])] = true; solList.unshift(c); }
    function isPassage(pp) { return (pp[0] % 2) + (pp[1] % 2) === 1; }
    shuffled(solList.filter(isPassage), H, 'mgate').slice(0, 3).forEach(function (pp) { guard(g, spec, guards, pp, 1); });
    var branch = [];
    for (y = 1; y < N - 1; y++) {
      for (x = 1; x < N - 1; x++) {
        if (g[y][x] !== '.' || sol[k(x, y)] || !isPassage([x, y])) continue;
        var touches = STEPS4.some(function (d) { return sol[k(x + d[0], y + d[1])]; });
        if (touches) branch.push([x, y]);
      }
    }
    shuffled(branch, H, 'bgate').slice(0, 3).forEach(function (pp, i) { guard(g, spec, guards, pp, i + 1); });
    setStairs(g, spec);
    var cells = [];
    for (y = 1; y < N - 1; y++) {
      for (x = 1; x < N - 1; x++) {
        if (g[y][x] !== '.') continue;
        if (Math.abs(x - start[0]) + Math.abs(y - start[1]) <= 1) continue;
        cells.push([x, y]);
      }
    }
    placePool(g, cells, spec, H);
    return { g: g, guards: guards };
  }

  var GENERATORS = { rooms: genRooms, snake: genSnake, maze: genMaze };

  function orient(g, n) {
    var rows = g.map(function (r) { return r.join(''); });
    if (n % 2 === 1) return rows;
    return rows.slice().reverse().map(function (r) { return r.split('').reverse().join(''); });
  }

  /* ---------- 校验（13 章第 1 项） ---------- */

  var LEGAL = { '#': 1, '.': 1, '<': 1, '>': 1, '*': 1 };

  function connected(rows, from) {
    var total = 0, got = 0, seen = {};
    rows.forEach(function (r) { for (var i = 0; i < r.length; i++) if (r.charAt(i) !== '#') total++; });
    var q = [from];
    seen[k(from[0], from[1])] = true;
    while (q.length) {
      var p = q.shift();
      got++;
      STEPS4.forEach(function (d) {
        var x = p[0] + d[0], y = p[1] + d[1];
        var c = (rows[y] || '').charAt(x);
        if (!c || c === '#' || seen[k(x, y)]) return;
        seen[k(x, y)] = true;
        q.push([x, y]);
      });
    }
    return total - got;
  }

  function verifyEntry(rows) {
    var errs = [];
    if (rows.join('\n') !== D.entry.map.join('\n')) errs.push('入口层与 9.2 不一致');
    if (connected(rows, findIn(rows, '@'))) errs.push('入口层有走不到的格子');
    return errs;
  }

  function verify(rows, spec, guards) {
    if (spec.template === 'entry') return verifyEntry(rows);
    var errs = [];
    var n = spec.n;
    var pos = positions(spec);
    function at(p) { return (rows[p[1]] || '').charAt(p[0]); }
    if (rows.length !== N) return ['行数不对'];
    var mons = {}, elites = 0;
    var x, y, ch;
    for (y = 0; y < N; y++) {
      if (rows[y].length !== N) return ['第 ' + y + ' 行宽度不对'];
      for (x = 0; x < N; x++) {
        ch = rows[y].charAt(x);
        if (!LEGAL[ch] && !SPECIES[ch]) errs.push('非法字符 ' + ch + ' @' + x + ',' + y);
        if (SPECIES[ch]) {
          mons[ch] = (mons[ch] || 0) + 1;
          if (rankOf(ch) === 'elite') elites++;
        }
        if ((x === 0 || y === 0 || x === N - 1 || y === N - 1) && ch !== '#') errs.push('外墙破损 ' + x + ',' + y);
      }
    }
    if (at(pos.entry) !== '<') errs.push('入口不对');
    if (at(pos.exit) !== (spec.top ? '*' : '>')) errs.push('出口不对');

    /* 守卫位：数量、等级、站的怪 */
    guards = guards || [];
    var gl = { 1: 0, 2: 0, 3: 0 };
    var guardAt = {};
    guards.forEach(function (gd) {
      gl[gd.lvl]++;
      guardAt[k(gd.x, gd.y)] = true;
      if (at([gd.x, gd.y]) !== spec.guardIds[gd.lvl]) errs.push('守卫位 ' + gd.x + ',' + gd.y + ' 站的不是 ' + gd.lvl + ' 级守卫');
      mons[gd.id]--;
    });
    if (spec.template === 'rooms') {
      if (gl[1] !== 9 || gl[2] !== 2 || gl[3] !== 1) errs.push('九宫格守卫位 ' + JSON.stringify(gl));
      ROOM_MAIN_GATES.forEach(function (p) {
        var r = rot(n, p);
        if (!guardAt[k(r[0], r[1])] || at(r) !== spec.guardIds[1]) errs.push('主路口不是一级守卫 ' + p);
      });
      ROOM_PATH.forEach(function (p) {
        if (spec.boss && p[0] === BOSS[0] && p[1] === BOSS[1]) return;
        if (at(rot(n, p)) !== '.') errs.push('主路被占 ' + p);
      });
      /* 出口只有一个相邻的非墙格，就是首领位 */
      var open = STEPS4.filter(function (d) { return at([pos.exit[0] + d[0], pos.exit[1] + d[1]]) !== '#'; });
      if (open.length !== 1) errs.push('出口有 ' + open.length + ' 个入口');
    } else if (spec.template === 'snake') {
      if (gl[1] !== 4 || gl[2] !== 1 || gl[3] !== 0) errs.push('蛇形守卫位 ' + JSON.stringify(gl));
      var fg = rot(n, SNAKE_FIRST_GATE);
      if (!guardAt[k(fg[0], fg[1])] || at(fg) !== spec.guardIds[1]) errs.push('蛇形第一个守卫不是一级');
    } else if (spec.template === 'maze') {
      var total = gl[1] + gl[2] + gl[3];
      if (total < 3 || total > 6) errs.push('迷宫守卫位 ' + total);
    }
    /* 扣掉守卫后，其余怪物应与规格一致 */
    if (spec.boss) mons[spec.boss.id] = (mons[spec.boss.id] || 0) - 1;
    Object.keys(mons).forEach(function (id) {
      if ((mons[id] || 0) !== (spec.counts[id] || 0)) errs.push(id + ' 只数 ' + mons[id] + '≠' + (spec.counts[id] || 0));
    });
    Object.keys(spec.counts).forEach(function (id) {
      if (!(id in mons)) errs.push(id + ' 缺失');
    });
    if (elites > D.monster.elitePerFloor) errs.push('精英 ' + elites + ' 只');
    if (spec.boss && at(pos.boss) !== spec.boss.id) errs.push('首领不在位');
    var lost = connected(rows, pos.entry);
    if (lost) errs.push('有 ' + lost + ' 格从入口走不到');
    return errs;
  }

  /* ---------- 生成一层：不合格就换盐重来 ---------- */

  function build(spec) {
    if (spec.template === 'entry') return { rows: D.entry.map.slice(), salt: 0, guards: [] };
    var last = [];
    for (var salt = 0; salt < MAX_SALT; salt++) {
      var out;
      try {
        out = GENERATORS[spec.template](spec, hasher(spec, salt));
      } catch (e) {
        last = [e.message];
        continue;
      }
      var rows = orient(out.g, spec.n);
      var guards = out.guards.map(function (gd) {
        var p = rot(spec.n, [gd.x, gd.y]);
        return { x: p[0], y: p[1], lvl: gd.lvl, id: gd.id };
      });
      var errs = verify(rows, spec, guards);
      if (!errs.length) return { rows: rows, salt: salt, guards: guards };
      last = errs;
    }
    throw new Error('F' + spec.n + ' 换了 ' + MAX_SALT + ' 次盐仍不合格：' + last.join('；'));
  }

  function buildTower() {
    var out = [];
    for (var n = 0; n <= D.floors.length; n++) {
      var spec = floorSpec(n);
      var r = build(spec);
      out.push({
        n: n, name: spec.name, region: spec.region, lv: spec.lv, template: spec.template,
        templateName: TEMPLATE_NAME[spec.template], boss: spec.boss,
        rows: r.rows, salt: r.salt, guards: r.guards, spec: spec
      });
    }
    return out;
  }

  window.MapGen = {
    N: N,
    hash32: hash32,
    species: SPECIES,
    monsterStats: monsterStats,
    standard: standard,
    templateOf: templateOf,
    templateName: TEMPLATE_NAME,
    floorSpec: floorSpec,
    positions: positions,
    build: build,
    verify: verify,
    buildTower: buildTower
  };
})();
