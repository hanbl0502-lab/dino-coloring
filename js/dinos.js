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

// 둥글게 울퉁불퉁한 원(사자 갈기 등): 원 둘레에 혹 n개
export function bumpy(cx, cy, rad, n, amp, rotDeg = 0) {
  const t0 = (rotDeg * Math.PI) / 180;
  const P = (a, rr) => `${r(cx + Math.cos(a) * rr)} ${r(cy + Math.sin(a) * rr)}`;
  let d = `M ${P(t0, rad)}`;
  for (let i = 0; i < n; i++) {
    const a0 = t0 + (i * 2 * Math.PI) / n, a1 = a0 + (2 * Math.PI) / n;
    d += ` Q ${P((a0 + a1) / 2, rad + amp * 2)} ${P(a1, rad)}`;
  }
  return `${d} Z`;
}

// 굵기가 변하는 굽은 관(코끼리 코, 엄니): 3차 베지어 중심선을 따라 w0 → w1 굵기, 끝은 둥글게
export function tube(p0, p1, p2, p3, w0, w1, steps = 28) {
  const B = (t, k) => (1 - t) ** 3 * p0[k] + 3 * (1 - t) ** 2 * t * p1[k] + 3 * (1 - t) * t * t * p2[k] + t ** 3 * p3[k];
  const left = [], right = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, e = 1e-3;
    const x = B(t, 0), y = B(t, 1);
    const dx = B(Math.min(1, t + e), 0) - B(Math.max(0, t - e), 0);
    const dy = B(Math.min(1, t + e), 1) - B(Math.max(0, t - e), 1);
    const L = Math.hypot(dx, dy) || 1, w = (w0 + (w1 - w0) * t) / 2;
    left.push([x - (dy / L) * w, y + (dx / L) * w]);
    right.push([x + (dy / L) * w, y - (dx / L) * w]);
  }
  const pt = (q) => `${r(q[0])} ${r(q[1])}`;
  const endR = w1 / 2;
  let d = `M ${pt(left[0])}`;
  for (const q of left.slice(1)) d += ` L ${pt(q)}`;
  d += ` A ${r(endR)} ${r(endR)} 0 0 0 ${pt(right[right.length - 1])}`;
  for (const q of right.slice(0, -1).reverse()) d += ` L ${pt(q)}`;
  return `${d} Z`;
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

// ───────────────────────────── 10. 모사사우루스 (바다 파충류) ─────────────────────────────
const mosa = {
  id: 'mosa',
  name: '모사사우루스',
  parts: [
    { id: 'tailFin', d: 'M 235 395 C 185 370 140 320 105 262 C 160 280 210 315 250 352 Z M 235 412 C 185 438 145 478 118 535 C 170 512 215 478 252 448 Z' },
    { id: 'flipperFar', d: ellipse(610, 335, 58, 22, -35) },
    { id: 'backFin', d: spike(430, 322, 510, 312, 455, 240, 0.25) },
    { id: 'body', d: 'M 215 405 C 300 335 450 302 600 310 C 700 316 765 338 790 372 C 808 400 802 438 780 456 C 735 486 652 504 560 504 C 420 504 298 464 215 415 Z' },
    { id: 'belly', d: ellipse(530, 462, 175, 36) },
    { id: 'flipperBack', d: ellipse(375, 486, 62, 24, 30) },
    { id: 'flipperFront', d: ellipse(610, 506, 78, 28, 35) },
    { id: 'head', d: 'M 700 336 C 768 306 872 316 932 362 C 952 380 942 412 912 420 C 842 440 752 446 700 432 C 662 420 658 352 700 336 Z' },
  ],
  deco: [
    ...eye(782, 360, 17),
    blush(830, 392, 22, 12),
    line('M 790 405 Q 860 414 918 398', 6),
    line('M 820 409 L 830 425 L 842 410 L 854 425 L 866 407', 5),
    dot(912, 372, 5),
    { kind: 'stroke', d: ellipse(960, 300, 11, 11), width: 4 },
    { kind: 'stroke', d: ellipse(975, 255, 15, 15), width: 4 },
    { kind: 'stroke', d: ellipse(948, 212, 9, 9), width: 4 },
  ],
};

// ═════════════════════════════ 동물 친구들 ═════════════════════════════

