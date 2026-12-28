import { VIDEO_FILE_EXTENSIONS } from "./video.ts";

// VS Code Material Icon Theme-inspired file and folder icons for T3 Code.
// Defines a shared SVG symbol sprite (24x24 viewBox) and filename/extension/folder resolvers.

const DOCUMENT_ICON_COLORS: Readonly<Record<string, string>> = {
  "t3-file-icon-pdf": "light-dark(#d52c36, #ef5350)",
  "t3-file-icon-word": "light-dark(#1a85d4, #42a5f5)",
  "t3-file-icon-spreadsheet": "light-dark(#2e7d32, #66bb6a)",
  "t3-file-icon-slides": "light-dark(#d47628, #ff7043)",
  "t3-file-icon-epub": "light-dark(#693acf, #ab47bc)",
};

const FOLDER_CLOSED_PATH =
  "M10 4H4c-1.11 0-2 .89-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z";
const FOLDER_OPEN_PATH =
  "M19 20H4a2 2 0 0 1-2-2V6c0-1.11.89-2 2-2h6l2 2h7a2 2 0 0 1 2 2H4v10l2.14-8h17.07l-2.28 8.5c-.23.87-1.01 1.5-1.93 1.5z";

interface MaterialFolderSpec {
  readonly key: string;
  readonly color: string;
  readonly badge?: string;
}

const MATERIAL_FOLDER_SPECS: ReadonlyArray<MaterialFolderSpec> = [
  { key: "default", color: "#90a4ae" },
  {
    key: "github",
    color: "#546e7a",
    badge: `<path fill="#cfd8dc" d="M17.5 11.2a5.5 5.5 0 0 0-1.74 10.72c.28.05.38-.12.38-.27v-.95c-1.53.33-1.85-.74-1.85-.74-.25-.64-.61-.81-.61-.81-.5-.34.04-.33.04-.33.55.04.84.57.84.57.49.84 1.29.6 1.6.46.05-.36.19-.6.35-.74-1.22-.14-2.5-.61-2.5-2.72 0-.6.21-1.09.56-1.48-.06-.14-.24-.7.05-1.46 0 0 .46-.15 1.51.56a5.26 5.26 0 0 1 2.75 0c1.05-.71 1.51-.56 1.51-.56.29.76.11 1.32.05 1.46.35.39.56.88.56 1.48 0 2.12-1.29 2.58-2.52 2.72.2.17.38.51.38 1.03v1.53c0 .15.1.32.38.27a5.5 5.5 0 0 0-1.73-10.72z"/>`,
  },
  {
    key: "vscode",
    color: "#0288d1",
    badge: `<path fill="#e1f5fe" d="M20.6 12.1 17.8 11l-4.2 3.8-2.2-1.7-1 .5v5.8l1 .5 2.2-1.7 4.2 3.8 2.8-1.1V12.1zm-2.8 6.4-2.5-2 2.5-2v4z"/>`,
  },
  {
    key: "git",
    color: "#e64a19",
    badge: `<path fill="#ffccbc" d="M21.6 16.3 17.7 12.4a.9.9 0 0 0-1.28 0l-.85.85 1.06 1.06a1.07 1.07 0 0 1 1.35 1.36l1.02 1.02a1.07 1.07 0 1 1-.64.6l-.96-.96v2.52a1.07 1.07 0 1 1-.88-.03v-2.55a1.07 1.07 0 0 1-.58-1.4l-1.04-1.04-2.75 2.75a.9.9 0 0 0 0 1.28l3.9 3.9a.9.9 0 0 0 1.28 0l3.9-3.9a.9.9 0 0 0 0-1.26z"/>`,
  },
  {
    key: "claude",
    color: "#d97757",
    badge: `<path fill="#fff3e0" d="M17.5 11.5h1v3.7l2.6-2.6.7.7-2.6 2.6h3.7v1h-3.7l2.6 2.6-.7.7-2.6-2.6v3.7h-1v-3.7l-2.6 2.6-.7-.7 2.6-2.6h-3.7v-1h3.7l-2.6-2.6.7-.7 2.6 2.6v-3.7z"/>`,
  },
  {
    key: "src",
    color: "#4caf50",
    badge: `<path fill="#e8f5e9" d="m14.8 19.6-3.3-3.1 3.3-3.1 1 1-2.2 2.1 2.2 2.1-1 1zm4.4 0-1-1 2.2-2.1-2.2-2.1 1-1 3.3 3.1-3.3 3.1zm-3.1 1.2 1.8-8.6 1.2.3-1.8 8.6-1.2-.3z"/>`,
  },
  {
    key: "dist",
    color: "#ef5350",
    badge: `<path fill="#ffebee" d="M19.5 14h-1.2v-1a1.5 1.5 0 0 0-1.5-1.5h-1.6a1.5 1.5 0 0 0-1.5 1.5v1h-1.2a1.5 1.5 0 0 0-1.5 1.5v5a1.5 1.5 0 0 0 1.5 1.5h7a1.5 1.5 0 0 0 1.5-1.5v-5a1.5 1.5 0 0 0-1.5-1.5zm-4.6-1a.3.3 0 0 1 .3-.3h1.6a.3.3 0 0 1 .3.3v1h-2.2v-1z"/>`,
  },
  {
    key: "docs",
    color: "#0288d1",
    badge: `<path fill="#e1f5fe" d="M13 11.5h5.2l2.8 2.8v7.2a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm4.5 1.2v2.3h2.3l-2.3-2.3zM14 16.5v1.2h5v-1.2h-5zm0 2.4v1.2h3.8v-1.2H14z"/>`,
  },
  {
    key: "node",
    color: "#8bc34a",
    badge: `<path fill="#f1f8e9" d="m17 11.3 4.8 2.75v5.5L17 22.3l-4.8-2.75v-5.5L17 11.3z"/>`,
  },
  {
    key: "public",
    color: "#03a9f4",
    badge: `<circle cx="17" cy="16.8" r="4.8" fill="none" stroke="#e1f5fe" stroke-width="1.3"/><ellipse cx="17" cy="16.8" rx="2.2" ry="4.8" fill="none" stroke="#e1f5fe" stroke-width="1.1"/><path stroke="#e1f5fe" stroke-width="1.1" d="M12.3 16.8h9.4M13.2 14.3h7.6M13.2 19.3h7.6"/>`,
  },
  {
    key: "scripts",
    color: "#546e7a",
    badge: `<path fill="#cfd8dc" d="M12.5 12h9a1 1 0 0 1 1 1v7.5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V13a1 1 0 0 1 1-1zm1.3 2.5-.8.8 1.9 1.7-1.9 1.7.8.8 2.7-2.5-2.7-2.5zm3.4 4.2v1h3.3v-1h-3.3z"/>`,
  },
  {
    key: "android",
    color: "#8bc34a",
    badge: `<path fill="#f1f8e9" d="m19.2 14.3.9-1.5-.7-.4-.9 1.5a4.6 4.6 0 0 0-3 0l-.9-1.5-.7.4.9 1.5a4.4 4.4 0 0 0-2.3 3.7h9a4.4 4.4 0 0 0-2.3-3.7zm-3.9 2a.6.6 0 1 1 0-1.2.6.6 0 0 1 0 1.2zm3.4 0a.6.6 0 1 1 0-1.2.6.6 0 0 1 0 1.2zM12.5 18.8h9v2.2a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-2.2z"/>`,
  },
  {
    key: "ios",
    color: "#78909c",
    badge: `<path fill="#eceff1" d="M14.5 11.8h5a1.2 1.2 0 0 1 1.2 1.2v7.6a1.2 1.2 0 0 1-1.2 1.2h-5a1.2 1.2 0 0 1-1.2-1.2V13a1.2 1.2 0 0 1 1.2-1.2zm2.5 8.8a.65.65 0 1 0 0-1.3.65.65 0 0 0 0 1.3z"/>`,
  },
  {
    key: "supabase",
    color: "#3ecf8e",
    badge: `<path fill="#e8fff5" d="M18 22.1c-.3.38-.92.17-.93-.31l-.1-4.9h4.14c.74 0 1.15.86.68 1.44L18 22.1z"/><path fill="#b9f6ca" d="M16.1 11.4c.3-.38.92-.17.93.31l.1 4.9h-4.14c-.74 0-1.15-.86-.68-1.44l3.79-3.77z"/>`,
  },
  {
    key: "app",
    color: "#ef5350",
    badge: `<path fill="#ffebee" d="M12.5 12.2h3.8V16h-3.8v-3.8zm5.2 0h3.8V16h-3.8v-3.8zm-5.2 5.2h3.8v3.8h-3.8v-3.8zm5.2 0h3.8v3.8h-3.8v-3.8z"/>`,
  },
  {
    key: "packages",
    color: "#7cb342",
    badge: `<path fill="#f1f8e9" d="m17 11.4 4.8 2.6v5.4L17 22l-4.8-2.6V14l4.8-2.6zm0 1.4L13.6 14.6 17 16.4l3.4-1.8L17 12.8z"/>`,
  },
  {
    key: "components",
    color: "#00acc1",
    badge: `<path fill="#e0f7fa" d="m17 11.5 2.4 2.4-2.4 2.4-2.4-2.4 2.4-2.4zm3.4 3.4 2.1 2.1-2.1 2.1-2.1-2.1 2.1-2.1zm-6.8 0 2.1 2.1-2.1 2.1-2.1-2.1 2.1-2.1zm3.4 3.4 2.4 2.4-2.4 2.4-2.4-2.4 2.4-2.4z"/>`,
  },
  {
    key: "hooks",
    color: "#26a69a",
    badge: `<path fill="none" stroke="#e0f2f1" stroke-width="1.8" stroke-linecap="round" d="M18.5 12.5a1.5 1.5 0 1 1 0 3v2.8a2.7 2.7 0 0 1-5.4 0v-.8"/>`,
  },
  {
    key: "routes",
    color: "#ff7043",
    badge: `<path fill="#fbe9e7" d="M12.5 12.2h9a1 1 0 0 1 1 1v7.6a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-7.6a1 1 0 0 1 1-1zm.5 2.5v5.6h8v-5.6h-8z"/>`,
  },
  {
    key: "assets",
    color: "#26a69a",
    badge: `<path fill="#e0f2f1" d="M12.5 12.5h9a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zm1.5 7h6.8l-2.1-2.8-1.6 2-1.1-1.3-2 2.1z"/><circle cx="15" cy="15.2" r="1" fill="#e0f2f1"/>`,
  },
  {
    key: "styles",
    color: "#42a5f5",
    badge: `<path fill="#e3f2fd" d="M17 11.8a5 5 0 1 0 0 10c.7 0 1.2-.5 1.2-1.1 0-.3-.1-.6-.3-.8-.2-.2-.3-.5-.3-.8 0-.6.5-1.1 1.1-1.1h1.3a2 2 0 0 0 2-2c0-2.4-2.2-4.2-5-4.2z"/>`,
  },
  {
    key: "test",
    color: "#009688",
    badge: `<path fill="#e0f2f1" d="M15 11.8h4v1.2h-.8v2.5l2.7 4.8a1.2 1.2 0 0 1-1 1.8h-5.8a1.2 1.2 0 0 1-1-1.8l2.7-4.8V13H15v-1.2z"/>`,
  },
  {
    key: "config",
    color: "#00acc1",
    badge: `<path fill="#e0f7fa" d="M19.8 17.5a3 3 0 0 0 0-1.4l1.2-1-.9-1.6-1.4.5a3 3 0 0 0-1.2-.7l-.3-1.5h-1.8l-.3 1.5a3 3 0 0 0-1.2.7l-1.4-.5-.9 1.6 1.2 1a3 3 0 0 0 0 1.4l-1.2 1 .9 1.6 1.4-.5c.4.3.8.5 1.2.7l.3 1.5h1.8l.3-1.5c.4-.2.8-.4 1.2-.7l1.4.5.9-1.6-1.2-1zm-3.5.7a1.4 1.4 0 1 1 0-2.8 1.4 1.4 0 0 1 0 2.8z"/>`,
  },
  {
    key: "utils",
    color: "#7cb342",
    badge: `<path fill="#f1f8e9" d="m20.8 19.6-3.7-3.7a2.8 2.8 0 0 0-3.7-3.4l1.6 1.6-1.3 1.3-1.6-1.6a2.8 2.8 0 0 0 3.4 3.7l3.7 3.7a.8.8 0 0 0 1.1 0l.5-.5a.8.8 0 0 0 0-1.1z"/>`,
  },
  {
    key: "server",
    color: "#ffa726",
    badge: `<path fill="#fff3e0" d="M12.5 12.2h9v2.8h-9v-2.8zm0 3.8h9v2.8h-9V16zm0 3.8h9v2.2h-9v-2.2z"/>`,
  },
  {
    key: "client",
    color: "#42a5f5",
    badge: `<path fill="#e3f2fd" d="M12.5 12.2h9a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-3.2l.8 1.6H14l.8-1.6h-2.3a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1z"/>`,
  },
  {
    key: "mobile",
    color: "#ab47bc",
    badge: `<path fill="#f3e5f5" d="M14.5 11.6h5a1.2 1.2 0 0 1 1.2 1.2v8a1.2 1.2 0 0 1-1.2 1.2h-5a1.2 1.2 0 0 1-1.2-1.2v-8a1.2 1.2 0 0 1 1.2-1.2zm2.5 9a.7.7 0 1 0 0-1.4.7.7 0 0 0 0 1.4z"/>`,
  },
  {
    key: "types",
    color: "#00acc1",
    badge: `<path fill="#e0f7fa" d="M12.5 12.2h9v9.6h-9v-9.6zm2 2v1.3h1.8V20h1.5v-4.5h1.8v-1.3h-5.1z"/>`,
  },
  {
    key: "database",
    color: "#ffb300",
    badge: `<path fill="#fff8e1" d="M17 11.8c-2.5 0-4.5.9-4.5 2v6.4c0 1.1 2 2 4.5 2s4.5-.9 4.5-2v-6.4c0-1.1-2-2-4.5-2zm0 3.2c-1.8 0-3.2-.5-3.4-1.2.2-.7 1.6-1.2 3.4-1.2s3.2.5 3.4 1.2c-.2.7-1.6 1.2-3.4 1.2z"/>`,
  },
  {
    key: "i18n",
    color: "#7e57c2",
    badge: `<path fill="#ede7f6" d="m14.8 19.6 1.5-3.8c-.7-.8-1.2-1.7-1.5-2.6h1.2c.2.6.6 1.3 1.1 1.8.6-.7 1-1.4 1.2-2.2h-4.6v-1h2.7v-.8h1.1v.8h2.7v1h-.9c-.3 1.1-.8 2.1-1.6 3l1.3 1.3-.6 1-1.4-1.4-1.4 2.9h-.7z"/>`,
  },
  {
    key: "workflows",
    color: "#5c6bc0",
    badge: `<path fill="#e8eaf6" d="M12.5 12.2h3.5v3.5h-3.5v-3.5zm5.5 0h3.5v3.5H18v-3.5zm-2.8 5.8h3.5v3.5h-3.5V18z"/>`,
  },
  {
    key: "store",
    color: "#7e57c2",
    badge: `<path fill="#ede7f6" d="m17 11.8 4.8 2.6L17 17l-4.8-2.6L17 11.8zm-4.8 4.4L17 18.8l4.8-2.6v1.4L17 20.2l-4.8-2.6v-1.4zm0 2.6L17 21.4l4.8-2.6v1.4L17 22.8l-4.8-2.6v-1.4z"/>`,
  },
  {
    key: "patches",
    color: "#ff8a65",
    badge: `<path fill="#fbe9e7" d="M16.2 12.5h1.6v3.7h3.7v1.6h-3.7v3.7h-1.6v-3.7h-3.7v-1.6h3.7v-3.7z"/>`,
  },
];

