<script lang="ts">
  import {
    composite,
    contrast,
    formatCmyk,
    formatHex,
    formatHsl,
    formatOklch,
    formatRgb,
    fromHex,
    hslToRgb,
    nearestName,
    rgbToCmyk,
    rgbToHsl,
    rgbToOklch,
    type ColorMatch,
  } from './color';
  import SectionTitle from '../SectionTitle.svelte';

  // The search's colour, which the controls start from. Editing them recomputes in place without a new search.
  let { match }: { match: ColorMatch } = $props();

  // HSL is what's kept, because a grey would forget its hue on the way through RGB.
  // svelte-ignore state_referenced_locally
  let hsl = $state(rgbToHsl(match.rgb));
  // svelte-ignore state_referenced_locally
  let alpha = $state(match.alpha ?? 1);
  // svelte-ignore state_referenced_locally
  let clipped = $state(match.clipped);
  let copied = $state<string | null>(null);

  const rgb = $derived(hslToRgb(hsl));
  // Alpha is written out when the query gave it or the slider has lowered it.
  const shownAlpha = $derived(match.alpha !== null || alpha < 1 ? alpha : null);
  const hex = $derived(formatHex(rgb, shownAlpha));
  const nearest = $derived(nearestName(rgb));

  const rows = $derived([
    ['HEX', hex],
    ['RGB', formatRgb(rgb, shownAlpha)],
    ['HSL', formatHsl(hsl, shownAlpha)],
    ['OKLCH', formatOklch(rgbToOklch(rgb), shownAlpha)],
    ['CMYK ≈', formatCmyk(rgbToCmyk(rgb))],
  ] as const);

  const contrasts = $derived(
    (['white', 'black'] as const).map((name) => {
      const background = fromHex(name === 'white' ? 'ffffff' : '000000');
      const text = composite(rgb, alpha, background);
      return { name, text: formatHex(text), ratio: contrast(text, background) };
    }),
  );

  // Normal text needs 4.5 for AA and 7 for AAA; large text gets by with 3 for AA.
  const LEVELS = [
    ['AA large', 3],
    ['AA', 4.5],
    ['AAA', 7],
  ] as const;

  const sliders = $derived([
    {
      key: 'h',
      label: 'Hue',
      max: 360,
      unit: '°',
      track: [0, 60, 120, 180, 240, 300, 360].map((h) => `hsl(${h} ${hsl.s}% ${hsl.l}%)`),
    },
    { key: 's', label: 'Saturation', max: 100, unit: '%', track: [0, 100].map((s) => `hsl(${hsl.h} ${s}% ${hsl.l}%)`) },
    { key: 'l', label: 'Lightness', max: 100, unit: '%', track: [0, 50, 100].map((l) => `hsl(${hsl.h} ${hsl.s}% ${l}%)`) },
  ] as const);

  function set(key: 'h' | 's' | 'l', next: number) {
    hsl[key] = next;
    clipped = false;
  }

  function pick(value: string) {
    hsl = rgbToHsl(fromHex(value.slice(1)));
    clipped = false;
  }

  // Refusals, such as on an insecure origin, are ignored: the value is there to select by hand.
  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      return;
    }
    copied = label;
    setTimeout(() => {
      if (copied === label) copied = null;
    }, 1500);
  }

  const range =
    'h-3 w-full cursor-pointer appearance-none rounded-full border border-line-strong [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-text [&::-moz-range-thumb]:bg-surface [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-text [&::-webkit-slider-thumb]:bg-surface';
  // Shows through a see-through colour.
  const checks = 'bg-[repeating-conic-gradient(var(--line-strong)_0_25%,transparent_0_50%)] bg-size-[16px_16px]';
  // The opacity track fades the colour in over finer checks: two rows of 5px squares fill the track's 10px inside
  // its border, so no square is cut in half.
  const opacityTrack = $derived(
    `linear-gradient(to right, ${formatRgb(rgb, 0)}, ${formatRgb(rgb)}), ` +
      'repeating-conic-gradient(var(--line-strong) 0 25%, transparent 0 50%)',
  );
