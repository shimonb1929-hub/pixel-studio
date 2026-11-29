declare module 'hyphen/en-us' {
  // Puts a soft hyphen at every place a word may break.
  export function hyphenateSync(text: string): string
}
