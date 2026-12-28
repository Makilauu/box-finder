# Box Finder

Type what you have to pack. Box Finder picks the right box from your own list, shows how to fill it step by step, and
sends the choice to your client with the prices.

**[Open the app](https://boxfinder.borowiec.ch)**: free, no account, in English and in French.

![A box being packed step by step: identical items of the same level go in together](docs/packing.gif)

## Why

I am a supply chain manager, not a developer, and I code the tools I need at work. This one comes from something I saw
at a packaging company: clients did not know which box to choose for their products.

They would write: "I have these products to ship, which box do I need, and how much is it?" With Box Finder, customer
service answers with a link. The client opens it, sees each box with its content, how full it is and what it costs in
all, picks one, and the reply comes back by email, already written.

## What it does

| | |
|---|---|
| ![Order](docs/order.png) | **The order.** Sizes in cm, mm or inches, typed the way people type them: `12,5`, `3 15/16`, or `30 x 20 x 10` pasted in one go. Items that must stay upright, a gap to leave at the walls, several identical shipments. |
| ![Box](docs/box.png) | **The box.** Every box that works, fewest boxes first. If one is mostly empty, the app says which other would take less room. If nothing fits, it says which product, which side, and what to do about it. |
| ![Offer](docs/offer.png) | **The offer.** A link, a table to paste into an email, or a PDF. The client's answer is compared with what was sent: a price that changed on the way does not go unnoticed. |

There is also a label to print, with a QR code that opens the packing steps at the packing table, and a list of boxes
that can be imported from a spreadsheet.

## How well does it pack?

Packing boxes is a hard problem: nobody has a fast method that always finds the best answer. So I measured.

| 400 orders | Version 1 | Now | |
|---|---:|---:|---:|
| 50 everyday orders (books, shoes, bottles, spare parts) | 153 boxes | 130 | −15% |
| 200 random orders | 598 | 512 | −14% |
| 150 random orders that fill a box to between 55 and 90% | 261 | 159 | −39% |

Three things to know before quoting these numbers:

- Version 1 is counted **after** its calculation errors were fixed. The table only shows what a better way of packing
  brings.
- Half of the orders do not change at all: the simple method was already right. On several thousand other random orders,
  the gain was between 14 and 17%, and more than half of them did not change.
- No order takes more boxes than before, and every plan passes a separate check: no overlap, nothing sticking out, each
  item carried by at least three quarters of its base and lowered from above.

`npm run bench` runs the 400 orders again (about half a minute).

## How it works

Everything runs in the browser. There is no server to send anything to, and no cookie.

**The packing** (`src/packing`) works with whole numbers, a ten-thousandth of a millimetre each, because 15 cm typed in
centimetres and read in inches must still fit twice in 30. It fills a box with blocks of identical items, keeps track of
the largest empty spaces, and tries several ways of choosing the next block. It also works out a number of boxes that
nobody can beat: when it gets there, it stops. With the number of boxes settled, it looks for the plan with the fewest
steps, and turns an item over only when that saves work. The same order gives the same answer on every computer, since
the effort is counted in operations and not in seconds.

**The links** (`src/links`) carry the whole offer after the `#`, compressed. A browser never sends that part to the web
server, so the names, quantities and prices of an offer are in no log. A checksum shows when a link has lost its end in
an email. Links made with version 1 still open.

**The 3D view** (`src/scene3d`) draws a picture only when something moves, and sends all the items to the graphics card
in one go, be they 5 or 500. Without 3D, the same steps come with a flat drawing.

| Folder | What is in it |
|---|---|
| `src/packing` | The engine: blocks, bounds, search, steps, and the worker it runs in |
| `src/domain` | Orders, boxes, sizes as people type them, saving, import and export |
| `src/links`, `src/offer` | Links, prices, email, PDF, answers |
| `src/drawing`, `src/scene3d` | Flat drawings and 3D, with the same printed patterns |
| `src/steps` | The words of each packing step, worked out from the positions |
| `src/screens`, `src/ui`, `src/app` | Screens, buttons and fields, shared state |
| `src/i18n` | English and French. A text missing in one language does not compile |
| `bench`, `e2e` | The 400 orders, and tests in a real browser |

React 19, TypeScript, Vite and Three.js. The look, flat cardboard with one ink and white labels, is drawn with plain CSS
and SVG: no component library.

## Run it

Node 20.19, 22.12, or 24 and later.

```bash
npm install
npm run dev        # http://localhost:3000
npm run check      # types, code rules, tests, build
npm run test:e2e   # in a real browser, after a build (once: npx playwright install chromium)
```

To put it on a web server, serve the content of `dist`, with `shared.html` for `/shared`. On my server,
`npm run deploy` checks everything, replaces the version online without any downtime, and can go back.

## What it does not do

- **Weight.** It packs by size only. A plan that puts a heavy item on a fragile one is still yours to catch.
- **Your data on another computer.** Boxes and offers stay in the browser. "Save everything to a file" in My boxes is
  the way to move them, and to keep a copy.
- **Corner to corner.** An item is always parallel to the walls, even if a long thin one would go in diagonally.
- **Take back an offer.** The link holds the whole offer: whoever has it can read it, until the day you chose and after.

What comes next is in the [list of ideas](ROADMAP.md), what has changed in the [changelog](CHANGELOG.md).

## Author

Killian Borowiec, a supply chain manager who builds his own tools. The others are on
[killian.borowiec.ch](https://killian.borowiec.ch/).

The code is under the [MIT License](LICENSE). The Archivo font, in the app and in its PDFs, is under the
[SIL Open Font License](src/assets/pdf-fonts/OFL.txt).
