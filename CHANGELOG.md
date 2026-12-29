# Changelog

## 2.0.1 (December 2026)

- Fixed: in recent versions of Chrome, the page stopped as soon as one went from one screen to another.
- The tests in a real browser now run in a Chrome as recent as the one people have.

## 2.0.0 (December 2026)

Everything has been written again: the calculation, the screens and the links. Boxes, settings and links from version 1
still work.

### The calculation

- A new packing method. Different ways up in the same box, several products together, and on everyday orders 15% fewer
  boxes than version 1 ([how it was measured](README.md#how-well-does-it-pack)).
- Sizes that just fit are no longer refused. In centimetres, eight cubes of 15 cm did not go in a 30 cm box.
- The best box is no longer hidden. The fill rate was wrong with several products, and everything above 100% disappeared
  without a word.
- Large orders are worked out in full, in the background: the page no longer freezes.
- "No box fits" now says which product, which side, and what to do.

### New

- Packing step by step in 3D: identical items of one level go in together.
- A label to print, with a QR code that opens these steps.
- Offers with a price per box: a link, a table for an email, a PDF. The client picks a box and answers by email, and the
  answer is compared with the offer.
- My offers: what was sent, to whom, and what they answered.
- Product names, millimetres, several shipments, items that must stay upright.
- French, next to English.
- References and prices for each box, search and sorting, import of a price list however a company writes it, and a
  file to save everything.

### Changed

- Links are about seven times shorter, and what they contain never reaches the web server.
- A changed order says so, and an offer that no longer matches cannot be sent.
- Nothing of one client's offer stays for the next: neither price, nor currency, nor VAT. An offer being written
  survives a reload, and an order put aside to open an old offer is one click away.
- What is removed, imported or replaced can be undone, and an undo takes back that one thing only.
- Phones: the main button is always in sight, and the drawing no longer blocks scrolling.
- Vite, React 19, TypeScript 7 and Three.js 0.188 instead of Create React App and libraries from 2023: 179 packages
  instead of 1,417, and no known security alert instead of 61.
- A new look, and new versions go online without any downtime.

## 1.0.0 (July 2026)

First public version.
