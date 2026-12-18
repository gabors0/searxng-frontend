<script lang="ts">
  import { convert, formatValue, formula, parseSigned, unitById, UNITS, type Unit, type UnitConversion } from './units';
  import SectionTitle from '../SectionTitle.svelte';

  // The search's conversion, which the fields start from. Editing them converts in place without a new search.
  let { match }: { match: UnitConversion } = $props();

  // svelte-ignore state_referenced_locally
  let amountText = $state(String(match.amount));
  // svelte-ignore state_referenced_locally
  let from = $state(match.from);
  // svelte-ignore state_referenced_locally
  let to = $state(match.to);

  // The selects only offer units of the kind that was asked about.
  // svelte-ignore state_referenced_locally
  const category = unitById(match.from)!.category;
  const groups = new Map<string, Unit[]>();
  for (const unit of UNITS) {
    if (unit.category === category) groups.set(unit.group, [...(groups.get(unit.group) ?? []), unit]);
  }

  const amount = $derived(parseSigned(amountText));
  const result = $derived(amount === undefined ? null : convert(amount, from, to));

  function swap() {
    [from, to] = [to, from];
  }

  const field =
    'border-b border-line-strong bg-transparent py-1 text-text outline-none focus:border-accent focus-visible:outline-none';
</script>

{#snippet options()}
  {#each groups as [group, units] (group)}
    <optgroup class="bg-surface text-text" label={group}>
      {#each units as unit (unit.id)}
        <option class="bg-surface text-text" value={unit.id}>
          {unit.symbol === unit.label ? unit.label : `${unit.symbol} · ${unit.label}`}
        </option>
      {/each}
    </optgroup>
  {/each}
{/snippet}

<section class="appear mb-8" aria-label="Unit conversion">
  <SectionTitle title="Units">
    {#snippet aside()}<span class="truncate capitalize">{category}</span>{/snippet}
  </SectionTitle>

  <p class="text-muted">
    {amount !== undefined ? formatValue(amount) : '—'}
    {unitById(from)!.symbol} =
  </p>
  <p class="font-serif text-[2rem]/tight wrap-anywhere" aria-live="polite">
    {#if result !== null}
      {formatValue(result)}
      {unitById(to)!.symbol}
    {:else}
      <span class="text-base text-muted">Type an amount to convert.</span>
    {/if}
  </p>
  <p class="mt-1 text-sm text-muted">{formula(from, to)}</p>

  <div class="mt-3 flex flex-wrap items-end gap-x-3 gap-y-2">
    <label class="flex flex-col text-[0.8rem] text-muted">
      Amount
      <input
        class={[field, 'w-36 text-base']}
        type="text"
        inputmode="decimal"
        autocomplete="off"
        spellcheck="false"
        bind:value={amountText}
        aria-invalid={amount === undefined}
      />
    </label>
    <label class="flex flex-col text-[0.8rem] text-muted">
      From
      <select class={[field, 'text-base']} bind:value={from}>{@render options()}</select>
    </label>
    <button class="py-1 font-bold" type="button" aria-label="Swap units" onclick={swap}>&lt;&gt;</button>
    <label class="flex flex-col text-[0.8rem] text-muted">
      To
      <select class={[field, 'text-base']} bind:value={to}>{@render options()}</select>
    </label>
  </div>
</section>
