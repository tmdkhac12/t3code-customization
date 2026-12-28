import type { KeybindingCommand } from "@t3tools/contracts/keybindings";

import { isContextMenuOpen } from "../contextMenuFallback";
import { isMacPlatform } from "../lib/utils";

export function isRightPanelShortcutBlockedByContextMenu(command: KeybindingCommand | null) {
  return (command === "rightPanel.close" || command === "rightPanel.toggle") && isContextMenuOpen();
}

/**
 * Matches Mod+Alt+G (Cmd+Option+G on macOS, Ctrl+Alt+G elsewhere) to toggle the Source Control
 * right-panel surface without colliding with Mod+Shift+G (`composer.branch`).
 */
export function isToggleSourceControlShortcut(
  event: Pick<KeyboardEvent, "altKey" | "code" | "ctrlKey" | "key" | "metaKey" | "shiftKey">,
  platform = typeof navigator !== "undefined" ? navigator.platform : "",
): boolean {
  const isMac = isMacPlatform(platform);
  const hasMod = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  if (!hasMod || !event.altKey || event.shiftKey) return false;
  return event.code === "KeyG" || event.key.toLowerCase() === "g";
}

export function sourceControlShortcutLabel(
  platform = typeof navigator !== "undefined" ? navigator.platform : "",
): string {
  return isMacPlatform(platform) ? "⌥⌘G" : "Ctrl+Alt+G";
}

/**
 * Matches Mod+Alt+E (Cmd+Option+E on macOS, Ctrl+Alt+E elsewhere) to toggle the workspace
 * Explorer right-panel surface.
 */
export function isToggleExplorerShortcut(
  event: Pick<KeyboardEvent, "altKey" | "code" | "ctrlKey" | "key" | "metaKey" | "shiftKey">,
  platform = typeof navigator !== "undefined" ? navigator.platform : "",
): boolean {
  const isMac = isMacPlatform(platform);
  const hasMod = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  if (!hasMod || !event.altKey || event.shiftKey) return false;
  return event.code === "KeyE" || event.key.toLowerCase() === "e";
}

export function explorerShortcutLabel(
  platform = typeof navigator !== "undefined" ? navigator.platform : "",
): string {
  return isMacPlatform(platform) ? "⌥⌘E" : "Ctrl+Alt+E";
}
