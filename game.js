// Match-3 Tactics — turn-based match-3 vs enemy waves.
// Rendering: PixiJS on WebGL. No build step: open index.html.

// ---- i18n: browser language by default, ?lang=xx or localStorage override ----
const LANGS = {
  en: 'English', zh: '中文', es: 'Español', ja: '日本語', ko: '한국어',
};
const STRINGS = {
  en: {
    makeMatch: 'make a match', wave: 'Wave', hp: 'HP', chain: 'Chain x',
    gameOver: 'GAME OVER', reached: 'You reached wave', restart: 'Click to restart',
    skillBag: 'Skill bag', close: 'Close', autoOn: 'Auto: on', autoOff: 'Auto: off',
    bagHint: 'Drag a skill onto a color slot below the board (or tap a skill, then a slot). Slots charge from their own color\'s tiles.',
    help1: 'Drag a tile toward any of 8 neighbors (or click two tiles) to swap. Match 3+ in a row — horizontal, vertical, or diagonal. Matches recalculate with every move: drag a tile out of its match and the match breaks.',
    help2: 'The 10s timer starts only after your first match — take your time finding it. After that, a failed swap ends your turn on the spot: one where the moved tiles match nothing new and don\'t stay in a match. Cleared tiles charge the 5 color slots (keys 1–5). Open the Skill bag and drag skills onto the color slots at the bottom of the board. Click an enemy to target it — match damage hits it first.',
    help3: 'each cleared tile deals 1 damage, times the wave bonus (×1 at wave 1, +0.5 per wave), times the combo bonus (×1 on the first clear, +0.1 per cascade round). A match of exactly 4 hits 2 enemies; 5 or more hits all enemies. Skills are only clickable before your first match (while the timer isn\'t running). Board skills (blast, wipe, quake, bolt, meteor) resolve right away as a free move and reset your timer to a full 10s.',
    damage: 'Damage:',
    // skill names + descriptions
    'skill.dmgAll.name': 'Damage All', 'skill.dmgAll.desc': 'damage to every enemy',
    'skill.snipe.name': 'Snipe', 'skill.snipe.desc': 'damage to the strongest enemy',
    'skill.execute.name': 'Execute', 'skill.execute.desc': 'damage to the weakest enemy',
    'skill.drain.name': 'Drain', 'skill.drain.desc': 'damage to the strongest enemy, heal that much',
    'skill.sacrifice.name': 'Sacrifice', 'skill.sacrifice.desc': 'Lose 5 HP, deal',
    'skill.sacrifice.desc2': 'to the strongest enemy',
    'skill.meteor.name': 'Meteor', 'skill.meteor.desc': 'damage to all enemies + a 3x3 blast (free move)',
    'skill.delay.name': 'Delay', 'skill.delay.desc': '+2 to all enemy countdowns',
    'skill.stun.name': 'Stun', 'skill.stun.desc': '+4 to the countdown of the enemy closest to attacking',
    'skill.weaken.name': 'Weaken', 'skill.weaken.desc': 'All enemies -2 ATK (min 1)',
    'skill.heal.name': 'Heal', 'skill.heal.desc': 'Restore 30 HP',
    'skill.shield.name': 'Shield', 'skill.shield.desc': 'Absorb the next 25 damage',
    'skill.charge.name': 'Overcharge', 'skill.charge.desc': '+8 charge to all other slots',
    'skill.timewarp.name': 'Time Warp', 'skill.timewarp.desc': '+5s to this turn\'s timer',
    'skill.doubletime.name': 'Double Time', 'skill.doubletime.desc': 'Next turn has +5s',
    'skill.blast.name': 'Blast 3x3', 'skill.blast.desc': 'Clear a random 3x3 area immediately (free move)',
    'skill.wipe.name': 'Color Wipe', 'skill.wipe.desc': 'Clear all tiles of the most common color immediately (free move)',
    'skill.quake.name': 'Earthquake', 'skill.quake.desc': 'Clear a random row immediately (free move)',
    'skill.bolt.name': 'Lightning', 'skill.bolt.desc': 'Clear a random column immediately (free move)',
    'skill.transmute.name': 'Transmute', 'skill.transmute.desc': 'Turn the least common color into the most common',
    'skill.shuffle.name': 'Shuffle', 'skill.shuffle.desc': 'Shuffle the board (only before your first match)',
  },
  zh: {
    makeMatch: '消除一组', wave: '波次', hp: '生命', chain: '连锁 x',
    gameOver: '游戏结束', reached: '你到达了第', restart: '波 — 点击重新开始',
    skillBag: '技能包', close: '关闭', autoOn: '自动: 开', autoOff: '自动: 关',
    bagHint: '把技能拖到棋盘下方的颜色槽上（或点技能再点槽）。槽从对应颜色的方块充能。',
    help1: '拖动方块到8个方向的相邻位置（或点两个方块）来交换。横、竖或斜线连成3个以上即可消除。每次移动后消除组合会重新计算：把方块拖出组合，组合就会断开。',
    help2: '10秒计时只在你首次消除后才开始——慢慢找。之后，交换失败会立刻结束回合：移动的方块既没有形成新组合，也不在原有组合中。消除的方块为5个颜色槽充能（按键1–5）。打开技能包，把技能拖到棋盘下方的颜色槽上。点击敌人可设为优先目标——消除伤害优先打它。',
    help3: '每个消除的方块造成1点伤害，乘以波次加成（第1波×1，每波+0.5），乘以连锁加成（首次消除×1，每次连锁+0.1）。恰好4连打2个敌人；5连以上打所有敌人。技能只能在首次消除前（计时未启动时）使用。棋盘技能（爆破、清色、地震、闪电、陨石）立即生效，不消耗回合，并把计时重置为10秒。',
    damage: '伤害：',
    'skill.dmgAll.name': '全体伤害', 'skill.dmgAll.desc': '对所有敌人造成伤害',
    'skill.snipe.name': '狙击', 'skill.snipe.desc': '对最强敌人造成伤害',
    'skill.execute.name': '处决', 'skill.execute.desc': '对最弱敌人造成伤害',
    'skill.drain.name': '吸血', 'skill.drain.desc': '对最强敌人造成伤害并回复等量生命',
    'skill.sacrifice.name': '献祭', 'skill.sacrifice.desc': '失去5生命，对最强敌人造成',
    'skill.sacrifice.desc2': '伤害',
    'skill.meteor.name': '陨石', 'skill.meteor.desc': '对所有敌人造成伤害 + 3x3爆破（免费移动）',
    'skill.delay.name': '延迟', 'skill.delay.desc': '所有敌人倒计时+2',
    'skill.stun.name': '眩晕', 'skill.stun.desc': '最接近攻击的敌人倒计时+4',
    'skill.weaken.name': '虚弱', 'skill.weaken.desc': '所有敌人攻击-2（最低1）',
    'skill.heal.name': '治疗', 'skill.heal.desc': '回复30生命',
    'skill.shield.name': '护盾', 'skill.shield.desc': '吸收接下来25点伤害',
    'skill.charge.name': '超载', 'skill.charge.desc': '其他所有槽充能+8',
    'skill.timewarp.name': '时间扭曲', 'skill.timewarp.desc': '本回合计时+5秒',
    'skill.doubletime.name': '双倍时间', 'skill.doubletime.desc': '下回合+5秒',
    'skill.blast.name': '爆破3x3', 'skill.blast.desc': '立即清除随机3x3区域（免费移动）',
    'skill.wipe.name': '清色', 'skill.wipe.desc': '立即清除最多颜色的所有方块（免费移动）',
    'skill.quake.name': '地震', 'skill.quake.desc': '立即清除随机一行（免费移动）',
    'skill.bolt.name': '闪电', 'skill.bolt.desc': '立即清除随机一列（免费移动）',
    'skill.transmute.name': '转化', 'skill.transmute.desc': '把最少颜色变成最多颜色',
    'skill.shuffle.name': '洗牌', 'skill.shuffle.desc': '重新洗牌（仅首次消除前）',
  },
  es: {
    makeMatch: 'haz una combinación', wave: 'Ola', hp: 'PV', chain: 'Cadena x',
    gameOver: 'FIN DEL JUEGO', reached: 'Llegaste a la ola', restart: 'Toca para reiniciar',
    skillBag: 'Bolsa de habilidades', close: 'Cerrar', autoOn: 'Auto: sí', autoOff: 'Auto: no',
    bagHint: 'Arrastra una habilidad a una ranura de color debajo del tablero (o toca una habilidad, luego una ranura). Las ranuras se cargan con las fichas de su color.',
    help1: 'Arrastra una ficha hacia cualquiera de los 8 vecinos (o toca dos fichas) para intercambiar. Combina 3+ en fila — horizontal, vertical o diagonal. Las combinaciones se recalculan con cada movimiento: saca una ficha de su combinación y se rompe.',
    help2: 'El temporizador de 10s solo empieza tras tu primera combinación — tómate tu tiempo. Después, un intercambio fallido termina tu turno al instante: uno donde las fichas movidas no combinan nada nuevo y no quedan en una combinación. Las fichas eliminadas cargan las 5 ranuras de color (teclas 1–5). Abre la Bolsa de habilidades y arrastra habilidades a las ranuras de color debajo del tablero. Toca un enemigo para fijarlo como objetivo — el daño de combinación lo golpea primero.',
    help3: 'cada ficha eliminada hace 1 de daño, por el bonus de ola (×1 en ola 1, +0.5 por ola), por el bonus de cadena (×1 en la primera eliminación, +0.1 por ronda de cascada). Una combinación de exactamente 4 golpea a 2 enemigos; 5 o más golpea a todos. Las habilidades solo se pueden usar antes de tu primera combinación (mientras el temporizador no corre). Las habilidades de tablero (explosión, limpieza, terremoto, rayo, meteoro) se resuelven al instante como movimiento gratis y reinician tu temporizador a 10s.',
    damage: 'Daño:',
    'skill.dmgAll.name': 'Daño total', 'skill.dmgAll.desc': 'daño a todos los enemigos',
    'skill.snipe.name': 'Francotirador', 'skill.snipe.desc': 'daño al enemigo más fuerte',
    'skill.execute.name': 'Ejecutar', 'skill.execute.desc': 'daño al enemigo más débil',
    'skill.drain.name': 'Drenar', 'skill.drain.desc': 'daño al enemigo más fuerte, cura esa cantidad',
    'skill.sacrifice.name': 'Sacrificio', 'skill.sacrifice.desc': 'Pierde 5 PV, hace',
    'skill.sacrifice.desc2': 'al enemigo más fuerte',
    'skill.meteor.name': 'Meteoro', 'skill.meteor.desc': 'daño a todos los enemigos + explosión 3x3 (movimiento gratis)',
    'skill.delay.name': 'Retraso', 'skill.delay.desc': '+2 a las cuentas atrás de todos los enemigos',
    'skill.stun.name': 'Aturdir', 'skill.stun.desc': '+4 a la cuenta atrás del enemigo más cercano a atacar',
    'skill.weaken.name': 'Debilitar', 'skill.weaken.desc': 'Todos los enemigos -2 ATQ (mín 1)',
    'skill.heal.name': 'Curar', 'skill.heal.desc': 'Restaura 30 PV',
    'skill.shield.name': 'Escudo', 'skill.shield.desc': 'Absorbe los próximos 25 de daño',
    'skill.charge.name': 'Sobrecarga', 'skill.charge.desc': '+8 carga a las demás ranuras',
    'skill.timewarp.name': 'Distorsión', 'skill.timewarp.desc': '+5s al temporizador de este turno',
    'skill.doubletime.name': 'Tiempo doble', 'skill.doubletime.desc': 'El próximo turno tiene +5s',
    'skill.blast.name': 'Explosión 3x3', 'skill.blast.desc': 'Limpia un área 3x3 aleatoria al instante (movimiento gratis)',
    'skill.wipe.name': 'Limpieza', 'skill.wipe.desc': 'Limpia todas las fichas del color más común al instante (movimiento gratis)',
    'skill.quake.name': 'Terremoto', 'skill.quake.desc': 'Limpia una fila aleatoria al instante (movimiento gratis)',
    'skill.bolt.name': 'Rayo', 'skill.bolt.desc': 'Limpia una columna aleatoria al instante (movimiento gratis)',
    'skill.transmute.name': 'Transmutar', 'skill.transmute.desc': 'Convierte el color menos común en el más común',
    'skill.shuffle.name': 'Barajar', 'skill.shuffle.desc': 'Baraja el tablero (solo antes de tu primera combinación)',
  },
  ja: {
    makeMatch: 'マッチさせよう', wave: 'ウェーブ', hp: 'HP', chain: 'チェイン x',
    gameOver: 'ゲームオーバー', reached: 'ウェーブ', restart: 'に到達 — タップで再開',
    skillBag: 'スキルバッグ', close: '閉じる', autoOn: 'オート: オン', autoOff: 'オート: オフ',
    bagHint: 'スキルを盤面下のカラースロットにドラッグ（またはスキルをタップしてからスロットをタップ）。スロットは自分の色のタイルでチャージされます。',
    help1: 'タイルを8方向の隣にドラッグ（または2つのタイルをタップ）して入れ替え。横・縦・斜めに3つ以上揃えてマッチ。マッチは移動ごとに再計算されます：タイルをマッチから外すとマッチが壊れます。',
    help2: '10秒タイマーは最初のマッチ後にのみ開始——じっくり探せます。その後、失敗した入れ替えは即座にターン終了：動かしたタイルが新しいマッチを作らず、既存のマッチにも残らない場合。消したタイルは5つのカラースロットをチャージ（キー1–5）。スキルバッグを開いてスキルを盤面下のカラースロットにドラッグ。敵をタップするとターゲットに——マッチダメージが優先的に当たります。',
    help3: '消したタイル1枚につき1ダメージ、ウェーブボーナス（ウェーブ1で×1、ウェーブごとに+0.5）、チェインボーナス（最初の消去で×1、カスケードごとに+0.1）を乗算。ちょうど4マッチは敵2体に、5マッチ以上は敵全体にヒット。スキルは最初のマッチ前（タイマー未始動時）のみ使用可能。盤面スキル（ブラスト、ワイプ、クエイク、ボルト、メテオ）は即座に解決されフリームーブとして扱われ、タイマーが10秒にリセットされます。',
    damage: 'ダメージ：',
    'skill.dmgAll.name': '全体ダメージ', 'skill.dmgAll.desc': '敵全体にダメージ',
    'skill.snipe.name': 'スナイプ', 'skill.snipe.desc': '最強の敵にダメージ',
    'skill.execute.name': '処刑', 'skill.execute.desc': '最弱の敵にダメージ',
    'skill.drain.name': 'ドレイン', 'skill.drain.desc': '最強の敵にダメージ＋同量回復',
    'skill.sacrifice.name': '犠牲', 'skill.sacrifice.desc': 'HP5失い、最強の敵に',
    'skill.sacrifice.desc2': 'ダメージ',
    'skill.meteor.name': 'メテオ', 'skill.meteor.desc': '敵全体にダメージ＋3x3ブラスト（フリームーブ）',
    'skill.delay.name': 'ディレイ', 'skill.delay.desc': '敵全体のカウントダウン+2',
    'skill.stun.name': 'スタン', 'skill.stun.desc': '攻撃に最も近い敵のカウントダウン+4',
    'skill.weaken.name': '弱体', 'skill.weaken.desc': '敵全体のATK-2（最低1）',
    'skill.heal.name': 'ヒール', 'skill.heal.desc': 'HP30回復',
    'skill.shield.name': 'シールド', 'skill.shield.desc': '次の25ダメージを吸収',
    'skill.charge.name': 'オーバーチャージ', 'skill.charge.desc': '他のスロット全てにチャージ+8',
    'skill.timewarp.name': 'タイムワープ', 'skill.timewarp.desc': 'このターンのタイマー+5秒',
    'skill.doubletime.name': 'ダブルタイム', 'skill.doubletime.desc': '次のターン+5秒',
    'skill.blast.name': 'ブラスト3x3', 'skill.blast.desc': 'ランダムな3x3エリアを即座にクリア（フリームーブ）',
    'skill.wipe.name': 'カラーワイプ', 'skill.wipe.desc': '最も多い色のタイルを全て即座にクリア（フリームーブ）',
    'skill.quake.name': 'アースクエイク', 'skill.quake.desc': 'ランダムな行を即座にクリア（フリームーブ）',
    'skill.bolt.name': 'ライトニング', 'skill.bolt.desc': 'ランダムな列を即座にクリア（フリームーブ）',
    'skill.transmute.name': 'トランスミュート', 'skill.transmute.desc': '最も少ない色を最も多い色に変える',
    'skill.shuffle.name': 'シャッフル', 'skill.shuffle.desc': '盤面をシャッフル（最初のマッチ前のみ）',
  },
  ko: {
    makeMatch: '매치하세요', wave: '웨이브', hp: 'HP', chain: '체인 x',
    gameOver: '게임 오버', reached: '웨이브', restart: '도달 — 탭하여 재시작',
    skillBag: '스킬 가방', close: '닫기', autoOn: '자동: 켜짐', autoOff: '자동: 꺼짐',
    bagHint: '스킬을 보드 아래 색상 슬롯에 드래그하세요 (또는 스킬을 탭한 후 슬롯을 탭). 슬롯은 자기 색 타일로 충전됩니다.',
    help1: '타일을 8방향 이웃으로 드래그(또는 두 타일을 탭)하여 교환. 가로, 세로 또는 대각선으로 3개 이상 매치. 매치는 매 이동마다 재계산됩니다: 타일을 매치에서 빼면 매치가 깨집니다.',
    help2: '10초 타이머는 첫 매치 후에만 시작됩니다 — 천천히 찾으세요. 그 후 실패한 교환은 즉시 턴을 종료합니다: 움직인 타일이 새 매치를 만들지도 기존 매치에 남지도 않는 경우. 제거된 타일은 5개 색상 슬롯을 충전합니다 (키 1–5). 스킬 가방을 열어 스킬을 보드 아래 색상 슬롯에 드래그하세요. 적을 탭하면 타겟으로 지정 — 매치 데미지가 먼저 적중합니다.',
    help3: '제거된 타일당 1 데미지, 웨이브 보너스(웨이브 1에서 ×1, 웨이브당 +0.5), 체인 보너스(첫 제거에서 ×1, 캐스케이드 라운드당 +0.1)를 곱합니다. 정확히 4매치는 적 2명을, 5매치 이상은 모든 적을 공격합니다. 스킬은 첫 매치 전(타이머 미작동 시)에만 사용 가능. 보드 스킬(블라스트, 와이프, 퀘이크, 볼트, 메테오)은 즉시 해결되며 프리 무브로 취급되어 타이머가 10초로 리셋됩니다.',
    damage: '데미지:',
    'skill.dmgAll.name': '전체 데미지', 'skill.dmgAll.desc': '모든 적에게 데미지',
    'skill.snipe.name': '저격', 'skill.snipe.desc': '가장 강한 적에게 데미지',
    'skill.execute.name': '처형', 'skill.execute.desc': '가장 약한 적에게 데미지',
    'skill.drain.name': '흡혈', 'skill.drain.desc': '가장 강한 적에게 데미지 + 같은 양 회복',
    'skill.sacrifice.name': '희생', 'skill.sacrifice.desc': 'HP 5 잃고 가장 강한 적에게',
    'skill.sacrifice.desc2': '데미지',
    'skill.meteor.name': '메테오', 'skill.meteor.desc': '모든 적에게 데미지 + 3x3 폭발 (프리 무브)',
    'skill.delay.name': '지연', 'skill.delay.desc': '모든 적 카운트다운 +2',
    'skill.stun.name': '기절', 'skill.stun.desc': '공격에 가장 가까운 적 카운트다운 +4',
    'skill.weaken.name': '약화', 'skill.weaken.desc': '모든 적 공격력 -2 (최소 1)',
    'skill.heal.name': '치유', 'skill.heal.desc': 'HP 30 회복',
    'skill.shield.name': '방패', 'skill.shield.desc': '다음 25 데미지 흡수',
    'skill.charge.name': '과충전', 'skill.charge.desc': '다른 모든 슬롯 충전 +8',
    'skill.timewarp.name': '시간 왜곡', 'skill.timewarp.desc': '이번 턴 타이머 +5초',
    'skill.doubletime.name': '더블 타임', 'skill.doubletime.desc': '다음 턴 +5초',
    'skill.blast.name': '폭발 3x3', 'skill.blast.desc': '무작위 3x3 영역 즉시 제거 (프리 무브)',
    'skill.wipe.name': '색상 제거', 'skill.wipe.desc': '가장 많은 색의 타일 모두 즉시 제거 (프리 무브)',
    'skill.quake.name': '지진', 'skill.quake.desc': '무작위 행 즉시 제거 (프리 무브)',
    'skill.bolt.name': '번개', 'skill.bolt.desc': '무작위 열 즉시 제거 (프리 무브)',
    'skill.transmute.name': '변환', 'skill.transmute.desc': '가장 적은 색을 가장 많은 색으로 변환',
    'skill.shuffle.name': '셔플', 'skill.shuffle.desc': '보드 셔플 (첫 매치 전에만)',
  },
};
let lang = new URLSearchParams(location.search).get('lang')
  || localStorage.getItem('match3-lang')
  || (navigator.language || 'en').slice(0, 2);
