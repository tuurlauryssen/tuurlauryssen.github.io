/*
  File role: Stores the editable homepage text.
  Project relation: Loaded by index.html, so copy can change without touching the markup.
*/

window.INSPIRE_HOME_CONTENT = {
  hero: {
    tagline: 'Worth your attention.'
  },
  // The eyes on the homepage turn into the name and then into these lines, one by one.
  about: {
    name: 'I’m Tuur.',
    lines: [
      'I studied engineering for five years.',
      'Understanding people is harder.',
      'So now I look for ideas worth your attention.'
    ]
  },
  subscribe: {
    title: 'Don’t miss the next one.'
  },
  // The counter at the bottom of the page: "42 seconds of your attention. Worth it."
  attention: {
    second: 'second',
    seconds: 'seconds',
    minutes: 'minutes',
    text: 'of your attention. Worth it.'
  }
};
