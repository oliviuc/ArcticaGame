export interface FixedStepLoopOptions {
    readonly stepSeconds: number;
    /** Frame deltas are clamped to this, so a long pause can't trigger a burst of steps. */
    readonly maxFrameDelta: number;
    /** Hard cap on steps per `advance` call; leftover time is dropped. */
    readonly maxStepsPerFrame: number;
    readonly step: (dt: number) => void;
}

export interface FixedStepLoop {
    /** Feed real elapsed seconds; runs as many fixed steps as fit. Returns the number run. */
    advance(frameDelta: number): number;
    /** How far (0..1) real time is between the last step and the next. Used to interpolate. */
    readonly alpha: number;
}

/** The single scheduler that drives all gameplay at a fixed rate. */
export function createFixedStepLoop(options: FixedStepLoopOptions): FixedStepLoop {
    const { stepSeconds, maxFrameDelta, maxStepsPerFrame, step } = options;
    let accumulator = 0;

    return {
        advance(frameDelta) {
            const delta = Math.min(Math.max(frameDelta, 0), maxFrameDelta);
            accumulator += delta;
            let steps = 0;
            while (accumulator >= stepSeconds && steps < maxStepsPerFrame) {
                step(stepSeconds);
                accumulator -= stepSeconds;
                steps++;
            }
            if (steps === maxStepsPerFrame && accumulator >= stepSeconds) {
                accumulator %= stepSeconds;
            }
            return steps;
        },
        get alpha() {
            return accumulator / stepSeconds;
        },
    };
}
