<script lang="ts">
  import { tick } from 'svelte';
  import { evaluate, formatResult, normalizeExpression, plainResult, type AngleMode, type Calculation } from './calculator';
  import SectionTitle from '../SectionTitle.svelte';

  // The search's expression, which the input starts from. Editing it recalculates in place without a new search.
  let { match }: { match: Calculation } = $props();

  // svelte-ignore state_referenced_locally
  let expression = $state(match.expression);
  let mode = $state<AngleMode>('rad');
  let scientific = $state(false);
  let input: HTMLInputElement;

  const result = $derived(evaluate(expression, mode));

  // Keys edit at the cursor, or over the selection.
  async function insert(text: string, erase = false) {
    let start = input.selectionStart ?? expression.length;
    const end = input.selectionEnd ?? start;
    if (erase && start === end) start = Math.max(0, start - 1);
    expression = expression.slice(0, start) + text + expression.slice(end);
    await tick();
    input.setSelectionRange(start + text.length, start + text.length);
  }

  async function clear() {
    expression = '';
    await tick();
    input.setSelectionRange(0, 0);
  }

  // Like a calculator, = and Enter carry the result on into the next calculation.
  async function commit(event?: Event) {
    event?.preventDefault();
    if (result === null) return;
    expression = plainResult(result);
    await tick();
    input.setSelectionRange(expression.length, expression.length);
  }

  interface Key {
    label: string;
    text: string;
    name?: string;
  }

  const symbol = (label: string, name: string, text = label): Key => ({ label, name, text });
  const digit = (label: string): Key => ({ label, text: label });

  const KEYS: Key[] = [
    digit('7'), digit('8'), digit('9'), symbol('÷', 'Divide', '/'), symbol('(', 'Open parenthesis'),
    digit('4'), digit('5'), digit('6'), symbol('×', 'Multiply', '*'), symbol(')', 'Close parenthesis'),
    digit('1'), digit('2'), digit('3'), symbol('−', 'Subtract', '-'),
  ];
  const LAST_KEYS: Key[] = [digit('0'), symbol('.', 'Decimal point'), symbol('+', 'Add')];
  const SCIENTIFIC: Key[] = [
    symbol('√', 'Square root', 'sqrt('),
    symbol('^', 'Power'),
    symbol('%', 'Percent'),
    ...['sin', 'cos', 'tan', 'log', 'ln'].map((name): Key => ({ label: name, text: `${name}(` })),
    symbol('π', 'Pi', 'pi'),
  ];

  const field =
    'border-b border-line-strong bg-transparent py-1 text-text outline-none focus:border-accent focus-visible:outline-none';
  const key = 'border border-line-strong bg-surface py-1.5 hover:border-accent hover:text-accent';
</script>

{#snippet button({ label, text, name }: Key)}
  <button class={key} type="button" aria-label={name} onclick={() => insert(text)}>{label}</button>
{/snippet}

<section class="appear mb-8" aria-label="Calculator">
  <SectionTitle title="Calculator">
    {#snippet aside()}
      <button
        class="font-bold hover:text-accent"
        type="button"
        aria-label={mode === 'rad' ? 'Angles in radians. Switch to degrees' : 'Angles in degrees. Switch to radians'}
        onclick={() => (mode = mode === 'rad' ? 'deg' : 'rad')}
      >
        {mode.toUpperCase()}
      </button>
    {/snippet}
  </SectionTitle>

  <p class="text-muted wrap-anywhere">
    {#if result !== null}{normalizeExpression(expression)}{:else}&nbsp;{/if}
  </p>
  <p class="font-serif text-[2rem]/tight wrap-anywhere" aria-live="polite">
    {#if result !== null}
      = {formatResult(result)}
    {:else}
      <span class="text-base text-muted">Can't calculate that</span>
    {/if}
  </p>

  <div class="mt-3 max-w-80">
    <form onsubmit={commit}>
      <label class="flex flex-col text-[0.8rem] text-muted">
        Expression
        <input
          bind:this={input}
          class={[field, 'w-full text-base']}
          type="text"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          bind:value={expression}
          aria-invalid={result === null}
        />
      </label>
    </form>

    <div class="mt-2 grid grid-cols-5 gap-1">
      {#each KEYS as item (item.label)}{@render button(item)}{/each}
      <button class={key} type="button" aria-label="Delete" onclick={() => insert('', true)}>⌫</button>
      {#each LAST_KEYS as item (item.label)}{@render button(item)}{/each}
      <button class={key} type="button" aria-label="Clear" onclick={clear}>C</button>
      <button class={[key, 'font-bold']} type="button" aria-label="Equals" onclick={commit}>=</button>
    </div>

    <button
      class="mt-2 text-[0.8rem] text-muted hover:text-accent"
      type="button"
      aria-expanded={scientific}
      onclick={() => (scientific = !scientific)}
    >
      {scientific ? 'Fewer functions' : 'More functions'}
    </button>
    {#if scientific}
      <div class="mt-1 grid grid-cols-5 gap-1">
        {#each SCIENTIFIC as item (item.label)}{@render button(item)}{/each}
      </div>
    {/if}
  </div>
</section>