if (!STRINGS[lang]) lang = 'en';
const t = k => STRINGS[lang][k] || STRINGS.en[k] || k;
//
// Turn flow: the turn waits untimed until the player's first match, which arms
// a 10s timer. Chain matches (8-direction swaps, matches in any direction);
// the marked set is exactly the matches on the board, recalculated after
// every swap (drag a tile out and its match breaks). The turn ends on timeout
// or a failed swap (one forming no new match), then the board resolves:
// clear -> gravity -> cascade clears. Cleared tiles deal damage and charge
// the 5 color slots. A match of exactly 4 tiles hits 2 enemies, 5+ hits all;
// each cascade round scales damage up by 0.1x (combo).
// Skills are untied from colors: a slot charges from its color's tiles, and
// the player assigns any skill from the bag to any slot.
//
// Balance (from `node sim.js`, 5000 turns/setting, random moves = lower bound):
// with 5 colors, plain random refill is enough to keep cascades sane (~7
// rounds, ~40 dmg and ~8 charge per color per 3-4 move turn), so no
// match-free refill is needed. Player-marked tiles count 1, cascade tiles
// 0.5. Enemy HP/ATK below are tuned for a wave to take ~2-3 turns and idle
// play to die in ~14 turns at wave 1, ramping from there.
'use strict';

