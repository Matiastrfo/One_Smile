import { Minus, Plus } from "lucide-react";
import { ZOOM_LEVELS, setZoom, stepZoom, useZoom } from "../utils/zoom";

const BUTTON = "flex items-center justify-center h-8 w-8 rounded-lg bg-accent text-primary transition-opacity disabled:opacity-40";

export function ZoomControl() {
  const zoom = useZoom();

  return (
    <div className="flex items-center justify-between gap-2 px-3 py-1">
      <span className="text-sm font-medium text-muted-foreground">Tamaño</span>
      <div className="flex items-center gap-1">
        <button type="button" className={BUTTON} onClick={() => stepZoom(-1)} disabled={zoom === ZOOM_LEVELS[0]} title="Achicar (Ctrl -)" aria-label="Achicar letra">
          <Minus className="h-4 w-4" />
        </button>
        <button type="button" className="w-12 text-sm font-semibold tabular-nums" onClick={() => setZoom(100)} title="Volver al tamaño normal (Ctrl 0)">
          {zoom}%
        </button>
        <button type="button" className={BUTTON} onClick={() => stepZoom(1)} disabled={zoom === ZOOM_LEVELS[ZOOM_LEVELS.length - 1]} title="Agrandar (Ctrl +)" aria-label="Agrandar letra">
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
