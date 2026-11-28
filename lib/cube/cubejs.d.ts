// Types for cubejs 1.3.2, checked against node_modules/cubejs/src/{cube,solve}.coffee.
declare module "cubejs" {
  interface CubeJSON {
    center: number[];
    cp: number[];
    co: number[];
    ep: number[];
    eo: number[];
  }

  class Cube {
    /** No argument: solved cube. With a state: clones it (state must include `center`). */
    constructor(state?: CubeJSON | Cube);
    center: number[];
    cp: number[];
    co: number[];
    ep: number[];
    eo: number[];
    init(state: CubeJSON | Cube): void;
    identity(): void;
    toJSON(): CubeJSON;
    asString(): string;
    clone(): Cube;
    randomize(): this;
    /** True also for whole-cube rotations of solved. */
    isSolved(): boolean;
    /** this = this · other (apply `other` after this). */
    multiply(other: CubeJSON | Cube): this;
    move(alg: string | number | number[]): this;
    /** Needs Cube.initSolver() first. Never returns "" (a solved cube gives an identity sequence). */
    solve(maxDepth?: number): string;

    static fromString(facelets: string): Cube;
    static random(): Cube;
    static inverse(alg: string): string;
    static inverse(alg: number[]): number[];
    static inverse(alg: number): number;
    static initSolver(): void;
    static scramble(): string;
  }

  export = Cube;
}
