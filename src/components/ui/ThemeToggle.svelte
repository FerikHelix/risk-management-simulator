<script lang="ts">
  import { onMount } from 'svelte';
  import { applyTheme, readThemePref, setThemePref, type ThemePref } from '../../lib/theme.ts';

  let pref = $state<ThemePref>('system');
  const options: { value: ThemePref; label: string }[] = [
    { value: 'system', label: 'System' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];

  onMount(() => {
    pref = readThemePref();
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (pref === 'system') applyTheme('system');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  });

  function choose(value: ThemePref) {
    pref = value;
    void setThemePref(value);
  }
</script>

<fieldset class="theme">
  <legend class="visually-hidden">Colour theme</legend>
  {#each options as o (o.value)}
    <label class:active={pref === o.value}>
      <input type="radio" name="theme" value={o.value} checked={pref === o.value} onchange={() => choose(o.value)} />
      {o.label}
    </label>
  {/each}
</fieldset>

<style>
  .theme { display: inline-flex; border: 1px solid var(--control-border); border-radius: var(--radius); padding: 2px; margin: 0; gap: 2px; }
  label { position: relative; padding: 2px var(--sp-2); border-radius: 4px; font-size: var(--fs-0); color: var(--text-2); cursor: pointer; }
  label.active { background: var(--surface-2); color: var(--text); font-weight: 600; }
  input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer; }
  label:has(input:focus-visible) { outline: 2px solid var(--focus); outline-offset: 1px; }
</style>
