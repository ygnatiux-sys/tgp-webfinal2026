<script>
  /**
   * BichonautaRive.svelte
   * ---------------------
   * Stub — Fase 2: Integración con Rive (@rive-app/canvas).
   *
   * En Sprint 2, este componente reemplazará los emojis placeholder
   * con animaciones Rive de los Bichonautas con sus rigs de expresión.
   *
   * Dependencia ya instalada: @rive-app/canvas ^2.23.0
   */
  /* Fase 2: Integración Rive */

  export let character: string = 'llama';
  export let expression: string = 'alegria';
  export let width: number = 240;
  export let height: number = 240;
</script>

<!-- Fase 2: Rive integration -->
<!--
  Implementación pendiente para Sprint 2.
  Pasos:
    1. Exportar archivos .riv desde Rive App para cada Bichonauta
    2. Colocar en public/game/characters/{id}/{id}.riv
    3. Usar @rive-app/canvas para cargar y controlar el rig
    4. Disparar estado de expresión via StateMachine input

  Ejemplo de implementación (Sprint 2):
  ```
  import { onMount } from 'svelte';
  import { Rive, Layout, Fit, Alignment } from '@rive-app/canvas';

  let canvas: HTMLCanvasElement;
  let riveInstance: Rive;

  onMount(() => {
    riveInstance = new Rive({
      src: `/game/characters/${character}/${character}.riv`,
      canvas,
      autoplay: true,
      layout: new Layout({ fit: Fit.Contain, alignment: Alignment.Center }),
      onLoad: () => {
        const inputs = riveInstance.stateMachineInputs('ExpressionSM');
        const exprInput = inputs.find(i => i.name === 'expression');
        if (exprInput) exprInput.value = EXPRESSION_INDEX[expression] ?? 0;
      },
    });
  });
  ```
-->

<div
  class="rive-placeholder"
  style="width: {width}px; height: {height}px;"
  aria-label="{character} - {expression} (Rive pendiente Sprint 2)"
>
  <span class="rive-label">Rive · Sprint 2</span>
</div>

<style>
  .rive-placeholder {
    display: flex;
    align-items: center;
    justify-content: center;
    background: repeating-linear-gradient(
      45deg,
      #1a1a2e,
      #1a1a2e 10px,
      #16213e 10px,
      #16213e 20px
    );
    border-radius: 8px;
    border: 2px dashed #7f8c8d;
  }

  .rive-label {
    font-size: 0.7rem;
    color: #7f8c8d;
    font-family: monospace;
  }
</style>
