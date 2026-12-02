import fs from 'node:fs';
import path from 'node:path';

const referenceLimit = 3;

const commonWords = new Set('about after again also another before being both call came could didn does doing done each even exactly first from gave give going good have here into just know last like look make many matter might minutes more most much need next only other over really said same should some take tell than that them then there these they thing think this those through time today under using very want was were what when where which while will with would your'.split(' '));

function terms(text) {
  return new Set((text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter((word) => !commonWords.has(word)));
}

export function referenceFiles(folder) {
  return fs.readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(md|txt)$/i.test(entry.name))
    .map((entry) => entry.name);
}

export function referencePaths(location) {
  const stat = fs.statSync(location, { throwIfNoEntry: false });
  if (stat?.isDirectory()) return referenceFiles(location).map((name) => path.join(location, name));
  return stat?.isFile() && /\.(md|txt)$/i.test(location) ? [location] : [];
}

export function readReferences(location) {
  return referencePaths(location)
    .map((file) => {
      const name = path.basename(file);
      const title = name.replace(/\.(md|txt)$/i, '').toLowerCase();
      const body = fs.readFileSync(file, 'utf8').trim();
      return { name, title, titleTerms: terms(title), bodyTerms: terms(body), body };
    });
}

export function relevantStories(stories, update, { storyContext, includeSingleReference } = {}) {
  const matches = relevantReferences(stories, update, { includeSingleReference });
  if (!storyContext || matches.length === referenceLimit) return matches;

  // A short follow-up may only make sense in light of an earlier interview question.
  const earlier = relevantReferences(stories, { ...update, transcript: storyContext });
  const additional = earlier.filter(({ name }) => !matches.some((match) => match.name === name));
  return [...matches, ...additional].slice(0, referenceLimit);
}

export function relevantReferences(stories, { hint, transcript, kind }, { includeSingleReference = false } = {}) {
  const recent = transcript.slice(kind === 'recap' ? -16_000 : -4000);
  const query = `${hint} ${recent}`.toLowerCase();
  const promptTerms = terms(hint);
  const queryTerms = terms(query);
  const matches = [...queryTerms].map((word) => [word, stories.filter((story) => story.bodyTerms.has(word)).length]);
  const ranked = stories.map((story) => {
    const named = story.title.length >= 5 && query.includes(story.title);
    const score = matches.reduce((total, [word, count]) => {
      const match = story.titleTerms.has(word) ? 4 : story.bodyTerms.has(word) ? 1 : 0;
      return total + match * (promptTerms.has(word) ? 3 : 1) * Math.log2(1 + stories.length / Math.max(1, count));
    }, named ? 100 : 0);
    return { story, named, score };
  }).filter(({ story, score }) => story.body && (score > 2 || (includeSingleReference && stories.length === 1)))
    .sort((a, b) => b.score - a.score || a.story.name.localeCompare(b.story.name));

  return ranked.slice(0, referenceLimit).map(({ story, named }) => {
    const limit = named ? 10_000 : 4500;
    if (story.body.length <= limit) return { name: story.name, text: story.body };
    // Keep the story setup and its outcome when the middle needs to be shortened.
    const split = Math.floor(limit * 0.6);
    return { name: story.name, text: `${story.body.slice(0, split)}\n[Excerpt omitted]\n${story.body.slice(-(limit - split))}` };
  });
}
