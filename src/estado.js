/* Estado da corrida e das entradas: lido e escrito por varios modulos. */
export const state = { speed: 0, heading: 0, steer: 0, slip: 0, moveH: 0, pitch: 0, slope: 0, y: 0, vy: 0, airborne: false, looping: false, driftCharge: 0, driftBoost: 0, loopA: 0, loopX: 36, loopPitchFrom: 0, loopPitchBlend: 0, padBoost: 0, nitro: 1, boosting: false, started: false, startTime: 0, finished: false, bossActive: false };
export const stats = { accel: 1, max: 34, grip: 1 };
export const MAX_REVERSE = -9, BRAKE = 50, FRICTION = 9;
export const keys = { up: false, down: false, left: false, right: false, nitro: false, hb: false };
export const pad = { up: false, down: false, left: false, right: false, nitro: false, hb: false, open: false, prevOpen: false };