function renderFolderSymbols(): string {
  return MATERIAL_FOLDER_SPECS.map((spec) => {
    const badge = spec.badge ?? "";
    return [
      `  <symbol id="t3-folder-${spec.key}" viewBox="0 0 24 24"><path fill="${spec.color}" d="${FOLDER_CLOSED_PATH}"/>${badge}</symbol>`,
      `  <symbol id="t3-folder-${spec.key}-open" viewBox="0 0 24 24"><path fill="${spec.color}" d="${FOLDER_OPEN_PATH}"/>${badge}</symbol>`,
    ].join("\n");
  }).join("\n");
}

const FOLDER_NAME_TO_KEY: Readonly<Record<string, string>> = {
  ".github": "github",
  ".vscode": "vscode",
  ".vscode-test": "vscode",
  ".git": "git",
  ".claude": "claude",
  ".agents": "claude",
  src: "src",
  source: "src",
  sources: "src",
  dist: "dist",
  build: "dist",
  out: "dist",
  output: "dist",
  ".next": "dist",
  ".nuxt": "dist",
  ".output": "dist",
  target: "dist",
  docs: "docs",
  doc: "docs",
  documentation: "docs",
  node_modules: "node",
  public: "public",
  static: "public",
  www: "public",
  wwwroot: "public",
  scripts: "scripts",
  script: "scripts",
  bin: "scripts",
  android: "android",
  ios: "ios",
  macos: "ios",
  apple: "ios",
  supabase: "supabase",
  apps: "app",
  app: "app",
  packages: "packages",
  package: "packages",
  pkg: "packages",
  pkgs: "packages",
  lib: "packages",
  libs: "packages",
  components: "components",
  component: "components",
  ui: "components",
  hooks: "hooks",
  hook: "hooks",
  routes: "routes",
  route: "routes",
  pages: "routes",
  page: "routes",
  views: "routes",
  screens: "routes",
  features: "routes",
  assets: "assets",
  images: "assets",
  image: "assets",
  img: "assets",
  icons: "assets",
  media: "assets",
  fonts: "assets",
  styles: "styles",
  style: "styles",
  css: "styles",
  themes: "styles",
  theme: "styles",
  test: "test",
  tests: "test",
  __tests__: "test",
  spec: "test",
  specs: "test",
  e2e: "test",
  testing: "test",
  testkit: "test",
  fixtures: "test",
  config: "config",
  configs: "config",
  ".config": "config",
  settings: "config",
  utils: "utils",
  util: "utils",
  helpers: "utils",
  shared: "utils",
  common: "utils",
  server: "server",
  api: "server",
  backend: "server",
  client: "client",
  web: "client",
  frontend: "client",
  desktop: "client",
  mobile: "mobile",
  "mobile-nitro": "mobile",
  types: "types",
  typings: "types",
  contracts: "types",
  schemas: "types",
  db: "database",
  database: "database",
  migrations: "database",
  prisma: "database",
  sql: "database",
  i18n: "i18n",
  locales: "i18n",
  locale: "i18n",
  translations: "i18n",
  workflows: "workflows",
  workflow: "workflows",
  ci: "workflows",
  ".changeset": "workflows",
  state: "store",
  store: "store",
  stores: "store",
  redux: "store",
  patches: "patches",
  mocks: "patches",
  evals: "patches",
};

