declare module "@echogarden/fvad-wasm" {
  export default function load(options: { locateFile: () => string }): Promise<{
    HEAP16: Int16Array;
    _malloc(n: number): number;
    _free(p: number): void;
    _fvad_new(): number;
    _fvad_set_sample_rate(v: number, r: number): number;
    _fvad_process(v: number, p: number, n: number): number;
    _fvad_reset(v: number): void;
    _fvad_free(v: number): void;
  }>;
}
declare module "*.wasm?url" {
  const url: string;
  export default url;
}