// ───────────────────────────── 사자 ─────────────────────────────
const lion = {
  id: 'lion',
  name: '사자',
  parts: [
    { id: 'tail', d: 'M 240 440 C 180 430 140 380 122 322 C 117 306 134 300 139 315 C 158 368 196 402 250 412 Z' },
    { id: 'tailTuft', d: ellipse(122, 300, 26, 36, 20) },
    { id: 'legBackFar', d: roundRect(262, 500, 64, 180, 30) },
    { id: 'legFrontFar', d: roundRect(540, 500, 64, 180, 30) },
    { id: 'body', d: ellipse(420, 460, 200, 118) },
    { id: 'legBackNear', d: roundRect(310, 520, 78, 170, 36) },
    { id: 'legFrontNear', d: roundRect(585, 520, 78, 170, 36) },
    { id: 'belly', d: ellipse(430, 526, 130, 36) },
    { id: 'mane', d: bumpy(690, 330, 148, 12, 20) },
    { id: 'earLeft', d: ellipse(622, 238, 30, 30) },
    { id: 'earRight', d: ellipse(758, 238, 30, 30) },
    { id: 'head', d: ellipse(690, 335, 108, 100) },
    { id: 'muzzle', d: ellipse(690, 385, 62, 44) },
  ],
  deco: [
    ...eye(650, 315, 15), ...eye(730, 315, 15),
    { kind: 'fill', d: 'M 672 360 Q 690 352 708 360 Q 700 378 690 380 Q 680 378 672 360 Z', color: '#1d1b2e' },
    line('M 690 380 L 690 395 M 690 395 Q 676 410 662 400 M 690 395 Q 704 410 718 400', 6),
    blush(625, 365, 20, 12), blush(755, 365, 20, 12),
    line('M 335 690 L 335 670 M 362 690 L 362 670 M 610 690 L 610 670 M 637 690 L 637 670', 6),
  ],
};

// ───────────────────────────── 코끼리 ─────────────────────────────
const elephant = {
  id: 'elephant',
  name: '코끼리',
  parts: [
    { id: 'tail', d: 'M 190 420 C 150 440 135 480 130 520 C 128 532 142 534 146 522 C 152 490 168 455 200 440 Z' },
    { id: 'legBackFar', d: roundRect(240, 500, 80, 180, 34) },
    { id: 'legFrontFar', d: roundRect(510, 500, 80, 180, 34) },
    { id: 'body', d: ellipse(410, 430, 230, 165) },
    { id: 'legBackNear', d: roundRect(300, 520, 92, 175, 40) },
    { id: 'legFrontNear', d: roundRect(565, 520, 92, 175, 40) },
    { id: 'trunk', d: tube([760, 360], [845, 420], [835, 560], [905, 590], 64, 30) },
    { id: 'tusk', d: tube([760, 420], [790, 455], [815, 470], [840, 462], 24, 8) },
    { id: 'head', d: ellipse(690, 330, 125, 120) },
    { id: 'ear', d: ellipse(612, 345, 74, 104, -8) },
  ],
  deco: [
    ...eye(728, 300, 16),
    blush(760, 360, 22, 13),
    line('M 700 400 Q 720 412 742 402', 6),
    line('M 330 695 L 330 675 M 360 695 L 360 675 M 595 695 L 595 675 M 625 695 L 625 675', 6),
  ],
};

// ───────────────────────────── 하마 ─────────────────────────────
const hippo = {
  id: 'hippo',
  name: '하마',
  parts: [
    { id: 'tail', d: 'M 195 425 L 150 450 C 145 455 150 466 158 463 L 200 445 Z' },
    { id: 'legBackFar', d: roundRect(250, 540, 80, 130, 36) },
    { id: 'legFrontFar', d: roundRect(540, 540, 80, 130, 36) },
    { id: 'body', d: ellipse(420, 460, 240, 155) },
    { id: 'legBackNear', d: roundRect(305, 555, 90, 130, 40) },
    { id: 'legFrontNear', d: roundRect(595, 555, 90, 130, 40) },
    { id: 'belly', d: ellipse(420, 548, 165, 42) },
    { id: 'earLeft', d: ellipse(650, 250, 22, 30, -20) },
    { id: 'earRight', d: ellipse(738, 246, 22, 30, 15) },
    { id: 'head', d: ellipse(700, 350, 118, 96) },
    { id: 'eyeBumpLeft', d: ellipse(665, 290, 32, 28) },
    { id: 'eyeBumpRight', d: ellipse(735, 288, 32, 28) },
    { id: 'muzzle', d: ellipse(760, 425, 120, 82) },
  ],
  deco: [
    ...eye(665, 292, 12), ...eye(735, 290, 12),
    { kind: 'fill', d: ellipse(735, 392, 11, 15, -15), color: '#1d1b2e' },
    { kind: 'fill', d: ellipse(800, 392, 11, 15, 15), color: '#1d1b2e' },
    line('M 690 450 Q 770 490 860 448', 6),
    blush(670, 430, 22, 13), blush(860, 410, 20, 12),
    line('M 335 685 L 335 665 M 365 685 L 365 665 M 625 685 L 625 665 M 655 685 L 655 665', 6),
  ],
};

