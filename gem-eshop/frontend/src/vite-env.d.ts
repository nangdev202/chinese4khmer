/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Origin of the Express API, e.g. https://api.example.com. Leave empty to use the same origin. */
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