</script>

<section class="appear mb-8" aria-label="Colour picker">
  <SectionTitle title="Colour">
    {#snippet aside()}
      <span class="truncate">{nearest.exact ? 'CSS' : 'Nearest CSS'} name: {nearest.name}</span>
    {/snippet}
  </SectionTitle>

  <p class="font-serif text-[2rem]/tight wrap-anywhere" aria-live="polite">{hex}</p>
  {#if clipped}
    <p class="text-sm text-muted">Outside what sRGB can show, so this is the nearest colour with less chroma.</p>
  {/if}

  <div class={['mt-2 h-28 overflow-hidden rounded-lg border border-line-strong', checks]}>
    <div class="h-full" style:background-color={formatRgb(rgb, alpha)}></div>
  </div>

  <div class="mt-3 flex flex-col gap-2 text-[0.8rem] text-muted">
    <label class="flex items-center gap-3">
      <span class="w-20">Picker</span>
      <input
        class="h-8 w-16 cursor-pointer border border-line-strong bg-transparent"
        type="color"
        value={formatHex(rgb)}
        oninput={(event) => pick(event.currentTarget.value)}
      />
    </label>
    {#each sliders as slider (slider.key)}
      <label class="flex items-center gap-3">
        <span class="w-20">{slider.label}</span>
        <input
          class={range}
          style:background-image={`linear-gradient(to right, ${slider.track.join(', ')})`}
          type="range"
          min="0"
          max={slider.max}
          step="1"
          value={hsl[slider.key]}
          oninput={(event) => set(slider.key, event.currentTarget.valueAsNumber)}
        />
        <span class="w-10 text-right tabular-nums">{Math.round(hsl[slider.key])}{slider.unit}</span>
      </label>
    {/each}
    <label class="flex items-center gap-3">
      <span class="w-20">Opacity</span>
      <input
        class={range}
        style:background-image={opacityTrack}
        style:background-size="100% 100%, 10px 10px"
        type="range"
        min="0"
        max="100"
        step="1"
        value={alpha * 100}
        oninput={(event) => (alpha = event.currentTarget.valueAsNumber / 100)}
      />
      <span class="w-10 text-right tabular-nums">{Math.round(alpha * 100)}%</span>
    </label>
  </div>

  <dl class="mt-3">
    {#each rows as [label, value] (label)}
      <div class="flex items-baseline gap-3 border-b border-line py-1">
        <dt class="w-16 shrink-0 text-[0.8rem] text-muted">{label}</dt>
        <dd class="min-w-0 flex-1 font-mono text-sm wrap-anywhere">{value}</dd>
        <dd>
          <button class="text-sm font-bold" type="button" aria-label={`Copy ${label}`} onclick={() => copy(label, value)}>
            {copied === label ? 'Copied' : 'Copy'}
          </button>
        </dd>
      </div>
    {/each}
  </dl>

  <ul class="mt-3 grid gap-2 sm:grid-cols-2">
    {#each contrasts as against (against.name)}
      <li class="rounded-lg border border-line-strong px-3 py-2" style:background-color={against.name}>
        <p class="font-semibold" style:color={against.text}>
          {against.ratio.toFixed(2)}:1 on {against.name}
        </p>
        <!-- Black or white, whichever reads on this background, as the theme's colours may not. -->
        <p class="text-[0.8rem]" style:color={against.name === 'white' ? 'black' : 'white'}>
          {#each LEVELS as [level, needed] (level)}
            <span class="mr-3 whitespace-nowrap">{level} {against.ratio >= needed ? '✓ pass' : '✗ fail'}</span>
          {/each}
        </p>
      </li>
    {/each}
  </ul>
</section>