// ───────────────────────────── 매머드 ─────────────────────────────
const mammoth = {
  id: 'mammoth',
  name: '매머드',
  parts: [
    { id: 'tail', d: 'M 190 420 C 150 440 135 480 130 520 C 128 532 142 534 146 522 C 152 490 168 455 200 440 Z' },
    { id: 'legBackFar', d: roundRect(245, 500, 80, 180, 34) },
    { id: 'legFrontFar', d: roundRect(505, 500, 80, 180, 34) },
    { id: 'body', d: 'M 185 470 C 175 330 300 250 440 250 C 560 250 650 300 670 380 L 662 555 L 632 590 L 602 555 L 572 592 L 542 555 L 512 592 L 482 555 L 452 592 L 422 555 L 392 592 L 362 555 L 332 592 L 302 555 L 272 590 L 242 555 L 205 575 Z' },
    { id: 'legBackNear', d: roundRect(305, 560, 92, 135, 40) },
    { id: 'legFrontNear', d: roundRect(560, 560, 92, 135, 40) },
    { id: 'trunk', d: tube([760, 400], [830, 450], [815, 570], [880, 600], 56, 28) },
    { id: 'tusk', d: tube([720, 440], [790, 530], [890, 520], [920, 420], 30, 10) },
    { id: 'head', d: 'M 598 410 C 588 290 640 222 710 226 C 790 230 830 300 822 380 C 814 440 768 472 706 472 C 646 472 603 452 598 410 Z' },
    { id: 'ear', d: ellipse(650, 380, 40, 56, -10) },
  ],
  deco: [
    ...eye(735, 340, 15),
    blush(770, 395, 20, 12),
    line('M 660 260 Q 670 240 690 238 M 700 232 Q 712 214 730 216', 6),
    line('M 300 330 Q 310 360 300 390 M 380 290 Q 392 325 380 360 M 460 280 Q 472 315 460 350 M 540 300 Q 552 335 540 370', 5),
    line('M 335 695 L 335 675 M 365 695 L 365 675 M 590 695 L 590 675 M 620 695 L 620 675', 6),
  ],
};

// ───────────────────────────── 물개 ─────────────────────────────
const seal = {
  id: 'seal',
  name: '물개',
  parts: [
    { id: 'tailFlipper', d: 'M 250 620 C 190 600 120 610 85 645 C 120 662 180 655 215 645 C 175 670 160 700 168 712 C 210 698 250 668 272 640 Z' },
    { id: 'body', d: 'M 235 635 C 250 545 400 485 560 472 C 630 466 668 425 690 360 L 800 360 C 792 470 742 580 682 642 C 602 705 302 712 235 635 Z' },
    { id: 'belly', d: ellipse(650, 540, 70, 95, 35) },
    { id: 'flipperFront', d: ellipse(560, 650, 80, 32, 15) },
    { id: 'head', d: ellipse(750, 310, 88, 78) },
    { id: 'snout', d: ellipse(825, 335, 48, 34) },
    { id: 'ball', d: ellipse(858, 222, 66, 66) },
  ],
  deco: [
    ...eye(752, 290, 15),
    { kind: 'fill', d: ellipse(866, 324, 12, 9), color: '#1d1b2e' },
    line('M 820 352 Q 836 362 852 352', 5),
    line('M 800 335 L 765 325 M 800 345 L 765 352 M 850 345 L 885 352', 4),
    blush(785, 340, 18, 11),
    line('M 796 200 Q 858 180 920 205 M 798 248 Q 858 270 918 244', 5),
  ],
};

