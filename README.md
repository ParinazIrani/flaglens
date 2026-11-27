# ⚑ FlagLens

**See and flip your Flagsmith feature flags without leaving VS Code.**

![FlagLens demo](docs/demo.gif)

When you read `hasFeature("new_checkout")` in code, you can't tell whether that flag is on. You have to leave the editor, open the dashboard, find the flag, and come back. **FlagLens puts the answer right next to your code**, and lets you toggle it with one click.

It works with your own **self-hosted [Flagsmith](https://github.com/Flagsmith/flagsmith)** (and Flagsmith Cloud), using only Flagsmith's public REST API.

## Features

- **Live values inline.** `● ON`, `○ OFF` and remote-config values appear at the end of each flag line.
- **One-click toggle.** A "Turn ON / Turn OFF" link appears above each flag call.
- **Sidebar flag explorer.** Lists every flag in the environment with its state and how many places use it. Expand a flag to jump to each usage.
- **Unused flag detection.** Flags that exist in Flagsmith but are never referenced in your code are marked `unused`.
- **Missing flag detection.** Flags referenced in code that don't exist in Flagsmith are listed under a warning group.
- **Auto-refresh** every 30 seconds, plus a manual refresh button.
- **Safe credentials.** Your token is kept in VS Code's secret storage, never in settings files.

## Quick start (about 5 minutes)

### 1. Run Flagsmith

```bash
docker compose up
```

Open <http://localhost:8000>, sign up (the first account becomes the admin), and create a project. In the **Development** environment, create these flags:

| Flag | Setting |
|---|---|
| `new_banner` | OFF |
| `dark_mode` | OFF |
| `welcome_message` | ON, value `Hello!` |

Then copy the **environment API key** for Development. You can find it in the environment's settings, or by calling `GET /api/v1/environments/?project=<id>` and reading `api_key`. Use the client-side environment key, not a key starting with `ser.`.

### 2. Install FlagLens

Download `flaglens-0.0.1.vsix` from the [Releases](../../releases) page. In VS Code, open the **Extensions** panel, click **⋯**, and choose **Install from VSIX…**

Or from a terminal:

```bash
code --install-extension flaglens-0.0.1.vsix
```

### 3. Connect it

Open the Command Palette (`Ctrl/Cmd + Shift + P`), run **FlagLens: Setup**, and enter:

1. Your Flagsmith URL (for example `http://localhost:8000`)
2. Your environment API key
3. Your Flagsmith email
4. Your Flagsmith password

FlagLens logs in once, stores the resulting token in VS Code's secret storage, and does not keep your password.

### 4. Try the example app

```bash
cd example
cp .env.example .env      # on Windows: copy .env.example .env
# edit .env and paste your environment key
npm install
npm run dev
```

Open <http://localhost:5173>, then open `example/src/App.jsx` in VS Code. Click **Turn ON "new_banner"** above its line and watch the page update within a few seconds. Toggle `dark_mode` to switch the theme.

## What FlagLens detects

FlagLens finds these calls in `.js`, `.jsx`, `.ts` and `.tsx` files:

```js
flagsmith.hasFeature("flag_name")
flagsmith.isFeatureEnabled("flag_name")
flagsmith.hasFeatureEnabled("flag_name")
flagsmith.getValue("flag_name")
```

The flag name must be a **string literal**. Names built from variables (`hasFeature(name)`) can't be detected.

## Commands

| Command | What it does |
|---|---|
| `FlagLens: Setup` | Connect to your Flagsmith instance |
| `FlagLens: Show Flags` | Print current flags in the Output panel |
| `FlagLens: Refresh` | Reload flags and re-scan the workspace |

In the sidebar, hover over a flag and click the ⇄ icon to toggle it.

## Settings

| Setting | Default | Description |
|---|---|---|
| `flaglens.apiUrl` | `http://localhost:8000` | Base URL of your Flagsmith instance |
| `flaglens.envKey` | *(empty)* | API key of the environment to show |

## How it works

- **Reading** flags uses `GET /api/v1/flags/` with your environment key.
- **Toggling** uses the Admin API: it lists the environment's feature states and sends a `PATCH` with `{ "enabled": true | false }`, authenticated with your user token.
- **Usage scanning** searches the open workspace for the patterns above, skipping `node_modules`, `dist`, `out`, `build` and `.git`.

FlagLens is an independent community project and is not affiliated with Flagsmith.

## Security notes

- Toggling a flag changes the live environment you're connected to. **Point FlagLens at Development unless you really mean to change Production.**
- Your token is stored with VS Code's `SecretStorage`. Never commit `.env` files or tokens. This repo's `.gitignore` excludes `.env`.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Can't reach Flagsmith" or "fetch failed" | Check Docker is running and the URL is correct, with no trailing slash. |
| "Login failed" | Check your Flagsmith email and password. |
| No labels appear | Run **FlagLens: Setup**, and check the flag name matches exactly. |
| Everything shows `unused` | Open a folder in VS Code (File → Open Folder) and click the sidebar's refresh icon. |
| Toggle does nothing | Check you're using an account that can edit this environment, and look at **Output → FlagLens**. |
| Example page shows defaults | Check `example/.env` has the right key, then restart `npm run dev`. |

## Development

```bash
git clone https://github.com/PARINAZIRANI/flaglens.git
cd flaglens
npm install
npm run compile
```

Open the folder in VS Code and press **F5** to launch an Extension Development Host. Rebuild with `npm run compile` after each change, then restart the debug session.

To build an installable package:

```bash
npx @vscode/vsce package
```

### Project layout

```
src/extension.ts        # commands, inline decorations, CodeLens
src/flagTree.ts         # sidebar tree view and workspace scan
src/flagsmithClient.ts  # Flagsmith API client
example/                # sample React app that reacts to flags
docker-compose.yml      # one-command Flagsmith setup
```

### Adding a new SDK pattern

Update the `FLAG_REGEX` in both `src/extension.ts` and `src/flagTree.ts` (for example, to detect `useFlags` or your own wrapper function).

## Roadmap

- Show multivariate and A/B experiment variants inline
- Hover cards with flag descriptions and tags
- Environment switcher and a production confirmation prompt
- Configurable detection patterns
- More SDK patterns (React hooks, Python, Go)

## License

MIT. See [LICENSE](LICENSE).