export function resolveMaterialFolderIcon(folderPath: string, expanded = false): string {
  const normalized = folderPath.replace(/\/+$/u, "");
  const slash = Math.max(normalized.lastIndexOf("/"), normalized.lastIndexOf("\\"));
  const base = (slash === -1 ? normalized : normalized.slice(slash + 1)).toLowerCase();
  const key = Object.hasOwn(FOLDER_NAME_TO_KEY, base) ? FOLDER_NAME_TO_KEY[base]! : "default";
  return expanded ? `t3-folder-${key}-open` : `t3-folder-${key}`;
}

export const T3_FILE_ICON_SPRITE = `
<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" aria-hidden="true">
${renderFolderSymbols()}
  <!-- Material Icon Theme-inspired file symbols (24x24) -->
  <symbol id="t3-mat-default" viewBox="0 0 24 24">
    <path fill="#90a4ae" d="M13 9h5.5L13 3.5V9M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4c0-1.11.89-2 2-2z"/>
  </symbol>
  <symbol id="t3-mat-env" viewBox="0 0 24 24">
    <path fill="#ecd53f" d="M7 3v10H5V3h2zm1 12H4v2h1v4h2v-4h1v-2zm5-12v4h-2V3h2zm1 6h-4v2h1v10h2V11h1V9zm5-6v12h-2V3h2zm1 14h-4v2h1v2h2v-2h1v-2z"/>
  </symbol>
  <symbol id="t3-mat-git" viewBox="0 0 24 24">
    <path fill="#e64a19" d="M21.62 11.11 12.89 2.38a1.29 1.29 0 0 0-1.83 0L9.25 4.19l2.3 2.3a1.53 1.53 0 0 1 1.94 1.95l2.22 2.22a1.54 1.54 0 1 1-.92.86l-2.07-2.07v5.45a1.54 1.54 0 1 1-1.26-.04V9.34a1.54 1.54 0 0 1-.84-2.02L8.35 5.05 2.38 11.02a1.29 1.29 0 0 0 0 1.83l8.73 8.73a1.29 1.29 0 0 0 1.83 0l8.68-8.68a1.29 1.29 0 0 0 0-1.79z"/>
  </symbol>
  <symbol id="t3-mat-oxc" viewBox="0 0 24 24">
    <path fill="#00bcd4" d="M12 2.5c-1.4 0-2.5 1.1-2.5 2.5 0 .7.3 1.3.7 1.8L5 12l5.2 5.2c-.4.5-.7 1.1-.7 1.8 0 1.4 1.1 2.5 2.5 2.5s2.5-1.1 2.5-2.5c0-.7-.3-1.3-.7-1.8L19 12l-5.2-5.2c.4-.5.7-1.1.7-1.8 0-1.4-1.1-2.5-2.5-2.5zm0 6.3L15.2 12 12 15.2 8.8 12 12 8.8z"/>
  </symbol>
  <symbol id="t3-mat-capacitor" viewBox="0 0 24 24">
    <path fill="#4fc3f7" d="M21.4 5.4 16 10.8l5.4 5.4-2.2 2.2-5.4-5.4-3.6 3.6-2.2-2.2 3.6-3.6-5.4-5.4 2.2-2.2 5.4 5.4 5.4-5.4 2.2 2.2zM2.6 18.6l5.4-5.4-5.4-5.4 2.2-2.2 5.4 5.4-5.4 5.4 5.4 5.4-2.2 2.2-5.4-5.4z"/>
  </symbol>
  <symbol id="t3-mat-claude" viewBox="0 0 24 24">
    <path fill="#d97757" d="M11.2 2h1.6v7.4l5.2-5.2 1.1 1.1-5.2 5.2H22v1.6h-7.4l5.2 5.2-1.1 1.1-5.2-5.2V22h-1.6v-7.4l-5.2 5.2-1.1-1.1 5.2-5.2H2v-1.6h7.4L4.2 5.3l1.1-1.1 5.2 5.2V2z"/>
  </symbol>
  <symbol id="t3-file-icon-agents" viewBox="0 0 24 24">
    <path fill="#7986cb" d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm-3.8 8.2a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6zm7.6 0a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6zm-6.8 5.2h6a3.5 3.5 0 0 1-6 0z"/>
  </symbol>
  <symbol id="t3-mat-json" viewBox="0 0 24 24">
    <path fill="#fbc02d" d="M8.5 3C6.6 3 5.5 4 5.5 5.8v3.1c0 1.2-.6 1.8-1.8 1.9v2.4c1.2.1 1.8.7 1.8 1.9v3.1C5.5 20 6.6 21 8.5 21H10v-2.2H8.9c-.7 0-1.1-.4-1.1-1.2v-2.9c0-1.4-.5-2.2-1.6-2.7 1.1-.5 1.6-1.3 1.6-2.7V6.4c0-.8.4-1.2 1.1-1.2H10V3H8.5zm7 0H14v2.2h1.1c.7 0 1.1.4 1.1 1.2v2.9c0 1.4.5 2.2 1.6 2.7-1.1.5-1.6 1.3-1.6 2.7v2.9c0 .8-.4 1.2-1.1 1.2H14V21h1.5c1.9 0 3-1 3-2.8v-3.1c0-1.2.6-1.8 1.8-1.9v-2.4c-1.2-.1-1.8-.7-1.8-1.9V5.8C18.5 4 17.4 3 15.5 3z"/>
  </symbol>
  <symbol id="t3-mat-html" viewBox="0 0 24 24">
    <path fill="#e44d26" d="M3.5 3 5 19.2 12 21l7-1.8L20.5 3h-17zm13.4 5.2H9.4l.2 2.4h7.1l-.6 6.2-4.1 1.1-4.1-1.1-.3-3.2h2.2l.2 1.6 2 .5 2-.5.2-2.4H7.6L7 6h10l-.1 2.2z"/>
  </symbol>
  <symbol id="t3-mat-nodejs" viewBox="0 0 24 24">
    <path fill="#8bc34a" d="M12 2 3.5 6.9v9.8L12 21.6l8.5-4.9V6.9L12 2zm0 2.3 6.5 3.75v7.5L12 19.3l-6.5-3.75v-7.5L12 4.3z"/>
    <path fill="#8bc34a" d="M11 8.5v5.3c0 1-.6 1.6-1.8 1.6-.9 0-1.6-.4-1.9-1.1l1.1-.6c.2.4.4.6.8.6.4 0 .6-.2.6-.7V8.5H11zm4.6 1.3c-.6-.3-1.3-.3-1.7.1-.3.3-.2.8.4 1l.9.3c1.2.4 1.7 1.1 1.7 2 0 1.4-1.1 2.2-2.6 2.2-1.2 0-2.1-.5-2.5-1.4l1.1-.6c.3.5.7.8 1.4.8.7 0 1.1-.3 1.1-.8 0-.4-.3-.6-1-.8l-.8-.3c-1.1-.4-1.6-1-1.6-1.9 0-1.2 1-2 2.4-2 1 0 1.8.4 2.2 1.1l-1 .7z"/>
  </symbol>
  <symbol id="t3-mat-readme" viewBox="0 0 24 24">
    <path fill="#42a5f5" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>
  </symbol>
  <symbol id="t3-mat-tsconfig" viewBox="0 0 24 24">
    <path fill="#607d8b" d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm7 1.5V9h5.5L13 3.5z"/>
    <rect x="8.5" y="11" width="12.5" height="9.5" rx="1.5" fill="#0288d1"/>
    <path fill="#ffffff" d="M10.4 14.1h4.1v1.1h-1.4v4h-1.3v-4h-1.4v-1.1zm6.8-.1c.8 0 1.4.3 1.8.8l-.9.7c-.2-.3-.5-.4-.9-.4-.4 0-.7.2-.7.4 0 .3.2.4.9.6 1 .2 1.6.7 1.6 1.6 0 1-.8 1.6-2 1.6-.9 0-1.7-.3-2.1-1l.9-.7c.3.4.7.6 1.2.6.5 0 .8-.2.8-.5 0-.3-.2-.5-1-.6-1-.2-1.5-.7-1.5-1.5 0-1 .8-1.6 1.9-1.6z"/>
  </symbol>
  <symbol id="t3-mat-vercel" viewBox="0 0 24 24">
    <path style="fill: light-dark(#263238, #eceff1)" d="M12 3.5 22 20.5H2L12 3.5z"/>
  </symbol>
  <symbol id="t3-mat-vite" viewBox="0 0 24 24">
    <path fill="#ab47bc" d="M13.6 2 5 13.5h6.2L9.4 22 19 10.5h-6.2L13.6 2z"/>
    <path fill="#ffca28" d="M13.6 2 9.4 11h4.2l-1.5 5.5L19 10.5h-5.8L13.6 2z" opacity=".85"/>
  </symbol>
  <symbol id="t3-file-icon-vitest" viewBox="0 0 24 24">
    <path fill="#66bb6a" d="M3 5.5 11.4 20a1 1 0 0 0 1.7 0L21 5.5a.8.8 0 0 0-.7-1.2h-4.6L12 11 8.3 4.3H3.7a.8.8 0 0 0-.7 1.2z"/>
    <path fill="#ffd54f" d="M15.2 2.5 10.5 11h3.3l-1.6 5.5L19 8.5h-3.6l-.2-6z"/>
  </symbol>
  <symbol id="t3-mat-typescript" viewBox="0 0 24 24">
    <rect x="2.5" y="2.5" width="19" height="19" rx="2.5" fill="#0288d1"/>
    <path fill="#ffffff" d="M6.2 10.6h6.4v1.7h-2.3v6.2H8.5v-6.2H6.2v-1.7zm10.4-.1c1.3 0 2.2.4 2.8 1.2l-1.3 1c-.4-.4-.9-.7-1.5-.7-.7 0-1.1.3-1.1.7 0 .4.3.7 1.4.9 1.6.4 2.5 1 2.5 2.4 0 1.5-1.2 2.6-3.1 2.6-1.5 0-2.6-.5-3.3-1.5l1.3-1c.5.6 1.1 1 1.9 1 .8 0 1.3-.3 1.3-.8 0-.5-.4-.7-1.5-1-1.6-.4-2.4-1-2.4-2.4 0-1.4 1.2-2.4 2.9-2.4z"/>
  </symbol>
  <symbol id="t3-mat-react" viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="2.1" fill="#00bcd4"/>
    <g fill="none" stroke="#00bcd4" stroke-width="1.35">
      <ellipse cx="12" cy="12" rx="9.5" ry="3.8"/>
      <ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(60 12 12)"/>
      <ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(120 12 12)"/>
    </g>
  </symbol>
  <symbol id="t3-mat-javascript" viewBox="0 0 24 24">
    <rect x="2.5" y="2.5" width="19" height="19" rx="2.5" fill="#ffca28"/>
    <path fill="#263238" d="M11.7 10.6v5.2c0 1.8-1 2.8-2.8 2.8-1.4 0-2.3-.6-2.8-1.6l1.4-.8c.3.5.7.9 1.3.9.7 0 1.1-.4 1.1-1.4v-5.1h1.8zm4.8-.1c1.3 0 2.2.4 2.8 1.2l-1.3 1c-.4-.4-.9-.7-1.5-.7-.7 0-1.1.3-1.1.7 0 .4.3.7 1.4.9 1.6.4 2.5 1 2.5 2.4 0 1.5-1.2 2.6-3.1 2.6-1.5 0-2.6-.5-3.3-1.5l1.3-1c.5.6 1.1 1 1.9 1 .8 0 1.3-.3 1.3-.8 0-.5-.4-.7-1.5-1-1.6-.4-2.4-1-2.4-2.4 0-1.4 1.2-2.4 2.9-2.4z"/>
  </symbol>
  <symbol id="t3-file-icon-typescript-test" viewBox="0 0 24 24">
    <path fill="#00acc1" d="M7 2.5h10v2h-1.5v4.8l4.4 7.7a2.5 2.5 0 0 1-2.2 3.7H6.3a2.5 2.5 0 0 1-2.2-3.7l4.4-7.7V4.5H7v-2zm3.5 2v5.3L6.4 17a.6.6 0 0 0 .5.9h10.2a.6.6 0 0 0 .5-.9l-4.1-7.2V4.5h-3z"/>
  </symbol>
  <symbol id="t3-file-icon-javascript-test" viewBox="0 0 24 24">
    <path fill="#ffb300" d="M7 2.5h10v2h-1.5v4.8l4.4 7.7a2.5 2.5 0 0 1-2.2 3.7H6.3a2.5 2.5 0 0 1-2.2-3.7l4.4-7.7V4.5H7v-2zm3.5 2v5.3L6.4 17a.6.6 0 0 0 .5.9h10.2a.6.6 0 0 0 .5-.9l-4.1-7.2V4.5h-3z"/>
  </symbol>
  <symbol id="t3-mat-css" viewBox="0 0 24 24">
    <path fill="#42a5f5" d="M3.5 3 5 19.2 12 21l7-1.8L20.5 3h-17zm13.3 5.2-1.1 8.4-3.7 1.1-3.7-1.1-.2-2.6h2.1l.1 1.2 1.7.5 1.8-.5.3-2.4H8.2l-.2-2h6.3l.2-1.8H7.3L7 6.2h10l-.2 2z"/>
  </symbol>
  <symbol id="t3-mat-sass" viewBox="0 0 24 24">
    <path fill="#ec407a" d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm1.8 11.7c-.8.7-1.9 1.1-3 1.1-1.3 0-2.3-.5-2.7-1.5l1.4-.8c.2.6.7.9 1.4.9.7 0 1.4-.3 1.8-.8.5-.6.4-1.3-.3-1.7-.7-.4-1.8-.6-2.7-1.2-1.2-.7-1.5-2-.7-3.1.8-1.1 2.3-1.6 3.7-1.3 1.1.2 1.9.9 2.2 1.8l-1.4.7c-.2-.5-.6-.8-1.2-.9-.7-.1-1.4.1-1.8.6-.4.5-.2 1.1.5 1.5.8.4 1.8.6 2.7 1.2 1.2.8 1.4 2.4.1 3.5z"/>
  </symbol>
  <symbol id="t3-mat-markdown" viewBox="0 0 24 24">
    <path fill="#42a5f5" d="M3 5.5h18A1.5 1.5 0 0 1 22.5 7v10a1.5 1.5 0 0 1-1.5 1.5H3A1.5 1.5 0 0 1 1.5 17V7A1.5 1.5 0 0 1 3 5.5zm2 3v7h2v-4l2.2 2.8L11.4 11.5v4h2v-7h-2L9.2 11.3 7 8.5H5zm11.5 0v4h-2l3 3.2 3-3.2h-2v-4h-2z"/>
  </symbol>
  <symbol id="t3-mat-yaml" viewBox="0 0 24 24">
    <path fill="#ef5350" d="M5 4h2.5l3.2 5.4L13.9 4h2.5l-4.5 7.4V20h-2.4v-8.6L5 4zm11.2 8.5h3.8v2h-3.8v-2zm0 3.5h3.8v2h-3.8v-2z"/>
  </symbol>
  <symbol id="t3-mat-svg" viewBox="0 0 24 24">
    <path fill="#ffb300" d="M12 2.5 15 6h-2v3.5l2.5-2.5 1.4 1.4-2.5 2.5H18v-2l3.5 3-3.5 3v-2h-3.6l2.5 2.5-1.4 1.4-2.5-2.5V18h2l-3 3.5-3-3.5h2v-3.6l-2.5 2.5-1.4-1.4 2.5-2.5H6v2L2.5 12 6 9v2h3.5L7 8.5 8.4 7.1l2.5 2.5V6H9l3-3.5z"/>
  </symbol>
  <symbol id="t3-mat-image" viewBox="0 0 24 24">
    <path fill="#26a69a" d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm0 13.5h14l-4.2-5.6-3.3 4.2-2.3-2.8L5 17.5z"/>
    <circle cx="8.5" cy="9" r="1.7" fill="#e0f2f1"/>
  </symbol>
  <symbol id="t3-mat-audio" viewBox="0 0 24 24">
    <path fill="#ef5350" d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z"/>
  </symbol>
  <symbol id="t3-mat-archive" viewBox="0 0 24 24">
    <path fill="#afb42b" d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm7 2v2h2V6h-2zm0 2H9v2h2V8zm0 2v2h2v-2h-2zm0 2H9v2h2v-2zm-1 3v3h4v-3h-4z"/>
  </symbol>
  <symbol id="t3-mat-shell" viewBox="0 0 24 24">
    <path fill="#4db6ac" d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm3.2 4.3-1.4 1.4 3.3 3.3-3.3 3.3 1.4 1.4L11.9 13 7.2 8.3zM12 16h6v-2h-6v2z"/>
  </symbol>
  <symbol id="t3-mat-docker" viewBox="0 0 24 24">
    <path fill="#00acc1" d="M13 6h2.2v2H13V6zm-3 0h2.2v2H10V6zm3 3h2.2v2H13V9zm-3 0h2.2v2H10V9zm-3 0h2.2v2H7V9zm9 0h2.2v2H16V9zm-13 3h16.5c.8 0 1.6-.3 2.1-.9.3.8.2 1.9-.4 2.7-.5.7-1.4 1.1-2.2 1.1-.8 2.9-3.4 5.1-7.4 5.1-4.8 0-8.6-3-8.6-8z"/>
  </symbol>
  <symbol id="t3-mat-python" viewBox="0 0 24 24">
    <path fill="#3b82f6" d="M11.9 2C7.8 2 8 3.8 8 3.8v1.9h4v.6H6.3S3.5 6 3.5 10.2c0 4.1 2.4 4 2.4 4h1.4v-2s-.1-2.4 2.4-2.4h4.1s2.3 0 2.3-2.2V4.1S16.4 2 11.9 2zM9.7 3.3a.8.8 0 1 1 0 1.6.8.8 0 0 1 0-1.6z"/>
    <path fill="#ffd54f" d="M12.1 22c4.1 0 3.9-1.8 3.9-1.8v-1.9h-4v-.6h5.7s2.8.3 2.8-3.9c0-4.1-2.4-4-2.4-4h-1.4v2s.1 2.4-2.4 2.4h-4.1s-2.3 0-2.3 2.2v3.5S7.6 22 12.1 22zm2.2-1.3a.8.8 0 1 1 0-1.6.8.8 0 0 1 0 1.6z"/>
  </symbol>
  <symbol id="t3-mat-rust" viewBox="0 0 24 24">
    <path fill="#ff7043" d="M12 2.8 13.7 4.4l2.3-.5.8 2.2 2.3.5-.2 2.3 1.9 1.4-1.2 2 1.2 2-1.9 1.4.2 2.3-2.3.5-.8 2.2-2.3-.5-1.7 1.6-1.7-1.6-2.3.5-.8-2.2-2.3-.5.2-2.3-1.9-1.4 1.2-2-1.2-2 1.9-1.4-.2-2.3 2.3-.5.8-2.2 2.3.5L12 2.8zm0 4.7a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z"/>
  </symbol>
  <symbol id="t3-mat-go" viewBox="0 0 24 24">
    <path fill="#00acc1" d="M3 10.2h4v1.5H3v-1.5zm-1 2.6h4.5v1.5H2v-1.5zm1.5 2.6h3.5v1.5H3.5v-1.5zM13.5 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zm0 2.2a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6zm6.5-2.2a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6z"/>
  </symbol>
  <symbol id="t3-mat-swift" viewBox="0 0 24 24">
    <path fill="#ff7043" d="M20.3 16.5c1.3-3.1.3-7.5-3.4-10.8 1.5 2.4 1.9 5.2.9 7.4-2.5-2.1-5.8-4.8-8.8-7.6 1.5 2.5 3.6 5.1 5.7 7-2.6-1.4-5.7-3.6-8.4-6.4 1.6 2.8 4.2 5.9 7.2 8-2.5.8-5.5.4-8.5-1.4 2.7 3.7 7.6 5.9 12.1 4.4 1.3.8 2.7 1.3 3.9 1.4.4-1-.1-1.5-.7-2z"/>
  </symbol>
  <symbol id="t3-mat-c" viewBox="0 0 24 24">
    <path fill="#42a5f5" d="M12 2 3.5 6.9v9.8L12 21.6l8.5-4.9V6.9L12 2zm3.8 12.7A4.8 4.8 0 1 1 15.8 9l-1.9 1.1a2.6 2.6 0 1 0 0 3.5l1.9 1.1z"/>
  </symbol>
  <symbol id="t3-mat-cpp" viewBox="0 0 24 24">
    <path fill="#0288d1" d="M12 2 3.5 6.9v9.8L12 21.6l8.5-4.9V6.9L12 2zm2.5 12.7a4.6 4.6 0 1 1 0-5.4l-1.8 1a2.5 2.5 0 1 0 0 3.4l1.8 1zm2.5-3.4h1v1h1v1h-1v1h-1v-1h-1v-1h1v-1z"/>
  </symbol>
  <symbol id="t3-mat-ruby" viewBox="0 0 24 24">
    <path fill="#e53935" d="M6.5 4h11L21 9.5 12 20 3 9.5 6.5 4zm1.4 2L5.6 9.5 12 17l6.4-7.5L16.1 6H7.9z"/>
  </symbol>
  <symbol id="t3-mat-sql" viewBox="0 0 24 24">
    <path fill="#ffca28" d="M12 3C7.6 3 4 4.6 4 6.5v11C4 19.4 7.6 21 12 21s8-1.6 8-3.5v-11C20 4.6 16.4 3 12 3zm0 2c3.3 0 6 1 6 1.5S15.3 8 12 8 6 7 6 6.5 8.7 5 12 5zm0 14c-3.3 0-6-1-6-1.5v-2.2c1.5.8 3.6 1.2 6 1.2s4.5-.4 6-1.2v2.2c0 .5-2.7 1.5-6 1.5zm0-4.5c-3.3 0-6-1-6-1.5v-2.2c1.5.8 3.6 1.2 6 1.2s4.5-.4 6-1.2V13c0 .5-2.7 1.5-6 1.5z"/>
  </symbol>
  <symbol id="t3-mat-graphql" viewBox="0 0 24 24">
    <path fill="none" stroke="#ec407a" stroke-width="1.5" d="M12 3.2 19.6 7.6v8.8L12 20.8l-7.6-4.4V7.6L12 3.2zM12 3.2 19.6 16.4H4.4L12 3.2z"/>
    <g fill="#ec407a">
      <circle cx="12" cy="3.2" r="1.7"/><circle cx="19.6" cy="7.6" r="1.7"/><circle cx="19.6" cy="16.4" r="1.7"/>
      <circle cx="12" cy="20.8" r="1.7"/><circle cx="4.4" cy="16.4" r="1.7"/><circle cx="4.4" cy="7.6" r="1.7"/>
    </g>
  </symbol>
  <symbol id="t3-mat-vue" viewBox="0 0 24 24">
    <path fill="#41b883" d="M2 4h4.2L12 14 17.8 4H22L12 21 2 4z"/>
    <path fill="#35495e" d="M6.2 4h3.5L12 8.2 14.3 4h3.5L12 14 6.2 4z"/>
  </symbol>
  <symbol id="t3-mat-svelte" viewBox="0 0 24 24">
    <path fill="#ff5722" d="M18.3 5.2c-1.8-2.6-5.4-3.3-8-1.5L6.2 6.5a5.2 5.2 0 0 0-2 6.2c.2.5.4 1 .8 1.4a5.1 5.1 0 0 0-.6 5.2c1.5 2.7 5 3.6 7.7 2l4.1-2.8a5.2 5.2 0 0 0 2-6.2 4.8 4.8 0 0 0-.8-1.4 5.1 5.1 0 0 0 .9-5.7z"/>
  </symbol>
  <symbol id="t3-mat-astro" viewBox="0 0 24 24">
    <path fill="#ff5722" d="M12 2.5 5.2 19h3.4l1.3-3.2h4.2L15.4 19h3.4L12 2.5zm0 6.2 1.3 3.8h-2.6L12 8.7z"/>
    <path fill="#ab47bc" d="M9.5 18.8c.5 1.8 1.5 2.8 2.5 3.2 1-.4 2-1.4 2.5-3.2-1.5.7-3.5.7-5 0z"/>
  </symbol>
  <symbol id="t3-mat-tailwind" viewBox="0 0 24 24">
    <path fill="#38bdf8" d="M12 6c-2.7 0-4.3 1.3-5 4 1-1.3 2.2-1.8 3.5-1.5.8.2 1.3.7 1.9 1.4 1 1 2.1 2.1 4.6 2.1 2.7 0 4.3-1.3 5-4-1 1.3-2.2 1.8-3.5 1.5-.8-.2-1.3-.7-1.9-1.4C15.6 7.1 14.5 6 12 6zM7 12c-2.7 0-4.3 1.3-5 4 1-1.3 2.2-1.8 3.5-1.5.8.2 1.3.7 1.9 1.4 1 1 2.1 2.1 4.6 2.1 2.7 0 4.3-1.3 5-4-1 1.3-2.2 1.8-3.5 1.5-.8-.2-1.3-.7-1.9-1.4C10.6 13.1 9.5 12 7 12z"/>
  </symbol>
  <symbol id="t3-mat-eslint" viewBox="0 0 24 24">
    <path fill="#7986cb" d="M12 2 3.5 6.9v9.8L12 21.6l8.5-4.9V6.9L12 2zm0 5.3 4.2 2.4v4.8L12 16.9l-4.2-2.4V9.7L12 7.3z"/>
  </symbol>
  <symbol id="t3-mat-prettier" viewBox="0 0 24 24">
    <path fill="#26a69a" d="M4 5h10v2H4V5zm0 4h14v2H4V9zm0 4h11v2H4v-2zm0 4h7v2H4v-2z"/>
    <path fill="#ffca28" d="M16 5h4v2h-4V5zm-3 12h7v2h-7v-2z"/>
  </symbol>
  <symbol id="t3-mat-lock" viewBox="0 0 24 24">
    <path fill="#ffd54f" d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm-3 8V7a3 3 0 0 1 6 0v3H9z"/>
  </symbol>
  <symbol id="t3-mat-license" viewBox="0 0 24 24">
    <path fill="#ffca28" d="M12 2a6 6 0 0 0-4 10.46V22l4-2 4 2v-9.54A6 6 0 0 0 12 2zm0 8.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/>
  </symbol>
  <symbol id="t3-mat-yarn" viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="9.5" fill="#2c8ebb"/>
    <path fill="#ffffff" d="M15.8 14.9c-.8.4-1.8.6-2.8.6-1.9 0-3.3-1-3.3-2.5 0-1.1.7-2 1.8-2.4-.5-.9-.4-2.1.4-2.9.6-.6 1.5-.9 2.3-.7.2.8-.2 1.7-.9 2.2 1.2.4 2.1 1.4 2.3 2.7.2 1.2-.2 2.4-1 3.2.5-.1 1-.3 1.4-.6l-.2.4z"/>
  </symbol>
  <symbol id="t3-mat-bun" viewBox="0 0 24 24">
    <ellipse cx="12" cy="13" rx="9" ry="7.2" fill="#fbf0df"/>
    <circle cx="9.2" cy="12.5" r="1.2" fill="#263238"/>
    <circle cx="14.8" cy="12.5" r="1.2" fill="#263238"/>
    <circle cx="7" cy="14.2" r="1.1" fill="#f48fb1"/>
    <circle cx="17" cy="14.2" r="1.1" fill="#f48fb1"/>
  </symbol>
  <symbol id="t3-file-icon-video" viewBox="0 0 24 24">
    <path fill="#ff9800" d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm6 5v6l5-3-5-3z"/>
  </symbol>
  <symbol id="t3-tree-icon-loading" viewBox="0 0 24 24">
    <path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M21 12a9 9 0 1 1-6.219-8.56" />
  </symbol>
  <symbol id="t3-file-icon-diff" viewBox="0 0 24 24">
    <path fill="none" style="stroke: light-dark(#2e7d32, #66bb6a)" stroke-width="2.2" stroke-linecap="round" d="M12 4v10M7 9h10M7 19h10" />
  </symbol>
  <symbol id="t3-file-icon-xml" viewBox="0 0 24 24">
    <path fill="none" style="stroke: light-dark(#558b2f, #8bc34a)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="m18 16 4-4-4-4M6 8l-4 4 4 4M14.5 4l-5 16" />
  </symbol>
  <symbol id="t3-file-icon-pdf" viewBox="0 0 24 24">
    <g fill="none" style="stroke: var(--document-icon-stroke, ${DOCUMENT_ICON_COLORS["t3-file-icon-pdf"]})" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" />
      <path d="M14 2v5a1 1 0 0 0 1 1h5M11 18h2M12 12v6M9 13v-.5a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 .5.5v.5" />
    </g>
  </symbol>
  <symbol id="t3-file-icon-word" viewBox="0 0 24 24">
    <g fill="none" style="stroke: var(--document-icon-stroke, ${DOCUMENT_ICON_COLORS["t3-file-icon-word"]})" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" />
      <path d="M14 2v5a1 1 0 0 0 1 1h5M10 9H8M16 13H8M16 17H8" />
    </g>
  </symbol>
  <symbol id="t3-file-icon-spreadsheet" viewBox="0 0 24 24">
    <g fill="none" style="stroke: var(--document-icon-stroke, ${DOCUMENT_ICON_COLORS["t3-file-icon-spreadsheet"]})" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" />
      <path d="M14 2v5a1 1 0 0 0 1 1h5M8 13h2M14 13h2M8 17h2M14 17h2" />
    </g>
  </symbol>
  <symbol id="t3-file-icon-slides" viewBox="0 0 24 24">
    <g fill="none" style="stroke: var(--document-icon-stroke, ${DOCUMENT_ICON_COLORS["t3-file-icon-slides"]})" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M2 3h20M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3m4 18 5-5 5 5" />
    </g>
  </symbol>
  <symbol id="t3-file-icon-epub" viewBox="0 0 24 24">
    <g fill="none" style="stroke: var(--document-icon-stroke, ${DOCUMENT_ICON_COLORS["t3-file-icon-epub"]})" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" />
    </g>
  </symbol>
  <symbol id="t3-file-icon-dart" viewBox="0 0 24 24">
    <path fill="#00acc1" d="M4.1 4.1S9.16 1.58 11.68.32a3.08 3.08 0 0 1 1.48-.32c.77.05 1.68.79 1.68.79L24 9.95v9.79h-4.26V24H9.79l-9-9C.3 14.5 0 13.8 0 13.1c0-.32.18-.82.32-1.1L4.1 4.1z"/>
  </symbol>
  <symbol id="t3-file-icon-haskell" viewBox="0 0 24 24">
    <path fill="#ab47bc" d="M0 3.535L5.647 12 0 20.465h4.235L9.883 12 4.235 3.535zm5.647 0L11.294 12l-5.647 8.465h4.235l3.53-5.29 3.53 5.29h4.234L9.883 3.535zm8.941 4.938l1.883 2.822H24V8.473zm2.824 4.232l1.882 2.822H24v-2.822z" />
  </symbol>
  <symbol id="t3-file-icon-java" viewBox="0 0 24 24">
    <path fill="#ef5350" d="M8.8 18.8s-.9.5.6.7c1.9.2 2.9.2 5-.2 0 0 .5.3 1.3.7-4.7 2-10.6-.1-6.9-1.2zm-.6-2.7s-1 .7.5.9c2 .2 3.6.2 6.4-.3 0 0 .4.4 1 .6-5.6 1.6-11.8.1-7.9-1.2zM13.5 11c1.2 1.4-.3 2.6-.3 2.6s3-1.5 1.6-3.5c-1.3-1.8-2.3-2.7 3.1-5.8 0 0-8.4 2.1-4.4 6.7zm5.2 9.4s.7.6-.7 1c-2.7.8-11.2 1.1-13.5 0-.8-.4.7-.9 1.2-1 .5-.1.8-.1.8-.1-.9-.6-5.8 1.3-2.5 1.8 9 1.5 16.5-.7 14.7-1.7z"/>
  </symbol>
  <symbol id="t3-file-icon-lua" viewBox="0 0 24 24">
    <circle cx="11.5" cy="12.5" r="8" fill="#42a5f5"/>
    <circle cx="14.5" cy="9.5" r="2.2" fill="#ffffff"/>
    <circle cx="19.5" cy="4.5" r="2.2" fill="#42a5f5"/>
  </symbol>
  <symbol id="t3-file-icon-php" viewBox="0 0 24 24">
    <ellipse cx="12" cy="12" rx="10.5" ry="6.2" fill="#7986cb"/>
    <path fill="#ffffff" d="M6.8 10h2.1c1 0 1.6.6 1.4 1.6-.2 1.1-1 1.7-2.1 1.7H7.3l-.3 1.5H5.7L6.8 10zm1.2 2.3c.5 0 .9-.3 1-.7.1-.4-.1-.6-.6-.6h-.6l-.3 1.3h.5zm3.1-3.3h1.3l-.4 1.9h.9c1 0 1.4.5 1.2 1.4l-.5 2.5h-1.3l.4-2.1c.1-.5 0-.7-.5-.7h-.7l-.6 2.8h-1.3l1.5-5.8zm4.7 1h2.1c1 0 1.6.6 1.4 1.6-.2 1.1-1 1.7-2.1 1.7h-.9l-.3 1.5h-1.3l1.1-4.8zm1.2 2.3c.5 0 .9-.3 1-.7.1-.4-.1-.6-.6-.6h-.6l-.3 1.3h.5z"/>
  </symbol>
  <symbol id="t3-file-icon-powershell" viewBox="0 0 24 24">
    <path fill="#42a5f5" d="M23.18 2.97c.57 0 .92.46.79 1.04l-3.66 15.98c-.13.57-.7 1.04-1.26 1.04H.82c-.57 0-.92-.46-.79-1.04L3.69 4.01c.13-.57.7-1.04 1.26-1.04h18.23zm-14.06 2.16-1.47 1.46 4.66 4.96-7.42 5.37 1.25 1.72 8.23-5.91c.6-.44.68-1.15.1-1.76L9.12 5.13zm2.3 11.6h4.43v1.85h-4.43v-1.85z" />
  </symbol>
  <symbol id="t3-file-icon-r" viewBox="0 0 24 24">
    <path fill="#42a5f5" d="M12 3C6.5 3 2 6 2 9.8c0 3.2 3.4 6 8 6.7v-2.6c-2.6-.7-4.4-2.2-4.4-4 0-2.5 3.4-4.5 7.6-4.5 4.2 0 7.2 1.4 7.2 4.5 0 1.6-.8 2.8-2.2 3.5l1.3 2.1C21.1 14.3 22 12.2 22 9.8 22 6 17.5 3 12 3zm-1.5 4.5V20h3.3v-4.5h1l2.4 4.5H21l-2.8-4.8c1.6-.6 2.5-1.8 2.5-3.6 0-2.9-2.5-4.1-6-4.1h-4.2zm3.3 2.5h1.5c1.1 0 1.7.5 1.7 1.5s-.6 1.5-1.7 1.5h-1.5V10z" />
  </symbol>
  <symbol id="t3-file-icon-scala" viewBox="0 0 24 24">
    <path fill="#ef5350" d="M4.589 24c4.537 0 13.81-1.516 14.821-3v-5.729c-.957 1.408-10.284 2.912-14.821 2.912V24zM4.589 16.365c4.537 0 13.81-1.516 14.821-3V7.636c-.957 1.408-10.284 2.912-14.821 2.912v5.817zM4.589 8.729c4.537 0 13.81-1.516 14.821-3V0C18.453 1.408 9.126 2.912 4.589 2.912v5.817z" />
  </symbol>
  <symbol id="t3-file-icon-toml" viewBox="0 0 24 24">
    <path fill="#90a4ae" d="M2 2h5.2v2.6H4.7v14.8h2.5V22H2V2zm15.2 4.5v2.6h-3.8v11.4h-2.8V9.1H6.8V6.5h10.4zM22 22h-5.2v-2.6h2.5V4.6h-2.5V2H22v20z" />
  </symbol>
  <symbol id="t3-file-icon-csharp" viewBox="0 0 24 24">
    <path fill="#ab47bc" d="M12 2 3.5 6.9v9.8L12 21.6l8.5-4.9V6.9L12 2zm2.5 12.7a4.6 4.6 0 1 1 0-5.4l-1.8 1a2.5 2.5 0 1 0 0 3.4l1.8 1zm2.8-4.4h.9l-.2 1.2h.9l.2-1.2h.9l-.2 1.2h.7v.8h-.8l-.2 1h.8v.8h-.9l-.2 1.2h-.9l.2-1.2h-.9l-.2 1.2h-.9l.2-1.2h-.7v-.8h.8l.2-1h-.8v-.8h.9l.2-1.2z"/>
  </symbol>
  <symbol id="t3-file-icon-elixir" viewBox="0 0 24 24">
    <path fill="#ab47bc" d="M12 2.5C8.2 6.8 6 10.7 6 14.2a6 6 0 1 0 12 0c0-3.5-2.2-7.4-6-11.7z"/>
  </symbol>
  <symbol id="t3-file-icon-kotlin" viewBox="0 0 24 24">
    <path fill="#7e57c2" d="M3 3h18l-9 9 9 9H3V3z"/>
  </symbol>
  <symbol id="t3-file-icon-objc" viewBox="0 0 24 24">
    <path fill="#ff7043" d="M12 2 3.5 6.9v9.8L12 21.6l8.5-4.9V6.9L12 2zm3.8 12.7A4.8 4.8 0 1 1 15.8 9l-1.9 1.1a2.6 2.6 0 1 0 0 3.5l1.9 1.1z"/>
  </symbol>
  <symbol id="t3-file-icon-pnpm" viewBox="0 0 24 24">
    <path fill="#f9a825" d="M2 2h6v6H2V2zm7 0h6v6H9V2zm7 0h6v6h-6V2zm0 7h6v6h-6V9z"/>
    <path fill="#90a4ae" d="M9 9h6v6H9V9zM2 16h6v6H2v-6zm7 0h6v6H9v-6zm7 0h6v6h-6v-6z"/>
  </symbol>
  <symbol id="t3-file-icon-rolldown" viewBox="0 0 24 24">
    <path fill="#ff7043" d="M19.5 2 14 9h5L9.5 22 14 14H8.5L14 2h5.5z"/>
  </symbol>
</svg>`;

