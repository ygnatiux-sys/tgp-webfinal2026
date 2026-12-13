import type { DigitableAnimalId } from './faunaArgentina';

/**
 * Ilustraciones SVG naturalistas estilizadas (viewBox="0 0 800 800")
 * para los 10 niveles adicionales de Fauna Icónica de Argentina (03..12).
 * Cada lámina define exactamente 8 zonas `.zona-pintable` con relleno inicial #FFFFFF
 * y atributos `data-anim` para animaciones GSAP específicas al completar.
 */
export const FAUNA_SVG_MARKUP: Partial<Record<DigitableAnimalId, string>> = {
  /* ── 03 · LAGARTO OVERO (Salvator merianae) ───────────────────────────────── */
  'lagarto-overo': `
    <g data-anim="escena" style="transform-origin: 400px 400px;">
      <!-- Zona 1: Cielo -->
      <rect x="-30" y="-30" width="860" height="500" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" class="zona-pintable cursor-pointer" data-zona="Cielo" data-zona-id="cielo" />
      <!-- Sol del monte (decorativo) -->
      <g pointer-events="none">
        <circle cx="660" cy="128" r="44" fill="#FDE68A" stroke="#2D241E" stroke-width="6" />
        <path d="M660 66 V50 M660 206 V190 M598 128 H582 M738 128 H722" stroke="#2D241E" stroke-width="5" stroke-linecap="round" />
      </g>

      <!-- Zona 2: Suelo del Monte -->
      <path d="M -30 430 Q 220 405 450 435 T 830 420 L 830 830 L -30 830 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Suelo del Monte" data-zona-id="suelo" />

      <!-- Arbustos secos decorativos -->
      <g pointer-events="none" stroke="#2D241E" stroke-width="6" stroke-linecap="round" fill="none">
        <path d="M 110 475 L 92 420 M 110 475 L 122 415 M 110 475 L 138 442" />
        <path d="M 685 465 L 672 412 M 685 465 L 705 422" />
      </g>

      <!-- Zona 3: Roca Soleada -->
      <path d="M 90 675 C 125 565 250 532 425 538 C 600 544 700 582 728 675 C 740 715 685 745 565 748 L 220 748 C 120 745 78 712 90 675 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Roca Soleada" data-zona-id="roca" />

      <!-- LAGARTO OVERO -->
      <g data-anim="cuerpo" style="transform-origin: 410px 585px;">
        <ellipse cx="415" cy="596" rx="220" ry="22" fill="#2D241E" opacity="0.14" pointer-events="none" />

        <!-- Zona 4: Cola Larga Anillada -->
        <g data-anim="cola" style="transform-origin: 530px 500px;">
          <path d="M 520 462 C 605 465 695 492 742 548 C 756 566 742 595 712 606 C 655 628 575 612 522 546 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cola Anillada" data-zona-id="cola" />
          <!-- Bandas overas de la cola -->
          <g pointer-events="none" stroke="#2D241E" stroke-width="6" stroke-linecap="round" opacity="0.65">
            <path d="M 592 480 L 575 542 M 640 494 L 620 564 M 685 516 L 664 580" />
          </g>
        </g>

        <!-- Zona 5: Patas Musculosas -->
        <path d="M 272 522 L 244 582 L 210 598 C 202 602 206 616 218 614 L 266 604 L 306 544 Z M 462 522 L 486 588 L 456 608 C 448 614 456 626 468 622 L 516 604 L 518 530 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Patas" data-zona-id="patas" />

        <!-- Zona 6: Panza y Garganta -->
        <path d="M 262 478 C 330 498 440 498 518 482 C 512 542 448 566 378 566 C 312 566 266 534 262 478 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Panza y Garganta" data-zona-id="panza" />

        <!-- Zona 7: Lomo Overo -->
        <path d="M 258 430 C 316 378 468 378 538 442 C 556 460 554 496 520 502 C 446 516 322 512 260 486 C 244 476 244 444 258 430 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Lomo Overo" data-zona-id="lomo" />

        <!-- Manchas overas decorativas en el lomo -->
        <g pointer-events="none" fill="#2D241E" opacity="0.28">
          <ellipse cx="328" cy="432" rx="18" ry="11" />
          <ellipse cx="384" cy="422" rx="22" ry="12" />
          <ellipse cx="446" cy="430" rx="20" ry="12" />
          <ellipse cx="496" cy="452" rx="16" ry="10" />
          <circle cx="356" cy="462" r="8" />
          <circle cx="420" cy="464" r="9" />
        </g>

        <!-- Zona 8: Cabeza Reptil -->
        <g data-anim="cabeza" style="transform-origin: 265px 452px;">
          <!-- Lengua bífida animable -->
          <path data-anim="lengua" style="transform-origin: 122px 446px;" d="M 130 446 L 88 450 L 72 438 M 88 450 L 72 462" fill="none" stroke="#D96B3B" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" pointer-events="none" />
          <path d="M 120 434 C 154 402 214 388 268 410 C 288 422 292 464 268 486 C 228 504 166 492 126 462 C 114 452 114 440 120 434 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cabeza" data-zona-id="cabeza" />
          <g pointer-events="none">
            <path d="M 128 454 Q 186 464 242 456" fill="none" stroke="#2D241E" stroke-width="5" stroke-linecap="round" />
            <circle cx="152" cy="434" r="4.5" fill="#2D241E" />
            <g data-anim="ojos" style="transform-origin: 204px 428px;">
              <circle cx="204" cy="428" r="10" fill="#2D241E" />
              <circle cx="201" cy="425" r="3" fill="#FFFDF8" />
            </g>
          </g>
        </g>
      </g>
    </g>
  `,

  /* ── 04 · HORNERO (Furnarius rufus) ───────────────────────────────────────── */
  'hornero': `
    <g data-anim="escena" style="transform-origin: 400px 400px;">
      <!-- Zona 1: Cielo -->
      <rect x="-30" y="-30" width="860" height="860" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" class="zona-pintable cursor-pointer" data-zona="Cielo Pampeano" data-zona-id="cielo" />

      <!-- Zona 2: Nube -->
      <path d="M 110 205 C 86 205 70 186 74 162 C 78 138 102 126 124 134 C 142 104 186 102 208 128 C 232 124 256 142 258 166 C 276 174 274 205 246 205 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Nube" data-zona-id="nube" />

      <!-- Zona 3: Rama de Horqueta -->
      <path d="M -25 568 C 165 548 395 540 830 572 L 830 640 C 410 606 175 612 -25 636 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Rama de Árbol" data-zona-id="rama" />

      <!-- Hojas decorativas -->
      <g pointer-events="none" fill="#68A357" stroke="#2D241E" stroke-width="6">
        <path d="M 702 558 C 722 522 764 522 754 558 C 736 574 714 570 702 558 Z" />
        <path d="M 88 552 C 62 518 28 524 44 556 C 58 570 78 566 88 552 Z" />
      </g>

      <!-- Zona 4: Nido Horno de Barro -->
      <path d="M 412 558 C 402 412 456 302 556 302 C 654 302 706 410 698 562 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Nido de Barro" data-zona-id="nido" />
      <!-- Entrada arqueada oscura del nido + textura de paja (no pintable) -->
      <g pointer-events="none">
        <path d="M 498 558 L 498 468 C 498 418 556 418 556 468 L 556 558 Z" fill="#2D241E" />
        <path d="M 592 375 Q 620 388 644 378 M 586 436 Q 624 448 662 436 M 445 415 Q 465 426 485 414" fill="none" stroke="#2D241E" stroke-width="5" stroke-linecap="round" opacity="0.35" />
      </g>

      <!-- HORNERO POSADO -->
      <g data-anim="cuerpo" style="transform-origin: 265px 555px;">
        <!-- Patitas (no pintables) -->
        <g pointer-events="none" stroke="#2D241E" stroke-width="7" stroke-linecap="round" fill="none">
          <path d="M 248 486 L 244 554 M 224 556 H 264" />
          <path d="M 284 486 L 288 554 M 268 556 H 308" />
        </g>

        <!-- Zona 5: Cola -->
        <g data-anim="cola" style="transform-origin: 185px 440px;">
          <path d="M 190 426 L 96 472 C 88 476 92 496 106 496 L 210 472 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cola" data-zona-id="cola" />
        </g>

        <!-- Zona 6: Pecho -->
        <path d="M 218 390 C 266 376 322 384 338 430 C 348 466 312 504 256 502 C 216 500 194 468 202 426 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Pecho" data-zona-id="pecho" />

        <!-- Zona 7: Dorso y Ala -->
        <path d="M 176 420 C 194 358 258 336 316 364 C 318 408 262 456 184 456 C 170 454 170 434 176 420 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Ala y Dorso" data-zona-id="ala" />
        <path d="M 212 412 Q 252 406 286 386 M 202 432 Q 244 426 278 406" fill="none" stroke="#2D241E" stroke-width="5" stroke-linecap="round" opacity="0.45" pointer-events="none" />

        <!-- Zona 8: Cabeza -->
        <g data-anim="cabeza" style="transform-origin: 300px 362px;">
          <!-- Pico delgado ligeramente curvo (no pintable) -->
          <path d="M 358 320 L 408 328 L 358 340 Z" fill="#5C4B3E" stroke="#2D241E" stroke-width="6" stroke-linejoin="round" pointer-events="none" />
          <path d="M 254 344 C 254 294 294 274 332 286 C 362 296 372 328 358 358 C 344 384 296 392 268 376 C 256 368 254 356 254 344 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cabeza" data-zona-id="cabeza" />
          <g pointer-events="none">
            <path d="M 288 308 Q 316 302 340 310" fill="none" stroke="#2D241E" stroke-width="4" opacity="0.4" stroke-linecap="round" />
            <g data-anim="ojos" style="transform-origin: 326px 322px;">
              <circle cx="326" cy="322" r="8" fill="#2D241E" />
              <circle cx="324" cy="319" r="2.5" fill="#FFFDF8" />
            </g>
          </g>
        </g>
      </g>
    </g>
  `,

  /* ── 05 · TERO (Vanellus chilensis) ───────────────────────────────────────── */
  'tero': `
    <g data-anim="escena" style="transform-origin: 400px 400px;">
      <!-- Zona 1: Cielo -->
      <rect x="-30" y="-30" width="860" height="540" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" class="zona-pintable cursor-pointer" data-zona="Cielo" data-zona-id="cielo" />

      <!-- Zona 2: Campo y Laguna -->
      <path d="M -30 490 Q 220 462 430 492 T 830 482 L 830 830 L -30 830 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Campo" data-zona-id="campo" />
      <g pointer-events="none" stroke="#2D241E" stroke-width="5" stroke-linecap="round" fill="none" opacity="0.45">
        <path d="M 110 640 Q 105 608 92 595 M 120 640 Q 126 604 138 594" />
        <path d="M 650 660 Q 644 624 632 612 M 662 660 Q 668 622 680 612" />
      </g>

      <!-- TERO CENTINELA -->
      <g data-anim="cuerpo" style="transform-origin: 405px 650px;">
        <ellipse cx="408" cy="656" rx="135" ry="18" fill="#2D241E" opacity="0.14" pointer-events="none" />

        <!-- Zona 3: Patas Largas Rosadas -->
        <path d="M 358 470 L 382 470 L 372 642 L 328 652 C 322 654 324 664 334 664 L 388 658 L 392 470 Z M 434 470 L 458 470 L 452 644 L 414 654 C 408 656 410 666 420 666 L 474 658 L 468 470 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Patas Largas" data-zona-id="patas" />

        <!-- Zona 4: Vientre Claro -->
        <path d="M 326 422 C 378 446 472 444 534 416 C 512 472 454 494 388 492 C 344 490 322 462 326 422 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Vientre" data-zona-id="vientre" />

        <!-- Zona 5: Pecho Negro Característico -->
        <path d="M 272 342 C 304 334 348 344 374 382 C 382 418 358 456 322 452 C 282 448 258 402 272 342 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Pecho" data-zona-id="pecho" />

        <!-- Zona 6: Ala y Dorso -->
        <path d="M 342 332 C 424 304 548 334 622 406 C 632 416 626 432 608 432 L 458 434 C 390 434 338 398 342 332 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Ala y Dorso" data-zona-id="ala" />
        <path d="M 404 372 Q 486 382 562 408 M 392 396 Q 466 404 536 420" fill="none" stroke="#2D241E" stroke-width="5" stroke-linecap="round" opacity="0.45" pointer-events="none" />

        <!-- Zona 7: Copete Característico -->
        <g data-anim="orejas" style="transform-origin: 350px 238px;">
          <path d="M 342 232 L 426 196 C 436 192 444 206 432 214 L 352 254 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Copete" data-zona-id="copete" />
        </g>

        <!-- Zona 8: Cabeza -->
        <g data-anim="cabeza" style="transform-origin: 316px 320px;">
          <!-- Pico rosa con punta negra -->
          <path d="M 262 252 L 194 264 L 262 278 Z" fill="#D46A7E" stroke="#2D241E" stroke-width="6" stroke-linejoin="round" pointer-events="none" />
          <path d="M 218 260 L 194 264 L 218 269 Z" fill="#2D241E" pointer-events="none" />
          <path d="M 262 256 C 266 218 308 206 344 224 C 370 238 374 280 356 324 C 344 352 292 360 272 338 C 258 318 258 282 262 256 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cabeza" data-zona-id="cabeza" />
          <g pointer-events="none">
            <g data-anim="ojos" style="transform-origin: 300px 256px;">
              <circle cx="300" cy="256" r="10" fill="#C25342" stroke="#2D241E" stroke-width="4" />
              <circle cx="300" cy="256" r="4" fill="#2D241E" />
            </g>
          </g>
        </g>
      </g>
    </g>
  `,

  /* ── 06 · PERDIZ PAMPEANA (Nothura maculosa) ──────────────────────────────── */
  'perdiz': `
    <g data-anim="escena" style="transform-origin: 400px 400px;">
      <!-- Zona 1: Cielo -->
      <rect x="-30" y="-30" width="860" height="520" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" class="zona-pintable cursor-pointer" data-zona="Cielo" data-zona-id="cielo" />

      <!-- Zona 2: Sol de la Tarde -->
      <circle cx="155" cy="148" r="64" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" class="zona-pintable cursor-pointer" data-zona="Sol de la Tarde" data-zona-id="sol" />

      <!-- Zona 3: Pastizal Pampeano -->
      <path d="M -30 475 Q 200 442 410 478 T 830 465 L 830 625 L -30 625 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Pastizal" data-zona-id="pastizal" />

      <!-- Zona 4: Tierra y Sendero -->
      <path d="M -30 585 Q 240 558 460 585 T 830 578 L 830 830 L -30 830 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Sendero de Tierra" data-zona-id="tierra" />

      <g pointer-events="none" stroke="#2D241E" stroke-width="6" stroke-linecap="round" fill="none">
        <path d="M 96 565 Q 84 480 62 430 M 114 570 Q 124 475 144 432" />
        <path d="M 672 560 Q 664 486 644 445 M 692 565 Q 704 486 726 446" />
      </g>

      <!-- PERDIZ PAMPEANA (INAMBÚ) -->
      <g data-anim="cuerpo" style="transform-origin: 410px 635px;">
        <ellipse cx="412" cy="642" rx="145" ry="20" fill="#2D241E" opacity="0.14" pointer-events="none" />

        <!-- Patitas (no pintables) -->
        <g pointer-events="none" stroke="#2D241E" stroke-width="7" stroke-linecap="round" fill="none">
          <path d="M 382 544 L 376 634 M 354 636 H 398" />
          <path d="M 432 544 L 444 634 M 422 636 H 468" />
        </g>

        <!-- Zona 5: Cuerpo Redondeado -->
        <path d="M 272 418 C 334 344 494 344 570 434 C 606 476 592 542 528 564 C 454 588 338 584 282 536 C 248 506 246 452 272 418 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cuerpo" data-zona-id="cuerpo" />

        <!-- Zona 6: Pecho -->
        <path d="M 264 426 C 304 414 358 432 374 484 C 384 522 362 562 316 562 C 266 560 242 486 264 426 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Pecho" data-zona-id="pecho" />

        <!-- Zona 7: Ala Moteada -->
        <path d="M 366 408 C 446 392 546 426 572 492 C 524 532 426 534 366 496 C 344 480 344 424 366 408 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Ala Moteada" data-zona-id="ala" />
        <g pointer-events="none" stroke="#2D241E" stroke-width="5" stroke-linecap="round" opacity="0.5">
          <path d="M 402 442 H 426 M 446 446 H 474 M 492 458 H 518 M 416 476 H 446 M 466 482 H 498" />
        </g>

        <!-- Zona 8: Cabeza y Cuello Fino -->
        <g data-anim="cabeza" style="transform-origin: 294px 418px;">
          <path d="M 218 326 L 176 340 L 222 346 Z" fill="#8C6D46" stroke="#2D241E" stroke-width="6" stroke-linejoin="round" pointer-events="none" />
          <path d="M 216 322 C 224 282 276 274 306 302 C 324 320 326 376 324 422 C 296 442 256 434 248 408 C 244 382 212 350 216 322 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cabeza y Cuello" data-zona-id="cabeza" />
          <g pointer-events="none">
            <g data-anim="ojos" style="transform-origin: 256px 320px;">
              <circle cx="256" cy="320" r="8" fill="#2D241E" />
              <circle cx="254" cy="317" r="2.5" fill="#FFFDF8" />
            </g>
          </g>
        </g>
      </g>
    </g>
  `,

  /* ── 07 · GATO MONTÉS (Leopardus geoffroyi) ───────────────────────────────── */
  'gato-montes': `
    <g data-anim="escena" style="transform-origin: 400px 400px;">
      <!-- Zona 1: Cielo -->
      <rect x="-30" y="-30" width="860" height="860" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" class="zona-pintable cursor-pointer" data-zona="Cielo de Galería" data-zona-id="cielo" />

      <!-- Zona 2: Follaje Selva en Galería -->
      <path d="M -30 -20 L 830 -20 L 830 240 C 745 270 675 235 615 190 C 555 245 470 225 412 170 C 345 235 235 240 165 195 C 102 250 32 255 -30 220 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Follaje Ribereño" data-zona-id="follaje" />

      <!-- Zona 3: Rama Gruesa -->
      <path d="M -30 582 C 180 518 465 512 830 578 L 830 666 C 460 604 190 608 -30 664 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Rama" data-zona-id="rama" />

      <!-- GATO MONTÉS SIGILOSO -->
      <g data-anim="cuerpo" style="transform-origin: 410px 555px;">
        <!-- Zona 4: Cola Anillada -->
        <g data-anim="cola" style="transform-origin: 556px 490px;">
          <path d="M 552 478 C 636 472 676 544 654 636 C 646 668 610 666 610 634 C 614 576 594 532 544 522 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cola Anillada" data-zona-id="cola" />
          <g pointer-events="none" stroke="#2D241E" stroke-width="6" stroke-linecap="round" opacity="0.65">
            <path d="M 604 514 L 642 522 M 616 562 L 656 568 M 614 608 L 652 612" />
          </g>
        </g>

        <!-- Zona 5: Lomo Felino -->
        <path d="M 278 394 C 350 338 492 346 564 416 C 594 446 594 524 552 552 L 502 554 C 488 554 480 542 480 526 L 478 504 C 428 518 370 520 326 514 L 316 548 C 312 562 290 564 280 554 L 266 516 C 254 482 256 416 278 394 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Lomo Manchado" data-zona-id="lomo" />
        <!-- Manchas del gato montés (no pintables) -->
        <g pointer-events="none" fill="#2D241E" opacity="0.32">
          <circle cx="380" cy="404" r="11" />
          <circle cx="436" cy="396" r="12" />
          <circle cx="490" cy="414" r="11" />
          <circle cx="412" cy="444" r="10" />
          <circle cx="468" cy="452" r="10" />
          <circle cx="524" cy="462" r="9" />
        </g>

        <!-- Zona 6: Pecho -->
        <path d="M 252 408 C 292 406 340 434 346 492 C 348 524 316 546 278 538 C 244 530 232 454 252 408 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Pecho" data-zona-id="pecho" />

        <!-- Zona 7: Orejas -->
        <g data-anim="orejas" style="transform-origin: 288px 282px;">
          <path d="M 224 294 L 214 226 C 214 214 232 212 246 226 L 274 268 Z M 302 266 L 336 224 C 348 212 366 220 360 236 L 344 296 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Orejas" data-zona-id="orejas" />
        </g>

        <!-- Zona 8: Cabeza -->
        <g data-anim="cabeza" style="transform-origin: 288px 344px;">
          <path d="M 208 326 C 210 272 252 252 294 256 C 338 260 368 296 364 342 C 360 388 320 416 276 414 C 232 412 206 376 208 326 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cabeza" data-zona-id="cabeza" />
          <g pointer-events="none">
            <g data-anim="ojos" style="transform-origin: 274px 326px;">
              <ellipse cx="246" cy="326" rx="11" ry="12" fill="#E3A84F" stroke="#2D241E" stroke-width="5" />
              <ellipse cx="304" cy="326" rx="11" ry="12" fill="#E3A84F" stroke="#2D241E" stroke-width="5" />
              <ellipse cx="246" cy="326" rx="3.5" ry="8" fill="#2D241E" />
              <ellipse cx="304" cy="326" rx="3.5" ry="8" fill="#2D241E" />
            </g>
            <polygon points="264,352 284,352 274,364" fill="#D96B3B" stroke="#2D241E" stroke-width="4" stroke-linejoin="round" />
            <path d="M 274 364 V 376 M 260 378 Q 268 386 274 376 Q 282 386 290 378" fill="none" stroke="#2D241E" stroke-width="5" stroke-linecap="round" />
            <path d="M 190 352 L 228 358 M 188 368 L 226 368 M 322 358 L 358 352 M 322 368 L 360 368" stroke="#2D241E" stroke-width="4.5" stroke-linecap="round" />
          </g>
        </g>
      </g>
    </g>
  `,

  /* ── 08 · LLAMA (Lama glama) ──────────────────────────────────────────────── */
  'llama': `
    <g data-anim="escena" style="transform-origin: 400px 400px;">
      <!-- Zona 1: Cielo de la Puna -->
      <rect x="-30" y="-30" width="860" height="530" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" class="zona-pintable cursor-pointer" data-zona="Cielo Andino" data-zona-id="cielo" />

      <!-- Zona 2: Cerros Andinos -->
      <path d="M -30 495 L 145 315 L 290 440 L 495 275 L 680 420 L 830 330 L 830 565 L -30 565 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cerros de la Puna" data-zona-id="montanas" />

      <!-- Zona 3: Altiplano -->
      <path d="M -30 535 Q 230 505 445 538 T 830 526 L 830 830 L -30 830 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Altiplano" data-zona-id="suelo" />

      <!-- Cardón decorativo -->
      <g pointer-events="none" fill="#68A357" stroke="#2D241E" stroke-width="6">
        <path d="M 678 560 V 412 C 678 396 704 396 704 412 V 560 Z" />
        <path d="M 678 486 H 654 V 448 C 654 436 672 436 672 448 V 470" fill="none" stroke="#2D241E" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" />
      </g>

      <!-- LLAMA -->
      <g data-anim="cuerpo" style="transform-origin: 405px 655px;">
        <ellipse cx="412" cy="662" rx="158" ry="20" fill="#2D241E" opacity="0.14" pointer-events="none" />

        <!-- Zona 4: Patas -->
        <path d="M 306 508 L 336 508 L 332 652 C 332 664 306 664 306 652 Z M 356 508 L 386 508 L 384 648 C 384 660 358 660 358 648 Z M 462 508 L 492 508 L 492 652 C 492 664 466 664 466 652 Z M 512 508 L 542 508 L 546 648 C 546 660 520 660 518 648 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Patas" data-zona-id="patas" />

        <!-- Zona 5: Lomo Lanudo -->
        <path d="M 314 388 C 352 362 486 356 548 386 C 588 406 594 486 558 518 C 510 540 356 542 308 518 C 282 496 286 414 314 388 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Lomo Lanudo" data-zona-id="lomo" />

        <!-- Zona 6: Cuello Largo -->
        <path d="M 272 248 C 288 242 332 248 344 276 L 368 416 C 344 440 296 440 278 412 L 266 284 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cuello" data-zona-id="cuello" />

        <!-- Collar andino con borla decorativo -->
        <g pointer-events="none">
          <path d="M 275 376 Q 320 398 364 374" fill="none" stroke="#C76D4F" stroke-width="10" stroke-linecap="round" />
          <circle cx="320" cy="396" r="10" fill="#E3A84F" stroke="#2D241E" stroke-width="5" />
        </g>

        <!-- Zona 7: Orejas Curvas (forma de banana) -->
        <g data-anim="orejas" style="transform-origin: 306px 175px;">
          <path d="M 280 184 C 266 122 292 104 304 146 L 306 184 Z M 316 184 C 324 120 354 112 346 164 L 336 192 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Orejas" data-zona-id="orejas" />
        </g>

        <!-- Zona 8: Cabeza -->
        <g data-anim="cabeza" style="transform-origin: 298px 236px;">
          <path d="M 192 222 C 204 198 250 182 292 178 C 330 176 352 204 346 238 C 340 268 296 276 254 268 C 216 262 186 242 192 222 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cabeza" data-zona-id="cabeza" />
          <g pointer-events="none">
            <g data-anim="ojos" style="transform-origin: 266px 214px;">
              <circle cx="266" cy="214" r="8" fill="#2D241E" />
              <circle cx="264" cy="211" r="2.5" fill="#FFFDF8" />
            </g>
            <path d="M 198 232 Q 214 242 232 236" fill="none" stroke="#2D241E" stroke-width="5.5" stroke-linecap="round" />
            <circle cx="204" cy="220" r="4" fill="#2D241E" />
          </g>
        </g>
      </g>
    </g>
  `,

  /* ── 09 · PUMA (Puma concolor) ────────────────────────────────────────────── */
  'puma': `
    <g data-anim="escena" style="transform-origin: 400px 400px;">
      <!-- Zona 1: Cielo Cordillerano -->
      <rect x="-30" y="-30" width="860" height="540" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" class="zona-pintable cursor-pointer" data-zona="Cielo Cordillerano" data-zona-id="cielo" />

      <!-- Zona 2: Cordillera de los Andes -->
      <path d="M -30 510 L 120 270 L 265 430 L 420 220 L 585 415 L 725 280 L 830 415 L 830 595 L -30 595 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cordillera" data-zona-id="cordillera" />

      <!-- Zona 3: Roca Patagónica -->
      <path d="M -25 830 L 45 585 C 165 552 545 548 730 598 L 825 830 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Roca Andina" data-zona-id="roca" />

      <!-- PUMA MAJESTUOSO -->
      <g data-anim="cuerpo" style="transform-origin: 410px 605px;">
        <ellipse cx="420" cy="614" rx="185" ry="20" fill="#2D241E" opacity="0.16" pointer-events="none" />

        <!-- Zona 4: Cola Larga -->
        <g data-anim="cola" style="transform-origin: 562px 468px;">
          <path d="M 556 456 C 646 472 708 538 712 612 C 714 646 676 654 666 622 C 656 566 616 518 548 504 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cola Larga" data-zona-id="cola" />
          <path d="M 672 608 C 686 608 702 616 708 626" fill="none" stroke="#2D241E" stroke-width="8" stroke-linecap="round" pointer-events="none" />
        </g>

        <!-- Zona 5: Patas Fuertes -->
        <path d="M 278 486 L 318 486 L 312 604 L 266 612 C 254 614 256 626 270 626 L 332 622 L 338 486 Z M 488 486 L 534 486 L 544 606 L 500 614 C 490 616 492 628 506 628 L 566 622 L 564 486 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Patas" data-zona-id="patas" />

        <!-- Zona 6: Lomo Musculoso -->
        <path d="M 284 366 C 362 326 498 332 568 394 C 602 424 604 494 562 522 C 498 538 358 532 292 508 C 266 490 260 398 284 366 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Lomo" data-zona-id="lomo" />

        <!-- Zona 7: Pecho -->
        <path d="M 248 392 C 292 384 342 406 352 464 C 356 502 326 534 282 526 C 242 518 228 438 248 392 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Pecho" data-zona-id="pecho" />

        <!-- Zona 8: Cabeza Felina -->
        <g data-anim="cabeza" style="transform-origin: 274px 362px;">
          <path d="M 188 342 C 194 300 220 278 242 268 C 244 246 270 242 278 264 C 294 262 312 268 320 276 C 334 252 360 264 352 290 C 368 318 356 368 318 390 C 276 410 212 396 192 368 C 186 360 186 350 188 342 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cabeza" data-zona-id="cabeza" />
          <g pointer-events="none">
            <g data-anim="ojos" style="transform-origin: 248px 322px;">
              <ellipse cx="234" cy="322" rx="9" ry="7" fill="#E3A84F" stroke="#2D241E" stroke-width="4" />
              <circle cx="234" cy="322" r="3.5" fill="#2D241E" />
            </g>
            <path d="M 192 344 L 210 342 L 204 358 Z" fill="#2D241E" />
            <path d="M 204 358 Q 222 372 242 362" fill="none" stroke="#2D241E" stroke-width="5" stroke-linecap="round" />
          </g>
        </g>
      </g>
    </g>
  `,

  /* ── 10 · VENADO DE LAS PAMPAS (Ozotoceros bezoarticus) ───────────────────── */
  'venado': `
    <g data-anim="escena" style="transform-origin: 400px 400px;">
      <!-- Zona 1: Cielo -->
      <rect x="-30" y="-30" width="860" height="500" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" class="zona-pintable cursor-pointer" data-zona="Cielo" data-zona-id="cielo" />

      <!-- Zona 2: Lomas del Horizonte -->
      <path d="M -30 475 Q 200 412 435 468 T 830 448 L 830 570 L -30 570 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Horizonte" data-zona-id="horizonte" />

      <!-- Zona 3: Pastizal Nativo -->
      <path d="M -30 532 Q 210 502 420 534 T 830 520 L 830 830 L -30 830 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Pastizal Nativo" data-zona-id="pastizal" />

      <!-- VENADO DE LAS PAMPAS -->
      <g data-anim="cuerpo" style="transform-origin: 410px 650px;">
        <ellipse cx="420" cy="656" rx="165" ry="18" fill="#2D241E" opacity="0.14" pointer-events="none" />

        <!-- Zona 4: Patas Esbeltas -->
        <path d="M 304 486 L 328 486 L 320 648 C 320 658 298 658 298 648 Z M 348 486 L 372 486 L 368 644 C 368 654 346 654 346 644 Z M 482 486 L 506 486 L 502 648 C 502 658 480 658 480 648 Z M 526 486 L 550 486 L 556 644 C 556 654 534 654 532 644 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Patas Esbeltas" data-zona-id="patas" />

        <!-- Zona 5: Vientre Claro -->
        <path d="M 318 444 C 386 456 476 454 536 438 C 522 496 462 512 396 510 C 338 508 312 480 318 444 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Vientre Claro" data-zona-id="vientre" />

        <!-- Zona 6: Lomo y Cuello -->
        <path d="M 272 280 C 306 274 334 294 348 362 C 402 346 508 348 564 384 C 594 404 594 468 552 492 C 514 486 486 458 430 462 C 366 466 320 478 286 446 C 266 410 264 320 272 280 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Lomo y Cuello" data-zona-id="lomo" />
        <!-- Colita blanca alzada -->
        <path d="M 576 394 C 608 378 618 416 588 432 Z" fill="#FFFDF8" stroke="#2D241E" stroke-width="7" stroke-linejoin="round" pointer-events="none" />

        <!-- Cornamenta delicada (no pintable) -->
        <g pointer-events="none" stroke="#5C4B3E" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none">
          <path d="M 284 214 C 278 166 264 134 244 114 M 272 164 L 296 140" />
          <path d="M 308 214 C 318 166 336 134 360 118 M 324 166 L 306 144" />
        </g>

        <!-- Zona 7: Orejas Alertas -->
        <g data-anim="orejas" style="transform-origin: 312px 226px;">
          <path d="M 316 226 C 344 182 384 188 366 232 L 330 250 Z M 268 224 C 244 188 216 198 238 232 L 266 244 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Orejas" data-zona-id="orejas" />
        </g>

        <!-- Zona 8: Cabeza -->
        <g data-anim="cabeza" style="transform-origin: 292px 268px;">
          <path d="M 184 268 C 194 242 238 222 276 214 C 314 206 340 232 332 268 C 324 298 278 308 234 298 C 198 290 178 282 184 268 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cabeza" data-zona-id="cabeza" />
          <g pointer-events="none">
            <circle cx="192" cy="272" r="8" fill="#2D241E" />
            <g data-anim="ojos" style="transform-origin: 262px 250px;">
              <circle cx="262" cy="250" r="8.5" fill="#2D241E" />
              <circle cx="260" cy="247" r="2.5" fill="#FFFDF8" />
            </g>
          </g>
        </g>
      </g>
    </g>
  `,

  /* ── 11 · TAPIR / ANTA (Tapirus terrestris) ───────────────────────────────── */
  'tapir': `
    <g data-anim="escena" style="transform-origin: 400px 400px;">
      <!-- Zona 1: Cielo -->
      <rect x="-30" y="-30" width="860" height="530" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" class="zona-pintable cursor-pointer" data-zona="Cielo Misionero" data-zona-id="cielo" />

      <!-- Zona 2: Hojas de Selva -->
      <path d="M -25 220 C 75 180 165 210 212 315 C 122 336 45 316 -25 288 Z M 825 180 C 710 155 615 205 588 318 C 675 332 762 308 825 268 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Hojas de Selva" data-zona-id="selva" />

      <!-- Zona 3: Ribera Selva -->
      <path d="M -30 520 Q 210 492 435 524 T 830 510 L 830 830 L -30 830 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Ribera" data-zona-id="ribera" />

      <!-- TAPIR (ANTA) -->
      <g data-anim="cuerpo" style="transform-origin: 425px 625px;">
        <ellipse cx="430" cy="634" rx="185" ry="22" fill="#2D241E" opacity="0.15" pointer-events="none" />

        <!-- Zona 4: Patas Robustas -->
        <path d="M 294 504 L 340 504 L 336 624 C 336 638 294 638 294 624 Z M 362 504 L 404 504 L 402 618 C 402 632 362 632 362 618 Z M 486 504 L 534 504 L 532 624 C 532 638 486 638 486 624 Z M 552 504 L 594 504 L 594 618 C 594 632 552 632 552 618 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Patas Robustas" data-zona-id="patas" />

        <!-- Zona 5: Panza -->
        <path d="M 310 462 C 392 478 492 476 568 456 C 556 524 494 548 424 548 C 356 548 312 518 310 462 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Panza" data-zona-id="panza" />

        <!-- Zona 6: Lomo Robusto con Crin Corta -->
        <path d="M 284 316 C 358 276 516 286 592 362 C 632 404 632 486 588 524 C 516 534 366 526 296 492 C 266 458 262 356 284 316 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Lomo" data-zona-id="lomo" />

        <!-- Zona 7: Orejas Redondas -->
        <g data-anim="orejas" style="transform-origin: 312px 294px;">
          <path d="M 282 302 C 272 256 314 248 326 290 Z M 322 308 C 334 264 372 272 356 314 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Orejas" data-zona-id="orejas" />
        </g>

        <!-- Zona 8: Cabeza y Trompa Móvil -->
        <g data-anim="cabeza" style="transform-origin: 294px 378px;">
          <path d="M 148 424 C 154 378 192 330 248 302 C 294 282 344 306 348 358 C 352 406 316 446 266 446 C 232 446 206 432 186 452 C 168 470 144 452 148 424 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cabeza y Trompa" data-zona-id="cabeza" />
          <g pointer-events="none">
            <g data-anim="ojos" style="transform-origin: 256px 358px;">
              <circle cx="256" cy="358" r="8" fill="#2D241E" />
              <circle cx="254" cy="355" r="2.5" fill="#FFFDF8" />
            </g>
            <circle cx="166" cy="436" r="5" fill="#2D241E" />
            <path d="M 196 424 Q 214 434 234 426" fill="none" stroke="#2D241E" stroke-width="5" stroke-linecap="round" />
          </g>
        </g>
      </g>
    </g>
  `,

  /* ── 12 · MONO AULLADOR / CARAYÁ (Alouatta caraya) ────────────────────────── */
  'mono-aullador': `
    <g data-anim="escena" style="transform-origin: 400px 400px;">
      <!-- Zona 1: Cielo -->
      <rect x="-30" y="-30" width="860" height="860" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" class="zona-pintable cursor-pointer" data-zona="Cielo Paranaense" data-zona-id="cielo" />

      <!-- Zona 2: Dosel de la Selva -->
      <path d="M -30 -20 L 830 -20 L 830 220 C 735 268 635 232 560 185 C 480 250 355 245 265 182 C 175 248 65 255 -30 212 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Dosel de Selva" data-zona-id="dosel" />

      <!-- Zona 3: Rama Alta -->
      <path d="M -30 572 C 215 516 505 518 830 584 L 830 668 C 505 604 218 602 -30 656 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Rama Alta" data-zona-id="rama" />

      <!-- MONO AULLADOR (CARAYÁ) -->
      <g data-anim="cuerpo" style="transform-origin: 410px 555px;">
        <!-- Zona 4: Cola Prensil Enroscada -->
        <g data-anim="cola" style="transform-origin: 515px 510px;">
          <path d="M 504 494 C 584 496 636 562 618 648 C 606 702 544 722 508 686 C 484 662 496 624 526 626 C 546 628 552 652 536 660 C 556 668 576 648 578 618 C 582 572 548 542 494 536 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cola Prensil" data-zona-id="cola" />
        </g>

        <!-- Zona 5: Lomo y Espalda -->
        <path d="M 358 344 C 440 318 524 366 534 456 C 542 522 502 566 446 566 L 368 566 C 344 566 336 532 346 492 C 350 442 332 362 358 344 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Lomo" data-zona-id="lomo" />

        <!-- Zona 6: Pecho -->
        <path d="M 318 378 C 362 372 414 402 422 468 C 426 516 392 552 348 546 C 306 540 296 432 318 378 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Pecho" data-zona-id="pecho" />

        <!-- Zona 7: Brazos y Manos -->
        <path d="M 326 406 C 282 436 266 502 276 558 C 280 578 318 576 318 554 C 316 512 328 468 354 442 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Brazos" data-zona-id="brazos" />

        <!-- Zona 8: Cabeza con Barba Carayá -->
        <g data-anim="cabeza" style="transform-origin: 336px 342px;">
          <path d="M 244 294 C 248 238 296 216 346 226 C 394 236 418 282 404 334 C 392 378 352 406 304 402 C 266 398 240 356 244 294 Z" fill="#FFFFFF" stroke="#2D241E" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" class="zona-pintable cursor-pointer" data-zona="Cabeza y Barba" data-zona-id="cabeza" />
          <g pointer-events="none">
            <!-- Rostro interior -->
            <ellipse cx="304" cy="302" rx="44" ry="38" fill="#D2A65A" opacity="0.28" stroke="#2D241E" stroke-width="5" />
            <g data-anim="ojos" style="transform-origin: 298px 294px;">
              <circle cx="282" cy="294" r="7" fill="#2D241E" />
              <circle cx="316" cy="294" r="7" fill="#2D241E" />
              <circle cx="280" cy="291" r="2.2" fill="#FFFDF8" />
              <circle cx="314" cy="291" r="2.2" fill="#FFFDF8" />
            </g>
            <!-- Boca abierta en aullido simpático -->
            <ellipse cx="298" cy="326" rx="14" ry="11" fill="#2D241E" />
            <ellipse cx="298" cy="330" rx="7" ry="4" fill="#D96B3B" />
          </g>
        </g>
      </g>
    </g>
  `
};
