(function () {
  'use strict';

  /* =========================================================
     48×48 纯正像素艺术点阵绘图引擎（带阶梯锯齿黑边 + 立体像素投影 + 动态换肤）
     ========================================================= */
  var SIZE = 48;
  var PAL = {
    K: '#120e11',                  /* 1px 阶梯黑边 */
    O: 'rgba(0,0,0,0.34)',         /* 右下像素投影 */
    W: '#ffffff',                  /* 纯白高光/书页 */
    I: 'var(--iot-accent-pale)',   /* 浅粉白内衬（气泡内底/爱心浅高光） */
    L: 'var(--iot-accent-light)',  /* 浅樱粉高光 */
    P: 'var(--iot-accent)',        /* 主题主粉 */
    S: 'var(--iot-accent-dark)',   /* 暗粉阴影/折角背面 */
    M: '#4f2833',                  /* 手柄按键暗紫棕 */
    E: '#dfd9dd',                  /* 浅银灰笔杆/钥匙亮面 */
    G: '#a69da2',                  /* 中银灰金属/底座亮层 */
    D: '#685f64'                   /* 深灰握柄/搭扣锁/底座暗层 */
  };

  var svgBodyCache = {};

  function makeGrid() {
    var g = new Array(SIZE);
    for (var y = 0; y < SIZE; y++) g[y] = new Array(SIZE);
    return g;
  }

  function pset(g, x, y, c) {
    var ix = Math.round(x), iy = Math.round(y);
    if (ix >= 0 && ix < SIZE && iy >= 0 && iy < SIZE) g[iy][ix] = c;
  }

  function rect(g, x, y, w, h, c) {
    for (var dy = 0; dy < h; dy++) {
      for (var dx = 0; dx < w; dx++) pset(g, x + dx, y + dy, c);
    }
  }

  function rrect(g, x, y, w, h, c) {
    for (var dy = 0; dy < h; dy++) {
      for (var dx = 0; dx < w; dx++) {
        if ((dx === 0 || dx === w - 1) && (dy === 0 || dy === h - 1)) continue;
        pset(g, x + dx, y + dy, c);
      }
    }
  }

  function disc(g, cx, cy, r, c) {
    var r2 = r * r;
    for (var y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      for (var x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r2) pset(g, x, y, c);
      }
    }
  }

  function line(g, x0, y0, x1, y1, rad, c) {
    var steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var x = x0 + (x1 - x0) * t;
      var y = y0 + (y1 - y0) * t;
      if (rad <= 0.6) pset(g, x, y, c);
      else disc(g, x, y, rad, c);
    }
  }

  function bitmap(g, x0, y0, rows, c) {
    for (var y = 0; y < rows.length; y++) {
      var r = rows[y];
      for (var x = 0; x < r.length; x++) {
        if (r[x] !== '.' && r[x] !== ' ') pset(g, x0 + x, y0 + y, PAL[r[x]] ? r[x] : c);
      }
    }
  }

  /* 自动为图层生成 1px 阶梯黑描边 + 右下立体投影，合并到主画布 */
  function stampLayerWithOutline(mainGrid, layerGrid, withShadow) {
    var outlined = makeGrid();
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (var y = 0; y < SIZE; y++) {
      for (var x = 0; x < SIZE; x++) {
        if (layerGrid[y][x]) {
          outlined[y][x] = layerGrid[y][x];
        } else {
          for (var d = 0; d < 4; d++) {
            var nx = x + dirs[d][0], ny = y + dirs[d][1];
            if (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE && layerGrid[ny][nx]) {
              outlined[y][x] = 'K';
              break;
            }
          }
        }
      }
    }
    if (withShadow) {
      for (var sy = 0; sy < SIZE; sy++) {
        for (var sx = 0; sx < SIZE; sx++) {
          if (outlined[sy][sx]) {
            if (sx + 1 < SIZE && sy + 2 < SIZE && !mainGrid[sy + 2][sx + 1]) mainGrid[sy + 2][sx + 1] = 'O';
            if (sx + 2 < SIZE && sy + 1 < SIZE && !mainGrid[sy + 1][sx + 2]) mainGrid[sy + 1][sx + 2] = 'O';
          }
        }
      }
    }
    for (var py = 0; py < SIZE; py++) {
      for (var px = 0; px < SIZE; px++) {
        if (outlined[py][px]) mainGrid[py][px] = outlined[py][px];
      }
    }
  }

  function plusSparkle(g, x, y, c) {
    pset(g, x, y, c);
    pset(g, x - 1, y, c); pset(g, x + 1, y, c);
    pset(g, x, y - 1, c); pset(g, x, y + 1, c);
  }

  function flowerSparkle(g, x, y, c) {
    pset(g, x, y - 1, c); pset(g, x, y + 1, c);
    pset(g, x - 1, y, c); pset(g, x + 1, y, c);
  }

  var BUILDERS = {
    /* 1. 你画我猜：粉色铅笔 ✕ 银灰数位笔 + 粉色手柄 + PK圆泡 */
    pictionary: function (main) {
      /* 层1：左上->右下粉色数位笔 */
      var l1 = makeGrid();
      line(l1, 8, 8, 11, 11, 2.2, 'I');
      line(l1, 11, 11, 29, 29, 2.2, 'P');
      line(l1, 12, 10, 28, 26, 0.9, 'L');
      pset(l1, 10, 12, 'K'); pset(l1, 11, 11, 'K'); pset(l1, 12, 10, 'K');
      stampLayerWithOutline(main, l1, true);

      /* 层2：右上->左下银灰专业数位笔（压在粉笔上方） */
      var l2 = makeGrid();
      line(l2, 35, 8, 22, 21, 2.5, 'E');
      line(l2, 34, 7, 22, 19, 1.0, 'W');
      line(l2, 21, 22, 11, 32, 2.4, 'D');
      line(l2, 18, 24, 15, 27, 0.8, 'G');
      pset(l2, 22, 20, 'K'); pset(l2, 23, 21, 'K'); pset(l2, 21, 22, 'K');
      line(l2, 10, 33, 8, 35, 1.3, 'E');
      pset(l2, 7, 36, 'W');
      stampLayerWithOutline(main, l2, true);

      /* 层3：右下像素粉手柄 */
      var l3 = makeGrid();
      rect(l3, 24, 26, 4, 2, 'G');
      rect(l3, 35, 26, 4, 2, 'G');
      rrect(l3, 21, 27, 21, 10, 'P');
      rect(l3, 22, 27, 19, 2, 'L');
      rrect(l3, 19, 31, 6, 10, 'P');
      rrect(l3, 38, 31, 6, 10, 'P');
      rect(l3, 19, 38, 6, 3, 'S');
      rect(l3, 38, 38, 6, 3, 'S');
      /* 挖空手柄底部弧度 */
      rect(l3, 26, 36, 11, 6, null);
      rect(l3, 25, 38, 13, 4, null);
      /* 十字键与四颗按键 */
      pset(l3, 24, 31, 'M'); pset(l3, 23, 32, 'M'); pset(l3, 24, 32, 'M'); pset(l3, 25, 32, 'M'); pset(l3, 24, 33, 'M');
      pset(l3, 37, 30, 'M'); pset(l3, 39, 32, 'M'); pset(l3, 35, 32, 'M'); pset(l3, 37, 34, 'M');
      stampLayerWithOutline(main, l3, true);

      /* 层4：右上 PK 圆气泡 */
      var l4 = makeGrid();
      disc(l4, 38, 18, 5.2, 'I');
      pset(l4, 36, 23, 'I'); pset(l4, 35, 24, 'I');
      bitmap(l4, 34, 16, [
        'KKE.K..K',
        'K..KK.K.',
        'KKE.KK..',
        'K...K.K.',
        'K...K..K'
      ], 'K');
      /* 把字里的辅助E清回I */
      for (var yy = 15; yy <= 21; yy++) {
        for (var xx = 33; xx <= 43; xx++) if (l4[yy][xx] === 'E') l4[yy][xx] = 'I';
      }
      stampLayerWithOutline(main, l4, false);

      plusSparkle(main, 18, 9, 'W');
      flowerSparkle(main, 10, 19, 'L');
      flowerSparkle(main, 44, 25, 'G');
    },

    /* 2. 共写手账：摊开双页手账 + 左页粉笔写字 + 右页书签与猫爪 */
    cojournal: function (main) {
      var book = makeGrid();
      rrect(book, 6, 13, 36, 25, 'S');
      rect(book, 7, 12, 16, 23, 'W');
      rect(book, 25, 12, 16, 23, 'W');
      /* 书脊中缝与底部书页层次 */
      rect(book, 23, 13, 2, 23, 'G');
      rect(book, 7, 34, 16, 2, 'E');
      rect(book, 25, 34, 16, 2, 'E');
      rect(book, 8, 35, 15, 1, 'G');
      rect(book, 25, 35, 15, 1, 'G');
      /* 右页燕尾粉书签 */
      rect(book, 28, 11, 4, 14, 'P');
      rect(book, 28, 11, 1, 13, 'L');
      pset(book, 29, 24, 'W'); pset(book, 30, 24, 'W');
      /* 右页粉色猫爪印 */
      bitmap(book, 33, 20, [
        '.P.P.P.',
        'P.....P',
        '..PPP..',
        '.PPPPP.',
        '.PPPPP.'
      ], 'P');
      /* 左页灰色字迹线 */
      bitmap(book, 10, 27, [
        '..GGGGG...',
        '.GGG..GGGG'
      ], 'G');
      stampLayerWithOutline(main, book, true);

      /* 左页上方斜放粉色小铅笔 */
      var pen = makeGrid();
      line(pen, 20, 16, 13, 23, 1.7, 'P');
      line(pen, 20, 15, 13, 22, 0.7, 'L');
      pset(pen, 12, 24, 'I');
      pset(pen, 11, 25, 'D');
      stampLayerWithOutline(main, pen, false);

      plusSparkle(main, 43, 8, 'W');
      flowerSparkle(main, 45, 13, 'L');
      plusSparkle(main, 8, 41, 'W');
      flowerSparkle(main, 13, 43, 'L');
    },

    /* 3. TA的手账：上锁粉色精装日记本 + 悬浮银钥匙 */
    secret: function (main) {
      var diary = makeGrid();
      rrect(diary, 12, 8, 20, 31, 'P');
      rect(diary, 12, 8, 3, 30, 'S');
      rect(diary, 15, 8, 1, 29, 'K');
      rect(diary, 16, 9, 15, 1, 'L');
      /* 底部白色书页层 */
      rect(diary, 14, 36, 17, 2, 'W');
      rect(diary, 15, 37, 16, 1, 'E');
      /* 封面白色铭牌 */
      rect(diary, 19, 13, 8, 4, 'W');
      rect(diary, 20, 14, 6, 1, 'G');
      rect(diary, 20, 16, 4, 1, 'E');
      /* 右侧深灰金属搭扣锁 */
      rrect(diary, 27, 21, 6, 6, 'D');
      rect(diary, 28, 22, 4, 1, 'G');
      pset(diary, 29, 24, 'K'); pset(diary, 29, 25, 'K');
      stampLayerWithOutline(main, diary, true);

      /* 右侧斜悬浮银色像素钥匙 */
      var key = makeGrid();
      disc(key, 39, 22, 3.2, 'E');
      pset(key, 39, 22, null); pset(key, 40, 22, null);
      line(key, 37, 25, 34, 31, 1.1, 'G');
      pset(key, 36, 29, 'E'); pset(key, 37, 30, 'G');
      pset(key, 35, 31, 'E'); pset(key, 36, 32, 'G');
      stampLayerWithOutline(main, key, true);

      plusSparkle(main, 35, 11, 'W');
      flowerSparkle(main, 38, 15, 'L');
      flowerSparkle(main, 8, 17, 'G');
    },

    /* 4. 陪聊气泡：立体粉框浅粉芯像素气泡 + 大写像素黑字 LOVE */
    bubble: function (main) {
      var bub = makeGrid();
      rrect(bub, 8, 14, 32, 17, 'P');
      rect(bub, 9, 29, 30, 2, 'S');
      /* 左下像素气泡尖角 */
      rect(bub, 14, 30, 5, 2, 'P');
      rect(bub, 14, 32, 3, 2, 'P');
      pset(bub, 14, 34, 'S');
      /* 气泡内浅粉白底衬 */
      rrect(bub, 10, 16, 28, 12, 'I');
      /* 清晰像素黑字 L O V E */
      bitmap(bub, 12, 19, [
        'KK....KKK...K...K..KKKKK',
        'KK...K...K..K...K..KK...',
        'KK...K...K..K...K..KKKK.',
        'KK...K...K..K...K..KK...',
        'KK...K...K...K.K...KK...',
        'KKKKK.KKK.....K....KKKKK'
      ], 'K');
      stampLayerWithOutline(main, bub, true);

      plusSparkle(main, 39, 9, 'W');
      flowerSparkle(main, 42, 13, 'L');
      plusSparkle(main, 12, 39, 'W');
      flowerSparkle(main, 8, 35, 'L');
    },

    /* 5. 有趣瞬间：灰色立体图钉 + 右下卷折角爱心便签 + 手写像素字 To you */
    moment: function (main) {
      var heart = makeGrid();
      disc(heart, 17, 20, 8.2, 'L');
      disc(heart, 30, 20, 8.2, 'L');
      for (var y = 21; y <= 39; y++) {
        var span = Math.max(0, Math.round((39 - y) * 0.88));
        for (var x = 24 - span; x <= 24 + span; x++) pset(heart, x, y, 'L');
      }
      /* 爱心顶部高光与左侧柔光 */
      disc(heart, 15, 17, 4.2, 'I');
      disc(heart, 29, 17, 3.8, 'I');
      /* 右下角微掀起折角（切去右下外缘，翻折出暗玫瑰色三角页角） */
      for (var fy = 27; fy <= 39; fy++) {
        for (var fx = 25; fx <= 39; fx++) {
          if (fx + fy >= 63) pset(heart, fx, fy, null);
          else if (fx + fy >= 58 && heart[fy][fx]) pset(heart, fx, fy, 'S');
        }
      }
      pset(heart, 30, 28, 'K'); pset(heart, 29, 29, 'K'); pset(heart, 28, 30, 'K'); pset(heart, 28, 31, 'K');

      /* 像素手写斜体 To you */
      bitmap(heart, 13, 20, [
        '................K..K.',
        'KKKKK..........K..K..',
        '..K.......K..K..KK...',
        '..K..KK...K..K.......',
        '..K.K..K..K..K.KK....',
        '..K.K..K...KKK.K.K...',
        '..K..KK......K..KK...',
        '...........KK........'
      ], 'K');
      stampLayerWithOutline(main, heart, true);

      /* 顶部斜插灰色金属图钉 */
      var pin = makeGrid();
      rrect(pin, 23, 7, 6, 3, 'E');
      rect(pin, 24, 10, 4, 3, 'D');
      rrect(pin, 22, 12, 7, 3, 'G');
      pset(pin, 25, 15, 'K'); pset(pin, 25, 16, 'K');
      stampLayerWithOutline(main, pin, false);

      plusSparkle(main, 39, 14, 'W');
      plusSparkle(main, 10, 35, 'W');
      flowerSparkle(main, 14, 39, 'L');
    },

    /* 6. 幸运占卜：粉润高光水晶球 + 双层灰底座 + 1px星轨与五角小星 */
    fortune: function (main) {
      /* 外圈 1px 细腻星轨环与小星星（不加粗黑描边，保持灵动呼吸感） */
      for (var a = 0; a < 360; a += 8) {
        if (a > 65 && a < 115) continue;
        var rad = (a * Math.PI) / 180;
        var ox = Math.round(24 + 17.5 * Math.cos(rad));
        var oy = Math.round(22 + 16.5 * Math.sin(rad));
        if (a % 16 === 0) pset(main, ox, oy, 'S');
      }

      /* 灰色阶梯魔法底座 */
      var base = makeGrid();
      rrect(base, 15, 33, 18, 3, 'G');
      rrect(base, 13, 35, 22, 4, 'D');
      rect(base, 15, 35, 18, 1, 'G');
      stampLayerWithOutline(main, base, true);

      /* 粉色水晶球本体 */
      var ball = makeGrid();
      disc(ball, 24, 22, 12.2, 'P');
      for (var y = 10; y <= 35; y++) {
        for (var x = 11; x <= 37; x++) {
          if (!ball[y][x]) continue;
          if ((x - 21) * (x - 21) + (y - 19) * (y - 19) < 82) ball[y][x] = 'L';
          if (x + y > 53) ball[y][x] = 'S';
        }
      }
      disc(ball, 19, 17, 3.6, 'I');
      disc(ball, 18, 16, 2.0, 'W');
      pset(ball, 16, 21, 'W');
      plusSparkle(ball, 28, 27, 'I');
      stampLayerWithOutline(main, ball, false);

      /* 星轨上的两颗精致粉色小星与微光点 */
      bitmap(main, 5, 22, [
        '..L..',
        '.LLL.',
        'LLLLL',
        '.L.L.'
      ], 'L');
      bitmap(main, 36, 9, [
        '..L..',
        '.LLL.',
        'LLLLL',
        '.L.L.'
      ], 'L');
      pset(main, 14, 7, 'W');
      pset(main, 41, 28, 'W');
      flowerSparkle(main, 9, 32, 'L');
    }
  };

  function gridToSvgRects(g) {
    var out = [];
    for (var y = 0; y < SIZE; y++) {
      var x = 0;
      while (x < SIZE) {
        var c = g[y][x];
        if (!c || !PAL[c]) { x++; continue; }
        var run = 1;
        while (x + run < SIZE && g[y][x + run] === c) run++;
        out.push('<rect x="' + x + '" y="' + y + '" width="' + run + '" height="1" fill="' + PAL[c] + '"/>');
        x += run;
      }
    }
    return out.join('');
  }

  function renderPixelIcon(name, sizePx) {
    if (!svgBodyCache[name]) {
      var g = makeGrid();
      var fn = BUILDERS[name] || BUILDERS.fortune;
      fn(g);
      svgBodyCache[name] = gridToSvgRects(g);
    }
    var sz = sizePx || 92;
    return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 48 48" ' +
      'shape-rendering="crispEdges" style="display:block;image-rendering:pixelated;">' +
      svgBodyCache[name] + '</svg>';
  }

  window.IOT_PIXEL = {
    render: renderPixelIcon
  };

})();
