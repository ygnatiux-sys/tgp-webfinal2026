/**
 * src/data/digitables/faunaPlayroomExtras.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * SVGs de Láminas 01 (Carpincho) y 02 (Aguará Guazú) para el Playroom 100dvh
 * independiente, preservando intactos CarpinchoBookLab.astro y AguaraBookLab.astro.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export const CARPINCHO_AGUARA_SVG: Record<string, string> = {
  carpincho: `<g id="escena-completa" style="transform-origin: 400px 400px;">
      <g id="entorno">
        <rect x="-30" y="-30" width="860" height="530" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" class="zona-pintable cursor-pointer" data-zona="Cielo" data-zona-id="cielo" />
        <g pointer-events="none" opacity="0.9">
          <circle cx="135" cy="128" r="46" fill="#FDE68A" stroke="#2D241E" stroke-width="6" />
          <path d="M135 58 V42 M135 214 V198 M65 128 H49 M221 128 H205 M86 79 L74 67 M196 189 L184 177 M184 79 L196 67 M74 189 L86 177" stroke="#2D241E" stroke-width="6" stroke-linecap="round" />
          <path d="M545 148 C525 148 512 133 515 115 C518 96 536 86 553 92 C565 70 598 67 615 86 C633 82 652 95 654 114 C670 118 675 148 650 148 Z" fill="#FFFDF8" stroke="#2D241E" stroke-width="6" stroke-linejoin="round" />
        </g>
        <path d="M -30 465 Q 190 438 400 465 T 830 465 L 830 830 L -30 830 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Laguna" data-zona-id="laguna" />
        <g pointer-events="none">
          <path d="M 520 535 Q 565 526 610 535 M 575 568 Q 625 559 675 568 M 70 520 Q 115 512 160 520" fill="none" stroke="#2D241E" stroke-width="5" stroke-linecap="round" opacity="0.35" />
          <ellipse cx="645" cy="512" rx="44" ry="15" fill="#A7C957" stroke="#2D241E" stroke-width="6" />
          <path d="M 632 504 C 626 484 640 476 645 492 C 650 476 664 484 658 504 Z" fill="#F9A8D4" stroke="#2D241E" stroke-width="5" stroke-linejoin="round" />
        </g>
        <path d="M 92 605 C 58 495 45 385 68 310 C 98 375 112 480 122 598 C 122 475 126 355 152 278 C 176 355 170 480 156 598 C 175 495 202 410 232 350 C 234 435 205 520 182 608 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Juncos" data-zona-id="juncos" />
        <g pointer-events="none">
          <line x1="114" y1="560" x2="108" y2="262" stroke="#2D241E" stroke-width="6" stroke-linecap="round" />
          <rect x="97" y="254" width="22" height="58" rx="11" fill="#7F5539" stroke="#2D241E" stroke-width="6" />
        </g>
        <path d="M -20 825 C 15 635 165 555 415 562 C 645 568 770 640 820 825 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Orilla y Pasto" data-zona-id="pasto" />
        <g pointer-events="none" stroke="#2D241E" stroke-width="6" stroke-linecap="round" fill="none">
          <path d="M 155 685 Q 148 662 135 654 M 164 685 Q 168 658 178 650" />
          <path d="M 650 702 Q 644 680 632 672 M 660 702 Q 664 676 676 668" />
        </g>
      </g>
      <g id="cuerpo-carpincho" style="transform-origin: 425px 635px;">
        <ellipse cx="435" cy="642" rx="185" ry="24" fill="#2D241E" opacity="0.15" pointer-events="none" />
        <path d="M 294 362 C 354 316 488 318 566 376 C 626 422 634 524 598 594 C 584 622 558 638 524 638 L 486 638 C 472 638 464 626 464 608 L 462 590 C 424 602 378 604 342 598 L 336 626 C 334 638 318 644 300 644 L 274 644 C 258 644 252 630 256 610 C 266 566 270 422 294 362 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Lomo" data-zona-id="lomo" />
        <path d="M 284 402 C 330 398 394 422 422 478 C 440 514 432 574 394 598 C 354 618 298 612 276 570 C 258 532 260 442 284 402 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Panza" data-zona-id="panza" />
        <g pointer-events="none" stroke="#2D241E" stroke-width="5.5" stroke-linecap="round" fill="none">
          <path d="M 278 640 V 624 M 298 640 V 624 M 498 634 V 618 M 520 634 V 618" />
          <path d="M 465 392 Q 492 396 516 408 M 488 432 Q 520 438 544 452" opacity="0.28" />
        </g>
        <g id="orejas" style="transform-origin: 392px 245px;">
          <path d="M 342 232 C 338 196 374 190 384 224 Z M 388 244 C 406 208 440 226 420 260 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Orejas" data-zona-id="orejas" />
        </g>
        <path d="M 192 288 C 194 252 240 226 306 220 C 374 214 422 254 422 308 C 422 362 384 404 324 406 C 276 408 214 390 198 354 C 190 334 190 310 192 288 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cabeza" data-zona-id="cabeza" />
        <g pointer-events="none">
          <g id="ojos" style="transform-origin: 312px 268px;">
            <ellipse cx="308" cy="268" rx="13" ry="8" fill="#2D241E" />
            <circle cx="304" cy="266" r="2.6" fill="#FFFDF8" />
            <path d="M 290 256 Q 308 250 326 258" fill="none" stroke="#2D241E" stroke-width="4.5" stroke-linecap="round" opacity="0.55" />
          </g>
          <path d="M 206 286 C 216 282 226 290 220 300 C 212 304 202 296 206 286 Z" fill="#2D241E" />
          <path d="M 196 346 Q 230 356 266 348" fill="none" stroke="#2D241E" stroke-width="6" stroke-linecap="round" />
          <path d="M 222 349 L 222 362" fill="none" stroke="#2D241E" stroke-width="5" stroke-linecap="round" />
        </g>
      </g>
    </g>`,
  aguara: `<g id="aguara-escena-completa" style="transform-origin: 400px 400px;">
      <g id="aguara-entorno">
        <rect x="-30" y="-30" width="860" height="590" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" class="zona-pintable cursor-pointer" data-zona="Cielo Crepuscular" data-zona-id="cielo" />
        <g pointer-events="none" fill="#2D241E" opacity="0.28">
          <circle cx="135" cy="115" r="5" />
          <circle cx="245" cy="88" r="4" />
          <circle cx="480" cy="105" r="5" />
          <circle cx="675" cy="190" r="4" />
        </g>
        <circle cx="625" cy="145" r="66" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" class="zona-pintable cursor-pointer" data-zona="Luna" data-zona-id="luna" />
        <path d="M -30 535 Q 200 495 415 535 T 830 520 L 830 830 L -30 830 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Pastizal" data-zona-id="pastizal" />
        <g pointer-events="none" stroke="#2D241E" stroke-width="6" stroke-linecap="round" fill="none">
          <path d="M 92 665 Q 86 600 66 566 M 112 670 Q 116 595 130 558" />
          <path d="M 678 672 Q 674 612 658 580 M 696 675 Q 704 606 720 572" />
          <path d="M 320 715 Q 315 688 302 676 M 332 715 Q 338 686 350 676" />
        </g>
        <g id="aguara-luciernagas" pointer-events="none" opacity="0">
          <circle class="luciernaga" cx="150" cy="480" r="6" fill="#FDE68A" />
          <circle class="luciernaga" cx="220" cy="410" r="4.5" fill="#FEF08A" />
          <circle class="luciernaga" cx="620" cy="450" r="5.5" fill="#FDE68A" />
          <circle class="luciernaga" cx="700" cy="510" r="4" fill="#FEF08A" />
          <circle class="luciernaga" cx="515" cy="300" r="4.5" fill="#FDE68A" />
        </g>
      </g>
      <g id="aguara-cuerpo" style="transform-origin: 410px 630px;">
        <ellipse cx="425" cy="642" rx="160" ry="22" fill="#2D241E" opacity="0.14" pointer-events="none" />
        <g id="aguara-cola" style="transform-origin: 545px 385px;">
          <path d="M 540 385 C 610 345 680 392 652 460 C 632 508 580 518 545 480 C 525 458 522 405 540 385 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cola Esponjosa" data-zona-id="cola" />
          <path d="M 622 456 Q 638 446 648 456" fill="none" stroke="#2D241E" stroke-width="5" stroke-linecap="round" pointer-events="none" />
        </g>
        <path d="M 320 335 C 378 320 485 332 544 378 C 570 398 576 445 552 474 L 542 624 C 542 638 520 638 518 624 L 512 490 C 460 494 405 492 365 486 L 352 626 C 352 640 328 640 326 626 L 326 480 L 298 626 C 296 640 272 640 272 624 L 290 455 C 282 415 294 345 320 335 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cuerpo y Patas" data-zona-id="cuerpo" />
        <path d="M 326 292 C 370 288 432 308 472 346 C 455 376 402 384 342 364 C 318 355 314 316 326 292 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Crin Oscura" data-zona-id="crin" />
        <g id="aguara-orejas" style="transform-origin: 315px 212px;">
          <path d="M 278 214 C 266 132 306 118 324 196 Z M 332 210 C 356 126 396 144 366 220 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Orejas Grandes" data-zona-id="orejas" />
        </g>
        <path d="M 184 294 C 194 266 232 246 266 218 C 304 190 364 205 378 248 C 390 286 368 332 320 342 C 275 352 210 334 186 312 C 178 305 178 298 184 294 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cabeza y Hocico" data-zona-id="cabeza" />
        <g pointer-events="none">
          <circle cx="188" cy="298" r="10" fill="#2D241E" />
          <path d="M 200 314 Q 218 324 236 314" fill="none" stroke="#2D241E" stroke-width="6" stroke-linecap="round" />
          <ellipse cx="298" cy="296" rx="14" ry="8" fill="#F4A28C" opacity="0.5" />
          <g id="aguara-ojos" style="transform-origin: 284px 258px;">
            <circle cx="264" cy="260" r="7" fill="#2D241E" />
            <circle cx="316" cy="256" r="7" fill="#2D241E" />
            <circle cx="262" cy="257" r="2.2" fill="#FFFDF8" />
            <circle cx="314" cy="253" r="2.2" fill="#FFFDF8" />
          </g>
          <path d="M 276 595 H 302 M 328 595 H 352 M 517 595 H 542" stroke="#2D241E" stroke-width="6" stroke-linecap="round" />
        </g>
      </g>
    </g>`
};
