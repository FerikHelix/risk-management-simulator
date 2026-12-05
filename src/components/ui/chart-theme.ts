/** Reads chart colours from the live CSS tokens so charts follow the current theme. */
export interface ChartTheme {
  text: string;
  text2: string;
  grid: string;
  axis: string;
  surface: string;
  series: string[];
  font: string;
  dark: boolean;
}

export function readChartTheme(): ChartTheme {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string) => cs.getPropertyValue(name).trim();
  return {
    text: v('--text'),
    text2: v('--text-2'),
    grid: v('--grid'),
    axis: v('--axis'),
    surface: v('--surface'),
    series: [1, 2, 3, 4, 5].map((i) => v(`--series-${i}`)),
    font: `12px ${v('--font') || 'system-ui'}`,
    dark: document.documentElement.dataset.theme === 'dark',
  };
}

export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Calls `fn` when the site theme or OS colour scheme changes. Returns an unsubscribe function. */
export function onThemeChange(fn: () => void): () => void {
  const mq = matchMedia('(prefers-color-scheme: dark)');
  document.addEventListener('rms:themechange', fn);
  mq.addEventListener('change', fn);
  return () => {
    document.removeEventListener('rms:themechange', fn);
    mq.removeEventListener('change', fn);
  };
}

/** Builds one tooltip row with a short line key in the series colour; text uses text tokens. */
export function tooltipRow(color: string | null, value: string, label: string): HTMLElement {
  const row = document.createElement('div');
  row.className = 'tt-row';
  if (color) {
    const key = document.createElement('span');
    key.className = 'tt-key';
    key.style.background = color;
    row.append(key);
  }
  const strong = document.createElement('strong');
  strong.textContent = value;
  const name = document.createElement('span');
  name.className = 'tt-name';
  name.textContent = label;
  row.append(strong, name);
  return row;
}
