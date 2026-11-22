<script lang="ts">
  import { CURRENCIES, fetchRates, parseAmount, type Conversion, type Rates } from './currency';
  import SectionTitle from './SectionTitle.svelte';
  import Spinner from './Spinner.svelte';

  // The search's conversion, which the fields start from. Editing them converts in place without a new search.
  let { conversion }: { conversion: Conversion } = $props();

  // svelte-ignore state_referenced_locally
  let amountText = $state(String(conversion.amount));
  // svelte-ignore state_referenced_locally
  let from = $state(conversion.from);
  // svelte-ignore state_referenced_locally
  let to = $state(conversion.to);
  let rates = $state.raw<Rates | null>(null);
  let error = $state<string | null>(null);

  $effect(() => {
    const base = from;
    let current = true;
    error = null;
    fetchRates(base).then(
      (next) => {
        if (current) rates = next;
      },
      (failure: Error) => {
        if (current) error = failure.message;
      },
    );
    return () => (current = false);
  });

  const names = new Intl.DisplayNames('en', { type: 'currency' });
  const amount = $derived(parseAmount(amountText.trim()));
  // Rates for another base can still be showing while the new ones load.
  const rate = $derived(rates?.base === from ? rates.rates[to] : undefined);
  const result = $derived(amount !== undefined && rate !== undefined ? amount * rate : undefined);

  // Small values keep enough digits to mean something, so 1 HUF in EUR isn't shown as 0.00.
  function format(value: number, code: string): string {
    const options: Intl.NumberFormatOptions = { style: 'currency', currency: code, currencyDisplay: 'code' };
    if (Math.abs(value) < 1 && value !== 0) {
      options.maximumSignificantDigits = 4;
    } else {
      options.maximumFractionDigits = Math.abs(value) >= 1000 ? 0 : 2;
    }
    return new Intl.NumberFormat(undefined, options).format(value);
  }

  function rateText(value: number): string {
    return new Intl.NumberFormat(undefined, { maximumSignificantDigits: 5 }).format(value);
  }

  function formatDate(date: string): string {
    const parsed = new Date(`${date}T12:00:00Z`);
    return Number.isNaN(parsed.getTime())
      ? date
      : parsed.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function swap() {
    [from, to] = [to, from];
  }

  const field =
    'border-b border-line-strong bg-transparent py-1 text-text outline-none focus:border-accent focus-visible:outline-none';
</script>

<section class="appear mb-8" aria-label="Currency conversion">
  <SectionTitle title="Currency">
    {#snippet aside()}
      {#if rates?.base === from}<span class="truncate">ECB rate of {formatDate(rates.date)}</span>{/if}
    {/snippet}
  </SectionTitle>

  <p class="text-muted">
    {amount !== undefined ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(amount) : '—'}
    {from} =
  </p>
  <p class="font-serif text-[2rem]/tight wrap-anywhere" aria-live="polite">
    {#if result !== undefined}
      {format(result, to)}
    {:else if error}
      <span class="text-base text-danger">{error}</span>
    {:else if amount === undefined}
      <span class="text-base text-muted">Type an amount to convert.</span>
    {:else}
      <span class="flex items-center gap-2 py-2 font-sans text-base text-muted"><Spinner /> Loading rates…</span>
    {/if}
  </p>
  <p class="mt-1 text-sm text-muted">
    {#if rate !== undefined}
      1 {from} = {rateText(rate)} {to} · 1 {to} = {rateText(1 / rate)} {from}
    {:else}
      &nbsp;
    {/if}
  </p>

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
      <select class={[field, 'text-base']} bind:value={from}>
        {#each CURRENCIES as code (code)}
          <option class="bg-surface text-text" value={code}>{code} · {names.of(code)}</option>
        {/each}
      </select>
    </label>
    <button class="py-1 font-bold" type="button" aria-label="Swap currencies" onclick={swap}>&lt;&gt;</button>
    <label class="flex flex-col text-[0.8rem] text-muted">
      To
      <select class={[field, 'text-base']} bind:value={to}>
        {#each CURRENCIES as code (code)}
          <option class="bg-surface text-text" value={code}>{code} · {names.of(code)}</option>
        {/each}
      </select>
    </label>
  </div>

  <p class="mt-3 text-[0.8rem] text-muted">
    European Central Bank reference rates, published on working days around 16:00 CET, through
    <a href="https://frankfurter.dev" rel="noreferrer">Frankfurter</a>. Banks and card networks add their own margin.
  </p>
</section>
