import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MenuItemArtwork } from "@/components/shared/MenuItemArtwork";

// tsx compiles JSX with classic runtime when tsconfig has jsx: "preserve"
(globalThis as unknown as { React: typeof React }).React = React;

test("MenuItemArtwork: all 26 FOOD_ASSETS map to existing image files in public/images/menu/makan", () => {
  const artworkSource = fs.readFileSync(
    path.join(process.cwd(), "src/components/shared/MenuItemArtwork.tsx"),
    "utf8",
  );
  const foodBlock =
    artworkSource.match(/const FOOD_ASSETS[\s\S]*?=\s*\{([\s\S]*?)\};/)?.[1] ??
    "";
  const entries = [
    ...foodBlock.matchAll(/["']?([a-z0-9-]+)["']?\s*:\s*"(\d+)"/g),
  ];

  assert.equal(entries.length, 26, "Expected 26 FOOD_ASSETS entries");

  for (const [, slug, code] of entries) {
    const filePath = path.join(
      process.cwd(),
      "public/images/menu/makan",
      `Screenshot 2026-12-03 ${code}.png`,
    );
    assert.ok(
      fs.existsSync(filePath),
      `Missing food asset file for ${slug}: ${filePath}`,
    );
  }
});

test("MenuItemArtwork: renders real food photo for null, empty, whitespace, and malformed imageUrl without crashing", () => {
  for (const imageUrl of [null, "", "   ", "relative/without-slash.png"]) {
    const html = renderToStaticMarkup(
      React.createElement(MenuItemArtwork, {
        id: "food-1",
        name: "Chicken Wings",
        category: "SNACK",
        imageUrl,
      }),
    );

    assert.match(
      html,
      /<img\b/,
      `Expected <img> for imageUrl=${JSON.stringify(imageUrl)}`,
    );
    assert.match(
      html,
      /Screenshot%25202026-12-03%2520212139\.png|Screenshot%202026-12-03%20212139\.png/,
      `Expected encoded Chicken Wings asset for imageUrl=${JSON.stringify(imageUrl)}`,
    );
  }
});

test("MenuItemArtwork: does not double-encode already percent-encoded imageUrl", () => {
  const html = renderToStaticMarkup(
    React.createElement(MenuItemArtwork, {
      id: "food-2",
      name: "Chicken Wings",
      category: "SNACK",
      imageUrl: "/images/menu/makan/Screenshot%202026-12-03%20212139.png",
    }),
  );

  assert.match(html, /<img\b/);
  assert.doesNotMatch(html, /%252520/);
});

test("MenuItemArtwork: renders Dark Botanical DrinkIllustration with unique SVG defs IDs across duplicates", () => {
  const html = renderToStaticMarkup(
    React.createElement(
      "div",
      null,
      React.createElement(MenuItemArtwork, {
        id: "drink-a",
        name: "Kopi Susu Kaktus",
        category: "SIGNATURE",
        imageUrl: null,
      }),
      React.createElement(MenuItemArtwork, {
        id: "drink-b",
        name: "Kopi Susu Kaktus",
        category: "SIGNATURE",
        imageUrl: null,
      }),
    ),
  );

  assert.match(html, /stop-color="#16291d"/);
  const bgIds = [...html.matchAll(/id="bg-([^"]+)"/g)].map((m) => m[1]);
  assert.equal(bgIds.length, 2);
  assert.notEqual(
    bgIds[0],
    bgIds[1],
    "Duplicate drink SVGs must have unique <defs> IDs",
  );
});

test("MenuItemArtwork: renders fallback Coffee icon for unknown item without imageUrl", () => {
  const html = renderToStaticMarkup(
    React.createElement(MenuItemArtwork, {
      id: "unknown-1",
      name: "Mystery Seasonal Special",
      category: "OTHER",
      imageUrl: null,
    }),
  );

  assert.match(html, /<svg\b/);
  assert.match(html, /aria-hidden="true"/);
});
