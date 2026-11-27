import * as vscode from "vscode";
import { TextDecoder } from "util";
import { Flag } from "./flagsmithClient";

export const FLAG_REGEX =
  /(?:hasFeature|isFeatureEnabled|hasFeatureEnabled|getValue)\(\s*["'`]([\w.-]+)["'`]/g;

interface UsageLocation {
  uri: vscode.Uri;
  line: number;
}

export class FlagItem extends vscode.TreeItem {
  constructor(public readonly flag: Flag, uses: number) {
    super(
      flag.name,
      uses > 0 ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.None
    );
    this.iconPath = new vscode.ThemeIcon(
      flag.enabled ? "circle-filled" : "circle-outline",
      new vscode.ThemeColor(flag.enabled ? "charts.green" : "disabledForeground")
    );
    const parts = [flag.enabled ? "ON" : "OFF"];
    if (flag.value != null && flag.value !== "") {
      parts.push(String(flag.value));
    }
    parts.push(uses === 0 ? "unused" : `${uses} use${uses === 1 ? "" : "s"}`);
    this.description = parts.join(" · ");
    this.tooltip = `${flag.name}\n${flag.enabled ? "Enabled" : "Disabled"}`;
    this.contextValue = "flag";
  }
}

class UsageItem extends vscode.TreeItem {
  constructor(uri: vscode.Uri, line: number) {
    super(`${vscode.workspace.asRelativePath(uri)}:${line + 1}`, vscode.TreeItemCollapsibleState.None);
    this.iconPath = vscode.ThemeIcon.File;
    this.command = {
      command: "vscode.open",
      title: "Open",
      arguments: [uri, { selection: new vscode.Range(line, 0, line, 0) }],
    };
  }
}

class MissingGroupItem extends vscode.TreeItem {
  constructor(public readonly names: string[]) {
    super("Used in code, not in Flagsmith", vscode.TreeItemCollapsibleState.Expanded);
    this.iconPath = new vscode.ThemeIcon("warning", new vscode.ThemeColor("charts.yellow"));
    this.description = String(names.length);
  }
}

export class FlagTreeProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
  private emitter = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.emitter.event;

  private flags = new Map<string, Flag>();
  private usages = new Map<string, UsageLocation[]>();
  private timer: NodeJS.Timeout | undefined;

  update(flags: Map<string, Flag>) {
    this.flags = flags;
    this.emitter.fire();
  }

  scheduleScan() {
    if (this.timer) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => this.scan(), 800);
  }

  async scan() {
    const found = new Map<string, UsageLocation[]>();
    const files = await vscode.workspace.findFiles(
      "**/*.{js,jsx,ts,tsx}",
      "**/{node_modules,dist,out,build,.git}/**",
      2000
    );
    const decoder = new TextDecoder();
    for (const uri of files) {
      try {
        const bytes = await vscode.workspace.fs.readFile(uri);
        if (bytes.length > 1_000_000) {
          continue;
        }
        const text = decoder.decode(bytes);
        for (const m of text.matchAll(FLAG_REGEX)) {
          const line = text.slice(0, m.index ?? 0).split("\n").length - 1;
          const list = found.get(m[1]) ?? [];
          list.push({ uri, line });
          found.set(m[1], list);
        }
      } catch {
        // skip files we can't read
      }
    }
    this.usages = found;
    this.emitter.fire();
  }

  getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(element?: vscode.TreeItem): vscode.TreeItem[] {
    if (!element) {
      if (this.flags.size === 0) {
        return [];
      }
      const items: vscode.TreeItem[] = [...this.flags.values()]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((f) => new FlagItem(f, this.usages.get(f.name)?.length ?? 0));
      const missing = [...this.usages.keys()].filter((n) => !this.flags.has(n)).sort();
      if (missing.length > 0) {
        items.push(new MissingGroupItem(missing));
      }
      return items;
    }
    if (element instanceof FlagItem) {
      return (this.usages.get(element.flag.name) ?? []).map((u) => new UsageItem(u.uri, u.line));
    }
    if (element instanceof MissingGroupItem) {
      return element.names.map((n) => {
        const item = new vscode.TreeItem(n, vscode.TreeItemCollapsibleState.None);
        item.iconPath = new vscode.ThemeIcon("question");
        const count = this.usages.get(n)?.length ?? 0;
        item.description = `${count} use${count === 1 ? "" : "s"}`;
        return item;
      });
    }
    return [];
  }
}