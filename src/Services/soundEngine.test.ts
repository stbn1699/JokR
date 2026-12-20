import {afterEach, beforeEach, expect, it, vi} from "vitest";

// Contexte audio minimal : seuls l'état, l'horloge et la reprise comptent ici
class FakeContext {
    static all: FakeContext[] = [];
    state = "running";
    currentTime = 0;
    sampleRate = 10;
    destination = {};
    resume = vi.fn(async () => undefined);
    close = vi.fn(async () => undefined);

    constructor() {
        FakeContext.all.push(this);
    }

    private node() {
        const param = () => ({value: 0});
        const n = {gain: param(), threshold: param(), ratio: param(), attack: param(), release: param(), frequency: param(), connect: (to: unknown) => to};
        return n;
    }

    createGain = () => this.node();
    createDynamicsCompressor = () => this.node();
    createConvolver = () => this.node();
    createBiquadFilter = () => this.node();
    createBuffer = () => ({getChannelData: () => new Float32Array(22)});
}

let engine: typeof import("./soundEngine.ts");

beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    FakeContext.all = [];
    vi.stubGlobal("window", {AudioContext: FakeContext});
    vi.stubGlobal("document", {hidden: false});
    engine = await import("./soundEngine.ts");
    engine.audioBus(1);
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

it("relance un contexte interrompu par iOS", () => {
    const ctx = FakeContext.all[0]!;
    ctx.state = "interrupted";
    engine.wakeBus(1);
    expect(ctx.resume).toHaveBeenCalledOnce();
});

it("remplace au geste suivant un contexte dont l'horloge est figée", () => {
    engine.wakeBus(1);
    vi.advanceTimersByTime(500);
    engine.wakeBus(1);
    expect(FakeContext.all).toHaveLength(2);
    expect(FakeContext.all[0]!.close).toHaveBeenCalledOnce();
});

it("garde un contexte qui avance", () => {
    engine.wakeBus(1);
    FakeContext.all[0]!.currentTime = 0.4;
    vi.advanceTimersByTime(500);
    engine.wakeBus(1);
    expect(FakeContext.all).toHaveLength(1);
});

it("ne laisse attendre qu'un seul son pendant l'interruption", () => {
    const bus = engine.audioBus(1)!;
    FakeContext.all[0]!.state = "interrupted";
    expect([engine.canSchedule(bus), engine.canSchedule(bus)]).toEqual([true, false]);
    FakeContext.all[0]!.state = "running";
    expect(engine.canSchedule(bus)).toBe(true);
});
