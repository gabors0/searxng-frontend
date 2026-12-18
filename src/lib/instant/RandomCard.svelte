<script lang="ts">
  import {
    characterSets,
    DICE_LIMITS,
    generatePassword,
    loremIpsum,
    MAX_PARAGRAPHS,
    passwordBits,
    PASSWORD_LENGTH,
    pick,
    randomBetween,
    rollDice,
    strengthLabel,
    uuid,
    validDice,
    type RandomMatch,
  } from './random';
  import SectionTitle from '../SectionTitle.svelte';

  // The search's request, which the controls start from. Editing them redraws in place without a new search.
  // repeat goes up when the same query is searched again, as pressing Enter in the search box does.
  let { match, repeat = 0 }: { match: RandomMatch; repeat?: number } = $props();

  // Each roll is a new round, from Again or from searching again; the results below are drawn again when it or
  // their settings change.
  let rerolls = $state(0);
  // svelte-ignore state_referenced_locally
  const firstRepeat = repeat;
  const round = $derived(rerolls + repeat - firstRepeat);

  // svelte-ignore state_referenced_locally
  let count = $state<number | null>(match.mode === 'dice' ? match.count : 1);
  // svelte-ignore state_referenced_locally
  let sides = $state<number | null>(match.mode === 'dice' ? match.sides : 6);
  // svelte-ignore state_referenced_locally
  let modifier = $state<number | null>(match.mode === 'dice' ? match.modifier : 0);

  // svelte-ignore state_referenced_locally
  let minText = $state(String(match.mode === 'number' ? match.min : 1));
  // svelte-ignore state_referenced_locally
  let maxText = $state(String(match.mode === 'number' ? match.max : 100));
  let decimals = $state(0);

  // svelte-ignore state_referenced_locally
  let length = $state(match.mode === 'password' ? match.length : PASSWORD_LENGTH.initial);
  let chosen = $state({ upper: true, lower: true, digits: true, symbols: true });
  let avoidLookAlikes = $state(false);

  let uuidCount = $state(1);

  // svelte-ignore state_referenced_locally
  let paragraphCount = $state<number | null>(match.mode === 'lorem' ? match.paragraphs : 3);

  let copied = $state<string | null>(null);

  const coin = $derived.by(() => (void round, pick(['Heads', 'Tails'])));
  const letter = $derived.by(() => (void round, pick('ABCDEFGHIJKLMNOPQRSTUVWXYZ')));

  const roll = $derived.by(() => {
    void round;
    // An emptied field reads as null, and only the modifier may be left out.
    const [n, s, m] = [count ?? 0, sides ?? 0, modifier ?? 0];
    if (!validDice(n, s, m)) return null;
    const faces = rollDice(n, s);
    return { faces, modifier: m, total: faces.reduce((sum, face) => sum + face, m) };
  });

  // The dice tumble in one after another, as one wave of about the same length however many there are.
  function dieStep(count: number): string {
    return `${Math.min(40, 360 / Math.max(count, 1))}ms`;
  }

  function bound(text: string): number {
    const trimmed = text.trim().replace(',', '.');
    return trimmed === '' ? NaN : Number(trimmed);
  }

  const number = $derived.by(() => {
    void round;
    return randomBetween(bound(minText), bound(maxText), decimals)?.toFixed(decimals) ?? null;
  });

  const sets = $derived(characterSets(chosen, avoidLookAlikes));
  const password = $derived.by(() => (void round, generatePassword(length, sets)));
  const bits = $derived(passwordBits(length, sets));

  const uuids = $derived.by(() => (void round, Array.from({ length: uuidCount }, uuid)));

  const paragraphs = $derived.by(() => {
    void round;
    const n = paragraphCount ?? 0;
    return Number.isInteger(n) && n >= 1 && n <= MAX_PARAGRAPHS ? loremIpsum(n) : [];
  });

  const TITLES = {
    coin: 'Coin flip',
    dice: 'Dice',
    number: 'Random number',
    letter: 'Random letter',
    uuid: 'UUID',
    password: 'Password',
    lorem: 'Lorem ipsum',
  } as const;

  const copyable = $derived(
    match.mode === 'password'
      ? password
      : match.mode === 'uuid'
        ? uuids.join('\n')
        : match.mode === 'lorem'
          ? paragraphs.join('\n\n')
          : '',
  );

  function again() {
    rerolls++;
  }

  // Space and Enter re-roll from the card itself, and Enter from a typed field. Buttons and checkboxes keep
  // their own meaning for both.
  function onkeydown(event: KeyboardEvent) {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const { target } = event;
    const onCard = target === event.currentTarget && (event.key === ' ' || event.key === 'Enter');
    const inField =
      target instanceof HTMLInputElement && (target.type === 'text' || target.type === 'number') && event.key === 'Enter';
    if (!onCard && !inField) return;
    event.preventDefault();
    again();
  }

  // Refusals, such as on an insecure origin, are ignored: the value is there to select by hand.
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      return;
    }
    copied = value;
    setTimeout(() => {
      if (copied === value) copied = null;
    }, 1500);
  }

  const field =
    'border-b border-line-strong bg-transparent py-1 text-base text-text outline-none focus:border-accent focus-visible:outline-none';
  const label = 'flex flex-col text-[0.8rem] text-muted';
  const check = 'flex items-center gap-1.5';
