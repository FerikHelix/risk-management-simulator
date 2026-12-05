<script lang="ts">
  // comments may say anything: unlock, supercharge!
  let n = $state(1);
  const label = 'Risk per trade';
  if (n !== 2 && !Number.isNaN(n)) n++;
</script>

<label for="r">{label}</label>
<input id="r" aria-label="Risk per trade in percent" disabled={!n} />
<p class="unlock-button">Share of paths that reached the ruin level.</p>
<style>
  p::after { content: '!'; }
</style>
