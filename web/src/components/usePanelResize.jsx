import { useEffect, useState } from 'react';
import { ArrowHorizontalIcon } from '@hugeicons/core-free-icons';

const arrow = ArrowHorizontalIcon.map(([, path]) => path.d).join(' ');
const cursorSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" stroke-linecap="round">
  <path d="${arrow}" stroke="white" stroke-width="4"/><path d="${arrow}" stroke="#18181b" stroke-width="1.75"/>
</svg>`;
const resizeCursor = `url("data:image/svg+xml,${encodeURIComponent(cursorSvg)}") 12 12, ew-resize`;

function defaultRightWidth() {
  return Math.max(200, Math.min(360, Math.round((globalThis.innerWidth ?? 0) * 0.21)));
}

export function usePanelResize(side) {
  const right = side === 'right';
  const direction = right ? -1 : 1;
  const minWidth = right ? 200 : 230;
  const maxWidth = right ? 600 : 350;
  const [defaultWidth, setDefaultWidth] = useState(right ? defaultRightWidth : minWidth);
  const [customWidth, setWidth] = useState(null);
  const [drag, setDrag] = useState(null);
  const width = customWidth ?? defaultWidth;
  const clampWidth = value => Math.max(minWidth, Math.min(maxWidth, Math.round(value)));

  useEffect(() => {
    if (!right) return;
    const resize = () => setDefaultWidth(defaultRightWidth());
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [right]);

  const divider = (
    <div
      className="sidebar-divider"
      role="separator"
      aria-label={right ? 'Resize right panel' : 'Resize sidebar'}
      aria-orientation="vertical"
      aria-controls={right ? 'right-panel' : 'workspace-nav'}
      aria-valuemin={minWidth}
      aria-valuemax={maxWidth}
      aria-valuenow={width}
      title={right ? 'Drag to resize or click to toggle panel width' : 'Drag to resize sidebar'}
      tabIndex={0}
      style={{ cursor: resizeCursor }}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        setDrag({ x: event.clientX, width });
      }}
      onPointerMove={event => {
        if (drag && event.currentTarget.hasPointerCapture(event.pointerId)) {
          const delta = event.clientX - drag.x;
          if (!drag.moved && Math.abs(delta) < 3) return;
          if (!drag.moved) setDrag({ ...drag, moved: true });
          setWidth(clampWidth(drag.width + direction * delta));
        }
      }}
      onPointerUp={event => {
        if (right && drag && !drag.moved && event.isPrimary && Math.abs(event.clientX - drag.x) < 3) {
          setWidth(drag.width === maxWidth ? null : maxWidth);
        }
      }}
      onLostPointerCapture={() => setDrag(null)}
      onKeyDown={event => {
        const sizes = { ArrowLeft: width - direction * 10, ArrowRight: width + direction * 10, Home: minWidth, End: maxWidth };
        if (!Object.hasOwn(sizes, event.key)) return;
        event.preventDefault();
        setWidth(clampWidth(sizes[event.key]));
      }}
    />
  );
  return { width, dragging: !!drag, divider };
}
