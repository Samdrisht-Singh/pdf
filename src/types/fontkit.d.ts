declare module 'fontkit' {
  const fontkit: Record<string, unknown>;
  export default fontkit;
  export function create(buffer: Uint8Array): unknown;
}
