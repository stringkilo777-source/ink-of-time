(function () {
  'use strict';

  /* =========================================================
     1:1 逐格像素点阵图标引擎（复刻原设计图6大像素图标 + 动态主题色绑定）
     色板字符映射：
     'K' = 像素深黑描边 (#141013)
     'W' = 高光纯白 (#ffffff)
     'G' = 银灰金属 (#b8afb4)
     'D' = 暗灰金属 (#6e6469)
     'P' = 主题主色 var(--iot-accent)
     'L' = 主题浅高光粉 var(--iot-accent-light)
     'S' = 主题暗阴影粉 var(--iot-accent-dark)
     ========================================================= */

  var PALETTE = {
    K: '#141013',
    W: '#ffffff',
    G: '#c2b8bd',
    D: '#70656a',
    P: 'var(--iot-accent)',
    L: 'var(--iot-accent-light)',
    S: 'var(--iot-accent-dark)'
  };

  var GRIDS = {
    /* 1. 你画我猜：交叉像素画笔 ✕ 手柄 + PK 气泡 */
    pictionary: [
      '........................',
      '....KK..........W...KK..',
      '...KPPK........WWW.KWWK.',
      '..KPLPPK........W.KWGWWK',
      '..KPPKPPK........KWGWWK.',
      '...KK.KPPK......KWGWWK..',
      '.......KPPK....KWGWWK...',
      '..W.....KPPK..KWGWWK....',
      '.........KPPKKWGWWKKK...',
      '..........KPKWGWWKLLLK..',
      '..........KWGWWKKLKKKLK.',
      '.........KWGWWKPKLKLKLK.',
      '........KWGWWKPPKLLKLLK.',
      '.......KDDWWK..KKKKKKKK.',
      '......KDDDWK..KLLLLLLLLK',
      '.....KDDDDK..KLPPPPPPPPLK',
      '....KWWDDK...KLPKPPPPKPLK',
      '...KWKKDK...KLPPKKPPKPPLK',
      '..KKK.KK....KLPPKPPPPKPLK',
      '............KLPPPPPPPPLK',
      '............KLPPKKKKPPLK',
      '............KPPPK..KPPPK',
      '............KKKK....KKKK',
      '........................'
    ],

    /* 2. 共写手账：摊开双页手账本 + 粉色书签 + 斜铅笔 + 猫爪印 */
    cojournal: [
      '........................',
      '....................W...',
      '...................WWW..',
      '....................W...',
      '..KKKKKKKKKK.KKKKKKKKK..',
      '.KWWWWWWWWWK.KWWPLLWWWK.',
      '.KWWWWKKWWWK.KWWPLLWWWK.',
      '.KWWWKLKWWWK.KWWPLLWWWK.',
      '.KWWKLKWWWWK.KWWPLLWWWK.',
      '.KWKLKWWWWWK.KWWPLLWWWK.',
      '.KKLKWWWWWWK.KWWPKKWWWK.',
      '.KWWKGGGGWWK.KWWWWWWWWK.',
      '.KWWWWWWWWWK.KWWPWPWWWK.',
      '.KWWGGGGGGWK.KWPWWWPWWK.',
      '.KWWWWWWWWWK.KWWPPPWWWK.',
      '.KWWGGGGWWWK.KWWPPPWWWK.',
      '.KWWWWWWWWWK.KWWWWWWWWK.',
      '.KSSSSSSSSSK.KSSSSSSSSK.',
      '..KKKKKKKKKK.KKKKKKKKK..',
      '...W....................',
      '..WWW...................',
      '...W....................',
      '........................',
      '........................'
    ],

    /* 3. TA的手账：精装带锁日记本 + 悬浮银钥匙 */
    secret: [
      '........................',
      '....KKKKKKKKKKKK........',
      '...KSSLLLLLLLLLLK.......',
      '...KSKPPPPPPPPPPK..W....',
      '...KSKPPKKKKKKPPK.WWW...',
      '...KSKPPKWWWWKPPK..W....',
      '...KSKPPKGGGGKPPK.......',
      '...KSKPPKKKKKKPPK.......',
      '...KSKPPPPPPPPPPK..KKK..',
      '...KSKPPPPPPPPPPK.KGGGK.',
      '...KSKPPPPPPKKKKK.KGKGK.',
      '...KSKPPPPPKDDDDDK.KKGK.',
      '...KSKPPPPPKDDKDDK..KGK.',
      '...KSKPPPPPKDDDDDK.KGGK.',
      '...KSKPPPPPPKKKKK..KGK..',
      '...KSKPPPPPPPPPPK.KGGK..',
      '...KSKPPPPPPPPPPK..KK...',
      '...KSKPPPPPPPPPPK.......',
      '...KSKSSSSSSSSSSK.......',
      '...KSKKKKKKKKKKKK.......',
      '....KKKKKKKKKKKK........',
      '........................',
      '........................',
      '........................'
    ],

    /* 4. 陪聊气泡：像素双层对话框 + 清晰 LOVE 像素字 */
    bubble: [
      '........................',
      '...................W....',
      '..................WWW...',
      '...................W....',
      '..KKKKKKKKKKKKKKKKKK....',
      '.KLLLLLLLLLLLLLLLLLLK...',
      '.KLPPPPPPPPPPPPPPPPLK...',
      '.KLPWWWWWWWWWWWWWWPLK...',
      '.KLPWKWWKKWWKWKWWKPLK...',
      '.KLPWKWKWKWWKWKWKKPLK...',
      '.KLPWKWKWKWWKWKWWKPLK...',
      '.KLPWKWKWKWWKWKWKKPLK...',
      '.KLPWKKWWKKWWKKWWKPLK...',
      '.KLPWWWWWWWWWWWWWWPLK...',
      '.KLPPPPPPPPPPPPPPPPLK...',
      '.KSSSSSSSSSSSSSSSSSSK...',
      '..KKKKKKPPKKKKKKKKKK....',
      '......KPPK..............',
      '.....KPPK...............',
      '....KKKK................',
      '..W.....................',
      '.WWW....................',
      '..W.....................',
      '........................'
    ],

    /* 5. 有趣瞬间：金属图钉 + 大颗像素爱心便签 */
    moment: [
      '........................',
      '..........KKKK..........',
      '.........KGGGGK.........',
      '..........KDDK......W...',
      '.....KKKK.KDDK.KKKKWWW..',
      '...KKLLLLKKKKKKLLLLKW...',
      '..KLLPPPPPKKKKPPPPPLK...',
      '.KLPPPPPPPPPPPPPPPPPLK..',
      '.KLPPPPPPPPPPPPPPPPPLK..',
      '.KLPPKKKPPPPPPPPPPPPLK..',
      '.KLPPPKPPKKPPPPKPKPPLK..',
      '.KLPPPKPPKKPPPPKPKPPLK..',
      '..KLPPPPPSSPPPPKKKPPLK..',
      '..KLPPPPPPPPPPPPPPPLK...',
      '...KLPPPPPPPPPPPPSSK....',
      '....KLPPPPPPPPPPSSK.....',
      '.....KLPPPPPPPPSSK......',
      '......KLPPPPPPSSK.......',
      '...W...KLPPPPSSK........',
      '..WWW...KLPSSSK.........',
      '...W.....KSSSK..........',
      '..........KKK...........',
      '........................',
      '........................'
    ],

    /* 6. 幸运占卜：环绕星轨魔法水晶球 + 底座 */
    fortune: [
      '........................',
      '...............L........',
      '......W.......LLL.......',
      '........KKKKKK.L........',
      '......KKLLLLLLKK........',
      '.....KLLWWLPPPPPK...W...',
      '....KLLWWWWLPPPPPK......',
      '...KLPPWWLPPPPPPPSK.....',
      '..LKLPPPPPPPPPPPPSKL....',
      '.LLLKLPPPPPPPPPPPSKLLL..',
      '..L.KLPPPPPPPPPPPSK.L...',
      '....KLPPPPPPPPPSSSK.....',
      '.....KSPPPPPPPSSSK......',
      '......KSSSSSSSSSK.......',
      '.......KKKKKKKKK........',
      '......KGGGGGGGGGK.......',
      '.....KDDDDDDDDDDDK......',
      '....KGGGGGGGGGGGGGK.....',
      '....KKKKKKKKKKKKKKK.....',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................'
    ]
  };

  function renderPixelIcon(name, sizePx) {
    var rows = GRIDS[name] || GRIDS.fortune;
    var size = sizePx || 64;
    var rects = [];

    for (var y = 0; y < rows.length; y++) {
      var row = rows[y];
      var x = 0;
      while (x < row.length) {
        var ch = row[x];
        if (ch === '.' || !PALETTE[ch]) {
          x++;
          continue;
        }
        var run = 1;
        while (x + run < row.length && row[x + run] === ch) run++;
        rects.push(
          '<rect x="' + x + '" y="' + y + '" width="' + run + '" height="1" fill="' + PALETTE[ch] + '"/>'
        );
        x += run;
      }
    }

    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" ' +
      'shape-rendering="crispEdges" style="display:block;overflow:visible;">' +
      rects.join('') + '</svg>';
  }

  window.IOT_PIXEL = {
    render: renderPixelIcon
  };

})();
