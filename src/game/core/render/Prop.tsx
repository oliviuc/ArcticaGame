"use client";

import { Clone } from "@react-three/drei";
import type { ThreeElements } from "@react-three/fiber";
import { getPropNode, useProps } from "./models";

type GroupProps = ThreeElements["group"];

interface PropProps extends Omit<GroupProps, "id"> {
    /** Node name in props.glb. */
    readonly id: string;
    readonly shadows?: boolean;
}

/** One static model from props.glb. Geometry and materials are shared, never copied. */
export function Prop({ id, shadows = true, ...group }: PropProps) {
    const { nodes } = useProps();
    return (
        <group {...group}>
            <Clone object={getPropNode(nodes, id)} castShadow={shadows} receiveShadow />
        </group>
    );
}
