(function () {
  'use strict';

  /* 纤细四芒星（不粗笨）与四点像素小花花装饰 */
  function sparkPlus(cx, cy, color) {
    var c = color || '#ffffff';
    return '<rect x="' + (cx - 1) + '" y="' + (cy - 5) + '" width="2" height="10" fill="' + c + '"/>' +
           '<rect x="' + (cx - 5) + '" y="' + (cy - 1) + '" width="10" height="2" fill="' + c + '"/>';
  }

  function sparkFlower(cx, cy, color) {
    var c = color || 'var(--iot-accent-light)';
    return '<rect x="' + (cx - 1) + '" y="' + (cy - 3) + '" width="2" height="2" fill="' + c + '"/>' +
           '<rect x="' + (cx - 1) + '" y="' + (cy + 1) + '" width="2" height="2" fill="' + c + '"/>' +
           '<rect x="' + (cx - 3) + '" y="' + (cy - 1) + '" width="2" height="2" fill="' + c + '"/>' +
           '<rect x="' + (cx + 1) + '" y="' + (cy - 1) + '" width="2" height="2" fill="' + c + '"/>';
  }

  function pixelStar(cx, cy, color) {
    var c = color || 'var(--iot-accent-light)';
    return '<path d="M' + cx + ' ' + (cy - 5) + ' L' + (cx + 1.6) + ' ' + (cy - 1.6) +
      ' L' + (cx + 5) + ' ' + cy + ' L' + (cx + 1.6) + ' ' + (cy + 1.6) +
      ' L' + cx + ' ' + (cy + 5) + ' L' + (cx - 1.6) + ' ' + (cy + 1.6) +
      ' L' + (cx - 5) + ' ' + cy + ' L' + (cx - 1.6) + ' ' + (cy - 1.6) + ' Z" fill="' + c + '"/>';
  }

  var ICONS = {
    /* 1. 你画我猜：粉色游戏手柄 + PK气泡 + 一支粉数位笔与一支银灰数位笔交叉 */
    pictionary: function () {
      return (
        sparkPlus(42, 24, '#ffffff') +
        sparkFlower(24, 52, 'var(--iot-accent-light)') +
        sparkFlower(106, 62, 'var(--iot-accent-light)') +
        /* 左上->右下：粉色数位笔 */
        '<g transform="translate(54,54) rotate(45)">' +
          '<rect x="-34" y="-5" width="56" height="10" rx="2" fill="var(--iot-accent)" stroke="#141013" stroke-width="3"/>' +
          '<rect x="-34" y="-5" width="10" height="10" fill="var(--iot-accent-light)" stroke="#141013" stroke-width="3"/>' +
          '<rect x="6" y="-5" width="12" height="10" fill="var(--iot-accent-dark)"/>' +
          '<polygon points="22,-5 32,0 22,5" fill="#f5eef0" stroke="#141013" stroke-width="2.6" stroke-linejoin="round"/>' +
        '</g>' +
        /* 右上->左下：银灰色专业数位笔（压在上方交叉） */
        '<g transform="translate(56,56) rotate(-45)">' +
          '<rect x="-32" y="-5.5" width="66" height="11" rx="2" fill="#d8d2d6" stroke="#141013" stroke-width="3"/>' +
          '<rect x="-24" y="-5.5" width="22" height="11" fill="#7c7378" stroke="#141013" stroke-width="2.5"/>' +
          '<rect x="26" y="-5.5" width="8" height="11" fill="var(--iot-accent)" stroke="#141013" stroke-width="2.5"/>' +
          '<polygon points="-32,-5.5 -43,0 -32,5.5" fill="#e8e2e6" stroke="#141013" stroke-width="2.6" stroke-linejoin="round"/>' +
          '<circle cx="-42" cy="0" r="1.5" fill="#141013"/>' +
        '</g>' +
        /* 右下：像素粉色游戏手柄 */
        '<path d="M52 74 H94 L100 82 V102 C100 106 95 108 91 105 L83 97 H63 L55 105 C51 108 46 106 46 102 V82 Z" fill="var(--iot-accent)" stroke="#141013" stroke-width="3.2" stroke-linejoin="round"/>' +
        '<path d="M53 77 H93" stroke="var(--iot-accent-light)" stroke-width="2.5"/>' +
        /* 手柄十字键与四颗小按键 */
        '<path d="M58 84 H62 V80 H66 V84 H70 V88 H66 V92 H62 V88 H58 Z" fill="#5e3a43"/>' +
        '<rect x="84" y="80" width="3.5" height="3.5" fill="#5e3a43"/>' +
        '<rect x="89" y="85" width="3.5" height="3.5" fill="#5e3a43"/>' +
        '<rect x="79" y="85" width="3.5" height="3.5" fill="#5e3a43"/>' +
        '<rect x="84" y="90" width="3.5" height="3.5" fill="#5e3a43"/>' +
        /* 右上 PK 像素小圆牌 */
        '<path d="M88 36 H106 C110 36 113 39 113 43 V51 C113 55 110 58 106 58 H96 L90 64 V58 H88 C84 58 81 55 81 51 V43 C81 39 84 36 88 36 Z" fill="#fff5f7" stroke="#141013" stroke-width="3" stroke-linejoin="round"/>' +
        '<path d="M88 42 V53 M88 42 H94 V48 H88 M99 42 V53 M106 42 L100 47.5 L106 53" stroke="#141013" stroke-width="2.6" stroke-linecap="square" fill="none"/>'
      );
    },

    /* 2. 共写手账：摊开双页书本 + 左页粉色铅笔写字迹 + 右页粉书签与精致猫爪印 */
    cojournal: function () {
      return (
        sparkPlus(110, 22, '#ffffff') +
        sparkFlower(116, 32, 'var(--iot-accent-light)') +
        sparkPlus(18, 96, '#ffffff') +
        sparkFlower(28, 104, 'var(--iot-accent-light)') +
        /* 书壳底座 */
        '<rect x="16" y="32" width="96" height="62" rx="3" fill="var(--iot-accent-dark)" stroke="#141013" stroke-width="3.2"/>' +
        /* 左书页与右书页 */
        '<rect x="20" y="30" width="44" height="58" fill="#fcf8f9" stroke="#141013" stroke-width="2.8"/>' +
        '<rect x="64" y="30" width="44" height="58" fill="#fcf8f9" stroke="#141013" stroke-width="2.8"/>' +
        /* 书页底部厚度层次 */
        '<line x1="22" y1="84" x2="62" y2="84" stroke="#d5c8cc" stroke-width="2.5"/>' +
        '<line x1="66" y1="84" x2="106" y2="84" stroke="#d5c8cc" stroke-width="2.5"/>' +
        /* 左页字迹波浪线 + 斜向写字的粉色画笔 */
        '<path d="M27 72 H46 M30 77 H52" stroke="#b5a4ab" stroke-width="2.4" stroke-linecap="round"/>' +
        '<g transform="translate(42,54) rotate(-42)">' +
          '<rect x="-14" y="-4" width="28" height="8" rx="1.5" fill="var(--iot-accent)" stroke="#141013" stroke-width="2.4"/>' +
          '<rect x="8" y="-4" width="6" height="8" fill="var(--iot-accent-light)"/>' +
          '<polygon points="-14,-4 -22,0 -14,4" fill="#ffe6eb" stroke="#141013" stroke-width="2.2" stroke-linejoin="round"/>' +
        '</g>' +
        /* 右页燕尾粉书签 */
        '<polygon points="73,28 85,28 85,62 79,56 73,62" fill="var(--iot-accent)" stroke="#141013" stroke-width="2.4" stroke-linejoin="round"/>' +
        /* 右页可爱猫爪印（1个大掌垫 + 4个小肉垫） */
        '<ellipse cx="94" cy="68" rx="5.5" ry="4.5" fill="var(--iot-accent)"/>' +
        '<circle cx="87" cy="61" r="2.2" fill="var(--iot-accent)"/>' +
        '<circle cx="91.5" cy="58" r="2.2" fill="var(--iot-accent)"/>' +
        '<circle cx="96.8" cy="58" r="2.2" fill="var(--iot-accent)"/>' +
        '<circle cx="101" cy="61" r="2.2" fill="var(--iot-accent)"/>'
      );
    },

    /* 3. TA的手账：合上的上锁粉色日记本 + 悬浮银灰色钥匙 */
    secret: function () {
      return (
        sparkPlus(92, 30, '#ffffff') +
        sparkFlower(100, 40, 'var(--iot-accent-light)') +
        sparkFlower(18, 44, 'var(--iot-accent-light)') +
        /* 日记本书脊与封面 */
        '<rect x="28" y="24" width="54" height="78" rx="3" fill="var(--iot-accent)" stroke="#141013" stroke-width="3.2"/>' +
        '<rect x="28" y="24" width="11" height="78" fill="var(--iot-accent-dark)" stroke="#141013" stroke-width="2.8"/>' +
        /* 底部白色书页层 */
        '<rect x="38" y="94" width="43" height="6" fill="#f5eef0" stroke="#141013" stroke-width="2.4"/>' +
        /* 封面名牌框 */
        '<rect x="48" y="38" width="22" height="11" rx="1.5" fill="#f5eef0" stroke="#141013" stroke-width="2.4"/>' +
        '<line x1="52" y1="43.5" x2="66" y2="43.5" stroke="#8c7b80" stroke-width="2"/>' +
        /* 右侧金属搭扣锁 */
        '<rect x="68" y="58" width="18" height="14" rx="2" fill="#8d8388" stroke="#141013" stroke-width="2.8"/>' +
        '<circle cx="75" cy="65" r="2.3" fill="#141013"/>' +
        /* 旁边的银色像素钥匙 */
        '<g transform="translate(100,66) rotate(28)">' +
          '<circle cx="0" cy="-12" r="8" fill="#d8d2d6" stroke="#141013" stroke-width="2.8"/>' +
          '<circle cx="0" cy="-12" r="3" fill="#1c1817" stroke="#141013" stroke-width="2"/>' +
          '<rect x="-2.5" y="-4" width="5" height="22" fill="#c2b8bd" stroke="#141013" stroke-width="2.6"/>' +
          '<rect x="2.5" y="7" width="5" height="4" fill="#c2b8bd" stroke="#141013" stroke-width="2.2"/>' +
          '<rect x="2.5" y="13" width="6" height="4" fill="#c2b8bd" stroke="#141013" stroke-width="2.2"/>' +
        '</g>'
      );
    },

    /* 4. 陪聊气泡：双层立体粉色像素气泡 + 清晰大写黑字 LOVE */
    bubble: function () {
      return (
        sparkPlus(106, 26, '#ffffff') +
        sparkFlower(114, 36, 'var(--iot-accent-light)') +
        sparkPlus(38, 96, '#ffffff') +
        sparkFlower(24, 86, 'var(--iot-accent-light)') +
        /* 像素气泡主体与左下尖角 */
        '<path d="M26 38 H102 C106 38 108 40 108 44 V74 C108 78 106 80 102 80 H56 L42 92 V80 H26 C22 80 20 78 20 74 V44 C20 40 22 38 26 38 Z" fill="var(--iot-accent)" stroke="#141013" stroke-width="3.4" stroke-linejoin="round"/>' +
        /* 顶部高光内边与底部暗粉立体边 */
        '<path d="M25 42 H103" stroke="var(--iot-accent-light)" stroke-width="3"/>' +
        '<path d="M24 76 H104" stroke="var(--iot-accent-dark)" stroke-width="3.5"/>' +
        /* 气泡内浅粉底衬 */
        '<rect x="27" y="45" width="74" height="28" rx="2" fill="var(--iot-accent-light)" opacity="0.65"/>' +
        /* 标准清晰大写像素黑字 L O V E */
        '<path d="M35 51 V67 H45 M51 51 H61 V67 H51 Z M67 51 L73 67 L79 51 M95 51 H85 V67 H95 M85 59 H93" stroke="#141013" stroke-width="3.6" stroke-linecap="square" stroke-linejoin="miter" fill="none"/>'
      );
    },

    /* 5. 有趣瞬间：灰色立体图钉 + 微掀折角粉色爱心便签 + 黑字 To you */
    moment: function () {
      return (
        sparkPlus(104, 34, '#ffffff') +
        sparkPlus(26, 92, '#ffffff') +
        sparkFlower(36, 102, 'var(--iot-accent-light)') +
        /* 粉色爱心主体（右下带微掀折角立体阴影） */
        '<path d="M64 102 C64 102 22 78 22 50 C22 36 33 27 46 27 C55 27 61 32 64 38 C67 32 73 27 82 27 C95 27 106 36 106 50 C106 62 98 73 88 82 L75 84 L73 96 Z" fill="var(--iot-accent-light)" stroke="#141013" stroke-width="3.2" stroke-linejoin="round"/>' +
        /* 右下微掀起的便利贴折角页 */
        '<polygon points="88,82 74,83 73,96" fill="var(--iot-accent-dark)" stroke="#141013" stroke-width="2.6" stroke-linejoin="round"/>' +
        /* 清晰手写感黑字 To you */
        '<text x="63" y="66" text-anchor="middle" transform="rotate(-8 63 64)" fill="#141013" font-family="Georgia, serif" font-weight="bold" font-style="italic" font-size="20">To you</text>' +
        /* 顶部斜插灰色金属图钉 */
        '<g transform="translate(65,28) rotate(16)">' +
          '<line x1="0" y1="6" x2="0" y2="14" stroke="#141013" stroke-width="3.2" stroke-linecap="round"/>' +
          '<ellipse cx="0" cy="4" rx="9" ry="4.5" fill="#8f868b" stroke="#141013" stroke-width="2.6"/>' +
          '<rect x="-4" y="-6" width="8" height="9" fill="#afa6ab" stroke="#141013" stroke-width="2.4"/>' +
          '<ellipse cx="0" cy="-7" rx="7" ry="3.5" fill="#d6cfd3" stroke="#141013" stroke-width="2.6"/>' +
        '</g>'
      );
    },

    /* 6. 幸运占卜：粉润水晶球 + 银灰阶梯底座 + 外围环绕星轨与不规则小星星 */
    fortune: function () {
      return (
        /* 外层环绕虚线星轨 */
        '<ellipse cx="64" cy="60" rx="44" ry="40" fill="none" stroke="var(--iot-accent-light)" stroke-width="1.6" stroke-dasharray="3 5" opacity="0.8"/>' +
        pixelStar(20, 62, 'var(--iot-accent-light)') +
        pixelStar(98, 30, 'var(--iot-accent-light)') +
        sparkFlower(36, 24, '#ffffff') +
        sparkFlower(106, 76, '#ffffff') +
        sparkPlus(28, 86, 'var(--iot-accent)') +
        /* 灰色魔法底座 */
        '<path d="M40 90 H88 L94 102 H34 Z" fill="#8d8488" stroke="#141013" stroke-width="3.2" stroke-linejoin="round"/>' +
        '<rect x="44" y="84" width="40" height="7" rx="2" fill="#b5acb0" stroke="#141013" stroke-width="2.8"/>' +
        /* 粉色水晶球本体与柔和高光 */
        '<circle cx="64" cy="58" r="30" fill="var(--iot-accent)" stroke="#141013" stroke-width="3.2"/>' +
        '<path d="M42 74 A27 27 0 0 0 88 68 A28 24 0 0 1 42 74 Z" fill="var(--iot-accent-dark)" opacity="0.55"/>' +
        '<circle cx="53" cy="46" r="9" fill="#ffffff" opacity="0.65"/>' +
        '<circle cx="47" cy="57" r="3.2" fill="#ffffff" opacity="0.8"/>' +
        sparkPlus(76, 70, '#ffffff')
      );
    }
  };

  function renderPixelIcon(name, sizePx) {
    var fn = ICONS[name] || ICONS.fortune;
    var size = sizePx || 72;
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 128 128" style="display:block;overflow:visible;">' +
      fn() + '</svg>';
  }

  window.IOT_PIXEL = {
    render: renderPixelIcon
  };

})();
