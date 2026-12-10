// Two design frames, scaled uniformly to the window (letterboxed over a full-screen background):
// landscape 1920x1080 (desktop, laptop, popouts, phone landscape) and portrait 1080x1920 (phones held upright).
// Every position below is in design pixels, shared by the Pixi scene and the HTML UI, so they never drift apart.

export const FRAMES = {
  landscape: {
    w: 1920,
    h: 1080,
    logo: { x: 50, y: 34, w: 360 },
    eyes: { cx: 960, cy: 120, w: 450 },
    waiting: { cx: 960, y: 262, gap: 128, scale: 0.42 },
    board: { x: 606, y: 300, cell: 118 },
    counter: { cx: 1615, cy: 330, w: 420 },
    banner: { cx: 960, cy: 580, w: 1100 },
  },
  portrait: {
    w: 1080,
    h: 1920,
    logo: { x: 290, y: 26, w: 500 },
    eyes: { cx: 540, cy: 335, w: 520 },
    waiting: { cx: 540, y: 462, gap: 150, scale: 0.48 },
    board: { x: 60, y: 540, cell: 160 },
    counter: { cx: 540, cy: 150, w: 600, hidesLogo: true },
    banner: { cx: 540, cy: 940, w: 1000 },
  },
};

/**
 * Portrait frames grow taller on tall phones (up to 1080x2400): the board block moves down by 40 % of the extra
 * height and the controls by 80 %, so a 19.5:9 phone is filled instead of letterboxed. `small` marks windows where
 * the frame is shown at less than 42 % (popout S, small phones): the UI uses larger text there.
 */
/** Safe-area insets (notches, rounded corners, home bar), read from a CSS probe with env(safe-area-inset-*). */
function safeInsets() {
  const probe = typeof document !== 'undefined' && document.getElementById('safe-probe');
  if (!probe) return { top: 0, right: 0, bottom: 0, left: 0 };
  const cs = getComputedStyle(probe);
  const n = (v) => parseFloat(v) || 0;
  return { top: n(cs.paddingTop), right: n(cs.paddingRight), bottom: n(cs.paddingBottom), left: n(cs.paddingLeft) };
}

/** The frame fits inside the safe area; the background still fills the whole window (width / height). */
export function currentLayout(width = window.innerWidth, height = window.innerHeight) {
  const inset = safeInsets();
  const full = { width, height };
  width = Math.max(1, width - inset.left - inset.right);
  height = Math.max(1, height - inset.top - inset.bottom);
  const orientation = height > width ? 'portrait' : 'landscape';
  const base = FRAMES[orientation];
  let frame = base;
  let extra = 0;
  if (orientation === 'portrait') {
    const h = Math.round(Math.min(2400, Math.max(1920, (1080 * height) / width)));
    extra = h - 1920;
    const down = (spec) => ({ ...spec, cy: spec.cy !== undefined ? spec.cy + extra * 0.4 : undefined, y: spec.y !== undefined ? spec.y + extra * 0.4 : undefined });
    frame = { ...base, h, logo: down(base.logo), eyes: down(base.eyes), waiting: down(base.waiting), board: down(base.board), banner: down(base.banner) };
  }
  const scale = Math.min(width / frame.w, height / frame.h);
  return {
    orientation,
    frame,
    scale,
    uiShift: extra * 0.8,
    boardShift: extra * 0.4,
    small: scale < 0.42,
    offsetX: inset.left + (width - frame.w * scale) / 2,
    offsetY: inset.top + (height - frame.h * scale) / 2,
    width: full.width,
    height: full.height,
  };
}
