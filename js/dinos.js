// 오리지널 아기풍 공룡 SVG 정의.
// 좌표계: 가로 1000 × 세로 750 (VIEW_W × VIEW_H).
// parts 는 "뒤 → 앞" 순서다. 뒤에 오는 부위가 앞의 부위를 가린다.
// (외곽선 그리기, 톡 채우기 판정, 채우기 마스크가 모두 이 순서를 쓴다)
// deco 는 색칠되지 않는 장식(눈, 입 등)으로 외곽선 레이어 맨 위에 그린다.

export const VIEW_W = 1000;
export const VIEW_H = 750;

const r = (n) => Math.round(n * 10) / 10;

// 회전 가능한 타원 경로
export function ellipse(cx, cy, rx, ry, rotDeg = 0) {
  const t = (rotDeg * Math.PI) / 180;
  const c = Math.cos(t), s = Math.sin(t);
  const p = (x, y) => `${r(cx + x * c - y * s)} ${r(cy + x * s + y * c)}`;
  return `M ${p(-rx, 0)} A ${rx} ${ry} ${rotDeg} 1 0 ${p(rx, 0)} A ${rx} ${ry} ${rotDeg} 1 0 ${p(-rx, 0)} Z`;
}

// 모서리가 둥근 사각형
export function roundRect(x, y, w, h, rad) {
  const k = Math.min(rad, w / 2, h / 2);
  return `M ${x + k} ${y} H ${x + w - k} Q ${x + w} ${y} ${x + w} ${y + k} V ${y + h - k} Q ${x + w} ${y + h} ${x + w - k} ${y + h} H ${x + k} Q ${x} ${y + h} ${x} ${y + h - k} V ${y + k} Q ${x} ${y} ${x + k} ${y} Z`;
}

// 끝이 둥근 삼각형(뿔, 등판, 가시)
// (bx1,by1)-(bx2,by2) 가 밑변, (tx,ty) 가 꼭짓점
export function spike(bx1, by1, bx2, by2, tx, ty, bulge = 0.18) {
  const mx = (bx1 + bx2) / 2, my = (by1 + by2) / 2;
  // 옆선이 살짝 볼록하게: 밑변 중점과 꼭짓점 사이에서 바깥으로 민 제어점
  const c1x = bx1 + (tx - bx1) * 0.55 + (bx1 - mx) * bulge;
  const c1y = by1 + (ty - by1) * 0.55 + (by1 - my) * bulge;
  const c2x = bx2 + (tx - bx2) * 0.55 + (bx2 - mx) * bulge;
  const c2y = by2 + (ty - by2) * 0.55 + (by2 - my) * bulge;
  return `M ${r(bx1)} ${r(by1)} Q ${r(c1x)} ${r(c1y)} ${r(tx)} ${r(ty)} Q ${r(c2x)} ${r(c2y)} ${r(bx2)} ${r(by2)} Z`;
}

// 공통 장식: 반짝이는 눈
function eye(cx, cy, rr) {
  return [
    { kind: 'fill', d: ellipse(cx, cy, rr, rr * 1.12), color: '#1d1b2e' },
    { kind: 'fill', d: ellipse(cx + rr * 0.35, cy - rr * 0.4, rr * 0.36, rr * 0.36), color: '#ffffff' },
    { kind: 'fill', d: ellipse(cx - rr * 0.3, cy + rr * 0.42, rr * 0.16, rr * 0.16), color: '#ffffff' },
  ];
}
const blush = (cx, cy, rx = 30, ry = 18) => ({ kind: 'fill', d: ellipse(cx, cy, rx, ry), color: 'rgba(255,120,150,0.45)' });
const line = (d, w = 7) => ({ kind: 'stroke', d, width: w });
const dot = (cx, cy, rr = 6) => ({ kind: 'fill', d: ellipse(cx, cy, rr, rr), color: '#1d1b2e' });

