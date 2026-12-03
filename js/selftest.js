/* js/selftest.js —— 浏览器内自检（DESIGN 第 13 章） */
(function () {
  'use strict';

  var D = window.MT_DATA;
  var G = window.MapGen;
  var Game = window.Game;
  var out = document.getElementById('out');
  var summary = document.getElementById('summary');
  var passed = 0, failed = 0;
  var BACKUP_KEYS = [D.saveKey, D.checkpointKey, 'mota2.log.v1', D.saveKey + '.debug', D.checkpointKey + '.debug', 'mota2.log.v1.debug'];

  function report(cls, name, detail) {
    var div = document.createElement('div');
    div.className = 'case ' + cls;
    div.textContent = (cls === 'pass' ? '✔ ' : cls === 'fail' ? '✘ ' : '• ') + name;
    if (detail) {
      var s = document.createElement('small');
      s.textContent = detail;
      div.appendChild(s);
    }
    out.appendChild(div);
  }

  function test(name, fn) {
    try {
      var detail = fn();
      passed++;
      report('pass', name, detail || '');
    } catch (e) {
      failed++;
      report('fail', name, e && e.message ? e.message : String(e));
    }
  }

  function assert(cond, msg) { if (!cond) throw new Error(msg); }

  var backup = {};
  BACKUP_KEYS.forEach(function (k) {
    try { backup[k] = localStorage.getItem(k); } catch (e) { backup[k] = null; }
  });
  function restoreStorage() {
    BACKUP_KEYS.forEach(function (k) {
      try {
        if (backup[k] === null) localStorage.removeItem(k);
        else localStorage.setItem(k, backup[k]);
      } catch (e) { /* 忽略 */ }
    });
  }

  /* 用一份改过的存档重新读入 */
  function craft(mutate) {
    Game.newGame();
    var s = Game.snapshot();
    mutate(s);
    localStorage.setItem(D.saveKey, JSON.stringify(s));
    assert(Game.load(), '构造的存档读不进来');
  }

  function equipped(s) { s.hero.gear = true; }

  /* 某层第一只「左边是空地」的怪 */
  function spotOn(rows, pred) {
    for (var y = 1; y < 12; y++) {
      for (var x = 2; x < 12; x++) {
        var c = rows[y].charAt(x);
        if (G.species[c] && rows[y].charAt(x - 1) === '.' && (!pred || pred(c))) return { x: x - 1, y: y, id: c };
      }
    }
    return null;
  }

  /* ---------- 1. 地图 ---------- */

  test('地图：入口层与塔身 70 层全部通过校验', function () {
    assert(Game.tower.length === 71, '层数 ' + Game.tower.length);
    var t0 = Game.tower[0];
    assert(t0.template === 'entry' && t0.rows.join('\n') === D.entry.map.join('\n'), '入口层不对');
    var tpl = { rooms: 0, snake: 0, maze: 0 }, elites = 0, mons = 0, guards = 0, salted = 0;
    Game.tower.slice(1).forEach(function (t) {
      var errs = G.verify(t.rows, t.spec, t.guards);
      assert(!errs.length, 'F' + t.n + '：' + errs.join('；'));
      var want = t.n % 10 === 0 ? 'rooms' : ['rooms', 'snake', 'maze'][(t.n - 1) % 3];
      assert(t.template === want, 'F' + t.n + ' 模板应为 ' + want);
      assert(!/[YBRybrG@]/.test(t.rows.join('')), 'F' + t.n + ' 有门、钥匙或多余角色');
      tpl[t.template]++;
      guards += t.guards.length;
      if (t.salt) salted++;
      Object.keys(t.spec.counts).forEach(function (id) {
        mons += t.spec.counts[id];
        if (D.types[G.species[id].type].rank === 'elite') elites += t.spec.counts[id];
      });
    });
    assert(tpl.rooms === 28 && tpl.snake === 21 && tpl.maze === 21, '模板数量 ' + JSON.stringify(tpl));
    return '楼层表怪 ' + mons + ' 只（精英 ' + elites + '）+ 守卫 ' + guards + ' 只；九宫格 28、蛇形 21、迷宫 21；' + salted + ' 层换过盐';
  });

  test('地图：整十层有首领，第 70 层有灯芯', function () {
    Game.tower.slice(1).forEach(function (t) {
      var b = t.rows[10].charAt(1);
      var isBoss = !!(G.species[b] && G.species[b].type === 'boss');
      assert(t.n % 10 === 0 ? isBoss : !isBoss, 'F' + t.n + ' 首领位不对');
    });
    assert(Game.tower[70].rows[11].charAt(1) === '*', '第 70 层没有灯芯');
  });

  /* ---------- 2. 确定性 ---------- */

  test('确定性：两次生成逐字相同', function () {
    for (var n = 0; n <= 70; n++) {
      var a = G.build(G.floorSpec(n)).rows.join('\n');
      assert(a === Game.tower[n].rows.join('\n'), 'F' + n + ' 两次生成不同');
    }
  });

  /* ---------- 3. 数值 ---------- */

  test('数值：怪物符合 5.1 公式', function () {
    var M = D.monster, checked = 0;
    Game.tower.slice(1).forEach(function (t) {
      var ids = {};
      t.rows.forEach(function (r) { for (var i = 0; i < r.length; i++) if (G.species[r.charAt(i)]) ids[r.charAt(i)] = 1; });
      Object.keys(ids).forEach(function (id) {
        var m = Game.monsterStats(id, t.n);
        var type = D.types[G.species[id].type];
        var rk = M.rank[type.rank], bs = M.bias[type.bias];
        var L = Math.ceil(t.n / 2) + (type.rank === 'boss' ? M.bossLvBonus : 0);
        var h = G.hash32(t.n + ':' + id);
        var v = M.vary.base + (h % M.vary.span) / 100;
        var va = M.atk.vary.base + (Math.floor(h / M.vary.span) % M.atk.vary.span) / 100;
        var R = M.round, r10 = function (x, min) { return Math.max(min, Math.round(x / R) * R); };
        assert(m.lv === L, 'F' + t.n + ' ' + id + ' 等级');
        var S = M.ref.table[Math.min(L, M.ref.table.length - 1)];
        assert(m.atk === r10(S * M.atk.ratio * va * bs.atk * rk.atk, R), 'F' + t.n + ' ' + id + ' 攻击');
        assert(m.armor === r10(M.armorPerLv * L * v * bs.armor * rk.armor, 0), 'F' + t.n + ' ' + id + ' 护甲');
        var keep = 1 - m.armor / (m.armor + D.armorK);
        var hpFloor = D.hero.hpMax * M.hp.floorPct / 100;
        assert(m.hp === r10(Math.max(S * M.hp.ratio * v * rk.hp * keep, hpFloor), R), 'F' + t.n + ' ' + id + ' 生命');
        assert(m.hp >= hpFloor, 'F' + t.n + ' ' + id + ' 生命低于开局最大生命的 ' + M.hp.floorPct + '%');
        assert(m.atk >= S * 0.5 && m.atk <= S * 0.5 * 1.1 * 1.2 + R, 'F' + t.n + ' ' + id + ' 攻击 ' + m.atk + ' 应在标准玩家攻击 ' + S + ' 的 50%～66%');
        /* 标准玩家（攻击 = S）打普通怪、精英要 2 下左右 */
        if (rk.hp === 1) {
          var hits = Math.ceil(m.hp / (S * keep) - 1e-9);
          assert(hits >= 1 && hits <= (L === 1 ? 3 : 2),'F' + t.n + ' ' + id + ' 标准玩家要打 ' + hits + ' 下');
        }
        assert(m.gold === r10(M.gold.base * Math.pow(M.gold.growth, L - 1) * rk.reward, R), 'F' + t.n + ' ' + id + ' 金币');
        assert(m.exp === r10(M.exp.base * Math.pow(M.exp.growth, L - 1) * rk.reward, R), 'F' + t.n + ' ' + id + ' 经验');
        [m.atk, m.armor, m.hp, m.gold, m.exp].forEach(function (x) { assert(x % 10 === 0, 'F' + t.n + ' ' + id + ' 数值不是整十：' + x); });
        checked++;
      });
    });
    return '核对 ' + checked + ' 组';
  });

  test('数值：hash32 与 FNV-1a 标准值一致', function () {
    assert(G.hash32('') === 2166136261, '空串');
    assert(G.hash32('a') === 0xe40c292c, '"a"');
  });

  /* ---------- 4. 战斗 ---------- */

  test('战斗：公式手算用例', function () {
    function t(over) {
      var o = { atk: 30, armor: 1000, pen: 0, reduce: 0 };
      for (var k in over) o[k] = over[k];
      return o;
    }
    var m = { hp: 100, atk: 50, armor: 0 };
    var c = Game.fightCalc(m, t({}));
    assert(c.turns === 4 && c.damage === 100, '基础（1000 护甲挡一半，同时出手）：' + JSON.stringify(c));
    c = Game.fightCalc({ hp: 100, atk: 50, armor: 1000 }, t({}));
    assert(c.turns === 7 && c.damage === 175, '怪物护甲：' + JSON.stringify(c));
    c = Game.fightCalc({ hp: 100, atk: 50, armor: 1000 }, t({ pen: 50 }));
    assert(c.turns === 5 && c.damage === 125, '破甲：' + JSON.stringify(c));
    c = Game.fightCalc(m, t({ reduce: 20 }));
    assert(c.damage === 80, '减伤：' + c.damage);
    c = Game.fightCalc({ hp: 20, atk: 50, armor: 0 }, t({}));
    assert(c.turns === 1 && c.damage === 25, '一回合打死也要挨一下：' + JSON.stringify(c));
    c = Game.fightCalc(m, t({ atk: 0 }));
    assert(!c.canHit, '攻击 0 应打不动');
  });

  test('战斗：没领武器时打不动', function () {
    Game.newGame();
    assert(!Game.battle('a', 1).canHit, '应打不动');
  });

  test('战斗：会战死时撞怪不改变状态', function () {
    var spot = spotOn(Game.tower[1].rows);
    assert(spot, '第 1 层找不到合适的怪');
    craft(function (s) {
      equipped(s);
      s.floor = 1; s.maxFloor = 1;
      s.hero.x = spot.x; s.hero.y = spot.y; s.hero.hp = 1;
    });
    var info = Game.battle(spot.id);
    var strip = function (x) { return x.replace(/"dir":"\w+"/, ''); };
    var before = strip(JSON.stringify(Game.snapshot()));
    var ev = Game.move('right');
    if (info.canWin) return info.name + ' 对 1 血主角也是 0 损失，跳过';
    assert(ev[0].type === 'blocked' && ev[0].reason === 'lethal', '应被拦下，实际 ' + ev[0].type);
    assert(strip(JSON.stringify(Game.snapshot())) === before, '状态被改动');
    return info.name + '：需损失 ' + info.damage;
  });

  /* ---------- 5. 规则 ---------- */

  test('规则：引路人发装备，未领装备不能上楼', function () {
    Game.newGame();
    var st = Game.state();
    assert(st.floor === 0 && !st.hero.gear && st.hero.atk === 0, '开局状态不对');
    for (var i = 0; i < 8; i++) Game.move('up');
    var ev = Game.move('up');
    assert(ev[0].type === 'blocked' && ev[0].reason === 'gear', '没装备时应拦住上楼，实际 ' + ev[0].type);
    for (i = 0; i < 4; i++) Game.move('down');
    ev = Game.move('left');
    assert(ev[0].type === 'talk' && ev[0].first, '应与引路人对话，实际 ' + JSON.stringify(ev[0]));
    st = Game.state();
    assert(st.hero.gear && st.hero.atk === D.gear.weapon.base && st.hero.armor === D.gear.armor.base, '装备数值不对');
    ev = Game.move('left');
    assert(ev[0].type === 'talk' && !ev[0].first, '第二次对话不应再给东西');
    for (i = 0; i < 5; i++) Game.move('up');
    Game.move('up');
    assert(Game.state().floor === 1, '领装备后应能上楼');
  });

  test('规则：加点（攻击 %、最大生命同时回血）、升级不回血', function () {
    craft(function (s) { equipped(s); s.hero.points = 2; s.hero.hp = 500; });
    assert(Game.allocate({ atk: 1 }).ok, '加攻击');
    assert(Game.state().hero.atk === Math.round(D.gear.weapon.base * (1 + D.level.pointAtkPct / 100)), '攻击 ' + Game.state().hero.atk);
    assert(Game.allocate({ hp: 1 }).ok, '加生命');
    var h = Game.state().hero;
    var gainHp = D.hero.hpMax * D.level.pointHpPct / 100;
    assert(h.hpMax === D.hero.hpMax + gainHp && h.hp === 500 + gainHp, '生命 +' + D.level.pointHpPct + '%：' + h.hp + '/' + h.hpMax);
    var spot = spotOn(Game.tower[1].rows);
    craft(function (s) {
      equipped(s);
      s.floor = 1; s.maxFloor = 1;
      s.hero.x = spot.x; s.hero.y = spot.y; s.hero.hp = 900; s.hero.exp = D.level.expBase - 1;
    });
    var ev = Game.move('right');
    assert(ev[0].type === 'battle', '应发生战斗：' + JSON.stringify(ev[0]));
    h = Game.state().hero;
    var lost = ev[0].damage;
    assert(h.lv === 1 && h.points === D.level.points, '应升到 Lv1：' + JSON.stringify({ lv: h.lv, points: h.points }));
    assert(h.hp === 900 - lost && h.hp < h.hpMax, '升级不应回血：' + JSON.stringify({ hp: h.hp, max: h.hpMax, lost: lost }));
  });

  test('规则：回复的价格与效果', function () {
    craft(function (s) { equipped(s); s.hero.hp = 100; s.hero.gold = 1000; });
    var H = D.hero.hpMax;
    var ps = D.heals.map(function (x) { return Math.ceil(H * x.pct / 100 * x.rate / 10) * 10; });
    assert(Game.healPrice('heal_s') === ps[0] && Game.healPrice('heal_m') === ps[1] && Game.healPrice('heal_l') === ps[2], '价格');
    assert(Game.buy('heal_s').ok && Game.state().hero.hp === 100 + H * D.heals[0].pct / 100, '小回复');
    assert(Game.buy('heal_l').ok && Game.state().hero.hp === H, '全回复');
    assert(!Game.buy('heal_m').ok, '满血时不能买');
    assert(Game.state().hero.gold === 1000 - ps[0] - ps[2], '扣钱');
    return '小 / 中 / 全回复（' + H + ' 生命时）：' + ps.join(' / ') + ' 金';
  });

  test('规则：装备强化与突破', function () {
    var E = D.enhance;
    assert(Game.enhPrice(0) === 100 && Game.enhPrice(1) === 110 && Game.enhPrice(2) === 120 && Game.enhPrice(10) === 200, '强化价格每次加基础价 10%');
    craft(function (s) { equipped(s); s.hero.gold = 100000; });
    for (var i = 0; i < 10; i++) assert(Game.buy('enh_w').ok, '第 ' + (i + 1) + ' 次强化武器');
    assert(Game.state().hero.atk === D.gear.weapon.base + 10 * D.gear.weapon.step, '强化 10 次后攻击');
    assert(!Game.buy('enh_w').ok, '白色强化满 10 次后应要求突破');
    assert(!Game.upgradeQuality('armor').ok, '护甲没强化满不能突破');
    var g = Game.state().hero.gold;
    assert(Game.upgradeQuality('weapon').ok && Game.state().hero.gold === g - D.breakPrices[0], '武器突破扣 ' + D.breakPrices[0]);
    var w = Game.equip().weapon;
    assert(w.quality === 1 && w.slots === 1, '突破后品质与插槽');
    assert(Game.buy('enh_w').ok, '突破后可以继续强化');
    assert(Game.upgradeQuality('charm').ok && Game.equip().charm.slots === 1, '饰品直接突破');
    var bad = Game.snapshot();
    bad.hero.armor.quality = 2;
    assert(!Game.validSave(bad), '没强化满就突破的存档应被拒绝');
  });

  test('规则：符文强化与突破', function () {
    craft(function (s) { equipped(s); s.hero.gold = 100000; });
    assert(!Game.upgradeRune('r_atk').ok, '没买过不能强化');
    assert(Game.buy('r_atk').ok, '买符文');
    var r = Game.equip().runes[0];
    assert(r.tier === 0 && r.steps === 1 && r.desc === '攻击 +1%' && r.upPrice === 70, '新买：白色、赠送 1 次强化、下次强化 70 金：' + JSON.stringify(r));
    assert(Game.buy('r_atk').ok && Game.equip().runes[0].steps === 1 && Game.equip().runes[0].bag === 2, '再买一枚不再赠送');
    for (var i = 0; i < 9; i++) assert(Game.upgradeRune('r_atk').ok, '第 ' + (i + 2) + ' 次强化');
    r = Game.equip().runes[0];
    assert(r.desc === '攻击 +10%' && r.breakPrice === 300, '强化满 10 次：' + r.desc + ' 突破价 ' + r.breakPrice);
    assert(!Game.upgradeRune('r_atk').ok, '满 10 次应先突破');
    assert(Game.breakRune('r_atk').ok && Game.equip().runes[0].tier === 1, '突破为绿');
    assert(Game.upgradeRune('r_atk').ok && Game.equip().runes[0].desc === '攻击 +11%', '突破后继续强化');
    var g = Game.state().hero.gold;
    assert(Game.sellRune('r_atk').ok && Game.state().hero.gold === g + 240, '卖出 80%');
    assert(Game.buy('r_regen').ok && Game.upgradeRune('r_regen').ok && Game.upgradeRune('r_regen').ok && Game.upgradeRune('r_regen').ok, '回春强化 3 次');
    var regen = Game.equip().runes.filter(function (x) { return x.id === 'r_regen'; })[0];
    assert(regen.desc.indexOf('0.8%') >= 0, '回春赠送 1 次再强化 3 次 = 0.8%：' + regen.desc);
    var bad = Game.snapshot();
    bad.hero.runeUp.r_atk = { tier: 0, steps: 15 };
    assert(!Game.validSave(bad), '强化次数超出本阶的存档应被拒绝');
    bad.hero.runeUp.r_atk = { tier: 0, steps: 0 };
    assert(!Game.validSave(bad), '少于赠送次数的存档应被拒绝');
  });

  test('规则：穿甲、真伤、格挡、体魄、生命符文', function () {
    var m = { hp: 100, atk: 50, armor: 1000 };
    var base = { atk: 30, armor: 1000, pen: 50, flatPen: 250, reduce: 0 };
    function t(over) { var o = {}; for (var k in base) o[k] = base[k]; for (var j in over) o[j] = over[j]; return o; }
    var c = Game.fightCalc(m, t({}));
    assert(c.turns === 5 && c.damage === 125, '破甲 50% 再穿甲 250：' + JSON.stringify(c));
    c = Game.fightCalc(m, t({ trueDmg: 6 }));
    assert(c.turns === 4 && c.damage === 100, '真伤：' + JSON.stringify(c));
    c = Game.fightCalc(m, t({ trueDmg: 6, block: 10 }));
    assert(c.damage === 60, '格挡：' + c.damage);
    c = Game.fightCalc(m, t({ block: 999 }));
    assert(c.damage === 0, '格挡最多减到 0');
    c = Game.fightCalc({ hp: 100, atk: 50, armor: 100 }, t({ pen: 0, flatPen: 500 }));
    assert(c.effArmor === 0, '有效护甲最低 0');
    craft(function (s) {
      equipped(s);
      s.hero.charm.quality = 2;
      s.hero.bag = { r_life: 1, r_vigor: 1 };
      s.hero.runeUp = { r_life: { tier: 0, steps: 5 }, r_vigor: { tier: 0, steps: 5 } };
    });
    var H = D.hero.hpMax;
    assert(Game.socket('charm', 'r_vigor').ok && Game.state().hero.hpMax === H + 100, '体魄强化 5 次 +100');
    assert(Game.socket('charm', 'r_life').ok && Game.state().hero.hpMax === Math.round((H + 100) * 1.05), '生命 +5%：' + Game.state().hero.hpMax);
    assert(Game.state().hero.hp === H, '加上限不加当前生命');
    assert(Game.unsocket('charm', 0).ok && Game.unsocket('charm', 0).ok && Game.state().hero.hpMax === H, '取下后');
  });

  test('规则：符文只能插进对应类别的装备', function () {
    craft(function (s) {
      equipped(s);
      s.hero.weapon.quality = 1; s.hero.weapon.enh = 10;
      s.hero.armor.quality = 1; s.hero.armor.enh = 10;
      s.hero.charm.quality = 1;
      s.hero.bag = { r_atk: 1, r_def: 1, r_life: 1 };
      s.hero.runeUp = { r_atk: { tier: 0, steps: 1 }, r_def: { tier: 0, steps: 1 }, r_life: { tier: 0, steps: 1 } };
    });
    assert(!Game.socket('armor', 'r_atk').ok && !Game.socket('charm', 'r_atk').ok, '攻击符文插错装备应拒绝');
    assert(!Game.socket('weapon', 'r_def').ok && !Game.socket('charm', 'r_def').ok, '防御符文插错装备应拒绝');
    assert(!Game.socket('weapon', 'r_life').ok && !Game.socket('armor', 'r_life').ok, '加血符文插错装备应拒绝');
    assert(Game.socket('weapon', 'r_atk').ok && Game.socket('armor', 'r_def').ok && Game.socket('charm', 'r_life').ok, '插对应装备应成功');
    var bad = Game.snapshot();
    bad.hero.armor.runes = ['r_atk'];
    assert(!Game.validSave(bad), '存档里插错类别应被拒绝');
  });

  test('规则：回春在胜利后回血，不超过最大生命', function () {
    var spot = spotOn(Game.tower[1].rows);
    craft(function (s) {
      equipped(s);
      s.floor = 1; s.maxFloor = 1;
      s.hero.x = spot.x; s.hero.y = spot.y; s.hero.hp = 500;
      s.hero.charm.quality = 1;
      s.hero.charm.runes = ['r_regen'];
      s.hero.runeUp = { r_regen: { tier: 0, steps: 10 } };
    });
    var dmg = Game.battle(spot.id).damage;
    var ev = Game.move('right');
    assert(ev[0].type === 'battle', '应发生战斗');
    var rg = D.hero.hpMax * 2 / 100;   /* 强化 10 次 = 2% 最大生命 */
    assert(ev[0].regen === rg && Game.state().hero.hp === 500 - dmg + rg, '回春：' + JSON.stringify({ regen: ev[0].regen, hp: Game.state().hero.hp, dmg: dmg }));
    craft(function (s) {
      equipped(s);
      s.floor = 1; s.maxFloor = 1;
      s.hero.x = spot.x; s.hero.y = spot.y; s.hero.hp = D.hero.hpMax; s.hero.atkPts = 1000;
      s.hero.charm.quality = 2;
      s.hero.charm.runes = ['r_regen', 'r_regen'];
      s.hero.bag = { r_regen: 2 };
      s.hero.runeUp = { r_regen: { tier: 3, steps: 40 } };   /* 两枚各 8%，合计封顶 15% */
    });
    var cap = D.hero.hpMax * D.caps.regen / 100;
    var hit = Game.battle(spot.id).damage;
    assert(hit < cap, '这只怪一回合的伤害应小于回春量 ' + cap + '：' + hit);
    Game.move('right');
    assert(Game.state().hero.hp === D.hero.hpMax, '满血时回春不应超上限：' + Game.state().hero.hp);
  });

  test('规则：怪物不掉落任何东西', function () {
    assert(Game.tower[10].rows[10].charAt(1) === 'm', '第 10 层首领不在 (1,10)');
    craft(function (s) {
      equipped(s);
      s.floor = 10; s.maxFloor = 10;
      s.hero.x = 2; s.hero.y = 10; s.hero.atkPts = 1000;
    });
    var ev = Game.move('left');
    assert(ev[0].type === 'battle', '应打首领，实际 ' + ev[0].type + ' ' + (ev[0].message || ''));
    assert(!ev.some(function (e) { return e.type === 'drop'; }), '不应有掉落事件');
    assert(Object.keys(Game.snapshot().hero.bag).length === 0, '背包应为空');
    Object.keys(D.types).forEach(function (k) { assert(!D.types[k].drop, D.types[k].name + ' 还有掉落'); });
  });

  /* ---------- 6. 存档 ---------- */

  test('存档：往返一致，篡改被拒绝', function () {
    Game.newGame();
    ['up', 'up', 'up', 'up', 'left', 'up'].forEach(function (d) { Game.move(d); });
    var a = JSON.stringify(Game.snapshot());
    Game.newGame();
    localStorage.setItem(D.saveKey, a);
    assert(Game.load(), '读不回来');
    assert(JSON.stringify(Game.snapshot()) === a, '读回来不一致');
    function bad(mut, why) {
      var s = JSON.parse(a);
      mut(s);
      assert(!Game.validSave(s), why);
    }
    bad(function (s) { s.hero.gold = -5; }, '负金币应被拒绝');
    bad(function (s) { s.maps[3][0] = '.' + s.maps[3][0].slice(1); }, '拆墙应被拒绝');
    bad(function (s) { s.maps[0][6] = s.maps[0][6].replace('G', '.'); }, '删引路人应被拒绝');
    bad(function (s) {
      var r = s.maps[5];
      for (var y = 1; y < 12; y++) {
        var x = r[y].indexOf('.');
        if (x > 0) { r[y] = r[y].slice(0, x) + 'J' + r[y].slice(x + 1); return; }
      }
    }, '凭空加怪应被拒绝');
    bad(function (s) { s.hero.weapon.runes = ['r_atk']; }, '白装插符文应被拒绝');
    bad(function (s) { s.hero.hp = 99999; }, '生命超上限应被拒绝');
    bad(function (s) { s.hero.gear = false; s.maxFloor = 3; }, '没装备却上过楼应被拒绝');
  });

  test('检查点：第一次到第 11 层时生成，能读回', function () {
    Game.newGame();
    assert(!Game.checkpointInfo(), '新游戏不应有检查点');
    craft(function (s) {
      equipped(s);
      s.floor = 10; s.maxFloor = 10;
      s.maps[10][10] = s.maps[10][10].slice(0, 1) + '.' + s.maps[10][10].slice(2);
      s.hero.x = 1; s.hero.y = 10;
    });
    var ev = Game.move('down');
    assert(ev.some(function (e) { return e.type === 'checkpoint'; }), '没有检查点事件');
    assert(Game.checkpointInfo().n === 11, '检查点层号');
    Game.lampTo(0);
    assert(Game.loadCheckpoint() && Game.state().floor === 11, '读检查点');
    Game.newGame();
    assert(!Game.checkpointInfo(), '新游戏应清掉检查点');
  });

  test('调试模式：开局生命 0、生命可为负、存档与正常存档分开', function () {
    try {
      Game.setDebug(true);
      assert(Game.saveKey() === D.saveKey + '.debug', '调试模式应使用单独的存档键');
      Game.newGame();
      assert(Game.state().debug && Game.state().hero.hp === 0, '开局生命应为 0：' + Game.state().hero.hp);
      ['up', 'up', 'up', 'left', 'up'].forEach(function (d) { Game.move(d); });
      var st = Game.state();
      assert(st.hero.gear && st.hero.hp === 0, '领装备后仍应是 0 生命：' + JSON.stringify({ gear: st.hero.gear, hp: st.hero.hp }));
      var spot = spotOn(Game.tower[1].rows);
      var s = Game.snapshot();
      s.floor = 1; s.maxFloor = 1; s.hero.x = spot.x; s.hero.y = spot.y;
      localStorage.setItem(Game.saveKey(), JSON.stringify(s));
      assert(Game.load(), '调试存档读不进来');
      var info = Game.battle(spot.id);
      assert(info.canWin && info.damage > 0, '0 生命也应能打：' + JSON.stringify({ canWin: info.canWin, damage: info.damage }));
      var ev = Game.move('right');
      assert(ev[0].type === 'battle', '应发生战斗：' + JSON.stringify(ev[0]));
      var hp = Game.state().hero.hp;
      assert(hp === -info.damage, '生命应变成负数：' + hp);
      var dbg = Game.snapshot();
      assert(Game.validSave(dbg) && Game.load() && Game.state().hero.hp === hp, '负生命的调试存档应能读回');
      Game.setDebug(false);
      assert(!Game.validSave(dbg), '正常模式不应接受调试存档');
      assert(Game.saveKey() === D.saveKey, '退出调试后应回到正常存档键');
      return '打完' + info.name + '后生命 ' + hp;
    } finally {
      Game.setDebug(false);
    }
  });

  /* ---------- 7. 自动试玩 ---------- */

  var DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  var stats = { heals: 0, healGold: 0, runesBought: 0, byFloor: [0, 0, 0, 0, 0, 0, 0, 0] };

  function bfs(st) {
    var N = D.size;
    var start = st.hero.x + ',' + st.hero.y;
    var prev = {};
    prev[start] = null;
    var q = [[st.hero.x, st.hero.y]];
    var reach = [];
    while (q.length) {
      var p = q.shift();
      reach.push(p);
      Object.keys(DIRS).forEach(function (d) {
        var x = p[0] + DIRS[d][0], y = p[1] + DIRS[d][1];
        if (x < 0 || y < 0 || x >= N || y >= N) return;
        var k = x + ',' + y;
        if (k in prev || Game.tile(x, y) !== '.') return;
        prev[k] = { from: p[0] + ',' + p[1], dir: d };
        q.push([x, y]);
      });
    }
    return { prev: prev, reach: reach };
  }

  function pathTo(b, x, y) {
    var dirs = [];
    var k = x + ',' + y;
    while (b.prev[k]) { dirs.unshift(b.prev[k].dir); k = b.prev[k].from; }
    return dirs;
  }

  function frontier(b) {
    var seen = {}, list = [];
    b.reach.forEach(function (p) {
      Object.keys(DIRS).forEach(function (d) {
        var x = p[0] + DIRS[d][0], y = p[1] + DIRS[d][1];
        var k = x + ',' + y;
        if (seen[k]) return;
        var ch = Game.tile(x, y);
        if (ch === '#' || ch === '.' || ch === '<') return;
        seen[k] = true;
        list.push({ x: x, y: y, ch: ch, path: pathTo(b, p[0], p[1]).concat([d]) });
      });
    });
    return list;
  }

  /* 每件装备有空槽时买哪种符文（按插槽序号轮换） */
  /* 属性点分配：攻击点数保持在生命点数的 ATK_SHARE 倍左右（1 = 攻击:生命 1:1，即 5.1 的「正常进度」） */
  var ATK_SHARE = 1;
  window.setAtkShare = function (k) { ATK_SHARE = k; };
  var RUNE_PLAN = {
    weapon: ['r_true', 'r_atk', 'r_true', 'r_atk'],
    armor: ['r_block', 'r_def', 'r_block', 'r_guard'],
    charm: ['r_vigor', 'r_regen', 'r_vigor', 'r_life']
  };

  /* 花钱：总是买「最便宜的一项」，留够一次中回复的钱。候选：强化、突破、给空槽买符文、强化/突破已插的符文 */
  function spend() {
    var st = Game.state();
    if (st.hero.points > 0) {
      /* 攻击与生命按 ATK_SHARE : 1 交替 */
      for (var pi = 0; pi < st.hero.points; pi++) {
        var h0 = Game.state().hero;
        Game.allocate(h0.atkPts < ATK_SHARE * (h0.hpPts + 1) ? { atk: 1 } : { hp: 1 });
      }
    }
    var guard = 0;
    while (guard++ < 500) {
      var eq = Game.equip();
      if (!eq.gear) return;
      var gold = Game.state().hero.gold;
      var reserve = Game.healPrice('heal_m');
      var opts = [];
      Game.shop().forEach(function (g) {
        if ((g.id === 'enh_w' || g.id === 'enh_a') && g.canBuy) opts.push({ cost: g.price, run: function () { return Game.buy(g.id); } });
      });
      D.equips.forEach(function (w) {
        var e = eq[w];
        if (e.canBreak) opts.push({ cost: e.breakPrice, run: function () { return Game.upgradeQuality(w); } });
        if (e.runes.length < e.slots) {
          var id = plan[w][e.runes.length];
          opts.push({ cost: D.runes[id].price, run: function () {
            var r = Game.buy(id);
            if (r.ok) { stats.runesBought++; Game.socket(w, id); }
            return r;
          } });
        }
      });
      eq.runes.forEach(function (r) {
        if (!r.socketed) return;
        if (r.upPrice !== null) opts.push({ cost: r.upPrice, run: function () { return Game.upgradeRune(r.id); } });
        else if (r.breakPrice !== null) opts.push({ cost: r.breakPrice, run: function () { return Game.breakRune(r.id); } });
      });
      opts = opts.filter(function (o) { return gold - o.cost >= reserve; });
      if (!opts.length) break;
      opts.sort(function (x, y) { return x.cost - y.cost; });
      if (!opts[0].run().ok) break;
    }
  }

  /* 买最小的一份能让生命超过 need 的回复 */
  function healFor(need) {
    for (var i = 0; i < D.heals.length; i++) {
      var st = Game.state().hero;
      var hl = D.heals[i];
      if (Math.min(st.hpMax, st.hp + Math.round(st.hpMax * hl.pct / 100)) <= need) continue;
      var price = Game.healPrice(hl.id);
      if (Game.buy(hl.id).ok) { stats.heals++; stats.healGold += price; stats.byFloor[Math.min(6, Math.floor((Game.state().floor - 1) / 10))]++; return true; }
    }
    return false;
  }

  function walk(path) { for (var i = 0; i < path.length; i++) Game.move(path[i]); }

  var plan = RUNE_PLAN;

  function autoplay(maxActions, runePlan) {
    plan = runePlan || RUNE_PLAN;
    Game.newGame();
    stats = { heals: 0, healGold: 0, runesBought: 0, byFloor: [0, 0, 0, 0, 0, 0, 0, 0], minAtk: Infinity, minHp: Infinity, fights: [] };
    var actions = 0, stuck = '';
    while (actions < maxActions) {
      spend();
      var st = Game.state();
      if (st.won) break;
      var f = frontier(bfs(st));
      var pick = null;
      if (!st.hero.gear) pick = f.filter(function (t) { return t.ch === 'G'; })[0] || null;
      var mons = [];
      if (!pick) {
        mons = f.filter(function (t) { return G.species[t.ch]; }).map(function (t) {
          t.info = Game.battle(t.ch);
          return t;
        });
        var win = mons.filter(function (t) { return t.info.canWin; });
        win.sort(function (a, b) { return a.info.damage - b.info.damage; });
        pick = win[0] || null;
        if (pick) {
          /* 5.1 的约束：怪物攻击 ≥ 主角攻击 50%，怪物生命 ≥ 主角最大生命 10% */
          stats.minAtk = Math.min(stats.minAtk, pick.info.atk / st.hero.atk);
          stats.minHp = Math.min(stats.minHp, pick.info.hp / st.hero.hpMax);
          stats.fights.push({ lv: pick.info.lv, atk: st.hero.atk, matk: pick.info.atk, turns: pick.info.turns, damage: pick.info.damage, hpMax: st.hero.hpMax });
        }
      }
      if (!pick) pick = f.filter(function (t) { return t.ch === '>' || t.ch === '*'; })[0] || null;
      if (!pick && mons.length) {
        var near = mons.filter(function (t) { return t.info.canHit && t.info.damage < st.hero.hpMax; });
        near.sort(function (a, b) { return a.info.damage - b.info.damage; });
        if (near.length && healFor(near[0].info.damage)) { actions++; continue; }
      }
      if (!pick) {
        stuck = mons.length
          ? '打不过：' + mons.slice(0, 4).map(function (t) { return t.info.name + '(损失 ' + t.info.damage + ')'; }).join('、') +
            ' · 生命 ' + st.hero.hp + '/' + st.hero.hpMax + ' · 金币 ' + st.hero.gold
          : '没有可做的事';
        break;
      }
      walk(pick.path);
      actions++;
    }
    var s = Game.state();
    var eq = Game.equip();
    return {
      won: s.won, floor: s.maxFloor, lv: s.hero.lv, hp: s.hero.hp, hpMax: s.hero.hpMax,
      atk: s.hero.atk, armor: s.hero.armor, gold: s.hero.gold, steps: s.steps, stuck: stuck,
      heals: stats.heals, healGold: stats.healGold, runesBought: stats.runesBought, regen: s.hero.regen, byFloor: stats.byFloor.slice(0, 7),
      quality: eq.weapon.qualityName + ' / ' + eq.armor.qualityName + ' / ' + eq.charm.qualityName,
      enh: eq.weapon.enh + ' / ' + eq.armor.enh,
      minAtk: stats.minAtk, minHp: stats.minHp, fights: stats.fights
    };
  }

  function runPlay() {
    var t0 = Date.now();
    var r = autoplay(30000);
    var pct = function (x) { return isFinite(x) ? Math.round(x * 100) + '%' : '—'; };
    var n = r.fights.length || 1;
    var ratios = r.fights.map(function (f) { return f.matk / f.atk; }).sort(function (a, b) { return a - b; });
    var avgDmg = r.fights.reduce(function (s, f) { return s + f.damage / f.hpMax; }, 0) / n;
    var avgTurns = r.fights.reduce(function (s, f) { return s + f.turns; }, 0) / n;
    report('info', '自动试玩（贪心：先打损失最小的怪 → 上楼 → 打不过就买回复；点数攻击:生命 = 1:1 交替；留一次中回复的钱，其余每次买最便宜的强化 / 突破 / 符文）',
      '打了 ' + r.fights.length + ' 场：平均每场 ' + avgTurns.toFixed(2) + ' 回合、掉 ' + pct(avgDmg) + ' 最大生命；' +
      '怪物攻击 / 主角攻击 中位 ' + pct(ratios[Math.floor(ratios.length / 2)]) + '（最低 ' + pct(r.minAtk) + '）；怪物生命 / 主角最大生命 最低 ' + pct(r.minHp) + '（要求 ≥ 10%）\n' +
      (r.won ? '通关！' : '最高到第 ' + r.floor + ' 层') +
      ' · Lv' + r.lv + ' · 生命 ' + r.hp + '/' + r.hpMax + ' · 攻击 ' + r.atk + ' · 护甲 ' + r.armor + ' · 金币 ' + r.gold + ' · ' + r.steps + ' 步' +
      '\n买回复 ' + r.heals + ' 次（共 ' + r.healGold + ' 金；按每十层：' + r.byFloor.join(' / ') + '）· 买符文 ' + r.runesBought + ' 枚· 装备 ' + r.quality + ' · 强化 ' + r.enh +
      (r.stuck ? '\n停下原因：' + r.stuck : '') + '\n用时 ' + (Date.now() - t0) + ' ms');
    window.lastPlay = r;
  }

  try { runPlay(); } catch (e) { report('fail', '自动试玩出错', e.stack || String(e)); failed++; }

  restoreStorage();
  summary.textContent = (failed ? '有 ' + failed + ' 项未通过' : '全部通过') + '（通过 ' + passed + ' 项）';
  summary.style.color = failed ? '#e0625a' : '#74d17a';
  window.selftest = { passed: passed, failed: failed, autoplay: autoplay };

  document.getElementById('play').addEventListener('click', function () {
    try { runPlay(); } finally { restoreStorage(); }
  });
})();
