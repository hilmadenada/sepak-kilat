// Every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** 90-second matches; a draw goes to golden goal. */
export const MATCH_SECONDS = 90;

/** The pitch rect (inside the stands). Goals sit on the left/right edges. */
export const PITCH = { x: 96, y: 118, width: 1088, height: 492 };
export const GOAL = { mouth: 190, depth: 26 };
export const GOAL_Y0 = PITCH.y + (PITCH.height - GOAL.mouth) / 2;
export const GOAL_Y1 = GOAL_Y0 + GOAL.mouth;

export const PLAYER = {
  radius: 17,
  speed: 305,
  /** CPU speed as a fraction of the player's: beatable, never passive. */
  cpuSpeed: 0.94,
  tackleLunge: 520,
  tackleTime: 0.18,
  tackleCooldown: 1.1,
  switchCooldown: 0.25,
};

export const BALL = {
  radius: 9,
  friction: 1.35,
  stopSpeed: 12,
  shootSpeed: 690,
  passSpeed: 520,
  maxSpeed: 900,
};

export const AI = {
  shootRange: 330,
  shootLaneClear: 70,
  pressureRange: 42,
  passRange: 420,
  keeperReach: 46,
};

export const SHOOTOUT = { rounds: 5, kickTime: 0.55 };

/** Seconds of celebration after a goal before the kickoff resumes play. */
export const GOAL_CELEBRATION = 2.4;
/** The frozen hit-stop at the instant of a goal, in seconds. */
export const HIT_STOP = 0.4;

export const TEAM = {
  CORAL: {
    name: 'CORAL',
    colour: '#ff5a4e',
    dark: '#c22e24',
    light: '#ffb3ad',
    kit: '#ff6b5e',
    num: '#fff3e8',
  },
  AZUR: {
    name: 'AZUR',
    colour: '#2f7bff',
    dark: '#1748b8',
    light: '#a8c8ff',
    kit: '#3b82f6',
    num: '#eaf2ff',
  },
};

export const PALETTE = {
  backdrop: '#0a0f1e',
  stand: '#10182b',
  standDark: '#0b1220',
  pitchA: '#1e7d46',
  pitchB: '#1a6f3e',
  chalk: '#f2f6e8',
  line: 'rgba(242,246,232,0.85)',
  text: '#f4f7ef',
  muted: '#9fb0c8',
  gold: '#ffc93c',
  panel: 'rgba(10,16,30,0.88)',
  panelEdge: '#2c3d5c',
  card: 'rgba(13,22,42,0.92)',
  cardEdge: '#3b5a8a',
  banner: '#ffc93c',
};

export const FONT = '"Arial Black", "Segoe UI", system-ui, sans-serif';
export const FONT_BODY = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best records are kept between visits (this browser only). */
export const BEST_KEY = 'sepak-kilat.best.v1';
export const MUTE_KEY = 'sepak-kilat.muted.v1';

/** The three mode cards on the title screen (logical coordinates). */
export const MODE_CARDS = [
  { id: 'quick', key: '1', title: 'QUICK MATCH', sub: '1P vs AI  ·  3v3  ·  90 detik', x: 130, y: 430, w: 320, h: 118 },
  { id: 'versus', key: '2', title: '2-PLAYER VERSUS', sub: 'Dua pemain  ·  satu keyboard', x: 480, y: 430, w: 320, h: 118 },
  { id: 'shootout', key: '3', title: 'PENALTY SHOOTOUT', sub: 'AIM / POWER / DIVE  ·  5 tendangan', x: 830, y: 430, w: 320, h: 118 },
];