const ROWS = 8, COLS = 8, TS = 64, NC = 5;
const BOARD_X = 24, BOARD_Y = 160;
const TURN_TIME = 10;
const COLOR_HEX = [0xe74c3c, 0x3498db, 0x2ecc71, 0xf1c40f, 0x9b59b6]; // red blue green yellow purple
const SKILL_MAX = 20; // ~2.5 turns of per-color charge
const KEY = (r, c) => r * COLS + c;
const inb = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS;
const rnd = n => Math.floor(Math.random() * n);
const sx = c => BOARD_X + c * TS;
const sy = r => BOARD_Y + r * TS;
const wait = s => new Promise(res => setTimeout(res, s * 1000));

const app = new PIXI.Application({ width: 560, height: 800, background: 0x1a1a2e, antialias: true });
document.getElementById('game').appendChild(app.view);

const tileLayer = new PIXI.Container();
const enemyLayer = new PIXI.Container();
const uiLayer = new PIXI.Container();
const fxLayer = new PIXI.Container(); // combat effects, above everything
app.stage.addChild(tileLayer, enemyLayer, uiLayer, fxLayer);

// ---- combat effects ----
// Floating text that rises and fades; pop > 1 makes it punch in first.
function floatText(x, y, str, fill = 0xffffff, size = 22, pop = 0) {
  const t = new PIXI.Text(str, { fontFamily: 'Arial', fontSize: size, fontWeight: 'bold', fill,
    dropShadow: true, dropShadowAlpha: 0.7, dropShadowDistance: 2 });
  t.anchor.set(0.5); t.x = x; t.y = y;
  fxLayer.addChild(t);
  if (pop) { t.scale.set(pop); tw(t, { sx: 1, sy: 1 }, 0.18); }
  tw(t, { y: y - 56, alpha: 0 }, 1.2).then(() => t.destroy());
}
// Expanding ring where a hit lands.
function hitSpark(x, y) {
  const g = new PIXI.Graphics();
  g.lineStyle(3, 0xffcc66);
  g.drawCircle(0, 0, 14);
  g.x = x; g.y = y;
  fxLayer.addChild(g);
  tw(g, { sx: 1.8, sy: 1.8, alpha: 0 }, 0.25).then(() => g.destroy());
}
// Random-decay shake (enemy layer on our hits, whole stage on enemy hits).
function shake(target, mag = 5, dur = 0.25) {
  const t0 = performance.now();
  const tick = () => {
    const p = (performance.now() - t0) / (dur * 1000);
    if (p >= 1) { target.x = 0; target.y = 0; return; }
    const d = mag * (1 - p);
    target.x = (Math.random() * 2 - 1) * d;
    target.y = (Math.random() * 2 - 1) * d;
    requestAnimationFrame(tick);
  };
  tick();
}

