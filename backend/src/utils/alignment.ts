/*
 * Alignements sur une grille de `cols` × `rows` cases rangées ligne par ligne (morpion, quatre en ligne).
 */

const DIRECTIONS = [[0, 1], [1, 0], [1, 1], [1, -1]] as const;

// Cases alignées avec `cell` (même signe), dans les 4 directions ; la première suite d'au moins `length` cases
export function alignedRun<T>(cells: readonly (T | null)[], cols: number, rows: number, cell: number, length: number): number[] | null {
    const mark = cells[cell];
    if (mark === null || mark === undefined) return null;
    const row = Math.floor(cell / cols), col = cell % cols;
    for (const [dr, dc] of DIRECTIONS) {
        const run = [cell];
        for (const sign of [1, -1]) {
            let r = row + dr * sign, c = col + dc * sign;
            while (r >= 0 && r < rows && c >= 0 && c < cols && cells[r * cols + c] === mark) {
                run.push(r * cols + c);
                r += dr * sign;
                c += dc * sign;
            }
        }
        if (run.length >= length) return run.sort((a, b) => a - b);
    }
    return null;
}

const cache = new Map<string, number[][]>();

// Toutes les suites de `length` cases de la grille (gardées en mémoire : les robots s'en servent sans cesse)
export function windowsOf(cols: number, rows: number, length: number): number[][] {
    const key = `${cols}x${rows}x${length}`;
    let windows = cache.get(key);
    if (!windows) {
        windows = [];
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                for (const [dr, dc] of DIRECTIONS) {
                    const endR = r + dr * (length - 1), endC = c + dc * (length - 1);
                    if (endR >= rows || endC >= cols || endC < 0) continue;
                    windows.push(Array.from({length}, (_, k) => (r + dr * k) * cols + c + dc * k));
                }
            }
        }
        cache.set(key, windows);
    }
    return windows;
}
