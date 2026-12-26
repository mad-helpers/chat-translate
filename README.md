# ChatTranslate

**Talk to your coding agent in your own language.**

ChatTranslate puts translation inside **T3 Code** and **Antigravity** on Windows. Describe what you want to build, review the English prompt if you like, and read the agent’s reply in any language your model supports. Switch back to the original whenever you need the exact wording.

[![ChatTranslate v1.2.0 demo showing the liquid-glass menu, Spanish-to-English workflow, model switching and usage dashboard](docs/chattranslate.gif)](https://github.com/mad-helpers/chat-translate/releases/download/v1.2.0/ChatTranslate-Glass.mp4)

[Download the 32-second film · MP4, 1080p](https://github.com/mad-helpers/chat-translate/releases/download/v1.2.0/ChatTranslate-Glass.mp4) · [Install on Windows](#installation-and-windows-auto-start) · [Choose a provider](#providers) · [Privacy](#security-and-privacy-architecture)

## Benchmarks

[![The same 75 prompts and 894 reply blocks used 90,342 tokens in Persian and 69,065 in English, a 23.6% reduction before translation overhead.](docs/benchmarks/01-paired-text.png)](docs/benchmarks/01-paired-text.png)

In real coding chats, English used **23.6% fewer tokens** than Persian — letting you save up to **~25% on your main coding chat's token usage** when translating with a free API key, local Ollama, or a separate lightweight model. On Antigravity (`gemini-helium-low`), clean-window calls averaged **0.0074%** of a weekly quota each (~1.2%/day across 804 calls over 5 days).

[View all nine charts (PDF)](docs/benchmarks/ChatTranslate-Benchmarks.pdf) · [Methods, sample prompts and data](docs/benchmarks/README.md)

<details>
<summary><strong>Six languages</strong> · Token counts and estimated costs for the same coding tasks</summary>

![Ten matched exchanges used 270 tokens in English, 306 in Chinese, 344 in Spanish, 380 in Arabic, 388 in German and 490 in Persian.](docs/benchmarks/02-languages.png)

</details>

<details>
<summary><strong>Antigravity</strong> · Weekly quota and 5-day CLI translation tokens</summary>

![Clean-window calls averaged 0.0074% of weekly quota each (~1.2%/day across 804 calls over 5 days), alongside the single paired synthetic trial.](docs/benchmarks/03-antigravity-quota.png)

![Across 804 Antigravity calls over 5 days (32.32M total tokens), prompt caching served 66.5% overall and reached 83.6% on Day 5 (-65% uncached input per call).](docs/benchmarks/04-antigravity-tokens.png)

</details>

<details>
<summary><strong>Codex</strong> · Translation costs and the break-even point</summary>

![For 1,000 sample exchanges, English with Luna translation cost an estimated $0.849 versus $1.445 for direct Persian, excluding CLI overhead.](docs/benchmarks/05-codex.png)

![About 2,979 additional uncached input tokens per Luna call would erase the estimated saving.](docs/benchmarks/06-codex-break-even.png)

</details>

<details>
<summary><strong>Free API keys</strong> · OpenRouter and NVIDIA NIM</summary>

![With eligible free translation, the assistant text alone costs an estimated $0.811 per 1,000 English exchanges.](docs/benchmarks/07-free-api-keys.png)

</details>

<details>
<summary><strong>Performance</strong> · Batching, screen scan, and local send speed</summary>

![Replaying 868 blocks in a full queue cut requests from 145 to 55. With four blocks ready at a time, request counts stayed the same.](docs/benchmarks/08-batching.png)

![Median local scan time for 50 translated replies fell from 7.9 to 3.4 ms (-57%), and v1.2.0 local send overhead dropped to 19 ms in T3 Code and 21 ms in Antigravity.](docs/benchmarks/09-screen-speed.png)

</details>

## From idea to working code

Imagine you’re building a settings page. You type *Añade un modo oscuro y recuerda mi elección.* Your agent gets *Add dark mode and remember my choice.* When it explains where the preference lives, you can read the reply in Spanish while `localStorage` stays exactly as written.

| In T3 Code | In Antigravity |
| --- | --- |
| [![English draft ready for review with floating glass menu in T3 Code](docs/t3-code-review.webp)](docs/t3-code-review.webp) | [![Translated Spanish reply with inline code and floating glass menu in Antigravity](docs/antigravity-reply.webp)](docs/antigravity-reply.webp) |
| [![Categorized liquid-glass translator settings](docs/translator-settings.webp)](docs/translator-settings.webp) | [![Token usage dashboard with cache hit rate and daily chart](docs/usage-dashboard.webp)](docs/usage-dashboard.webp) |
| [See the Spanish prompt in T3 Code](docs/t3-code-prompt.webp) | [Explore all benchmark charts (PDF)](docs/benchmarks/ChatTranslate-Benchmarks.pdf) |

The film and screenshots use the ChatTranslate controls in isolated copies of the app layouts. All messages are fictional.

For vibe coders and developers working through long agent sessions, **Smart** mode translates new replies in the background. **Manual** mode lets you spend provider quota only on the replies you choose. Both reuse cached translations locally. Prompts stay clean by default; if your agent's global rules force another language, enable **Ask assistant to reply in English** in Settings.

The toolbar runs inside the desktop app. A Python bridge handles translation and storage. Installation leaves the app binaries untouched and changes how Windows starts the apps.

**Translation starts off.** Choose a provider before enabling it. Both outgoing prompts and incoming replies can go to that provider. For the first conversation, try **Manual** with **Review translated draft before sending** enabled.

## Key features

- **Four interface languages** — English, 中文, فارسی and Español. Choose the interface and the chat language independently.
- **Any target language your model supports** — use a preset for Persian, Chinese or Spanish, or enter a language such as Japanese, French, Arabic or Hebrew. Recognized right-to-left languages use RTL layout and bidirectional isolation for Latin text, numbers and code.
- **Settings** — use the sliders icon to open the panel. **Providers** manages API keys and custom endpoints. **Model selection** sets model IDs and CLI effort. **Switch model** selects a saved provider and model for this app.
- **Background sending** — switch apps while your prompt translates. If you select another conversation in the sidebar, ChatTranslate keeps the current editor open, submits the prompt there, then opens your last selection. Editing the draft, a translation error or draft review keeps you in the original conversation. Navigation that removes the editor cancels the send.
- **Floating controls** — the speech bubbles beside the composer open an upward menu. A spinner indicates a translation in progress. Hover or focus an icon for a description. Escape closes the current menu or dialog.
- **Guided tour** — when an app has no saved settings, an eight-step tour opens on first use. Close it to skip, or replay it from either question mark. The tour itself sends no prompts.
- **Reversible replies** — switch between original and translated text. The renderer reuses the app's links, code, images, math and controls. A local cache saves translated blocks and per-thread display choices.

| Reply mode | When the provider receives new replies | What you see |
| --- | --- | --- |
| **Smart** (default) | Automatically in the background | The original until you choose **Show translation** |
| **Auto** | Automatically in the background | The translation as soon as it is ready |
| **Manual** | When you request a translation | Use **Translate**, **Translate last** or **Show all** |

**Show all** can request uncached older replies too. **Show originals** hides translations. Manual controls incoming replies only. Turn translation off to stop new outgoing translations as well.

## Requirements

- Windows 10 or 11. The installer automatically detects Python 3.10+ (or installs Python 3.12 per-user via `winget` if missing) and creates a private isolated environment at `%LOCALAPPDATA%\ChatTranslate\venv`.
- One or both desktop apps at their standard per-user paths below. The bridge checks executable paths and relies on the apps' current page structure.
- One working provider. Hosted services can require an account, API key and paid quota. Local CLI providers require a compatible CLI and its own sign-in.
- [Runtime dependencies](requirements.txt) (installed automatically into the private venv) include Requests, psutil, pywin32, `markdown-it-py` (used for background reply pre-translation) and websockets 15 or later. The bridge uses the [explicit WebSocket proxy setting](https://websockets.readthedocs.io/en/stable/project/changelog.html) for local connections.

| Desktop app | Expected executable |
| --- | --- |
| T3 Code | `%LOCALAPPDATA%\Programs\t3code\T3 Code (Beta).exe` |
| Antigravity | `%LOCALAPPDATA%\Programs\Antigravity\Antigravity.exe` |

## Installation and Windows auto-start

Finish active tasks and fully quit **T3 Code** and **Antigravity** (including tray instances), then open PowerShell as your normal Windows user and run:

```powershell
irm https://raw.githubusercontent.com/mad-helpers/chat-translate/main/install.ps1 | iex
```

1. Open **T3 Code + Translate** or **Antigravity + Translate** from the desktop. Look for the overlapping speech bubbles beside the composer or above it in a narrow window.
2. Open the bubbles and choose the sliders icon. Set the interface and chat languages, then open **Providers** and **Model selection** as needed. The checkmark saves edits across these sections. Sending switches take effect immediately.
3. Choose **Switch model**, select the connection for this app, and close the popup. Use the power icon to turn translation on. The provider icon in the floating menu is a shortcut for switching.

To install or update from a local clone instead of downloading from GitHub, run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install.ps1` from the repository root.

### What the installer changes

- Finds Python 3.10+ (or installs Python 3.12 per-user via `winget` if missing) and sets up an isolated virtual environment in `%LOCALAPPDATA%\ChatTranslate\venv` without modifying your global Python packages.
- Copies and verifies the runtime files and `uninstall.ps1` in `%LOCALAPPDATA%\ChatTranslate`. The bridge runs from that directory.
- Creates both desktop shortcuts and registers the **ChatTranslate** logon scheduled task (with a 5-minute watchdog; falls back to `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` if task registration is unavailable).
- Adds `--remote-debugging-address=127.0.0.1 --remote-debugging-port=0` to matching standard shortcuts on the desktop, in the user's Start menu and among pinned taskbar shortcuts, and records them in `patched-shortcuts.json` for automatic cleanup on uninstall. Shortcuts with existing debugging options are skipped.
- Registers **ChatTranslate** in **Windows Settings → Apps** (per-user `HKCU`) for 1-click uninstall and starts the installed bridge. Re-running the one-line command updates in place while preserving your settings, keys and cache.

## Configuration guide

### Languages and sending

Open the gear, choose **Interface language**, then choose **Chat language**. The custom field accepts a short language name or code (2–32 characters, up to three words). English is the other side of the conversation. Use an English name such as `Arabic` if a native spelling is not recognized. Detection is heuristic, especially for short Latin-script prompts.

Enable **Review translated draft before sending** to pause after translating a prompt. Press Enter or Send again to submit the draft. By default, prompts are sent cleanly with no extra footer and already-English prompts submit natively; enable **Ask assistant to reply in English** if your workspace or global rules force replies in another language. The review option applies to translated prompts.

### Providers

The toolbar initially selects Codex in T3 Code and Antigravity in Antigravity. Saving a new provider and selecting it are separate steps. Check that the selected model is available to your account.

| Provider | Where to configure it | Example model ID | API key |
| --- | --- | --- | --- |
| [OpenRouter](https://openrouter.ai/openrouter/free) | Built-in **OpenRouter** card | `openrouter/free` | OpenRouter key |
| [NVIDIA Build](https://build.nvidia.com/qwen/qwen4-35b-a3b/apireference) | Built-in **NVIDIA Build** card | `qwen/qwen4-35b-a3b` | NVIDIA API key |
| [DeepSeek](https://api-docs.deepseek.com/) | Custom · `https://api.deepseek.com/chat/completions` | `deepseek-flash` | DeepSeek key |
| [Groq](https://console.groq.com/docs/openai) | Custom · `https://api.groq.com/openai/v1/chat/completions` | [`openai/gpt-oss-20b`](https://console.groq.com/docs/model/openai/gpt-oss-20b) | Groq key |
| [Ollama](https://docs.ollama.com/api/openai-compatibility) | Custom · `http://127.0.0.1:11434/v1/chat/completions` | `qwen2.5:7b` | Leave blank for a local server without authentication |

**Built-in APIs.** Enter the key in the password field and confirm the model ID. A blank key field retains a saved key. Choose **Clear** and **Save settings** to remove it. OpenRouter requests ask for providers that deny data collection. The free router can select different models.

**Custom APIs.** Enter a name, model ID, full Chat Completions URL and key. Click **Add provider**, then **Save settings**. The server must accept a non-streaming OpenAI-style request and return text in `choices[0].message.content`. A base URL alone is insufficient. Re-adding a name updates that entry. A change of scheme, host or port clears the previous key, so supply a replacement if required. To delete a custom key, remove its entry and save.

**Local Ollama.** Install Ollama, download a model with `ollama pull qwen2.5:7b` and make sure the server is running. Use the exact name from `ollama list` in the custom entry. If you choose a different port, update the URL too.

**Local CLI providers.** Sign in to `codex.exe` or `agy.exe` and make the executable available on PATH or in its supported per-user directory. In **Settings → Model selection → Local CLI Models**, choose a model and effort for each provider, then save. These settings apply to new translations in both apps. The main assistant keeps its own settings. The translation cache stays shared.

The model lists come from the Codex model cache and `agy models`. The latter can contact Antigravity when Model selection opens. You can also enter a model ID manually. If discovery fails, verify that your CLI supports the chosen effort. Codex starts at low effort. Antigravity starts with Gemini Helium Low. Changing model or effort starts a fresh Antigravity worker on the next request.

**Check the connection.** After saving, select the provider on the toolbar, open **Settings → Providers** and choose **Test active provider**. This sends the sample “Connection works.” to the saved provider and can consume quota even with translation off. Look for a translated sample and the elapsed time.

## Tracking translation usage

Open **Settings → Usage** in either app. Select **7**, **30** or **90 days** through today. Move the pointer across the chart or focus it and use the arrow keys to inspect a day. Refresh reads the local database. Returning to Settings preserves unsaved fields.

Usage counts returned translation calls by provider, including rejected results. It separates outgoing prompts from replies and shows how many calls included complete token counts. Earlier versions recorded totals without tracking reporting coverage. Missing counts appear as a dash. Periods with incomplete cache reporting omit the cache percentage and input split.

The solid line shows reported input plus output tokens. The dashed line shows cached input, which is already included in the total. The cache percentage divides cached input by all reported input for the selected period across both apps and providers. Gaps indicate missing token totals. This chart cannot measure the percentage of a subscription saved.

Run `python bridge.py --usage` from the project folder. This reads local counters without sending a translation, opening a CLI session or showing message text. It works while the bridge is running.

- **Lifetime** includes previous versions. **Daily** shows available records from the last 90 local calendar days by provider and direction. The prompt lane translates outgoing text. The reply lane covers both on-screen and background responses.
- **Calls** count returned translation results, including results rejected by the translator’s validation checks. **Rejected** is a subset. Failed connections, missing provider statistics and the Settings connection test can leave gaps. Older totals omit some retries.
- **Total input** adds Antigravity’s separate cache reads to its input count. Codex and OpenAI-compatible endpoints normally include cached tokens in input already. Some custom endpoints report no usage. **Cache hits** count only backend block lookups on the translation path. Reusing an in-memory translation in the app can bypass these counters entirely.
- **Subscription limits** depend on the provider and model. These counters do not measure quota percentages. Compare the same provider over similar workloads and check the account’s usage meter separately.

Smart and Auto group pending replies within a conversation and skip duplicate blocks. Ready replies can share a request up to 16 blocks and 4,500 characters. A larger block travels separately. The bridge combines adjacent protected fragments into one placeholder and restores their exact contents locally. Concurrent identical drafts on the same provider can share the first successful result.

Failed background work gets one delayed retry before it waits for an explicit request or a return to the conversation. Manual mode avoids automatic reply translation. Prompt and reply workers stay separate. Antigravity normally rotates after eight turns and can reuse a recent, cache-heavy session for up to twelve.

### Weekly quota calibration

Select **Antigravity** in **Switch model** and open **Benchmark & comparison**. The quota section applies only to the saved Antigravity translation model, effort and local sign-in. Its balance is the last successful weekly reading, with a timestamp. Changing sign-in metadata may restart calibration. Codex, API limits and separate Antigravity pools are never combined.

While Antigravity translation is on, the bridge checks `agy usage --json` in the background. It waits after translations, skips resets and mixed profiles, and stops polling after two idle intervals until new activity. Sampling sends no prompts. The local database retains roughly 90 days of call times, character counts, directions, a profile fingerprint, meter changes and trial results. The calibration tables contain no chat text.

After at least three active and two idle intervals with a detectable signal, the panel estimates the share of one weekly allowance used per call and across the selected period. It subtracts the idle rate and scales the observed pace to 11 hours. The approximate 95% interval describes sampling variation in cost per call. Other clients, delayed reporting and differences in workload can bias the estimate. A long range can span multiple weekly allowances.

**Run benchmark** requires a second click and can spend up to seven Antigravity model calls. Leave the account idle for several minutes. Equivalent Persian and English tasks run on the saved translation model. Fixed synthetic prompts and replies compare the previous separate translation requests with the current batched version and a local memory replay. Successful trials alternate short and longer examples. Benchmark traffic is excluded from ordinary translation statistics. If the meter cannot resolve the changes or another translation overlaps, the trial can consume quota without recording a comparison.

The chart adds the English task cost to each translation method. With multiple paired trials, the range shows the smallest and largest observed differences in weekly quota. A range crossing zero means the trials disagreed on which approach cost less. Net savings equal the direct Persian cost minus the English task and optimized translation costs. Treat this as a same-model experiment. When your main assistant uses another account or quota pool, compare the two allowances separately.

## Security and privacy architecture

- **Write-only API key fields.** The bridge encrypts keys with [Windows DPAPI](https://learn.microsoft.com/en-us/windows/win32/api/dpapi/nf-dpapi-cryptprotectdata) under the current Windows user and stores them in `*.dpapi`. The UI receives only key-presence flags. Newly typed keys briefly exist in the settings form and bridge memory. The bridge decrypts them for requests. Other software running as the same Windows user may also be able to decrypt them.
- **Endpoint checks.** Remote APIs require HTTPS. Plain HTTP is limited to `127.0.0.1`, `localhost` and `[::1]`. The bridge rejects embedded credentials, recognized secret parameters and redirects. Loopback API requests ignore environment proxies. Only use endpoints you trust. Keep credentials out of URLs, names and model IDs.
- **Text filtering.** Before requesting translation, ChatTranslate masks recognized code, commands, URLs, paths and numbers. By default (**Settings → Sending → Block sensitive text and unclosed code fences**), it rejects common API key prefixes, bearer tokens, password or token assignments, private-key headers and unmatched code fences; you can uncheck that option if it blocks harmless text. These checks are best effort. Never paste secrets into chat. The host app has its own sending behavior and privacy policy.
- **App integration.** The bridge verifies the app process and page, creates an isolated JavaScript execution context via the Chrome DevTools Protocol (CDP), and attaches a closed Shadow DOM for the controls. Provider output is rendered as text. ChatTranslate reads the visible conversation and composer through the DOM and does not edit the apps' chat databases. The page DOM is shared. Treat [remote debugging](https://www.electronjs.org/docs/latest/api/command-line-switches#--remote-debugging-portport) as privileged access even on loopback.
- **Background replies.** Smart and Auto can read completed replies from T3 Code’s local database or Antigravity’s transcript files and send uncached text to the selected translation provider. The bridge leaves the source files unchanged. ChatTranslate watches a conversation for up to 15 minutes after a send or switch. On startup it also checks T3 Code conversations with replies in progress. Choose Manual to disable background translation.
- **Local data.** `cache.db` is an **unencrypted** SQLite database containing source text, translations, interface state, thread preferences and usage counters. Up to 20,000 translation entries are shared across both apps and providers by target language and source text. Changing providers can reuse a previous result. `providers.json` contains readable endpoint and model settings. Keep the entire installation directory private.

## Architecture

| File | Responsibility |
| --- | --- |
| [chat.js](chat.js) | Toolbar, Settings, editor handling, reply queue, original text restoration and RTL/BiDi rendering |
| [bridge.py](bridge.py) | Window discovery, CDP bindings, request scheduling, SQLite cache, usage and app state |
| [quota.py](quota.py) | Antigravity weekly meter, idle controls, interval estimates and synthetic benchmark |
| [translate.py](translate.py) | Prompt construction, masking, validation, DPAPI, provider configuration, HTTP clients and CLI workers |
| [launch.py](launch.py) | Starts the installed bridge and launches the chosen desktop app with loopback debugging |
| [install.ps1](install.ps1) | One-line or local per-user installation, auto-Python, isolated venv, shortcuts, Apps entry and bridge startup |
| [uninstall.ps1](uninstall.ps1) | Stops bridge, removes auto-start and Apps entry, restores patched shortcuts and cleans `%LOCALAPPDATA%\ChatTranslate` |
| [test_chat.py](test_chat.py) | Windows integration checks, installer/uninstaller tests and Playwright fixtures for both app layouts |

## Disable auto-start or uninstall

**1-click uninstall (recommended):** open **Windows Settings → Apps → Installed apps**, find **ChatTranslate**, and click **Uninstall**.

Or run the uninstaller directly from PowerShell (add `-KeepData` to keep `cache.db`, settings and keys):

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\ChatTranslate\uninstall.ps1"
```

Uninstall stops the bridge, removes auto-start and the **+ Translate** shortcuts, automatically removes the appended debugging flags from patched standard shortcuts, deletes the Apps entry, and removes `%LOCALAPPDATA%\ChatTranslate`. Revoke provider keys separately if needed.

**Disable sign-in startup only** (without uninstalling):

```powershell
Unregister-ScheduledTask -TaskName ChatTranslate -Confirm:$false -ErrorAction SilentlyContinue
Remove-ItemProperty -LiteralPath 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name ChatTranslate -ErrorAction SilentlyContinue
```

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| No toolbar | Fully quit the app and reopen it using **+ Translate**. Check the executable paths above. Inspect `%LOCALAPPDATA%\ChatTranslate\status.json` for the bridge PID and connected apps. App updates can change DOM selectors. |
| Missing Python module or `pythonw.exe` | Run `Get-Command python.exe`, install the requirements with that interpreter and repeat setup. Check that the environment still exists. |
| HTTP 401 or 403 | Confirm the active provider and re-enter its key. For CLI providers, sign in with the same Windows account. |
| HTTP 404, 429 or timeout | Check the complete endpoint, model availability, rate limits and quota. For Ollama, confirm the model is installed and the server is running. |
| Sensitive text or incomplete translation | Remove private values, close code fences and shorten long prompts. The bridge accepts up to 10,000 characters per translation request. Review the original before retrying. |
| Translation did not send | Look for a draft awaiting review, an edited message or a closed editor. Check the composer and conversation before sending again. |
| Old result after switching models | The cache is shared. To reset it, stop the bridge first and remove `cache.db`, `cache.db-wal` and `cache.db-shm` together if present. This also resets display preferences, usage and app state. |

For local diagnostics, check `bridge.log` in the installation directory. Review and redact any diagnostic material before sharing it.

## Development and testing

The launcher and menu use [Glisse](https://github.com/0kzh/glisse) by Kelvin Zhang (MIT). The build renders its Button and Glass markup and includes the required CSS in the isolated controls. Glass uses the compositor’s backdrop filter. No React runtime, npm, or network assets are needed on the installed machine. After changing Glisse or its static templates, run `npm ci` and `npm run build:glass` with Node 22 before testing.

Run from the repository root on Windows. The browser tests need Node.js for the syntax check and Playwright Chromium for the simulated desktop pages.

```powershell
python -m pip install -r requirements.txt
python -m pip install playwright
python -m playwright install chromium
node --check chat.js
python -m py_compile translate.py bridge.py launch.py test_chat.py
python -X utf8 -m unittest test_chat.py -v
```

The tests use temporary storage, real Windows DPAPI, mocked providers and synthetic app pages. They do not install the companion, restart the live bridge or verify a hosted model's availability. Keep credentials, databases, logs and local screenshots out of contributions.

## License

[MIT](LICENSE) © 2026 ChatTranslate Contributors.