export const T3_PIERRE_ICONS = {
  set: "complete",
  colored: true,
  spriteSheet: T3_FILE_ICON_SPRITE,
  remap: {
    "file-tree-icon-file": "t3-mat-default",
  },
  byFileName: {
    ".env": "t3-mat-env",
    ".env.local": "t3-mat-env",
    ".env.example": "t3-mat-env",
    ".env.development": "t3-mat-env",
    ".env.development.local": "t3-mat-env",
    ".env.production": "t3-mat-env",
    ".env.production.local": "t3-mat-env",
    ".env.test": "t3-mat-env",
    ".env.test.local": "t3-mat-env",
    ".gitignore": "t3-mat-git",
    ".gitattributes": "t3-mat-git",
    ".gitmodules": "t3-mat-git",
    ".gitkeep": "t3-mat-git",
    ".gitconfig": "t3-mat-git",
    ".oxlintrc.json": "t3-mat-oxc",
    ".oxlintrc.jsonc": "t3-mat-oxc",
    "oxlint.config.ts": "t3-mat-oxc",
    "oxlint.config.mts": "t3-mat-oxc",
    ".oxfmtrc.json": "t3-mat-oxc",
    ".oxfmtrc.jsonc": "t3-mat-oxc",
    "oxfmt.config.ts": "t3-mat-oxc",
    "oxfmt.config.mts": "t3-mat-oxc",
    "capacitor.config.ts": "t3-mat-capacitor",
    "capacitor.config.js": "t3-mat-capacitor",
    "capacitor.config.json": "t3-mat-capacitor",
    "claude.md": "t3-mat-claude",
    "claude.local.md": "t3-mat-claude",
    "agents.md": "t3-file-icon-agents",
    "package.json": "t3-mat-nodejs",
    "package-lock.json": "t3-mat-nodejs",
    ".nvmrc": "t3-mat-nodejs",
    ".node-version": "t3-mat-nodejs",
    "pnpm-lock.yaml": "t3-file-icon-pnpm",
    "pnpm-lock.yml": "t3-file-icon-pnpm",
    "pnpm-workspace.yaml": "t3-file-icon-pnpm",
    "pnpm-workspace.yml": "t3-file-icon-pnpm",
    "pnpmfile.js": "t3-file-icon-pnpm",
    "pnpmfile.cjs": "t3-file-icon-pnpm",
    "yarn.lock": "t3-mat-yarn",
    ".yarnrc": "t3-mat-yarn",
    ".yarnrc.yml": "t3-mat-yarn",
    "bun.lock": "t3-mat-bun",
    "bun.lockb": "t3-mat-bun",
    "bunfig.toml": "t3-mat-bun",
    "readme.md": "t3-mat-readme",
    "readme.txt": "t3-mat-readme",
    readme: "t3-mat-readme",
    "tsconfig.json": "t3-mat-tsconfig",
    "tsconfig.app.json": "t3-mat-tsconfig",
    "tsconfig.node.json": "t3-mat-tsconfig",
    "tsconfig.base.json": "t3-mat-tsconfig",
    "tsconfig.build.json": "t3-mat-tsconfig",
    "jsconfig.json": "t3-mat-tsconfig",
    "vercel.json": "t3-mat-vercel",
    ".vercelignore": "t3-mat-vercel",
    "vite.config.ts": "t3-mat-vite",
    "vite.config.js": "t3-mat-vite",
    "vite.config.mts": "t3-mat-vite",
    "vite.config.mjs": "t3-mat-vite",
    "vite.config.cjs": "t3-mat-vite",
    "vitest.config.js": "t3-file-icon-vitest",
    "vitest.config.ts": "t3-file-icon-vitest",
    "vitest.config.mjs": "t3-file-icon-vitest",
    "vitest.config.mts": "t3-file-icon-vitest",
    "vitest.config.cjs": "t3-file-icon-vitest",
    "vitest.config.cts": "t3-file-icon-vitest",
    "vitest.workspace.js": "t3-file-icon-vitest",
    "vitest.workspace.ts": "t3-file-icon-vitest",
    "vitest.workspace.mjs": "t3-file-icon-vitest",
    "vitest.workspace.mts": "t3-file-icon-vitest",
    "rolldown.config.js": "t3-file-icon-rolldown",
    "rolldown.config.ts": "t3-file-icon-rolldown",
    "rolldown.config.mjs": "t3-file-icon-rolldown",
    "rolldown.config.mts": "t3-file-icon-rolldown",
    "rolldown.config.cjs": "t3-file-icon-rolldown",
    "rolldown.config.cts": "t3-file-icon-rolldown",
    "tailwind.config.js": "t3-mat-tailwind",
    "tailwind.config.ts": "t3-mat-tailwind",
    "tailwind.config.mjs": "t3-mat-tailwind",
    "tailwind.config.cjs": "t3-mat-tailwind",
    "eslint.config.js": "t3-mat-eslint",
    "eslint.config.ts": "t3-mat-eslint",
    "eslint.config.mjs": "t3-mat-eslint",
    ".eslintrc": "t3-mat-eslint",
    ".eslintrc.js": "t3-mat-eslint",
    ".eslintrc.json": "t3-mat-eslint",
    ".prettierrc": "t3-mat-prettier",
    ".prettierrc.json": "t3-mat-prettier",
    ".prettierrc.js": "t3-mat-prettier",
    "prettier.config.js": "t3-mat-prettier",
    "prettier.config.mjs": "t3-mat-prettier",
    dockerfile: "t3-mat-docker",
    ".dockerignore": "t3-mat-docker",
    "docker-compose.yml": "t3-mat-docker",
    "docker-compose.yaml": "t3-mat-docker",
    "compose.yml": "t3-mat-docker",
    "compose.yaml": "t3-mat-docker",
    "cargo.toml": "t3-mat-rust",
    "cargo.lock": "t3-mat-rust",
    "go.mod": "t3-mat-go",
    "go.sum": "t3-mat-go",
    gemfile: "t3-mat-ruby",
    "gemfile.lock": "t3-mat-ruby",
    license: "t3-mat-license",
    "license.md": "t3-mat-license",
    "license.txt": "t3-mat-license",
    copying: "t3-mat-license",
    "mix.lock": "t3-file-icon-elixir",
  },
  byFileNameContains: {
    ".env.": "t3-mat-env",
    "tsconfig.": "t3-mat-tsconfig",
    dockerfile: "t3-mat-docker",
    "docker-compose": "t3-mat-docker",
  },
  byFileExtension: {
    ...Object.fromEntries(
      VIDEO_FILE_EXTENSIONS.map((extension) => [extension, "t3-file-icon-video"]),
    ),
    "test.js": "t3-file-icon-javascript-test",
    "spec.js": "t3-file-icon-javascript-test",
    "test.jsx": "t3-file-icon-javascript-test",
    "spec.jsx": "t3-file-icon-javascript-test",
    "test.ts": "t3-file-icon-typescript-test",
    "spec.ts": "t3-file-icon-typescript-test",
    "test.tsx": "t3-file-icon-typescript-test",
    "spec.tsx": "t3-file-icon-typescript-test",
    "browser.test.tsx": "t3-file-icon-typescript-test",
    "browser.test.ts": "t3-file-icon-typescript-test",
    "e2e.ts": "t3-file-icon-typescript-test",
    env: "t3-mat-env",
    ts: "t3-mat-typescript",
    mts: "t3-mat-typescript",
    cts: "t3-mat-typescript",
    "d.ts": "t3-mat-typescript",
    tsx: "t3-mat-react",
    jsx: "t3-mat-react",
    js: "t3-mat-javascript",
    mjs: "t3-mat-javascript",
    cjs: "t3-mat-javascript",
    json: "t3-mat-json",
    jsonc: "t3-mat-json",
    json5: "t3-mat-json",
    html: "t3-mat-html",
    htm: "t3-mat-html",
    css: "t3-mat-css",
    scss: "t3-mat-sass",
    sass: "t3-mat-sass",
    md: "t3-mat-markdown",
    mdx: "t3-mat-markdown",
    yml: "t3-mat-yaml",
    yaml: "t3-mat-yaml",
    svg: "t3-mat-svg",
    png: "t3-mat-image",
    jpg: "t3-mat-image",
    jpeg: "t3-mat-image",
    gif: "t3-mat-image",
    webp: "t3-mat-image",
    ico: "t3-mat-image",
    avif: "t3-mat-image",
    bmp: "t3-mat-image",
    heic: "t3-mat-image",
    heif: "t3-mat-image",
    mp3: "t3-mat-audio",
    wav: "t3-mat-audio",
    ogg: "t3-mat-audio",
    flac: "t3-mat-audio",
    m4a: "t3-mat-audio",
    zip: "t3-mat-archive",
    tar: "t3-mat-archive",
    gz: "t3-mat-archive",
    tgz: "t3-mat-archive",
    "7z": "t3-mat-archive",
    rar: "t3-mat-archive",
    sh: "t3-mat-shell",
    bash: "t3-mat-shell",
    zsh: "t3-mat-shell",
    fish: "t3-mat-shell",
    py: "t3-mat-python",
    rs: "t3-mat-rust",
    go: "t3-mat-go",
    swift: "t3-mat-swift",
    c: "t3-mat-c",
    h: "t3-mat-c",
    cpp: "t3-mat-cpp",
    cc: "t3-mat-cpp",
    cxx: "t3-mat-cpp",
    hpp: "t3-mat-cpp",
    rb: "t3-mat-ruby",
    sql: "t3-mat-sql",
    sqlite: "t3-mat-sql",
    db: "t3-mat-sql",
    graphql: "t3-mat-graphql",
    gql: "t3-mat-graphql",
    vue: "t3-mat-vue",
    svelte: "t3-mat-svelte",
    astro: "t3-mat-astro",
    lock: "t3-mat-lock",
    m: "t3-file-icon-objc",
    mm: "t3-file-icon-objc",
    pdf: "t3-file-icon-pdf",
    doc: "t3-file-icon-word",
    docx: "t3-file-icon-word",
    odt: "t3-file-icon-word",
    rtf: "t3-file-icon-word",
    xls: "t3-file-icon-spreadsheet",
    xlsx: "t3-file-icon-spreadsheet",
    ods: "t3-file-icon-spreadsheet",
    csv: "t3-file-icon-spreadsheet",
    tsv: "t3-file-icon-spreadsheet",
    ppt: "t3-file-icon-slides",
    pptx: "t3-file-icon-slides",
    odp: "t3-file-icon-slides",
    epub: "t3-file-icon-epub",
    cs: "t3-file-icon-csharp",
    csx: "t3-file-icon-csharp",
    dart: "t3-file-icon-dart",
    diff: "t3-file-icon-diff",
    patch: "t3-file-icon-diff",
    ex: "t3-file-icon-elixir",
    exs: "t3-file-icon-elixir",
    hs: "t3-file-icon-haskell",
    lhs: "t3-file-icon-haskell",
    java: "t3-file-icon-java",
    kt: "t3-file-icon-kotlin",
    kts: "t3-file-icon-kotlin",
    lua: "t3-file-icon-lua",
    luau: "t3-file-icon-lua",
    php: "t3-file-icon-php",
    ps1: "t3-file-icon-powershell",
    psm1: "t3-file-icon-powershell",
    psd1: "t3-file-icon-powershell",
    r: "t3-file-icon-r",
    scala: "t3-file-icon-scala",
    toml: "t3-file-icon-toml",
    xml: "t3-file-icon-xml",
    xsd: "t3-file-icon-xml",
    xsl: "t3-file-icon-xml",
    xslt: "t3-file-icon-xml",
    plist: "t3-file-icon-xml",
  },
} as const;