</script>

<!-- Focusable so that Space and Enter can re-roll; the Again button does the same for everyone else. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<section class="appear mb-8" aria-label={TITLES[match.mode]} tabindex="0" {onkeydown}>
  <SectionTitle title={TITLES[match.mode]} />

  <div aria-live="polite">
    <!-- Replaced each round, so that a repeat of the last result is still announced. -->
    {#key round}
      {#if match.mode === 'coin'}
        <p class="font-serif text-[2rem]/tight"><span class={[round > 0 && 'flip']}>{coin}</span></p>
      {:else if match.mode === 'letter'}
        <p class={['font-serif text-[2rem]/tight', round > 0 && 'reroll']}>{letter}</p>
      {:else if match.mode === 'dice'}
        {#if roll}
          <p class={['font-serif text-[2rem]/tight', round > 0 && 'reroll']}>{roll.total}</p>
          <!--
            A tumbling die turns past its own box, so the list keeps room around the dice, given back by its margins,
            and a scroll bar doesn't flash up during each roll.
          -->
          <ul
            class={[
              '-mx-2 -mb-2 flex max-h-44 flex-wrap items-center gap-2 overflow-x-hidden overflow-y-auto p-2',
              round > 0 && 'tumble',
            ]}
            style:--die-step={dieStep(roll.faces.length)}
            aria-label="Each die"
          >
            {#each roll.faces as face, i (i)}
              <li
                class="min-w-9 rounded-lg border border-line-strong px-2 py-1 text-center font-mono"
                style:--die={i}
              >
                {face}
              </li>
            {/each}
            {#if roll.modifier}
              <li class="font-mono text-muted" style:--die={roll.faces.length}>
                {roll.modifier > 0 ? '+' : '−'}
                {Math.abs(roll.modifier)}
              </li>
            {/if}
          </ul>
        {:else}
          <p class="text-danger">
            Use 1–{DICE_LIMITS.count} dice with 2–{DICE_LIMITS.sides} sides and a modifier up to {DICE_LIMITS.modifier}.
          </p>
        {/if}
      {:else if match.mode === 'number'}
        {#if number !== null}
          <p class={['font-serif text-[2rem]/tight wrap-anywhere', round > 0 && 'reroll']}>{number}</p>
        {:else}
          <p class="text-danger">Type a smallest and a largest number, not too far apart.</p>
        {/if}
      {:else if match.mode === 'password'}
        {#if password}
          <p class={['font-mono text-2xl wrap-anywhere', round > 0 && 'reroll']}>{password}</p>
        {:else}
          <p class="text-danger">Pick at least one kind of character.</p>
        {/if}
      {:else if match.mode === 'uuid'}
        <ul class={['font-mono wrap-anywhere', uuidCount === 1 ? 'text-2xl' : 'text-base', round > 0 && 'reroll']}>
          {#each uuids as id (id)}
            <li>{id}</li>
          {/each}
        </ul>
      {:else if paragraphs.length}
        <div class={['flex max-h-96 flex-col gap-3 overflow-y-auto font-serif text-lg', round > 0 && 'reroll']}>
          {#each paragraphs as paragraph, i (i)}
            <p>{paragraph}</p>
          {/each}
        </div>
      {:else}
        <p class="text-danger">Ask for 1–{MAX_PARAGRAPHS} paragraphs.</p>
      {/if}
    {/key}
  </div>

  {#if match.mode === 'password' && password}
    <p class="mt-1 text-sm text-muted">{Math.floor(bits)} bits of entropy · {strengthLabel(bits)}</p>
  {/if}

  <div class="mt-3 flex flex-wrap items-end gap-x-4 gap-y-2">
    {#if match.mode === 'dice'}
      <label class={label}>
        Dice
        <input class={[field, 'w-20']} type="number" min="1" max={DICE_LIMITS.count} bind:value={count} />
      </label>
      <label class={label}>
        Sides
        <input class={[field, 'w-24']} type="number" min="2" max={DICE_LIMITS.sides} bind:value={sides} />
      </label>
      <label class={label}>
        Modifier
        <input
          class={[field, 'w-24']}
          type="number"
          min={-DICE_LIMITS.modifier}
          max={DICE_LIMITS.modifier}
          bind:value={modifier}
        />
      </label>
    {:else if match.mode === 'number'}
      <label class={label}>
        Smallest
        <input class={[field, 'w-32']} type="text" inputmode="decimal" autocomplete="off" bind:value={minText} />
      </label>
      <label class={label}>
        Largest
        <input class={[field, 'w-32']} type="text" inputmode="decimal" autocomplete="off" bind:value={maxText} />
      </label>
      <label class={label}>
        Decimal places
        <select class={field} bind:value={decimals}>
          {#each [0, 1, 2, 3, 4, 5, 6] as places (places)}
            <option class="bg-surface text-text" value={places}>{places}</option>
          {/each}
        </select>
      </label>
    {:else if match.mode === 'password'}
      <label class={[label, 'w-full max-w-md']}>
        Length: {length}
        <input
          class="accent-accent"
          type="range"
          min={PASSWORD_LENGTH.min}
          max={PASSWORD_LENGTH.max}
          bind:value={length}
        />
      </label>
      <fieldset class="flex w-full flex-wrap gap-x-4 gap-y-1 text-sm">
        <legend class="sr-only">Characters</legend>
        <label class={check}><input class="accent-accent" type="checkbox" bind:checked={chosen.upper} />A–Z</label>
        <label class={check}><input class="accent-accent" type="checkbox" bind:checked={chosen.lower} />a–z</label>
        <label class={check}><input class="accent-accent" type="checkbox" bind:checked={chosen.digits} />0–9</label>
        <label class={check}><input class="accent-accent" type="checkbox" bind:checked={chosen.symbols} />Symbols</label>
        <label class={check}>
          <input class="accent-accent" type="checkbox" bind:checked={avoidLookAlikes} />Avoid look-alike characters
        </label>
      </fieldset>
    {:else if match.mode === 'lorem'}
      <label class={label}>
        Paragraphs
        <input class={[field, 'w-24']} type="number" min="1" max={MAX_PARAGRAPHS} bind:value={paragraphCount} />
      </label>
    {/if}

    <button class="py-1 font-bold" type="button" onclick={again}>Again</button>
    {#if match.mode === 'uuid'}
      <button class="py-1 font-bold" type="button" onclick={() => (uuidCount = uuidCount === 1 ? 5 : 1)}>
        {uuidCount === 1 ? 'Generate 5' : 'Generate 1'}
      </button>
    {/if}
    {#if copyable}
      <button class="py-1 font-bold" type="button" onclick={() => copy(copyable)}>
        {copied === copyable ? 'Copied' : 'Copy'}
      </button>
    {/if}
  </div>
</section>