// ---- state ----
let board = [];            // board[r][c] = { color, sprite, r, c } | null
let markedSet = new Set(); // matched tile keys waiting for resolution
let phase = 'init';        // 'player' | 'resolving' | 'over'
let sel = null;            // selected cell { r, c }
let swapping = false;
let timeLeft = TURN_TIME; // timeBonus (declared below) is 0 at boot
let timerRunning = false;  // arms on the player's first match each turn
let charge = Array(NC).fill(0);
let shownCharge = Array(NC).fill(0); // trails charge so the cells fill visibly
let playerHP = 100;
let wave = 1;
let enemies = [];          // { hp, maxHp, atk, cd, maxCd }
const bonusMarks = new Set(); // cells marked by board skills; positional, clear at resolution
let playerShield = 0;      // absorbs incoming enemy damage
let timeBonus = 0;         // extra seconds for the next turn (Double Time)
let targetEnemy = null;    // clicked priority target: match damage hits it first
// Player damage scales with wave so matches and skills stay relevant as
// enemy HP grows (enemy ATK grows slower, so waves stay fair).
const dmgMult = () => 1 + 0.5 * (wave - 1);

// ---- tiny tween engine (driven by the Pixi ticker) ----
const tweens = [];
function tw(target, to, dur = 0.15) {
  return new Promise(res => {
    const from = {};
    for (const k in to) from[k] = k === 'sx' ? target.scale.x : k === 'sy' ? target.scale.y : target[k];
    tweens.push({ target, to, from, t: 0, dur, res });
  });
}
app.ticker.add(dt => {
  const step = dt / 60; // seconds
  for (let i = tweens.length - 1; i >= 0; i--) {
    const w = tweens[i];
    w.t += step;
    const p = Math.min(1, w.t / w.dur);
    const e = 1 - Math.pow(1 - p, 3); // ease-out cubic
    for (const k in w.to) {
      const v = w.from[k] + (w.to[k] - w.from[k]) * e;
      if (k === 'sx') w.target.scale.x = v;
      else if (k === 'sy') w.target.scale.y = v;
      else w.target[k] = v;
    }
    if (p >= 1) { tweens.splice(i, 1); w.res(); }
  }
  if (phase === 'player' && timerRunning) {
    timeLeft -= step;
    if (timeLeft <= 0) { timeLeft = 0; endTurn(); }
  }
  drawTimer();
});

// ---- tiles ----
const tileTextures = COLOR_HEX.map(hex => {
  const g = new PIXI.Graphics();
  g.beginFill(hex);
  g.drawRoundedRect(2, 2, TS - 4, TS - 4, 12);
  g.endFill();
  g.beginFill(0xffffff, 0.18);
  g.drawRoundedRect(8, 8, TS - 16, 22, 8);
  g.endFill();
  return app.renderer.generateTexture(g);
});

function makeTile(color, r, c) {
  const sprite = new PIXI.Sprite(tileTextures[color]);
  sprite.eventMode = 'static';
  sprite.cursor = 'pointer';
  const tile = { color, sprite, r, c };
  sprite.tile = tile;
  sprite.on('pointerdown', e => onTileDown(tile, e));
  tileLayer.addChild(sprite);
  return tile;
}

const colAt = (r, c) => (inb(r, c) && board[r] && board[r][c] ? board[r][c].color : -1);

// Would placing `color` at (r,c) create a run of 3 through it? Empty cells
// stop the count (they get checked when filled). Used only for the initial
// board; refills are plain random because 5 colors keep cascades bounded
// (measured in sim.js).
function createsMatchAt(r, c, color) {
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (const [dr, dc] of dirs) {
    let len = 1;
    for (let i = 1; colAt(r + dr * i, c + dc * i) === color; i++) len++;
    for (let i = 1; colAt(r - dr * i, c - dc * i) === color; i++) len++;
    if (len >= 3) return true;
  }
  return false;
}

function safeColor(r, c) {
  const ok = [];
  for (let v = 0; v < NC; v++) if (!createsMatchAt(r, c, v)) ok.push(v);
  return ok.length > 0 ? ok[rnd(ok.length)] : rnd(NC); // rare: all 4 match
}

// Fill without pre-existing matches, and never start on a dead board.
function genBoard() {
  do {
    board = [];
    for (let r = 0; r < ROWS; r++) {
      board.push([]);
      for (let c = 0; c < COLS; c++) {
        board[r][c] = makeTile(safeColor(r, c), r, c);
        board[r][c].sprite.x = sx(c);
        board[r][c].sprite.y = sy(r);
      }
    }
  } while (!hasMove());
}

function swapCells(r1, c1, r2, c2) {
  const a = board[r1][c1], b = board[r2][c2];
  board[r1][c1] = b; board[r2][c2] = a;
  if (a) { a.r = r2; a.c = c2; }
  if (b) { b.r = r1; b.c = c1; }
}

// All runs of 3+ in rows, columns and both diagonals. Returns a Set of keys.
function findMatches() {
  const out = new Set();
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const t = board[r][c];
    if (!t) continue;
    for (const [dr, dc] of dirs) {
      const pr = r - dr, pc = c - dc;
      if (inb(pr, pc) && board[pr][pc] && board[pr][pc].color === t.color) continue; // mid-run
      let len = 0;
      while (inb(r + dr * len, c + dc * len) && board[r + dr * len][c + dc * len] &&
             board[r + dr * len][c + dc * len].color === t.color) len++;
      if (len >= 3) for (let i = 0; i < len; i++) out.add(KEY(r + dr * i, c + dc * i));
    }
  }
  return out;
}

// All runs of 3+ as {keys, len} groups, for match-size targeting (4 hits 2
// enemies, 5+ hits all). Same scan as findMatches but keeps run lengths.
function findRuns() {
  const runs = [];
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const t = board[r][c];
    if (!t) continue;
    for (const [dr, dc] of dirs) {
      const pr = r - dr, pc = c - dc;
      if (inb(pr, pc) && board[pr][pc] && board[pr][pc].color === t.color) continue; // mid-run
      let len = 0;
      while (inb(r + dr * len, c + dc * len) && board[r + dr * len][c + dc * len] &&
             board[r + dr * len][c + dc * len].color === t.color) len++;
      if (len >= 3) runs.push({ keys: [...Array(len)].map((_, i) => KEY(r + dr * i, c + dc * i)), len });
    }
  }
  return runs;
}

function hasMove() {
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]]; // each unordered neighbor pair once
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    for (const [dr, dc] of dirs) {
      const r2 = r + dr, c2 = c + dc;
      if (!inb(r2, c2)) continue;
      swapCells(r, c, r2, c2);
      const ok = findMatches().size > 0;
      swapCells(r, c, r2, c2);
      if (ok) return true;
    }
  }
  return false;
}

// ---- player input ----
const selBox = new PIXI.Graphics();
selBox.lineStyle(3, 0xffffff);
selBox.drawRoundedRect(0, 0, TS, TS, 12);
selBox.visible = false;
uiLayer.addChild(selBox);

function onTileDown(tile, e) {
  if (phase !== 'player' || swapping) return;
  const { r, c } = tile;
  drag = { r, c, x: e.global.x, y: e.global.y, id: e.pointerId };
  if (sel && sel.r === r && sel.c === c) { sel = null; selBox.visible = false; return; }
  if (sel && Math.max(Math.abs(sel.r - r), Math.abs(sel.c - c)) === 1) {
    const a = sel;
    sel = null; selBox.visible = false;
    doSwap(a.r, a.c, r, c);
  } else {
    sel = { r, c };
    selBox.x = sx(c); selBox.y = sy(r);
    selBox.visible = true;
  }
}

// Drag = quick swap: press a tile, flick toward any of the 8 neighbors.
// Main input on touch, where click-click is clumsy.
const DIRS8 = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
let drag = null; // { r, c, x, y, id }
app.stage.eventMode = 'static';
app.stage.hitArea = app.screen;
app.stage.on('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.global.x - drag.x, dy = e.global.y - drag.y;
  if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return; // dead zone
  const oct = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;
  const [dr, dc] = DIRS8[oct];
  const from = drag;
  drag = null;
  sel = null; selBox.visible = false;
  if (inb(from.r + dr, from.c + dc)) doSwap(from.r, from.c, from.r + dr, from.c + dc);
});
const endDrag = () => { drag = null; };
app.stage.on('pointerup', endDrag);
app.stage.on('pointerupoutside', endDrag);

// Marks are derived, not owned: the marked set is the matches on the board
// plus any skill-placed bonus marks. A tile dragged out of its match unmarks
// (its old match breaks); bonus marks stay on their cells until resolution.
function applyMarks(matches) {
  const want = new Set([...matches, ...bonusMarks]);
  for (const k of markedSet) {
    if (!want.has(k)) {
      const t = board[Math.floor(k / COLS)][k % COLS];
      if (t) t.sprite.alpha = 1;
    }
  }
  markedSet = want;
  for (const k of want) {
    board[Math.floor(k / COLS)][k % COLS].sprite.alpha = 0.55; // clears at resolution
  }
}
function recalcMarks() { applyMarks(findMatches()); }

