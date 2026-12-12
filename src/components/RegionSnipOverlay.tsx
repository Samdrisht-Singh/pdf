import React, {useRef, useState} from 'react';
import {cropCanvasRegionToDataUrl} from '../engines/examPowerEngine';

interface RegionSnipOverlayProps {
  pageNumber: number;
  width: number;
  height: number;
  active: boolean;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  onCaptureSnip: (payload: {
    pageNumber: number;
    dataUrl: string;
    width: number;
    height: number;
    sourceRect: {x: number; y: number; w: number; h: number};
  }) => void;
}

export const RegionSnipOverlay: React.FC<RegionSnipOverlayProps> = ({
  pageNumber,
  width,
  height,
  active,
  canvasRef,
  onCaptureSnip,
}) => {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<{
    sx: number;
    sy: number;
    cx: number;
    cy: number;
    pointerId: number;
  } | null>(null);

  if (!active || width <= 0 || height <= 0) return null;

  const toNorm = (clientX: number, clientY: number) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return {x: 0, y: 0};
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    const pt = toNorm(e.clientX, e.clientY);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setDrag({
      sx: pt.x,
      sy: pt.y,
      cx: pt.x,
      cy: pt.y,
      pointerId: e.pointerId,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    e.preventDefault();
    const pt = toNorm(e.clientX, e.clientY);
    setDrag((prev) => (prev ? {...prev, cx: pt.x, cy: pt.y} : null));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(drag.sx, drag.cx);
    const y = Math.min(drag.sy, drag.cy);
    const w = Math.abs(drag.cx - drag.sx);
    const h = Math.abs(drag.cy - drag.sy);
    setDrag(null);

    if (w < 0.025 || h < 0.02 || !canvasRef.current) return;
    const cropped = cropCanvasRegionToDataUrl(canvasRef.current, {x, y, w, h});
    if (cropped) {
      onCaptureSnip({
        pageNumber,
        dataUrl: cropped.dataUrl,
        width: cropped.width,
        height: cropped.height,
        sourceRect: {x, y, w, h},
      });
    }
  };

  const box = drag
    ? {
        x: Math.min(drag.sx, drag.cx) * width,
        y: Math.min(drag.sy, drag.cy) * height,
        w: Math.abs(drag.cx - drag.sx) * width,
        h: Math.abs(drag.cy - drag.sy) * height,
      }
    : null;

  return (
    <div
      ref={overlayRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => setDrag(null)}
      onMouseUp={(e) => e.stopPropagation()}
      style={{width, height}}
      className="absolute inset-0 z-30 cursor-crosshair touch-none select-none bg-[#0F141E]/10"
      aria-label="Scanned page region snipping overlay"
    >
      <div className="pointer-events-none absolute top-2 left-2 rounded-md bg-[#141B29]/90 text-white px-2.5 py-1 text-[11px] font-medium shadow">
        Drag to snip diagram or scanned region on Page {pageNumber} (Esc to
        cancel)
      </div>
      {box && box.w > 2 && box.h > 2 && (
        <div
          style={{
            left: box.x,
            top: box.y,
            width: box.w,
            height: box.h,
          }}
          className="pointer-events-none absolute border-2 border-[#D93025] bg-[#D93025]/15 rounded-[2px]"
        />
      )}
    </div>
  );
};
