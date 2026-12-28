import type { Needed } from '../../domain/order.ts';
import type { Side } from '../../domain/types.ts';
import { formatLitres } from '../../i18n/format.ts';
import { texts } from '../../i18n/language.tsx';

const EN_NAMES: Record<Needed, string> = { length: 'the length', width: 'the width', height: 'the height', quantity: 'the number of items' };
const FR_NAMES: Record<Needed, string> = { length: 'la longueur', width: 'la largeur', height: 'la hauteur', quantity: 'la quantité' };
const enList = new Intl.ListFormat('en-GB');
const frList = new Intl.ListFormat('fr-FR');

/** Under a tenth of a litre, a rounded number would say "0 litres". */
const LITTLE = 0.05;

export const orderTexts = texts(
  {
    newOrder: 'New order',
    invite: 'Type the sizes of your products.',
    /** "4 products, 90 litres in all." */
    summary: (products: string, volume: number): string => {
      const shown = formatLitres(volume, 'en');
      return `${products}, ${volume < LITTLE ? 'less than 0.1 litres' : `${shown} ${shown === '1' ? 'litre' : 'litres'}`} in all.`;
    },
    title: 'What are you packing?',
    clearExample: 'Clear this example',
    showExample: 'Show an example',
    exampleCleared: 'Example cleared.',
    orderCleared: 'New order started.',
    orderBack: 'The order from before is back.',
    sizesIn: 'Sizes in',
    units: { cm: 'cm', mm: 'mm', in: 'inches' },
    converted: { cm: 'Sizes converted to cm.', mm: 'Sizes converted to mm.', in: 'Sizes converted to inches.' },
    keepNumbers: 'Keep the numbers as typed',
    product: 'Product',
    items: 'Items',
    upright: 'Keep upright',
    nameOf: (position: number) => `Name of product ${position}`,
    /** Read before the name of a product, not shown. */
    edit: 'Edit',
    noSize: 'No size yet',
    remove: 'Remove',
    removeNamed: (product: string) => `Remove ${product}`,
    removed: (product: string) => `Removed: ${product}`,
    add: 'Add a product',
    full: (most: number) => `An order holds ${most} products at most. Start another one for the rest.`,
    shipments: 'Number of shipments',
    /** With several shipments. */
    several: (shipments: string, items: string) => `The products above are for one shipment. ${shipments} make ${items} in all.`,
    gap: (unit: string) => `Gap to leave at the walls, in ${unit}`,
    find: 'Find my box',
    looking: (boxes: number): string => (boxes === 1 ? 'Looking at your box…' : `Looking at your ${boxes} boxes…`),
    stop: 'Stop',
    aside: 'You opened an old offer. The order you were typing before is put aside.',
    takeBack: 'Go back to it',
    /** The drawing in words: "17 items to pack: 4 × Valve body, 6 × Filter cartridge". */
    drawing: (items: string, products: string) => `${items} to pack${products && `: ${products}`}`,
    madeBy: 'Made by',
    problems: {
      nothing: 'Nothing to pack yet. Type the sizes of a product and how many.',
      /** The product, then what is wrong with it: "Hose kit: the height is missing." */
      about: (product: string, wrong: string) => `${product}: ${wrong}`,
      missing: (fields: readonly Needed[]) => `${enList.format(fields.map((field) => EN_NAMES[field]))} ${fields.length === 1 ? 'is' : 'are'} missing.`,
      size: (side: Side, typed: string) => `“${typed}” cannot be ${EN_NAMES[side]}, type a number such as 1200 or 12.5.`,
      quantity: (typed: string) => `“${typed}” cannot be the number of items, type a whole number up to a million.`,
      shipments: (typed: string) => `“${typed}” cannot be the number of shipments, type a whole number up to a million.`,
      gap: (typed: string, kept: string) => `“${typed}” cannot be the gap. ${kept} is still used.`,
    },
  },
  {
    newOrder: 'Nouvelle commande',
    invite: 'Indiquez les tailles de vos produits.',
    summary: (products: string, volume: number): string => {
      const shown = formatLitres(volume, 'fr');
      const one = Number(volume.toFixed(volume < 10 ? 1 : 0)) < 2;
      return `${products}, ${volume < LITTLE ? 'moins de 0,1\u00a0litre' : `${shown}\u00a0${one ? 'litre' : 'litres'}`} en tout.`;
    },
    title: 'Que faut-il emballer\u00a0?',
    clearExample: 'Effacer l’exemple',
    showExample: 'Voir un exemple',
    exampleCleared: 'Exemple effacé.',
    orderCleared: 'Nouvelle commande commencée.',
    orderBack: 'La commande d’avant est revenue.',
    sizesIn: 'Tailles en',
    units: { cm: 'cm', mm: 'mm', in: 'pouces' },
    converted: { cm: 'Tailles converties en cm.', mm: 'Tailles converties en mm.', in: 'Tailles converties en pouces.' },
    keepNumbers: 'Garder les nombres saisis',
    product: 'Produit',
    items: 'Quantité',
    upright: 'Garder debout',
    nameOf: (position: number) => `Nom du produit ${position}`,
    edit: 'Modifier',
    noSize: 'Pas encore de taille',
    remove: 'Retirer',
    removeNamed: (product: string) => `Retirer ${product}`,
    removed: (product: string) => `Produit retiré\u00a0: ${product}`,
    add: 'Ajouter un produit',
    full: (most: number) => `Une commande contient ${most} produits au plus. Commencez-en une autre pour la suite.`,
    shipments: 'Nombre d’envois',
    several: (shipments: string, items: string) => `Les produits ci-dessus sont ceux d’un seul envoi. ${shipments} font ${items} en tout.`,
    gap: (unit: string) => `Marge à laisser aux parois, en ${unit}`,
    find: 'Trouver ma boîte',
    looking: (boxes: number): string => (boxes === 1 ? 'Essai de votre boîte…' : `Recherche parmi vos ${boxes}\u00a0boîtes…`),
    stop: 'Arrêter',
    aside: 'Vous avez rouvert une ancienne offre. La commande que vous saisissiez avant est mise de côté.',
    takeBack: 'La reprendre',
    drawing: (items: string, products: string) => `${items} à emballer${products && `\u00a0: ${products}`}`,
    madeBy: 'Fait par',
    problems: {
      nothing: 'Rien à emballer pour l’instant. Indiquez les tailles d’un produit et sa quantité.',
      about: (product: string, wrong: string) => `${product}\u00a0: ${wrong}`,
      missing: (fields: readonly Needed[]) => `il manque ${frList.format(fields.map((field) => FR_NAMES[field]))}.`,
      size: (side: Side, typed: string) => `«\u00a0${typed}\u00a0» ne peut pas être ${FR_NAMES[side]}, tapez un nombre comme 1200 ou 12,5.`,
      quantity: (typed: string) => `«\u00a0${typed}\u00a0» ne peut pas être la quantité, tapez un nombre entier, un million au plus.`,
      shipments: (typed: string) => `«\u00a0${typed}\u00a0» ne peut pas être le nombre d’envois, tapez un nombre entier, un million au plus.`,
      gap: (typed: string, kept: string) => `«\u00a0${typed}\u00a0» ne peut pas être la marge. ${kept} reste en place.`,
    },
  },
);

export type OrderTexts = typeof orderTexts.en;