// Board skills (blast/wipe/quake/bolt/meteor) mark their cells the moment
// they fire, so the player sees exactly what will clear at turn end.
function addBonusMarks(keys) {
  for (const k of keys) bonusMarks.add(k);
  recalcMarks();
}

async function doSwap(r1, c1, r2, c2) {
  if (phase !== 'player' || swapping) return;
  swapping = true;
  swapCells(r1, c1, r2, c2);
  await Promise.all([
    tw(board[r1][c1].sprite, { x: sx(c1), y: sy(r1) }, 0.12),
    tw(board[r2][c2].sprite, { x: sx(c2), y: sy(r2) }, 0.12),
  ]);
  const matches = findMatches();
  // Failed swap: nothing newly matched (markedSet is still pre-swap here)
  // AND neither moved tile is in a match anymore. Rearranging tiles inside
  // an existing match is fine and lets the turn continue. On failure the
  // swap reverts with marks untouched; once the timer is armed this ends
  // the turn on the spot. Before the first match the turn just waits on.
  const fresh = [...matches].some(k => !markedSet.has(k));
  const stillMatched = matches.has(KEY(r1, c1)) || matches.has(KEY(r2, c2));
  if (!fresh && !stillMatched) {
    swapCells(r1, c1, r2, c2);
    await Promise.all([
      tw(board[r1][c1].sprite, { x: sx(c1), y: sy(r1) }, 0.12),
      tw(board[r2][c2].sprite, { x: sx(c2), y: sy(r2) }, 0.12),
    ]);
    swapping = false;
    if (timerRunning) endTurn();
    return;
  }
  timerRunning = true; // first match of the turn starts the 10s countdown
  applyMarks(matches);
  swapping = false;
}

function endTurn() {
  if (phase !== 'player') return;
  phase = 'resolving';
  sel = null; selBox.visible = false;
  recentSwaps.clear(); // autopilot's cycle guard is per-turn
  resolveBoard();
}

// ---- board resolution: clear marked -> gravity -> cascades ----
// resolveMarks is the clear loop; resolveBoard adds the turn-ending tail.
async function resolveMarks() {
  while (swapping) await wait(0.05); // let an in-flight swap settle first
  const cleared = Array(NC).fill(0); // tiles cleared per color
  let rounds = 0, combo = 0; // combo scales each clear +0.1x
  while (markedSet.size > 0) {
    rounds++;
    const fast = rounds > 1; // cascades run long (sim.js), so play them snappy
    if (fast) floatText(280, BOARD_Y + 30, t('chain') + rounds, 0xcc99ff, 26, 1.8);
    const runs = findRuns(); // match-size targeting, captured before clearing
    const keys = [...markedSet];
    markedSet.clear();
    bonusMarks.clear(); // skill marks are consumed by this clear
    await Promise.all(keys.map(k => {
      const t = board[Math.floor(k / COLS)][k % COLS];
      cleared[t.color]++;
      board[t.r][t.c] = null;
      return tw(t.sprite, { alpha: 0, sx: 0.2, sy: 0.2 }, fast ? 0.1 : 0.15)
        .then(() => t.sprite.destroy());
    }));
    // Deal this round's damage right away, so each enemy's number appears as
    // its share lands. Each clear scales +0.1x (combo). A run of exactly 4
    // hits 2 enemies, 5+ hits all; non-run tiles (skill marks) pour as before.
    combo++;
    const mult = dmgMult() * (1 + 0.1 * (combo - 1));
    const runKeys = new Set(runs.flatMap(r => r.keys));
    for (const run of runs) {
      const dmg = Math.round(run.keys.length * mult);
      if (run.len >= 5) dealDamageAll(dmg);
      else if (run.len === 4) dealDamageN(dmg, 2);
      else dealDamage(dmg);
    }
    const loose = keys.filter(k => !runKeys.has(k));
    if (loose.length) dealDamage(Math.round(loose.length * mult));
    checkEnemies();
    // Charge this round's tiles right away so the cells fill as matches clear.
    for (let i = 0; i < NC; i++) {
      charge[i] = Math.min(SKILL_MAX, charge[i] + cleared[i]);
      cleared[i] = 0;
    }
    rebuildSkills();
    applyGravity();
    await animateFall(fast ? 0.15 : 0.35);
    for (const k of findMatches()) {
      markedSet.add(k);
      board[Math.floor(k / COLS)][k % COLS].sprite.alpha = 0.55;
    }
    if (markedSet.size > 0) await wait(fast ? 0.05 : 0.2); // let the player see the cascade
  }
  updateHUD();
}

async function resolveBoard() {
  await resolveMarks();
  if (!hasMove()) shuffleBoard(); // dead board would soft-lock the game
  await wait(0.25);
  enemyPhase();
}

// Board skills (blast/wipe/quake/bolt/meteor) get a free move: resolve the
// marked tiles right away, then hand the turn back with a fresh full timer
// (unarmed until the player's next match), as if the turn just started.
async function freeResolve() {
  if (phase !== 'player') return;
  phase = 'resolving';
  await resolveMarks();
  if (!hasMove()) shuffleBoard();
  timeLeft = TURN_TIME + timeBonus;
  timerRunning = false; // skill never touches the timer; next match re-arms it
  phase = 'player';
}

function markBlast() {
  const cr = 1 + rnd(ROWS - 2), cc = 1 + rnd(COLS - 2);
  const keys = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) keys.push(KEY(cr + dr, cc + dc));
  addBonusMarks(keys);
}

function markWipe() {
  const counts = Array(NC).fill(0);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) counts[board[r][c].color]++;
  const top = counts.indexOf(Math.max(...counts));
  const keys = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (board[r][c].color === top) keys.push(KEY(r, c));
  }
  addBonusMarks(keys);
}

function applyGravity() {
  for (let c = 0; c < COLS; c++) {
    let write = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (board[r][c]) {
        if (write !== r) {
          board[write][c] = board[r][c];
          board[write][c].r = write;
          board[r][c] = null;
        }
        write--;
      }
    }
  }
  // Refill empties with random tiles (bottom empty first, so the spawn stack
  // above the board lines up with where each tile lands).
  const spawnIdx = new Array(COLS).fill(0);
  for (let r = ROWS - 1; r >= 0; r--) for (let c = 0; c < COLS; c++) {
    if (!board[r][c]) {
      const t = makeTile(rnd(NC), r, c);
      t.sprite.x = sx(c);
      t.sprite.y = BOARD_Y - ++spawnIdx[c] * TS;
      board[r][c] = t;
    }
  }
}

function animateFall(cap) {
  const jobs = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const s = board[r][c].sprite;
    const ty = sy(r);
    if (s.y !== ty) {
      const cells = Math.abs(ty - s.y) / TS;
      jobs.push(tw(s, { y: ty }, Math.min(cap, 0.08 + cells * 0.04)));
    }
  }
  return Promise.all(jobs);
}

function shuffleBoard() {
  const colors = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) colors.push(board[r][c].color);
  for (let tries = 0; tries < 200; tries++) {
    for (let i = colors.length - 1; i > 0; i--) {
      const j = rnd(i + 1);
      [colors[i], colors[j]] = [colors[j], colors[i]];
    }
    let i = 0;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      board[r][c].color = colors[i];
      board[r][c].sprite.texture = tileTextures[colors[i++]];
    }
    if (findMatches().size === 0 && hasMove()) return;
  }
}

// ---- combat ----
// Single place enemy damage flows through, so every hit shows its effect.
function hitEnemy(t, dmg) {
  t.hp -= dmg;
  if (dmg > 0 && t.fx !== undefined) {
    floatText(t.fx, t.fy, '-' + dmg, 0xffaa66);
    hitSpark(t.fx, t.fy);
  }
}

function dealDamage(dmg) {
  // Pour order: the clicked target first, then the rest in card order.
  const order = targetEnemy && targetEnemy.hp > 0 && enemies.includes(targetEnemy)
    ? [targetEnemy, ...enemies.filter(e => e !== targetEnemy)]
    : enemies;
  let any = false;
  for (const e of order) {
    if (dmg <= 0) break;
    if (e.hp <= 0) continue;
    const hit = Math.min(e.hp, dmg);
    hitEnemy(e, hit);
    dmg -= hit;
    any = true;
  }
  if (any) shake(enemyLayer, 3, 0.15);
}

