<script lang="ts">
  // "− n +" with a number that can be typed.
  import { MAX_COUNT } from "../../../data/collections";

  let {
    n,
    total,
    label,
    onset,
  }: {
    n: number;
    /** Copies of all printings, shown as "(3)" if it differs. */
    total?: number;
    label: string;
    onset: (n: number) => void;
  } = $props();

  function typed(e: Event & { currentTarget: HTMLInputElement }) {
    const text = e.currentTarget.value.trim();
    if (/^\d+$/.test(text)) onset(Math.min(MAX_COUNT, Number(text)));
    // Also when nothing changed ("abc", "1000" at 999): show what is stored.
    e.currentTarget.value = String(n);
  }
</script>

<div class="step" role="group" aria-label="{label}: Anzahl">
  <button onclick={() => onset(n - 1)} disabled={n === 0} aria-label="Eine weniger">−</button>
  <span class="value">
    <input
      value={n}
      inputmode="numeric"
      maxlength="3"
      aria-label="Anzahl"
      onfocus={(e) => e.currentTarget.select()}
      onchange={typed}
      onkeydown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
    {#if total !== undefined && total !== n}<small title="Alle Drucke zusammen">({total})</small>{/if}
  </span>
  <button onclick={() => onset(n + 1)} disabled={n >= MAX_COUNT} aria-label="Eine mehr">+</button>
</div>

<style>
  .step {
    display: grid;
    grid-template-columns: minmax(26px, 1fr) minmax(0, auto) minmax(26px, 1fr);
    align-items: stretch;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--bg-sunken);
  }
  button {
    min-height: 34px;
    padding: 0;
    border: 0;
    background: none;
    font-size: 18px;
    line-height: 1;
  }
  button:hover:not(:disabled) {
    background: rgb(79 195 255 / 14%);
  }
  button:disabled {
    opacity: 0.3;
    cursor: default;
  }
  .value {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
  }
  input {
    width: 32px;
    min-width: 0;
    padding: 0;
    border: 0;
    background: none;
    text-align: center;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  small {
    margin-left: -6px;
    color: var(--text-dim);
    font-size: 12px;
  }
</style>
