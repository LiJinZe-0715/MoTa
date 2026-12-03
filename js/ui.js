/* js/ui.js —— 面板、弹窗、输入与启动（DESIGN 第 11 章） */
(function () {
  'use strict';

  var D = window.MT_DATA;
  var Game = window.Game;
  var Render = window.Render;
  var Species = window.MapGen.species;
  var Sprites = window.Sprites;

  /* 调试模式：地址后加 ?debug=1（或 ?debug）开启，必须在读存档之前设定 */
  var DEBUG = /(?:^|[?&])debug(?:=(?:1|true|on))?(?:&|$)/i.test(window.location.search);
  if (DEBUG) Game.setDebug(true);
  var LOG_KEY = 'mota2.log.v1' + (DEBUG ? '.debug' : '');
  var LOG_MAX = 50;
  var REPEAT_MS = 95;

  var el = {};
  var modal = null;          /* 当前弹窗名 */
  var started = false;
  var pend = { atk: 0, hp: 0 };
  var logs = [];
  var lastStep = 0;
  var padTimer = null;
  var tab = 'shop';

  /* ---------- DOM 小工具 ---------- */

  function $(id) { return document.getElementById(id); }

  /* h('div.cls', { attrs }, children...) */
  function h(tag, attrs) {
    var parts = tag.split('.');
    var node = document.createElement(parts[0] || 'div');
    if (parts.length > 1) node.className = parts.slice(1).join(' ');
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'text') node.textContent = v;
        else if (k === 'style') node.setAttribute('style', v);
        else if (k.indexOf('on') === 0) node.addEventListener(k.slice(2), v);
        else if (k === 'disabled' || k === 'hidden') node[k] = !!v;
        else node.setAttribute(k, v === true ? '' : v);
      });
    }
    for (var i = 2; i < arguments.length; i++) append(node, arguments[i]);
    return node;
  }

  function append(node, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { append(node, c); }); return; }
    node.appendChild(typeof child === 'string' || typeof child === 'number' ? document.createTextNode(String(child)) : child);
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function fmt(n) { return Number(n).toLocaleString('en-US'); }

  function nudge() {
    el.wrap.classList.remove('is-nudge');
    void el.wrap.offsetWidth;
    el.wrap.classList.add('is-nudge');
  }

  /* ---------- 札记 ---------- */

  function loadLogs() {
    try {
      var raw = localStorage.getItem(LOG_KEY);
      var list = raw ? JSON.parse(raw) : [];
      logs = Array.isArray(list) ? list.filter(function (x) { return x && typeof x.t === 'string'; }).slice(0, LOG_MAX) : [];
    } catch (e) { logs = []; }
  }

  function saveLogs() {
    try { localStorage.setItem(LOG_KEY, JSON.stringify(logs)); } catch (e) { /* 忽略 */ }
  }

  function log(text, kind) {
    if (!text) return;
    logs.unshift({ t: String(text), k: kind || 'info' });
    if (logs.length > LOG_MAX) logs.length = LOG_MAX;
    saveLogs();
    renderLog();
  }

  function renderLog() {
    clear(el.log);
    logs.forEach(function (m) { el.log.appendChild(h('li.k-' + m.k, { text: m.t })); });
  }

  /* ---------- 左栏 ---------- */

  function renderHero(st) {
    var hero = st.hero;
    var fi = Game.floorInfo();
    el.region.textContent = fi.index === 0 ? '塔底 · 入口层' : fi.regionName + ' · 第 ' + fi.n + ' / ' + st.top + ' 层';
    el.floorTitle.textContent = fi.title;
    el.floorLv.textContent = fi.index === 0 ? '引路人在这里等你' : fi.templateName + ' · 怪物 Lv' + fi.lv + (fi.boss ? ' · 首领 Lv' + (fi.lv + D.monster.bossLvBonus) : '');
    el.steps.textContent = fmt(st.steps);
    el.lv.textContent = hero.lv;
    el.expBar.style.width = Math.min(100, hero.exp / hero.expNeed * 100) + '%';
    el.expText.textContent = hero.exp + ' / ' + hero.expNeed;
    el.hp.textContent = fmt(hero.hp);
    el.hpMax.textContent = '/ ' + fmt(hero.hpMax);
    el.hpBar.style.width = Math.max(0, Math.min(100, hero.hp / hero.hpMax * 100)) + '%';
    el.hp.classList.toggle('is-neg', hero.hp < 0);
    el.atk.textContent = fmt(hero.atk);
    el.armor.textContent = fmt(hero.armor);
    el.armorRed.textContent = '减伤 ' + (hero.armorRed * 100).toFixed(1) + '%';
    el.gold.textContent = fmt(hero.gold);
    var ex = [];
    if (!hero.gear) ex.push('还没有装备：去找引路人');
    else ex.push('武器攻击 ' + hero.weaponAtk + (hero.atkPct ? ' × ' + (100 + hero.atkPct) + '%' : ''));
    if (hero.armorPct) ex.push('护甲 +' + hero.armorPct + '%');
    if (hero.hpPct) ex.push('生命 +' + hero.hpPct + '%');
    if (hero.hpFlat) ex.push('体魄 +' + hero.hpFlat);
    if (hero.pen) ex.push('破甲 ' + hero.pen + '%');
    if (hero.flatPen) ex.push('穿甲 ' + hero.flatPen);
    if (hero.trueDmg) ex.push('真伤 ' + hero.trueDmg);
    if (hero.reduce) ex.push('减伤 ' + hero.reduce + '%');
    if (hero.block) ex.push('格挡 ' + hero.block);
    if (hero.regen) ex.push('回春 ' + hero.regen + '%');
    el.extras.textContent = ex.join(' · ');
    el.lampUp.disabled = !Game.canLampStep('up');
    el.lampDown.disabled = !Game.canLampStep('down');
  }

  function renderAlloc(st) {
    var hero = st.hero;
    var used = pend.atk + pend.hp;
    var left = hero.points - used;
    el.pointsLeft.textContent = left;
    el.pointsLeft.classList.toggle('is-zero', left === 0);
    el.alloc.classList.toggle('is-empty', hero.points === 0);
    clear(el.allocRows);
    [
      ['atk', '攻击 %', '+' + hero.atkPct + '%', function (n) { return '+' + n * D.level.pointAtkPct + '%'; }],
      ['hp', '最大生命 %', fmt(hero.hpMax), function (n) { return '+' + n * D.level.pointHpPct + '%'; }]
    ].forEach(function (r) {
      var key = r[0];
      el.allocRows.appendChild(h('div.alloc-row', null,
        h('span.name', { text: r[1] }),
        h('span.val', null, r[2], pend[key] ? h('em', { text: ' ' + r[3](pend[key]) }) : null),
        h('span.ctl', null,
          h('button.btn.btn-sm', { type: 'button', disabled: !pend[key], onclick: function () { pend[key] = Math.max(0, pend[key] - 1); refresh(); } }, '−'),
          h('button.btn.btn-sm', { type: 'button', disabled: left < 1, onclick: function () { pend[key] += 1; refresh(); } }, '+1'),
          h('button.btn.btn-sm', { type: 'button', disabled: left < 1, onclick: function () { pend[key] += left; refresh(); } }, '全部'))));
    });
    el.allocOk.disabled = used === 0 || st.won;
    el.allocClear.disabled = used === 0;
  }

  /* ---------- 右栏：商店 ---------- */

  function renderShop() {
    clear(el.paneShop);
    var group = null;
    var healNo = 0;
    Game.shop().forEach(function (g) {
      var hotkey = g.group === '回复' ? h('kbd', { text: String(++healNo) }) : null;
      if (g.group !== group) {
        group = g.group;
        el.paneShop.appendChild(h('p.group-title', { text: group }));
      }
      el.paneShop.appendChild(h('div.goods', null,
        h('span.g-ico', null, Sprites.icon(goodsIcon(g.id), 30)),
        h('span.label', null, g.label, hotkey, g.note ? h('span.note', { text: g.note }) : null),
        h('button.btn.buy', { type: 'button', disabled: !g.canBuy, onclick: function () { act(Game.buy(g.id)); } },
          g.price === null ? '—' : h('span.price', { text: fmt(g.price) + ' 金' })),
        h('span.desc', { text: g.desc })));
    });
  }

  /* ---------- 右栏：装备 ---------- */

  function renderGear(st) {
    clear(el.paneGear);
    var eq = Game.equip();
    D.equips.forEach(function (which) {
      var g = eq[which];
      var slots = [];
      for (var i = 0; i < g.slots; i++) {
        var r = g.runes[i];
        slots.push(r
          ? h('button.slot.is-full', {
            type: 'button', title: '点击取下', 'data-i': i,
            onclick: (function (idx) { return function () { act(Game.unsocket(which, idx)); }; })(i)
          }, r.name + ' · ' + r.desc)
          : h('span.slot', { text: '空插槽（' + g.accepts + '）' }));
      }
      var line = !eq.gear ? '还没领到，去入口层找引路人'
        : g.enhanceable
          ? g.statName + ' ' + g.value + ' · 已强化 ' + g.enh + ' 次（本品质 ' + (g.enh - 10 * g.quality) + '/10，每次 +' + g.step + '，在商店强化）'
          : '不加属性，不能强化，可直接突破';
      var breakBtn = null;
      if (g.nextName && eq.gear) {
        breakBtn = h('div.row-btns', null, h('button.btn.btn-sm', {
          type: 'button', disabled: !g.canBreak,
          title: g.needEnh ? '本品质还差 ' + g.needEnh + ' 次强化' : '',
          onclick: function () { act(Game.upgradeQuality(which)); }
        }, '突破为' + g.nextName.split(' ')[0] + ' · ' + fmt(g.breakPrice) + ' 金' + (g.needEnh ? '（还差 ' + g.needEnh + ' 次强化）' : '')));
      }
      el.paneGear.appendChild(h('div.gear', { style: '--q:' + g.color },
        h('h4', null, h('span', null, Sprites.icon({ weapon: 'atk', armor: 'armor', charm: 'charm' }[which], 26), g.name), h('small', { text: g.qualityName })),
        h('p', { text: line + (eq.gear ? ' · 插' + g.accepts + '符文' : '') }),
        g.slots ? h('div.slots', null, slots) : h('p', { text: '白色品质没有符文插槽，突破一次多一个' }),
        g.nextName ? breakBtn : h('p', { text: '已是最高品质' })));
    });

    el.paneGear.appendChild(h('p.group-title', { text: '符文' }));
    if (!eq.runes.length) {
      el.paneGear.appendChild(h('p.empty', { text: '还没有符文，去商店买。买过的符文在这里强化和突破。' }));
    }
    var cat = null;
    eq.runes.forEach(function (r) {
      if (r.cat !== cat) {
        cat = r.cat;
        el.paneGear.appendChild(h('p.rune-cat', { text: r.catName + '类 · 插' + eq[r.slot].name }));
      }
      var target = eq[r.slot];
      var canSocket = r.bag > 0 && target.runes.length < target.slots && !st.won;
      var growBtn = r.maxed
        ? h('button.btn.btn-sm', { type: 'button', disabled: true }, '已到顶')
        : r.breakPrice !== null
          ? h('button.btn.btn-sm', {
            type: 'button', disabled: st.won || st.hero.gold < r.breakPrice,
            onclick: function () { act(Game.breakRune(r.id)); }
          }, '突破 ' + fmt(r.breakPrice) + ' 金')
          : h('button.btn.btn-sm', {
            type: 'button', disabled: st.won || st.hero.gold < r.upPrice,
            onclick: function () { act(Game.upgradeRune(r.id)); }
          }, '强化 ' + fmt(r.upPrice) + ' 金');
      el.paneGear.appendChild(h('div.rune', { style: 'border-left:3px solid ' + r.color },
        h('div.rune-head', null,
          h('b', null, Sprites.icon('rune:' + r.id, 24), r.name, h('small', { style: 'color:' + r.color, text: r.tierName.split(' ')[0] + ' · 强化 ' + r.inTier + '/10' })),
          h('span', { text: '背包 ' + r.bag + ' · 已插 ' + r.socketed })),
        h('p', { text: r.desc + '（累计强化 ' + r.steps + ' 次）' }),
        h('div.row-btns', null,
          h('button.btn.btn-sm', {
            type: 'button', disabled: !canSocket,
            title: target.slots ? '' : target.name + '还是白色，没有插槽',
            onclick: function () { act(Game.socket(r.slot, r.id)); }
          }, '插' + target.name),
          growBtn,
          h('button.btn.btn-sm', { type: 'button', disabled: !r.bag || st.won, onclick: function () { act(Game.sellRune(r.id)); } }, '卖 ' + r.sellPrice + ' 金'))));
    });
  }

  function setTab(name) {
    tab = name;
    var tabs = document.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle('is-on', tabs[i].getAttribute('data-tab') === name);
    var panes = document.querySelectorAll('.pane');
    for (var j = 0; j < panes.length; j++) panes[j].hidden = panes[j].getAttribute('data-pane') !== name;
  }

  /* ---------- 总刷新 ---------- */

  function refresh() {
    var st = Game.state();
    var maxPend = st.hero.points;
    var used = pend.atk + pend.hp;
    if (used > maxPend) pend = { atk: 0, hp: 0 };
    renderHero(st);
    renderAlloc(st);
    renderShop();
    renderGear(st);
    Render.draw();
    if (modal === 'codex') openCodex();
  }

  /* 操作类接口的结果 */
  function act(res) {
    if (!res) return;
    log(res.message, res.ok ? 'good' : 'warn');
    if (!res.ok) nudge();
    else {
      var st = Game.state();
      Render.flash(st.hero.x, st.hero.y);
    }
    refresh();
  }

  /* ---------- 事件 ---------- */

  function handle(events, before) {
    if (before) Render.play(events, before);
    events.forEach(function (ev) {
      switch (ev.type) {
        case 'blocked':
          if (ev.message) { log(ev.message, ev.reason === 'gear' || ev.reason === 'lamp' ? 'warn' : 'bad'); nudge(); }
          break;
        case 'checkpoint':
          log(ev.message, 'floor');
          break;
        case 'talk':
          if (ev.message) log(ev.message, 'good');
          openTalk(ev);
          break;
        case 'battle':
          log(ev.message, 'battle');
          break;
        case 'drop':
          log(ev.message, 'good');
          break;
        case 'levelup':
          log(ev.message, 'good');
          break;
        case 'stairs':
          log(ev.message, 'floor');
          break;
        case 'win':
          log(ev.message, 'floor');
          openWin();
          break;
      }
    });
    refresh();
  }

  function canAct() { return started && !modal && !Game.state().won; }

  function where() {
    var st = Game.state();
    return { x: st.hero.x, y: st.hero.y, floor: st.floor };
  }

  function step(dir) {
    if (!canAct()) return;
    var b = where();
    handle(Game.move(dir), b);
  }

  function lampStep(dir) {
    if (!canAct()) return;
    var b = where();
    handle(Game.lampStep(dir), b);
  }

  /* ---------- 弹窗 ---------- */

  function openModal(name, node, cls) {
    modal = name;
    clear(el.dialog);
    el.dialog.className = 'dialog' + (cls ? ' ' + cls : '');
    el.dialog.appendChild(node);
    el.overlay.hidden = false;
    hideTip();
    stopPad();
  }

  function closeModal() {
    if (!modal || modal === 'title' || modal === 'win') return;
    modal = null;
    el.overlay.hidden = true;
  }

  function forceClose() {
    modal = null;
    el.overlay.hidden = true;
  }

  function closeBtn(label) {
    return h('button.btn', { type: 'button', onclick: closeModal }, label || '关闭');
  }

  function openTitle() {
    var has = Game.hasSave();
    var cp = Game.checkpointInfo();
    var info = null;
    if (has) {
      try {
        var s = JSON.parse(localStorage.getItem(Game.saveKey()));
        info = (s.floor ? '第 ' + s.floor + ' 层' : '入口层') + ' · Lv' + s.hero.lv + ' · ' + s.steps + ' 步' + (s.won ? ' · 已通关' : '');
      } catch (e) { info = null; }
    }
    openModal('title', h('div', null,
      h('div.title-mark.brand-mark'),
      h('h2.big-title', { text: '魔塔2' }),
      h('p.lead', { text: '七十层，地图上没有道具，路都由怪物把守。打怪升级、加点、强化武器和护甲、镶嵌符文，算清每一步，点亮塔顶的灯芯。' }),
      DEBUG ? h('p.debug-note', { text: '调试模式：开局生命为 0，生命可以是负数，撞上任何怪都会打。调试存档与正常存档分开保存；去掉地址里的 ?debug=1 即回到正常模式。' }) : null,
      h('div.foot', null,
        has ? h('button.btn.btn-main', { type: 'button', onclick: continueGame }, '继续 · ' + (info || '读取存档')) : null,
        cp ? h('button.btn', { type: 'button', onclick: confirmCheckpoint }, '回到检查点 · 第 ' + cp.n + ' 层 · Lv' + cp.lv) : null,
        h('button.btn' + (has ? '' : '.btn-main'), { type: 'button', onclick: function () { has ? confirmNew() : startNew(); } }, '新游戏'),
        h('button.btn.btn-quiet', { type: 'button', onclick: function () { openHelp(true); } }, '玩法说明'),
        started ? h('button.btn.btn-quiet', { type: 'button', onclick: forceClose }, '返回游戏') : null)), 'is-title');
  }

  function confirmNew() {
    openModal('confirm', h('div', null,
      h('h2', { text: '开始新游戏？' }),
      h('p.lead', { text: '当前存档会被覆盖，无法恢复。' }),
      h('div.foot', null,
        h('button.btn', { type: 'button', onclick: openTitle }, '取消'),
        h('button.btn.btn-danger', { type: 'button', onclick: startNew }, '覆盖并开始'))));
  }

  function confirmCheckpoint() {
    var cp = Game.checkpointInfo();
    if (!cp) { openTitle(); return; }
    openModal('confirm', h('div', null,
      h('h2', { text: '回到第 ' + cp.n + ' 层的检查点？' }),
      h('p.lead', { text: '回到第一次踏上第 ' + cp.n + ' 层时的状态（Lv' + cp.lv + '，' + cp.steps + ' 步）。当前进度会被覆盖，无法恢复。' }),
      h('div.foot', null,
        h('button.btn', { type: 'button', onclick: openTitle }, '取消'),
        h('button.btn.btn-danger', { type: 'button', onclick: backToCheckpoint }, '回到检查点'))));
  }

  function backToCheckpoint() {
    if (!Game.loadCheckpoint()) {
      log('检查点无法读取。', 'bad');
      openTitle();
      return;
    }
    pend = { atk: 0, hp: 0 };
    started = true;
    forceClose();
    log('回到检查点：' + Game.floorName(), 'floor');
    refresh();
  }

  function startNew() {
    Game.newGame();
    logs = [];
    pend = { atk: 0, hp: 0 };
    started = true;
    forceClose();
    log('你站在塔底的入口层。先去和引路人说话，领取武器和护甲。', 'floor');
    refresh();
  }

  function continueGame() {
    if (!Game.load()) {
      log('存档无法读取，请开始新游戏。', 'bad');
      openTitle();
      return;
    }
    loadLogs();
    pend = { atk: 0, hp: 0 };
    started = true;
    forceClose();
    log('回到 ' + Game.floorName(), 'floor');
    refresh();
    if (Game.state().won) openWin();
  }

  function dmgCell(m) {
    if (!m.canHit) return h('td.dmg-bad', { text: '打不动' });
    if (!m.canWin) return h('td.dmg-bad', { text: fmt(m.damage) + ' 致死' });
    if (m.damage === 0) return h('td.dmg-zero', { text: '0' });
    return h('td', { text: fmt(m.damage) });
  }

  function glyph(m) {
    return Sprites.icon(m.id, 34);
  }

  function openCodex() {
    var list = Game.floorMonsters();
    var st = Game.state();
    var total = 0, blocked = 0;
    list.forEach(function (m) { if (m.canWin) total += m.damage * m.count; else blocked += m.count; });
    var body = list.length
      ? h('div.codex-wrap', null, h('table.codex', null,
        h('thead', null, h('tr', null,
          ['怪物', 'Lv', '生命', '攻击', '护甲', '金币', '经验', '回合', '损失', '加攻'].map(function (t) { return h('th', { text: t }); }))),
        h('tbody', null, list.map(function (m) {
          var extra = m.boss ? '首领 · 奖励 ×5' : m.elite ? m.typeName + ' · 精英，奖励 ×2' : m.typeName;
          return h('tr', null,
            h('td', null, h('span.who', null, glyph(m), h('span', null, m.name + ' ×' + m.count, h('small', { text: extra })))),
            h('td', { text: m.lv }), h('td', { text: fmt(m.hp) }), h('td', { text: m.atk }), h('td', { text: m.armor }),
            h('td', { text: m.gold }), h('td', { text: m.exp }),
            h('td', { text: m.turns === null ? '—' : m.turns }),
            dmgCell(m),
            h('td', { title: '再加多少攻击能少打一回合', text: m.nextAtk === null ? '—' : '+' + m.nextAtk }));
        }))))
      : h('p.empty', { text: '这一层的怪物已经清空了。' });
    var node = h('div', null,
      h('h2', { text: '怪物手册 · ' + Game.floorName() }),
      h('p.lead', { text: '按当前属性计算。打光本层可打的怪共损失 ' + fmt(total) + ' 生命（现有 ' + fmt(st.hero.hp) + '）' + (blocked ? '，另有 ' + blocked + ' 只暂时打不了' : '') + '。「加攻」= 再加多少攻击能少打一回合。' }),
      body,
      h('div.foot', null, closeBtn()));
    if (modal === 'codex') { clear(el.dialog); el.dialog.appendChild(node); return; }
    openModal('codex', node);
  }

  function openTravel() {
    if (!canAct()) return;
    var st = Game.state();
    var list = h('div.travel-list');
    var region = -1;
    Game.visited().forEach(function (f) {
      var rk = f.index === 0 ? -2 : f.region;
      if (rk !== region) {
        region = rk;
        list.appendChild(h('p.travel-region', { text: f.index === 0 ? '入口' : D.regions[f.region].name }));
      }
      list.appendChild(h('button.travel-btn', {
        type: 'button', disabled: f.index === st.floor,
        onclick: function () { forceClose(); var b = where(); handle(Game.lampTo(f.index), b); }
      }, h('b', { text: f.n }), f.name));
    });
    openModal('travel', h('div', null,
      h('h2', { text: '引路灯符' }),
      h('p.lead', { text: '传送到去过的任意一层，落在该层入口。不计步数，随时可用。' }),
      list,
      h('div.foot', null, closeBtn())));
  }

  function openHelp(fromTitle) {
    var R = D.runes;
    var node = h('div.help', null,
      h('h2', { text: '玩法说明' }),
      h('h3', { text: '目标' }),
      h('p', { text: '从入口层出发，爬到第 70 层，踩上塔顶的灯芯。先去入口层找引路人，领取铁剑和铁甲。地图上没有道具，路都由怪物把守：房间之间、走廊拐角、迷宫通道上都站着守卫。' }),
      h('h3', { text: '战斗' }),
      h('ul', null,
        h('li', { text: '撞上怪物即自动结算。双方每回合同时出手（打死怪的那一回合也会挨打），你每回合造成 攻击 × (1 − 怪物护甲减伤)，怪物每回合造成 怪物攻击 × (1 − 你的护甲减伤)。' }),
        h('li', { text: '护甲减伤 = 护甲 ÷ (护甲 + 1000)：1000 护甲挡一半伤害，越往上收益越低；每点护甲大约相当于多 0.1% 最大生命。' }),
        h('li', { text: '怪物格子下方的数字是这一战会损失的生命：绿色 0 是白打，红色表示现在打会死。' }),
        h('li', { text: '游戏里没有死亡：打不过的怪撞上去不会发生战斗。' })),
      h('h3', { text: '成长与回复' }),
      h('ul', null,
        h('li', { text: '升级所需经验 = ' + D.level.expBase + ' × (当前等级 + 1)。升级不回血，只得 ' + D.level.points + ' 个属性点：1 点 = 攻击 +' + D.level.pointAtkPct + '% 或最大生命 +' + D.level.pointHpPct + '%（当前生命同时增加同样多）。' }),
        h('li', { text: '攻击全部来自武器，护甲全部来自防具。商店随时可以强化：武器每次攻击 +' + D.gear.weapon.step + '，护甲每次护甲 +' + D.gear.armor.step + '。' }),
        h('li', { text: '商店卖回复：小回复 20%、中回复 50%、全回复 100% 最大生命，价格随最大生命变化，买大份更划算。按 1 / 2 / 3 快速购买。' }),
        h('li', { text: '装备和符文都有五阶品质：白、绿、蓝、紫、橙。每阶最多强化 10 次，满了在装备页花钱突破到下一阶；装备每突破一次多一个符文插槽。饰品不能强化，直接花钱突破。' }),
        h('li', { text: '怪物不掉落任何东西，只给金币和经验。精英怪（金边）每层至多一只，血多、奖励翻倍；首领（红边）挡在每十层的出口前。所有成长都用金币买。' }),
        h('li', { text: '地图有三种：九宫格、蛇形走廊（一条路走到底，怪全得打）、迷宫（岔路里的怪可以不打）。' })),
      h('h3', { text: '符文（攻击类插武器，防御类插护甲，加血类插饰品）' }),
      h('ul', null, D.runeOrder.map(function (id) {
        return h('li', { text: '【' + D.runeCats[R[id].cat].name + '·插' + D.gear[D.runeCats[R[id].cat].slot].name + '】' + R[id].name + '：每次强化 ' + R[id].fmt.replace('{v}', R[id].per) + '，首次购买送 1 次，满强化 50 次 ' + R[id].fmt.replace('{v}', Math.round(R[id].per * 50 * 10) / 10) + '；' + R[id].price + ' 金' });
      })),
      h('h3', { text: '操作' }),
      h('ul', null,
        h('li', null, h('code', { text: '方向键 / WASD' }), ' 移动，按住连续走；撞向引路人即对话'),
        h('li', null, h('code', { text: 'X' }), ' 怪物手册　', h('code', { text: 'F' }), ' 楼层传送　', h('code', { text: 'Q / E' }), ' 灯符下 / 上一层'),
        h('li', null, h('code', { text: '1 / 2 / 3' }), ' 买小 / 中 / 全回复　', h('code', { text: 'H' }), ' 帮助　', h('code', { text: 'Esc' }), ' 关闭弹窗'),
        h('li', { text: '鼠标悬停或点击怪物查看详细数值；手机上用屏幕方向键。' })),
      h('h3', { text: '存档' }),
      h('ul', null,
        h('li', { text: '每一步都会自动存档。' }),
        h('li', { text: '第一次到达第 11、21、31、41、51、61 层时会另存一个检查点。点数或金币花错、寸步难行时，可以在「菜单」里回到检查点重来。' })),
      h('div.foot', null, h('button.btn', { type: 'button', onclick: fromTitle ? openTitle : closeModal }, fromTitle ? '返回' : '关闭')));
    openModal('help', node);
  }

  function openTalk(ev) {
    openModal('talk', h('div.talk', null,
      h('div.talk-head', null, Sprites.icon('guide', 48), h('h2', { text: '引路人' })),
      ev.lines.map(function (line) { return h('p', { text: line }); }),
      ev.first ? h('p.gift', { text: '获得 ' + D.gear.weapon.name + '（攻击 ' + D.gear.weapon.base + '）、' + D.gear.armor.name + '（护甲 ' + D.gear.armor.base + '）和 ' + D.gear.charm.name + '（饰品，镶嵌加血符文）' }) : null,
      h('div.foot', null, h('button.btn.btn-main', { type: 'button', onclick: closeModal }, ev.first ? '收下，出发' : '知道了'))));
  }

  function openWin() {
    var st = Game.state();
    openModal('win', h('div', null,
      h('div.title-mark.brand-mark'),
      h('h2.big-title', { text: '灯芯重燃' }),
      h('p.lead', { text: '你登上了第 70 层的塔顶。' }),
      h('div.win-stats', null,
        h('div', null, h('span', { text: '等级' }), h('b', { text: 'Lv' + st.hero.lv })),
        h('div', null, h('span', { text: '剩余生命' }), h('b', { text: fmt(st.hero.hp) })),
        h('div', null, h('span', { text: '步数' }), h('b', { text: fmt(st.steps) })),
        h('div', null, h('span', { text: '攻击 / 护甲' }), h('b', { text: st.hero.atk + ' / ' + st.hero.armor }))),
      h('div.foot', null,
        h('button.btn', { type: 'button', onclick: function () { forceClose(); } }, '看看地图'),
        h('button.btn.btn-main', { type: 'button', onclick: confirmNew }, '再来一局'))), 'is-title');
  }

  /* ---------- 提示框 ---------- */

  function showTip(c) {
    var ch = Game.tile(c.x, c.y);
    if (!Species[ch]) { hideTip(); return; }
    var m = Game.battle(ch);
    clear(el.tip);
    var res = !m.canHit ? '打不动（还没有武器）'
      : !m.canWin ? '会战死：需损失 ' + fmt(m.damage)
        : '损失 ' + fmt(m.damage) + ' 生命 · ' + m.turns + ' 回合';
    append(el.tip, [
      h('h4', null, Sprites.icon(m.id, 30), m.name + ' ', h('small', { text: 'Lv' + m.lv + ' · ' + (m.boss ? '首领' : m.typeName) })),
      h('p', null, '生命 ', h('b', { text: fmt(m.hp) }), ' · 攻 ', h('b', { text: m.atk }), ' · 护甲 ', h('b', { text: m.armor })),
      h('p', null, '金币 ', h('b', { text: m.gold }), ' · 经验 ', h('b', { text: m.exp })),
      h('p', null, h('b', { text: res }))
    ]);
    el.tip.hidden = false;
    var wrap = el.wrap.getBoundingClientRect();
    var left = (c.x + 1) * c.size + 6;
    if (left + 200 > wrap.width) left = c.x * c.size - 206;
    el.tip.style.left = Math.max(0, left) + 'px';
    el.tip.style.top = Math.max(0, Math.min(wrap.height - 110, c.y * c.size)) + 'px';
  }

  function hideTip() { if (el.tip) el.tip.hidden = true; }

  /* ---------- 输入 ---------- */

  var KEY_DIR = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };

  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === 'Escape') { closeModal(); return; }
    var dir = KEY_DIR[k];
    if (dir) {
      e.preventDefault();
      var now = Date.now();
      if (e.repeat && now - lastStep < REPEAT_MS) return;
      lastStep = now;
      step(dir);
      return;
    }
    if (modal) {
      if (k === 'x' && modal === 'codex') closeModal();
      return;
    }
    if (!started) return;
    if (k === 'x') openCodex();
    else if (k === 'f') openTravel();
    else if (k === 'h') openHelp(false);
    else if (k === 'q') lampStep('down');
    else if (k === 'e') lampStep('up');
    else if (k === '1' || k === '2' || k === '3') {
      if (!canAct()) return;
      act(Game.buy(D.heals[+k - 1].id));
    }
    else return;
    e.preventDefault();
  }

  function stopPad() {
    if (padTimer) { clearInterval(padTimer); padTimer = null; }
    var pads = document.querySelectorAll('.pad.is-down');
    for (var i = 0; i < pads.length; i++) pads[i].classList.remove('is-down');
  }

  function bindPad(btn) {
    var dir = btn.getAttribute('data-dir');
    btn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      stopPad();
      btn.classList.add('is-down');
      step(dir);
      padTimer = setInterval(function () { step(dir); }, 170);
    });
    btn.addEventListener('click', function (e) { if (e.detail === 0) step(dir); });
  }

  function bind() {
    document.addEventListener('keydown', onKey);
    window.addEventListener('pointerup', stopPad);
    window.addEventListener('pointercancel', stopPad);
    window.addEventListener('blur', stopPad);
    var resizeT = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeT);
      resizeT = setTimeout(Render.resize, 100);
    });
    var pads = document.querySelectorAll('.pad');
    for (var i = 0; i < pads.length; i++) bindPad(pads[i]);

    document.querySelector('.menu').addEventListener('click', onActionClick);
    document.querySelector('.lamp-bar').addEventListener('click', onActionClick);
    var tabs = document.querySelectorAll('.tab');
    for (var t = 0; t < tabs.length; t++) {
      tabs[t].addEventListener('click', function () { setTab(this.getAttribute('data-tab')); });
    }

    el.allocOk.addEventListener('click', function () {
      var p = pend;
      pend = { atk: 0, hp: 0 };
      act(Game.allocate(p));
    });
    el.allocClear.addEventListener('click', function () { pend = { atk: 0, hp: 0 }; refresh(); });

    el.overlay.addEventListener('click', function (e) { if (e.target === el.overlay) closeModal(); });

    el.board.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' || modal) return;
      var c = Render.cellAt(e.clientX, e.clientY);
      if (c) showTip(c); else hideTip();
    });
    el.board.addEventListener('pointerleave', hideTip);
    el.board.addEventListener('click', function (e) {
      if (modal) return;
      var c = Render.cellAt(e.clientX, e.clientY);
      if (!c) return;
      var st = Game.state();
      var dx = c.x - st.hero.x, dy = c.y - st.hero.y;
      if (Math.abs(dx) + Math.abs(dy) === 1) {
        step(dx === 1 ? 'right' : dx === -1 ? 'left' : dy === 1 ? 'down' : 'up');
        hideTip();
        return;
      }
      if (Species[Game.tile(c.x, c.y)]) showTip(c); else hideTip();
    });
  }

  function onActionClick(e) {
    var btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    var a = btn.getAttribute('data-act');
    if (a === 'title') { openTitle(); return; }
    if (a === 'help') { if (!modal) openHelp(false); return; }
    if (!started || modal) return;
    if (a === 'codex') openCodex();
    else if (a === 'travel') openTravel();
    else if (a === 'lamp-up') lampStep('up');
    else if (a === 'lamp-down') lampStep('down');
  }

  /* ---------- 启动 ---------- */

  function cache() {
    var ids = {
      region: 'region', floorTitle: 'floor-title', floorLv: 'floor-lv', steps: 'steps',
      lv: 'lv', expBar: 'exp-bar', expText: 'exp-text', hp: 'hp', hpMax: 'hp-max', hpBar: 'hp-bar', atk: 'atk', armor: 'armor', armorRed: 'armor-red', gold: 'gold',
      extras: 'extras',
      alloc: 'alloc', allocRows: 'alloc-rows', pointsLeft: 'points-left', allocOk: 'alloc-ok', allocClear: 'alloc-clear',
      board: 'board', wrap: 'board-wrap', tip: 'tip',
      paneShop: 'pane-shop', paneGear: 'pane-gear', log: 'log',
      overlay: 'overlay', dialog: 'dialog'
    };
    Object.keys(ids).forEach(function (k) { el[k] = $(ids[k]); });
    el.lampUp = document.querySelector('[data-act="lamp-up"]');
    el.lampDown = document.querySelector('[data-act="lamp-down"]');
  }

  /* 商店商品对应的图标 */
  function goodsIcon(id) {
    if (id === 'enh_w') return 'atk';
    if (id === 'enh_a') return 'armor';
    var m = /^heal_([sml])$/.exec(id);
    if (m) return 'potion:' + { s: 1, m: 2, l: 3 }[m[1]];
    return 'rune:' + id;
  }

  /* 页面里写死的 data-icon 占位：装上会动的图标 */
  function mountStaticIcons() {
    var spots = document.querySelectorAll('[data-icon]');
    for (var i = 0; i < spots.length; i++) {
      var sp = spots[i];
      if (sp.firstChild) continue;
      sp.appendChild(Sprites.icon(sp.getAttribute('data-icon'), +sp.getAttribute('data-size') || 20));
    }
  }

  function boot() {
    if (DEBUG) {
      document.body.classList.add('is-debug');
      var brand = document.querySelector('.brand');
      if (brand) brand.appendChild(h('span.debug-badge', { title: '调试模式：开局生命 0，允许生命为负' }, 'DEBUG'));
    }
    cache();
    bind();
    mountStaticIcons();
    Render.init(el.board);
    refresh();
    renderLog();
    openTitle();
  }

  window.UI = { refresh: refresh, step: step, startNew: startNew, continueGame: continueGame };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
