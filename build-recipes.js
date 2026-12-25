#!/usr/bin/env node
// recipes/*.json -> docs/recipes/*.html, each with schema.org Recipe JSON-LD.
// Usage: npm run recipes
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, 'recipes');
const OUT = path.join(__dirname, 'docs', 'recipes');
const BASE_URL = 'https://jrellegood.com/sparky-research/recipes/';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// "PT1H5M" -> "1 hr 5 min"
const duration = (iso) => {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?$/.exec(iso);
  return m ? [m[1] && `${m[1]} hr`, m[2] && `${m[2]} min`].filter(Boolean).join(' ') : iso;
};

const page = (title, body, head = '') => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(title)}</title>
${head}<style>
  :root { color-scheme: light dark; }
  body { font: 1.15rem/1.6 -apple-system, BlinkMacSystemFont, sans-serif; max-width: 34rem; margin: 2rem auto; padding: 0 1.25rem; }
  h1 { line-height: 1.2; margin-bottom: .25rem; }
  img { width: 100%; border-radius: 12px; }
  .meta { opacity: .65; }
  li { margin: .4rem 0; }
</style>
</head>
<body>
${body}
</body>
</html>
`;

function render(slug, r) {
  for (const key of ['name', 'recipeIngredient', 'recipeInstructions']) {
    if (!r[key]?.length) throw new Error(`${slug}.json: missing "${key}"`);
  }
  const image = r.image && new URL(r.image, BASE_URL).href;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    recipeCategory: 'Drink',
    ...r,
    ...(image && { image }),
    recipeInstructions: r.recipeInstructions.map((text) => ({ '@type': 'HowToStep', text })),
  };
  // Escape "<" so recipe text can never close the script tag.
  const head = `<script type="application/ld+json">
${JSON.stringify(ld, null, 2).replace(/</g, '\\u003c')}
</script>
`;
  const list = (tag, items) => `<${tag}>\n${items.map((i) => `  <li>${esc(i)}</li>`).join('\n')}\n</${tag}>`;
  const meta = [r.recipeYield, r.totalTime && duration(r.totalTime)].filter(Boolean).map(esc).join(' · ');
  const body = `<article>
<h1>${esc(r.name)}</h1>
<p class="meta">${meta}</p>
${image ? `<img src="${esc(image)}" alt="${esc(r.name)}">\n` : ''}${r.description ? `<p>${esc(r.description)}</p>\n` : ''}<h2>Ingredients</h2>
${list('ul', r.recipeIngredient)}
<h2>Instructions</h2>
${list('ol', r.recipeInstructions)}
</article>
<p><a href="index.html">All drinks</a></p>`;
  return page(r.name, body, head);
}

fs.mkdirSync(OUT, { recursive: true });
const links = fs.readdirSync(SRC).filter((f) => f.endsWith('.json')).sort().map((file) => {
  const slug = path.basename(file, '.json');
  const recipe = JSON.parse(fs.readFileSync(path.join(SRC, file), 'utf8'));
  fs.writeFileSync(path.join(OUT, `${slug}.html`), render(slug, recipe));
  return `  <li><a href="${slug}.html">${esc(recipe.name)}</a></li>`;
});
fs.writeFileSync(path.join(OUT, 'index.html'), page('Drinks', `<h1>Drinks</h1>\n<ul>\n${links.join('\n')}\n</ul>`));
console.log(`Built ${links.length} recipe(s) into docs/recipes/`);
