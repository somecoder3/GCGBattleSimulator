<script lang="ts">
  // Name, colour and visibility of a new or existing collection; an existing one can also be deleted.
  import { COLLECTION_LIMITS } from "../../../data/collections";
  import { COLLECTION_COLORS } from "../../lib/collections.svelte";
  import { modal } from "../../lib/modal";

  let {
    title,
    start,
    button,
    onsave,
    ondelete,
    onclose,
  }: {
    title: string;
    start: { name: string; color: string; private: boolean };
    button: string;
    onsave: (v: { name: string; color: string; private: boolean }) => void;
    ondelete?: () => void;
    onclose: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  let name = $state(start.name);
  // svelte-ignore state_referenced_locally
  let color = $state(start.color);
  // svelte-ignore state_referenced_locally
  let hidden = $state(start.private);
  let deleting = $state(false);

  function save(e: SubmitEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    onsave({ name: name.trim(), color: color.toLowerCase(), private: hidden });
    onclose();
  }
</script>

<dialog
  use:modal
  {@attach (node: HTMLDialogElement) => {
    node.showModal();
    node.querySelector<HTMLInputElement>("input[name=title]")?.focus({ preventScroll: true });
  }}
  {onclose}
  onclick={(e) => e.target === e.currentTarget && onclose()}
  aria-labelledby="collection-title"
>
  {#if deleting}
    <h2 id="collection-title">Collection löschen?</h2>
    <p>
      „{start.name}“ wird mit allen Karten gelöscht, auch auf deinen anderen Geräten. Das lässt sich nicht
      rückgängig machen.
    </p>
    <div class="actions">
      <button class="btn danger solid" onclick={() => (ondelete?.(), onclose())}>Löschen</button>
      <button class="btn" onclick={() => (deleting = false)}>Abbrechen</button>
    </div>
  {:else}
    <form onsubmit={save}>
      <h2 id="collection-title">{title}</h2>
      <label class="field">
        <span>Name</span>
        <input
          name="title"
          bind:value={name}
          maxlength={COLLECTION_LIMITS.name}
          placeholder="z. B. Sammlung, Wunschliste"
          required
        />
      </label>
      <div class="field">
        <span>Farbe</span>
        <div class="colors" role="group" aria-label="Farbe">
          {#each COLLECTION_COLORS as c (c)}
            <button
              type="button"
              class="dot"
              style:background={c}
              aria-label="Farbe {c}"
              aria-pressed={color === c}
              onclick={() => (color = c)}
            ></button>
          {/each}
          <label class="own" class:on={!COLLECTION_COLORS.includes(color)} title="Eigene Farbe">
            <input type="color" bind:value={color} aria-label="Eigene Farbe" />
          </label>
        </div>
      </div>
      <label class="check">
        <input type="checkbox" bind:checked={hidden} />
        <span>Privat <small>Andere angemeldete Spieler sehen diese Collection nicht.</small></span>
      </label>
      <div class="actions">
        <button class="btn primary" disabled={!name.trim()}>{button}</button>
        <button type="button" class="btn" onclick={onclose}>Abbrechen</button>
        {#if ondelete}<button type="button" class="btn danger" onclick={() => (deleting = true)}
            >Löschen …</button
          >{/if}
      </div>
    </form>
  {/if}
</dialog>

<style>
  dialog {
    width: min(440px, calc(100vw - 32px));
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
    margin: 0 0 12px;
    font-size: 18px;
  }
  p {
    margin: 0 0 16px;
    color: var(--text-dim);
  }
  .field {
    display: grid;
    gap: 4px;
    margin-bottom: 14px;
  }
  .field > span {
    color: var(--text-dim);
    font-size: 13px;
  }
  .field > input {
    min-height: 38px;
    padding: 4px 10px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--bg-sunken);
  }
  .colors {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .dot,
  .own {
    width: 34px;
    height: 34px;
    padding: 0;
    border: 2px solid transparent;
    border-radius: 10px;
    cursor: pointer;
  }
  .own {
    display: block;
    overflow: hidden;
    background: conic-gradient(#ff5d6c, #f5c451, #3fbf6f, #4fc3ff, #a66bff, #ff5d6c);
  }
  .own input {
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    opacity: 0;
    cursor: pointer;
  }
  .own.on input {
    opacity: 1;
  }
  .dot[aria-pressed="true"],
  .own.on {
    border-color: #fff;
    box-shadow: 0 0 0 2px var(--accent);
  }
  .check {
    display: flex;
    gap: 10px;
    margin-bottom: 18px;
  }
  .check small {
    display: block;
    color: var(--text-dim);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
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
  .btn.danger {
    margin-left: auto;
    color: var(--danger);
  }
  .btn.danger.solid {
    margin-left: 0;
    border-color: var(--danger);
    background: var(--danger);
    color: #fff;
  }
  .btn:disabled {
    opacity: 0.5;
  }
</style>