// Hit the first n living enemies (target-first order) for the full amount.
function dealDamageN(dmg, n) {
  const order = targetEnemy && targetEnemy.hp > 0 && enemies.includes(targetEnemy)
    ? [targetEnemy, ...enemies.filter(e => e !== targetEnemy)]
    : enemies;
  let hit = 0;
  for (const e of order) {
    if (hit >= n) break;
    if (e.hp <= 0) continue;
    hitEnemy(e, dmg);
    hit++;
  }
  if (hit) shake(enemyLayer, 3, 0.15);
}

// Hit every living enemy for the full amount.
function dealDamageAll(dmg) {
  let any = false;
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    hitEnemy(e, dmg);
    any = true;
  }
  if (any) shake(enemyLayer, 3, 0.15);
}

function checkEnemies() {
  let newDeath = false;
  for (const e of enemies) {
    if (e.hp <= 0 && !e.dying) { e.dying = true; newDeath = true; }
  }
  rebuildEnemyUI();
  if (newDeath) {
    // Dead enemies linger as ghosts so the kill reads, then leave; the next
    // wave only comes in once the board is actually clear.
    setTimeout(() => {
      if (phase === 'over') return;
      enemies = enemies.filter(e => !e.dying);
      if (targetEnemy && !enemies.includes(targetEnemy)) targetEnemy = null;
      if (enemies.length === 0) { wave++; spawnWave(); }
      else rebuildEnemyUI();
    }, 600);
  }
}

function spawnWave() {
  // Tuned from sim.js: player dmg/turn ~40 x dmgMult; wave 1 group (~100 HP)
  // takes ~2-3 turns and that ratio roughly holds as waves scale. Enemy ATK
  // grows slowly (5+wave) since player HP/healing doesn't scale.
  const n = Math.min(2 + Math.floor((wave - 1) / 2), 5);
  enemies = [];
  targetEnemy = null;
  for (let i = 0; i < n; i++) {
    const hp = 30 + wave * 16 + i * 8;
    // shownHp trails hp so bars drain visibly; spawnedAt drives the grow-in.
    enemies.push({ hp, shownHp: hp, maxHp: hp, atk: 5 + wave, cd: 2 + (i % 2), maxCd: 2 + (i % 2), spawnedAt: performance.now() });
  }
  rebuildEnemyUI();
  if (phase !== 'init') floatText(280, 400, t('wave') + ' ' + wave, 0xffd700, 48, 1.6);
}

async function enemyPhase() {
  if (phase === 'over') return;
  let hit = 0;
  for (const e of enemies) {
    if (e.hp <= 0) continue; // dying enemies don't attack
    e.cd--;
    if (e.cd <= 0) { hit += e.atk; e.cd = e.maxCd; }
  }
  if (hit > 0) {
    const absorbed = Math.min(playerShield, hit);
    playerShield -= absorbed;
    playerHP -= hit - absorbed;
    flash.alpha = 0.3;
    tw(flash, { alpha: 0 }, 0.4);
    shake(app.stage, 5, 0.25); // enemy attack impact
    if (hit - absorbed > 0) floatText(120, 26, '-' + (hit - absorbed), 0xff6666, 20);
  }
  rebuildEnemyUI();
  updateHUD();
  if (playerHP <= 0) { gameOver(); return; }
  timeLeft = TURN_TIME + timeBonus;
  timeBonus = 0;
  timerRunning = false; // next turn waits for the first match
  phase = 'player';
}

// ---- skills ----
// Skill bag: skills are not tied to colors. Each of the 5 color slots charges
// from its own tiles; the player assigns any skill to any slot (BAG button).
// needsBoard skills touch the board, so they only work during the player phase.
const strongest = () => enemies.filter(e => e.hp > 0).sort((a, b) => b.hp - a.hp)[0];
const weakest = () => enemies.filter(e => e.hp > 0).sort((a, b) => a.hp - b.hp)[0];
const sd = base => Math.round(base * dmgMult()); // scaled skill damage
// Damage balance: single-target 70 > AoE 25 x N enemies (50-125 total,
// wave-size dependent) > execute 50 (finisher on the weakest). Sacrifice
// pays 5 HP for +20 over Snipe.
const SKILLS = [
  { id: 'dmgAll', get name() { return t('skill.dmgAll.name'); }, desc: () => `${sd(25)} ${t('skill.dmgAll.desc')}`,
    use() { enemies.forEach(e => hitEnemy(e, sd(25))); shake(enemyLayer, 3, 0.15); checkEnemies(); } },
  { id: 'snipe', get name() { return t('skill.snipe.name'); }, desc: () => `${sd(70)} ${t('skill.snipe.desc')}`,
    use() { const t = strongest(); if (t) { hitEnemy(t, sd(70)); checkEnemies(); } } },
  { id: 'execute', get name() { return t('skill.execute.name'); }, desc: () => `${sd(50)} ${t('skill.execute.desc')}`,
    use() { const t = weakest(); if (t) { hitEnemy(t, sd(50)); checkEnemies(); } } },
  { id: 'drain', get name() { return t('skill.drain.name'); }, desc: () => `${sd(30)} ${t('skill.drain.desc')}`,
    use() { const t = strongest(); if (t) { const d = Math.min(t.hp, sd(30)); hitEnemy(t, d); playerHP = Math.min(100, playerHP + d); checkEnemies(); } } },
  { id: 'sacrifice', get name() { return t('skill.sacrifice.name'); }, desc: () => `${t('skill.sacrifice.desc')} ${sd(90)} ${t('skill.sacrifice.desc2')}`,
    use() { playerHP = Math.max(1, playerHP - 5); const t = strongest(); if (t) { hitEnemy(t, sd(90)); checkEnemies(); } } },
  { id: 'meteor', get name() { return t('skill.meteor.name'); }, desc: () => `${sd(15)} ${t('skill.meteor.desc')}`, needsBoard: true,
    use() { enemies.forEach(e => hitEnemy(e, sd(15))); shake(enemyLayer, 3, 0.15); checkEnemies(); markBlast(); freeResolve(); } },
  { id: 'delay', get name() { return t('skill.delay.name'); }, desc: () => t('skill.delay.desc'),
    use() { enemies.forEach(e => { e.cd = Math.min(9, e.cd + 2); }); rebuildEnemyUI(); } },
  { id: 'stun', get name() { return t('skill.stun.name'); }, desc: () => t('skill.stun.desc'),
    use() { const t = [...enemies].sort((a, b) => a.cd - b.cd)[0]; if (t) { t.cd = Math.min(9, t.cd + 4); rebuildEnemyUI(); } } },
  { id: 'weaken', get name() { return t('skill.weaken.name'); }, desc: () => t('skill.weaken.desc'),
    use() { enemies.forEach(e => { e.atk = Math.max(1, e.atk - 2); }); rebuildEnemyUI(); } },
  { id: 'heal', get name() { return t('skill.heal.name'); }, desc: () => t('skill.heal.desc'),
    use() { playerHP = Math.min(100, playerHP + 30); } },
  { id: 'shield', get name() { return t('skill.shield.name'); }, desc: () => t('skill.shield.desc'),
    use() { playerShield += 25; } },
  { id: 'charge', get name() { return t('skill.charge.name'); }, desc: () => t('skill.charge.desc'),
    use(i) { for (let j = 0; j < NC; j++) if (j !== i) charge[j] = Math.min(SKILL_MAX, charge[j] + 8); } },
  { id: 'timewarp', get name() { return t('skill.timewarp.name'); }, desc: () => t('skill.timewarp.desc'),
    use(i) { if (!timerRunning) { charge[i] = SKILL_MAX; return; } timeLeft = Math.min(15, timeLeft + 5); } }, // refund if timer not armed
  { id: 'doubletime', get name() { return t('skill.doubletime.name'); }, desc: () => t('skill.doubletime.desc'),
    use() { timeBonus += 5; } },
  // Board skills resolve their cells right away as a free move (freeResolve),
  // then the player turn continues; they never end the turn.
  { id: 'blast', get name() { return t('skill.blast.name'); }, desc: () => t('skill.blast.desc'), needsBoard: true,
    use() { markBlast(); freeResolve(); } },
  { id: 'wipe', get name() { return t('skill.wipe.name'); }, desc: () => t('skill.wipe.desc'), needsBoard: true,
    use() { markWipe(); freeResolve(); } },
  { id: 'quake', get name() { return t('skill.quake.name'); }, desc: () => t('skill.quake.desc'), needsBoard: true,
    use() { const r = rnd(ROWS); addBonusMarks([...Array(COLS)].map((_, c) => KEY(r, c))); freeResolve(); } },
  { id: 'bolt', get name() { return t('skill.bolt.name'); }, desc: () => t('skill.bolt.desc'), needsBoard: true,
    use() { const c = rnd(COLS); addBonusMarks([...Array(ROWS)].map((_, r) => KEY(r, c))); freeResolve(); } },
  { id: 'transmute', get name() { return t('skill.transmute.name'); }, desc: () => t('skill.transmute.desc'), needsBoard: true,
    use() { transmute(); } },
  { id: 'shuffle', get name() { return t('skill.shuffle.name'); }, desc: () => t('skill.shuffle.desc'), needsBoard: true,
    use(i) { if (markedSet.size > 0) { charge[i] = SKILL_MAX; return; } shuffleBoard(); } }, // refund if mid-turn
];

