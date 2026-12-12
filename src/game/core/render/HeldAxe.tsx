"use client";

import { getAxeMesh } from "./axeModel";

/**
 * Where the axe sits in a character's right hand (`AnimatedCharacter`'s `rightHand`): the grip
 * in the fist and the handle carrying on along the arm (the bone's -x), the blade leading the
 * swing (-z), so the attack animation raises it overhead and brings it crashing down in front.
 */
const GRIP = { rotation: [Math.PI, 0, Math.PI / 2] } as const;

/**
 * The chop swing (`attack-melee-right`) strikes about 78% of the way through: started there,
 * each loop's strike lands as the simulation counts an axe hit (the chips fly, the tree shakes).
 */
export const CHOP_SWING_START = { "attack-melee-right": 0.78 } as const;

/** An axe for a character's right hand. */
export function HeldAxe() {
    const { geometry, material } = getAxeMesh();
    return <mesh geometry={geometry} material={material} rotation={GRIP.rotation} castShadow />;
}