// ───────────────────────────── 1. 아기 티라노 ─────────────────────────────
const trex = {
  id: 'trex',
  name: '티라노사우루스',
  parts: [
    { id: 'tail', d: 'M 300 380 C 220 390 140 440 70 560 C 60 580 80 590 100 580 C 190 540 260 520 320 520 Z' },
    { id: 'legBack', d: ellipse(320, 590, 72, 95) },
    { id: 'spikes', d: `${spike(250, 330, 300, 300, 245, 250)} ${spike(310, 290, 370, 268, 330, 205)} ${spike(385, 262, 450, 255, 420, 185)}` },
    { id: 'body', d: ellipse(430, 440, 205, 180) },
    { id: 'legFront', d: ellipse(520, 600, 80, 92) },
    { id: 'belly', d: ellipse(480, 475, 112, 125) },
    { id: 'arm', d: ellipse(612, 430, 58, 30, -32) },
    { id: 'head', d: 'M 470 250 C 470 140 560 95 660 100 C 770 105 840 160 845 240 C 850 320 790 370 690 375 C 590 380 470 360 470 250 Z' },
  ],
  deco: [
    ...eye(690, 205, 24),
    blush(745, 290),
    line('M 640 320 Q 700 352 790 318'),
    dot(812, 225, 6), dot(826, 248, 5),
    line('M 495 688 L 495 666 M 520 692 L 520 668 M 545 688 L 545 666', 6),
    line('M 300 682 L 300 660 M 330 684 L 330 662', 6),
  ],
};

// ───────────────────────────── 2. 목 긴 공룡 ─────────────────────────────
const longneck = {
  id: 'longneck',
  name: '브라키오사우루스',
  parts: [
    { id: 'tail', d: 'M 270 430 C 190 420 110 380 40 300 C 30 290 15 300 22 315 C 80 440 170 520 290 540 Z' },
    { id: 'legBackFar', d: roundRect(255, 470, 72, 215, 34) },
    { id: 'legFrontFar', d: roundRect(585, 470, 72, 215, 34) },
    { id: 'legBackNear', d: roundRect(320, 500, 84, 198, 38) },
    { id: 'legFrontNear', d: roundRect(625, 500, 84, 198, 38) },
    { id: 'neck', d: 'M 560 420 C 600 330 640 230 690 150 C 710 120 770 125 775 160 C 740 240 705 350 690 470 Z' },
    { id: 'body', d: ellipse(450, 460, 240, 155) },
    { id: 'belly', d: ellipse(455, 530, 165, 52) },
    { id: 'spot1', d: ellipse(360, 405, 42, 30, -10) },
    { id: 'spot2', d: ellipse(465, 365, 34, 25) },
    { id: 'spot3', d: ellipse(555, 420, 30, 22, 15) },
    { id: 'head', d: 'M 650 130 C 650 70 720 45 790 55 C 860 65 895 105 890 150 C 885 195 830 210 770 205 C 700 200 650 185 650 130 Z' },
  ],
  deco: [
    ...eye(790, 115, 17),
    blush(835, 165, 22, 13),
    line('M 790 178 Q 832 196 872 168', 6),
    dot(868, 118, 5),
    line('M 345 698 L 345 678 M 370 700 L 370 680 M 650 698 L 650 678 M 676 700 L 676 680', 6),
  ],
};

