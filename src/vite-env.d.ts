/// <reference types="vite/client" />

declare const __APP_BUILD_DATE__: string;
declare const __APP_BUILD_ID__: string;
declare const __APP_VERSION__: string;

declare module 'pdfjs-dist/build/pdf.worker.min.mjs?worker' {
  const PdfjsWorker: {
    new (options?: WorkerOptions): Worker;
  };
  export default PdfjsWorker;
}
