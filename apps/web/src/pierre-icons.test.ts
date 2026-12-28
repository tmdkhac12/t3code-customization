import { assert, describe, it } from "vite-plus/test";
import { resolveMaterialFolderIcon } from "@t3tools/shared/fileTreeIcons";

import {
  hasSpecificPierreIconForFileName,
  resolvePierreIconForEntry,
  T3_PIERRE_ICONS,
} from "./pierre-icons";

describe("Pierre file icons", () => {
  it("ships every custom icon referenced by the extended resolver", () => {
    const customIconNames = new Set(
      [
        ...Object.values(T3_PIERRE_ICONS.remap),
        ...Object.values(T3_PIERRE_ICONS.byFileName),
        ...Object.values(T3_PIERRE_ICONS.byFileNameContains),
        ...Object.values(T3_PIERRE_ICONS.byFileExtension),
      ].filter((name) => name.startsWith("t3-")),
    );
    for (const iconName of customIconNames) {
      assert.include(T3_PIERRE_ICONS.spriteSheet, `id="${iconName}"`);
    }
  });

  it("resolves Material Icon Theme icons for folders and key files", () => {
    for (const folder of [
      ".github",
      "android",
      "dist",
      "docs",
      "node_modules",
      "public",
      "scripts",
      "src",
      "supabase",
      "unknown-dir",
    ]) {
      const closed = resolveMaterialFolderIcon(folder, false);
      const open = resolveMaterialFolderIcon(folder, true);
      assert.include(T3_PIERRE_ICONS.spriteSheet, `id="${closed}"`);
      assert.include(T3_PIERRE_ICONS.spriteSheet, `id="${open}"`);
      assert.equal(resolvePierreIconForEntry(folder, "directory", undefined, false)?.name, closed);
      assert.equal(resolvePierreIconForEntry(folder, "directory", undefined, true)?.name, open);
    }

    assert.equal(resolvePierreIconForEntry(".env.development.local", "file")?.name, "t3-mat-env");
    assert.equal(resolvePierreIconForEntry("CLAUDE.md", "file")?.name, "t3-mat-claude");
    assert.equal(resolvePierreIconForEntry("README.md", "file")?.name, "t3-mat-readme");
    assert.equal(resolvePierreIconForEntry("tsconfig.app.json", "file")?.name, "t3-mat-tsconfig");
    assert.equal(resolvePierreIconForEntry("vite.config.ts", "file")?.name, "t3-mat-vite");
    assert.equal(resolvePierreIconForEntry("vercel.json", "file")?.name, "t3-mat-vercel");
    assert.isFalse(hasSpecificPierreIconForFileName("random.unknownext"));
    assert.isTrue(hasSpecificPierreIconForFileName("package.json"));
  });
});
