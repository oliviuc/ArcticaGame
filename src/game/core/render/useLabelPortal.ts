import { useThree } from "@react-three/fiber";
import { useMemo, type RefObject } from "react";

/**
 * A fixed DOM parent for drei `<Html>` labels. Without one, Html first mounts into the
 * canvas's parent and moves once R3F connects its events, remounting every label (and
 * logging "synchronously unmount a root" errors in development).
 */
export function useLabelPortal(): RefObject<HTMLElement> {
    const canvas = useThree((s) => s.gl.domElement);
    return useMemo(() => {
        const parent = canvas.parentElement ?? canvas.ownerDocument.body;
        return { current: parent };
    }, [canvas]);
}
