import assert from "node:assert/strict";
import test from "node:test";
import { GUIDE_TIKTOK_DESCRIPTION, GUIDE_TIKTOK_TITLE, GUIDE_TIKTOK_URL, injectGuideTiktokMeta } from "./guide-tiktok-meta";

const SAMPLE = `<!DOCTYPE html>
<html lang="fr">
  <head>
    <title>TogoMarket</title>
    <meta name="description" content="TogoMarket — La marketplace." />
    <link id="canonical-link" rel="canonical" href="https://www.togomarket.site/" />
    <meta property="og:title" content="TogoMarket" />
    <meta property="og:description" content="TogoMarket — La marketplace." />
    <meta property="og:type" content="website" />
    <meta name="twitter:title" content="TogoMarket" />
    <meta name="viewport" content="width=device-width" />
  </head>
  <body><div id="root"></div></body>
</html>`;

const count = (haystack: string, needle: string) => haystack.split(needle).length - 1;

test("guide tiktok: titre, description et canonique de la page", () => {
  const html = injectGuideTiktokMeta(SAMPLE);
  assert.ok(html.includes(`<title>${GUIDE_TIKTOK_TITLE.replace("&", "&amp;")}</title>`));
  assert.ok(html.includes(`content="${GUIDE_TIKTOK_DESCRIPTION}"`));
  assert.ok(html.includes(`rel="canonical" href="${GUIDE_TIKTOK_URL}"`));
  assert.ok(html.includes(`property="og:url" content="${GUIDE_TIKTOK_URL}"`));
});

test("guide tiktok: aucune balise en double, le reste du document est conservé", () => {
  const html = injectGuideTiktokMeta(SAMPLE);
  assert.equal(count(html, 'property="og:title"'), 1);
  assert.equal(count(html, 'name="description"'), 1);
  assert.equal(count(html, 'rel="canonical"'), 1);
  assert.equal(count(html, 'name="twitter:title"'), 1);
  assert.ok(html.includes('name="viewport"'));
  assert.ok(html.includes('<div id="root"></div>'));
  assert.ok(!html.includes("La marketplace"));
});
