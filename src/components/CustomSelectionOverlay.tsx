import React, {useRef} from 'react';
import type {CustomSelectionResult} from '../engines/touchSelectionEngine';

interface CustomSelectionOverlayProps {
  selection: CustomSelectionResult;
  pageWidth: number;
  pageHeight: number;
  containerRef: React.RefObject<HTMLElement | null>;
  highlightColor?: string;
  onDragHandle: (handle: 'start' | 'end', localX: number, localY: number) => void;
  onDragEnd?: () => void;
}

/**
 * Renders FolioForge's own text selection highlight and draggable start/end
 * handles when Selection Mode is set to "App menu only" (`selectionMode === 'app'`).
 * Because native browser selection is disabled in this mode (`user-select: none`),
 * the OS native floating menu (Copy / Web search / Share) never triggers.
 */
export const CustomSelectionOverlay: React.FC<CustomSelectionOverlayProps> = ({
  selection,
  pageWidth,
  pageHeight,
  containerRef,
  highlightColor,
  onDragHandle,
  onDragEnd,
}) => {
  const activeHandleRef = useRef<'start' | 'end' | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  const emitLocalPoint = (
    handle: 'start' | 'end',
    clientX: number,
    clientY: number
  ) => {
    const host = containerRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    const localX = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const localY = Math.max(0, Math.min(rect.height, clientY - rect.top));
    onDragHandle(handle, localX, localY);
  };

  const handlePointerDown = (
    handle: 'start' | 'end',
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    activeHandleRef.current = handle;
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if capture is unsupported
    }
    emitLocalPoint(handle, e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (
      !activeHandleRef.current ||
      activePointerIdRef.current !== e.pointerId
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    emitLocalPoint(activeHandleRef.current, e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    activeHandleRef.current = null;
    activePointerIdRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    onDragEnd?.();
  };

  const {startHandle, endHandle} = selection;

  return (
    <div
      data-ff-custom-selection-text={selection.text}
      className="absolute inset-0 z-30 pointer-events-none select-none"
      aria-hidden="true"
    >
      {/* Translucent selection highlight bands */}
      {selection.lineRects.map((r, idx) => (
        <div
          key={idx}
          style={{
            left: r.x * pageWidth,
            top: r.y * pageHeight,
            width: Math.max(2, r.w * pageWidth),
            height: Math.max(4, r.h * pageHeight),
            backgroundColor: highlightColor || 'rgba(37, 99, 235, 0.25)',
            opacity: highlightColor ? 0.45 : undefined,
          }}
          className="absolute rounded-[2px] pointer-events-none"
        />
      ))}

      {/* Start selection handle (teardrop angled left) */}
      <div
        data-ff-sel-handle="start"
        role="slider"
        aria-label="Selection start handle"
        aria-valuenow={selection.startIdx}
        style={{
          left: startHandle.x - 16,
          top: startHandle.lineTop,
          width: 32,
          height: startHandle.lineHeight + 24,
        }}
        onPointerDown={(e) => handlePointerDown('start', e)}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="absolute pointer-events-auto touch-none cursor-ew-resize flex flex-col items-center"
      >
        <span
          style={{height: startHandle.lineHeight}}
          className="w-[2px] bg-[#2563EB] rounded-full shrink-0"
        />
        <span
          className="w-3.5 h-3.5 -mt-0.5 rounded-full rounded-tr-none bg-[#2563EB] border-2 border-white shadow-md"
        />
      </div>

      {/* End selection handle (teardrop angled right) */}
      <div
        data-ff-sel-handle="end"
        role="slider"
        aria-label="Selection end handle"
        aria-valuenow={selection.endIdx}
        style={{
          left: endHandle.x - 16,
          top: endHandle.lineTop,
          width: 32,
          height: endHandle.lineHeight + 24,
        }}
        onPointerDown={(e) => handlePointerDown('end', e)}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="absolute pointer-events-auto touch-none cursor-ew-resize flex flex-col items-center"
      >
        <span
          style={{height: endHandle.lineHeight}}
          className="w-[2px] bg-[#2563EB] rounded-full shrink-0"
        />
        <span
          className="w-3.5 h-3.5 -mt-0.5 rounded-full rounded-tl-none bg-[#2563EB] border-2 border-white shadow-md"
        />
      </div>
    </div>
  );
};
