<script lang="ts">
  import {
    dayShift,
    formatOffset,
    instantAt,
    localZone,
    offsetAt,
    placeNames,
    resolvePlace,
    wallClock,
    type TimeQuery,
    type Zone,
  } from './timezone';
  import SectionTitle from '../SectionTitle.svelte';

  // The search's question, which the fields start from. Editing them answers in place without a new search.
  let { match }: { match: TimeQuery } = $props();

  const clockText = (minutes: number) =>
    `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

  // svelte-ignore state_referenced_locally
  let timeText = $state(match.time === null ? '' : clockText(match.time));
  // svelte-ignore state_referenced_locally
  let fromText = $state(match.from.label);
  // svelte-ignore state_referenced_locally
  let toText = $state(match.to.label);
  // The last zone each field named, which stays while the next one is being typed.
  // svelte-ignore state_referenced_locally
  let from = $state.raw<Zone>(match.from);
  // svelte-ignore state_referenced_locally
  let to = $state.raw<Zone>(match.to);
  let now = $state(Date.now());

  // Timed to the turn of each second, so the clock doesn't trail the system's.
  $effect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      // Not read back from `now`, which would make the effect depend on its own clock.
      const at = Date.now();
      now = at;
      timer = setTimeout(tick, 1000 - (at % 1000));
    };
    tick();
    return () => clearTimeout(timer);
  });

  // An empty time field means now, and the clock runs.
  const live = $derived(timeText === '');
  const minutes = $derived(Number(timeText.slice(0, 2)) * 60 + Number(timeText.slice(3, 5)));
  const instant = $derived(live ? now : instantAt(from.id, minutes, now));
  const shift = $derived(dayShift(from.id, to.id, instant));

  const local = localZone();
  const names = placeNames();
  const REFERENCES = ['UTC', 'New York', 'London', 'Tokyo', 'Los Angeles', 'Sydney']
    .map((name) => resolvePlace(name))
    .filter((zone) => zone !== null);
  const row = $derived([
    local,
    ...REFERENCES.filter((zone) => zone.id !== to.id && zone.id !== local.id).slice(0, 4),
  ]);

  function time(zone: Zone, at: number, seconds = false): string {
    return wallClock(zone.id, at).toLocaleTimeString(undefined, {
      timeZone: 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      second: seconds ? '2-digit' : undefined,
    });
  }

  function date(zone: Zone, at: number): string {
    return wallClock(zone.id, at).toLocaleDateString(undefined, {
      timeZone: 'UTC',
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  const offset = (zone: Zone, at: number) => formatOffset(offsetAt(zone.id, at));
  const days = (count: number) => `${count > 0 ? '+' : '−'}${Math.abs(count)} day`;

  function pickFrom() {
    from = resolvePlace(fromText) ?? from;
  }

  function pickTo() {
    to = resolvePlace(toText) ?? to;
  }

  function swap() {
    [from, to] = [to, from];
    [fromText, toText] = [from.label, to.label];
  }

  // Selected on focus, because a filled field only suggests names like its own.
  const selectAll = (event: FocusEvent) => (event.currentTarget as HTMLInputElement).select();

  const field =
    'border-b border-line-strong bg-transparent py-1 text-text outline-none focus:border-accent focus-visible:outline-none';
</script>

<section class="appear mb-8" aria-label="Time zones">
  <SectionTitle title="Time">
    {#snippet aside()}
      <span class="truncate">{to.id.includes('/') ? to.id.replaceAll('_', ' ') : offset(to, instant)}</span>
    {/snippet}
  </SectionTitle>

  <p class="text-muted">
    {#if live}
      {to.label}
    {:else}
      {time(from, instant)} {from.label} ({offset(from, instant)}) =
    {/if}
  </p>
  <!-- A running clock would be read out every second, so only a converted time is announced. -->
  <p class="font-serif text-[2rem]/tight tabular-nums wrap-anywhere" aria-live={live ? 'off' : 'polite'}>
    {time(to, instant, live)}
    {#if !live}
      <span class="font-sans text-base text-muted">{to.label}</span>
      {#if shift}<span class="font-sans text-base text-accent">{days(shift)}</span>{/if}
    {/if}
  </p>
  <p class="mt-1 text-sm text-muted" aria-live="polite">{date(to, instant)} · {offset(to, instant)}</p>

  <div class="mt-3 flex flex-wrap items-end gap-x-3 gap-y-2">
    <label class="flex flex-col text-[0.8rem] text-muted">
      Time
      <input class={[field, 'text-base']} type="time" bind:value={timeText} />
    </label>
    <label class="flex flex-col text-[0.8rem] text-muted">
      From
      <input
        class={[field, 'w-40 text-base']}
        type="text"
        list="timezone-places"
        autocomplete="off"
        spellcheck="false"
        bind:value={fromText}
        oninput={pickFrom}
        onfocus={selectAll}
        aria-invalid={resolvePlace(fromText) === null}
      />
    </label>
    <button class="py-1 font-bold" type="button" aria-label="Swap time zones" onclick={swap}>&lt;&gt;</button>
    <label class="flex flex-col text-[0.8rem] text-muted">
      To
      <input
        class={[field, 'w-40 text-base']}
        type="text"
        list="timezone-places"
        autocomplete="off"
        spellcheck="false"
        bind:value={toText}
        oninput={pickTo}
        onfocus={selectAll}
        aria-invalid={resolvePlace(toText) === null}
      />
    </label>
    {#if !live}
      <button class="py-1 font-bold" type="button" onclick={() => (timeText = '')}>Now</button>
    {/if}
  </div>
  <datalist id="timezone-places">
    {#each names as name (name)}
      <option value={name}></option>
    {/each}
  </datalist>

  <ul class="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
    {#each row as zone (zone.label)}
      {@const difference = dayShift(to.id, zone.id, instant)}
      <li>
        <span class="text-muted">{zone.label}</span>
        <span class="tabular-nums">{time(zone, instant)}</span>
        {#if difference}<span class="text-[0.8rem] text-accent">{days(difference)}</span>{/if}
      </li>
    {/each}
  </ul>
</section>
