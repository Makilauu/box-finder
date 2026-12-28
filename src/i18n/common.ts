// Words used on several screens. Texts of a single screen live next to it.
import { formatNumber, UNIT_NAMES } from './format.ts';
import { texts } from './language.tsx';

/** English: 1 box, 2 boxes, 0 boxes. */
const en = (one: string, many: string) => (n: number) => `${formatNumber(n, 'en', 0)} ${n === 1 ? one : many}`;
/** French: 0 boîte, 1 boîte, 2 boîtes. The space never breaks at the end of a line. */
const fr = (one: string, many: string) => (n: number) => `${formatNumber(n, 'fr', 0)}\u00a0${n < 2 ? one : many}`;

export const common = texts(
  {
    appName: 'Box Finder',
    nav: { label: 'Main', order: 'Order', box: 'Box', packing: 'Packing', offer: 'Offer', offers: 'My offers', boxes: 'My boxes' },
    notYet: 'Find a box first',
    menu: 'Menu',
    close: 'Close',
    /** The other language, written in that language. */
    switchLanguage: { code: 'fr', name: 'Français', short: 'FR' },
    items: en('item', 'items'),
    boxes: en('box', 'boxes'),
    products: en('product', 'products'),
    shipments: en('shipment', 'shipments'),
    tooManyItems: 'Too many items to draw them one by one.',
    /** Stands for a product without a name. */
    product: (n: number) => `Product ${n}`,
    posture: { flat: 'Flat', edge: 'On its edge', upright: 'Standing up', any: 'Any way up' },
    units: UNIT_NAMES.en,
    unitNames: { cm: 'centimetres', mm: 'millimetres', in: 'inches' },
    /** In a sentence, where "in in" would be odd. */
    unitsInText: { cm: 'cm', mm: 'mm', in: 'inches' },
    pricesIn: 'Prices in',
    currencyChanged: (currency: string) => `Prices are now in ${currency}. The figures did not change: check them.`,
    vatLabel: 'Tax',
    vat: { excluded: 'without VAT', included: 'VAT included' },
    vatChanged: {
      excluded: 'Prices are now without VAT. The figures did not change: check them.',
      included: 'Prices are now with VAT included. The figures did not change: check them.',
    },
    length: 'Length',
    width: 'Width',
    height: 'Height',
    undo: 'Undo',
    copied: 'Copied',
    notSaved: 'This browser refuses to save. Your boxes and offers will be lost when you close the page.',
    madeBy: 'Made by Killian Borowiec, see the portfolio',
    oneMoment: 'One moment…',
    toOrder: 'Go to the order',
    outOfDate: 'Your order or your boxes have changed since this was worked out.',
    findAgain: 'Find my box again',
    stopped: 'The calculation stopped before the end. Try again, or with fewer products.',
    tryAgain: 'Try again',
    stepsFailed: 'The steps could not be worked out. Reload the page to try again.',
    reload: 'Reload the page',
  },
  {
    appName: 'Box Finder',
    nav: { label: 'Principal', order: 'Commande', box: 'Boîte', packing: 'Emballage', offer: 'Offre', offers: 'Mes offres', boxes: 'Mes boîtes' },
    notYet: 'Cherchez d’abord une boîte',
    menu: 'Menu',
    close: 'Fermer',
    switchLanguage: { code: 'en', name: 'English', short: 'EN' },
    items: fr('article', 'articles'),
    boxes: fr('boîte', 'boîtes'),
    products: fr('produit', 'produits'),
    shipments: fr('envoi', 'envois'),
    tooManyItems: 'Trop d’articles pour les dessiner un par un.',
    product: (n: number) => `Produit ${n}`,
    posture: { flat: 'À plat', edge: 'Sur la tranche', upright: 'Debout', any: 'Tous sens' },
    units: UNIT_NAMES.fr,
    unitNames: { cm: 'centimètres', mm: 'millimètres', in: 'pouces' },
    unitsInText: { cm: 'cm', mm: 'mm', in: 'pouces' },
    pricesIn: 'Prix en',
    currencyChanged: (currency: string) => `Les prix sont maintenant en ${currency}. Les chiffres n’ont pas changé\u00a0: vérifiez-les.`,
    vatLabel: 'TVA',
    vat: { excluded: 'hors TVA', included: 'TVA comprise' },
    vatChanged: {
      excluded: 'Les prix sont maintenant hors TVA. Les chiffres n’ont pas changé\u00a0: vérifiez-les.',
      included: 'Les prix sont maintenant TVA comprise. Les chiffres n’ont pas changé\u00a0: vérifiez-les.',
    },
    length: 'Longueur',
    width: 'Largeur',
    height: 'Hauteur',
    undo: 'Annuler',
    copied: 'Copié',
    notSaved: 'Ce navigateur refuse d’enregistrer. Vos boîtes et vos offres seront perdues à la fermeture de la page.',
    madeBy: 'Fait par Killian Borowiec, voir le portfolio',
    oneMoment: 'Un instant…',
    toOrder: 'Aller à la commande',
    outOfDate: 'Votre commande ou vos boîtes ont changé depuis ce calcul.',
    findAgain: 'Refaire le calcul',
    stopped: 'Le calcul s’est arrêté avant la fin. Réessayez, ou avec moins de produits.',
    tryAgain: 'Réessayer',
    stepsFailed: 'Les étapes n’ont pas pu être calculées. Rechargez la page pour réessayer.',
    reload: 'Recharger la page',
  },
);

/** The name typed for a product, or "Product 2" when there is none. */
export const nameOf = (name: string, position: number, words: { product: (n: number) => string }): string => name.trim() || words.product(position + 1);
