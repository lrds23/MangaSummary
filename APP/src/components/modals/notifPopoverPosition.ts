export interface NotifAnchorRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PopoverLayout {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
  tailSide: 'right' | 'top';
  tailOffset: number;
}

const VIEWPORT_MARGIN = 10;
const TRIGGER_GAP = 12;
const PREFERRED_WIDTH = 348;
const MAX_HEIGHT = 440;
const TAIL_HALF = 9;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(val, max));
}

export function measureAnchorRect(
  node: any,
  cb: (rect: NotifAnchorRect | null) => void
): void {
  if (!node) {
    cb(null);
    return;
  }
  if (typeof node.measureInWindow === 'function') {
    node.measureInWindow((x: number, y: number, width: number, height: number) => {
      if (Number.isFinite(x) && Number.isFinite(y) && width > 0 && height > 0) {
        cb({ x, y, width, height });
      } else if (typeof node.getBoundingClientRect === 'function') {
        const r = node.getBoundingClientRect();
        cb(r && r.width > 0 ? { x: r.left, y: r.top, width: r.width, height: r.height } : null);
      } else {
        cb(null);
      }
    });
    return;
  }
  if (typeof node.getBoundingClientRect === 'function') {
    const r = node.getBoundingClientRect();
    cb(r && r.width > 0 ? { x: r.left, y: r.top, width: r.width, height: r.height } : null);
    return;
  }
  cb(null);
}

export function computeNotifPopoverLayout(
  anchor: NotifAnchorRect | null,
  winW: number,
  winH: number
): PopoverLayout {
  const width = Math.min(PREFERRED_WIDTH, Math.max(240, winW - VIEWPORT_MARGIN * 2));
  const maxHeight = Math.min(MAX_HEIGHT, Math.max(220, winH - VIEWPORT_MARGIN * 2));
  const maxLeft = Math.max(VIEWPORT_MARGIN, winW - width - VIEWPORT_MARGIN);
  const maxTop = Math.max(VIEWPORT_MARGIN, winH - maxHeight - VIEWPORT_MARGIN);

  if (!anchor) {
    return {
      left: maxLeft,
      top: clamp(58, VIEWPORT_MARGIN, maxTop),
      width,
      maxHeight,
      tailSide: 'top',
      tailOffset: Math.max(16, width - 56),
    };
  }

  const idealLeft = anchor.x - width - TRIGGER_GAP;
  if (idealLeft >= VIEWPORT_MARGIN) {
    const top = clamp(anchor.y - 8, VIEWPORT_MARGIN, maxTop);
    const anchorCenterY = anchor.y + anchor.height / 2;
    const tailOffset = clamp(anchorCenterY - top - TAIL_HALF, 14, Math.max(14, maxHeight - 40));
    return {
      left: idealLeft,
      top,
      width,
      maxHeight,
      tailSide: 'right',
      tailOffset,
    };
  }

  const left = clamp(anchor.x + anchor.width - width, VIEWPORT_MARGIN, maxLeft);
  const top = clamp(anchor.y + anchor.height + 10, VIEWPORT_MARGIN, maxTop);
  const anchorCenterX = anchor.x + anchor.width / 2;
  const tailOffset = clamp(anchorCenterX - left - TAIL_HALF, 16, Math.max(16, width - 36));
  return {
    left,
    top,
    width,
    maxHeight,
    tailSide: 'top',
    tailOffset,
  };
}
