const normalize = (value) => value.toLowerCase().normalize('NFKD')
  .replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();

export function searchSite(entries, query) {
  const phrase = normalize(query.slice(0, 120));
  if (!phrase) return [];
  const terms = [...new Set(phrase.split(' '))];
  return entries.flatMap((entry) => {
    const title = normalize(entry.title);
    const keywords = normalize(entry.keywords);
    const description = normalize(entry.description);
    const words = (field) => field.split(' ');
    const titleWords = words(title);
    const keywordWords = words(keywords);
    const descriptionWords = words(description);
    let score = title === phrase ? 50 : title.startsWith(phrase) ? 15 : 0;
    for (const term of terms) {
      if (titleWords.includes(term)) score += 12;
      else if (keywordWords.includes(term)) score += 8;
      else if (descriptionWords.includes(term)) score += 4;
      else if (term.length > 1 && titleWords.some((word) => word.startsWith(term))) score += 6;
      else if (term.length > 1 && keywordWords.some((word) => word.startsWith(term))) score += 3;
      else if (term.length > 1 && descriptionWords.some((word) => word.startsWith(term))) score += 1;
      else return [];
    }
    return [{ entry, score }];
  }).sort((a, b) => b.score - a.score).map(({ entry }) => entry);
}