// ───────────────────────────── 3. 스테고 ─────────────────────────────
const stego = {
  id: 'stego',
  name: '스테고사우루스',
  parts: [
    { id: 'plate1', d: spike(225, 400, 300, 360, 215, 285, 0.3) },
    { id: 'plate2', d: spike(300, 345, 390, 318, 315, 215, 0.3) },
    { id: 'plate3', d: spike(395, 312, 490, 312, 440, 185, 0.3) },
    { id: 'plate4', d: spike(495, 318, 580, 345, 565, 215, 0.3) },
    { id: 'plate5', d: spike(585, 355, 650, 395, 668, 290, 0.3) },
    { id: 'tailSpikes', d: `${spike(70, 490, 125, 492, 45, 400, 0.25)} ${spike(70, 515, 125, 515, 30, 600, 0.25)}` },
    { id: 'tail', d: 'M 260 440 C 200 440 130 455 70 495 C 55 505 60 520 80 518 C 150 512 220 520 280 540 Z' },
    { id: 'legBackFar', d: roundRect(255, 520, 70, 150, 32) },
    { id: 'legFrontFar', d: roundRect(560, 520, 70, 150, 32) },
    { id: 'legBackNear', d: roundRect(315, 545, 82, 145, 36) },
    { id: 'legFrontNear', d: roundRect(610, 545, 82, 145, 36) },
    { id: 'body', d: ellipse(440, 470, 235, 150) },
    { id: 'belly', d: ellipse(445, 535, 160, 48) },
    { id: 'head', d: 'M 640 470 C 640 410 700 385 760 390 C 830 395 870 430 868 475 C 866 520 820 540 760 540 C 690 540 640 525 640 470 Z' },
  ],
  deco: [
    ...eye(775, 448, 17),
    blush(820, 500, 22, 13),
    line('M 772 512 Q 815 528 855 500', 6),
    line('M 340 690 L 340 670 M 365 690 L 365 670 M 635 690 L 635 670 M 662 690 L 662 670', 6),
  ],
};

// ───────────────────────────── 4. 트리케라 ─────────────────────────────
const trike = {
  id: 'trike',
  name: '트리케라톱스',
  parts: [
    { id: 'tail', d: 'M 220 440 C 160 440 100 470 55 520 C 45 535 58 545 75 538 C 130 520 190 515 240 525 Z' },
    { id: 'legBackFar', d: roundRect(225, 520, 70, 150, 32) },
    { id: 'legFrontFar', d: roundRect(500, 520, 70, 150, 32) },
    { id: 'legBackNear', d: roundRect(285, 545, 82, 145, 36) },
    { id: 'legFrontNear', d: roundRect(555, 545, 82, 145, 36) },
    { id: 'body', d: ellipse(390, 465, 215, 145) },
    { id: 'belly', d: ellipse(395, 530, 150, 48) },
    { id: 'frill', d: ellipse(640, 335, 140, 160, -18) },
    { id: 'head', d: 'M 600 430 C 590 360 640 320 710 320 C 790 320 860 360 880 420 C 895 470 860 515 790 520 C 700 525 610 500 600 430 Z' },
    { id: 'hornBrow1', d: spike(705, 335, 745, 330, 770, 215, 0.15) },
    { id: 'hornBrow2', d: spike(765, 340, 805, 352, 865, 245, 0.15) },
    { id: 'hornNose', d: spike(845, 392, 875, 418, 915, 340, 0.15) },
  ],
  deco: [
    ...eye(765, 400, 18),
    blush(815, 465, 24, 14),
    line('M 790 488 Q 835 500 872 470', 6),
    dot(880, 432, 5),
    line('M 310 690 L 310 670 M 335 690 L 335 670 M 580 690 L 580 670 M 607 690 L 607 670', 6),
    // 프릴 무늬
    line('M 560 260 Q 578 248 594 262 M 600 205 Q 620 195 636 210 M 660 185 Q 680 178 694 194', 5),
  ],
};

