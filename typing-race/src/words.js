// Small sample of common English words used to build a passage.
export const WORD_BANK = [
  'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'it',
  'for', 'not', 'on', 'with', 'he', 'as', 'you', 'do', 'at', 'this',
  'but', 'his', 'by', 'from', 'they', 'we', 'say', 'her', 'she', 'or',
  'an', 'will', 'my', 'one', 'all', 'would', 'there', 'their', 'what', 'so',
  'up', 'out', 'if', 'about', 'who', 'get', 'which', 'go', 'me', 'when',
  'make', 'can', 'like', 'time', 'no', 'just', 'him', 'know', 'take', 'people',
  'into', 'year', 'your', 'good', 'some', 'could', 'them', 'see', 'other', 'than',
  'then', 'now', 'look', 'only', 'come', 'its', 'over', 'think', 'also', 'back',
]

// Pick `count` random words and join them into one passage string.
// The same word never appears twice in a row.
export function generatePassage(count = 50) {
  const words = []
  while (words.length < count) {
    const word = WORD_BANK[Math.floor(Math.random() * WORD_BANK.length)]
    if (word !== words[words.length - 1]) words.push(word) // otherwise pick again
  }
  return words.join(' ')
}
