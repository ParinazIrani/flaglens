import * as vscode from "vscode";
import { Config, Flag, fetchFlags, login, toggleFlag } from "./flagsmithClient";
import { FlagTreeProvider } from "./flagTree";

const FLAG_REGEX =
  /(?:hasFeature|isFeatureEnabled|hasFeatureEnabled|getValue)\(\s*["'`]([\w.-]+)["'`]/g;

const LANGUAGES = ["javascript", "typescript", "javascriptreact", "typescriptreact"];

let flags = new Map<string, Flag>();

interface Usage {
  name: string;
  line: vscode.TextLine;
}

function findUsages(doc: vscode.TextDocument): Usage[] {
  const usages: Usage[] = [];
  const text = doc.getText();
  for (const m of text.matchAll(FLAG_REGEX)) {
    const pos = doc.positionAt(m.index ?? 0);
    usages.push({ name: m[1], line: doc.lineAt(pos.line) });
  }
  return usages;
}

async function getConfig(
  ctx: vscode.ExtensionContext,
  silent = false
): Promise<Config | undefined> {
  const cfg = vscode.workspace.getConfiguration("flaglens");
  const apiUrl = cfg.get<string>("apiUrl");
  const envKey = cfg.get<string>("envKey");
  const token = await ctx.secrets.get("flaglens.token");
  if (!apiUrl || !envKey || !token) {
    if (!silent) {
      vscode.window.showWarningMessage("FlagLens isn't set up yet. Run 'FlagLens: Setup'.");
    }
    return undefined;
  }
  return { apiUrl, envKey, token };
}

const decoration = vscode.window.createTextEditorDecorationType({});

function decorate(editor: vscode.TextEditor) {
  if (!LANGUAGES.includes(editor.document.languageId)) {
    return;
  }
  const options: vscode.DecorationOptions[] = [];
  for (const u of findUsages(editor.document)) {
    const f = flags.get(u.name);
    let text: string;
    let color: string;
    if (!f) {
      text = "⚠ not found in Flagsmith";
      color = "#d29922";
    } else if (f.enabled) {
      text = "● ON" + (f.value != null && f.value !== "" ? ` · ${f.value}` : "");
      color = "#3fb950";
    } else {
      text = "○ OFF";
      color = "#8b949e";
    }
    options.push({
      range: new vscode.Range(u.line.range.end, u.line.range.end),
      renderOptions: { after: { contentText: text, color, margin: "0 0 0 2em" } },
    });
  }
  editor.setDecorations(decoration, options);
}

class FlagLensProvider implements vscode.CodeLensProvider {
  private emitter = new vscode.EventEmitter<void>();
  onDidChangeCodeLenses = this.emitter.event;

  refresh() {
    this.emitter.fire();
  }

  provideCodeLenses(doc: vscode.TextDocument): vscode.CodeLens[] {
    return findUsages(doc)
      .filter((u) => flags.has(u.name))
      .map((u) => {
        const f = flags.get(u.name)!;
        return new vscode.CodeLens(u.line.range, {
          title: `${f.enabled ? "Turn OFF" : "Turn ON"} "${u.name}"`,
          command: "flaglens.toggle",
          arguments: [u.name],
        });
      });
  }
}

export function activate(ctx: vscode.ExtensionContext) {
  const out = vscode.window.createOutputChannel("FlagLens");
  const lensProvider = new FlagLensProvider();
  const tree = new FlagTreeProvider();
const treeView = vscode.window.createTreeView("flaglens.flagsView", { treeDataProvider: tree });
ctx.subscriptions.push(treeView);

  async function refresh(silent = true) {
    const config = await getConfig(ctx, silent);
    if (!config) {
      return;
    }
    try {
      const list = await fetchFlags(config);
      flags = new Map(list.map((f) => [f.name, f]));
      tree.update(flags);
      vscode.window.visibleTextEditors.forEach(decorate);
      lensProvider.refresh();
    } catch (e: any) {
      out.appendLine(`Refresh failed: ${e.message}`);
    }
  }

  ctx.subscriptions.push(
    vscode.languages.registerCodeLensProvider(
      LANGUAGES.map((language) => ({ language })),
      lensProvider
    ),

    vscode.commands.registerCommand("flaglens.setup", async () => {
      const apiUrl = await vscode.window.showInputBox({
        prompt: "Flagsmith URL",
        value: "http://localhost:8000",
      });
      const envKey = await vscode.window.showInputBox({ prompt: "Environment API key" });
      const email = await vscode.window.showInputBox({ prompt: "Flagsmith email" });
      const password = await vscode.window.showInputBox({
        prompt: "Flagsmith password",
        password: true,
      });
      if (!apiUrl || !envKey || !email || !password) {
        return;
      }
      try {
        const token = await login(apiUrl, email, password);
        const cfg = vscode.workspace.getConfiguration("flaglens");
        await cfg.update("apiUrl", apiUrl, vscode.ConfigurationTarget.Global);
        await cfg.update("envKey", envKey, vscode.ConfigurationTarget.Global);
        await ctx.secrets.store("flaglens.token", token);
        vscode.window.showInformationMessage("FlagLens is set up!");
        await refresh(false);
      } catch (e: any) {
        vscode.window.showErrorMessage(e.message);
      }
    }),

    vscode.commands.registerCommand("flaglens.showFlags", async () => {
      const config = await getConfig(ctx);
      if (!config) {
        return;
      }
      try {
        const list = await fetchFlags(config);
        out.clear();
        list.forEach((f) =>
          out.appendLine(`${f.enabled ? "ON " : "OFF"}  ${f.name}  ${f.value ?? ""}`)
        );
        out.show();
      } catch (e: any) {
        vscode.window.showErrorMessage(e.message);
      }
    }),

    vscode.commands.registerCommand("flaglens.refresh", () => {
  tree.scan();
  return refresh(false);
}),

    vscode.commands.registerCommand("flaglens.toggleFromTree", (item: any) => {
  if (item?.flag?.name) {
    return vscode.commands.executeCommand("flaglens.toggle", item.flag.name);
  }
}),

    vscode.commands.registerCommand("flaglens.toggle", async (name: string) => {
      const config = await getConfig(ctx);
      const f = flags.get(name);
      if (!config || !f) {
        return;
      }
      try {
        await toggleFlag(config, f.featureId, !f.enabled);
        await refresh(false);
        vscode.window.showInformationMessage(
          `"${name}" is now ${f.enabled ? "OFF" : "ON"}`
        );
      } catch (e: any) {
        vscode.window.showErrorMessage(e.message);
      }
    }),

    vscode.workspace.onDidSaveTextDocument(() => tree.scheduleScan()),
    vscode.window.onDidChangeActiveTextEditor((e) => e && decorate(e)),
    vscode.workspace.onDidChangeTextDocument((e) => {
      const editor = vscode.window.visibleTextEditors.find((x) => x.document === e.document);
      if (editor) {
        decorate(editor);
      }
    })
  );

  const timer = setInterval(() => refresh(true), 30000);
  ctx.subscriptions.push({ dispose: () => clearInterval(timer) });

  refresh(true);
  tree.scan();
}

export function deactivate() {}