function transmute() {
  const counts = Array(NC).fill(0);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) counts[board[r][c].color]++;
  const top = counts.indexOf(Math.max(...counts));
  const bottom = counts.indexOf(Math.min(...counts));
  if (top !== bottom) {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (board[r][c].color === bottom) {
        board[r][c].color = top;
        board[r][c].sprite.texture = tileTextures[top];
      }
    }
    recalcMarks(); // matches made (and broken) by the color change
  }
}
let loadout = ['dmgAll', 'delay', 'heal', 'blast', 'snipe']; // one skill id per color slot

function useSkill(i) {
  if (phase === 'over' || phase === 'init' || charge[i] < SKILL_MAX) return;
  if (timerRunning) return; // skills only fire before the first match
  const skill = SKILLS.find(s => s.id === loadout[i]);
  if (skill.needsBoard && phase !== 'player') return;
  charge[i] = 0;
  shownCharge[i] = 0; // drain the cells instantly on use
  skill.use(i);
  updateHUD();
}
window.addEventListener('keydown', e => {
  const i = '12345'.indexOf(e.key);
  if (i >= 0) useSkill(i);
});

// ---- autopilot: while toggled, plays a matching swap every 100ms ----
// The bot only swaps UNMATCHED tiles, so it can never break or rearrange
// matches that are already locked in (markedSet includes skill bonus marks).
// That also means every accepted swap strictly grows the matched set.
// recentSwaps (direction-free sig) blocks repeat cycles within a turn.
let recentSwaps = new Set();
function findSwap() {
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]]; // each unordered pair once
  const base = findMatches().size;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    for (const [dr, dc] of dirs) {
      const r2 = r + dr, c2 = c + dc;
      if (!inb(r2, c2)) continue;
      if (markedSet.has(KEY(r, c)) || markedSet.has(KEY(r2, c2))) continue;
      const a = KEY(r, c), b = KEY(r2, c2);
      const sig = a < b ? a * 64 + b : b * 64 + a;
      if (recentSwaps.has(sig)) continue;
      swapCells(r, c, r2, c2);
      const ms = findMatches();
      swapCells(r, c, r2, c2);
      if (ms.size > base) return [r, c, r2, c2, sig]; // grows the matched set
    }
  }
  return null;
}

let auto = false;
const autoBtn = document.getElementById('autoBtn');
autoBtn.onclick = () => {
  auto = !auto;
  autoBtn.textContent = auto ? t('autoOn') : t('autoOff');
};
setInterval(() => {
  if (!auto || phase !== 'player' || swapping) return;
  for (let i = 0; i < NC; i++) if (charge[i] >= SKILL_MAX) useSkill(i); // fire ready skills
  const mv = findSwap();
  if (mv) { recentSwaps.add(mv[4]); doSwap(mv[0], mv[1], mv[2], mv[3]); }
  else if (markedSet.size === 0) shuffleBoard(); // dead board before first match
  // mid-turn with no fresh match: leave it, the armed timer ends the turn
}, 100);

// ---- HUD ----
const hpBar = new PIXI.Graphics();
const hpText = new PIXI.Text('', { fontFamily: 'Arial', fontSize: 14, fill: 0xffffff });
const waveText = new PIXI.Text('', { fontFamily: 'Arial', fontSize: 14, fill: 0xffffff });
const timerBar = new PIXI.Graphics();
const timeText = new PIXI.Text('', { fontFamily: 'Arial', fontSize: 14, fill: 0xffffff });
const skillLayer = new PIXI.Container();
hpText.x = 12; hpText.y = 12;
waveText.anchor.set(1, 0); waveText.x = 548; waveText.y = 12;
timeText.anchor.set(1, 0); timeText.x = 548; timeText.y = 34;
uiLayer.addChild(hpBar, hpText, waveText, timerBar, timeText, skillLayer);

const flash = new PIXI.Graphics();
flash.beginFill(0xff2222).drawRect(0, 0, 560, 800).endFill();
flash.alpha = 0;
flash.eventMode = 'none'; // full-screen overlay would otherwise eat all input
app.stage.addChild(flash);

function updateHUD() {
  hpBar.clear();
  hpBar.beginFill(0x442222).drawRect(12, 34, 220, 10).endFill();
  hpBar.beginFill(0x66dd66).drawRect(12, 34, 220 * Math.max(0, playerHP) / 100, 10).endFill();
  hpText.text = `${t('hp')} ${Math.max(0, playerHP)}${playerShield > 0 ? ` (+${playerShield})` : ''}`;
  waveText.text = `${t('wave')} ${wave}  x${Math.round(dmgMult() * 10) / 10}`;
  rebuildSkills();
}

function drawTimer() {
  timerBar.clear();
  if (phase !== 'player') { timeText.text = ''; return; }
  if (!timerRunning) {
    // Untimed planning phase: the 10s only start after the first match.
    timerBar.beginFill(0x3498db).drawRect(12, 48, 440, 8).endFill();
    timeText.text = t('makeMatch');
    return;
  }
  timerBar.beginFill(0x333355).drawRect(12, 48, 440, 8).endFill();
  timerBar.beginFill(0xf1c40f).drawRect(12, 48, 440 * Math.min(1, timeLeft / TURN_TIME), 8).endFill();
  timeText.text = timeLeft.toFixed(1) + 's';
}

function rebuildSkills() {
  skillLayer.removeChildren().forEach(c => c.destroy({ children: true }));
  for (let i = 0; i < NC; i++) {
    const skill = SKILLS.find(s => s.id === loadout[i]);
    const ready = charge[i] >= SKILL_MAX;
    const g = new PIXI.Container();
    g.x = 70 + i * 105; g.y = 706;
    const bg = new PIXI.Graphics();
    bg.lineStyle(ready ? 3 : 1, ready ? 0xffffff : 0x555577);
    bg.beginFill(COLOR_HEX[i], ready ? 1 : 0.3);
    bg.drawCircle(0, 0, 26);
    bg.endFill();
    if (slotHover === i) { // drag-over target ring
      bg.lineStyle(3, 0xffd700);
      bg.drawCircle(0, 0, 33);
    }
    g.addChild(bg);
    const key = new PIXI.Text(String(i + 1), { fontFamily: 'Arial', fontSize: 20, fontWeight: 'bold', fill: 0xffffff });
    key.anchor.set(0.5);
    g.addChild(key);
    const name = new PIXI.Text(skill.name, { fontFamily: 'Arial', fontSize: 9, fontWeight: 'bold', fill: ready ? 0xffffff : 0x8888aa });
    name.anchor.set(0.5, 0); name.y = 31;
    g.addChild(name);
    // 20-cell charge bar: fills left to right as shownCharge trails charge.
    const cells = new PIXI.Graphics();
    const cw = 3, gap = 1, ch = 6, totalW = SKILL_MAX * (cw + gap) - gap; // 79px
    for (let c = 0; c < SKILL_MAX; c++) {
      cells.beginFill(c < shownCharge[i] ? COLOR_HEX[i] : 0x2a2a44);
      cells.drawRect(c * (cw + gap) - totalW / 2, 42, cw, ch);
      cells.endFill();
    }
    g.addChild(cells);
    g.eventMode = 'static';
    g.cursor = ready ? 'pointer' : 'default';
    g.on('pointerdown', () => useSkill(i));
    skillLayer.addChild(g);
  }
}

