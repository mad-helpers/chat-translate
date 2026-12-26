# ChatTranslate v1.2.0 benchmark notes

26 December 2026 · [View all nine charts (PDF)](ChatTranslate-Benchmarks.pdf)

The nine images measure different parts of the translation workflow. A smaller text payload can still use more quota if the translator loads a large session. Read each percentage against its own baseline. No live provider requests were made for this review.

## 01 · Conversation text

The local 21–22 December audit contained 969 paired entries. Each unique block was counted once per language with o200k_base, including formatting. Only totals are shared.

| Paired text | Persian tokens | English tokens | Difference |
| --- | ---: | ---: | ---: |
| 75 prompts | 6,210 | 4,611 | 1,599 |
| 894 reply blocks | 84,132 | 64,454 | 19,678 |
| Total | 90,342 | 69,065 | 21,277 |

English used 23.6% fewer text tokens in these pairs. Translator calls, repeated history, system context, tools and hidden reasoning are outside this count.

## 02 · Matched examples

The [sample](data/examples.tsv) includes ten hand-written coding exchanges in six languages. The [token counts](data/counts.json) show inputs and outputs separately. Each exchange contains a question and a reply. We counted each separately with tiktoken and o200k_base. The dollar column repeats these ten exchanges 100 times at the standard [GPT-6.3 Astra API rates](https://developers.openai.com/api/docs/models/gpt-6.3-astra) of $8 per million input tokens and $40 per million output tokens. Wording and tokenizers affect the results. This small sample does not establish a general ranking of languages.

| Language | Input per 10 | Output per 10 | Total per 10 | USD per 1,000 |
| --- | ---: | ---: | ---: | ---: |
| English | 84 | 186 | 270 | 0.8112 |
| Chinese | 97 | 209 | 306 | 0.9136 |
| Spanish | 114 | 230 | 344 | 1.0112 |
| Arabic | 125 | 255 | 380 | 1.1200 |
| German | 126 | 262 | 388 | 1.1488 |
| Persian | 161 | 329 | 490 | 1.4448 |

## 03–04 · Antigravity

One controlled Gemini Helium Low trial recorded 0.04556% of a weekly allowance for direct Persian and 0.00554% for direct English. The previous translator alone used 0.01676%, the optimized translator used 0.00677% and a fully cached translation used zero additional quota. Adding the translation readings to the English reading gives the combined bars. The apparent advantage of about 0.033 percentage points falls inside the 0.037-point movement observed during separate idle checks. **One trial alone cannot prove a net quota saving on a shared account.**

In clean-window real usage on 26 December (10 calls while the main chat ran on Codex and Gemini idle drift was 0.000%), Antigravity translation averaged **0.00735% of weekly quota per call** (~0.74% per 100 calls, or ~1.2%/day across 804 calls over 5 days).

Across the full 5-day live audit (21–26 December 2026, 804 calls), Antigravity CLI translation totaled **32,320,927 tokens**: 21,489,255 cached input (66.5%), 10,335,719 uncached input (32.0%) and 495,953 output (1.5%). After the batching and warm-worker optimizations, Day 5 (26 December) reached **83.6% input prompt-cache reuse** and cut uncached input per call by **65%** (from 18,462 to 6,452 tokens/call). Token counts have no fixed quota conversion. See [Antigravity plans](https://antigravity.google/docs/plans/).

## 05–06 · Codex

For each of the ten synthetic Persian exchanges, we modeled one prompt translation into English and one answer translation back to Persian. The v1.1.0 prompt builder produced 1,714 input tokens across 20 calls, including instructions. Supplied target texts totaled 413 output tokens. We used an offline translator stub. These counts do not measure live Codex billing, latency or translation quality.

For 1,000 exchanges we multiplied by 100. Standard [Codex credits](https://developers.openai.com/codex/pricing/) per million input and output tokens were 200 and 1,000 for Astra, and 2.5 and 12.5 for Luna. Alternative API pricing uses the Astra rates above and [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) at $0.10 and $0.50 per million. The two columns describe separate billing options.

| Route | Credits | API USD |
| --- | ---: | ---: |
| Persian directly | 36.12 | 1.44480 |
| English directly | 20.28 | 0.81120 |
| Luna translation alone | 0.94475 | 0.03779 |
| English plus Luna | 21.22475 | 0.84899 |

The modeled text cost falls 41.2% relative to direct Persian. Extra uncached Luna input adds $0.0002 per additional token averaged across 2,000 calls. The two routes break even at about 2,979 extra tokens per call. This calculation holds outputs constant and excludes CLI overhead beyond the modeled input, history, tools, reasoning, retries and cache discounts. Actual subscription savings remain unknown.

## 07 · Free API keys

The [OpenRouter free router](https://openrouter.ai/openrouter/free) and [NVIDIA NIM developer prototyping](https://docs.api.nvidia.com/nim/docs/product) examples assume eligible free access. Each uses the same offline estimate of 20 calls and 1,714 input plus 413 output tokens per ten exchanges. Actual provider tokenizers and model selection can differ. The $0 fee applies only to qualifying translation requests. The paid Astra assistant still costs an estimated $0.8112 per 1,000 English exchanges, 43.9% below direct Persian for this text sample. Check [OpenRouter limits](https://openrouter.ai/docs/api-reference/limits) and the applicable developer terms before relying on free access.

## 08 · Translation requests

An offline replay used 868 eligible English reply blocks destined for Persian. The previous queue took up to six blocks per request and v1.1.0 takes up to 16. Both used the same 4,500-character ceiling.

| Blocks ready together | Previous calls | New calls | Previous prompt tokens | New prompt tokens |
| --- | ---: | ---: | ---: | ---: |
| 1 | 868 | 868 | 138,752 | 136,646 |
| 4 | 217 | 217 | 81,491 | 79,385 |
| 12 | 145 | 73 | 74,935 | 66,269 |
| Full queue | 145 | 55 | 74,935 | 64,625 |

The full queue used 62.1% fewer calls and 13.8% fewer prompt tokens. With four ready blocks, prompt tokens fell 2.6% and the call count stayed unchanged. This replay measures request construction only.

## 09 · Screen scanning and local send speed

A local Chromium fixture displayed 50 cached translated replies in a simulated T3 Code screen. Before each scan, a temporary span was inserted and removed in each reply. We timed synchronous scanning with performance.now(), alternating builds after three warm-ups per build. All 50 replies remained visible. Across 15 timed scans per build the median fell from 7.9 ms at commit 0dc7e03 to 3.4 ms, a 57% reduction. See the [individual timing measurements](data/timing.json).

In a simulated long thread with 800 translated paragraphs and an instant translator stub, v1.2.0 local send overhead dropped from **47 ms to 19 ms** in T3 Code and from **99 ms to 21 ms** in Antigravity by avoiding full-thread layer refreshes during submission. Hardware and page structure affect timing. Network time and provider response time were excluded.