// ───────────────────────────── 강아지 ─────────────────────────────
const dog = {
  id: 'dog',
  name: '강아지',
  parts: [
    { id: 'tail', d: 'M 232 420 C 190 400 170 350 180 300 C 183 286 199 288 198 302 C 195 345 215 380 252 394 Z' },
    { id: 'legBackFar', d: roundRect(258, 490, 60, 190, 28) },
    { id: 'legFrontFar', d: roundRect(540, 490, 60, 190, 28) },
    { id: 'body', d: ellipse(420, 450, 195, 105) },
    { id: 'legBackNear', d: roundRect(302, 500, 72, 185, 34) },
    { id: 'legFrontNear', d: roundRect(585, 500, 72, 185, 34) },
    { id: 'belly', d: ellipse(430, 508, 120, 32) },
    { id: 'spot', d: ellipse(355, 418, 58, 40, -10) },
    { id: 'collar', d: ellipse(605, 395, 26, 62, 22) },
    { id: 'head', d: ellipse(690, 330, 100, 90) },
    { id: 'snout', d: ellipse(768, 372, 64, 44) },
    { id: 'ear', d: ellipse(638, 335, 38, 76, 15) },
  ],
  deco: [
    ...eye(705, 302, 16),
    { kind: 'fill', d: ellipse(826, 352, 17, 13), color: '#1d1b2e' },
    line('M 760 392 Q 790 408 820 390', 6),
    { kind: 'fill', d: 'M 782 400 Q 790 432 806 402 Z', color: '#ff7a9a' },
    blush(745, 345, 18, 11),
    line('M 325 685 L 325 665 M 350 685 L 350 665 M 608 685 L 608 665 M 633 685 L 633 665', 6),
  ],
};

// ───────────────────────────── 고양이 ─────────────────────────────
const cat = {
  id: 'cat',
  name: '고양이',
  parts: [
    { id: 'tail', d: 'M 590 640 C 700 655 765 600 765 530 C 765 498 796 498 797 530 C 800 622 722 695 606 684 Z' },
    { id: 'body', d: 'M 395 685 C 355 600 375 470 440 425 L 560 425 C 625 470 645 600 605 685 Z' },
    { id: 'belly', d: ellipse(500, 585, 62, 85) },
    { id: 'pawLeft', d: ellipse(448, 680, 46, 26) },
    { id: 'pawRight', d: ellipse(552, 680, 46, 26) },
    { id: 'earLeft', d: spike(372, 248, 452, 200, 368, 110, 0.1) },
    { id: 'earRight', d: spike(548, 200, 628, 248, 632, 110, 0.1) },
    { id: 'head', d: ellipse(500, 305, 150, 125) },
    { id: 'innerEarLeft', d: spike(395, 214, 432, 196, 385, 145, 0.08) },
    { id: 'innerEarRight', d: spike(568, 196, 605, 214, 615, 145, 0.08) },
  ],
  deco: [
    ...eye(448, 295, 19), ...eye(552, 295, 19),
    { kind: 'fill', d: 'M 486 335 L 514 335 L 500 350 Z', color: '#ff7a9a' },
    line('M 500 350 Q 488 368 472 360 M 500 350 Q 512 368 528 360', 5),
    line('M 440 345 L 380 335 M 440 358 L 382 365 M 560 345 L 620 335 M 560 358 L 618 365', 4),
    line('M 480 200 L 485 225 M 500 195 L 500 222 M 520 200 L 515 225', 6),
    blush(420, 345, 22, 13), blush(580, 345, 22, 13),
    line('M 435 690 L 435 672 M 460 690 L 460 672 M 540 690 L 540 672 M 565 690 L 565 672', 5),
  ],
};

export const DINOS = [trex, longneck, stego, trike, ankylo, spino, para, ptera, pachy, mosa, lion, elephant, hippo, mammoth, seal, dog, cat];

// Path2D 를 미리 만들어 둔다.
export function compileDino(def) {
  const parts = def.parts.map((p) => ({ ...p, path: new Path2D(p.d) }));
  const deco = def.deco.map((d) => ({ ...d, path: new Path2D(d.d) }));
  return { ...def, parts, deco };
}
