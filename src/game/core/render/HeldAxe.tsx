"use client";

import { getAxeMesh } from "./axeModel";

/**
 * Where the axe sits in a character's right hand (`AnimatedCharacter`'s `rightHand`): the grip
 * in the fist, the handle pointing forward out of it, so the attack swing brings it down.
 */
const GRIP = { rotation: [Math.PI / 2, 0, 0] } as const;

/** An axe for a character's right hand. */
export function HeldAxe() {
    const { geometry, material } = getAxeMesh();
    return <mesh geometry={geometry} material={material} rotation={GRIP.rotation} castShadow />;
}
