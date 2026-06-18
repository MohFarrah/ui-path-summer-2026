/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_DEFAULT_SSE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
