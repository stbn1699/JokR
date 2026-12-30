import {describe, expect, it, vi} from "vitest";
import {createMemo} from "./memo.js";

describe("résultats gardés en mémoire", () => {
    it("ne calcule qu'une fois, même pour deux demandes en même temps, puis recalcule quand c'est périmé", async () => {
        let time = 0;
        const memo = createMemo<number>(10, 100, () => time);
        const compute = vi.fn(async () => 7);
        expect(await Promise.all([memo("a", compute), memo("a", compute)])).toEqual([7, 7]);
        expect(compute).toHaveBeenCalledTimes(1);
        time = 100;
        await memo("a", compute);
        expect(compute).toHaveBeenCalledTimes(2);
    });

    it("oublie le plus ancien quand c'est plein, et les calculs ratés", async () => {
        const memo = createMemo<number>(2, 1000);
        const a = vi.fn(async () => 1);
        await memo("a", a);
        await memo("b", async () => 2);
        await memo("c", async () => 3);
        await memo("a", a);
        expect(a).toHaveBeenCalledTimes(2);
        await expect(memo("d", async () => Promise.reject(new Error("base")))).rejects.toThrow("base");
        expect(await memo("d", async () => 4)).toBe(4);
    });
});
