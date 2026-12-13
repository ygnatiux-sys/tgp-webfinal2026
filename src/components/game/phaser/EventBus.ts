/**
 * EventBus.ts
 * -----------
 * Bus de eventos bidireccional desacoplado entre Phaser 3 y Svelte/Astro.
 * Compatible con SSR (ignora window si no está disponible).
 */

type EventHandler = (data: any) => void;

class GameEventBus {
  private listeners: Map<string, Set<EventHandler>> = new Map();

  emit(event: string, data?: any): void {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(`tgp:${event}`, { detail: data }));
    }
    const handlers = this.listeners.get(event);
    if (handlers) {
      handlers.forEach((h) => h(data));
    }
  }

  on(event: string, handler: EventHandler): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(handler);

    // Retorna función desuscriptora
    return () => {
      this.off(event, handler);
    };
  }

  off(event: string, handler: EventHandler): void {
    const handlers = this.listeners.get(event);
    if (handlers) {
      handlers.delete(handler);
    }
  }
}

export const eventBus = new GameEventBus();