// ───────────────────────────── 5. 안킬로사우루스 ─────────────────────────────
const ankylo = {
  id: 'ankylo',
  name: '안킬로사우루스',
  parts: [
    { id: 'tail', d: 'M 262 440 C 200 448 150 455 112 458 L 114 514 C 150 517 200 527 264 537 Z' },
    { id: 'club', d: ellipse(88, 486, 50, 38) },
    { id: 'legBackFar', d: roundRect(258, 510, 70, 140, 32) },
    { id: 'legFrontFar', d: roundRect(560, 510, 70, 140, 32) },
    { id: 'legBackNear', d: roundRect(318, 535, 84, 145, 38) },
    { id: 'legFrontNear', d: roundRect(618, 535, 84, 145, 38) },
    { id: 'spikes', d: `${spike(258, 410, 312, 368, 236, 338)} ${spike(338, 352, 402, 330, 340, 272)} ${spike(424, 326, 490, 326, 457, 258)} ${spike(512, 330, 576, 352, 572, 272)} ${spike(598, 368, 652, 410, 678, 338)}` },
    { id: 'body', d: 'M 210 530 C 200 400 320 320 455 320 C 600 320 712 400 702 530 C 600 565 310 565 210 530 Z' },
    { id: 'bump1', d: ellipse(330, 420, 42, 30, -20) },
    { id: 'bump2', d: ellipse(455, 380, 46, 32) },
    { id: 'bump3', d: ellipse(580, 420, 42, 30, 20) },
    { id: 'bump4', d: ellipse(395, 485, 38, 27) },
    { id: 'bump5', d: ellipse(520, 485, 38, 27) },
    { id: 'head', d: 'M 660 455 C 660 405 712 382 772 386 C 842 390 885 428 882 474 C 879 518 832 534 772 534 C 702 534 660 508 660 455 Z' },
  ],
  deco: [
    ...eye(785, 445, 17),
    blush(830, 497, 22, 13),
    line('M 780 512 Q 822 526 862 500', 6),
    dot(868, 450, 5),
    line('M 345 680 L 345 660 M 372 680 L 372 660 M 645 680 L 645 660 M 672 680 L 672 660', 6),
  ],
};

// ───────────────────────────── 6. 스피노사우루스 ─────────────────────────────
const spino = {
  id: 'spino',
  name: '스피노사우루스',
  parts: [
    { id: 'sail', d: 'M 255 420 C 245 260 320 150 420 140 C 520 132 590 230 610 350 Z' },
    { id: 'tail', d: 'M 270 420 C 190 430 120 480 60 580 C 52 595 70 602 88 592 C 170 545 240 532 300 532 Z' },
    { id: 'legBack', d: ellipse(320, 600, 68, 88) },
    { id: 'body', d: ellipse(430, 460, 190, 150) },
    { id: 'legFront', d: ellipse(510, 608, 74, 84) },
    { id: 'belly', d: ellipse(468, 495, 100, 100) },
    { id: 'arm', d: ellipse(592, 470, 52, 26, -30) },
    { id: 'head', d: 'M 518 335 C 535 262 610 240 682 250 C 762 262 880 290 905 322 C 920 346 892 366 852 366 C 762 369 662 382 602 396 C 552 407 503 385 518 335 Z' },
  ],
  deco: [
    ...eye(640, 296, 18),
    blush(690, 340, 22, 12),
    line('M 700 348 Q 790 354 878 342', 6),
    dot(882, 318, 5),
    // 돛 무늬
    line('M 330 260 L 330 330 M 400 175 L 400 300 M 470 170 L 470 300 M 540 220 L 540 315', 5),
    line('M 300 680 L 300 660 M 330 684 L 330 662 M 490 684 L 490 662 M 520 688 L 520 666', 6),
  ],
};

// ───────────────────────────── 7. 파라사우롤로푸스 ─────────────────────────────
const para = {
  id: 'para',
  name: '파라사우롤로푸스',
  parts: [
    { id: 'tail', d: 'M 260 430 C 190 425 120 440 60 470 C 45 480 52 496 70 492 C 140 488 210 505 270 530 Z' },
    { id: 'legBackFar', d: roundRect(262, 515, 68, 150, 32) },
    { id: 'legFrontFar', d: roundRect(540, 520, 60, 135, 28) },
    { id: 'legBackNear', d: roundRect(315, 535, 86, 155, 40) },
    { id: 'legFrontNear', d: roundRect(585, 540, 68, 145, 32) },
    { id: 'body', d: ellipse(430, 460, 220, 140) },
    { id: 'belly', d: ellipse(440, 525, 150, 46) },
    { id: 'neck', d: ellipse(632, 415, 50, 100, 38) },
    { id: 'crest', d: 'M 692 330 C 640 290 580 250 520 222 C 494 212 478 240 500 256 C 560 288 620 332 662 372 Z' },
    { id: 'head', d: 'M 630 362 C 630 312 682 292 742 302 C 802 312 870 342 885 377 C 895 407 860 422 820 420 C 760 420 690 432 660 417 C 640 404 630 387 630 362 Z' },
  ],
  deco: [
    ...eye(722, 350, 16),
    blush(765, 392, 20, 12),
    line('M 792 402 Q 840 410 878 394', 6),
    dot(872, 362, 5),
    line('M 340 690 L 340 670 M 368 690 L 368 670 M 607 685 L 607 665 M 632 685 L 632 665', 6),
  ],
};

