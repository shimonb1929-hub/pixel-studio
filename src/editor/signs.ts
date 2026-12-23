import { live, msg } from '../i18n/i18n.ts'

// Letters and signs that aren't on every keyboard, in groups of the everyday reasons to want them.
// Signs that phones like to show as little color pictures get U+FE0E, which keeps them plain.

export interface SignGroup {
  id: string
  name: string
  signs: string[]
}

const plain = (signs: string) => signs.split(' ')
const text = (signs: string) => plain(signs).map((sign) => `${sign}\uFE0E`)

export const SIGNS: SignGroup[] = live([
  { id: 'everyday', name: msg('Everyday'), signs: plain('© ® ™ • · … – — „ “ ” ‚ ‘ ’ « » № ° ′ ″ § ¶ @ &') },
  { id: 'money', name: msg('Money'), signs: plain('₪ $ € £ ¢ ¥ ₽ ₴ ₹ zł Kč Ft % ‰') },
  { id: 'hebrew', name: msg('Hebrew and Yiddish'), signs: plain('״ ׳ ־ ׃ װ ױ ײ ײַ אַ אָ בֿ וּ וֹ יִ כּ כֿ פּ פֿ שׁ שׂ תּ ﭏ') },
  // Each goes on the letter before it.
  { id: 'points', name: msg('Vowel points'), signs: plain('ָ ַ ֵ ֶ ִ ְ ֹ ֻ ּ ֲ ֳ ֱ ׁ ׂ ֿ ֽ') },
  { id: 'numbers', name: msg('Numbers'), signs: plain('½ ⅓ ⅔ ¼ ¾ ⅛ ⅜ ⅝ ⅞ ¹ ² ³ × ÷ − ± = ≠ ≈ ≤ ≥ √ ∞ π') },
  { id: 'arrows', name: msg('Arrows'), signs: [...plain('← → ↑ ↓ ⇐ ⇒ ➜ ▲ ▼ ► ◄'), ...text('↔ ↕ ↖ ↗ ↘ ↙ ↩ ↪')] },
  { id: 'marks', name: msg('Little pictures'), signs: [...plain('✓ ✗ ★ ☆ ♡ ♪ ♫ ● ○ ■ □ ◆ ◇ ❖ ✦ ❀'), ...text('✔ ♥ ✡ ☎ ✉ ✂ ☀ ☁')] },
  { id: 'accents', name: msg('Letters with marks'), signs: plain('á à â ä ã å æ ç č é è ê ë í î ï ñ ó ô ö ő ø œ ß š ú ù û ü ű ž ¡ ¿') },
])
