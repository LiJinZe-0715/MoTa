/* js/engine.js —— 《魔塔2》规则与存档（DESIGN 第 3–10 章）。不碰 DOM。 */
(function () {
  'use strict';

  var D = window.MT_DATA;
  var G = window.MapGen;
  var N = D.size;
  var DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  var EQUIPS = D.equips;

  var tower = G.buildTower();          /* 第 0–70 层的初始地图与规格，只读 */
  var FLOOR_COUNT = tower.length;      /* 71 */
  var TOP = FLOOR_COUNT - 1;

  var maps = null;     /* 当前地图：maps[f][y][x]，f 就是层号 */
  var floor = 0;
  var maxFloor = 0;
  var steps = 0;
  var won = false;
  var hero = null;
  var startPos = null;
  var checkpointDue = false;

  /* 调试模式（14 章）：开局生命 0、允许生命为负（不再有「会战死」）、存档另用一套键 */
  var debug = false;
  function saveKey() { return D.saveKey + (debug ? '.debug' : ''); }
  function checkpointKey() { return D.checkpointKey + (debug ? '.debug' : ''); }
  function setDebug(on) {
    debug = !!on;
    resetWorld();
  }

  /* ---------- 工具 ---------- */

  function isInt(v) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v; }
  function isNat(v) { return isInt(v) && v >= 0; }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function own(o, key) { return Object.prototype.hasOwnProperty.call(o, key); }

  function findChar(rows, ch) {
    for (var y = 0; y < rows.length; y++) {
      var x = rows[y].indexOf(ch);
      if (x >= 0) return { x: x, y: y };
    }
    return null;
  }

  function rowsOf(f) { return maps[f].map(function (r) { return r.join(''); }); }

  function ok(message, extra) {
    save();
    var r = { ok: true, message: message };
    if (extra) for (var key in extra) r[key] = extra[key];
    return r;
  }
  function fail(message) { return { ok: false, message: message }; }

  /* ---------- 开局 ---------- */

  function freshHero() {
    var h = D.hero;
    return {
      x: 0, y: 0, dir: 'up',
      hp: debug ? 0 : h.hpMax, gold: h.gold, lv: h.lv, exp: h.exp, points: h.points,
      atkPts: 0, hpPts: 0, gear: false,
      weapon: { quality: 0, enh: 0, runes: [] },
      armor: { quality: 0, enh: 0, runes: [] },
      charm: { quality: 0, enh: 0, runes: [] },
      bag: {}, runeUp: {}
    };
  }

  function resetWorld() {
    maps = tower.map(function (t) { return t.rows.map(function (r) { return r.split(''); }); });
    var p = findChar(tower[0].rows, '@');
    startPos = { x: p.x, y: p.y };
    maps[0][p.y][p.x] = '.';
    floor = 0;
    maxFloor = 0;
    steps = 0;
    won = false;
    checkpointDue = false;
    hero = freshHero();
    hero.x = startPos.x;
    hero.y = startPos.y;
  }

  function newGame() {
    resetWorld();
    try { localStorage.removeItem(checkpointKey()); } catch (e) { /* 忽略 */ }
    save();
  }

  /* ---------- 属性（4.1） ---------- */

  function runeState(id) { return hero.runeUp[id] || { tier: 0, steps: 0 }; }
  function round1(x) { return Math.round(x * 10) / 10; }
  function runeValue(id) { var r = D.runes[id]; return round1(r.base + r.per * runeState(id).steps); }
  function socketed() {
    var all = [];
    EQUIPS.forEach(function (w) { all = all.concat(hero[w].runes); });
    return all;
  }

  function slotOf(id) { return D.runeCats[D.runes[id].cat].slot; }
  function enhanceable(which) { return D.gear[which].step > 0; }

  function runeSum(stat) {
    var sum = 0;
    socketed().forEach(function (id) {
      var r = D.runes[id];
      if (r && r.stat === stat) sum += runeValue(id);
    });
    return sum;
  }

  function gearValue(which) {
    if (!hero.gear) return 0;
    var g = D.gear[which];
    return g.base + g.step * hero[which].enh;
  }

  /* 生命百分比 = 生命加点 × 10% + 生命符文 */
  function hpPctOf() { return hero.hpPts * D.level.pointHpPct + runeSum('hpPct'); }

  function hpMaxOf() {
    return Math.round((D.hero.hpMax + runeSum('hpFlat')) * (1 + hpPctOf() / 100));
  }

  function totals() {
    var atkPct = hero.atkPts * D.level.pointAtkPct + runeSum('atkPct');
    var armorPct = runeSum('armorPct');
    var weaponAtk = gearValue('weapon');
    var armorBase = gearValue('armor');
    var armor = Math.round(armorBase * (1 + armorPct / 100));
    return {
      weaponAtk: weaponAtk, armorBase: armorBase, atkPct: atkPct, armorPct: armorPct,
      atk: Math.round(weaponAtk * (1 + atkPct / 100)),
      armor: armor,
      armorRed: armorRed(armor),
      hpMax: hpMaxOf(),
      hpPct: hpPctOf(),
      hpFlat: runeSum('hpFlat'),
      pen: Math.min(D.caps.pen, runeSum('pen')),
      flatPen: runeSum('flatPen'),
      trueDmg: runeSum('trueDmg'),
      reduce: Math.min(D.caps.reduce, runeSum('reduce')),
      block: runeSum('block'),
      regen: Math.min(D.caps.regen, runeSum('regen'))
    };
  }

  function armorRed(armor) { return armor / (armor + D.armorK); }

  function clampHp() {
    var max = hpMaxOf();
    if (hero.hp > max) hero.hp = max;
  }

  function expNeed(lv) { return D.level.expBase * (lv + 1); }

  /* ---------- 战斗（4.1） ---------- */

  var monsterStats = G.monsterStats;

  function fightCalc(m, t) {
    var effArmor = Math.max(0, m.armor * (1 - (t.pen || 0) / 100) - (t.flatPen || 0));
    var per = (t.atk > 0 ? t.atk * (1 - armorRed(effArmor)) : 0) + (t.atk > 0 ? (t.trueDmg || 0) : 0);
    if (!(per > 0)) return { canHit: false, per: 0, turns: null, damage: null, incoming: null };
    var turns = Math.max(1, Math.ceil(m.hp / per - 1e-9));
    var incoming = Math.max(0, m.atk * (1 - armorRed(t.armor)) * (1 - (t.reduce || 0) / 100) - (t.block || 0));
    /* 双方同时出手：怪物在最后一回合也会打中，损失按完整回合数计 */
    return { canHit: true, per: per, turns: turns, damage: Math.round(turns * incoming), incoming: incoming, effArmor: effArmor };
  }

  /* 再加多少攻击能少打一回合；攻击越高回合越少（单调），二分查找 */
  function nextAtk(m, t, cur) {
    if (!cur.canHit || cur.turns <= 1) return null;
    function good(d) {
      var t2 = {};
      for (var key in t) t2[key] = t[key];
      t2.atk = t.atk + d;
      return fightCalc(m, t2).turns < cur.turns;
    }
    var lo = 1, hi = 1000000;
    if (!good(hi)) return null;
    while (lo < hi) {
      var mid = Math.floor((lo + hi) / 2);
      if (good(mid)) hi = mid; else lo = mid + 1;
    }
    return lo;
  }

  function battle(id, floorIdx) {
    if (!G.species[id]) return null;
    var f = typeof floorIdx === 'number' ? floorIdx : floor;
    var m = monsterStats(id, Math.max(1, f));
    var t = totals();
    var c = fightCalc(m, t);
    m.canHit = c.canHit;
    m.turns = c.turns;
    m.damage = c.damage;
    m.perHit = c.incoming === null ? null : Math.round(c.incoming);
    m.canWin = c.canHit && (debug || c.damage < hero.hp);
    m.nextAtk = nextAtk(m, t, c);
    return m;
  }

  function floorMonsters() {
    var counts = {};
    maps[floor].forEach(function (row) {
      row.forEach(function (ch) { if (G.species[ch]) counts[ch] = (counts[ch] || 0) + 1; });
    });
    var order = [];
    D.regions.forEach(function (r) { r.species.forEach(function (s) { order.push(s.id); }); });
    return Object.keys(counts).sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); })
      .map(function (id) {
        var info = battle(id);
        info.count = counts[id];
        return info;
      });
  }

  /* ---------- 升级与加点（3.3） ---------- */

  function gainExp(amount, events) {
    hero.exp += amount;
    while (hero.exp >= expNeed(hero.lv)) {
      hero.exp -= expNeed(hero.lv);
      hero.lv += 1;
      hero.points += D.level.points;
      /* 升级不回血 */
      events.push({ type: 'levelup', lv: hero.lv, message: '升到 Lv' + hero.lv + '：属性点 +' + D.level.points });
    }
  }

  function allocate(spec) {
    if (won) return fail('已经通关了');
    var a = (spec && spec.atk) || 0, h = (spec && spec.hp) || 0;
    if (!isNat(a) || !isNat(h)) return fail('加点必须是非负整数');
    var sum = a + h;
    if (!sum) return fail('还没有分配点数');
    if (sum > hero.points) return fail('属性点不够');
    var before = hpMaxOf();
    hero.atkPts += a;
    hero.hpPts += h;
    hero.points -= sum;
    var gain = hpMaxOf() - before;
    hero.hp += gain;
    var parts = [];
    if (a) parts.push('攻击 +' + a * D.level.pointAtkPct + '%');
    if (h) parts.push('最大生命 +' + h * D.level.pointHpPct + '%，即 +' + gain + '（生命同时 +' + gain + '）');
    return ok('加点：' + parts.join('，'));
  }

  /* ---------- 移动 ---------- */

  function setTile(x, y, ch) { maps[floor][y][x] = ch; }

  function tile(x, y, f) {
    var fi = typeof f === 'number' ? f : floor;
    if (x < 0 || y < 0 || x >= N || y >= N) return '#';
    return maps[fi][y][x];
  }

  function stepTo(x, y, events) {
    hero.x = x;
    hero.y = y;
    steps++;
    events.push({ type: 'move', x: x, y: y });
  }

  function changeFloor(to, landing) {
    floor = to;
    if (to > maxFloor) {
      maxFloor = to;
      if (D.checkpointFloors.indexOf(to) >= 0) checkpointDue = true;
    }
    hero.x = landing.x;
    hero.y = landing.y;
  }

  function landingOf(f, ch) {
    if (f === 0 && ch === '<') return { x: startPos.x, y: startPos.y };
    return findChar(rowsOf(f), ch);
  }

  function fight(x, y, id, events) {
    var info = battle(id);
    if (!info.canHit) {
      events.push({ type: 'blocked', reason: 'weak', x: x, y: y, message: '手里没有武器，打不了 ' + info.name });
      return;
    }
    if (!info.canWin) {
      events.push({
        type: 'blocked', reason: 'lethal', x: x, y: y,
        message: '现在打 ' + info.name + ' 会战死：需损失 ' + info.damage + ' 生命，现有 ' + hero.hp
      });
      return;
    }
    hero.hp -= info.damage;
    var t = totals();
    var regen = 0;
    if (t.regen > 0) {
      var before = hero.hp;
      hero.hp = Math.min(t.hpMax, hero.hp + Math.round(t.hpMax * t.regen / 100));
      regen = hero.hp - before;
    }
    hero.gold += info.gold;
    setTile(x, y, '.');
    events.push({
      type: 'battle', x: x, y: y, id: id, name: info.name, damage: info.damage, regen: regen, gold: info.gold, exp: info.exp,
      message: '击败 ' + info.name + '（Lv' + info.lv + '），损失 ' + info.damage + ' 生命' + (regen ? '，回春 +' + regen : '') +
        '，得 ' + info.gold + ' 金币、' + info.exp + ' 经验'
    });
    gainExp(info.exp, events);
    stepTo(x, y, events);
  }

  var GUIDE_FIRST = [
    '又一个想登顶的人。',
    '这座塔里没有门，也没有锁，挡路的全是怪。打不过就先去别处练，打得过就一路向上。',
    '拿着这把铁剑、这件铁甲和这枚旧护符。剑决定你的攻击，甲决定你的护甲；护符本身没有力量，但能镶嵌加血的符文。攻击符文插剑，防御符文插甲，加血符文插护符。',
    '每十层有一只首领守着出口，打倒它才能继续往上。去吧，灯芯在第七十层。'
  ];
  var GUIDE_AGAIN = [
    '升级不会回血，掉的血要去商店买回复。加点时可以选攻击，也可以选生命。',
    '护甲越高越难被打疼，但 1000 护甲也只挡一半伤害，再往上收益越来越低。',
    '会战死的怪撞上去不会打起来，先去别处变强。'
  ];

  function talk(events) {
    if (!hero.gear) {
      hero.gear = true;
      if (!debug) hero.hp = hpMaxOf();   /* 调试模式保持开局的 0 生命 */
      events.push({
        type: 'talk', first: true, lines: GUIDE_FIRST,
        message: '引路人给了你 ' + D.gear.weapon.name + '（攻击 ' + D.gear.weapon.base + '）、' + D.gear.armor.name + '（护甲 ' + D.gear.armor.base + '）和 ' + D.gear.charm.name
      });
    } else {
      events.push({ type: 'talk', first: false, lines: [GUIDE_AGAIN[steps % GUIDE_AGAIN.length]], message: '' });
    }
  }

  function move(dir) {
    if (won || !DIRS[dir]) return [];
    hero.dir = dir;
    var events = [];
    var x = hero.x + DIRS[dir][0];
    var y = hero.y + DIRS[dir][1];
    var ch = tile(x, y);

    if (ch === '#') {
      events.push({ type: 'blocked', reason: 'wall' });
    } else if (ch === 'G') {
      talk(events);
    } else if (G.species[ch]) {
      fight(x, y, ch, events);
    } else if (ch === '>') {
      if (floor === 0 && !hero.gear) {
        events.push({ type: 'blocked', reason: 'gear', message: '先去和引路人说话，领了武器和护甲再上楼' });
      } else if (floor >= TOP) {
        events.push({ type: 'blocked', reason: 'wall' });
      } else {
        var from = floor;
        changeFloor(floor + 1, landingOf(floor + 1, '<'));
        steps++;
        events.push({ type: 'stairs', from: from, to: floor, message: '来到 ' + floorName(floor) });
      }
    } else if (ch === '<') {
      var from2 = floor;
      changeFloor(floor - 1, landingOf(floor - 1, '>'));
      steps++;
      events.push({ type: 'stairs', from: from2, to: floor, message: '来到 ' + floorName(floor) });
    } else if (ch === '*') {
      stepTo(x, y, events);
      won = true;
      events.push({ type: 'win', message: '灯芯重燃——你登上了塔顶。' });
    } else {
      stepTo(x, y, events);
    }
    if (events.length && events[0].type !== 'blocked') save();
    if (checkpointDue) {
      checkpointDue = false;
      if (saveCheckpoint()) events.push({ type: 'checkpoint', message: '已在第 ' + floor + ' 层自动存下检查点' });
    }
    return events;
  }

  /* ---------- 引路灯符（10.1） ---------- */

  function lampTo(f) {
    if (won) return [];
    if (!isInt(f) || f < 0 || f > maxFloor) return [{ type: 'blocked', reason: 'lamp', message: '还没去过这一层' }];
    if (f === floor) return [{ type: 'blocked', reason: 'lamp', message: '你已经在这一层了' }];
    var from = floor;
    changeFloor(f, landingOf(f, '<'));
    save();
    return [{ type: 'stairs', from: from, to: f, lamp: true, message: '引路灯符一闪，来到 ' + floorName(f) }];
  }

  function lampStepIssue(dir) {
    if (won) return '已经通关了';
    if (dir === 'up') {
      if (floor >= TOP) return '已经是最高层';
      if (floor + 1 > maxFloor) return '上一层还没去过';
    } else if (dir === 'down') {
      if (floor === 0) return '已经是最底层';
    } else {
      return '方向不对';
    }
    return null;
  }

  function lampStep(dir) {
    var issue = lampStepIssue(dir);
    if (issue) return [{ type: 'blocked', reason: 'lamp', message: issue }];
    var to = floor + (dir === 'up' ? 1 : -1);
    var from = floor;
    changeFloor(to, landingOf(to, dir === 'up' ? '<' : '>'));
    save();
    return [{ type: 'stairs', from: from, to: to, lamp: true, message: '引路灯符一闪，' + (dir === 'up' ? '上到 ' : '下到 ') + floorName(to) }];
  }

  /* ---------- 装备与符文（6、7） ---------- */

  var PER_TIER = D.enhance.perTier;
  function quality(which) { return D.qualities[hero[which].quality]; }
  function tierCap(tier) { return PER_TIER * (tier + 1); }
  /* 价格一律取整十 */
  function round10(x) { return Math.round(x / 10) * 10; }
  function enhPrice(k) { return round10(D.enhance.base * (1 + D.enhance.inc * k)); }
  function equipBreakPrice(which) { return D.breakPrices[hero[which].quality]; }
  function sellPrice(id) { return Math.floor(D.runes[id].price * D.runeUp.sellRate); }

  function runeStepPrice(id) {
    var U = D.runeUp;
    return round10(D.runes[id].price * U.stepRate * (1 + U.stepInc * runeState(id).steps));
  }
  function runeBreakPrice(id) { return D.runes[id].price * D.runeUp.breakMult[runeState(id).tier]; }

  function runeDesc(id, steps) {
    var r = D.runes[id];
    var s = typeof steps === 'number' ? steps : runeState(id).steps;
    return r.fmt.replace('{v}', String(round1(r.base + r.per * s)));
  }

  function needGear() { return hero.gear ? null : fail('还没有装备，先去入口层找引路人'); }

  function socket(which, id) {
    if (won) return fail('已经通关了');
    if (EQUIPS.indexOf(which) < 0) return fail('没有这件装备');
    if (needGear()) return needGear();
    var r = own(D.runes, id) ? D.runes[id] : null;
    if (!r || !(hero.bag[id] > 0)) return fail('背包里没有这种符文');
    if (slotOf(id) !== which) {
      return fail(r.name + ' 是' + D.runeCats[r.cat].name + '类符文，只能插在' + D.gear[slotOf(id)].name + '上');
    }
    var eq = hero[which];
    if (eq.runes.length >= quality(which).slots) return fail(quality(which).slots ? '插槽已满' : '白色装备没有插槽，先突破');
    hero.bag[id]--;
    eq.runes.push(id);
    clampHp();
    return ok(r.name + ' 插入' + D.gear[which].name);
  }

  function unsocket(which, index) {
    if (won) return fail('已经通关了');
    if (EQUIPS.indexOf(which) < 0) return fail('没有这件装备');
    var eq = hero[which];
    if (!isNat(index) || index >= eq.runes.length) return fail('这个插槽是空的');
    var id = eq.runes.splice(index, 1)[0];
    hero.bag[id] = (hero.bag[id] || 0) + 1;
    clampHp();
    return ok(D.runes[id].name + ' 已取下，放回背包');
  }

  function sellRune(id) {
    if (won) return fail('已经通关了');
    if (!own(D.runes, id) || !(hero.bag[id] > 0)) return fail('背包里没有这种符文');
    var price = sellPrice(id);
    hero.bag[id]--;
    hero.gold += price;
    return ok('卖出 ' + D.runes[id].name + '，得 ' + price + ' 金币');
  }

  /* 符文强化（7.2）：按种类，每阶最多 10 次 */
  function upgradeRune(id) {
    if (won) return fail('已经通关了');
    if (!own(D.runes, id) || !hero.runeUp[id]) return fail('还没买过这种符文');
    var st = runeState(id);
    if (st.steps >= tierCap(st.tier)) {
      return fail(st.tier >= D.qualities.length - 1 ? '已强化到顶' : '本阶已强化满 10 次，先突破');
    }
    var price = runeStepPrice(id);
    if (hero.gold < price) return fail('金币不够');
    hero.gold -= price;
    st.steps++;
    clampHp();
    return ok(D.runes[id].name + ' 强化到 ' + st.steps + ' 次：' + runeDesc(id));
  }

  /* 符文突破（7.2） */
  function breakRune(id) {
    if (won) return fail('已经通关了');
    if (!own(D.runes, id) || !hero.runeUp[id]) return fail('还没买过这种符文');
    var st = runeState(id);
    if (st.tier >= D.qualities.length - 1) return fail('已经是最高品质');
    if (st.steps < tierCap(st.tier)) return fail('本阶还没强化满 10 次');
    var price = runeBreakPrice(id);
    if (hero.gold < price) return fail('金币不够');
    hero.gold -= price;
    st.tier++;
    return ok(D.runes[id].name + ' 突破为 ' + D.qualities[st.tier].name);
  }

  /* 装备突破（6.2）：武器、护甲须本品质强化满 10 次；饰品直接突破 */
  function upgradeQuality(which) {
    if (won) return fail('已经通关了');
    if (EQUIPS.indexOf(which) < 0) return fail('没有这件装备');
    if (needGear()) return needGear();
    var eq = hero[which];
    var next = D.qualities[eq.quality + 1];
    if (!next) return fail('已经是最高品质');
    if (enhanceable(which) && eq.enh < tierCap(eq.quality)) return fail('本品质还没强化满 10 次');
    var price = equipBreakPrice(which);
    if (hero.gold < price) return fail('金币不够');
    hero.gold -= price;
    eq.quality++;
    return ok(D.gear[which].name + ' 突破为 ' + next.name + '：插槽 ' + next.slots);
  }

  function equip() {
    var out = { gear: hero.gear, runes: [] };
    EQUIPS.forEach(function (which) {
      var eq = hero[which];
      var q = quality(which);
      var next = D.qualities[eq.quality + 1] || null;
      var accepts = null;
      Object.keys(D.runeCats).forEach(function (c) { if (D.runeCats[c].slot === which) accepts = D.runeCats[c].name; });
      var full = !enhanceable(which) || eq.enh >= tierCap(eq.quality);
      out[which] = {
        name: D.gear[which].name, statName: { weapon: '攻击', armor: '护甲' }[which] || null,
        enhanceable: enhanceable(which), accepts: accepts,
        quality: eq.quality, qualityName: q.name, color: q.color,
        value: gearValue(which), step: D.gear[which].step, enh: eq.enh, enhCap: tierCap(eq.quality),
        slots: q.slots, runes: eq.runes.map(function (id) { return { id: id, name: D.runes[id].name, desc: runeDesc(id) }; }),
        nextName: next ? next.name : null,
        breakPrice: next ? equipBreakPrice(which) : null,
        canBreak: !!next && hero.gear && full && hero.gold >= equipBreakPrice(which) && !won,
        needEnh: next && !full ? tierCap(eq.quality) - eq.enh : 0
      };
    });
    D.runeOrder.forEach(function (id) {
      if (!hero.runeUp[id]) return;
      var st = runeState(id);
      var top = st.tier >= D.qualities.length - 1;
      var tierFull = st.steps >= tierCap(st.tier);
      var q = D.qualities[st.tier];
      out.runes.push({
        id: id, name: D.runes[id].name, desc: runeDesc(id),
        cat: D.runes[id].cat, catName: D.runeCats[D.runes[id].cat].name, slot: slotOf(id),
        tier: st.tier, tierName: q.name, color: q.color, steps: st.steps, inTier: st.steps - PER_TIER * st.tier,
        bag: hero.bag[id] || 0,
        socketed: socketed().filter(function (x) { return x === id; }).length,
        sellPrice: sellPrice(id),
        upPrice: tierFull ? null : runeStepPrice(id),
        breakPrice: tierFull && !top ? runeBreakPrice(id) : null,
        maxed: top && tierFull
      });
    });
    return out;
  }

  /* ---------- 商店（8） ---------- */

  /* 8：回复价格 = 最大生命 × 比例 × 单价 */
  function healPrice(h) { return Math.ceil(hpMaxOf() * h.pct / 100 * h.rate / 10) * 10; }

  function shop() {
    var list = [];
    var max = hpMaxOf();
    EQUIPS.filter(enhanceable).forEach(function (which) {
      var eq = hero[which];
      var capped = eq.enh >= tierCap(eq.quality);
      var price = enhPrice(eq.enh);
      var g = D.gear[which];
      list.push({
        id: which === 'weapon' ? 'enh_w' : 'enh_a', group: '装备',
        label: which === 'weapon' ? '强化武器' : '强化护甲',
        desc: (which === 'weapon' ? '攻击' : '护甲') + ' +' + g.step + '（第 ' + (eq.enh + 1) + ' 次强化，' + quality(which).name.split(' ')[0] + '色本阶 ' + (eq.enh - PER_TIER * eq.quality) + '/10）',
        price: capped ? null : price,
        note: !hero.gear ? '先领装备' : capped ? (eq.quality >= D.qualities.length - 1 ? '已强化到顶' : '先突破') : '',
        canBuy: !won && hero.gear && !capped && hero.gold >= price
      });
    });
    D.heals.forEach(function (h) {
      var price = healPrice(h);
      var amount = Math.min(max - hero.hp, Math.round(max * h.pct / 100));
      list.push({
        id: h.id, group: '回复', label: h.label,
        desc: '生命 +' + h.pct + '% 最大生命（本次 +' + Math.max(0, amount) + '）',
        price: price, note: hero.hp >= max ? '生命已满' : '',
        canBuy: !won && hero.hp < max && hero.gold >= price
      });
    });
    D.runeOrder.forEach(function (id) {
      var r = D.runes[id];
      list.push({
        id: id, group: D.runeCats[r.cat].name + '符文（插' + D.gear[slotOf(id)].name + '）', label: r.name, desc: hero.runeUp[id] ? runeDesc(id) + '（再买一枚共用进度）' : '买下即 ' + runeDesc(id, D.runeUp.freeSteps) + '（首次赠送 1 次强化）',
        price: r.price, note: '', canBuy: !won && hero.gold >= r.price
      });
    });
    return list;
  }

  function buy(id) {
    if (won) return fail('已经通关了');
    if (id === 'enh_w' || id === 'enh_a') {
      if (needGear()) return needGear();
      var which = id === 'enh_w' ? 'weapon' : 'armor';
      var eq = hero[which];
      if (eq.enh >= tierCap(eq.quality)) return fail(eq.quality >= D.qualities.length - 1 ? '已强化到顶' : '本品质已强化满 10 次，先在装备页突破');
      var price = enhPrice(eq.enh);
      if (hero.gold < price) return fail('金币不够');
      hero.gold -= price;
      eq.enh++;
      return ok(D.gear[which].name + ' 强化到第 ' + eq.enh + ' 次，' + (which === 'weapon' ? '攻击 ' : '护甲 ') + gearValue(which));
    }
    for (var i = 0; i < D.heals.length; i++) {
      var h = D.heals[i];
      if (h.id !== id) continue;
      var max = hpMaxOf();
      if (hero.hp >= max) return fail('生命已满');
      var hp = healPrice(h);
      if (hero.gold < hp) return fail('金币不够');
      var before = hero.hp;
      hero.gold -= hp;
      hero.hp = Math.min(max, hero.hp + Math.round(max * h.pct / 100));
      return ok(h.label + '：生命 +' + (hero.hp - before), { healed: hero.hp - before });
    }
    if (own(D.runes, id)) {
      var r = D.runes[id];
      if (hero.gold < r.price) return fail('金币不够');
      hero.gold -= r.price;
      hero.bag[id] = (hero.bag[id] || 0) + 1;
      var gift = !hero.runeUp[id];
      if (gift) hero.runeUp[id] = { tier: 0, steps: D.runeUp.freeSteps };
      return ok('买了 ' + r.name + '，已放入背包' + (gift ? '（首次购买赠送 1 次强化：' + runeDesc(id) + '）' : '（与已有的同种共用强化进度）'));
    }
    return fail('没有这件商品');
  }

  /* ---------- 查询 ---------- */

  function floorName(f) {
    var t = tower[typeof f === 'number' ? f : floor];
    return t.n === 0 ? t.name : '第 ' + t.n + ' 层 · ' + t.name;
  }

  function floorInfo(f) {
    var fi = typeof f === 'number' ? f : floor;
    var t = tower[fi];
    return {
      index: fi, n: t.n, name: t.name, title: floorName(fi),
      region: t.region, regionName: fi === 0 ? '入口' : D.regions[t.region].name,
      lv: t.lv, boss: t.boss, template: t.template, templateName: t.templateName
    };
  }

  function visited() {
    var out = [];
    for (var f = 0; f <= maxFloor; f++) out.push(floorInfo(f));
    return out;
  }

  function state() {
    var t = totals();
    return {
      floor: floor, maxFloor: maxFloor, floorCount: FLOOR_COUNT, top: TOP, steps: steps, won: won, debug: debug,
      hero: {
        x: hero.x, y: hero.y, dir: hero.dir, gear: hero.gear,
        hp: hero.hp, hpMax: t.hpMax, hpPct: t.hpPct, gold: hero.gold,
        lv: hero.lv, exp: hero.exp, expNeed: expNeed(hero.lv), points: hero.points,
        atkPts: hero.atkPts, hpPts: hero.hpPts,
        atk: t.atk, weaponAtk: t.weaponAtk, atkPct: t.atkPct,
        armor: t.armor, armorBase: t.armorBase, armorPct: t.armorPct, armorRed: t.armorRed,
        pen: t.pen, reduce: t.reduce, regen: t.regen, flatPen: t.flatPen, trueDmg: t.trueDmg, block: t.block, hpFlat: t.hpFlat
      }
    };
  }

  /* ---------- 存档（10.2、10.3） ---------- */

  function snapshot() {
    return {
      v: 5, debug: debug, floor: floor, maxFloor: maxFloor, steps: steps, won: won,
      hero: JSON.parse(JSON.stringify(hero)),
      maps: maps.map(function (f) { return f.map(function (r) { return r.join(''); }); })
    };
  }

  function save() {
    try {
      localStorage.setItem(saveKey(), JSON.stringify(snapshot()));
      return true;
    } catch (e) { return false; }
  }

  function isRune(id) { return own(D.runes, id); }

  function validCounts(o, allowed) {
    if (!isObj(o)) return false;
    for (var key in o) {
      if (!own(o, key)) continue;
      if (!allowed(key) || !isNat(o[key])) return false;
    }
    return true;
  }

  function validEquip(eq) {
    if (!isObj(eq)) return false;
    if (!isNat(eq.quality) || eq.quality >= D.qualities.length) return false;
    var q = D.qualities[eq.quality];
    if (!isNat(eq.enh) || eq.enh > tierCap(eq.quality)) return false;
    if (!Array.isArray(eq.runes) || eq.runes.length > q.slots) return false;
    return eq.runes.every(isRune);
  }

  function validSlots(h) {
    return EQUIPS.every(function (w) {
      if (!enhanceable(w) && h[w].enh !== 0) return false;
      if (enhanceable(w) && h[w].enh < PER_TIER * h[w].quality) return false;   /* 突破前必须强化满 */
      return h[w].runes.every(function (id) { return slotOf(id) === w; });
    });
  }

  var FIXED = { '#': 1, '<': 1, '>': 1, '*': 1, G: 1 };

  function validSave(s) {
    if (!isObj(s) || s.v !== 5) return false;
    if (!!s.debug !== debug) return false;              /* 调试存档和正常存档互不通用 */
    if (!isNat(s.floor) || !isNat(s.maxFloor) || s.floor > s.maxFloor || s.maxFloor >= FLOOR_COUNT) return false;
    if (!isNat(s.steps) || typeof s.won !== 'boolean') return false;
    var h = s.hero;
    if (!isObj(h)) return false;
    if (!isNat(h.x) || !isNat(h.y) || h.x >= N || h.y >= N || !DIRS[h.dir]) return false;
    var nats = ['gold', 'lv', 'exp', 'points', 'atkPts', 'hpPts'];
    for (var i = 0; i < nats.length; i++) if (!isNat(h[nats[i]])) return false;
    if (!isInt(h.hp) || (!debug && h.hp <= 0)) return false;
    if (h.exp >= expNeed(h.lv)) return false;
    if (typeof h.gear !== 'boolean') return false;
    if (!h.gear && s.maxFloor > 0) return false;
    if (!EQUIPS.every(function (w) { return validEquip(h[w]); }) || !validSlots(h)) return false;
    if (!validCounts(h.bag, isRune)) return false;
    if (!isObj(h.runeUp)) return false;
    for (var id in h.runeUp) {
      if (!own(h.runeUp, id)) continue;
      var ru = h.runeUp[id];
      if (!isRune(id) || !isObj(ru) || !isNat(ru.tier) || ru.tier >= D.qualities.length || !isNat(ru.steps)) return false;
      if (ru.steps < Math.max(D.runeUp.freeSteps, PER_TIER * ru.tier) || ru.steps > tierCap(ru.tier)) return false;
    }
    if (!Array.isArray(s.maps) || s.maps.length !== FLOOR_COUNT) return false;
    for (var f = 0; f < FLOOR_COUNT; f++) {
      var rows = s.maps[f];
      if (!Array.isArray(rows) || rows.length !== N) return false;
      for (var y = 0; y < N; y++) {
        if (typeof rows[y] !== 'string' || rows[y].length !== N) return false;
        for (var x = 0; x < N; x++) {
          var ch = rows[y].charAt(x);
          var orig = tower[f].rows[y].charAt(x);
          if (FIXED[orig] || FIXED[ch]) {
            if (ch !== orig) return false;              /* 墙、楼梯、引路人不会变 */
          } else if (ch !== '.' && ch !== orig) {
            return false;                               /* 其它格只能保持原样或被清空 */
          }
        }
      }
    }
    var under = s.maps[s.floor][h.y].charAt(h.x);
    if (under !== '.' && under !== '<' && under !== '>' && under !== '*') return false;
    var saved = hero;
    hero = h;
    var max = hpMaxOf();
    hero = saved;
    if (h.hp > max) return false;
    return true;
  }

  function readSave(key) {
    var raw = null;
    try { raw = localStorage.getItem(key || saveKey()); } catch (e) { return null; }
    if (!raw) return null;
    try {
      var s = JSON.parse(raw);
      return validSave(s) ? s : null;
    } catch (e) { return null; }
  }

  function restore(s) {
    resetWorld();
    maps = s.maps.map(function (f) { return f.map(function (r) { return r.split(''); }); });
    floor = s.floor;
    maxFloor = s.maxFloor;
    steps = s.steps;
    won = s.won;
    var h = s.hero;
    ['x', 'y', 'dir', 'hp', 'gold', 'lv', 'exp', 'points', 'atkPts', 'hpPts', 'gear'].forEach(function (key) { hero[key] = h[key]; });
    EQUIPS.forEach(function (w) {
      hero[w] = { quality: h[w].quality, enh: h[w].enh, runes: h[w].runes.slice() };
    });
    for (var b in h.bag) if (own(h.bag, b)) hero.bag[b] = h.bag[b];
    for (var u in h.runeUp) if (own(h.runeUp, u)) hero.runeUp[u] = { tier: h.runeUp[u].tier, steps: h.runeUp[u].steps };
    checkpointDue = false;
  }

  function hasSave() { return !!readSave(); }

  function load() {
    var s = readSave();
    if (!s) return false;
    restore(s);
    return true;
  }

  function saveCheckpoint() {
    try {
      localStorage.setItem(checkpointKey(), JSON.stringify(snapshot()));
      return true;
    } catch (e) { return false; }
  }

  function checkpointInfo() {
    var s = readSave(checkpointKey());
    if (!s) return null;
    return { floor: s.floor, n: s.floor, lv: s.hero.lv, steps: s.steps };
  }

  function loadCheckpoint() {
    var s = readSave(checkpointKey());
    if (!s) return false;
    restore(s);
    save();
    return true;
  }

  function clearSave() {
    try {
      localStorage.removeItem(saveKey());
      localStorage.removeItem(checkpointKey());
    } catch (e) { /* 忽略 */ }
  }

  resetWorld();   /* 先摆好一局（不写存档），等界面决定继续还是新开 */

  window.Game = {
    N: N,
    tower: tower,
    newGame: newGame,
    setDebug: setDebug,
    isDebug: function () { return debug; },
    saveKey: saveKey,
    load: load,
    hasSave: hasSave,
    save: save,
    clearSave: clearSave,
    validSave: validSave,
    snapshot: snapshot,
    checkpointInfo: checkpointInfo,
    loadCheckpoint: loadCheckpoint,
    state: state,
    floorInfo: floorInfo,
    floorName: floorName,
    visited: visited,
    tile: tile,
    move: move,
    lampTo: lampTo,
    lampStep: lampStep,
    canLampStep: function (dir) { return !lampStepIssue(dir); },
    battle: battle,
    monsterStats: monsterStats,
    fightCalc: fightCalc,
    armorRed: armorRed,
    floorMonsters: floorMonsters,
    allocate: allocate,
    shop: shop,
    buy: buy,
    healPrice: function (id) {
      for (var i = 0; i < D.heals.length; i++) if (D.heals[i].id === id) return healPrice(D.heals[i]);
      return null;
    },
    equip: equip,
    socket: socket,
    unsocket: unsocket,
    sellRune: sellRune,
    upgradeRune: upgradeRune,
    upgradeQuality: upgradeQuality,
    breakRune: breakRune,
    runeStepPrice: runeStepPrice,
    runeBreakPrice: runeBreakPrice,
    equipBreakPrice: equipBreakPrice,
    expNeed: expNeed,
    enhPrice: enhPrice
  };
})();
