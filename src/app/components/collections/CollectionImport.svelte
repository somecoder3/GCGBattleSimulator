<script lang="ts">
  import type { CardPool } from "../../../data/cards";
  import { readList } from "../../lib/collectionlist";
  import { modal } from "../../lib/modal";

  let {
    pool,
    onimport,
    onclose,
  }: {
    pool: CardPool;
    onimport: (counts: Record<string, number>, mode: "add" | "replace", unknown: string[]) => void;
    onclose: () => void;
  } = $props();

  const PLACEHOLDER = "2x GD06-004\n1x GD06-002-ALT1\n…";
  let text = $state("");
  let mode = $state<"add" | "replace">("add");
  let info = $state<string>();
  let canPaste = $state(typeof navigator !== "undefined" && !!navigator.clipboard?.readText);

  async function paste() {
    try {
      text = await navigator.clipboard.readText();
      info = undefined;
    } catch {
      canPaste = false;
      info = "Kein Zugriff auf die Zwischenablage – bitte selbst einfügen.";
    }
  }

  function run() {
    const { counts, unknown } = readList(text, pool);
    if (!Object.keys(counts).length) {
      info = "Keine Karten erkannt.";
      return;
    }
    onimport(counts, mode, unknown);
    onclose();
  }
</script>

<dialog
  use:modal
  {@attach (node: HTMLDialogElement) => node.showModal()}
  {onclose}
  onclick={(e) => e.target === e.currentTarget && onclose()}
  aria-labelledby="import-title"
>
  <h2 id="import-title">Liste importieren</h2>
  <p>Aus der Scanner-App, ExBurst (CSV, Spalte „Owned“), Limitless oder einfach Anzahl und Kartennummer.</p>
  <textarea bind:value={text} rows="10" aria-label="Kartenliste" placeholder={PLACEHOLDER}></textarea>
  {#if canPaste}<button class="btn" onclick={paste}>Aus Zwischenablage einfügen</button>{/if}
  <div class="mode">
    <label><input type="radio" bind:group={mode} value="add" /> Zu den vorhandenen hinzufügen</label>
    <label><input type="radio" bind:group={mode} value="replace" /> Collection durch die Liste ersetzen</label
    >
  </div>
  {#if info}<p class="warn" role="alert">{info}</p>{/if}
  <div class="actions">
    <button class="btn primary" onclick={run} disabled={!text.trim()}
      >{mode === "add" ? "Hinzufügen" : "Ersetzen"}</button
    >
    <button class="btn" onclick={onclose}>Abbrechen</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(520px, calc(100vw - 32px));
    padding: 20px;
    border: 1px solid var(--line);
    border-radius: 14px;
    background: var(--bg-raised);
    color: var(--text);
    box-shadow: var(--shadow);
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 60%);
  }
  h2 {
    margin: 0 0 6px;
    font-size: 18px;
  }
  p {
    margin: 0 0 12px;
    color: var(--text-dim);
    font-size: 14px;
  }
  .warn {
    color: #ffd166;
  }
  textarea {
    width: 100%;
    margin-bottom: 8px;
    padding: 8px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--bg-sunken);
    color: inherit;
    font: inherit;
  }
  .mode {
    display: grid;
    gap: 6px;
    margin: 12px 0;
  }
  .actions {
    display: flex;
    gap: 8px;
  }
  .btn {
    min-height: 36px;
    padding: 6px 14px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--bg-sunken);
  }
  .btn.primary {
    border-color: var(--accent-strong);
    background: var(--accent-strong);
    color: #fff;
    font-weight: 600;
  }
  .btn:disabled {
    opacity: 0.5;
  }
</style>
