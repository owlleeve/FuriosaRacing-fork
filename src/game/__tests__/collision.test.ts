import { describe, expect, it } from 'vitest';
import { checkTrackCollision, isInsideAnyBox, isInsideAnyCircle, isWithinAngles } from '../collision';
import { CAR_SPAWN } from '../constants';

describe('collision.ts', () => {
  it('reports no collision at car spawn and center of start straight', () => {
    expect(checkTrackCollision(CAR_SPAWN.x, CAR_SPAWN.z).collided).toBe(false);
    expect(checkTrackCollision(240, 0).collided).toBe(false);
    expect(checkTrackCollision(240, 80).collided).toBe(false);
  });

  it('detects collision with straight AABB barriers (expanded by car radius = 5) and returns outward normal', () => {
    // Right straight wall: {280, 0, -160, 275, 2.5, 120} -> x in [270, 285]
    expect(isInsideAnyBox(271, 0)).toBeGreaterThanOrEqual(0);
    const rightHit = checkTrackCollision(271, 0);
    expect(rightHit).toMatchObject({ collided: true, type: 'box' });
    expect(rightHit.normalX).toBeLessThan(-0.9);
    expect(rightHit.penetration).toBeGreaterThan(0);

    // Left straight wall: {200, 0, -160, 205, 2.5, 125} -> x in [195, 210]
    const leftHit = checkTrackCollision(209, 0);
    expect(leftHit).toMatchObject({ collided: true, type: 'box' });
    expect(leftHit.normalX).toBeGreaterThan(0.9);
  });

  it('detects collision with curved annular barriers (expanded by carRadius = 6) and returns radial normal', () => {
    // North hairpin outer curve: center (80, 280), outerR=120, innerR=115, 0..PI
    // Approaching from inside track (radius ~112 -> z = 280 + 112 = 392) hits inner edge of outer wall -> normal points -Z
    const curveHit = checkTrackCollision(80, 392);
    expect(isInsideAnyCircle(80, 392)).toBeGreaterThanOrEqual(0);
    expect(curveHit).toMatchObject({ collided: true, type: 'curve' });
    expect(curveHit.normalZ).toBeLessThan(-0.9);
    expect(curveHit.penetration).toBeGreaterThan(0);

    // Center of north hairpin track (radius 80 between inner 45 and outer 115) is clear
    expect(checkTrackCollision(80, 360).collided).toBe(false);
  });

  it('handles wrap-around angle ranges across 0/360 degrees accurately', () => {
    // 270 deg to 450 deg (= 90 deg) covers right half (x > cx)
    expect(isWithinAngles(10, 0, 0, 0, 270, 450)).toBe(true); // 0 deg
    expect(isWithinAngles(0, 10, 0, 0, 270, 450)).toBe(true); // 90 deg
    expect(isWithinAngles(0, -10, 0, 0, 270, 450)).toBe(true); // 270 deg
    expect(isWithinAngles(-10, 0, 0, 0, 270, 450)).toBe(false); // 180 deg
  });
});
