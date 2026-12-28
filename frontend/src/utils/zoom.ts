import { useSyncExternalStore } from "react";

// Escala el tamaño base (rem): Tailwind mide textos, botones e iconos en rem.
export const ZOOM_LEVELS = [100, 110, 125, 140, 150, 175];
const STORAGE_KEY = "onesmile-zoom";
const listeners = new Set<() => void>();

function readStored(): number {
  const stored = Number(localStorage.getItem(STORAGE_KEY));
  return ZOOM_LEVELS.includes(stored) ? stored : 100;
}

let current = readStored();

function apply() {
  document.documentElement.style.fontSize = `${current}%`;
}

export function setZoom(level: number) {
  current = level;
  localStorage.setItem(STORAGE_KEY, String(level));
  apply();
  listeners.forEach(l => l());
}

export function stepZoom(direction: 1 | -1) {
  const index = ZOOM_LEVELS.indexOf(current) + direction;
  if (index >= 0 && index < ZOOM_LEVELS.length) setZoom(ZOOM_LEVELS[index]);
}

// Aplica el zoom guardado y habilita Ctrl +, Ctrl - y Ctrl 0.
export function initZoom() {
  apply();
  window.addEventListener("keydown", e => {
    if (!e.ctrlKey && !e.metaKey) return;
    if (e.key === "+" || e.key === "=") stepZoom(1);
    else if (e.key === "-") stepZoom(-1);
    else if (e.key === "0") setZoom(100);
    else return;
    e.preventDefault();
  });
}

export function useZoom() {
  return useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}
