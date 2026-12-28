// The offer as a table to paste into an email. Mail programs know little about
// styles: plain tables, colours on the cells, no picture.
import { formatDay } from '../i18n/format.ts';
import { texts } from '../i18n/language.tsx';
import { INK, KRAFT } from '../drawing/patterns.ts';
import type { Offer } from '../links/offerLink.ts';
import { describeChoice, offerTexts, smallPrint } from './offerTexts.ts';

const escape = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

const FONT = 'font-family:Arial,Helvetica,sans-serif';

const tableTexts = texts(
  {
    open: (choices: number): string => (choices === 1 ? 'See the box and answer' : 'See the boxes and choose'),
    colon: ':',
  },
  {
    open: (choices: number): string => (choices === 1 ? 'Voir la boîte et répondre' : 'Voir les boîtes et choisir'),
    colon: '\u00a0:',
  },
);

/** Both versions go to the clipboard: mail programs take the table, plain-text fields take the text. */
export const emailTable = (offer: Offer, address: string): { html: string; text: string } => {
  const { language } = offer;
  const t = { ...offerTexts[language], ...tableTexts[language] };
  const choices = offer.choices.map((choice) => describeChoice(offer, choice));
  const heading = t.title(choices.length);
  const about = [offer.reference && t.offer(offer.reference, ''), formatDay(offer.date, language)].filter(Boolean).join(', ');
  const line = `border-top:1px solid ${INK}`;
  const rows = choices.map((c) => `<tr>
<td style="padding:12px 16px;${line};${FONT};font-size:22px;font-weight:bold;color:${INK};white-space:nowrap">${escape(c.mark)}${c.name ? `<br><span style="font-size:13px;font-weight:normal">${escape(c.name)}</span>` : ''}</td>
<td style="padding:12px 16px;${line};${FONT};font-size:15px;color:${INK}">${escape(c.summary)}</td>
<td align="right" style="padding:12px 16px;${line};${FONT};font-size:15px;color:${INK}"><b style="font-size:18px">${escape(c.total)}</b>${c.perBox ? `<br>${escape(c.perBox)}` : ''}</td>
</tr>`).join('\n');
  const html = `<table cellpadding="0" cellspacing="0" border="0" width="560" style="width:560px;max-width:100%;border:3px solid ${INK};border-collapse:collapse;background:#ffffff" bgcolor="#ffffff">
<tr><td colspan="3" bgcolor="${KRAFT}" style="padding:12px 16px;background:${KRAFT};${FONT};font-size:18px;font-weight:bold;color:${INK}">${escape(heading)}${about ? `<br><span style="font-size:13px;font-weight:normal">${escape(about)}</span>` : ''}</td></tr>
${rows}
<tr><td colspan="3" align="center" bgcolor="${INK}" style="padding:15px 16px;background:${INK};${FONT};font-size:16px"><a href="${escape(address)}" style="color:#ffffff;font-weight:bold;text-decoration:none">${escape(t.open(choices.length))}</a></td></tr>
</table>
<p style="${FONT};font-size:13px;color:#444444">${escape(smallPrint(offer))}</p>`;
  const text = [
    [heading, about].filter(Boolean).join('. ').concat('.'),
    ...choices.map((c) => `- ${c.mark}${c.name ? ` (${c.name})` : ''}${t.colon} ${c.summary}, ${c.total}${c.perBox ? ` (${c.perBox})` : ''}`),
    smallPrint(offer),
    `${t.open(choices.length)}${t.colon} ${address}`,
  ].join('\n');
  return { html, text };
};
