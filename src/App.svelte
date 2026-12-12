<script>
  import { Badge, Button, SegmentedControl, SelectField, Slider, TextField, Toaster, toast } from '@monos/ui';
  import { Check, Copy, Download, Moon, Play, RotateCcw, Sun, Trash2, Upload } from 'lucide-svelte';
  import {
    createEntry,
    parseCassette,
    seedTape,
    serializeCassette,
    simulate,
    summarize,
  } from './lib/timeMachine.js';

  const MODE_KEY = 'api-time-machine:mode';

  let mode = typeof document !== 'undefined' ? document.documentElement.getAttribute('data-mode') || 'dark' : 'dark';

  // Recording form
  let method = 'GET';
  let targetUrl = 'https://jsonplaceholder.typicode.com/posts/1';
  let requestBody = '';
  let sending = false;

  // Tape
  let entries = seedTape();
  let selectedId = entries[0]?.id ?? null;
  let importInputEl = null;

  // Simulation options
  let failure = 'none';
  let errorStatus = '503';
  let delayMs = 250;
  let jitterMs = 100;
  let driftMode = 'none';
  let driftField = 'name';
  let driftTo = 'displayName';
  let replaying = false;
  let result = null;
  let resultError = null;
  let copiedSnippet = false;

  const methodOptions = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => ({ value: m, label: m }));
  const failureOptions = [
    { value: 'none', label: 'None' },
    { value: 'http', label: 'HTTP error' },
    { value: 'network', label: 'Drop' },
    { value: 'offline', label: 'Offline' },
  ];
  const errorStatusOptions = ['500', '502', '503', '429', '404'].map((s) => ({ value: s, label: s }));
  const driftOptions = [
    { value: 'none', label: 'No drift' },
    { value: 'drop-field', label: 'Drop field' },
    { value: 'rename-field', label: 'Rename field' },
    { value: 'change-type', label: 'Change type' },
  ];

  $: selected = entries.find((e) => e.id === selectedId) ?? null;
  $: summary = summarize(entries);
  $: needsBody = ['POST', 'PUT', 'PATCH'].includes(method);

  function statusTone(status) {
    if (status === 0 || status >= 500) return 'danger';
    if (status >= 400) return 'warning';
    if (status >= 300) return 'accent';
    return 'success';
  }

  function simOptions() {
    return {
      delayMs,
      jitterMs,
      failure,
      errorStatus: Number(errorStatus),
      contract: driftMode === 'none' ? null : { mode: driftMode, field: driftField, to: driftTo },
    };
  }

  async function sendAndRecord() {
    const url = targetUrl.trim();
    if (!url) {
      toast({ title: 'Enter a URL first', tone: 'danger', duration: 2000 });
      return;
    }
    sending = true;
    const started = performance.now();
    try {
      const res = await fetch(url, {
        method,
        headers: needsBody && requestBody.trim() ? { 'content-type': 'application/json' } : undefined,
        body: needsBody && requestBody.trim() ? requestBody : undefined,
      });
      const text = await res.text();
      const headers = {};
      res.headers.forEach((value, key) => {
        headers[key] = value;
      });
      const entry = createEntry({
        method,
        url,
        status: res.status,
        headers,
        body: text.slice(0, 200_000),
        durationMs: performance.now() - started,
      });
      entries = [...entries, entry];
      selectedId = entry.id;
      result = null;
      resultError = null;
      toast({ title: `Recorded ${res.status} in ${entry.durationMs}ms`, duration: 2000 });
    } catch (err) {
      const entry = createEntry({
        method,
        url,
        status: 0,
        error: `${err?.name || 'Error'}: ${err?.message || err} (often CORS: the API did not allow this origin)`,
        durationMs: performance.now() - started,
      });
      entries = [...entries, entry];
      selectedId = entry.id;
      result = null;
      resultError = null;
      toast({ title: 'Request failed, recorded as a failure entry', tone: 'danger', duration: 3200 });
    } finally {
      sending = false;
    }
  }

  async function replay() {
    if (!selected || replaying) return;
    replaying = true;
    result = null;
    resultError = null;
    try {
      result = await simulate(selected, simOptions());
    } catch (err) {
      resultError = err;
    } finally {
      replaying = false;
    }
  }

  function buildSnippet() {
    if (!selected) return '';
    const lines = [`// Replayed from an API Time Machine recording: ${selected.method} ${selected.path}`];
    if (delayMs > 0 || jitterMs > 0) {
      lines.push(`await new Promise((r) => setTimeout(r, ${delayMs})); // + up to ${jitterMs}ms jitter`);
    }
    if (failure === 'offline' || failure === 'network') {
      lines.push(`throw new Error('${failure === 'offline' ? 'Simulated offline' : 'Simulated network drop'}');`);
      return lines.join('\n');
    }
    const status = failure === 'http' ? Number(errorStatus) : selected.status;
    let bodyLiteral;
    try {
      bodyLiteral = JSON.stringify(JSON.parse(selected.body), null, 2);
    } catch {
      bodyLiteral = JSON.stringify(selected.body);
    }
    lines.push(`return new Response(${bodyLiteral}, { status: ${status} });`);
    return lines.join('\n');
  }

  async function copyText(text, onCopied) {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      area.remove();
    }
    if (ok) onCopied();
    toast(ok ? { title: 'Copied', duration: 1600 } : { title: 'Clipboard blocked', tone: 'danger', duration: 2000 });
  }

  function downloadCassette() {
    const blob = new Blob([serializeCassette(entries)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'api-time-machine-cassette.json';
    link.click();
    URL.revokeObjectURL(url);
    toast({ title: 'Cassette downloaded', duration: 1800 });
  }

  async function importCassette(event) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    try {
      const parsed = parseCassette(await file.text());
      entries = parsed;
      selectedId = parsed[0]?.id ?? null;
      result = null;
      resultError = null;
      toast({ title: `Imported ${parsed.length} recordings`, tone: 'success', duration: 2000 });
    } catch (err) {
      toast({ title: 'Import failed', description: err.message, tone: 'danger', duration: 4000 });
    }
  }

  function deleteSelected() {
    if (!selectedId) return;
    entries = entries.filter((e) => e.id !== selectedId);
    selectedId = entries[0]?.id ?? null;
    result = null;
    resultError = null;
  }

  function toggleMode() {
    mode = mode === 'light' ? 'dark' : 'light';
    const root = document.documentElement;
    root.classList.add('theme-switching');
    root.setAttribute('data-mode', mode);
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-switching')));
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  }
</script>

<div class="flex min-h-screen flex-col bg-canvas font-mono text-ink">
  <header class="border-b border-line bg-canvas px-3 py-2.5 sm:px-5">
    <div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
      <div class="flex min-w-0 items-center gap-2.5">
        <span class="text-sm font-semibold sm:text-base">api-time-machine</span>
        <span class="hidden text-xs text-ink-faint md:inline">| Record. Replay. Recreate outages.</span>
      </div>
      <Button variant="secondary" size="sm" class="px-2" on:click={toggleMode} aria-label="Toggle color mode" title="Toggle light / dark">
        {#if mode === 'light'}
          <Moon class="h-3.5 w-3.5" />
        {:else}
          <Sun class="h-3.5 w-3.5" />
        {/if}
      </Button>
    </div>
  </header>

  <main class="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 px-3 py-4 sm:px-5 lg:grid-cols-[420px_minmax(0,1fr)] lg:items-start">
    <div class="space-y-4">
      <section class="rounded-ui border border-line bg-surface p-3.5" aria-label="Record a request">
        <h2 class="mb-2.5 text-xs font-semibold uppercase tracking-wider">Record a request</h2>
        <div class="space-y-2.5">
          <div class="flex gap-2">
            <SelectField label="Method" variant="boxed" size="sm" options={methodOptions} bind:value={method} />
          </div>
          <TextField label="URL" variant="boxed" size="sm" placeholder="https://api.example.com/v1/users/42" bind:value={targetUrl} />
          {#if needsBody}
            <TextField label="Request body (JSON, optional)" variant="boxed" size="sm" placeholder={'{"name":"Ada"}'} bind:value={requestBody} />
          {/if}
        </div>
        <Button variant="primary" size="sm" full class="mt-3" on:click={sendAndRecord} loading={sending} disabled={sending}>
          <RotateCcw class="h-3.5 w-3.5" />
          <span>{sending ? 'Recording...' : 'Send and record'}</span>
        </Button>
        <p class="mt-2 text-xs leading-relaxed text-ink-faint">
          The request runs from this browser, so it needs a CORS-enabled API. Failures (including CORS blocks) are
          recorded as failure entries you can replay later.
        </p>
      </section>

      <section class="rounded-ui border border-line bg-surface p-3.5" aria-label="Cassette tape">
        <div class="mb-2.5 flex items-center justify-between gap-2">
          <h2 class="text-xs font-semibold uppercase tracking-wider">Tape</h2>
          <span class="text-xs text-ink-faint tabular-nums">{summary.count} recordings · {summary.errors} errors</span>
        </div>
        {#if entries.length === 0}
          <p class="text-xs text-ink-faint">Tape is empty. Record something above or import a cassette.</p>
        {:else}
          <div class="max-h-80 space-y-1 overflow-y-auto pr-0.5">
            {#each entries as entry}
              <button
                type="button"
                aria-pressed={selectedId === entry.id}
                on:click={() => {
                  selectedId = entry.id;
                  result = null;
                  resultError = null;
                }}
                class="flex w-full items-center gap-2 rounded-ui border bg-canvas px-2.5 py-1.5 text-left transition-colors duration-fast {selectedId === entry.id ? 'border-ink' : 'border-line hover:border-ink-soft'}"
              >
                <Badge tone="neutral">{entry.method}</Badge>
                <span class="min-w-0 flex-1 truncate text-xs">{entry.path}</span>
                <span class="text-[11px] text-ink-faint tabular-nums">{entry.durationMs}ms</span>
                <Badge tone={statusTone(entry.status)}>{entry.status === 0 ? 'ERR' : entry.status}</Badge>
              </button>
            {/each}
          </div>
        {/if}
        <div class="mt-3 flex gap-2 border-t border-line pt-3">
          <Button variant="secondary" size="sm" class="flex-1" on:click={downloadCassette} disabled={entries.length === 0}>
            <Download class="h-3.5 w-3.5" />
            <span>Export cassette</span>
          </Button>
          <Button variant="secondary" size="sm" class="flex-1" on:click={() => importInputEl?.click()}>
            <Upload class="h-3.5 w-3.5" />
            <span>Import</span>
          </Button>
          <Button variant="danger" size="sm" class="px-2" on:click={deleteSelected} disabled={!selected} aria-label="Delete selected recording" title="Delete selected recording">
            <Trash2 class="h-3.5 w-3.5" />
          </Button>
          <input bind:this={importInputEl} type="file" accept=".json,application/json" class="sr-only" tabindex="-1" aria-hidden="true" on:change={importCassette} />
        </div>
      </section>
    </div>

    <section class="min-w-0 space-y-4" aria-label="Replay simulator">
      {#if selected}
        <div class="rounded-ui border border-line bg-surface p-3.5">
          <div class="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{selected.method}</Badge>
            <h1 class="min-w-0 truncate text-sm font-bold">{selected.path}</h1>
            <Badge tone={statusTone(selected.status)}>{selected.status === 0 ? 'FAILED' : selected.status}</Badge>
            <span class="text-xs text-ink-faint tabular-nums">recorded {selected.durationMs}ms · {selected.body.length} bytes</span>
          </div>
          {#if selected.url.startsWith('http')}
            <p class="mt-1 truncate text-xs text-ink-faint" title={selected.url}>{selected.url}</p>
          {/if}
          {#if selected.error}
            <p class="mt-2 rounded-ui bg-canvas px-3 py-2 text-xs text-danger-text">{selected.error}</p>
          {/if}

          <h2 class="mb-2.5 mt-5 text-xs font-semibold uppercase tracking-wider">Simulate</h2>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <SegmentedControl options={failureOptions} bind:value={failure} label="Failure mode" size="sm" full />
              {#if failure === 'http'}
                <div class="mt-2">
                  <SelectField label="Error status" variant="boxed" size="sm" options={errorStatusOptions} bind:value={errorStatus} />
                </div>
              {/if}
            </div>
            <div class="space-y-3">
              <Slider label="Delay" bind:value={delayMs} min={0} max={2000} step={50} format={(v) => `${v}ms`} />
              <Slider label="Jitter" bind:value={jitterMs} min={0} max={1000} step={50} format={(v) => `+${v}ms`} />
            </div>
          </div>

          <h2 class="mb-2.5 mt-5 text-xs font-semibold uppercase tracking-wider">Contract drift</h2>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <SelectField label="Drift" variant="boxed" size="sm" options={driftOptions} bind:value={driftMode} />
            {#if driftMode !== 'none'}
              <TextField label="Field (dot path)" variant="boxed" size="sm" placeholder="user.name" bind:value={driftField} />
              {#if driftMode === 'rename-field'}
                <TextField label="New name" variant="boxed" size="sm" placeholder="displayName" bind:value={driftTo} />
              {/if}
            {/if}
          </div>

          <div class="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" size="sm" on:click={replay} loading={replaying} disabled={replaying}>
              <Play class="h-3.5 w-3.5" />
              <span>{replaying ? 'Replaying...' : 'Replay'}</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              on:click={() =>
                copyText(buildSnippet(), () => {
                  copiedSnippet = true;
                  setTimeout(() => (copiedSnippet = false), 1800);
                })}
            >
              {#if copiedSnippet}
                <Check class="h-3.5 w-3.5" />
              {:else}
                <Copy class="h-3.5 w-3.5" />
              {/if}
              <span>{copiedSnippet ? 'Copied' : 'Copy fetch snippet'}</span>
            </Button>
          </div>

          {#if resultError}
            <div class="mt-4 rounded-ui border border-danger px-3 py-2.5">
              <p class="text-xs font-bold uppercase tracking-wider text-danger-text">
                Simulated failure: {resultError.kind}
              </p>
              <p class="mt-1 text-xs text-ink-soft">{resultError.message}</p>
            </div>
          {:else if result}
            <div class="mt-4">
              <div class="flex flex-wrap items-center gap-2 text-xs text-ink-soft tabular-nums">
                <Badge tone={statusTone(result.status)}>{result.status}</Badge>
                <span>took {result.durationMs}ms</span>
                <span>{Object.keys(result.headers).length} headers</span>
                {#if result.headers['x-time-machine'] === 'simulated-error'}
                  <Badge tone="warning">simulated error</Badge>
                {:else}
                  <Badge tone="success">replayed</Badge>
                {/if}
              </div>
              <pre class="mt-2 max-h-80 overflow-auto whitespace-pre rounded-ui bg-canvas p-3 text-xs leading-relaxed text-ink-soft">{result.body}</pre>
            </div>
          {:else}
            <p class="mt-4 text-xs text-ink-faint">Press Replay to run this recording through the simulator above.</p>
          {/if}
        </div>
      {:else}
        <div class="rounded-ui border border-line bg-surface p-5">
          <p class="text-sm text-ink-soft">Select a recording on the tape, or record a new request.</p>
        </div>
      {/if}
    </section>
  </main>

  <footer class="px-5 pb-4 text-center text-xs text-ink-faint">
    Cassettes stay in this browser until you export them. Recordings replay with simulated delay, failure and drift on top.
  </footer>

  <Toaster position="bottom-right" />
</div>