function rebuildEnemyUI() {
  enemyLayer.removeChildren().forEach(c => c.destroy({ children: true }));
  // Rank reads at a glance, no words: gold border/heart = most HP, light =
  // least HP, red sword = hardest hitter, green sword = softest. Red border
  // always means "attacks next turn".
  const hps = enemies.map(e => e.shownHp), atks = enemies.map(e => e.atk);
  const maxHp = Math.max(...hps), minHp = Math.min(...hps);
  const maxAtk = Math.max(...atks), minAtk = Math.min(...atks);
  const hpSpread = maxHp !== minHp, atkSpread = maxAtk !== minAtk;
  const topHp = Math.max(...enemies.map(e => e.maxHp)); // size anchor: 0 HP -> 0.6x, this -> 1x
  const now = performance.now();
  const w = 96, h = 84, gap = 10;
  let x = (560 - (enemies.length * w + (enemies.length - 1) * gap)) / 2;
  for (const e of enemies) {
    const g = new PIXI.Container();
    // Card size tracks shownHp (drains visibly): full-size at the wave's
    // highest max HP, shrinking toward 0.6x near death. New enemies grow in.
    let s = 0.6 + 0.4 * Math.max(0, e.shownHp) / topHp;
    s *= Math.min(1, (now - e.spawnedAt) / 400);
    g.pivot.set(w / 2, h / 2); // scale around the card center, layout stays put
    g.scale.set(s);
    if (e.dying) g.alpha = 0.35; // ghost on the way out
    g.x = x + w / 2; g.y = 62 + h / 2;
    e.fx = x + w / 2; e.fy = 62 + 24; // hit-effect anchor (layout coords)
    const border = e.cd <= 1 ? 0xff5555
      : hpSpread && e.shownHp === maxHp ? 0xffd700
      : hpSpread && e.shownHp === minHp ? 0xdddddd : 0x555577;
    const bg = new PIXI.Graphics();
    bg.lineStyle(2, border);
    bg.beginFill(0x2d2d44);
    bg.drawRoundedRect(0, 0, w, h, 10);
    bg.endFill();
    bg.beginFill(0x442222).drawRect(8, h - 18, w - 16, 8).endFill();
    bg.beginFill(0xee6666).drawRect(8, h - 18, (w - 16) * Math.max(0, e.shownHp) / e.maxHp, 8).endFill();
    if (targetEnemy === e) { // priority target frame
      bg.lineStyle(3, 0xffd700);
      bg.drawRoundedRect(-4, -4, w + 8, h + 8, 12);
    }
    g.addChild(bg);
    g.eventMode = 'static';
    g.cursor = 'pointer';
    g.on('pointerdown', () => { // click to (un)target: match damage hits it first
      targetEnemy = targetEnemy === e ? null : e;
      rebuildEnemyUI();
    });
    const cd = new PIXI.Text(String(e.cd), { fontFamily: 'Arial', fontSize: 30, fontWeight: 'bold', fill: e.cd <= 1 ? 0xff6666 : 0xffffff });
    cd.anchor.set(0.5); cd.x = w / 2; cd.y = 26;
    g.addChild(cd);
    const hpCol = hpSpread && e.shownHp === maxHp ? 0xffd700 : hpSpread && e.shownHp === minHp ? 0xdddddd : 0xaaaacc;
    const atkCol = atkSpread && e.atk === maxAtk ? 0xff6666 : atkSpread && e.atk === minAtk ? 0x66dd66 : 0xaaaacc;
    const hpT = new PIXI.Text('♥ ' + Math.max(0, Math.round(e.shownHp)), { fontFamily: 'Arial', fontSize: 13, fontWeight: 'bold', fill: hpCol });
    hpT.anchor.set(0, 0); hpT.x = 8; hpT.y = h - 38;
    g.addChild(hpT);
    const atkT = new PIXI.Text('⚔ ' + e.atk, { fontFamily: 'Arial', fontSize: 13, fontWeight: 'bold', fill: atkCol });
    atkT.anchor.set(1, 0); atkT.x = w - 8; atkT.y = h - 38;
    g.addChild(atkT);
    enemyLayer.addChild(g);
    x += w + gap;
  }
}

// HP bars drain toward real HP, charge cells fill toward real charge, and
// new cards grow in; rebuild only while something is actually animating.
app.ticker.add(dt => {
  const step = dt / 60;
  const now = performance.now();
  let anim = false;
  for (let i = 0; i < NC; i++) {
    if (shownCharge[i] !== charge[i]) {
      shownCharge[i] += Math.sign(charge[i] - shownCharge[i]) * Math.min(Math.abs(charge[i] - shownCharge[i]), 30 * step);
      anim = true;
    }
  }
  if (anim) rebuildSkills();
  for (const e of enemies) {
    if (e.shownHp !== e.hp) {
      const d = 90 * step; // HP per second drain speed
      e.shownHp += Math.sign(e.hp - e.shownHp) * Math.min(Math.abs(e.hp - e.shownHp), d);
      anim = true;
    }
    if (now - e.spawnedAt < 450) anim = true;
  }
  if (anim) rebuildEnemyUI();
});

function gameOver() {
  phase = 'over';
  const g = new PIXI.Container();
  const bg = new PIXI.Graphics();
  bg.beginFill(0x000000, 0.75).drawRect(0, 0, 560, 800).endFill();
  g.addChild(bg);
  const t1 = new PIXI.Text(t('gameOver'), { fontFamily: 'Arial', fontSize: 42, fontWeight: 'bold', fill: 0xff5555 });
  t1.anchor.set(0.5); t1.x = 280; t1.y = 360;
  const t2 = new PIXI.Text(`${t('reached')} ${wave}\n${t('restart')}`, { fontFamily: 'Arial', fontSize: 18, fill: 0xffffff, align: 'center' });
  t2.anchor.set(0.5); t2.x = 280; t2.y = 420;
  g.addChild(t1, t2);
  g.eventMode = 'static';
  g.on('pointerdown', () => location.reload());
  app.stage.addChild(g);
}

// ---- skill bag UI (HTML panel docked at top; drag cards onto canvas slots) ----
let pickedSkill = null;
let slotHover = -1; // canvas slot highlighted as a drag target, -1 = none
const bagEl = document.getElementById('bag');
const skillListEl = document.getElementById('skillList');
const slotRowEl = document.getElementById('slotRow');

function renderBag() {
  skillListEl.innerHTML = '';
  SKILLS.forEach((s, idx) => {
    const d = document.createElement('div');
    d.className = 'skillCard' + (pickedSkill === idx ? ' picked' : '');
    const b = document.createElement('b');
    b.textContent = s.name;
    const span = document.createElement('span');
    span.textContent = typeof s.desc === 'function' ? s.desc() : s.desc;
    d.append(b, span);
    d.draggable = true;
    d.addEventListener('dragstart', e => {
      e.dataTransfer.setData('text/plain', s.id);
      e.dataTransfer.effectAllowed = 'copy';
    });
    d.addEventListener('dragend', () => { slotHover = -1; rebuildSkills(); });
    // tap-to-pick fallback (mobile / no drag)
    d.onclick = () => { pickedSkill = idx; renderBag(); renderSlotRow(); };
    skillListEl.appendChild(d);
  });
}

// Canvas slot i sits at (70 + i*105, 706); generous box covers circle + label.
function slotAt(clientX, clientY) {
  const rect = app.view.getBoundingClientRect();
  const cx = (clientX - rect.left) * 560 / rect.width;
  const cy = (clientY - rect.top) * 800 / rect.height;
  if (cy < 646 || cy > 766) return -1;
  for (let i = 0; i < NC; i++) {
    if (Math.abs(cx - (70 + i * 105)) < 52) return i;
  }
  return -1;
}

app.view.addEventListener('dragover', e => {
  e.preventDefault(); // allow drop
  const i = slotAt(e.clientX, e.clientY);
  if (i !== slotHover) { slotHover = i; rebuildSkills(); }
});
app.view.addEventListener('dragleave', () => { slotHover = -1; rebuildSkills(); });
app.view.addEventListener('drop', e => {
  e.preventDefault();
  const i = slotAt(e.clientX, e.clientY);
  const id = e.dataTransfer.getData('text/plain');
  slotHover = -1;
  if (i >= 0 && SKILLS.some(s => s.id === id)) {
    loadout[i] = id;
    if (!slotRowEl.classList.contains('hidden')) renderSlotRow();
  }
  rebuildSkills();
});

function renderSlotRow() {
  slotRowEl.classList.remove('hidden');
  slotRowEl.innerHTML = '';
  COLOR_HEX.forEach((hex, i) => {
    const btn = document.createElement('button');
    btn.style.background = '#' + hex.toString(16).padStart(6, '0');
    btn.textContent = `${i + 1}: ${SKILLS.find(s => s.id === loadout[i]).name}`;
    btn.onclick = () => {
      loadout[i] = SKILLS[pickedSkill].id;
      pickedSkill = null;
      rebuildSkills();
      closeBag();
    };
    slotRowEl.appendChild(btn);
  });
}

function closeBag() {
  bagEl.classList.add('hidden');
  pickedSkill = null;
  if (slotHover !== -1) { slotHover = -1; rebuildSkills(); }
}
document.getElementById('bagBtn').onclick = () => {
  pickedSkill = null;
  slotRowEl.classList.add('hidden');
  renderBag();
  bagEl.classList.remove('hidden');
};
document.getElementById('bagClose').onclick = closeBag;

// ---- start ----
genBoard();
spawnWave();
updateHUD();
timeLeft = TURN_TIME;
phase = 'player';