// ───────────────────────────── 8. 프테라노돈 ─────────────────────────────
const ptera = {
  id: 'ptera',
  name: '프테라노돈',
  parts: [
    { id: 'wingLeft', d: 'M 480 380 C 390 300 250 255 70 265 C 140 335 225 410 300 430 C 365 446 425 440 480 430 Z' },
    { id: 'wingRight', d: 'M 580 380 C 670 300 810 255 990 265 C 920 335 835 410 760 430 C 695 446 635 440 580 430 Z' },
    { id: 'legLeft', d: ellipse(500, 560, 24, 44, 10) },
    { id: 'legRight', d: ellipse(560, 560, 24, 44, -10) },
    { id: 'body', d: ellipse(530, 430, 82, 122) },
    { id: 'belly', d: ellipse(530, 462, 46, 76) },
    { id: 'crest', d: spike(518, 272, 578, 232, 395, 168, 0.2) },
    { id: 'beak', d: spike(600, 252, 600, 318, 792, 302, 0.15) },
    { id: 'head', d: ellipse(565, 282, 62, 52) },
  ],
  deco: [
    ...eye(575, 268, 15),
    blush(560, 308, 18, 11),
    line('M 492 600 L 482 615 M 502 604 L 500 620 M 558 604 L 560 620 M 568 600 L 578 615', 5),
  ],
};

// ───────────────────────────── 9. 파키케팔로사우루스 ─────────────────────────────
const pachy = {
  id: 'pachy',
  name: '파키케팔로사우루스',
  parts: [
    { id: 'tail', d: 'M 300 390 C 220 400 140 450 70 565 C 60 585 80 594 100 584 C 190 545 260 525 320 525 Z' },
    { id: 'legBack', d: ellipse(330, 595, 70, 92) },
    { id: 'body', d: ellipse(440, 455, 190, 165) },
    { id: 'legFront', d: ellipse(522, 605, 78, 88) },
    { id: 'belly', d: ellipse(485, 485, 108, 118) },
    { id: 'arm', d: ellipse(612, 455, 54, 27, -32) },
    { id: 'knobs', d: `${spike(588, 215, 606, 185, 540, 175, 0.2)} ${spike(600, 165, 628, 140, 572, 108, 0.2)} ${spike(836, 292, 848, 318, 888, 290, 0.2)}` },
    { id: 'head', d: 'M 565 272 C 560 212 620 190 700 192 C 790 195 845 240 848 300 C 850 355 790 387 700 387 C 610 387 568 337 565 272 Z' },
    { id: 'dome', d: 'M 578 250 C 568 145 638 96 706 98 C 782 100 834 160 824 244 C 762 222 642 224 578 250 Z' },
  ],
  deco: [
    ...eye(728, 290, 20),
    blush(790, 338),
    line('M 690 352 Q 752 374 822 342'),
    dot(838, 268, 5),
    // 머리 돌기 무늬
    dot(640, 165, 7), dot(700, 140, 8), dot(765, 160, 7),
    line('M 505 688 L 505 666 M 530 692 L 530 668 M 555 688 L 555 666', 6),
    line('M 310 682 L 310 660 M 340 684 L 340 662', 6),
  ],
};

export const DINOS = [trex, longneck, stego, trike, ankylo, spino, para, ptera, pachy];

// Path2D 를 미리 만들어 둔다.
export function compileDino(def) {
  const parts = def.parts.map((p) => ({ ...p, path: new Path2D(p.d) }));
  const deco = def.deco.map((d) => ({ ...d, path: new Path2D(d.d) }));
  return { ...def, parts, deco };
}
