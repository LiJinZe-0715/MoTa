/* js/data.js —— 《魔塔2》全部数值与名录。与 design/DESIGN.md 逐项一致，改数先改文档。 */
(function () {
  'use strict';

  /* 5.2 怪物类型：bias 倾向，rank 身份（normal / elite / boss），plain 降为普通怪时变成的类型 */
  var TYPES = {
    grunt:  { name: '杂兵', bias: 'bal', rank: 'normal', drop: null, plain: null },
    atk:    { name: '高攻', bias: 'atk', rank: 'normal', drop: null, plain: null },
    def:    { name: '重甲', bias: 'def', rank: 'normal', drop: null, plain: null },
    thick:  { name: '厚皮', bias: 'bal', rank: 'elite', drop: null, plain: 'grunt' },
    heavy:  { name: '破军', bias: 'atk', rank: 'elite', drop: null, plain: 'atk' },
    rage:   { name: '狂暴', bias: 'atk', rank: 'elite', drop: null, plain: 'atk' },
    rock:   { name: '磐石', bias: 'def', rank: 'elite', drop: null, plain: 'def' },
    boss:   { name: '首领', bias: 'bal', rank: 'boss', drop: null, plain: null }
  };

  /* 5.3 名录：[编号, 名字, 字, 颜色, 类型]，按区域分组，顺序即落位顺序 */
  function sp(id, name, glyph, color, type) {
    return { id: id, name: name, glyph: glyph, color: color, type: type };
  }
  var REGIONS = [
    {
      name: '塔基', from: 1, to: 10, color: '#7fa86a',
      species: [
        sp('a', '苔团', '苔', '#5a9e4b', 'grunt'),
        sp('c', '泥浆怪', '泥', '#7a9aa6', 'thick'),
        sp('e', '灰蝠', '蝠', '#8b8fa0', 'atk'),
        sp('f', '石甲虫', '甲', '#a08a5a', 'def'),
        sp('i', '裂石像', '裂', '#8a8f99', 'heavy'),
        sp('j', '巨蛛', '蛛', '#5f6f4f', 'rage'),
        sp('k', '苔石人', '石', '#6e7a66', 'rock'),
        sp('m', '塔基守卫', '基', '#7a808f', 'boss')
      ]
    },
    {
      name: '禁书库', from: 11, to: 30, color: '#9a7ad0',
      species: [
        sp('n', '蠹虫', '虫', '#b8a878', 'grunt'),
        sp('p', '墨灵', '墨', '#4a4f7a', 'thick'),
        sp('q', '纸刃', '纸', '#d8d0c0', 'atk'),
        sp('s', '硬皮书', '书', '#9a6a4a', 'def'),
        sp('t', '铁笔妖', '笔', '#7a6a8a', 'heavy'),
        sp('u', '烛影', '烛', '#d09a4a', 'rage'),
        sp('v', '卷宗像', '卷', '#8a7a9a', 'rock'),
        sp('w', '禁书馆长', '馆', '#7a5a9a', 'boss')
      ]
    },
    {
      name: '钟楼', from: 31, to: 70, color: '#d0a050',
      species: [
        sp('x', '尘仆', '尘', '#9a8a7a', 'grunt'),
        sp('z', '铜钟妖', '钟', '#b08a3a', 'thick'),
        sp('A', '摆锤', '摆', '#c0703a', 'atk'),
        sp('C', '齿轮卫', '轮', '#8a8f7a', 'def'),
        sp('E', '发条骑士', '发', '#9a7a4a', 'heavy'),
        sp('F', '钟鸣魅影', '鸣', '#c8a850', 'rage'),
        sp('I', '钟摆石像', '像', '#8a8f99', 'rock'),
        sp('J', '守钟人', '守', '#806050', 'boss')
      ]
    }
  ];

  /* 9.5 楼层表：[名字, 怪物串]，怪物串形如 "a5 c10" */
  var FLOORS = [
    ['门厅', 'a5 c10'], ['苔廊', 'a5 c7 e3'], ['藏剑间', 'a5 e10'], ['漏水层', 'a5 e4 f6'],
    ['积水回廊', 'a5 f10'], ['裂隙', 'a7 i8'], ['藏盾间', 'a6 i4 j5'], ['风井', 'a6 j7 k2'],
    ['闸前厅', 'a6 k9'], ['守基厅', 'i5 j5 k5'],
    ['入库长廊', 'n10 p5'], ['书架迷宫', 'n10 p5'], ['藏剑间', 'n10 p5'], ['阅览厅', 'n10 p2 q3'],
    ['禁阅区', 'n10 q5'], ['密档室', 'n10 q5'], ['藏盾间', 'n10 q4 s1'], ['烛库', 'n10 s5'],
    ['深架区', 'n10 s5'], ['静书房', 'n10 s5'],
    ['入库长廊·二', 'n6 t9'], ['书架迷宫·二', 'n6 t9'], ['藏剑间·二', 'n6 t9'], ['阅览厅·二', 'n6 t3 u6'],
    ['禁阅区·二', 'n6 u9'], ['密档室·二', 'n5 u10'], ['藏盾间·二', 'n5 u3 v7'], ['静书房·二', 'n5 v10'],
    ['深架区·二', 'n5 v10'], ['馆主厅', 't4 u5 v6'],
    ['登塔口', 'x10 z5'], ['齿轮间', 'x10 z5'], ['藏剑间', 'x10 z5'], ['钟摆廊', 'x10 z5'],
    ['尘积层', 'x10 z5'], ['机芯室', 'x10 z5'], ['藏盾间', 'x10 z4 A1'], ['报刻厅', 'x10 A5'],
    ['满弦室', 'x10 A5'], ['悬钟层', 'x10 A5'],
    ['登塔口·二', 'x10 A5'], ['齿轮间·二', 'x10 A5'], ['藏剑间·二', 'x10 A5'], ['钟摆廊·二', 'x10 A3 C2'],
    ['尘积层·二', 'x10 C5'], ['机芯室·二', 'x10 C5'], ['藏盾间·二', 'x10 C5'], ['报刻厅·二', 'x10 C5'],
    ['满弦室·二', 'x10 C5'], ['悬钟层·二', 'x10 C5'],
    ['登塔口·三', 'x8 E7'], ['齿轮间·三', 'x8 E7'], ['藏剑间·三', 'x8 E7'], ['钟摆廊·三', 'x8 E7'],
    ['尘积层·三', 'x8 E7'], ['机芯室·三', 'x8 E7'], ['藏盾间·三', 'x8 E3 F4'], ['报刻厅·三', 'x8 F7'],
    ['满弦室·三', 'x8 F7'], ['悬钟层·三', 'x8 F7'],
    ['登塔口·四', 'x8 F7'], ['齿轮间·四', 'x8 F7'], ['藏剑间·四', 'x8 F6 I1'], ['钟摆廊·四', 'x8 I7'],
    ['尘积层·四', 'x8 I7'], ['机芯室·四', 'x8 I7'], ['藏盾间·四', 'x8 I7'], ['报刻厅·四', 'x7 I8'],
    ['满弦室·四', 'x7 I8'], ['灯芯室', 'E5 F5 I5']
  ];

  /* 6.3 品质 */
  var QUALITIES = [
    { name: '白 · 普通', color: '#b8bcc4', slots: 0 },
    { name: '绿 · 精良', color: '#74d17a', slots: 1 },
    { name: '蓝 · 稀有', color: '#4a8fe0', slots: 2 },
    { name: '紫 · 史诗', color: '#8a5fd0', slots: 3 },
    { name: '橙 · 传说', color: '#f0a93b', slots: 4 }
  ];
  /* 7.1 符文类别：每类插在哪件装备上 */
  /* 7.1 符文：cat 是类别，stat 是效果作用项，value 是 1 级效果 */
  var RUNE_CATS = {
    atk: { name: '攻击', slot: 'weapon' },
    def: { name: '防御', slot: 'armor' },
    hp:  { name: '加血', slot: 'charm' }
  };
  /* 7.1：base 起点效果（都是 0），per 每次强化增加量；第一次买时赠送 1 次强化 */
  var RUNES = {
    r_atk:    { cat: 'atk', name: '锐攻符文', stat: 'atkPct', base: 0, per: 1, price: 300, fmt: '攻击 +{v}%' },
    r_pen:    { cat: 'atk', name: '破甲符文', stat: 'pen', base: 0, per: 1, price: 400, fmt: '无视怪物护甲 {v}%' },
    r_pierce: { cat: 'atk', name: '穿甲符文', stat: 'flatPen', base: 0, per: 2, price: 400, fmt: '无视怪物护甲 {v} 点' },
    r_true:   { cat: 'atk', name: '真伤符文', stat: 'trueDmg', base: 0, per: 5, price: 400, fmt: '每回合额外 {v} 点真实伤害' },
    r_def:    { cat: 'def', name: '坚壁符文', stat: 'armorPct', base: 0, per: 1, price: 300, fmt: '护甲 +{v}%' },
    r_guard:  { cat: 'def', name: '减伤符文', stat: 'reduce', base: 0, per: 1, price: 400, fmt: '受到伤害 −{v}%' },
    r_block:  { cat: 'def', name: '格挡符文', stat: 'block', base: 0, per: 1, price: 400, fmt: '每次受击伤害 −{v} 点' },
    r_life:   { cat: 'hp', name: '生命符文', stat: 'hpPct', base: 0, per: 1, price: 250, fmt: '最大生命 +{v}%' },
    r_vigor:  { cat: 'hp', name: '体魄符文', stat: 'hpFlat', base: 0, per: 20, price: 250, fmt: '最大生命 +{v}' },
    r_regen:  { cat: 'hp', name: '回春符文', stat: 'regen', base: 0, per: 0.2, price: 400, fmt: '每打赢一场回复 {v}% 最大生命' }
  };
  var RUNE_ORDER = ['r_atk', 'r_pen', 'r_pierce', 'r_true', 'r_def', 'r_guard', 'r_block', 'r_life', 'r_vigor', 'r_regen'];

  /* 9.2 入口层 */
  var ENTRY_MAP = [
    '#############',
    '#####.>.#####',
    '#####...#####',
    '####.....####',
    '###.......###',
    '###.......###',
    '###..G....###',
    '###.......###',
    '####.....####',
    '#####...#####',
    '#####.@.#####',
    '#####...#####',
    '#############'
  ];

  window.MT_DATA = {
    title: '魔塔2',
    size: 13,
    saveKey: 'mota2.save.v5',
    checkpointKey: 'mota2.checkpoint.v5',
    checkpointFloors: [11, 21, 31, 41, 51, 61],
    entry: { name: '入口层', map: ENTRY_MAP },
    hero: { hpMax: 2000, gold: 0, lv: 0, exp: 0, points: 0 },
    /* 3.2 引路人发放 */
    gear: {
      weapon: { name: '铁剑', base: 100, step: 10 },
      armor: { name: '铁甲', base: 100, step: 10 },
      charm: { name: '旧护符', base: 0, step: 0 }
    },
    equips: ['weapon', 'armor', 'charm'],
    /* 3.3 升级与加点 */
    level: { expBase: 500, points: 1, pointAtkPct: 10, pointHpPct: 10 },
    /* 4.1 */
    armorK: 1000,
    caps: { pen: 80, reduce: 60, regen: 15 },
    /* 6.2 装备突破到下一品质的价格（按当前品质序号） */
    breakPrices: [500, 2000, 6000, 15000],
    /* 5.1 */
    monster: {
      bossLvBonus: 2, elitePerFloor: 1,
      vary: { base: 0.9, span: 21 },
      round: 10,
      /* 5.1 标准玩家攻击 S(L)：正常进度（属性点攻击:生命 = 1:1）下打 L 级怪时主角的攻击，下标即怪物等级。
       * 怪物攻击 = S × 0.5（只往上浮 0～10%），生命 = S × 1.5 × (1 − 怪物护甲减伤)：标准玩家约 2 下打死，
       * 每战约掉 10% 最大生命；攻击高出标准玩家 35%～65%，就能 1 下打死、少挨一下。
       * 1 级固定为开局攻击 100，第一层的怪就是刚拿到铁剑时的一半攻击 */
      ref: { table: [0,
        100, 190, 240, 300, 380, 390, 410, 420, 420, 440,
        450, 450, 480, 480, 490, 520, 640, 830, 880, 900,
        920, 930, 960, 970, 1030, 1050, 1070, 1310, 1420, 1880,
        2060, 2100, 2160, 2200, 2250, 2280, 2280] },
      /* 攻击只往上浮动（1.00～1.10），所以最弱的怪也正好是 S 的一半 */
      atk: { ratio: 0.5, vary: { base: 1, span: 11 } },
      armorPerLv: 10,
      /* floorPct：生命至少是开局最大生命的 10%（只在前一两层起作用） */
      hp: { ratio: 1.5, floorPct: 10 },
      gold: { base: 50, growth: 1.075 },
      exp: { base: 50, growth: 1.075 },
      bias: { bal: { atk: 1, armor: 1 }, atk: { atk: 1.2, armor: 0.5 }, def: { atk: 1, armor: 2.5 } },
      rank: {
        normal: { hp: 1, atk: 1, armor: 1, reward: 1 },
        elite: { hp: 1.5, atk: 1, armor: 1, reward: 2 },
        boss: { hp: 2, atk: 1, armor: 1.5, reward: 5 }
      }
    },
    /* 5.4 守卫位等级 → 类型 */
    guardTypes: { 1: 'grunt', 2: 'atk', 3: 'def' },
    /* 6.2 */
    /* 6.2 装备强化：第 k 次的价格 base × (1 + inc × k)，取整十；每阶 10 次，共 5 阶 */
    enhance: { base: 100, inc: 0.1, perTier: 10 },
    /* 7.2 符文强化与突破 */
    runeUp: { perTier: 10, stepRate: 0.2, stepInc: 0.1, breakMult: [1, 2, 4, 8], sellRate: 0.8, freeSteps: 1 },
    /* 8 回复：比例与每点生命的单价 */
    heals: [
      { id: 'heal_s', label: '小回复', pct: 20, rate: 0.05 },
      { id: 'heal_m', label: '中回复', pct: 50, rate: 0.045 },
      { id: 'heal_l', label: '全回复', pct: 100, rate: 0.04 }
    ],
    types: TYPES,
    regions: REGIONS,
    floors: FLOORS,
    qualities: QUALITIES,
    runeCats: RUNE_CATS,
    runes: RUNES,
    runeOrder: RUNE_ORDER
  };
})();
